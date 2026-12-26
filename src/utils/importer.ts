import type {
  Album,
  AuditAction,
  AuditLogEntry,
  AuditTable,
  ChronicleChapter,
  ClanEvent,
  ClanSetting,
  ClanTag,
  DocumentCategory,
  FullMigrationReport,
  Gender,
  Marriage,
  MarriageStatus,
  MediaItem,
  MediaSource,
  MediaVisibility,
  Member,
  MemberPrivatePii,
  ParentRelationType,
  RoleBindingRecord,
  TagAssignment,
  TagCategory,
  TagInheritance,
  Visibility,
} from '../types/genealogy';
import { clampString, LIMITS, sanitizeId, validateMemberInput } from './validation';
import {
  buildSyntheticPhoneEmail,
  isValidGmailOrEmail,
  makeRoleBindingDocId,
  normalizeEmail,
  normalizePhoneDigits,
  normalizeVietnamesePhone,
} from './rbacTools';
import {
  normalizeMediaLinkInput,
  planAlbumDeduplication,
  planPrivatizeAvatarMedia,
  R2_PUBLIC_BASE_SETTING_KEY,
  sanitizeImageOrMediaUrl,
} from './mediaTools';

const FIRESTORE_HTTP_MEDIA_RE = /^(https?:\/\/|r2:\/\/|\/images\/).+/;
const FIRESTORE_DATA_MEDIA_RE =
  /^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/;

function toFirestoreSafeMediaUrl(
  raw: unknown,
  mediaType: 'image' | 'video' | 'document' = 'image',
  r2PublicBaseUrl = '',
  sourceHint = ''
): { url: string; thumbUrl?: string; source?: MediaSource } {
  const s = String(raw ?? '').trim();
  if (!s) return { url: '' };
  const norm = normalizeMediaLinkInput(s, mediaType, r2PublicBaseUrl, sourceHint);
  const safe = sanitizeImageOrMediaUrl(norm.url).trim();
  if (!safe) return { url: '' };
  const isValid =
    (FIRESTORE_DATA_MEDIA_RE.test(safe) && safe.length >= 22 && safe.length <= 220000) ||
    (FIRESTORE_HTTP_MEDIA_RE.test(safe) && safe.length <= 500);
  if (!isValid) return { url: '' };
  const safeThumb = norm.thumbUrl ? sanitizeImageOrMediaUrl(norm.thumbUrl).trim() : '';
  const validThumb =
    safeThumb && FIRESTORE_HTTP_MEDIA_RE.test(safeThumb) && safeThumb.length <= 500
      ? safeThumb
      : undefined;
  return { url: safe, thumbUrl: validThumb, source: norm.source };
}

export interface ImportReport {
  members: Member[];
  skipped: number;
  warnings: string[];
}

/**
 * Copy-pasteable Google Apps Script helper to export all active sheets of
 * `CSDL GIA PHẢ ĐINH XUÂN` (SchemaVersion 4.2) directly to a JSON file in Google Drive
 * so the user downloads it locally and imports it directly into Firestore without sharing PII in chat.
 */
export const APPS_SCRIPT_V42_EXPORT_SNIPPET = `function exportGiaPhaV42ToDrive() {
  var SPREADSHEET_ID = ''; // Để trống nếu script gắn trực tiếp vào file Sheet
  var ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();

  var sheetNames = [
    'ThanhVien', 'HonNhan', 'The', 'GanThe',
    'Album', 'KhoAnh', 'SuKien', 'LichSu', 'CauHinh', 'PhanQuyen', 'TaiKhoan', 'NhatKy'
  ];

  var bundle = {
    schemaVersion: '4.2',
    spreadsheetName: ss.getName(),
    exportedAt: new Date().toISOString(),
    sheets: {}
  };

  sheetNames.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) {
      bundle.sheets[name] = [];
      return;
    }
    var values = sh.getDataRange().getDisplayValues();
    var headers = values[0].map(function (h) { return String(h || '').trim(); });
    var rows = [];
    for (var r = 1; r < values.length; r++) {
      var obj = {};
      var hasValue = false;
      for (var c = 0; c < headers.length; c++) {
        var key = headers[c];
        if (!key) continue;
        var val = values[r][c];
        if (val !== '' && val !== null && val !== undefined) hasValue = true;
        obj[key] = val;
      }
      if (hasValue) rows.push(obj);
    }
    bundle.sheets[name] = rows;
  });

  var fileName = 'dinhxuan-giapha-v4.2-' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMdd-HHmm') + '.json';
  var file = DriveApp.createFile(fileName, JSON.stringify(bundle, null, 2), MimeType.PLAIN_TEXT);
  Logger.log('Đã tạo tệp xuất thành công trong Google Drive: ' + file.getName());
  Logger.log('Tải về tại: ' + file.getUrl());
}`;

function parseGender(raw: unknown): Gender {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'female' || s === 'nữ' || s === 'nu' || s === 'f' || s === '0') {
    return 'female';
  }
  return 'male';
}

function parseBool(raw: unknown, fallback = false): boolean {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return fallback;
  if (['true', '1', 'có', 'co', 'yes', 'y'].includes(s)) return true;
  if (['false', '0', 'không', 'khong', 'no', 'n'].includes(s)) return false;
  return fallback;
}

function parseBooleanLiving(raw: unknown, deathYear?: number, deathDateSolar?: string): boolean {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  if (
    s === 'false' ||
    s === '0' ||
    s === 'không' ||
    s === 'khong' ||
    s === 'đã mất' ||
    s === 'da mat' ||
    s === 'mất'
  ) {
    return false;
  }
  if (s === 'true' || s === '1' || s === 'có' || s === 'còn sống' || s === 'con song') {
    return true;
  }
  return !deathYear && !deathDateSolar;
}

function parseParentRelation(raw: unknown): ParentRelationType | undefined {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return undefined;
  if (s.includes('nuoi') || s.includes('nuôi')) return 'nuoi';
  if (s.includes('rieng') || s.includes('riêng')) return 'rieng';
  if (s.includes('ke') || s.includes('kế') || s.includes('duong') || s.includes('dượng')) return 'ke';
  return 'ruot';
}

function parseMarriageStatus(raw: unknown): MarriageStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('ly hôn') || s.includes('ly hon') || s === 'divorced') return 'divorced';
  if (s.includes('góa') || s.includes('goa') || s === 'widowed') return 'widowed';
  if (s.includes('tái hôn') || s.includes('tai hon') || s === 'remarried') return 'remarried';
  if (s.includes('vợ cả') || s.includes('vo ca') || s === 'first_wife') return 'first_wife';
  if (s.includes('vợ thứ') || s.includes('vo thu') || s.includes('kế thất') || s.includes('ke that') || s === 'concubine') {
    return 'concubine';
  }
  if (s.includes('ly thân') || s.includes('ly than') || s === 'separated') return 'separated';
  return 'married';
}

function parseVisibility(raw: unknown): Visibility {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'RIENG_TU' || s === 'PRIVATE' || s === 'TRUE' || s === '1') return 'private';
  return 'public';
}

function parseMediaVisibility(raw: unknown): MediaVisibility {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'RIENG_TU' || s === 'PRIVATE') return 'private';
  if (
    s === 'NOI_BO' ||
    s === 'MEMBERS' ||
    s === 'DONG_HO' ||
    s === 'THANH_VIEN' ||
    s === 'NỘI BỘ'
  ) {
    return 'members';
  }
  return 'public';
}

function parseTagCategory(raw: unknown): TagCategory {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'DONG_HO') return 'DONG_HO';
  if (s === 'CHI_NHANH' || s === 'CHI') return 'CHI_NHANH';
  if (s === 'NHOM') return 'NHOM';
  return 'KHAC';
}

function parseTagInheritance(raw: unknown): TagInheritance {
  const s = String(raw ?? '').trim().toLowerCase();
  if (
    s === 'khong' ||
    s === 'con' ||
    s === 'phu_he' ||
    s === 'hau_due' ||
    s === 'khong_sp' ||
    s === 'con_sp' ||
    s === 'phu_he_sp' ||
    s === 'hau_due_sp'
  ) {
    return s;
  }
  if (s.includes('hon_phoi') || s.includes('honphoi')) return 'hau_due_sp';
  if (s.includes('phu_he') || s.includes('phuhe')) return s.includes('_sp') ? 'phu_he_sp' : 'phu_he';
  if (s.includes('hau_due') || s.includes('haudue') || s === 'true') return 'hau_due';
  if (s === 'con') return 'con';
  return 'khong';
}

function parseMediaSource(raw: unknown, url: string, fallback?: MediaSource): MediaSource {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('youtube') || url.includes('youtube.com') || url.includes('youtu.be')) return 'youtube';
  if (s.includes('drive_video')) return 'drive_video';
  if (s.includes('r2') || url.includes('r2.dev') || url.includes('cloudflare') || url.startsWith('r2://')) return 'r2';
  if (s.includes('drive') || url.includes('drive.google.com') || url.includes('googleusercontent.com')) {
    return 'drive';
  }
  return fallback ?? 'url';
}

function parseDocumentCategory(raw: unknown): DocumentCategory | undefined {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return undefined;
  if (s.includes('pha') || s.includes('phả') || s.includes('toc') || s.includes('tộc')) return 'GIA_PHA_CO';
  if (s.includes('sac') || s.includes('sắc') || s.includes('phong') || s.includes('bang') || s.includes('bằng')) return 'SAC_PHONG';
  if (s.includes('hoi_ky') || s.includes('hồi ký') || s.includes('bien_ban') || s.includes('biên bản')) return 'HOI_KY';
  if (s.includes('chung_chi') || s.includes('chứng chỉ') || s.includes('giay_to') || s.includes('giấy tờ')) return 'CHUNG_CHI';
  return 'KHAC';
}

function parseEventCategory(rawCategory: unknown, title: string): ClanEvent['category'] {
  const c = String(rawCategory ?? '').trim().toUpperCase();
  if (c === 'CLAN_MEMORIAL' || c === 'GIO_DONG_HO' || c === 'GIO_TO') return 'CLAN_MEMORIAL';
  if (c === 'MEMORIAL' || c === 'GIO' || c === 'NGAY_GIO') return 'MEMORIAL';
  if (c === 'BIRTHDAY' || c === 'SINH_NHAT' || c === 'MUNG_THO') return 'BIRTHDAY';
  if (c === 'EVENT' || c === 'SU_KIEN') return 'EVENT';

  const titleLower = title.toLowerCase();
  if (titleLower.includes('giỗ tổ') || titleLower.includes('dòng họ')) return 'CLAN_MEMORIAL';
  if (titleLower.includes('giỗ')) return 'MEMORIAL';
  if (titleLower.includes('sinh') || titleLower.includes('thọ')) return 'BIRTHDAY';
  return 'EVENT';
}

function parseAuditAction(raw: unknown): AuditAction {
  const s = String(raw ?? '').trim().toUpperCase();
  const allowed: AuditAction[] = [
    'THEM_MOI',
    'CHINH_SUA',
    'XOA_MEM',
    'KHOI_PHUC',
    'XOA_VINH_VIEN',
    'GOP_HO_SO',
    'CHUAN_HOA_MO_PHAN',
    'NHAP_DU_LIEU',
    'ROLLBACK',
    'XAC_THUC_THANH_VIEN',
  ];
  if (allowed.includes(s as AuditAction)) return s as AuditAction;
  if (s.includes('THEM') || s.includes('ADD') || s.includes('CREATE')) return 'THEM_MOI';
  if (s.includes('XOA_VINH') || s.includes('PURGE')) return 'XOA_VINH_VIEN';
  if (s.includes('XOA') || s.includes('DEL')) return 'XOA_MEM';
  if (s.includes('KHOI_PHUC') || s.includes('RESTORE')) return 'KHOI_PHUC';
  if (s.includes('GOP') || s.includes('MERGE')) return 'GOP_HO_SO';
  if (s.includes('NHAP') || s.includes('IMPORT')) return 'NHAP_DU_LIEU';
  if (s.includes('XAC_THUC') || s.includes('QUYEN')) return 'XAC_THUC_THANH_VIEN';
  return 'CHINH_SUA';
}

function parseAuditTable(raw: unknown): AuditTable {
  const s = String(raw ?? '').trim();
  const allowed: AuditTable[] = [
    'ThanhVien',
    'HonNhan',
    'KhoAnh',
    'Album',
    'The',
    'GanThe',
    'SuKien',
    'LichSu',
    'CauHinh',
    'HeThong',
    'TaiKhoan',
  ];
  const exact = allowed.find((t) => t.toLowerCase() === s.toLowerCase());
  if (exact) return exact;
  const lower = s.toLowerCase();
  if (lower.includes('hon') || lower.includes('marr')) return 'HonNhan';
  if (lower.includes('anh') || lower.includes('media')) return 'KhoAnh';
  if (lower.includes('album')) return 'Album';
  if (lower.includes('ganthe')) return 'GanThe';
  if (lower.includes('the') || lower.includes('tag')) return 'The';
  if (lower.includes('sukien') || lower.includes('event')) return 'SuKien';
  if (lower.includes('lichsu') || lower.includes('chron')) return 'LichSu';
  if (lower.includes('cauhinh') || lower.includes('set')) return 'CauHinh';
  if (lower.includes('quyen') || lower.includes('taikhoan') || lower.includes('user')) return 'TaiKhoan';
  if (lower.includes('thanhvien') || lower.includes('member')) return 'ThanhVien';
  return 'HeThong';
}

function parseOptionalInt(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const cleaned = String(raw).replace(/[^0-9-]/g, '');
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isInteger(n) ? n : undefined;
}

function extractYearFromDate(raw?: string): number | undefined {
  if (!raw) return undefined;
  const match = raw.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : undefined;
}

/**
 * Safely parses a marriage or divorce year from Google Sheets / JSON v4.2.
 * Supports pure 4-digit years, dd/mm/yyyy, ISO yyyy-mm-dd, and Excel/Sheets serial numbers,
 * while strictly rejecting implausible future years (never clamping to 2100).
 */
export function parsePlausibleMarriageYear(
  raw: unknown,
  nowYear: number = new Date().getFullYear()
): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const maxYear = nowYear + 1;

  // Numeric cell from Excel/Sheets: either a 4-digit year or an Excel serial date (~1900..2060)
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const rounded = Math.round(raw);
    if (rounded >= 1700 && rounded <= maxYear) return rounded;
    if (rounded >= 10000 && rounded <= 65000) {
      const serialYear = new Date(Date.UTC(1899, 11, 30) + rounded * 86_400_000).getUTCFullYear();
      if (serialYear >= 1700 && serialYear <= maxYear) return serialYear;
    }
    return undefined;
  }

  const text = String(raw).trim();
  if (!text) return undefined;

  // Exact 4-digit year
  if (/^\d{4}$/.test(text)) {
    const y = Number(text);
    return y >= 1700 && y <= maxYear ? y : undefined;
  }

  // ISO yyyy-mm-dd or yyyy/mm/dd or timestamp
  const iso = text.match(/^(\d{4})[-/.]\d{1,2}[-/.]\d{1,2}/);
  if (iso) {
    const y = Number(iso[1]);
    return y >= 1700 && y <= maxYear ? y : undefined;
  }

  // Vietnamese dd/mm/yyyy or mm/yyyy
  const vn = text.match(/(?:^|\D)(\d{1,2})[/.-](\d{4})(?:\D|$)/);
  if (vn) {
    const y = Number(vn[2]);
    return y >= 1700 && y <= maxYear ? y : undefined;
  }

  // Fallback: extract embedded plausible 4-digit year
  const embedded = text.match(/\b(1[7-9]\d{2}|20\d{2})\b/);
  if (embedded) {
    const y = Number(embedded[1]);
    return y >= 1700 && y <= maxYear ? y : undefined;
  }

  return undefined;
}

function parseDayMonth(raw?: string): { day: number; month: number } {
  if (!raw) return { day: 1, month: 1 };
  const m = raw.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})/);
  if (!m) return { day: 1, month: 1 };
  const day = Math.min(31, Math.max(1, Number(m[1])));
  const month = Math.min(12, Math.max(1, Number(m[2])));
  return { day, month };
}

function pickField(row: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
      return row[k];
    }
  }
  return undefined;
}

function splitIdList(raw: unknown, max: number): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((x) => String(x ?? '').trim())
      .filter(Boolean)
      .map(sanitizeId)
      .slice(0, max);
  }
  return String(raw)
    .split(/[,;|\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map(sanitizeId)
    .slice(0, max);
}

function normalizeMemberRow(
  row: Record<string, unknown>,
  index: number,
  r2PublicBaseUrl = ''
): { member?: Member; pii?: MemberPrivatePii; warning?: string } {
  const rawName = pickField(row, ['fullName', 'HoTen', 'ho_ten', 'HoVaTen', 'name', 'Ten']);
  const fullName = clampString(String(rawName ?? ''), LIMITS.fullNameMax);
  if (!fullName || fullName.length < 2) {
    return { warning: `Dòng ${index + 1}: thiếu Họ và tên hợp lệ.` };
  }

  const rawId = pickField(row, ['id', 'ID', 'MaTV', 'MaThanhVien']);
  const id = sanitizeId(rawId ? String(rawId) : `DX-IMP-${index + 1}`);

  const birthDate =
    clampString(String(pickField(row, ['birthDate', 'NgaySinh']) ?? ''), LIMITS.dateStrMax) ||
    undefined;
  const birthYear =
    parseOptionalInt(pickField(row, ['birthYear', 'NamSinh', 'nam_sinh'])) ??
    extractYearFromDate(birthDate);

  const deathDateSolar =
    clampString(
      String(pickField(row, ['deathDateSolar', 'NgayMat_Duong']) ?? ''),
      LIMITS.dateStrMax
    ) || undefined;
  const deathYear =
    parseOptionalInt(pickField(row, ['deathYear', 'NamMat', 'nam_mat'])) ??
    extractYearFromDate(deathDateSolar);

  const generationOverride = parseOptionalInt(pickField(row, ['generationOverride', 'DoiGhiDe']));
  const generationRaw =
    generationOverride ??
    parseOptionalInt(pickField(row, ['generation', 'Doi', 'DoiThu', 'doi'])) ??
    1;

  const birthOrder = parseOptionalInt(
    pickField(row, ['birthOrder', 'ThuTuCon', 'SoThuTu', 'ThuTu'])
  );
  const isLiving = parseBooleanLiving(
    pickField(row, ['isLiving', 'ConSong', 'TrangThai']),
    deathYear,
    deathDateSolar
  );

  const spouseIds = splitIdList(
    pickField(row, ['spouseIds', 'ID_VoChong', 'VoChong', 'Spouse_ID', 'spouseId']),
    LIMITS.maxSpouses
  );

  const fatherRaw = pickField(row, ['fatherId', 'Cha_ID', 'ID_Cha', 'MaCha']);
  const motherRaw = pickField(row, ['motherId', 'Me_ID', 'ID_Me', 'MaMe']);

  const surnameOverride =
    clampString(String(pickField(row, ['surnameOverride', 'DongHoGhiDe']) ?? ''), LIMITS.surnameMax) ||
    undefined;

  // Preserve BOTH TieuSu and GhiChu when both exist and differ (zero data loss from GAS)
  const rawBio = String(pickField(row, ['biography', 'TieuSu']) ?? '').trim();
  const rawNote = String(pickField(row, ['GhiChu']) ?? '').trim();
  const mergedBio =
    rawBio && rawNote && rawBio !== rawNote
      ? `${rawBio}\n\nGhi chú: ${rawNote}`
      : rawBio || rawNote;

  const candidate: Member = {
    id,
    fullName,
    otherName:
      clampString(
        String(pickField(row, ['otherName', 'TenKhac', 'TenThuongGoi', 'TenHuy']) ?? ''),
        LIMITS.otherNameMax
      ) || undefined,
    gender: parseGender(pickField(row, ['gender', 'GioiTinh', 'gioi_tinh'])),
    generation: Math.min(30, Math.max(1, generationRaw)),
    generationOverride:
      generationOverride !== undefined
        ? Math.min(30, Math.max(1, generationOverride))
        : undefined,
    surnameOverride,
    branch:
      clampString(
        String(pickField(row, ['branch', 'ChiNhanh', 'Chi', 'chi_nhanh']) ?? 'Đinh Xuân'),
        LIMITS.branchMax
      ) || 'Đinh Xuân',
    birthOrder:
      birthOrder !== undefined ? Math.min(50, Math.max(1, birthOrder)) : undefined,
    birthDate,
    birthYear:
      birthYear !== undefined && birthYear >= 1500 && birthYear <= 2100 ? birthYear : undefined,
    deathDateSolar: isLiving ? undefined : deathDateSolar,
    deathYear:
      !isLiving && deathYear !== undefined && deathYear >= 1500 && deathYear <= 2100
        ? deathYear
        : undefined,
    lunarMemorialDate:
      clampString(
        String(pickField(row, ['lunarMemorialDate', 'NgayMat_Am', 'NgayGioAm', 'NgayGio']) ?? ''),
        LIMITS.lunarDateMax
      ) || undefined,
    isLunarLeapDeath: parseBool(pickField(row, ['isLunarLeapDeath', 'NgayMat_NhuanAm']), false),
    isClanMemorial: parseBool(pickField(row, ['isClanMemorial', 'ToChucGioDongHo']), false),
    isLiving,
    fatherId: fatherRaw ? sanitizeId(String(fatherRaw)) : undefined,
    motherId: motherRaw ? sanitizeId(String(motherRaw)) : undefined,
    fatherRelation: parseParentRelation(pickField(row, ['fatherRelation', 'QuanHeCha'])),
    motherRelation: parseParentRelation(pickField(row, ['motherRelation', 'QuanHeMe'])),
    spouseIds,
    hometown:
      clampString(String(pickField(row, ['hometown', 'QueQuan']) ?? ''), LIMITS.placeMax) ||
      undefined,
    birthPlace:
      clampString(String(pickField(row, ['birthPlace', 'NoiSinh']) ?? ''), LIMITS.placeMax) ||
      undefined,
    province:
      clampString(String(pickField(row, ['province', 'TinhThanh', 'NoiO']) ?? ''), LIMITS.provinceMax) ||
      undefined,
    burialPlace:
      clampString(
        String(pickField(row, ['burialPlace', 'NoiAnTang', 'MoPhan']) ?? ''),
        LIMITS.burialPlaceMax
      ) || undefined,
    occupation:
      clampString(
        String(pickField(row, ['occupation', 'CongViec', 'NgheNghiep', 'ChucVu']) ?? ''),
        LIMITS.occupationMax
      ) || undefined,
    careerHistory:
      clampString(
        String(pickField(row, ['careerHistory', 'QuaTrinhCongTac']) ?? ''),
        LIMITS.careerHistoryMax
      ) || undefined,
    biography: clampString(mergedBio, LIMITS.biographyMax) || undefined,
    photoUrl:
      toFirestoreSafeMediaUrl(
        pickField(row, ['photoUrl', 'Avatar_URL', 'AnhDaiDien', 'Avatar']),
        'image',
        r2PublicBaseUrl
      ).url || undefined,
    familyCoverUrl:
      toFirestoreSafeMediaUrl(
        pickField(row, ['familyCoverUrl', 'AnhBiaGiaDinh_URL', 'FamilyCover_URL']),
        'image',
        r2PublicBaseUrl
      ).url || undefined,
    isDeleted: parseBool(pickField(row, ['isDeleted', 'DaXoa']), false),
    deletedAt:
      clampString(String(pickField(row, ['deletedAt', 'NgayXoa']) ?? ''), 40) || undefined,
    deletedBy:
      clampString(String(pickField(row, ['deletedBy', 'NguoiXoa']) ?? ''), 128) || undefined,
    updatedBy:
      clampString(String(pickField(row, ['updatedBy', 'NguoiCapNhat']) ?? ''), 128) || undefined,
    version: Math.min(
      10000,
      Math.max(1, parseOptionalInt(pickField(row, ['version', 'PhienBan'])) ?? 1)
    ),
    visibility: parseVisibility(pickField(row, ['visibility', 'RiengTu'])),
  };

  const check = validateMemberInput(candidate);
  if (!check.valid) {
    return { warning: `Dòng ${index + 1} (${fullName}): ${Object.values(check.errors)[0]}` };
  }

  // Automatically isolate sensitive PII columns into MemberPrivatePii
  const phone =
    clampString(
      String(
        pickField(row, [
          'phone',
          'SoDienThoai',
          'DienThoai',
          'SoDT',
          'SDT',
          'SĐT',
          'DienThoaiLienHe',
          'Phone',
          'Tel',
          'Mobile',
          'Zalo',
          'SoZalo',
        ]) ?? ''
      ),
      LIMITS.phoneMax
    ) || undefined;
  const email =
    clampString(
      String(pickField(row, ['email', 'Gmail', 'Email', 'EmailLienHe', 'ThuDienTu']) ?? ''),
      LIMITS.emailMax
    ) || undefined;
  const cccd =
    clampString(
      String(
        pickField(row, ['cccd', 'CCCD', 'CMND', 'CCCD_CMND', 'SoCCCD', 'SoCMND', 'CanCuoc']) ?? ''
      ),
      LIMITS.cccdMax
    ) || undefined;
  const detailedAddress =
    clampString(
      String(
        pickField(row, [
          'detailedAddress',
          'DiaChiChiTiet',
          'DiaChi',
          'DiaChiHienTai',
          'NoiOHienTai',
          'ChoOHienTai',
          'DiaChiThuongTru',
        ]) ?? ''
      ),
      LIMITS.addressMax
    ) || undefined;
  const internalNotes =
    clampString(
      String(pickField(row, ['internalNotes', 'GhiChuNoiBo', 'GhiChuRieng']) ?? ''),
      LIMITS.internalNotesMax
    ) || undefined;

  const pii: MemberPrivatePii | undefined =
    phone || email || cccd || detailedAddress || internalNotes
      ? {
          memberId: id,
          phone,
          email: email ? normalizeEmail(email) : undefined,
          cccd,
          detailedAddress,
          internalNotes,
        }
      : undefined;

  return { member: candidate, pii };
}

/**
 * Infers missing generations from parent relationships when `DoiGhiDe` is empty,
 * and propagates spouse generations for married-in members without parent links.
 */
function inferMissingGenerations(members: Member[], marriages: Marriage[]): void {
  const byId = new Map(members.map((m) => [m.id, m]));

  const computeDepth = (m: Member, visited = new Set<string>()): number => {
    if (m.generationOverride && m.generationOverride >= 1) return m.generationOverride;
    if (visited.has(m.id)) return m.generation || 1;
    visited.add(m.id);

    const father = m.fatherId ? byId.get(m.fatherId) : undefined;
    const mother = m.motherId ? byId.get(m.motherId) : undefined;
    if (father) return Math.min(30, computeDepth(father, visited) + 1);
    if (mother) return Math.min(30, computeDepth(mother, visited) + 1);
    return m.generation || 1;
  };

  for (const m of members) {
    if (!m.generationOverride && (m.fatherId || m.motherId)) {
      m.generation = computeDepth(m);
    }
  }

  // Sync generation of in-law spouses who have no parents/override
  for (const mr of marriages) {
    const h = byId.get(mr.husbandId);
    const w = byId.get(mr.wifeId);
    if (!h || !w) continue;
    if (!w.fatherId && !w.motherId && !w.generationOverride && (h.fatherId || h.motherId || h.generationOverride)) {
      w.generation = h.generation;
    } else if (!h.fatherId && !h.motherId && !h.generationOverride && (w.fatherId || w.motherId || w.generationOverride)) {
      h.generation = w.generation;
    }
  }
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses either a full multi-sheet Schema v4.2 JSON bundle from `exportGiaPhaV42ToDrive()`
 * OR a single-table JSON/CSV member list.
 */
export function parseSchemaV42Bundle(rawText: string): FullMigrationReport {
  const empty = (warning?: string): FullMigrationReport => ({
    schemaVersion: '4.2',
    isMultiSheetBundle: false,
    members: [],
    privatePii: [],
    marriages: [],
    tags: [],
    tagAssignments: [],
    albums: [],
    media: [],
    events: [],
    chronicles: [],
    settings: [],
    roleBindings: [],
    auditLogs: [],
    deduplicatedAlbumsCount: 0,
    privatizedAvatarsCount: 0,
    skipped: 0,
    warnings: warning ? [warning] : [],
    orphanParentRefs: 0,
    burialLocationsCount: 0,
  });

  const trimmed = rawText.trim();
  if (!trimmed) return empty('Dữ liệu đầu vào đang trống.');

  let rawSheets: Record<string, Record<string, unknown>[]> = {};
  let schemaVersion = '4.2';
  let isMultiSheetBundle = false;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        rawSheets.ThanhVien = parsed;
      } else if (parsed && typeof parsed === 'object') {
        if (parsed.sheets && typeof parsed.sheets === 'object') {
          isMultiSheetBundle = true;
          schemaVersion = String(parsed.schemaVersion ?? '4.2');
          rawSheets = parsed.sheets as Record<string, Record<string, unknown>[]>;
        } else if (
          Array.isArray(parsed.ThanhVien) ||
          Array.isArray(parsed.PhanQuyen) ||
          Array.isArray(parsed.TaiKhoan) ||
          Array.isArray(parsed.NguoiDung)
        ) {
          isMultiSheetBundle = true;
          rawSheets = parsed as Record<string, Record<string, unknown>[]>;
        } else {
          const single =
            parsed.members ?? parsed.data ?? parsed.thanhVien ?? parsed.items ?? parsed.rows;
          if (Array.isArray(single)) {
            rawSheets.ThanhVien = single;
          } else {
            return empty(
              'JSON không chứa khóa sheets (Schema v4.2), PhanQuyen/TaiKhoan hoặc danh sách thành viên.'
            );
          }
        }
      }
    } catch {
      return empty('Định dạng JSON không hợp lệ. Vui lòng kiểm tra lại ngoặc và dấu phẩy.');
    }
  } else {
    // CSV fallback for single ThanhVien sheet
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return empty('CSV cần có ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu.');
    }
    const headers = parseCsvLine(lines[0]);
    const rows: Record<string, unknown>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const values = parseCsvLine(lines[i]);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = values[idx] ?? '';
      });
      rows.push(obj);
    }
    rawSheets.ThanhVien = rows;
  }

  const warnings: string[] = [];
  let skipped = 0;

  // 0. Parse CauHinh (Settings) FIRST so R2 base URL (`HienThiR2Url`) can resolve `r2://` links
  const settings: ClanSetting[] = [];
  (rawSheets.CauHinh ?? []).forEach((row) => {
    const rawKey = pickField(row, ['Khoa', 'key', 'Key']);
    if (!rawKey) return;
    const cleanKey = sanitizeId(String(rawKey));
    if (!cleanKey) return;
    settings.push({
      key: cleanKey,
      value: clampString(String(pickField(row, ['GiaTri', 'value', 'Value']) ?? ''), 4000),
      visibility: parseVisibility(pickField(row, ['QuyenXem', 'visibility'])),
    });
  });
  const r2PublicBaseUrl =
    settings.find((s) => s.key === R2_PUBLIC_BASE_SETTING_KEY)?.value?.trim().replace(/\/+$/, '') ??
    '';

  // 1. ThanhVien + isolated PII
  const members: Member[] = [];
  const privatePii: MemberPrivatePii[] = [];
  (rawSheets.ThanhVien ?? []).forEach((row, idx) => {
    if (!row || typeof row !== 'object') {
      skipped++;
      return;
    }
    const res = normalizeMemberRow(row, idx, r2PublicBaseUrl);
    if (res.member) {
      members.push(res.member);
      if (res.pii) privatePii.push(res.pii);
    } else {
      skipped++;
      if (res.warning) warnings.push(res.warning);
    }
  });

  // 2. HonNhan
  const marriages: Marriage[] = [];
  (rawSheets.HonNhan ?? []).forEach((row, idx) => {
    const husbandRaw = pickField(row, ['Chong_ID', 'husbandId']);
    const wifeRaw = pickField(row, ['Vo_ID', 'wifeId']);
    if (!husbandRaw || !wifeRaw) return;
    const husbandId = sanitizeId(String(husbandRaw));
    const wifeId = sanitizeId(String(wifeRaw));
    if (!husbandId || !wifeId || husbandId === wifeId) return;
    const id = sanitizeId(
      String(pickField(row, ['ID_HonNhan', 'id']) ?? `HN${String(idx + 1).padStart(4, '0')}`)
    );
    marriages.push({
      id,
      husbandId,
      wifeId,
      status: parseMarriageStatus(pickField(row, ['TrangThaiHonNhan', 'status'])),
      marriageYear: parsePlausibleMarriageYear(pickField(row, ['NamKetHon', 'marriageYear'])),
      divorceYear: parsePlausibleMarriageYear(pickField(row, ['NamLyHon', 'divorceYear'])),
      order: Math.min(20, Math.max(1, parseOptionalInt(pickField(row, ['ThuTu', 'order'])) ?? 1)),
      note: clampString(String(pickField(row, ['GhiChu', 'note']) ?? ''), 400) || undefined,
      visibility: 'public',
    });
  });

  // Hydrate spouseIds from HonNhan & infer generations
  const memberById = new Map(members.map((m) => [m.id, m]));
  for (const mr of marriages) {
    const h = memberById.get(mr.husbandId);
    const w = memberById.get(mr.wifeId);
    if (h && !h.spouseIds.includes(mr.wifeId) && h.spouseIds.length < LIMITS.maxSpouses) {
      h.spouseIds.push(mr.wifeId);
    }
    if (w && !w.spouseIds.includes(mr.husbandId) && w.spouseIds.length < LIMITS.maxSpouses) {
      w.spouseIds.push(mr.husbandId);
    }
  }
  inferMissingGenerations(members, marriages);

  // 3. The (Tags)
  const tags: ClanTag[] = [];
  (rawSheets.The ?? []).forEach((row, idx) => {
    const name = clampString(String(pickField(row, ['TenThe', 'name']) ?? ''), LIMITS.tagNameMax);
    if (!name) return;
    const id = sanitizeId(
      String(pickField(row, ['ID_The', 'id']) ?? `THE${String(idx + 1).padStart(4, '0')}`)
    );
    tags.push({
      id,
      name,
      category: parseTagCategory(pickField(row, ['Loai', 'category'])),
      color: clampString(String(pickField(row, ['Mau', 'color']) ?? '#065f46'), LIMITS.tagColorMax),
      inheritance: parseTagInheritance(pickField(row, ['KeThua', 'inheritance'])),
      autoAssign: parseBool(pickField(row, ['TuDong', 'autoAssign']), false),
      description:
        clampString(String(pickField(row, ['MoTa', 'description']) ?? ''), LIMITS.tagDescMax) ||
        undefined,
      order: Math.min(
        200,
        Math.max(0, parseOptionalInt(pickField(row, ['ThuTu', 'order'])) ?? idx + 1)
      ),
      visibility: 'public',
    });
  });

  // 4. GanThe (TagAssignments)
  const tagAssignments: TagAssignment[] = [];
  (rawSheets.GanThe ?? []).forEach((row, idx) => {
    const memberRaw = pickField(row, ['ThanhVien_ID', 'memberId']);
    const tagRaw = pickField(row, ['The_ID', 'tagId']);
    if (!memberRaw || !tagRaw) return;
    const memberId = sanitizeId(String(memberRaw));
    const tagId = sanitizeId(String(tagRaw));
    if (!memberId || !tagId) return;
    const id = sanitizeId(
      String(pickField(row, ['ID', 'id']) ?? `GT${String(idx + 1).padStart(5, '0')}`)
    );
    tagAssignments.push({
      id,
      memberId,
      tagId,
      exclude: parseBool(pickField(row, ['LoaiTru', 'exclude']), false),
      assignedBy:
        clampString(String(pickField(row, ['NguoiGan', 'assignedBy']) ?? ''), 80) || undefined,
      assignedAt:
        clampString(String(pickField(row, ['NgayGan', 'assignedAt']) ?? ''), 40) || undefined,
      visibility: 'public',
    });
  });

  // 5. Album (parsed raw, then deduplicated cleanly below with KhoAnh remapping)
  const rawAlbums: Album[] = [];
  (rawSheets.Album ?? []).forEach((row, idx) => {
    const title = clampString(
      String(pickField(row, ['TenAlbum', 'title']) ?? ''),
      LIMITS.albumTitleMax
    );
    if (!title) return;
    const id = sanitizeId(
      String(pickField(row, ['ID_Album', 'ID', 'id']) ?? `ALB${String(idx + 1).padStart(4, '0')}`)
    );
    const memberRaw = pickField(row, ['ThanhVien_ID', 'ID_ThanhVien', 'IDThanhVien', 'memberId']);
    const coverRaw = pickField(row, ['AnhBia_ID', 'coverMediaId']);
    rawAlbums.push({
      id,
      memberId: memberRaw ? sanitizeId(String(memberRaw)) : undefined,
      title,
      description:
        clampString(String(pickField(row, ['MoTa', 'description']) ?? ''), LIMITS.albumDescMax) ||
        undefined,
      coverMediaId: coverRaw ? sanitizeId(String(coverRaw)) : undefined,
      visibility: parseMediaVisibility(pickField(row, ['QuyenXem', 'PhamVi', 'visibility'])),
    });
  });

  // 6. KhoAnh (Media — supports Drive IDs, R2 keys, YouTube, Documents, and preserves all GAS fields)
  const rawMedia: MediaItem[] = [];
  (rawSheets.KhoAnh ?? []).forEach((row, idx) => {
    const rawMediaType = String(pickField(row, ['LoaiMedia', 'mediaType']) ?? '').toLowerCase();
    const mediaType = rawMediaType.includes('video')
      ? 'video'
      : rawMediaType.includes('doc') ||
          rawMediaType.includes('tai_lieu') ||
          rawMediaType.includes('tài liệu')
        ? 'document'
        : 'image';
    const rawSourceHint = String(pickField(row, ['NguonMedia', 'source']) ?? '');
    const rawMediaUrlVal = pickField(row, ['URL_Anh', 'URL', 'Link', 'url', 'Drive_ID', 'File_ID']);
    const resolvedMedia = toFirestoreSafeMediaUrl(
      rawMediaUrlVal,
      mediaType,
      r2PublicBaseUrl,
      rawSourceHint
    );
    if (!resolvedMedia.url) {
      if (rawMediaUrlVal) {
        warnings.push(
          `KhoAnh dòng ${idx + 1}: URL không hợp lệ hoặc vượt quá 500 ký tự, đã bỏ qua.`
        );
      }
      return;
    }
    const id = sanitizeId(
      String(pickField(row, ['ID_Anh', 'ID', 'id']) ?? `ANH${String(idx + 1).padStart(4, '0')}`)
    );
    const title =
      clampString(String(pickField(row, ['TieuDe', 'title']) ?? ''), LIMITS.mediaTitleMax) ||
      `Tư liệu ${id}`;
    const memberRaw = pickField(row, ['ThanhVien_ID', 'ID_ThanhVien', 'IDThanhVien', 'memberId']);
    const albumRaw = pickField(row, ['Album_ID', 'ID_Album', 'IDAlbum', 'albumId']);
    const parsedYear = parseOptionalInt(pickField(row, ['NamChup', 'yearTaken']));
    const explicitThumb = toFirestoreSafeMediaUrl(
      pickField(row, ['Thumb_URL', 'thumbUrl']),
      'image',
      r2PublicBaseUrl,
      rawSourceHint
    ).url;

    rawMedia.push({
      id,
      memberId: memberRaw ? sanitizeId(String(memberRaw)) : undefined,
      albumId: albumRaw ? sanitizeId(String(albumRaw)) : undefined,
      url: resolvedMedia.url,
      thumbUrl: explicitThumb || resolvedMedia.thumbUrl || undefined,
      title,
      caption:
        clampString(String(pickField(row, ['ChuThich', 'caption']) ?? ''), LIMITS.mediaCaptionMax) ||
        undefined,
      photoType:
        clampString(String(pickField(row, ['LoaiAnh', 'photoType']) ?? ''), 40) || undefined,
      mediaType,
      docCategory: parseDocumentCategory(pickField(row, ['PhanLoaiTaiLieu', 'docCategory'])),
      fileFormat:
        clampString(
          String(pickField(row, ['DinhDang', 'DinhDangTep', 'fileFormat']) ?? ''),
          24
        ) || undefined,
      source: parseMediaSource(rawSourceHint, resolvedMedia.url, resolvedMedia.source),
      duration:
        clampString(String(pickField(row, ['ThoiLuong', 'duration']) ?? ''), 32) || undefined,
      yearTaken:
        parsedYear !== undefined && parsedYear >= 0 && parsedYear <= 2100 ? parsedYear : undefined,
      order: Math.min(
        5000,
        Math.max(0, parseOptionalInt(pickField(row, ['ThuTu', 'order'])) ?? idx + 1)
      ),
      taggedMemberIds: splitIdList(pickField(row, ['NguoiTrongAnh', 'taggedMemberIds']), 40),
      faceTagsJson:
        clampString(
          String(pickField(row, ['ToaDoGanThe', 'faceTagsJson']) ?? ''),
          LIMITS.mediaFaceTagsMax
        ) || undefined,
      hashOriginal:
        clampString(String(pickField(row, ['HashGoc', 'hashOriginal']) ?? ''), 128) || undefined,
      hashPerceptual:
        clampString(String(pickField(row, ['HashTuongDong', 'hashPerceptual']) ?? ''), 128) ||
        undefined,
      isDeleted: parseBool(pickField(row, ['DaXoa', 'isDeleted']), false),
      deletedAt:
        clampString(String(pickField(row, ['NgayXoa', 'deletedAt']) ?? ''), 40) || undefined,
      deletedBy:
        clampString(String(pickField(row, ['NguoiXoa', 'deletedBy']) ?? ''), 128) || undefined,
      visibility: parseMediaVisibility(pickField(row, ['QuyenXem', 'PhamVi', 'visibility'])),
    });
  });

  // Optimize KhoAnh automatically on import:
  // (a) Deduplicate duplicate GAS albums while remapping media.albumId cleanly
  const albumDedup = planAlbumDeduplication(rawAlbums, rawMedia);
  const deduplicatedAlbumsCount = albumDedup.removedAlbumIds.length;
  if (deduplicatedAlbumsCount > 0) {
    warnings.push(
      `Đã tự động gộp ${deduplicatedAlbumsCount} album trùng tên trong Kho ảnh (bảo toàn 100% ảnh/video).`
    );
  }

  // (b) Automatically mark avatar / portrait photos & dedicated avatar albums as private
  const avatarPlan = planPrivatizeAvatarMedia(
    albumDedup.remappedMedia,
    members,
    albumDedup.keptAlbums
  );
  const privatizedAvatarsCount = avatarPlan.changedItems.length;
  const privateAlbumIds = new Set(avatarPlan.avatarAlbumsToPrivatize.map((a) => a.id));
  const albums: Album[] = albumDedup.keptAlbums.map((alb) =>
    privateAlbumIds.has(alb.id) ? { ...alb, visibility: 'private' } : alb
  );
  const media: MediaItem[] = avatarPlan.updatedMedia;
  if (privatizedAvatarsCount > 0) {
    warnings.push(
      `Đã tự động chuyển ${privatizedAvatarsCount} ảnh đại diện sang chế độ Riêng tư (chỉ chủ hồ sơ & Quản lý xem trong Kho ảnh).`
    );
  }

  // 7. SuKien (Events — including DiaDiem & explicit Loai)
  const events: ClanEvent[] = [];
  (rawSheets.SuKien ?? []).forEach((row, idx) => {
    const title = clampString(
      String(pickField(row, ['TenSuKien', 'title']) ?? ''),
      LIMITS.eventTitleMax
    );
    if (!title || title.length < 2) return;
    const id = sanitizeId(
      String(pickField(row, ['ID_SuKien', 'id']) ?? `SK${String(idx + 1).padStart(4, '0')}`)
    );
    const loaiLichRaw = String(
      pickField(row, ['LoaiLich', 'calendarType']) ?? 'Âm lịch'
    ).toLowerCase();
    const isLunar =
      loaiLichRaw.includes('âm') || loaiLichRaw.includes('am') || loaiLichRaw === 'lunar';
    const rawDate = clampString(
      String(pickField(row, ['NgayDienRa', 'lunarDate', 'solarDate']) ?? ''),
      40
    );
    const { day, month } = parseDayMonth(rawDate);
    const relatedRaw = pickField(row, ['ThanhVien_ID', 'relatedMemberId']);
    const category = parseEventCategory(pickField(row, ['Loai', 'LoaiSuKien', 'category']), title);
    const repeatRaw = String(pickField(row, ['LapLai', 'repeat']) ?? 'HangNam');

    events.push({
      id,
      title,
      category,
      calendarType: isLunar ? 'lunar' : 'solar',
      lunarDate: isLunar
        ? rawDate
          ? `${rawDate}${rawDate.includes('ÂL') ? '' : ' ÂL'}`
          : undefined
        : undefined,
      solarDate: !isLunar ? rawDate || undefined : undefined,
      isLunarLeap: parseBool(pickField(row, ['NhuanAm', 'isLunarLeap']), false),
      repeat: repeatRaw === 'MotLan' ? 'MotLan' : 'HangNam',
      remindDaysBefore: Math.min(
        90,
        Math.max(0, parseOptionalInt(pickField(row, ['NhacTruocNgay', 'remindDaysBefore'])) ?? 7)
      ),
      month,
      day,
      location:
        clampString(String(pickField(row, ['DiaDiem', 'location']) ?? ''), 160) || undefined,
      description:
        clampString(String(pickField(row, ['MoTa', 'description']) ?? ''), LIMITS.eventDescMax) ||
        undefined,
      relatedMemberId: relatedRaw ? sanitizeId(String(relatedRaw)) : undefined,
      visibility: 'public',
    });
  });

  // 8. LichSu (Chronicles — including GiaiDoan & TomTat)
  const chronicles: ChronicleChapter[] = [];
  (rawSheets.LichSu ?? []).forEach((row, idx) => {
    const title = clampString(String(pickField(row, ['TieuDe', 'title']) ?? ''), 160);
    const content = clampString(String(pickField(row, ['NoiDung', 'content']) ?? ''), 6000);
    if (!title || title.length < 2 || content.length < 10) return;
    const id = sanitizeId(
      String(pickField(row, ['ID', 'id']) ?? `LS${String(idx + 1).padStart(3, '0')}`)
    );
    chronicles.push({
      id,
      section: clampString(String(pickField(row, ['Phan', 'section']) ?? 'LICH_SU'), 60),
      order: Math.min(200, Math.max(1, parseOptionalInt(pickField(row, ['ThuTu', 'order'])) ?? idx + 1)),
      title,
      period:
        clampString(String(pickField(row, ['GiaiDoan', 'ThoiKy', 'period']) ?? ''), 80) ||
        undefined,
      summary:
        clampString(String(pickField(row, ['TomTat', 'summary']) ?? ''), 400) || undefined,
      content,
      updatedLabel:
        clampString(String(pickField(row, ['CapNhat', 'updatedLabel']) ?? ''), 120) || undefined,
      visibility: 'public',
    });
  });

  // 9. PhanQuyen / TaiKhoan / NguoiDung (Legacy RBAC Role Bindings + PII phone enrichment)
  const piiByEmail = new Map<string, MemberPrivatePii>();
  const piiByMemberId = new Map<string, MemberPrivatePii>();
  for (const p of privatePii) {
    piiByMemberId.set(p.memberId, p);
    const em = normalizeEmail(p.email);
    if (em && isValidGmailOrEmail(em)) piiByEmail.set(em, p);
  }

  const roleBindings: RoleBindingRecord[] = [];
  const rawRoleRows = [
    ...(rawSheets.PhanQuyen ?? []),
    ...(rawSheets.TaiKhoan ?? []),
    ...(rawSheets.NguoiDung ?? []),
  ];
  const seenRoleEmails = new Set<string>();
  rawRoleRows.forEach((row) => {
    const rawEmail = pickField(row, ['Email', 'Gmail', 'email', 'gmail', 'TaiKhoan']);
    const rawPhoneEarly = pickField(row, [
      'SoDienThoai',
      'DienThoai',
      'SoDT',
      'SDT',
      'SĐT',
      'phone',
      'Phone',
    ]);
    const normalizedPhoneEarly = normalizeVietnamesePhone(String(rawPhoneEarly ?? ''));
    let cleanEmail = normalizeEmail(String(rawEmail ?? ''));
    if (!cleanEmail || !isValidGmailOrEmail(cleanEmail)) {
      if (normalizedPhoneEarly && normalizedPhoneEarly.replace(/\D/g, '').length >= 9) {
        cleanEmail = buildSyntheticPhoneEmail(normalizedPhoneEarly);
      } else {
        return;
      }
    }
    if (seenRoleEmails.has(cleanEmail)) return;
    seenRoleEmails.add(cleanEmail);

    const rawRole = String(
      pickField(row, ['VaiTro', 'Quyen', 'QuyenHan', 'Role', 'Role_Code', 'role']) ?? ''
    )
      .trim()
      .toLowerCase();
    let role: RoleBindingRecord['role'] = 'verified_member';
    if (rawRole.includes('admin') || rawRole.includes('quan tri') || rawRole.includes('quản trị')) {
      role = 'admin';
    } else if (
      rawRole.includes('manager') ||
      rawRole.includes('quan ly') ||
      rawRole.includes('quản lý')
    ) {
      role = 'manager';
    } else if (
      rawRole.includes('editor') ||
      rawRole.includes('bien tap') ||
      rawRole.includes('biên tập')
    ) {
      role = 'editor';
    } else if (
      rawRole.includes('viewer') ||
      rawRole.includes('guest') ||
      rawRole.includes('khach') ||
      rawRole.includes('khách') ||
      rawRole.includes('xem')
    ) {
      role = 'viewer';
    }

    const rawStatus = String(pickField(row, ['TrangThai', 'KichHoat', 'status']) ?? '')
      .trim()
      .toLowerCase();
    const status: 'active' | 'revoked' =
      rawStatus.includes('khoa') ||
      rawStatus.includes('khóa') ||
      rawStatus.includes('thu hoi') ||
      rawStatus.includes('thu hồi') ||
      rawStatus.includes('revoked') ||
      rawStatus === 'false' ||
      rawStatus === '0'
        ? 'revoked'
        : 'active';

    const rawMemberId = pickField(row, [
      'ThanhVien_ID',
      'ID_ThanhVien',
      'IDThanhVien',
      'ID_TV',
      'MaTV',
      'memberId',
    ]);
    const matchedPii =
      (rawMemberId ? piiByMemberId.get(sanitizeId(String(rawMemberId))) : undefined) ??
      piiByEmail.get(cleanEmail);
    const resolvedMemberId = rawMemberId
      ? sanitizeId(String(rawMemberId))
      : matchedPii?.memberId;
    const matchedMember = resolvedMemberId ? memberById.get(resolvedMemberId) : undefined;

    const rawPhone = pickField(row, ['SoDienThoai', 'DienThoai', 'SoDT', 'SDT', 'SĐT', 'phone', 'Phone']);
    const resolvedPhone =
      String(rawPhone ?? '').trim() ||
      String(matchedPii?.phone ?? '').trim() ||
      undefined;

    roleBindings.push({
      id: makeRoleBindingDocId(cleanEmail),
      email: cleanEmail,
      phone: clampString(resolvedPhone ?? '', LIMITS.phoneMax) || undefined,
      displayName:
        clampString(
          String(
            pickField(row, ['HoTen', 'HoVaTen', 'TenHienThi', 'displayName', 'name']) ??
              matchedMember?.fullName ??
              ''
          ),
          120
        ) || undefined,
      role,
      memberId: resolvedMemberId || undefined,
      branchScope:
        clampString(
          String(pickField(row, ['ChiNhanh', 'Chi', 'Nhanh', 'PhamVi', 'branchScope']) ?? ''),
          80
        ) || undefined,
      status,
      note: clampString(String(pickField(row, ['GhiChu', 'note']) ?? ''), 400) || undefined,
    });
  });

  // Auto-carry identified GAS accounts from `ThanhVien` PII (Gmail + Phone) not already in PhanQuyen
  for (const p of privatePii) {
    const cleanEmail = normalizeEmail(p.email);
    if (!cleanEmail || !isValidGmailOrEmail(cleanEmail) || seenRoleEmails.has(cleanEmail)) continue;
    seenRoleEmails.add(cleanEmail);
    const m = memberById.get(p.memberId);
    roleBindings.push({
      id: makeRoleBindingDocId(cleanEmail),
      email: cleanEmail,
      phone: clampString(normalizePhoneDigits(p.phone ?? ''), LIMITS.phoneMax) || undefined,
      displayName: m?.fullName,
      role: 'verified_member',
      memberId: p.memberId,
      branchScope: m?.branch,
      status: 'active',
      note: 'Tự động trích xuất định danh từ cột Gmail/SĐT của ThanhVien (GAS)',
    });
  }

  // 10. NhatKy (GAS Audit Logs)
  const auditLogs: AuditLogEntry[] = [];
  (rawSheets.NhatKy ?? []).slice(0, 200).forEach((row, idx) => {
    const targetRaw = pickField(row, ['ID_BanGhi', 'DoiTuong_ID', 'targetId', 'ID_ThanhVien']);
    const targetId = clampString(String(targetRaw ?? `GAS-${idx + 1}`), 64);
    const id = sanitizeId(
      String(pickField(row, ['ID_NhatKy', 'ID', 'id']) ?? `NK-GAS-${String(idx + 1).padStart(4, '0')}`)
    );
    const ts =
      clampString(String(pickField(row, ['ThoiGian', 'NgayGio', 'timestamp']) ?? ''), 40) ||
      new Date().toISOString();
    auditLogs.push({
      id,
      timestamp: ts,
      actorUid: 'gas-import',
      actorEmail:
        clampString(String(pickField(row, ['NguoiThucHien', 'Email', 'actorEmail']) ?? 'GAS'), 160) ||
        'GAS',
      action: parseAuditAction(pickField(row, ['HanhDong', 'ThaoTac', 'action'])),
      table: parseAuditTable(pickField(row, ['Bang', 'Sheet', 'table'])),
      targetId: targetId || 'SYSTEM',
      targetLabel:
        clampString(String(pickField(row, ['TenDoiTuong', 'targetLabel']) ?? ''), 160) || undefined,
      oldValueJson:
        clampString(String(pickField(row, ['GiaTriCu', 'oldValueJson']) ?? ''), 12000) || undefined,
      newValueJson:
        clampString(String(pickField(row, ['GiaTriMoi', 'newValueJson']) ?? ''), 12000) || undefined,
      note:
        clampString(String(pickField(row, ['GhiChu', 'ChiTiet', 'note']) ?? ''), 500) || undefined,
    });
  });

  // Integrity diagnostics
  let orphanParentRefs = 0;
  const burialSet = new Set<string>();
  for (const m of members) {
    if (m.fatherId && !memberById.has(m.fatherId)) orphanParentRefs++;
    if (m.motherId && !memberById.has(m.motherId)) orphanParentRefs++;
    if (m.burialPlace) burialSet.add(m.burialPlace.toLowerCase());
  }

  return {
    schemaVersion,
    isMultiSheetBundle,
    members,
    privatePii,
    marriages,
    tags,
    tagAssignments,
    albums,
    media,
    events,
    chronicles,
    settings,
    roleBindings,
    auditLogs,
    deduplicatedAlbumsCount,
    privatizedAvatarsCount,
    skipped,
    warnings,
    orphanParentRefs,
    burialLocationsCount: burialSet.size,
  };
}

/**
 * Backward-compatible wrapper returning member-only ImportReport.
 */
export function parseAppsScriptPayload(rawText: string): ImportReport {
  const full = parseSchemaV42Bundle(rawText);
  return {
    members: full.members,
    skipped: full.skipped,
    warnings: full.warnings,
  };
}
