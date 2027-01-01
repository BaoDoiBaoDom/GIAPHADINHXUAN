import type {
  Album,
  ClanEvent,
  ClanSetting,
  LineageInfo,
  Marriage,
  MediaItem,
  MediaSource,
  MediaType,
  MediaVisibility,
  Member,
} from '../types/genealogy';
import {
  extractGoogleDriveFileId,
  extractYouTubeVideoId,
  isDirectDocumentFileUrl,
  isDirectVideoFileUrl,
  isDocumentMedia,
  isVideoMedia,
  parseFaceTags,
  serializeFaceTags,
  type FaceTagPin,
} from './phase3Tools';
import { sanitizeExternalUrl } from './validation';
import {
  getMemberBirthYear,
  getMemberDeathYear,
  hasIdentifiedDinhXuanClan,
  normalizeTextVi,
} from './lineage';
import {
  classifyAllMembersKinship,
  matchesKinshipScope,
  type MemberKinshipRole,
  type TimelineKinshipScope,
} from './statsAnalytics';
import { formatSolarDateVn, nextLunarOccurrence } from './lunar';

// ============================================================================
// 1. Storage Settings Keys (GAS Parity: R2 Public Base + Optional Upload Bridge)
// ============================================================================

export const R2_PUBLIC_BASE_SETTING_KEY = 'HienThiR2Url';
export const MEDIA_UPLOAD_ENDPOINT_SETTING_KEY = 'MediaUploadEndpoint';

export const MAX_DATA_IMAGE_URL_CHARS = 215_000; // Strictly inside Firestore rules 220,000-char cap (~160 KB binary)
export const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB source image before canvas compression
export const MAX_VIDEO_DIRECT_UPLOAD_BYTES = 80 * 1024 * 1024; // Legacy export kept for compatibility
export const R2_FREE_TIER_CAP_BYTES = Math.round(8.5 * 1024 * 1024 * 1024); // 8.5 GB safety cap inside 10 GB Free Tier
export const R2_MAX_COMPRESSED_FILE_BYTES = 2 * 1024 * 1024; // 2 MB hard limit per compressed image/PDF on R2

export interface MediaStorageConfig {
  r2PublicBaseUrl: string;
  uploadEndpointUrl: string;
  /** Optional runtime callback to attach Firebase ID token as Bearer header (never stored in Firestore settings) */
  getAuthToken?: () => Promise<string | null>;
}

export interface R2WorkerHealthStatus {
  ok: boolean;
  usedBytes: number;
  capBytes: number;
  remainingBytes: number;
  objectCount: number;
  percentUsed: number;
  servesFiles?: boolean;
  workerVersion?: string;
  configWarning?: string;
  message: string;
}

export const CLOUDFLARE_R2_WORKER_SNIPPET = `// ============================================================================
// Cloudflare R2 Media Worker v2.0 — Đinh Xuân Tộc Phả (CHỐNG PHÁT SINH PHÍ 100%)
// - Gắn R2 Binding: Variable name = R2_BUCKET -> chọn ĐÚNG Bucket cũ bản GAS
// - Variables (Settings -> Variables and Secrets):
//     PUBLIC_BASE_URL     = "https://pub-xxxx.r2.dev" (hoặc để trống để Worker tự phát qua /file/)
//     FIREBASE_PROJECT_ID = "thai-f992a"
//     FREE_TIER_CAP_GB    = "8.5"   (khóa cứng dưới 10 GB Free để 0đ phí)
// - Tính năng v2.0:
//   * GET / hoặc /status      -> kiểm tra kết nối & báo cáo dung lượng Free-Tier
//   * GET /file/<key>         -> phát trực tiếp ảnh/PDF từ R2 (tự khắc phục lỗi khi r2.dev chưa mở)
//   * POST /                  -> xác thực chữ ký RS256 Firebase JWT + khóa trần 8.5 GB + lưu vào R2
//   * DELETE /file/<key>      -> xóa tệp khỏi R2 khi dọn Thùng rác (yêu cầu Firebase JWT hợp lệ)
// ============================================================================
const ALLOWED_MIMES = new Set([
  'image/webp', 'image/jpeg', 'image/png', 'image/gif', 'application/pdf'
]);
const MAX_FILE_BYTES = 2 * 1024 * 1024; // Tối đa 2 MB / tệp (ảnh WebP thường ~50–350 KB)
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let jwksCache = { keys: new Map(), expiresAt: 0 };
let usageCache = { usedBytes: 0, objectCount: 0, expiresAt: 0 };

function buildCors(request, env) {
  const origin = request.headers.get('Origin') || '*';
  const allowList = String(env.ALLOWED_ORIGINS || '').trim();
  let allowOrigin = '*';
  if (allowList) {
    const allowed = allowList.split(',').map((s) => s.trim()).filter(Boolean);
    allowOrigin = allowed.includes(origin) ? origin : allowed[0] || '*';
  }
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
}

function base64UrlToBytes(b64u) {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '=');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function decodeJwtPart(b64u) {
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(b64u)));
  } catch {
    return null;
  }
}

async function getFirebasePublicKey(kid) {
  const now = Date.now();
  if (jwksCache.expiresAt > now && jwksCache.keys.has(kid)) {
    return jwksCache.keys.get(kid);
  }
  const resp = await fetch(JWKS_URL);
  if (!resp.ok) return null;
  const data = await resp.json();
  const nextKeys = new Map();
  for (const jwk of data.keys || []) {
    if (!jwk.kid) continue;
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    nextKeys.set(jwk.kid, key);
  }
  jwksCache = { keys: nextKeys, expiresAt: now + 55 * 60 * 1000 };
  return nextKeys.get(kid) || null;
}

async function verifyFirebaseIdToken(token, projectId) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const header = decodeJwtPart(parts[0]);
  const payload = decodeJwtPart(parts[1]);
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !header ||
    header.alg !== 'RS256' ||
    !header.kid ||
    !payload ||
    payload.aud !== projectId ||
    payload.iss !== \`https://securetoken.google.com/\${projectId}\` ||
    !payload.sub ||
    Number(payload.exp || 0) <= nowSec
  ) {
    return null;
  }
  const pubKey = await getFirebasePublicKey(header.kid);
  if (!pubKey) return null;
  const sigBytes = base64UrlToBytes(parts[2]);
  const signedData = new TextEncoder().encode(\`\${parts[0]}.\${parts[1]}\`);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pubKey, sigBytes, signedData);
  return valid ? payload : null;
}

async function computeBucketUsage(bucket, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && usageCache.expiresAt > now) {
    return { usedBytes: usageCache.usedBytes, objectCount: usageCache.objectCount };
  }
  let usedBytes = 0;
  let objectCount = 0;
  let cursor;
  let pages = 0;
  do {
    const res = await bucket.list({ cursor, limit: 1000 });
    for (const obj of res.objects) {
      usedBytes += Number(obj.size || 0);
      objectCount += 1;
    }
    cursor = res.truncated ? res.cursor : undefined;
    pages += 1;
  } while (cursor && pages < 60);
  usageCache = { usedBytes, objectCount, expiresAt: now + 60 * 1000 };
  return { usedBytes, objectCount };
}

function extractFileKeyFromPath(pathname) {
  const clean = decodeURIComponent(pathname || '/').replace(/^\\/+/, '');
  if (!clean || clean === 'status') return '';
  if (clean.startsWith('file/')) return clean.slice(5);
  if (/^(avatar|cover|gallery|documents)\\/.+/i.test(clean)) return clean;
  return '';
}

export default {
  async fetch(request, env) {
    const cors = buildCors(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (!env.R2_BUCKET) {
      return Response.json({ ok: false, error: 'Chưa gắn R2 Bucket Binding tên R2_BUCKET.' }, { status: 500, headers: cors });
    }

    const reqUrl = new URL(request.url);
    const capGb = Math.min(9.5, Math.max(1, Number(env.FREE_TIER_CAP_GB || 8.5)));
    const capBytes = Math.round(capGb * 1024 * 1024 * 1024);

    // 1. GET / HEAD -> phát tệp R2 (/file/<key> hoặc /<preset>/<name>) HOẶC trả JSON /status
    if (request.method === 'GET' || request.method === 'HEAD') {
      const fileKey = extractFileKeyFromPath(reqUrl.pathname);
      if (fileKey) {
        const obj = await env.R2_BUCKET.get(fileKey);
        if (!obj) {
          return new Response('Not Found', { status: 404, headers: cors });
        }
        const headers = new Headers(cors);
        obj.writeHttpMetadata(headers);
        if (!headers.get('Content-Type')) headers.set('Content-Type', 'application/octet-stream');
        if (!headers.get('Cache-Control')) headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        headers.set('ETag', obj.httpEtag);
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(request.method === 'HEAD' ? null : obj.body, { status: 200, headers });
      }

      const { usedBytes, objectCount } = await computeBucketUsage(env.R2_BUCKET, true);
      const remainingBytes = Math.max(0, capBytes - usedBytes);
      const percentUsed = Math.round((usedBytes / capBytes) * 1000) / 10;
      return Response.json({
        ok: true,
        workerVersion: '2.0',
        servesFiles: true,
        usedBytes,
        capBytes,
        remainingBytes,
        objectCount,
        percentUsed,
        freeTierLimitGB: 10,
      }, { headers: cors });
    }

    // 2. Xác thực chữ ký RS256 Firebase ID Token cho mọi thao tác ghi/xóa
    const projectId = String(env.FIREBASE_PROJECT_ID || '').trim();
    if (projectId) {
      const authHeader = request.headers.get('Authorization') || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const verified = token ? await verifyFirebaseIdToken(token, projectId) : null;
      if (!verified) {
        return Response.json({ ok: false, error: 'Unauthorized Firebase token' }, { status: 401, headers: cors });
      }
    }

    // 3. DELETE /file/<key> -> hỗ trợ dọn tệp R2 khi Quản trị xóa vĩnh viễn
    if (request.method === 'DELETE') {
      const fileKey = extractFileKeyFromPath(reqUrl.pathname);
      if (!fileKey) {
        return Response.json({ ok: false, error: 'Thiếu đường dẫn tệp cần xóa.' }, { status: 400, headers: cors });
      }
      const existing = await env.R2_BUCKET.head(fileKey);
      await env.R2_BUCKET.delete(fileKey);
      if (existing && usageCache.expiresAt > Date.now()) {
        usageCache.usedBytes = Math.max(0, usageCache.usedBytes - Number(existing.size || 0));
        usageCache.objectCount = Math.max(0, usageCache.objectCount - 1);
      }
      return Response.json({ ok: true, deletedKey: fileKey }, { headers: cors });
    }

    if (request.method !== 'POST') {
      return Response.json({ ok: false, error: 'Method Not Allowed' }, { status: 405, headers: cors });
    }

    const form = await request.formData();
    const file = form.get('file');
    const preset = String(form.get('preset') || 'gallery').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'gallery';
    if (!(file instanceof File)) {
      return Response.json({ ok: false, error: 'Thiếu tệp tải lên (file).' }, { status: 400, headers: cors });
    }

    // 4. Chỉ nhận Ảnh & PDF nhỏ — chặn Video nặng để bảo vệ 10 GB Free
    const mime = String(file.type || '').toLowerCase();
    if (!ALLOWED_MIMES.has(mime)) {
      return Response.json({ ok: false, error: 'R2 chỉ nhận Ảnh (WebP/JPG/PNG) & PDF nhỏ.' }, { status: 415, headers: cors });
    }
    if (file.size > MAX_FILE_BYTES) {
      return Response.json({ ok: false, error: 'Tệp vượt quá giới hạn 2 MB.' }, { status: 413, headers: cors });
    }

    // 5. Khóa trần cứng 8.5 GB (chừa 1.5 GB an toàn dưới mốc 10 GB Free)
    const { usedBytes } = await computeBucketUsage(env.R2_BUCKET, false);
    if (usedBytes + file.size > capBytes) {
      return Response.json({
        ok: false,
        error: \`Bucket đã chạm trần miễn phí \${capGb} GB — tự động dừng tải để không phát sinh phí.\`,
        usedBytes,
        capBytes,
      }, { status: 507, headers: cors });
    }

    const ext = mime === 'image/webp' ? 'webp'
      : mime === 'image/png' ? 'png'
      : mime === 'image/gif' ? 'gif'
      : mime === 'application/pdf' ? 'pdf' : 'jpg';
    const key = \`\${preset}/\${Date.now()}-\${crypto.randomUUID().slice(0, 8)}.\${ext}\`;

    await env.R2_BUCKET.put(key, file.stream(), {
      httpMetadata: {
        contentType: mime,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });

    usageCache.usedBytes += file.size;
    usageCache.objectCount += 1;

    const rawBase = String(env.PUBLIC_BASE_URL || '').trim().replace(/\\/+$/, '');
    let url = \`\${reqUrl.origin}/file/\${key}\`;
    if (rawBase) {
      try {
        const baseParsed = new URL(rawBase);
        const isPrivateS3Endpoint = baseParsed.hostname.toLowerCase().endsWith('.r2.cloudflarestorage.com');
        if (baseParsed.origin !== reqUrl.origin && !isPrivateS3Endpoint) {
          url = \`\${rawBase}/\${key}\`;
        }
      } catch {
        // Fallback to Worker /file/ URL when PUBLIC_BASE_URL is malformed
      }
    }
    return Response.json({
      ok: true,
      url,
      workerFileUrl: \`\${reqUrl.origin}/file/\${key}\`,
      key,
      sizeBytes: file.size,
    }, { headers: cors });
  },
};`;

export function getMediaStorageConfig(settings: ClanSetting[]): MediaStorageConfig {
  const r2Raw = settings.find((s) => s.key === R2_PUBLIC_BASE_SETTING_KEY)?.value ?? '';
  const epRaw = settings.find((s) => s.key === MEDIA_UPLOAD_ENDPOINT_SETTING_KEY)?.value ?? '';
  return {
    r2PublicBaseUrl: sanitizeExternalUrl(r2Raw).replace(/\/+$/, ''),
    uploadEndpointUrl: sanitizeExternalUrl(epRaw),
  };
}

// ============================================================================
// 2. Smart URL Normalizer (Google Drive, YouTube, Cloudflare R2, Safe Data URL)
// ============================================================================

export function isSafeDataImageUrl(raw?: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (trimmed.length > MAX_DATA_IMAGE_URL_CHARS) return false;
  return /^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}

export function sanitizeImageOrMediaUrl(
  raw?: string | null,
  options?: { allowDataImage?: boolean; allowR2?: boolean; allowLocalAsset?: boolean }
): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (options?.allowDataImage && isSafeDataImageUrl(trimmed)) {
    return trimmed;
  }
  return sanitizeExternalUrl(trimmed, {
    allowR2: options?.allowR2 ?? true,
    allowLocalAsset: options?.allowLocalAsset ?? true,
  });
}

export interface NormalizedMediaInput {
  url: string;
  thumbUrl?: string;
  mediaType: MediaType;
  source: MediaSource;
  convertedNote?: string;
}

/**
 * Normalizes pasted links (Google Drive share URLs, YouTube Watch/Shorts/youtu.be,
 * Cloudflare R2 `r2://` keys, direct image/video/PDF links) into reliable embed/render URLs.
 */
export function normalizeMediaLinkInput(
  rawUrl: string,
  preferredType: MediaType = 'image',
  r2PublicBaseUrl = '',
  preferredSourceHint = ''
): NormalizedMediaInput {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { url: '', mediaType: preferredType, source: 'url' };
  }

  // Already a safe compressed data:image URL
  if (isSafeDataImageUrl(trimmed)) {
    return {
      url: trimmed,
      mediaType: 'image',
      source: 'url',
      convertedNote: 'Ảnh nén tối ưu trực tiếp từ thiết bị',
    };
  }

  // Resolve r2://key when R2 public CDN base is configured
  if (trimmed.startsWith('r2://')) {
    const key = trimmed.replace(/^r2:\/\//, '').replace(/^\/+/, '');
    const resolved = r2PublicBaseUrl ? `${r2PublicBaseUrl.replace(/\/+$/, '')}/${key}` : trimmed;
    const isVid = isDirectVideoFileUrl(key) || preferredType === 'video';
    const isDoc = isDirectDocumentFileUrl(key) || preferredType === 'document';
    return {
      url: resolved,
      mediaType: isDoc ? 'document' : isVid ? 'video' : 'image',
      source: 'r2',
      convertedNote: r2PublicBaseUrl
        ? 'Đã ánh xạ qua tên miền Cloudflare R2'
        : 'Đường dẫn Cloudflare R2 (cần cấu hình HienThiR2Url để phát trực tiếp)',
    };
  }

  // Support bare Google Drive file IDs exported by legacy GAS sheets (20-64 chars, no spaces/slashes)
  const hintLower = preferredSourceHint.trim().toLowerCase();
  const looksLikeBareDriveId =
    /^[A-Za-z0-9_-]{22,64}$/.test(trimmed) &&
    !trimmed.includes('.') &&
    (hintLower.includes('drive') || /^[01][A-Za-z0-9_-]{24,44}$/.test(trimmed));
  if (looksLikeBareDriveId) {
    if (preferredType === 'video') {
      return {
        url: `https://drive.google.com/file/d/${trimmed}/view`,
        thumbUrl: `https://lh3.googleusercontent.com/d/${trimmed}=w640`,
        mediaType: 'video',
        source: 'drive_video',
        convertedNote: 'Đã chuyển ID Google Drive (GAS) sang link video',
      };
    }
    if (preferredType === 'document') {
      return {
        url: `https://drive.google.com/file/d/${trimmed}/view`,
        mediaType: 'document',
        source: 'drive',
        convertedNote: 'Đã chuyển ID Google Drive (GAS) sang tài liệu',
      };
    }
    return {
      url: `https://lh3.googleusercontent.com/d/${trimmed}=w2400`,
      thumbUrl: `https://lh3.googleusercontent.com/d/${trimmed}=w960`,
      mediaType: 'image',
      source: 'drive',
      convertedNote: 'Đã chuyển ID Google Drive (GAS) sang ảnh độ phân giải cao',
    };
  }

  const safeHttp = sanitizeExternalUrl(trimmed, { allowLocalAsset: true });
  if (!safeHttp) {
    return { url: '', mediaType: preferredType, source: 'url' };
  }

  // YouTube
  const ytId = extractYouTubeVideoId(safeHttp);
  if (ytId) {
    return {
      url: `https://www.youtube.com/watch?v=${ytId}`,
      thumbUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      mediaType: 'video',
      source: 'youtube',
      convertedNote: 'Đã tự động chuẩn hóa link YouTube & ảnh đại diện video',
    };
  }

  // Google Docs / Sheets / Slides -> Document
  if (/docs\.google\.com\/(document|spreadsheets|presentation)/i.test(safeHttp)) {
    return {
      url: safeHttp,
      mediaType: 'document',
      source: 'drive',
      convertedNote: 'Tài liệu Google Docs / Sheets',
    };
  }

  // Google Drive file share URL
  const driveId = extractGoogleDriveFileId(safeHttp);
  if (driveId) {
    if (preferredType === 'video') {
      return {
        url: `https://drive.google.com/file/d/${driveId}/view`,
        thumbUrl: `https://lh3.googleusercontent.com/d/${driveId}=w640`,
        mediaType: 'video',
        source: 'drive_video',
        convertedNote: 'Đã chuẩn hóa link Google Drive Video & ảnh xem trước',
      };
    }
    if (preferredType === 'document') {
      return {
        url: `https://drive.google.com/file/d/${driveId}/view`,
        mediaType: 'document',
        source: 'drive',
        convertedNote: 'Tài liệu lưu trữ trên Google Drive',
      };
    }
    // Image on Google Drive -> high-resolution lh3 direct image link (2400px full, 960px grid)
    return {
      url: `https://lh3.googleusercontent.com/d/${driveId}=w2400`,
      thumbUrl: `https://lh3.googleusercontent.com/d/${driveId}=w960`,
      mediaType: 'image',
      source: 'drive',
      convertedNote: 'Đã tự động chuyển link Google Drive sang ảnh độ phân giải cao',
    };
  }

  // Direct Document
  if (isDirectDocumentFileUrl(safeHttp)) {
    return {
      url: safeHttp,
      mediaType: 'document',
      source: /\.r2\.dev\b/i.test(safeHttp) ? 'r2' : 'url',
    };
  }

  // Direct Video
  if (isDirectVideoFileUrl(safeHttp)) {
    return {
      url: safeHttp,
      mediaType: 'video',
      source: /\.r2\.dev\b/i.test(safeHttp) ? 'r2' : 'url',
    };
  }

  return {
    url: safeHttp,
    mediaType: preferredType,
    source: /\.r2\.dev\b/i.test(safeHttp) ? 'r2' : 'url',
  };
}

// ============================================================================
// 3. Client-Side Image Compression & Upload Bridge (Computer / Mobile)
// ============================================================================

export type ImageUploadPreset = 'avatar' | 'cover' | 'gallery';

export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeKB: number;
  mimeType: string;
  originalName: string;
}

export function validateUploadFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  kind: 'image' | 'video',
  hasRemoteUploadEndpoint = false
): { ok: boolean; error?: string } {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();

  if (kind === 'image') {
    const isImg =
      mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|heic|bmp)$/i.test(name);
    if (!isImg) {
      return { ok: false, error: 'Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).' };
    }
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      return { ok: false, error: 'Ảnh gốc vượt quá 15 MB. Vui lòng chọn ảnh nhỏ hơn.' };
    }
    return { ok: true };
  }

  const isVid = mime.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(name);
  if (!isVid) {
    return { ok: false, error: 'Vui lòng chọn tệp video hợp lệ (MP4, WebM, MOV).' };
  }
  return {
    ok: false,
    error: hasRemoteUploadEndpoint
      ? 'Để giữ Cloudflare R2 100% miễn phí (dưới 10 GB), hệ thống chỉ lưu Ảnh sắc nét lên R2 và không đẩy Video nặng. Hãy đăng video lên YouTube (Không công khai) hoặc Google Drive rồi dán link ở mục "Video / Tài liệu PDF".'
      : 'Video dung lượng lớn không lưu trực tiếp vào Firestore. Hãy đăng video lên YouTube (Không công khai) hoặc Google Drive rồi dán link ở mục "Video / Tài liệu PDF".',
  };
}

export function scaleDimensionsPreservingRatio(
  width: number,
  height: number,
  factor: number,
  minLongSide = 320
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longSide = Math.max(safeW, safeH);
  if (longSide <= minLongSide) {
    return { width: safeW, height: safeH };
  }
  const effectiveFactor = Math.max(minLongSide / longSide, Math.min(1, factor));
  return {
    width: Math.max(64, Math.round(safeW * effectiveFactor)),
    height: Math.max(64, Math.round(safeH * effectiveFactor)),
  };
}

function buildImageDecodeError(file: Pick<File, 'name' | 'type'>): Error {
  const isHeic =
    /\.(heic|heif)$/i.test(file.name || '') ||
    /heic|heif/i.test(file.type || '');
  if (isHeic) {
    return new Error(
      'Trình duyệt hiện tại chưa hỗ trợ giải mã trực tiếp ảnh HEIC từ iPhone. Hãy chọn ảnh JPG/PNG/WebP hoặc bật Cài đặt iPhone → Camera → Định dạng → Tương thích nhất.'
    );
  }
  return new Error('Không thể đọc dữ liệu tệp hình ảnh này. Tệp có thể bị hỏng hoặc không đúng định dạng.');
}

export interface LocalImageInspection {
  objectUrl: string;
  width: number;
  height: number;
  sizeKB: number;
  originalName: string;
}

/**
 * Validates and decodes a local image File into a temporary blob: URL for instant preview
 * WITHOUT uploading anything to R2 until the user explicitly confirms Save.
 * Caller must revoke `objectUrl` via `URL.revokeObjectURL(info.objectUrl)` when done.
 */
export async function inspectLocalImageFile(
  file: File,
  hasRemoteUploadEndpoint = false
): Promise<LocalImageInspection> {
  const check = validateUploadFile(file, 'image', hasRemoteUploadEndpoint);
  if (!check.ok) {
    throw new Error(check.error || 'Tệp ảnh không hợp lệ.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(buildImageDecodeError(file));
      el.src = objectUrl;
    });
    return {
      objectUrl,
      width: img.naturalWidth || img.width || 0,
      height: img.naturalHeight || img.height || 0,
      sizeKB: Math.max(1, Math.round(file.size / 1024)),
      originalName: file.name,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Actively probes whether an image URL actually renders as a valid image in the browser
 * (catches misconfigured R2 public URLs returning JSON/HTML/403/404 before saving).
 */
export async function probeImageLoadable(url: string, timeoutMs = 8000): Promise<boolean> {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('data:image/')) return true;
  if (typeof Image === 'undefined') return true; // Non-browser (unit test) environment
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => finish((img.naturalWidth || img.width) > 0);
    img.onerror = () => finish(false);
    img.src = clean;
  });
}

export function detectR2ConfigMismatch(
  r2PublicBaseUrl?: string,
  uploadEndpointUrl?: string
): string | null {
  const cleanBase = sanitizeExternalUrl(r2PublicBaseUrl || '').replace(/\/+$/, '');
  const cleanEp = sanitizeExternalUrl(uploadEndpointUrl || '').replace(/\/+$/, '');
  if (cleanBase) {
    try {
      const baseUrl = new URL(cleanBase);
      if (baseUrl.hostname.toLowerCase().endsWith('.r2.cloudflarestorage.com')) {
        return 'SAI ĐỊA CHỈ R2: Đuôi ".r2.cloudflarestorage.com" là cổng S3 API nội bộ (riêng tư), trình duyệt KHÔNG xem ảnh được nên sẽ báo lỗi xem trước! Hãy đổi thành tên miền công khai dạng "https://pub-xxxx.r2.dev" (bật trong R2 Bucket → Settings → Public Development URL) HOẶC dùng "https://<worker>.workers.dev/file" (sau khi dán mã Worker v2.0).';
      }
      if (cleanEp) {
        const epUrl = new URL(cleanEp);
        if (baseUrl.origin === epUrl.origin && !/\/file$/i.test(baseUrl.pathname)) {
          return 'HienThiR2Url đang trùng gốc với MediaUploadEndpoint (Worker v1 trả JSON thống kê thay vì file ảnh). Hãy điền tên miền pub-xxxx.r2.dev hoặc dùng https://<worker>.workers.dev/file với Worker v2.0!';
        }
      }
    } catch {
      // Ignore malformed URL already handled elsewhere
    }
  }
  if (!cleanEp) return null;
  if (!cleanBase) {
    return 'Chưa điền tên miền công khai HienThiR2Url — Worker v2.0 sẽ tự phát ảnh qua /file/, nhưng nếu đang dùng Worker v1.0 ảnh sẽ không xem trước được.';
  }
  return null;
}

function getPresetBounds(preset: ImageUploadPreset): {
  maxWidth: number;
  maxHeight: number;
  targetMaxChars: number;
} {
  if (preset === 'avatar') {
    return { maxWidth: 640, maxHeight: 640, targetMaxChars: 150_000 };
  }
  if (preset === 'cover') {
    return { maxWidth: 1600, maxHeight: 960, targetMaxChars: 195_000 };
  }
  return { maxWidth: 1600, maxHeight: 1600, targetMaxChars: 205_000 };
}

/**
 * Resizes and compresses a local File (from computer or phone camera/gallery)
 * into a crisp, Firestore-safe WebP/JPEG data URL via HTML5 Canvas.
 */
export async function compressImageFileToDataUrl(
  file: File,
  preset: ImageUploadPreset = 'gallery'
): Promise<CompressedImageResult> {
  const check = validateUploadFile(file, 'image');
  if (!check.ok) {
    throw new Error(check.error || 'Tệp ảnh không hợp lệ.');
  }

  const bounds = getPresetBounds(preset);
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(buildImageDecodeError(file));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || 800;
    const naturalH = img.naturalHeight || img.height || 600;
    const ratio = Math.min(1, bounds.maxWidth / naturalW, bounds.maxHeight / naturalH);
    let targetW = Math.max(64, Math.round(naturalW * ratio));
    let targetH = Math.max(64, Math.round(naturalH * ratio));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ nén ảnh Canvas.');
    }

    const tryEncode = (w: number, h: number, mime: string, quality: number): string => {
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL(mime, quality);
    };

    // Prefer WebP when supported, fallback cleanly to JPEG
    let mime = 'image/webp';
    const probe = tryEncode(Math.min(targetW, 32), Math.min(targetH, 32), 'image/webp', 0.85);
    if (!probe.startsWith('data:image/webp')) {
      mime = 'image/jpeg';
    }

    let quality = 0.86;
    let dataUrl = tryEncode(targetW, targetH, mime, quality);

    // Adaptive quality & aspect-ratio-preserving scale pass staying strictly within Firestore 220k cap
    for (let attempt = 0; attempt < 9 && dataUrl.length > bounds.targetMaxChars; attempt++) {
      if (quality > 0.62) {
        quality = Math.max(0.62, Math.round((quality - 0.08) * 100) / 100);
      } else {
        const scaled = scaleDimensionsPreservingRatio(targetW, targetH, 0.85, 320);
        if (scaled.width === targetW && scaled.height === targetH) {
          quality = Math.max(0.45, Math.round((quality - 0.08) * 100) / 100);
        } else {
          targetW = scaled.width;
          targetH = scaled.height;
        }
      }
      dataUrl = tryEncode(targetW, targetH, mime, quality);
    }

    if (dataUrl.length > MAX_DATA_IMAGE_URL_CHARS) {
      throw new Error('Ảnh sau khi nén vẫn còn quá lớn so với giới hạn Firestore (215 KB). Vui lòng chọn ảnh nhẹ hơn hoặc kiểm tra kết nối R2.');
    }

    const sizeKB = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
    return {
      dataUrl,
      width: targetW,
      height: targetH,
      sizeKB,
      mimeType: mime,
      originalName: file.name,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface UploadedMediaResult {
  url: string;
  thumbUrl?: string;
  source: MediaSource;
  mediaType: MediaType;
  sizeKB: number;
  note: string;
  /** True when R2 returned an unviewable URL and pipeline automatically fell back to compact WebP */
  fallbackUsed?: boolean;
  /** Original R2 URL that failed to load (for admin diagnostics) */
  diagnosticUrl?: string;
}

export interface R2CompressedBlobResult {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  sizeKB: number;
  originalSizeKB: number;
  mimeType: string;
}

export function getR2PresetBounds(preset: ImageUploadPreset): {
  maxWidth: number;
  maxHeight: number;
  targetMaxBytes: number;
} {
  if (preset === 'avatar') {
    return { maxWidth: 720, maxHeight: 720, targetMaxBytes: 220 * 1024 };
  }
  if (preset === 'cover') {
    return { maxWidth: 2048, maxHeight: 1152, targetMaxBytes: 650 * 1024 };
  }
  return { maxWidth: 2400, maxHeight: 2400, targetMaxBytes: 850 * 1024 };
}

/**
 * Compresses a camera/phone photo into a razor-sharp 2K HD WebP Blob (~300–850 KB, max 2400px)
 * BEFORE uploading to Cloudflare R2 so the 10 GB Free Tier stores 12,000+ crystal-clear photos!
 */
export async function compressImageFileToR2Blob(
  file: File,
  preset: ImageUploadPreset = 'gallery'
): Promise<R2CompressedBlobResult> {
  const check = validateUploadFile(file, 'image', true);
  if (!check.ok) {
    throw new Error(check.error || 'Tệp ảnh không hợp lệ.');
  }

  const bounds = getR2PresetBounds(preset);
  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(buildImageDecodeError(file));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || 1600;
    const naturalH = img.naturalHeight || img.height || 1200;
    const ratio = Math.min(1, bounds.maxWidth / naturalW, bounds.maxHeight / naturalH);
    let targetW = Math.max(64, Math.round(naturalW * ratio));
    let targetH = Math.max(64, Math.round(naturalH * ratio));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ nén ảnh Canvas.');
    }

    const encodeBlob = (w: number, h: number, mime: string, quality: number): Promise<Blob | null> =>
      new Promise((resolve) => {
        canvas.width = w;
        canvas.height = h;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((b) => resolve(b), mime, quality);
      });

    let mime = 'image/webp';
    const probe = await encodeBlob(Math.min(targetW, 32), Math.min(targetH, 32), 'image/webp', 0.9);
    if (!probe || probe.type !== 'image/webp') {
      mime = 'image/jpeg';
    }

    let quality = 0.9;
    let blob = await encodeBlob(targetW, targetH, mime, quality);

    for (let attempt = 0; attempt < 6 && blob && blob.size > bounds.targetMaxBytes; attempt++) {
      if (quality > 0.74) {
        quality = Math.max(0.74, Math.round((quality - 0.05) * 100) / 100);
      } else {
        const scaled = scaleDimensionsPreservingRatio(targetW, targetH, 0.88, 640);
        targetW = scaled.width;
        targetH = scaled.height;
      }
      blob = await encodeBlob(targetW, targetH, mime, quality);
    }

    if (!blob) {
      throw new Error('Không thể nén ảnh WebP trước khi tải lên R2.');
    }
    if (blob.size > R2_MAX_COMPRESSED_FILE_BYTES) {
      throw new Error('Ảnh sau nén vẫn lớn hơn giới hạn 2 MB của kho R2.');
    }

    const ext = mime === 'image/webp' ? 'webp' : 'jpg';
    const cleanBase = (file.name || 'photo')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .slice(0, 48) || 'photo';

    return {
      blob,
      filename: `${cleanBase}.${ext}`,
      width: targetW,
      height: targetH,
      sizeKB: Math.max(1, Math.round(blob.size / 1024)),
      originalSizeKB,
      mimeType: mime,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 0.1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Checks connectivity, Worker v2.0 file-serving support & live Free-Tier Bucket usage on the configured Cloudflare R2 Worker.
 */
export async function checkR2WorkerHealth(
  uploadEndpointUrl: string,
  r2PublicBaseUrl?: string
): Promise<R2WorkerHealthStatus> {
  const safeEp = sanitizeExternalUrl(uploadEndpointUrl);
  if (!safeEp) {
    return {
      ok: false,
      usedBytes: 0,
      capBytes: R2_FREE_TIER_CAP_BYTES,
      remainingBytes: R2_FREE_TIER_CAP_BYTES,
      objectCount: 0,
      percentUsed: 0,
      message: 'Đường dẫn Endpoint R2 chưa hợp lệ (phải bắt đầu bằng https://).',
    };
  }
  try {
    const resp = await fetch(safeEp, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      return {
        ok: false,
        usedBytes: 0,
        capBytes: R2_FREE_TIER_CAP_BYTES,
        remainingBytes: R2_FREE_TIER_CAP_BYTES,
        objectCount: 0,
        percentUsed: 0,
        message: `Worker phản hồi HTTP ${resp.status}. Hãy kiểm tra lại đường dẫn hoặc cập nhật mã Worker mới nhất.`,
      };
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      usedBytes?: number;
      capBytes?: number;
      remainingBytes?: number;
      objectCount?: number;
      percentUsed?: number;
      servesFiles?: boolean;
      workerVersion?: string;
      error?: string;
    };
    if (data.ok === false) {
      return {
        ok: false,
        usedBytes: 0,
        capBytes: R2_FREE_TIER_CAP_BYTES,
        remainingBytes: R2_FREE_TIER_CAP_BYTES,
        objectCount: 0,
        percentUsed: 0,
        message: data.error || 'Worker báo lỗi cấu hình R2_BUCKET.',
      };
    }
    const usedBytes = Math.max(0, Number(data.usedBytes ?? 0));
    const capBytes = Math.max(1, Number(data.capBytes ?? R2_FREE_TIER_CAP_BYTES));
    const remainingBytes = Math.max(0, Number(data.remainingBytes ?? Math.max(0, capBytes - usedBytes)));
    const objectCount = Math.max(0, Number(data.objectCount ?? 0));
    const percentUsed =
      typeof data.percentUsed === 'number'
        ? data.percentUsed
        : Math.round((usedBytes / capBytes) * 1000) / 10;

    const servesFiles = Boolean(data.servesFiles);
    let configWarning = detectR2ConfigMismatch(r2PublicBaseUrl, safeEp) ?? undefined;
    if (!servesFiles && !configWarning) {
      configWarning =
        'Worker R2 đang chạy bản cũ (v1.0 chưa hỗ trợ phát ảnh trực tiếp qua /file/). Khuyến nghị sao chép & Deploy mã Worker v2.0 bên dưới để chống lỗi xem trước và tăng cường xác thực RS256.';
    }

    return {
      ok: true,
      usedBytes,
      capBytes,
      remainingBytes,
      objectCount,
      percentUsed,
      servesFiles,
      workerVersion: data.workerVersion || (servesFiles ? '2.0' : '1.0'),
      configWarning,
      message: `Kết nối R2 thành công${data.workerVersion ? ` (Worker v${data.workerVersion})` : ''}! Đang lưu ${objectCount} tệp (${formatStorageBytes(usedBytes)} / ${formatStorageBytes(capBytes)} trần miễn phí).`,
    };
  } catch {
    return {
      ok: false,
      usedBytes: 0,
      capBytes: R2_FREE_TIER_CAP_BYTES,
      remainingBytes: R2_FREE_TIER_CAP_BYTES,
      objectCount: 0,
      percentUsed: 0,
      message: 'Không kết nối được tới Endpoint R2 (kiểm tra URL hoặc CORS của Worker).',
    };
  }
}

/**
 * Unified Upload Pipeline:
 * 1. If `storageConfig.uploadEndpointUrl` (Cloudflare R2 Worker / GAS Bridge) is configured,
 *    compresses images to HD WebP (avatar ≤720px, cover ≤2048px, gallery ≤2400px) FIRST,
 *    uploads to R2, then actively probes that the returned public URL loads as a valid image.
 *    If the primary URL cannot render (e.g. R2 public access disabled or legacy Worker v1 mismatch),
 *    tries Worker `/file/<key>` and finally falls back cleanly to Firestore-safe compact WebP Data URL
 *    so the user is NEVER blocked from saving their photo!
 * 2. Otherwise for images, compresses via Canvas to compact WebP/JPEG data URL (≤215 KB).
 */
export async function processAndUploadMediaFile(
  file: File,
  preset: ImageUploadPreset,
  storageConfig?: MediaStorageConfig
): Promise<UploadedMediaResult> {
  const isVideo =
    (file.type || '').toLowerCase().startsWith('video/') ||
    /\.(mp4|webm|mov|m4v)$/i.test(file.name || '');

  const hasEndpoint = Boolean(storageConfig?.uploadEndpointUrl);
  const check = validateUploadFile(file, isVideo ? 'video' : 'image', hasEndpoint);
  if (!check.ok) {
    throw new Error(check.error || 'Tệp tải lên không hợp lệ.');
  }

  // Priority 1: Remote Cloudflare R2 Worker (HD WebP pre-compression + Free-Tier Hard Cap)
  if (hasEndpoint && storageConfig?.uploadEndpointUrl) {
    const compressed = await compressImageFileToR2Blob(file, preset);
    const formData = new FormData();
    formData.append('file', compressed.blob, compressed.filename);
    formData.append('preset', preset);
    const headers: Record<string, string> = {};
    if (storageConfig.getAuthToken) {
      try {
        const token = await storageConfig.getAuthToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        // Ignore optional auth token failure; Worker may allow public/CORS upload
      }
    }
    const resp = await fetch(storageConfig.uploadEndpointUrl, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!resp.ok) {
      if (resp.status === 507) {
        throw new Error(
          'Kho Cloudflare R2 đã chạm trần miễn phí an toàn (8.5 GB / 10 GB) để không phát sinh phí. Vui lòng dọn bớt tệp cũ trước khi tải thêm.'
        );
      }
      if (resp.status === 401 || resp.status === 403) {
        throw new Error(
          'Worker R2 từ chối quyền tải lên (HTTP 401/403). Hãy đảm bảo bạn đã đăng nhập và cấu hình đúng FIREBASE_PROJECT_ID = thai-f992a.'
        );
      }
      if (resp.status === 413) {
        throw new Error('Ảnh sau nén vẫn vượt giới hạn 2 MB của Worker R2.');
      }
      if (resp.status === 415) {
        throw new Error('Kho R2 chỉ tiếp nhận Ảnh (WebP/JPG/PNG) để bảo vệ gói 10 GB miễn phí.');
      }
      throw new Error(`Máy chủ lưu trữ R2/GAS trả về lỗi HTTP ${resp.status}.`);
    }
    const payload = (await resp.json()) as {
      url?: string;
      workerFileUrl?: string;
      thumbUrl?: string;
      publicUrl?: string;
      key?: string;
    };
    const r2Base = (storageConfig.r2PublicBaseUrl || '').replace(/\/+$/, '');
    const keyClean = String(payload.key || '').replace(/^\/+/, '');
    let workerFallbackUrl = sanitizeExternalUrl(payload.workerFileUrl || '');
    if (!workerFallbackUrl && keyClean) {
      try {
        const epOrigin = new URL(storageConfig.uploadEndpointUrl).origin;
        workerFallbackUrl = sanitizeExternalUrl(`${epOrigin}/file/${keyClean}`);
      } catch {
        workerFallbackUrl = '';
      }
    }

    const rawReturned =
      payload.url ||
      payload.publicUrl ||
      (keyClean && r2Base ? `${r2Base}/${keyClean}` : '') ||
      workerFallbackUrl;
    let finalUrl = sanitizeExternalUrl(rawReturned);
    if (!finalUrl) {
      throw new Error('Máy chủ lưu trữ không trả về đường dẫn HTTPS hợp lệ (kiểm tra biến PUBLIC_BASE_URL trên Worker).');
    }

    // Actively verify that the returned R2 URL actually renders as an image!
    let loadable = await probeImageLoadable(finalUrl);
    if (!loadable && workerFallbackUrl && workerFallbackUrl !== finalUrl) {
      const workerOk = await probeImageLoadable(workerFallbackUrl);
      if (workerOk) {
        finalUrl = workerFallbackUrl;
        loadable = true;
      }
    }

    if (!loadable) {
      // Automatic resilient fallback to Firestore-safe compact WebP so user is never stuck!
      const compactFallback = await compressImageFileToDataUrl(file, preset);
      return {
        url: compactFallback.dataUrl,
        source: 'url',
        mediaType: 'image',
        sizeKB: compactFallback.sizeKB,
        fallbackUsed: true,
        diagnosticUrl: finalUrl,
        note: `Link công khai R2 chưa mở hiển thị ảnh nên hệ thống đã tự chuyển sang bản WebP gọn (${compactFallback.sizeKB} KB) để bạn lưu ngay không bị gián đoạn. Quản trị hãy cập nhật R2 Worker v2.0 hoặc bật R2 Public Access.`,
      };
    }

    const safeThumb = sanitizeExternalUrl(payload.thumbUrl || '');
    const savedPct =
      compressed.originalSizeKB > compressed.sizeKB
        ? Math.round((1 - compressed.sizeKB / compressed.originalSizeKB) * 100)
        : 0;
    const isR2Hosted =
      /\.r2\.dev\b/i.test(finalUrl) ||
      /\.workers\.dev\/file\//i.test(finalUrl) ||
      Boolean(r2Base && finalUrl.startsWith(r2Base));
    return {
      url: finalUrl,
      thumbUrl: safeThumb || undefined,
      source: isR2Hosted ? 'r2' : 'url',
      mediaType: 'image',
      sizeKB: compressed.sizeKB,
      note:
        savedPct >= 10
          ? `Đã nén HD WebP ${compressed.width}×${compressed.height}px (${compressed.sizeKB} KB, gọn hơn ${savedPct}%) & tải lên Cloudflare R2`
          : `Đã nén HD WebP ${compressed.width}×${compressed.height}px (${compressed.sizeKB} KB) & tải lên Cloudflare R2`,
    };
  }

  // Priority 2: Instant Client-Side Compressed Image Upload
  const compressed = await compressImageFileToDataUrl(file, preset);
  return {
    url: compressed.dataUrl,
    source: 'url',
    mediaType: 'image',
    sizeKB: compressed.sizeKB,
    note: `Đã tối ưu ảnh ${compressed.width}×${compressed.height}px (${compressed.sizeKB} KB)`,
  };
}

// ============================================================================
// 4. GAS-Style 12-Month Yearly Clan Calendar Builder (Lịch năm dòng họ)
// ============================================================================

export type YearlyCalendarEntryKind = 'CLAN_MEMORIAL' | 'MEMORIAL' | 'EVENT' | 'BIRTHDAY';

export interface YearlyCalendarEntry {
  id: string;
  month: number;
  day: number;
  calendarType: 'lunar' | 'solar';
  isLunarLeap?: boolean;
  dateLabel: string;
  kind: YearlyCalendarEntryKind;
  title: string;
  subtitle: string;
  location?: string;
  relatedMemberId?: string;
  kinshipRole?: MemberKinshipRole;
  kinshipBadge?: string;
  relationNote?: string;
  lunarMonth?: number;
  lunarDay?: number;
  solarMonth?: number;
  solarDay?: number;
  nextSolarDateLabel?: string;
  daysUntil?: number;
}

export interface YearlyCalendarMonthGroup {
  month: number;
  monthLabel: string;
  entries: YearlyCalendarEntry[];
}

export function parseDayMonth(raw?: string): { day: number; month: number } | null {
  if (!raw) return null;
  const s = raw.trim();
  // Check ISO YYYY-MM-DD / YYYY/MM/DD first so year digits are never mistaken for day/month
  const iso = s.match(/^(\d{4})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{1,2})\b/);
  if (iso) {
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { day, month };
    }
    return null;
  }
  const m = s.match(/(?:^|\s)(\d{1,2})\s*[/-]\s*(\d{1,2})(?:\s*[/-]\s*\d{2,4})?(?:\b|$)/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { day, month };
}

function daysInSolarMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function nextSolarOccurrence(
  day: number,
  month: number,
  referenceDate: Date
): {
  solarDay: number;
  solarMonth: number;
  solarYear: number;
  daysUntil: number;
  solarFormatted: string;
} {
  const safeMonth = Math.min(12, Math.max(1, Math.round(month || 1)));
  const safeDay = Math.min(31, Math.max(1, Math.round(day || 1)));
  const refStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  for (const candYear of [referenceDate.getFullYear(), referenceDate.getFullYear() + 1]) {
    const clampedDay = Math.min(safeDay, daysInSolarMonth(candYear, safeMonth));
    const cand = new Date(candYear, safeMonth - 1, clampedDay);
    const diffDays = Math.round((cand.getTime() - refStart.getTime()) / 86400000);
    if (diffDays >= 0) {
      return {
        solarDay: clampedDay,
        solarMonth: safeMonth,
        solarYear: candYear,
        daysUntil: diffDays,
        solarFormatted: formatSolarDateVn(clampedDay, safeMonth, candYear),
      };
    }
  }

  return {
    solarDay: safeDay,
    solarMonth: safeMonth,
    solarYear: referenceDate.getFullYear(),
    daysUntil: 0,
    solarFormatted: formatSolarDateVn(safeDay, safeMonth, referenceDate.getFullYear()),
  };
}

function enrichOccurrenceMeta(
  entry: Omit<
    YearlyCalendarEntry,
    'lunarMonth' | 'lunarDay' | 'solarMonth' | 'solarDay' | 'nextSolarDateLabel' | 'daysUntil'
  >,
  referenceDate: Date
): YearlyCalendarEntry {
  if (entry.calendarType === 'lunar') {
    const occ = nextLunarOccurrence(entry.day, entry.month, Boolean(entry.isLunarLeap), referenceDate);
    return {
      ...entry,
      lunarMonth: entry.month,
      lunarDay: entry.day,
      solarMonth: occ?.solarMonth,
      solarDay: occ?.solarDay,
      nextSolarDateLabel: occ ? `${occ.solarFormatted} DL` : undefined,
      daysUntil: occ?.daysUntil,
    };
  }
  const occ = nextSolarOccurrence(entry.day, entry.month, referenceDate);
  return {
    ...entry,
    solarMonth: occ.solarMonth,
    solarDay: occ.solarDay,
    nextSolarDateLabel: `${occ.solarFormatted} DL`,
    daysUntil: occ.daysUntil,
  };
}

/**
 * Builds the 12-month Yearly Clan Calendar matching the legacy GAS Timeline/Calendar hub:
 * merges explicit `ClanEvent` records + deceased member memorial dates (`NgayMat_Am`)
 * + living member solar birthdays (`NgaySinh` when full dd/mm/yyyy or yyyy-mm-dd is recorded),
 * cleanly scoped by Nội tộc / Dâu-Rể / Cháu ngoại & Thông gia so distant external relatives
 * never clutter the clan calendar.
 *
 * Option 2A grouping:
 * - In `'ALL'` or `'solar'` mode, lunar entries are converted to their upcoming Solar date so
 *   all 12 groups align cleanly to real Solar months (while keeping the original ÂL label + DL date).
 * - In `'lunar'` mode, groups align strictly to Lunar months 1..12.
 */
export function buildYearlyCalendarMonths(
  events: ClanEvent[],
  members: Member[],
  lineageMap?: Record<string, LineageInfo>,
  options?: {
    kindFilter?: 'ALL' | YearlyCalendarEntryKind;
    calendarFilter?: 'ALL' | 'lunar' | 'solar';
    marriages?: Marriage[];
    kinshipScope?: TimelineKinshipScope;
    referenceDate?: Date;
  }
): YearlyCalendarMonthGroup[] {
  const referenceDate = options?.referenceDate ?? new Date();
  const activeMembers = members.filter((m) => !m.isDeleted);
  const allEntries: YearlyCalendarEntry[] = [];
  const memorialMemberIdsInEvents = new Set<string>();
  const safeLineageMap = lineageMap ?? {};
  const hasDxClan = hasIdentifiedDinhXuanClan(safeLineageMap);
  const kinshipScope: TimelineKinshipScope =
    options?.kinshipScope ?? (hasDxClan ? 'clan_family' : 'all_records');
  const kinshipMap = classifyAllMembersKinship(
    activeMembers,
    options?.marriages ?? [],
    safeLineageMap
  );

  for (const ev of events) {
    if (ev.relatedMemberId && (ev.category === 'CLAN_MEMORIAL' || ev.category === 'MEMORIAL')) {
      memorialMemberIdsInEvents.add(ev.relatedMemberId);
    }
    const relInfo = ev.relatedMemberId ? kinshipMap[ev.relatedMemberId] : undefined;
    // Explicit CLAN_MEMORIAL and clan-wide events (no relatedMemberId) are always kept;
    // member-specific non-clan events follow kinshipScope
    if (
      hasDxClan &&
      ev.relatedMemberId &&
      ev.category !== 'CLAN_MEMORIAL' &&
      relInfo &&
      !matchesKinshipScope(relInfo.role, kinshipScope)
    ) {
      continue;
    }

    const isLunar = ev.calendarType !== 'solar' && Boolean(ev.lunarDate);
    const dateLabel = isLunar
      ? `${ev.lunarDate || `${ev.day}/${ev.month}`} ÂL${ev.isLunarLeap ? ' (Nhuận)' : ''}`
      : `${ev.solarDate || `${ev.day}/${ev.month}`} DL`;

    allEntries.push(
      enrichOccurrenceMeta(
        {
          id: `ev-${ev.id}`,
          month: Math.max(1, Math.min(12, ev.month || 1)),
          day: Math.max(1, Math.min(31, ev.day || 1)),
          calendarType: isLunar ? 'lunar' : 'solar',
          isLunarLeap: ev.isLunarLeap,
          dateLabel,
          kind: ev.category,
          title: ev.title,
          subtitle:
            ev.description ||
            (ev.category === 'CLAN_MEMORIAL' ? 'Giỗ chung dòng họ' : 'Sự kiện dòng họ'),
          location: ev.location,
          relatedMemberId: ev.relatedMemberId,
          kinshipRole: relInfo?.role,
          kinshipBadge: relInfo?.badgeLabel,
          relationNote: relInfo?.relationNote,
        },
        referenceDate
      )
    );
  }

  for (const m of activeMembers) {
    const info = kinshipMap[m.id];
    const role: MemberKinshipRole = info?.role ?? 'blood';
    if (hasDxClan && !matchesKinshipScope(role, kinshipScope)) {
      continue;
    }

    const safeDoi = info?.safeDoiLabel ?? `Đời ${m.generation}`;
    const safeBranch = info?.safeBranchLabel ?? '';
    const branchSuffix = safeBranch ? ` · ${safeBranch}` : '';
    const deathYear = getMemberDeathYear(m);
    const birthYear = getMemberBirthYear(m);

    // Deceased members with recorded lunar memorial day
    if (!m.isLiving && m.lunarMemorialDate && !memorialMemberIdsInEvents.has(m.id)) {
      const dm = parseDayMonth(m.lunarMemorialDate);
      if (dm) {
        allEntries.push(
          enrichOccurrenceMeta(
            {
              id: `mem-gio-${m.id}`,
              month: dm.month,
              day: dm.day,
              calendarType: 'lunar',
              isLunarLeap: Boolean(m.isLunarLeapDeath),
              dateLabel: `${String(dm.day).padStart(2, '0')}/${String(dm.month).padStart(2, '0')} ÂL${
                m.isLunarLeapDeath ? ' (Nhuận)' : ''
              }`,
              kind: m.isClanMemorial ? 'CLAN_MEMORIAL' : 'MEMORIAL',
              title: `${m.isClanMemorial ? 'Giỗ dòng họ' : 'Ngày giỗ'}: ${m.fullName}`,
              subtitle: `${safeDoi}${branchSuffix}${deathYear ? ` · Mất năm ${deathYear}` : ''}`,
              location: m.burialPlace ? m.burialPlace.split('|')[0].trim() : undefined,
              relatedMemberId: m.id,
              kinshipRole: role,
              kinshipBadge: info?.badgeLabel,
              relationNote: info?.relationNote,
            },
            referenceDate
          )
        );
      }
    }

    // Living members with full birth date (dd/mm/yyyy or yyyy-mm-dd)
    if (m.isLiving && m.birthDate) {
      const dm = parseDayMonth(m.birthDate);
      if (dm) {
        allEntries.push(
          enrichOccurrenceMeta(
            {
              id: `mem-bday-${m.id}`,
              month: dm.month,
              day: dm.day,
              calendarType: 'solar',
              dateLabel: `${String(dm.day).padStart(2, '0')}/${String(dm.month).padStart(2, '0')} DL`,
              kind: 'BIRTHDAY',
              title: `Sinh nhật: ${m.fullName}`,
              subtitle: `${safeDoi}${branchSuffix}${birthYear ? ` · Sinh ${birthYear}` : ''}`,
              relatedMemberId: m.id,
              kinshipRole: role,
              kinshipBadge: info?.badgeLabel,
              relationNote: info?.relationNote,
            },
            referenceDate
          )
        );
      }
    }
  }

  const kindFilter = options?.kindFilter ?? 'ALL';
  const calendarFilter = options?.calendarFilter ?? 'ALL';
  const groupByLunar = calendarFilter === 'lunar';

  const filtered = allEntries.filter((item) => {
    if (kindFilter !== 'ALL' && item.kind !== kindFilter) return false;
    if (calendarFilter !== 'ALL' && item.calendarType !== calendarFilter) return false;
    return true;
  });

  const groups: YearlyCalendarMonthGroup[] = [];
  for (let month = 1; month <= 12; month++) {
    const entries = filtered
      .filter((e) => {
        const effMonth = groupByLunar ? (e.lunarMonth ?? e.month) : (e.solarMonth ?? e.month);
        return effMonth === month;
      })
      .sort((a, b) => {
        const aDay = groupByLunar ? (a.lunarDay ?? a.day) : (a.solarDay ?? a.day);
        const bDay = groupByLunar ? (b.lunarDay ?? b.day) : (b.solarDay ?? b.day);
        if (aDay !== bDay) return aDay - bDay;
        if (a.calendarType !== b.calendarType) return a.calendarType === 'lunar' ? -1 : 1;
        return a.title.localeCompare(b.title, 'vi');
      });
    groups.push({
      month,
      monthLabel: groupByLunar ? `Tháng ${month} Âm lịch` : `Tháng ${month}`,
      entries,
    });
  }

  return groups;
}

// ============================================================================
// 5. GAS KhoAnh Optimization: Duplicate Album Merge & Avatar Privatization
// ============================================================================

const AVATAR_KEYWORDS = [
  'daidien',
  'dai dien',
  'anh dai dien',
  'anhdaidien',
  'avatar',
  'chan dung',
  'chandung',
  'anh ho so',
  'profile photo',
];

export function canonicalUrlFingerprint(raw?: string, r2PublicBaseUrl?: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.startsWith('data:image/')) {
    return `data:${s.length}:${s.slice(0, 64)}:${s.slice(-64)}`;
  }
  const driveId = extractGoogleDriveFileId(s);
  if (driveId) return `drive:${driveId}`;

  // Normalize R2 protocol, Worker /file/ proxy paths, and R2 bucket keys into one canonical key
  let normalized = s;
  if (/^r2:\/\//i.test(normalized)) {
    const key = normalized.replace(/^r2:\/\//i, '').replace(/^\/+/, '');
    if (key) return `r2key:${key.replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase()}`;
  }
  if (r2PublicBaseUrl) {
    const cleanBase = r2PublicBaseUrl.trim().replace(/\/+$/, '').toLowerCase();
    if (cleanBase && normalized.toLowerCase().startsWith(`${cleanBase}/`)) {
      const key = normalized.slice(cleanBase.length + 1).replace(/[?#].*$/, '').replace(/\/+$/, '');
      if (key) return `r2key:${key.toLowerCase()}`;
    }
  }
  const r2PresetMatch = normalized.match(/(?:\/file\/|\/)((?:avatar|cover|gallery|documents)\/[^?#]+)/i);
  if (r2PresetMatch?.[1]) {
    return `r2key:${r2PresetMatch[1].replace(/\/+$/, '').toLowerCase()}`;
  }

  return normalized.replace(/^https?:\/\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
}

/**
 * Normalizes an album's dedup key so duplicate GAS/seed albums with identical title
 * (ignoring case, accents, extra whitespace) and same owner scope collapse into one.
 */
export function buildAlbumDedupKey(album: Pick<Album, 'title' | 'memberId'>): string {
  const normTitle = normalizeTextVi(album.title || '').replace(/\s+/g, ' ').trim();
  const ownerScope = (album.memberId ?? '').trim().toLowerCase();
  return `${ownerScope}::${normTitle}`;
}

/**
 * Determines whether a media item in `KhoAnh` is a personal avatar / portrait photo
 * (matches legacy GAS `LoaiAnh = DaiDien / Avatar`, avatar albums, `/avatar/` R2 path,
 * portrait titles, or any member's `photoUrl`).
 */
export function isAvatarMediaItem(
  item: MediaItem,
  members: Member[] = [],
  albums: Album[] = [],
  r2PublicBaseUrl?: string
): boolean {
  if (item.mediaType && item.mediaType !== 'image') return false;

  const photoTypeNorm = normalizeTextVi(item.photoType || '').replace(/[_-]+/g, ' ').trim();
  if (photoTypeNorm && AVATAR_KEYWORDS.some((kw) => photoTypeNorm.includes(kw))) {
    return true;
  }

  const titleNorm = normalizeTextVi(item.title || '').replace(/[_-]+/g, ' ').trim();
  if (
    titleNorm.startsWith('anh dai dien') ||
    titleNorm.startsWith('hinh dai dien') ||
    titleNorm.startsWith('avatar') ||
    titleNorm.startsWith('chan dung') ||
    titleNorm.startsWith('anh ho so') ||
    titleNorm.includes('anh dai dien') ||
    titleNorm.includes('hinh dai dien') ||
    titleNorm.includes('avatar')
  ) {
    return true;
  }

  if (item.albumId) {
    const album = albums.find((a) => a.id === item.albumId);
    const albumNorm = normalizeTextVi(album?.title || '').replace(/[_-]+/g, ' ').trim();
    if (
      albumNorm &&
      (albumNorm.includes('anh dai dien') ||
        albumNorm.includes('avatar') ||
        albumNorm.includes('chan dung'))
    ) {
      return true;
    }
  }

  // R2 preset /avatar/ folder (always generated by Avatar picker; guard against multi-person family shots)
  const rawUrl = String(item.url || '').trim();
  const taggedCount = Array.isArray(item.taggedMemberIds) ? item.taggedMemberIds.length : 0;
  if (
    taggedCount <= 1 &&
    (/(?:^r2:\/\/|\/file\/|\/)avatar\//i.test(rawUrl))
  ) {
    return true;
  }

  const itemFp = canonicalUrlFingerprint(item.url, r2PublicBaseUrl);
  if (itemFp && members.length > 0) {
    for (const m of members) {
      if (!m.photoUrl) continue;
      if (canonicalUrlFingerprint(m.photoUrl, r2PublicBaseUrl) === itemFp) {
        return true;
      }
    }
  }

  return false;
}

export interface AlbumDeduplicationPlan {
  keptAlbums: Album[];
  removedAlbumIds: string[];
  /** Map from removed duplicate albumId -> canonical surviving albumId */
  albumIdRemap: Record<string, string>;
  remappedMedia: MediaItem[];
  changedMediaIds: string[];
  duplicateGroupCount: number;
}

/**
 * Detects duplicate albums (same normalized title + owner scope), picks the richest canonical album
 * (most media items -> has description/cover -> lowest ID), and plans media remapping without data loss.
 */
export function planAlbumDeduplication(
  albums: Album[],
  media: MediaItem[]
): AlbumDeduplicationPlan {
  const mediaCountByAlbum = new Map<string, number>();
  for (const item of media) {
    if (!item.isDeleted && item.albumId) {
      mediaCountByAlbum.set(item.albumId, (mediaCountByAlbum.get(item.albumId) ?? 0) + 1);
    }
  }

  const groups = new Map<string, Album[]>();
  for (const alb of albums) {
    const key = buildAlbumDedupKey(alb);
    if (!key.endsWith('::')) {
      const list = groups.get(key) ?? [];
      list.push(alb);
      groups.set(key, list);
    } else {
      groups.set(`id:${alb.id}`, [alb]);
    }
  }

  const keptAlbums: Album[] = [];
  const removedAlbumIds: string[] = [];
  const albumIdRemap: Record<string, string> = {};
  let duplicateGroupCount = 0;

  for (const list of groups.values()) {
    if (list.length === 1) {
      keptAlbums.push(list[0]);
      continue;
    }
    duplicateGroupCount++;
    const sorted = [...list].sort((a, b) => {
      const countDiff = (mediaCountByAlbum.get(b.id) ?? 0) - (mediaCountByAlbum.get(a.id) ?? 0);
      if (countDiff !== 0) return countDiff;
      const descDiff = (b.description ? 1 : 0) - (a.description ? 1 : 0);
      if (descDiff !== 0) return descDiff;
      const coverDiff = (b.coverMediaId ? 1 : 0) - (a.coverMediaId ? 1 : 0);
      if (coverDiff !== 0) return coverDiff;
      return a.id.localeCompare(b.id);
    });

    const primary = { ...sorted[0] };
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      if (!primary.description && dup.description) primary.description = dup.description;
      if (!primary.coverMediaId && dup.coverMediaId) primary.coverMediaId = dup.coverMediaId;
      // If any duplicate album was marked private, preserve stricter visibility only when primary is empty
      albumIdRemap[dup.id] = primary.id;
      removedAlbumIds.push(dup.id);
    }
    keptAlbums.push(primary);
  }

  const changedMediaIds: string[] = [];
  const remappedMedia = media.map((item) => {
    if (item.albumId && albumIdRemap[item.albumId]) {
      changedMediaIds.push(item.id);
      return { ...item, albumId: albumIdRemap[item.albumId] };
    }
    return item;
  });

  return {
    keptAlbums,
    removedAlbumIds,
    albumIdRemap,
    remappedMedia,
    changedMediaIds,
    duplicateGroupCount,
  };
}

export interface AvatarPrivatizePlan {
  updatedMedia: MediaItem[];
  changedItems: MediaItem[];
  avatarAlbumsToPrivatize: Album[];
}

/**
 * Finds all active avatar/portrait media items that are currently `public` or `members`
 * and plans converting them to `visibility: 'private'` (plus any dedicated "Ảnh đại diện" albums).
 */
export function planPrivatizeAvatarMedia(
  media: MediaItem[],
  members: Member[],
  albums: Album[],
  r2PublicBaseUrl?: string
): AvatarPrivatizePlan {
  const changedItems: MediaItem[] = [];
  const updatedMedia = media.map((item) => {
    if (item.isDeleted) return item;
    if (isAvatarMediaItem(item, members, albums, r2PublicBaseUrl)) {
      const alreadyPrivateAvatar =
        item.visibility === 'private' &&
        normalizeTextVi(item.photoType || '').replace(/[_-]+/g, ' ').trim() === 'daidien';
      if (alreadyPrivateAvatar) return item;
      const next: MediaItem = {
        ...item,
        photoType: 'DaiDien',
        visibility: 'private',
      };
      changedItems.push(next);
      return next;
    }
    return item;
  });

  const avatarAlbumsToPrivatize = albums
    .filter((alb) => {
      if (alb.visibility === 'private') return false;
      const norm = normalizeTextVi(alb.title || '').replace(/[_-]+/g, ' ').trim();
      return norm.includes('anh dai dien') || norm.includes('avatar');
    })
    .map((alb) => ({ ...alb, visibility: 'private' as const }));

  return {
    updatedMedia,
    changedItems,
    avatarAlbumsToPrivatize,
  };
}

// ============================================================================
// 8. Media Deduplication Plan (GAS Parity: Gộp ảnh trùng lặp giữa Riêng tư & Công khai)
// ============================================================================

function hashShortString(str: string): string {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h) ^ str.charCodeAt(i);
  }
  return (h >>> 0).toString(36);
}

/**
 * Generates a canonical fingerprint for a MediaItem URL so duplicate uploads of the same
 * Drive file, YouTube video, R2/HTTPS image, or Data URL can be accurately grouped & merged.
 */
export function getCanonicalMediaFingerprint(
  item: Pick<MediaItem, 'url' | 'mediaType' | 'source' | 'docCategory' | 'fileFormat'>,
  r2PublicBaseUrl?: string
): string {
  const raw = String(item.url || '').trim();
  if (!raw) return '';

  const kind = isDocumentMedia(item) ? 'doc' : isVideoMedia(item) ? 'vid' : 'img';

  if (raw.startsWith('data:image/')) {
    return `${kind}:data:${raw.length}:${hashShortString(raw.slice(0, 256))}:${hashShortString(raw.slice(-256))}:${hashShortString(raw)}`;
  }

  const driveId = extractGoogleDriveFileId(raw);
  if (driveId) {
    return `${kind}:drive:${driveId}`;
  }

  const ytId = extractYouTubeVideoId(raw);
  if (ytId) {
    return `${kind}:yt:${ytId}`;
  }

  // Resolve r2:// prefix if present
  let resolved = raw;
  if (/^r2:\/\//i.test(resolved) && r2PublicBaseUrl) {
    resolved = `${r2PublicBaseUrl.replace(/\/+$/, '')}/${resolved.replace(/^r2:\/\//i, '').replace(/^\/+/, '')}`;
  }

  try {
    const parsed = new URL(resolved, 'https://tocpha.local');
    // Strip harmless cache-busting query params
    for (const k of ['t', 'v', 'cb', 'cache', 'sz', 'export', 'usp']) {
      parsed.searchParams.delete(k);
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    const cleanSearch = parsed.searchParams.toString();
    return `${kind}:url:${parsed.host.toLowerCase()}${cleanPath}${cleanSearch ? `?${cleanSearch}` : ''}`;
  } catch {
    return `${kind}:raw:${resolved.toLowerCase()}`;
  }
}

const VISIBILITY_RANK: Record<MediaVisibility, number> = {
  private: 1,
  members: 2,
  public: 3,
};

export interface MediaDeduplicationPlan {
  /** Surviving primary items that received merged metadata (tags, face pins, visibility, caption...) */
  updatedPrimaryItems: MediaItem[];
  /** Redundant duplicate media IDs to soft-delete */
  duplicateMediaIds: string[];
  /** Number of duplicate groups detected */
  duplicateGroupCount: number;
  /** Full updated media array with merged primaries and soft-deleted duplicates */
  mergedMedia: MediaItem[];
}

/**
 * Detects duplicate media items pointing to the exact same underlying image/video/document
 * (e.g. same family photo uploaded once as Public with 12 tags and once as Private with 1 tag)
 * and builds a non-destructive merge plan preserving all member tags, face pins, captions & albums.
 */
export function planMediaDeduplication(
  media: MediaItem[],
  members: Member[],
  albums: Album[],
  r2PublicBaseUrl?: string
): MediaDeduplicationPlan {
  const groups = new Map<string, MediaItem[]>();

  for (const item of media) {
    if (item.isDeleted) continue;
    const fp = getCanonicalMediaFingerprint(item, r2PublicBaseUrl);
    if (!fp) continue;
    const bucket = groups.get(fp);
    if (bucket) bucket.push(item);
    else groups.set(fp, [item]);
  }

  const primaryById = new Map<string, MediaItem>();
  const duplicateSet = new Set<string>();
  let duplicateGroupCount = 0;

  for (const group of groups.values()) {
    if (group.length <= 1) continue;
    duplicateGroupCount++;

    // Score each candidate: richest tags/pins/metadata & broader visibility wins
    const scoreItem = (it: MediaItem): number => {
      const pins = parseFaceTags(it.faceTagsJson).length;
      const tags = (it.taggedMemberIds ?? []).length;
      const visScore = VISIBILITY_RANK[it.visibility ?? 'public'] ?? 1;
      return (
        pins * 5 +
        tags * 4 +
        visScore * 3 +
        (it.caption?.trim() ? 2 : 0) +
        (it.yearTaken ? 2 : 0) +
        (it.albumId ? 1 : 0) +
        (it.title?.trim() ? 1 : 0)
      );
    };

    const sorted = [...group].sort((a, b) => {
      const diff = scoreItem(b) - scoreItem(a);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });

    const primary = sorted[0];
    const mergedTags = new Set<string>(primary.taggedMemberIds ?? []);
    const pinMap = new Map<string, FaceTagPin>();
    for (const p of parseFaceTags(primary.faceTagsJson)) {
      const key = p.id || normalizeTextVi(p.name);
      pinMap.set(key, p);
    }

    let bestCaption = primary.caption;
    let bestYear = primary.yearTaken;
    let bestAlbumId = primary.albumId;
    let bestMemberId = primary.memberId;
    let bestThumb = primary.thumbUrl;
    let bestPhotoType = primary.photoType;
    let broadestVis: MediaVisibility = primary.visibility ?? 'public';

    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      duplicateSet.add(dup.id);
      for (const mid of dup.taggedMemberIds ?? []) {
        if (mid) mergedTags.add(mid);
      }
      for (const p of parseFaceTags(dup.faceTagsJson)) {
        const key = p.id || normalizeTextVi(p.name);
        if (!pinMap.has(key)) pinMap.set(key, p);
      }
      if (!bestCaption?.trim() && dup.caption?.trim()) bestCaption = dup.caption;
      if (!bestYear && dup.yearTaken) bestYear = dup.yearTaken;
      if (!bestAlbumId && dup.albumId) bestAlbumId = dup.albumId;
      if (!bestMemberId && dup.memberId) bestMemberId = dup.memberId;
      if (!bestThumb && dup.thumbUrl) bestThumb = dup.thumbUrl;
      if (!bestPhotoType && dup.photoType) bestPhotoType = dup.photoType;

      const dupVis: MediaVisibility = dup.visibility ?? 'public';
      if ((VISIBILITY_RANK[dupVis] ?? 1) > (VISIBILITY_RANK[broadestVis] ?? 1)) {
        broadestVis = dupVis;
      }
    }

    // If all items in group are dedicated single-person avatars, preserve 'private'
    const allAvatar =
      mergedTags.size <= 1 &&
      group.every((it) => isAvatarMediaItem(it, members, albums, r2PublicBaseUrl));
    const finalVisibility: MediaVisibility = allAvatar ? 'private' : broadestVis;

    const mergedPins = Array.from(pinMap.values());
    const mergedPrimary: MediaItem = {
      ...primary,
      taggedMemberIds: Array.from(mergedTags),
      faceTagsJson: mergedPins.length > 0 ? serializeFaceTags(mergedPins) : primary.faceTagsJson,
      caption: bestCaption,
      yearTaken: bestYear,
      albumId: bestAlbumId,
      memberId: bestMemberId,
      thumbUrl: bestThumb,
      photoType: bestPhotoType,
      visibility: finalVisibility,
    };

    primaryById.set(primary.id, mergedPrimary);
  }

  const updatedPrimaryItems = Array.from(primaryById.values());
  const duplicateMediaIds = Array.from(duplicateSet);
  const mergedMedia = media.map((item) => {
    if (duplicateSet.has(item.id)) {
      return { ...item, isDeleted: true };
    }
    return primaryById.get(item.id) ?? item;
  });

  return {
    updatedPrimaryItems,
    duplicateMediaIds,
    duplicateGroupCount,
    mergedMedia,
  };
}

// ============================================================================
// 9. Safe Media Download Helper (No window.open / iframe-safe)
// ============================================================================

function slugifyDownloadName(title: string): string {
  const base = normalizeTextVi(title || 'tu-lieu-toc-pha')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || 'tu-lieu-toc-pha';
}

function inferDownloadExtension(url: string, item: MediaItem): string {
  if (url.startsWith('data:image/webp')) return 'webp';
  if (url.startsWith('data:image/png')) return 'png';
  if (url.startsWith('data:image/gif')) return 'gif';
  if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) return 'jpg';

  const clean = url.split('?')[0].split('#')[0];
  const m = clean.match(/\.([a-z0-9]{2,5})$/i);
  if (m) return m[1].toLowerCase();

  if (isDocumentMedia(item)) return (item.fileFormat || 'pdf').toLowerCase();
  if (isVideoMedia(item)) return 'mp4';
  return 'jpg';
}

function triggerAnchorDownload(href: string, filename: string, openInNewTabFallback = false): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  if (openInNewTabFallback) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Downloads an image, video, or document from the gallery safely to the user's device.
 * Handles Data URLs, Cloudflare R2 / HTTPS images (via Blob fetch when CORS permits),
 * and Google Drive direct download links without using `window.open`.
 */
export async function downloadMediaFile(
  item: MediaItem,
  r2PublicBaseUrl?: string
): Promise<{ ok: boolean; message: string }> {
  const raw = String(item.url || '').trim();
  if (!raw) {
    return { ok: false, message: 'Tư liệu này không có đường dẫn tệp để tải xuống.' };
  }

  let resolvedUrl = raw;
  if (/^r2:\/\//i.test(resolvedUrl) && r2PublicBaseUrl) {
    resolvedUrl = `${r2PublicBaseUrl.replace(/\/+$/, '')}/${resolvedUrl.replace(/^r2:\/\//i, '').replace(/^\/+/, '')}`;
  }

  const ext = inferDownloadExtension(resolvedUrl, item);
  const filename = `${slugifyDownloadName(item.title)}.${ext}`;

  // 1. Inline base64 Data URL -> instant native download
  if (resolvedUrl.startsWith('data:image/')) {
    triggerAnchorDownload(resolvedUrl, filename, false);
    return { ok: true, message: `Đang tải xuống "${filename}".` };
  }

  // 2. Google Drive -> direct export=download endpoint
  const driveId = extractGoogleDriveFileId(resolvedUrl);
  if (driveId) {
    const driveDlUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}`;
    triggerAnchorDownload(driveDlUrl, filename, true);
    return { ok: true, message: `Đang mở liên kết tải tệp gốc "${item.title}" từ Google Drive.` };
  }

  // 3. YouTube video cannot be downloaded directly
  if (extractYouTubeVideoId(resolvedUrl)) {
    triggerAnchorDownload(resolvedUrl, filename, true);
    return { ok: true, message: `Đã mở video YouTube "${item.title}" trong thẻ mới.` };
  }

  const safeUrl = sanitizeExternalUrl(resolvedUrl, { allowR2: true, allowLocalAsset: true });
  if (!safeUrl) {
    return { ok: false, message: 'Đường dẫn tệp không hợp lệ.' };
  }

  // 4. HTTPS / R2 / Local asset -> try blob fetch for true Save-As download, fallback to anchor
  try {
    const resp = await fetch(safeUrl, { mode: 'cors' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      triggerAnchorDownload(objUrl, filename, false);
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    }
    return { ok: true, message: `Đang tải xuống "${filename}".` };
  } catch {
    triggerAnchorDownload(safeUrl, filename, true);
    return { ok: true, message: `Đang mở tệp "${item.title}" để tải về máy.` };
  }
}

// ============================================================================
// 10. Media Sorting & Lightbox Zoom / Focus-to-Face Viewport Math
// ============================================================================

export type MediaSortMode = 'newest' | 'year_desc' | 'year_asc' | 'oldest' | 'people';

function extractMediaRecencyScore(item: MediaItem): number {
  // Prefer timestamp encoded in generated IDs like MED_M9K2X1A or MED_M9K2X1A_0
  const idMatch = String(item.id || '').match(/^MED_([0-9A-Z]{6,10})(?:_|$)/i);
  if (idMatch?.[1]) {
    const parsed = parseInt(idMatch[1], 36);
    // Reasonable ms epoch range (2020..2100)
    if (Number.isFinite(parsed) && parsed > 1_577_836_800_000 && parsed < 4_102_444_800_000) {
      return parsed;
    }
  }
  return (item.order ?? 0) * 1000;
}

export function sortMediaItems(items: MediaItem[], mode: MediaSortMode = 'newest'): MediaItem[] {
  const copy = [...items];
  const compareNewest = (a: MediaItem, b: MediaItem) => {
    const diff = extractMediaRecencyScore(b) - extractMediaRecencyScore(a);
    if (diff !== 0) return diff;
    const orderDiff = (b.order ?? 0) - (a.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return b.id.localeCompare(a.id);
  };

  if (mode === 'newest') {
    return copy.sort(compareNewest);
  }
  if (mode === 'oldest') {
    return copy.sort((a, b) => {
      const orderDiff = (a.order ?? 0) - (b.order ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return extractMediaRecencyScore(a) - extractMediaRecencyScore(b);
    });
  }
  if (mode === 'year_desc') {
    return copy.sort((a, b) => {
      const ya = Number(a.yearTaken) || 0;
      const yb = Number(b.yearTaken) || 0;
      if (ya !== yb) return yb - ya;
      return compareNewest(a, b);
    });
  }
  if (mode === 'year_asc') {
    return copy.sort((a, b) => {
      const ya = Number(a.yearTaken) || 99999;
      const yb = Number(b.yearTaken) || 99999;
      if (ya !== yb) return ya - yb;
      return compareNewest(a, b);
    });
  }
  // 'people': photos with most face pins + tagged members first
  return copy.sort((a, b) => {
    const pa = parseFaceTags(a.faceTagsJson).length + (a.taggedMemberIds?.length ?? 0);
    const pb = parseFaceTags(b.faceTagsJson).length + (b.taggedMemberIds?.length ?? 0);
    if (pa !== pb) return pb - pa;
    return compareNewest(a, b);
  });
}

export const LIGHTBOX_MIN_SCALE = 1;
export const LIGHTBOX_MAX_SCALE = 5;

export function clampLightboxScale(scale: number): number {
  if (!Number.isFinite(scale)) return LIGHTBOX_MIN_SCALE;
  return Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, Math.round(scale * 100) / 100));
}

/**
 * Clamps pan offsets (in px relative to center) so the zoomed image can reach every corner
 * without flying completely off-screen.
 */
export function clampLightboxPan(
  panX: number,
  panY: number,
  scale: number,
  imageWidth: number,
  imageHeight: number,
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number } {
  if (scale <= 1.01) return { x: 0, y: 0 };
  const scaledW = Math.max(1, imageWidth) * scale;
  const scaledH = Math.max(1, imageHeight) * scale;
  const maxX = Math.max(0, (scaledW - Math.max(1, viewportWidth)) / 2 + 48);
  const maxY = Math.max(0, (scaledH - Math.max(1, viewportHeight)) / 2 + 48);
  return {
    x: Math.min(maxX, Math.max(-maxX, Math.round(panX * 10) / 10)) || 0,
    y: Math.min(maxY, Math.max(-maxY, Math.round(panY * 10) / 10)) || 0,
  };
}

/**
 * Computes the (panX, panY) needed to center a face pin at (pinXPercent, pinYPercent)
 * inside the Lightbox viewport at a given target zoom scale (respecting rotation).
 */
export function computeFocusFacePan(
  pinXPercent: number,
  pinYPercent: number,
  targetScale: number,
  imageWidth: number,
  imageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  rotationDeg = 0
): { scale: number; x: number; y: number } {
  const scale = clampLightboxScale(targetScale);
  const localDx = ((pinXPercent - 50) / 100) * imageWidth;
  const localDy = ((pinYPercent - 50) / 100) * imageHeight;
  const rad = ((((rotationDeg % 360) + 360) % 360) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rotDx = localDx * cos - localDy * sin;
  const rotDy = localDx * sin + localDy * cos;

  // CSS transform: translate(panX, panY) scale(s) rotate(r) -> point at center when pan = -rot * s
  const rawX = -rotDx * scale;
  const rawY = -rotDy * scale;
  const isQuarterTurn = Math.abs(((rotationDeg % 180) + 180) % 180) === 90;
  const effW = isQuarterTurn ? imageHeight : imageWidth;
  const effH = isQuarterTurn ? imageWidth : imageHeight;
  const clamped = clampLightboxPan(rawX, rawY, scale, effW, effH, viewportWidth, viewportHeight);
  return { scale, x: clamped.x, y: clamped.y };
}


