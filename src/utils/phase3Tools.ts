import type {
  Album,
  ChronicleChapter,
  ClanEvent,
  ClanSetting,
  ClanTag,
  DocumentCategory,
  LineageInfo,
  Marriage,
  MediaItem,
  MediaSource,
  MediaType,
  Member,
  MemberPrivatePii,
  TagAssignment,
} from '../types/genealogy';
import { normalizeVietnamese } from './genealogy';
import { buildBurialDirectory, summarizeBurialDirectory } from './x4Tools';
import { LIMITS, sanitizeExternalUrl } from './validation';

// ==================== 1. VIDEO V4 & FACE TAGS ENGINE ====================

export interface FaceTagPin {
  id: string;
  name: string;
  x: number; // 0..100 percentage from left
  y: number; // 0..100 percentage from top
}

export interface VideoPlaybackInfo {
  isVideo: boolean;
  kind: 'youtube' | 'drive' | 'html5' | 'r2_relay' | 'external';
  source: MediaSource;
  badgeLabel: string;
  embedUrl?: string;
  directUrl?: string;
  watchUrl: string;
  autoThumbUrl?: string;
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?(?:[^#]*&)?v=)([a-zA-Z0-9_-]{11})/i,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/i,
    /(?:youtube\.com\/(?:embed|shorts|live)\/)([a-zA-Z0-9_-]{11})/i,
    /(?:youtube-nocookie\.com\/embed\/)([a-zA-Z0-9_-]{11})/i,
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m && m[1]) return m[1];
  }
  return null;
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/i,
    /drive\.google\.com\/open\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/i,
    /drive\.google\.com\/uc\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/i,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/i,
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m && m[1]) return m[1];
  }
  return null;
}

export function isDirectVideoFileUrl(rawUrl: string): boolean {
  const url = String(rawUrl || '').trim().toLowerCase();
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(url);
}

export function isDirectImageFileUrl(rawUrl: string): boolean {
  const url = String(rawUrl || '').trim().toLowerCase();
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  return /\.(webp|jpe?g|png|gif|bmp|avif|svg)(\?|#|$)/i.test(url);
}

export function resolveR2MediaUrl(rawUrl: string | undefined, r2PublicBaseUrl?: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^r2:\/\//i.test(trimmed)) {
    const cleanBase = String(r2PublicBaseUrl || '').trim().replace(/\/+$/, '');
    if (!cleanBase) return trimmed;
    const key = trimmed.replace(/^r2:\/\//i, '').replace(/^\/+/, '');
    return key ? `${cleanBase}/${key}` : trimmed;
  }
  return trimmed;
}

export const DOC_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  GIA_PHA_CO: 'Gia phả cổ / Hán Nôm',
  SAC_PHONG: 'Sắc phong / Bằng khen',
  HOI_KY: 'Hồi ký / Thư từ',
  CHUNG_CHI: 'Giấy tờ / Chứng chỉ',
  KHAC: 'Tài liệu lưu trữ khác',
};

export function formatDocCategoryLabel(category?: DocumentCategory | string): string {
  if (!category) return DOC_CATEGORY_LABELS.KHAC;
  return DOC_CATEGORY_LABELS[category as DocumentCategory] ?? DOC_CATEGORY_LABELS.KHAC;
}

export function detectDocumentFormat(rawUrl: string): string {
  const url = String(rawUrl || '').trim().toLowerCase();
  if (!url) return 'LINK';
  if (/\.pdf(\?|#|$)/i.test(url)) return 'PDF';
  if (/\.docx?(\?|#|$)/i.test(url)) return 'DOCX';
  if (/\.xlsx?(\?|#|$)/i.test(url)) return 'XLSX';
  if (/docs\.google\.com\/document/i.test(url)) return 'GDOC';
  if (/docs\.google\.com\/spreadsheets/i.test(url)) return 'GSHEET';
  if (/drive\.google\.com/i.test(url)) return 'DRIVE';
  return 'LINK';
}

export function isDirectDocumentFileUrl(rawUrl: string): boolean {
  const url = String(rawUrl || '').trim().toLowerCase();
  if (!url) return false;
  return (
    /\.(pdf|docx?|xlsx?|pptx?)(\?|#|$)/i.test(url) ||
    /docs\.google\.com\/(document|spreadsheets|presentation)/i.test(url)
  );
}

export function isDocumentMedia(item: Partial<MediaItem> | null | undefined): boolean {
  if (!item) return false;
  if (item.mediaType === 'document') return true;
  if (item.mediaType === 'video' || item.mediaType === 'image') return false;
  return isDirectDocumentFileUrl(String(item.url || ''));
}

export function getDocumentPreviewUrl(rawUrl: string): string | null {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl) return null;
  const driveId = extractGoogleDriveFileId(safeUrl);
  if (driveId) {
    return `https://drive.google.com/file/d/${driveId}/preview`;
  }
  const gdocMatch = safeUrl.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i);
  if (gdocMatch) {
    return `https://docs.google.com/${gdocMatch[1]}/d/${gdocMatch[2]}/preview`;
  }
  return null;
}

export function isVideoMedia(item: Partial<MediaItem> | null | undefined): boolean {
  if (!item) return false;
  if (item.mediaType === 'document' || item.mediaType === 'image') return false;
  if (item.mediaType === 'video') return true;
  if (item.source === 'youtube' || item.source === 'drive_video') {
    return true;
  }
  const url = String(item.url || '').trim();
  if (!url) return false;
  if (extractYouTubeVideoId(url)) return true;
  if (isDirectVideoFileUrl(url)) return true;
  if (isDirectImageFileUrl(url) || isDirectDocumentFileUrl(url)) return false;
  return false;
}

export function detectMediaSource(
  rawUrl: string,
  mediaType: MediaType,
  r2PublicBaseUrl?: string
): MediaSource {
  const url = String(rawUrl || '').trim();
  if (mediaType !== 'document' && extractYouTubeVideoId(url)) return 'youtube';
  const cleanR2Base = String(r2PublicBaseUrl || '').trim().replace(/\/+$/, '');
  if (
    url.startsWith('r2://') ||
    /\.r2\.dev\b/i.test(url) ||
    /\.workers\.dev\/file\//i.test(url) ||
    (cleanR2Base && url.startsWith(cleanR2Base))
  ) {
    return 'r2';
  }
  if (extractGoogleDriveFileId(url) || /drive\.google\.com|docs\.google\.com/i.test(url)) {
    return mediaType === 'video' ? 'drive_video' : 'drive';
  }
  return 'url';
}

export function formatVideoDuration(raw?: string | number): string {
  if (raw === undefined || raw === null) return '';
  const text = String(raw).trim();
  if (!text) return '';
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(text)) return text;
  const secsTotal = Number.parseInt(text, 10);
  if (!Number.isFinite(secsTotal) || secsTotal <= 0) return '';
  const hrs = Math.floor(secsTotal / 3600);
  const mins = Math.floor((secsTotal % 3600) / 60);
  const secs = secsTotal % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

export function parseVideoPlayback(
  item: Pick<MediaItem, 'url' | 'mediaType' | 'source' | 'thumbUrl'>,
  r2PublicBaseUrl?: string
): VideoPlaybackInfo {
  const rawUrl = String(item.url || '').trim();
  const resolvedRaw = resolveR2MediaUrl(rawUrl, r2PublicBaseUrl);
  const safeThumb =
    sanitizeExternalUrl(resolveR2MediaUrl(item.thumbUrl, r2PublicBaseUrl), {
      allowLocalAsset: true,
      allowDataImage: true,
    }) || undefined;
  const video = isVideoMedia(item);

  // Fast-path for images & documents: never misclassify R2 images as video clips
  if (!video) {
    const safeUrl = sanitizeExternalUrl(resolvedRaw, {
      allowR2: true,
      allowLocalAsset: true,
      allowDataImage: true,
    });
    return {
      isVideo: false,
      kind: 'external',
      source: item.source ?? 'url',
      badgeLabel: isDocumentMedia(item) ? 'Tài liệu' : 'Ảnh',
      watchUrl: safeUrl,
      autoThumbUrl: safeThumb,
    };
  }

  const ytId = extractYouTubeVideoId(resolvedRaw);
  if (ytId) {
    return {
      isVideo: true,
      kind: 'youtube',
      source: 'youtube',
      badgeLabel: 'YouTube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
      watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
      autoThumbUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
    };
  }

  if (resolvedRaw.startsWith('r2://')) {
    const safeR2 = sanitizeExternalUrl(resolvedRaw, { allowR2: true });
    return {
      isVideo: true,
      kind: 'r2_relay',
      source: 'r2',
      badgeLabel: 'Clip R2',
      watchUrl: safeR2,
      autoThumbUrl: safeThumb,
    };
  }

  const safeHttpUrl = sanitizeExternalUrl(resolvedRaw);

  if (
    safeHttpUrl &&
    (/\.r2\.dev\b/i.test(safeHttpUrl) || item.source === 'r2')
  ) {
    return {
      isVideo: true,
      kind: 'html5',
      source: 'r2',
      badgeLabel: 'Clip R2',
      directUrl: safeHttpUrl,
      watchUrl: safeHttpUrl,
      autoThumbUrl: safeThumb,
    };
  }

  const driveId = extractGoogleDriveFileId(safeHttpUrl);
  if (driveId && (video || item.source === 'drive_video')) {
    return {
      isVideo: true,
      kind: 'drive',
      source: 'drive_video',
      badgeLabel: 'Drive Video',
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      watchUrl: `https://drive.google.com/file/d/${driveId}/view`,
      autoThumbUrl: safeThumb,
    };
  }

  if (safeHttpUrl && isDirectVideoFileUrl(safeHttpUrl)) {
    return {
      isVideo: true,
      kind: 'html5',
      source: item.source ?? 'url',
      badgeLabel: 'Video MP4',
      directUrl: safeHttpUrl,
      watchUrl: safeHttpUrl,
      autoThumbUrl: safeThumb,
    };
  }

  return {
    isVideo: true,
    kind: 'external',
    source: item.source ?? 'url',
    badgeLabel: 'Video',
    directUrl: safeHttpUrl || undefined,
    watchUrl: safeHttpUrl,
    autoThumbUrl: safeThumb,
  };
}

/**
 * Upgrades Google Drive / lh3.googleusercontent.com image URLs to a crisp target width
 * (avoiding tiny =w400 / =w480 / =s400 thumbnails imported from legacy GAS sheets).
 */
export function upgradeGoogleDriveImageUrl(rawUrl: string, targetWidth: number): string {
  const safe = rawUrl.trim();
  if (!safe) return safe;

  // Case 1: lh3.googleusercontent.com/d/<ID>=w480 or =s400 or bare
  const lh3Match = safe.match(
    /^(https:\/\/lh3\.googleusercontent\.com\/(?:u\/\d+\/)?d\/[A-Za-z0-9_-]{15,})(?:=[^/?#]*)?(.*)$/i
  );
  if (lh3Match) {
    return `${lh3Match[1]}=w${targetWidth}${lh3Match[2] || ''}`;
  }

  // Case 2: drive.google.com/thumbnail?id=<ID>&sz=w400 or drive.google.com/file/d/<ID>/view
  const driveId = extractGoogleDriveFileId(safe);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}=w${targetWidth}`;
  }

  return safe;
}

/**
 * Returns the sharpest display URL for Lightbox & Desktop Liveshow (up to 2400px for Drive images).
 */
export function getMediaHighResUrl(
  item: Pick<MediaItem, 'url' | 'thumbUrl'>,
  maxWidth = 2400,
  r2PublicBaseUrl?: string
): string {
  const resolvedUrl = resolveR2MediaUrl(item.url, r2PublicBaseUrl);
  const safeUrl = sanitizeExternalUrl(resolvedUrl, {
    allowLocalAsset: true,
    allowDataImage: true,
  });
  if (safeUrl) {
    return upgradeGoogleDriveImageUrl(safeUrl, maxWidth);
  }
  const resolvedThumb = resolveR2MediaUrl(item.thumbUrl, r2PublicBaseUrl);
  const fallbackThumb = sanitizeExternalUrl(resolvedThumb, {
    allowLocalAsset: true,
    allowDataImage: true,
  });
  return fallbackThumb ? upgradeGoogleDriveImageUrl(fallbackThumb, maxWidth) : '';
}

export function getMediaThumbnailUrl(
  item: MediaItem,
  r2PublicBaseUrl?: string
): string | null {
  const resolvedThumb = resolveR2MediaUrl(item.thumbUrl, r2PublicBaseUrl);
  const safeThumb = sanitizeExternalUrl(resolvedThumb, {
    allowLocalAsset: true,
    allowDataImage: true,
  });
  if (safeThumb) {
    if (isVideoMedia(item)) return safeThumb;
    return upgradeGoogleDriveImageUrl(safeThumb, 960);
  }
  if (isDocumentMedia(item)) return null;
  if (isVideoMedia(item)) {
    const info = parseVideoPlayback(item, r2PublicBaseUrl);
    return info.autoThumbUrl ?? null;
  }
  const resolvedUrl = resolveR2MediaUrl(item.url, r2PublicBaseUrl);
  const safeUrl = sanitizeExternalUrl(resolvedUrl, {
    allowLocalAsset: true,
    allowDataImage: true,
  });
  if (!safeUrl) return null;
  return upgradeGoogleDriveImageUrl(safeUrl, 960);
}

export function parseFaceTags(rawJson?: string): FaceTagPin[] {
  if (!rawJson || !rawJson.trim()) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const out: FaceTagPin[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const id = String((entry as Record<string, unknown>).id ?? '').trim();
      const name = String((entry as Record<string, unknown>).name ?? '').trim();
      const xRaw = Number((entry as Record<string, unknown>).x);
      const yRaw = Number((entry as Record<string, unknown>).y);
      if (!id || !Number.isFinite(xRaw) || !Number.isFinite(yRaw)) continue;
      out.push({
        id,
        name: name || id,
        x: Math.min(98, Math.max(2, Math.round(xRaw * 10) / 10)),
        y: Math.min(98, Math.max(2, Math.round(yRaw * 10) / 10)),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeFaceTags(pins: FaceTagPin[]): string {
  const clean = pins.slice(0, 30).map((p) => ({
    id: p.id,
    name: p.name.slice(0, 80),
    x: Math.min(98, Math.max(2, Math.round(p.x * 10) / 10)),
    y: Math.min(98, Math.max(2, Math.round(p.y * 10) / 10)),
  }));
  return clean.length > 0 ? JSON.stringify(clean) : '';
}

export function canUseAsProfileImage(item: MediaItem): boolean {
  return !isVideoMedia(item) && !isDocumentMedia(item) && Boolean(item.url?.trim());
}

// ==================== 2. CHRONICLE (LỊCH SỬ DÒNG HỌ) ENGINE ====================

export function searchChronicles(
  chapters: ChronicleChapter[],
  queryText: string,
  sectionFilter: string
): ChronicleChapter[] {
  const q = normalizeVietnamese(queryText);
  return [...chapters]
    .filter((ch) => {
      if (sectionFilter !== 'ALL' && ch.section !== sectionFilter) return false;
      if (!q) return true;
      const hay = normalizeVietnamese(
        `${ch.title} ${ch.section ?? ''} ${ch.period ?? ''} ${ch.summary ?? ''} ${ch.content}`
      );
      return hay.includes(q);
    })
    .sort((a, b) => a.order - b.order);
}

export function buildChronicleZaloSummary(chapter: ChronicleChapter): string {
  const lines: string[] = [
    `📜 ĐINH XUÂN TỘC PHẢ — ${chapter.title.toUpperCase()}`,
  ];
  if (chapter.period) lines.push(`• Giai đoạn: ${chapter.period}`);
  if (chapter.summary) lines.push(`• Tóm lược: ${chapter.summary}`);
  lines.push('');
  const cleanBody = chapter.content.trim();
  const excerpt =
    cleanBody.length > 900 ? `${cleanBody.slice(0, 900).trim()}…` : cleanBody;
  lines.push(excerpt);
  lines.push('');
  lines.push('— Trích từ Biên niên Lịch sử Dòng họ Đinh Xuân');
  return lines.join('\n');
}

export function validateChronicleInput(input: Partial<ChronicleChapter>): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const title = (input.title ?? '').trim();
  if (title.length < 2 || title.length > 160) {
    errors.title = 'Tiêu đề chương cần từ 2 đến 160 ký tự.';
  }
  const content = (input.content ?? '').trim();
  if (content.length < 10 || content.length > 6000) {
    errors.content = 'Nội dung biên niên cần từ 10 đến 6.000 ký tự.';
  }
  const order = Number(input.order);
  if (!Number.isInteger(order) || order < 1 || order > 200) {
    errors.order = 'Thứ tự mục lục phải là số nguyên từ 1 đến 200.';
  }
  if ((input.summary ?? '').trim().length > 400) {
    errors.summary = 'Tóm tắt tối đa 400 ký tự.';
  }
  if ((input.period ?? '').trim().length > 80) {
    errors.period = 'Niên đại tối đa 80 ký tự.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateClanTagInput(input: Partial<ClanTag>): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const name = (input.name ?? '').trim();
  if (name.length < 1 || name.length > LIMITS.tagNameMax) {
    errors.name = `Tên thẻ cần từ 1 đến ${LIMITS.tagNameMax} ký tự.`;
  }
  const color = (input.color ?? '').trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
    errors.color = 'Mã màu phải có định dạng hợp lệ (vd: #065f46).';
  }
  if ((input.description ?? '').trim().length > LIMITS.tagDescMax) {
    errors.description = `Mô tả thẻ tối đa ${LIMITS.tagDescMax} ký tự.`;
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

// ==================== 3. 7-POINT DATA HEALTH CHECK & BACKUP v4.2 ====================

export interface HealthCheckItem {
  id: number;
  title: string;
  status: 'PASS' | 'WARN';
  detail: string;
}

export interface GenealogyHealthReport {
  checkedAt: string;
  passCount: number;
  totalCount: number;
  checks: HealthCheckItem[];
}

export function runGenealogyHealthCheck(params: {
  members: Member[];
  marriages: Marriage[];
  tags: ClanTag[];
  tagAssignments: TagAssignment[];
  albums: Album[];
  media: MediaItem[];
  events: ClanEvent[];
  chronicles: ChronicleChapter[];
  lineageMap: Record<string, LineageInfo>;
}): GenealogyHealthReport {
  const {
    members,
    marriages,
    tags,
    tagAssignments,
    albums,
    media,
    events,
    chronicles,
    lineageMap,
  } = params;

  const activeMembers = members.filter((m) => !m.isDeleted);
  const memberIds = new Set(activeMembers.map((m) => m.id));
  const checks: HealthCheckItem[] = [];

  // 1. Hồ sơ & Trùng mã ID
  const seenIds = new Set<string>();
  let dupIds = 0;
  let missingName = 0;
  for (const m of activeMembers) {
    if (seenIds.has(m.id)) dupIds++;
    seenIds.add(m.id);
    if (!m.fullName || m.fullName.trim().length < 2) missingName++;
  }
  checks.push({
    id: 1,
    title: '1. Hồ sơ Thành viên & Tính duy nhất mã ID',
    status: activeMembers.length > 0 && dupIds === 0 && missingName === 0 ? 'PASS' : 'WARN',
    detail: `${activeMembers.length} hồ sơ hoạt động · Trùng mã: ${dupIds} · Thiếu họ tên: ${missingName}`,
  });

  // 2. Toàn vẹn đồ thị phả hệ (không vòng lặp, không cha/mẹ mồ côi)
  let cycleCount = 0;
  let orphanParentRefs = 0;
  for (const m of activeMembers) {
    const info = lineageMap[m.id];
    if (info?.hasCycle) cycleCount++;
    if (m.fatherId && !memberIds.has(m.fatherId)) orphanParentRefs++;
    if (m.motherId && !memberIds.has(m.motherId)) orphanParentRefs++;
  }
  checks.push({
    id: 2,
    title: '2. Toàn vẹn đồ thị Phả hệ (Cha/Mẹ & Chu trình)',
    status: cycleCount === 0 && orphanParentRefs === 0 ? 'PASS' : 'WARN',
    detail: `Vòng lặp huyết thống: ${cycleCount} · Liên kết cha/mẹ chưa có hồ sơ: ${orphanParentRefs}`,
  });

  // 3. Hôn nhân (HonNhan) & Liên kết hợp lệ + kiểm tra năm cưới/ly hôn bất thường
  const maxPlausibleYear = new Date().getFullYear() + 1;
  let orphanMarriages = 0;
  let invalidMarriageYears = 0;
  for (const mr of marriages) {
    if (!memberIds.has(mr.husbandId) || !memberIds.has(mr.wifeId)) orphanMarriages++;
    const badWedding =
      mr.marriageYear !== undefined &&
      (mr.marriageYear < 1700 || mr.marriageYear > maxPlausibleYear);
    const badDivorce =
      mr.divorceYear !== undefined &&
      (mr.divorceYear < 1700 ||
        mr.divorceYear > maxPlausibleYear ||
        (mr.marriageYear !== undefined && mr.divorceYear < mr.marriageYear));
    if (badWedding || badDivorce) invalidMarriageYears++;
  }
  checks.push({
    id: 3,
    title: '3. Quan hệ Hôn nhân (HonNhan) & Đa hôn nhân',
    status: orphanMarriages === 0 && invalidMarriageYears === 0 ? 'PASS' : 'WARN',
    detail: `${marriages.length} bản ghi hôn nhân · Trỏ mã không tồn tại: ${orphanMarriages} · Năm cưới/ly hôn bất thường: ${invalidMarriageYears}`,
  });

  // 4. Hệ thống Thẻ 2 trục (The & GanThe)
  const tagIds = new Set(tags.map((t) => t.id));
  let orphanAssignments = 0;
  for (const a of tagAssignments) {
    if (!tagIds.has(a.tagId) || !memberIds.has(a.memberId)) orphanAssignments++;
  }
  checks.push({
    id: 4,
    title: '4. Hệ thống Thẻ & Kế thừa 2 trục (The / GanThe)',
    status: tags.length > 0 && orphanAssignments === 0 ? 'PASS' : 'WARN',
    detail: `${tags.length} thẻ định nghĩa · ${tagAssignments.length} lượt gán gốc · Lượt gán mồ côi: ${orphanAssignments}`,
  });

  // 5. Kho Ảnh, Video V4 & Tài liệu lưu trữ (Album & KhoAnh)
  const activeMedia = media.filter((x) => !x.isDeleted);
  const videoCount = activeMedia.filter((x) => isVideoMedia(x)).length;
  const docCount = activeMedia.filter((x) => isDocumentMedia(x)).length;
  const imageCount = Math.max(0, activeMedia.length - videoCount - docCount);
  const invalidMediaUrls = activeMedia.filter((x) => !x.url || !x.url.trim()).length;
  checks.push({
    id: 5,
    title: '5. Kho Ảnh, Video V4 & Tài liệu lưu trữ (Album & KhoAnh)',
    status: invalidMediaUrls === 0 ? 'PASS' : 'WARN',
    detail: `${albums.length} album · ${imageCount} ảnh · ${videoCount} video · ${docCount} tài liệu · Thiếu URL: ${invalidMediaUrls}`,
  });

  // 6. Lịch Giỗ & Danh bạ Mộ phần (SuKien & NoiAnTang)
  const burialEntries = buildBurialDirectory(activeMembers, lineageMap);
  const burialStats = summarizeBurialDirectory(burialEntries);
  checks.push({
    id: 6,
    title: '6. Lịch Giỗ & Danh bạ Mộ phần (Maps/GPS)',
    status: events.length > 0 ? 'PASS' : 'WARN',
    detail: `${events.length} sự kiện · ${burialStats.total} mộ phần đã ghi (${burialStats.pinned} có GPS/Maps · ${burialStats.cemeteryCount} nghĩa trang)`,
  });

  // 7. Lịch sử dòng họ (LichSu) & Cấu trúc Bảo mật PII
  const invalidChronicles = chronicles.filter(
    (c) => !c.title?.trim() || !c.content?.trim()
  ).length;
  checks.push({
    id: 7,
    title: '7. Biên niên Lịch sử (LichSu) & Tách biệt PII',
    status: chronicles.length > 0 && invalidChronicles === 0 ? 'PASS' : 'WARN',
    detail: `${chronicles.length} chương lịch sử · Vùng PII tách riêng (/members/*/private/pii) không lưu trình duyệt`,
  });

  const passCount = checks.filter((c) => c.status === 'PASS').length;
  return {
    checkedAt: new Date().toISOString(),
    passCount,
    totalCount: checks.length,
    checks,
  };
}

/**
 * Exports a round-trip Schema v4.2 JSON bundle compatible with `parseSchemaV42Bundle()`
 * so Admin can archive or transfer all 9 genealogy sheets cleanly at any time.
 */
export function buildBackupJsonV42(params: {
  members: Member[];
  marriages: Marriage[];
  tags: ClanTag[];
  tagAssignments: TagAssignment[];
  albums: Album[];
  media: MediaItem[];
  events: ClanEvent[];
  chronicles: ChronicleChapter[];
  settings?: ClanSetting[];
  privatePiiMap?: Record<string, MemberPrivatePii>;
  includePii?: boolean;
}): string {
  const {
    members,
    marriages,
    tags,
    tagAssignments,
    albums,
    media,
    events,
    chronicles,
    settings = [],
    privatePiiMap = {},
    includePii = false,
  } = params;

  const thanhVienRows = members.map((m) => {
    const pii = includePii ? privatePiiMap[m.id] : undefined;
    return {
      ID: m.id,
      HoTen: m.fullName,
      TenKhac: m.otherName ?? '',
      GioiTinh: m.gender === 'female' ? 'Nữ' : 'Nam',
      NgaySinh: m.birthDate ?? '',
      NamSinh: m.birthYear ?? '',
      TrangThai: m.isLiving ? 'Còn sống' : 'Đã mất',
      NgayMat_Duong: m.deathDateSolar ?? '',
      NgayMat_Am: m.lunarMemorialDate ?? '',
      NgayMat_NhuanAm: Boolean(m.isLunarLeapDeath),
      ToChucGioDongHo: Boolean(m.isClanMemorial),
      Cha_ID: m.fatherId ?? '',
      Me_ID: m.motherId ?? '',
      QuanHeCha: m.fatherRelation ?? 'ruot',
      QuanHeMe: m.motherRelation ?? 'ruot',
      DoiGhiDe: m.generationOverride ?? '',
      DongHoGhiDe: m.surnameOverride ?? '',
      ChiNhanh: m.branch ?? '',
      ThuTuCon: m.birthOrder ?? '',
      QueQuan: m.hometown ?? '',
      NoiSinh: m.birthPlace ?? '',
      TinhThanh: m.province ?? '',
      NoiAnTang: m.burialPlace ?? '',
      CongViec: m.occupation ?? '',
      QuaTrinhCongTac: m.careerHistory ?? '',
      GhiChu: m.biography ?? '',
      Avatar_URL: m.photoUrl ?? '',
      AnhBiaGiaDinh_URL: m.familyCoverUrl ?? '',
      DaXoa: Boolean(m.isDeleted),
      PhienBan: m.version ?? 1,
      RiengTu: m.visibility === 'private' ? 'RIENG_TU' : 'CONG_KHAI',
      ...(includePii
        ? {
            SoDienThoai: pii?.phone ?? '',
            Gmail: pii?.email ?? '',
            CCCD: pii?.cccd ?? '',
            DiaChiChiTiet: pii?.detailedAddress ?? '',
            GhiChuNoiBo: pii?.internalNotes ?? '',
          }
        : {}),
    };
  });

  const payload = {
    schemaVersion: '4.2',
    exportedAt: new Date().toISOString(),
    source: 'Đinh Xuân Tộc Phả (Web/PWA Firestore v4.2)',
    includesPii: includePii,
    sheets: {
      ThanhVien: thanhVienRows,
      HonNhan: marriages.map((mr) => ({
        ID_HonNhan: mr.id,
        Chong_ID: mr.husbandId,
        Vo_ID: mr.wifeId,
        TrangThaiHonNhan: mr.status,
        NamKetHon: mr.marriageYear ?? '',
        NamLyHon: mr.divorceYear ?? '',
        ThuTu: mr.order,
        GhiChu: mr.note ?? '',
      })),
      The: tags.map((t) => ({
        ID_The: t.id,
        TenThe: t.name,
        Loai: t.category,
        Mau: t.color,
        KeThua: t.inheritance,
        TuDong: t.autoAssign,
        MoTa: t.description ?? '',
        ThuTu: t.order,
      })),
      GanThe: tagAssignments.map((a) => ({
        ID: a.id,
        ThanhVien_ID: a.memberId,
        The_ID: a.tagId,
        LoaiTru: a.exclude,
      })),
      Album: albums.map((al) => ({
        ID_Album: al.id,
        ThanhVien_ID: al.memberId ?? '',
        TenAlbum: al.title,
        MoTa: al.description ?? '',
        AnhBia_ID: al.coverMediaId ?? '',
        QuyenXem: al.visibility === 'private' ? 'RIENG_TU' : 'CONG_KHAI',
      })),
      KhoAnh: media.map((x) => ({
        ID_Anh: x.id,
        ThanhVien_ID: x.memberId ?? '',
        Album_ID: x.albumId ?? '',
        URL_Anh: x.url,
        Thumb_URL: x.thumbUrl ?? '',
        TieuDe: x.title,
        ChuThich: x.caption ?? '',
        LoaiAnh: x.photoType ?? '',
        LoaiMedia:
          x.mediaType === 'video'
            ? 'VIDEO'
            : x.mediaType === 'document'
              ? 'DOCUMENT'
              : 'IMAGE',
        PhanLoaiTaiLieu: x.docCategory ?? '',
        DinhDangTep: x.fileFormat ?? '',
        NguonMedia: (x.source ?? 'url').toUpperCase(),
        ThoiLuong: x.duration ?? '',
        NamChup: x.yearTaken ?? '',
        ThuTu: x.order,
        NguoiTrongAnh: x.taggedMemberIds.join(','),
        ToaDoGanThe: x.faceTagsJson ?? '',
        DaXoa: Boolean(x.isDeleted),
        QuyenXem: x.visibility === 'private' ? 'RIENG_TU' : 'CONG_KHAI',
      })),
      SuKien: events.map((ev) => ({
        ID_SuKien: ev.id,
        TenSuKien: ev.title,
        Loai: ev.category,
        LoaiLich: ev.calendarType === 'solar' ? 'DUONG' : 'AM',
        NgayDienRa: ev.calendarType === 'solar' ? ev.solarDate ?? `${ev.day}/${ev.month}` : ev.lunarDate ?? `${ev.day}/${ev.month}`,
        NhuanAm: Boolean(ev.isLunarLeap),
        LapLai: ev.repeat ?? 'HangNam',
        NhacTruocNgay: ev.remindDaysBefore ?? 7,
        DiaDiem: ev.location ?? '',
        MoTa: ev.description ?? '',
        ThanhVien_ID: ev.relatedMemberId ?? '',
      })),
      LichSu: chronicles.map((ch) => ({
        ID: ch.id,
        Phan: ch.section ?? 'LICH_SU',
        ThuTu: ch.order,
        TieuDe: ch.title,
        GiaiDoan: ch.period ?? '',
        TomTat: ch.summary ?? '',
        NoiDung: ch.content,
        CapNhat: ch.updatedLabel ?? '',
      })),
      CauHinh:
        settings.length > 0
          ? settings.map((s) => ({ Khoa: s.key, GiaTri: s.value }))
          : [{ Khoa: 'SchemaVersion', GiaTri: '4.2' }],
    },
  };

  return JSON.stringify(payload, null, 2);
}
