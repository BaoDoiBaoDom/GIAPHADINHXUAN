import type {
  ActiveTab,
  AdminRegistryRecord,
  ChronicleChapter,
  HomeBannerTone,
  HomeCustomizationConfig,
  HomeEventPreset,
  HomeFeaturedImage,
  LegacyRoleCode,
  ManagerRegistryRecord,
  Marriage,
  MediaVisibility,
  Member,
  MemberPrivatePii,
  RoleBindingRecord,
  UserAccountRecord,
  UserRoleTier,
} from '../types/genealogy';
import { normalizeTextVi } from './lineage';

export const HOME_CUSTOMIZATION_STORAGE_KEY = 'dx_tocpha_home_customization_v1';
export const HOME_CUSTOMIZATION_SETTING_KEY = 'TuyChinhTrangChu_JSON';
export const LEGACY_GAS_URL_SETTING_KEY = 'LegacyGasUrl';

export const BOOTSTRAP_ADMIN_EMAIL = 'doi3.anmcatphcm@gmail.com';
export const PRIMARY_OWNER_EMAIL = 'thaidx86@gmail.com';
export const BOOTSTRAP_ADMIN_EMAILS = [
  BOOTSTRAP_ADMIN_EMAIL,
  PRIMARY_OWNER_EMAIL,
] as const;

export function isBootstrapAdminEmail(email?: string | null): boolean {
  const norm = (email ?? '').trim().toLowerCase();
  if (!norm) return false;
  return BOOTSTRAP_ADMIN_EMAILS.some((e) => e.toLowerCase() === norm);
}

export const HOME_EVENT_PRESETS: Record<
  HomeEventPreset,
  {
    id: HomeEventPreset;
    label: string;
    doodleUrl: string;
    doodleTitle: string;
    bannerText: string;
    bannerSubtext: string;
    bannerTone: HomeBannerTone;
  }
> = {
  default: {
    id: 'default',
    label: 'Mặc định (Thanh lịch)',
    doodleUrl: '',
    doodleTitle: '',
    bannerText: '',
    bannerSubtext: '',
    bannerTone: 'emerald',
  },
  tet: {
    id: 'tet',
    label: 'Tết Nguyên Đán',
    doodleUrl: '/images/doodle_tet_heritage_1798076551144.jpg',
    doodleTitle: 'Chúc Mừng Năm Mới — Xuân An Khang Thịnh Vượng',
    bannerText: 'Chúc Mừng Năm Mới — Gia Tộc Đinh Xuân An Khang, Sum Vầy',
    bannerSubtext: 'Kính chúc các cụ cao niên bách niên giai lão, con cháu mạnh khỏe thành đạt',
    bannerTone: 'crimson',
  },
  gio_to: {
    id: 'gio_to',
    label: 'Lễ Giỗ Tổ Dòng Họ',
    doodleUrl: '/images/doodle_gio_to_1798076551492.jpg',
    doodleTitle: 'Lễ Giỗ Tổ Dòng Họ Đinh Xuân — Uống Nước Nhớ Nguồn',
    bannerText: 'Thành Kính Tưởng Niệm Tổ Tiên — Lễ Giỗ Tổ Dòng Họ Đinh Xuân',
    bannerSubtext: 'Kính mời con cháu nội ngoại về dâng hương tại Nhà thờ họ',
    bannerTone: 'amber',
  },
  mung_tho: {
    id: 'mung_tho',
    label: 'Lễ Mừng Thọ',
    doodleUrl: '/images/doodle_mung_tho_1798076553043.jpg',
    doodleTitle: 'Kính Chúc Bách Niên Giai Lão — Lễ Mừng Thọ Dòng Họ',
    bannerText: 'Chúc Mừng Lễ Mừng Thọ Các Cụ Cao Niên Dòng Họ Đinh Xuân',
    bannerSubtext: 'Thọ · Thượng thọ · Đại thọ · Thượng thượng thọ · Bách tuế',
    bannerTone: 'amber',
  },
  vu_lan: {
    id: 'vu_lan',
    label: 'Mùa Vu Lan Báo Hiếu',
    doodleUrl: '/images/doodle_gio_to_1798076551492.jpg',
    doodleTitle: 'Mùa Vu Lan Báo Hiếu — Tri Ân Công Đức Sinh Thành',
    bannerText: 'Mùa Vu Lan Báo Hiếu — Tri Ân Cha Mẹ & Tổ Tiên',
    bannerSubtext: 'Công cha như núi Thái Sơn, nghĩa mẹ như nước trong nguồn chảy ra',
    bannerTone: 'emerald',
  },
  trung_thu: {
    id: 'trung_thu',
    label: 'Tết Trung Thu / Khuyến Học',
    doodleUrl: '/images/courtyard_gathering_1797943274450.jpg',
    doodleTitle: 'Đêm Hội Trăng Rằm & Khuyến Học Dòng Họ',
    bannerText: 'Vui Tết Trung Thu & Trao Thưởng Quỹ Khuyến Học Dòng Họ',
    bannerSubtext: 'Động viên con cháu hiếu học, rạng danh truyền thống dòng họ Đinh Xuân',
    bannerTone: 'emerald',
  },
  custom: {
    id: 'custom',
    label: 'Tự tùy chỉnh ảnh & thông điệp',
    doodleUrl: '',
    doodleTitle: '',
    bannerText: '',
    bannerSubtext: '',
    bannerTone: 'emerald',
  },
};

export const HOME_BACKGROUND_PRESETS: Array<{ id: string; label: string; url: string }> = [
  { id: 'none', label: 'Nền giấy cổ điển (Mặc định)', url: '' },
  {
    id: 'lotus_parchment',
    label: 'Hoa sen thủy mặc (Nhẹ nhàng)',
    url: '/images/bg_parchment_lotus_1798076555703.jpg',
  },
  {
    id: 'ancestral_hall',
    label: 'Nhà thờ tổ Đinh Xuân',
    url: '/images/hero_ancestral_hall_1797943271920.jpg',
  },
  {
    id: 'courtyard',
    label: 'Sân đình họp họ',
    url: '/images/courtyard_gathering_1797943274450.jpg',
  },
  {
    id: 'scroll',
    label: 'Gia phả giấy dó cổ',
    url: '/images/chronicle_scroll_1797943272822.jpg',
  },
];

/**
 * Validates and sanitizes an optional legacy Google Apps Script Web App URL.
 * Strictly requires `https://` protocol to prevent `javascript:` / `data:` XSS injection.
 */
export function sanitizeLegacyGasUrl(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Sanitizes an image URL for Home Studio: allows safe local relative paths (`/images/...`, `/src/assets/...`),
 * compressed inline `data:image/...` uploads (≤ 220KB), or strict `https://` URLs.
 * Blocks `javascript:`, `data:text/html`, `svg+xml`, etc.
 */
export function sanitizeSafeImageUrl(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/images/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  if (
    /^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 220000
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export interface ChronicleQuoteItem {
  text: string;
  source: string;
  chapterId?: string;
}

export const CHRONICLE_QUOTES_LIBRARY: ChronicleQuoteItem[] = [
  {
    text: 'Cây có gốc mới nở cành xanh ngọn, nước có nguồn mới bể rộng sông sâu — Người ta sinh ra ở đời, nhớ công ơn tổ tiên là đạo lý muôn thuở.',
    source: 'Lời tựa Tộc phả Đinh Xuân',
  },
  {
    text: 'Chim có tổ, người có tông; như cây có cội, như sông có nguồn. Giữ gìn gia phả là giữ gìn mạch sống thiêng liêng nối liền muôn đời.',
    source: 'Gia huấn dòng họ Đinh Xuân',
  },
  {
    text: 'Một giọt máu đào hơn ao nước lã — Con cháu dù đi bốn phương trời vẫn chung một cội nguồn, một mái nhà thờ tổ.',
    source: 'Tộc ước Đinh Xuân',
  },
  {
    text: 'Tiên tổ tích đức lưu phương, hậu duệ hiếu học sáng danh — Mỗi thế hệ viết tiếp một trang sử vẻ vang cho dòng tộc.',
    source: 'Khuyến học dòng họ Đinh Xuân',
  },
  {
    text: 'Kính trên nhường dưới, thuận hòa trong họ ngoài làng; khi hoạn nạn có nhau, lúc vinh hiển cùng sẻ chia.',
    source: 'Gia quy Đinh Xuân',
  },
  {
    text: 'Ghi chép thế thứ rõ ràng để đời sau biết ai là ông bà, chú bác, anh em; dầu trải trăm năm không lạc cội nguồn.',
    source: 'Phàm lệ lập phả',
  },
  {
    text: 'Mỗi nén hương ngày giỗ tổ là một lời tri ân sâu nặng gửi về tiền nhân đã khai khẩn, gây dựng cơ nghiệp.',
    source: 'Nghi lễ giỗ tổ',
  },
  {
    text: 'Đọc sử tộc để hiểu gian nan thuở lập nghiệp của cha ông, từ đó thêm trân trọng hiện tại và vun đắp tương lai.',
    source: 'Biên niên Sử tộc Đinh Xuân',
  },
  {
    text: 'Phúc đức tại mẫu, gia đạo tại tâm — Giữ nếp nhà thuận hòa, hiếu lễ là tài sản quý giá nhất truyền lại cho đời sau.',
    source: 'Gia phong Đinh Xuân',
  },
  {
    text: 'Trăm nhánh sum suê đều từ một gốc, nghìn dòng tuôn chảy vẫn về một nguồn — Nhớ ngày giỗ tổ, giữ trọn tình thân.',
    source: 'Lễ hội truyền thống dòng họ',
  },
  {
    text: 'Sách sử chép chuyện nước, tộc phả ghi chuyện nhà — Mỗi bức ảnh, mỗi dòng tiểu sử hôm nay là báu vật cho cháu con trăm năm sau.',
    source: 'Ban Biên soạn Tộc phả Đinh Xuân',
  },
  {
    text: 'Uống nước nhớ nguồn, ăn quả nhớ kẻ trồng cây — Tự hào truyền thống Đinh Xuân, cùng nhau dựng xây thế hệ tương lai vững mạnh.',
    source: 'Khẩu hiệu truyền thống dòng họ',
  },
];

/**
 * Builds a deduplicated pool of quotes combining curated ancestral proverbs
 * with real excerpts & summaries from the clan's Chronicle chapters (`LichSu`).
 */
export function buildChronicleQuotePool(
  chapters: ChronicleChapter[],
  motto?: string
): ChronicleQuoteItem[] {
  const pool: ChronicleQuoteItem[] = [];
  const seen = new Set<string>();

  const pushQuote = (text: string, source: string, chapterId?: string) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length < 24 || clean.length > 260) return;
    const key = clean.toLowerCase().slice(0, 60);
    if (seen.has(key)) return;
    seen.add(key);
    pool.push({ text: clean, source, chapterId });
  };

  const sorted = [...chapters]
    .filter((c) => c.visibility !== 'private')
    .sort((a, b) => a.order - b.order);

  for (const ch of sorted) {
    if (ch.summary) {
      pushQuote(ch.summary, `${ch.title}${ch.period ? ` (${ch.period})` : ''}`, ch.id);
    }
    // Extract meaningful standalone paragraphs/sentences from chapter content (skip markdown images/tables/headers)
    const lines = String(ch.content ?? '')
      .split(/\n+/)
      .map((l) => l.replace(/^[#>*\-\s]+/, '').replace(/\*\*/g, '').replace(/_/g, '').trim())
      .filter((l) => l && !l.startsWith('![') && !l.startsWith('|') && !l.startsWith('[cover:'));
    for (const line of lines.slice(0, 4)) {
      if (line.length >= 45 && line.length <= 230) {
        pushQuote(line, ch.title, ch.id);
      } else if (line.length > 230) {
        const firstSentence = line.split(/(?<=[.!?])\s+/)[0] ?? '';
        if (firstSentence.length >= 40 && firstSentence.length <= 230) {
          pushQuote(firstSentence, ch.title, ch.id);
        }
      }
    }
  }

  for (const item of CHRONICLE_QUOTES_LIBRARY) {
    pushQuote(item.text, item.source);
  }

  if (motto && motto.trim().length >= 16) {
    pushQuote(motto.trim(), 'Khẩu hiệu Dòng họ');
  }

  return pool.length > 0 ? pool : CHRONICLE_QUOTES_LIBRARY;
}

export const DEFAULT_HOME_CUSTOMIZATION: HomeCustomizationConfig = {
  layoutMode: 'minimal',
  showHeroBanner: false,
  showQuickStats: true,
  showUpcomingAlerts: true,
  showShortcuts: true,
  showChronicleQuote: true,
  density: 'balanced',
  eventPreset: 'default',
  eventDoodleUrl: '',
  eventDoodleTitle: '',
  backgroundImageUrl: '',
  backgroundOpacity: 18,
  bannerText: '',
  bannerSubtext: '',
  bannerTone: 'emerald',
  showFeaturedGallery: false,
  featuredImages: [],
  hiddenFeatures: [],
};

const ALLOWED_PRESETS: HomeEventPreset[] = [
  'default',
  'tet',
  'gio_to',
  'mung_tho',
  'vu_lan',
  'trung_thu',
  'custom',
];

const ALLOWED_BANNER_TONES: HomeBannerTone[] = ['emerald', 'amber', 'crimson', 'stone'];

const ALLOWED_HIDEABLE_TABS: ActiveTab[] = [
  'directory',
  'tree',
  'relationship',
  'events',
  'stats',
  'gallery',
  'chronicle',
  'timeline',
  'community',
  'funds',
  'map',
  'studio',
];

export function parseHomeCustomization(
  raw: unknown,
  fallback: HomeCustomizationConfig = DEFAULT_HOME_CUSTOMIZATION
): HomeCustomizationConfig {
  if (!raw) return { ...fallback };
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') obj = parsed as Record<string, unknown>;
    } catch {
      return { ...fallback };
    }
  } else if (typeof raw === 'object') {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return { ...fallback };

  const layoutMode = obj.layoutMode === 'dashboard' ? 'dashboard' : 'minimal';
  const density =
    obj.density === 'airy' || obj.density === 'compact' ? obj.density : 'balanced';
  const eventPreset: HomeEventPreset =
    typeof obj.eventPreset === 'string' &&
    ALLOWED_PRESETS.includes(obj.eventPreset as HomeEventPreset)
      ? (obj.eventPreset as HomeEventPreset)
      : fallback.eventPreset ?? 'default';

  const bannerTone: HomeBannerTone =
    typeof obj.bannerTone === 'string' &&
    ALLOWED_BANNER_TONES.includes(obj.bannerTone as HomeBannerTone)
      ? (obj.bannerTone as HomeBannerTone)
      : fallback.bannerTone ?? 'emerald';

  const rawOpacity = Number(obj.backgroundOpacity);
  const backgroundOpacity =
    Number.isFinite(rawOpacity) && rawOpacity >= 0 && rawOpacity <= 45
      ? Math.round(rawOpacity)
      : fallback.backgroundOpacity ?? 18;

  const featuredImages: HomeFeaturedImage[] = Array.isArray(obj.featuredImages)
    ? obj.featuredImages
        .map((item): HomeFeaturedImage | null => {
          if (!item || typeof item !== 'object') return null;
          const rec = item as Record<string, unknown>;
          const safeUrl = sanitizeSafeImageUrl(String(rec.url ?? ''));
          if (!safeUrl) return null;
          const caption = String(rec.caption ?? '').trim().slice(0, 120);
          return caption ? { url: safeUrl, caption } : { url: safeUrl };
        })
        .filter((x): x is HomeFeaturedImage => x !== null)
        .slice(0, 8)
    : fallback.featuredImages ?? [];

  const hiddenFeatures: ActiveTab[] = Array.isArray(obj.hiddenFeatures)
    ? obj.hiddenFeatures.filter(
        (t): t is ActiveTab =>
          typeof t === 'string' && ALLOWED_HIDEABLE_TABS.includes(t as ActiveTab)
      )
    : fallback.hiddenFeatures ?? [];

  return {
    layoutMode,
    showHeroBanner:
      typeof obj.showHeroBanner === 'boolean' ? obj.showHeroBanner : fallback.showHeroBanner,
    showQuickStats:
      typeof obj.showQuickStats === 'boolean' ? obj.showQuickStats : fallback.showQuickStats,
    showUpcomingAlerts:
      typeof obj.showUpcomingAlerts === 'boolean'
        ? obj.showUpcomingAlerts
        : fallback.showUpcomingAlerts,
    showShortcuts:
      typeof obj.showShortcuts === 'boolean' ? obj.showShortcuts : fallback.showShortcuts,
    showChronicleQuote:
      typeof obj.showChronicleQuote === 'boolean'
        ? obj.showChronicleQuote
        : fallback.showChronicleQuote,
    density,
    eventPreset,
    eventDoodleUrl:
      typeof obj.eventDoodleUrl === 'string'
        ? sanitizeSafeImageUrl(obj.eventDoodleUrl)
        : fallback.eventDoodleUrl ?? '',
    eventDoodleTitle:
      typeof obj.eventDoodleTitle === 'string'
        ? obj.eventDoodleTitle.trim().slice(0, 140)
        : fallback.eventDoodleTitle ?? '',
    backgroundImageUrl:
      typeof obj.backgroundImageUrl === 'string'
        ? sanitizeSafeImageUrl(obj.backgroundImageUrl)
        : fallback.backgroundImageUrl ?? '',
    backgroundOpacity,
    bannerText:
      typeof obj.bannerText === 'string'
        ? obj.bannerText.trim().slice(0, 180)
        : fallback.bannerText ?? '',
    bannerSubtext:
      typeof obj.bannerSubtext === 'string'
        ? obj.bannerSubtext.trim().slice(0, 240)
        : fallback.bannerSubtext ?? '',
    bannerTone,
    showFeaturedGallery:
      typeof obj.showFeaturedGallery === 'boolean'
        ? obj.showFeaturedGallery
        : fallback.showFeaturedGallery ?? false,
    featuredImages,
    hiddenFeatures,
  };
}

export const LEGACY_ROLE_LABELS: Record<LegacyRoleCode, string> = {
  admin: 'Quản trị viên (Admin)',
  manager: 'Quản lý (Manager)',
  editor: 'Quản lý / Biên tập (Manager)',
  user: 'Người dùng (Đã xác thực)',
  verified_member: 'Người dùng (Đã xác thực)',
  guest: 'Khách (Guest)',
  viewer: 'Khách (Guest)',
};

export function normalizeRoleTo4Tier(role?: LegacyRoleCode | string): UserRoleTier {
  const r = String(role ?? '').trim().toLowerCase();
  if (r === 'admin') return 'admin';
  if (r === 'manager' || r === 'editor') return 'manager';
  if (r === 'user' || r === 'verified_member') return 'verified_member';
  return 'guest';
}

export const SYNTHETIC_PHONE_EMAIL_DOMAIN = '@phone.tocpha.local';

export function normalizeEmail(raw?: string | null): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function normalizePhoneDigits(raw?: string | null): string {
  return String(raw ?? '').replace(/[^0-9+]/g, '').trim();
}

/**
 * Normalizes a Vietnamese phone number to local 0xxxxxxxxx format when applicable
 * (e.g. "+84 912 345 678", "84912345678", "0912.345.678" -> "0912345678").
 * Preserves international E.164 numbers for overseas relatives (e.g. "+14085551234").
 */
export function normalizeVietnamesePhone(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  // Vietnam country code (+84 or 84 followed by 9-10 local digits)
  if (digits.startsWith('84') && digits.length >= 11 && digits.length <= 12) {
    return `0${digits.slice(2)}`;
  }
  // Already local Vietnamese format (0 followed by 8-10 digits)
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 11) {
    return digits;
  }
  // 9-digit mobile entered without leading 0 (e.g., "912345678")
  if (!hasLeadingPlus && digits.length === 9 && /^[35789]/.test(digits)) {
    return `0${digits}`;
  }
  return hasLeadingPlus ? `+${digits}` : digits;
}

/**
 * Converts a user-entered Vietnamese or international phone number to Firebase E.164 format.
 * Returns empty string if the input is not a plausible phone number.
 */
export function toE164VietnamPhone(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) return '';

  if (digits.startsWith('84') && digits.length >= 11 && digits.length <= 12) {
    return `+${digits}`;
  }
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 11) {
    return `+84${digits.slice(1)}`;
  }
  if (!hasLeadingPlus && digits.length === 9 && /^[35789]/.test(digits)) {
    return `+84${digits}`;
  }
  if (hasLeadingPlus && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

/**
 * Formats a Vietnamese phone number with clear spaces for elderly legibility:
 * "+84912345678" / "0912345678" -> "0912 345 678".
 */
export function formatVietnamPhoneDisplay(raw?: string | null): string {
  const norm = normalizeVietnamesePhone(raw);
  if (!norm) return '';
  if (norm.startsWith('0') && norm.length === 10) {
    return `${norm.slice(0, 4)} ${norm.slice(4, 7)} ${norm.slice(7)}`;
  }
  if (norm.startsWith('0') && norm.length === 11) {
    return `${norm.slice(0, 4)} ${norm.slice(4, 7)} ${norm.slice(7)}`;
  }
  return norm;
}

export function buildSyntheticPhoneEmail(phone: string): string {
  const norm = normalizeVietnamesePhone(phone).replace(/[^0-9]/g, '');
  if (!norm) return '';
  return `sdt.${norm}${SYNTHETIC_PHONE_EMAIL_DOMAIN}`;
}

export function isSyntheticPhoneEmail(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  return Boolean(norm && norm.endsWith(SYNTHETIC_PHONE_EMAIL_DOMAIN));
}

/**
 * Extracts normalized phone number from a synthetic phone email
 * (e.g. "sdt.0944274008@phone.tocpha.local" -> "0944274008").
 */
export function extractPhoneFromSyntheticEmail(email?: string | null): string {
  const norm = normalizeEmail(email);
  if (!isSyntheticPhoneEmail(norm)) return '';
  const localPart = norm.slice(0, norm.indexOf('@'));
  const digits = localPart.replace(/^sdt\./, '').replace(/\D/g, '');
  return digits ? normalizeVietnamesePhone(digits) : '';
}

/**
 * Builds a deterministic Firebase-compliant password from a 6-digit numeric PIN
 * so elderly users only ever enter 6 simple digits while satisfying strict password policies.
 */
export function buildPhonePinSecret(rawPin: string): string {
  const digits = String(rawPin ?? '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(digits)) return '';
  return `DXP#${digits}#v1`;
}

export function isValidSixDigitPin(rawPin: string): boolean {
  return /^\d{6}$/.test(String(rawPin ?? '').trim());
}

/**
 * Returns the normalized phone number associated with a Firebase Auth user,
 * supporting both Phone Auth (`user.phoneNumber`) and free Phone+PIN Auth (`sdt.<digits>@phone.tocpha.local`).
 */
export function getUserAuthPhone(
  user?: { email?: string | null; phoneNumber?: string | null } | null
): string {
  if (!user) return '';
  const direct = normalizeVietnamesePhone(user.phoneNumber);
  if (direct) return direct;
  return extractPhoneFromSyntheticEmail(user.email);
}

export function isPhoneAuthenticatedUser(
  user?: { email?: string | null; phoneNumber?: string | null } | null
): boolean {
  if (!user) return false;
  return Boolean(user.phoneNumber || isSyntheticPhoneEmail(user.email));
}

export function isUserAuthVerified(
  user?: { email?: string | null; emailVerified?: boolean; phoneNumber?: string | null } | null
): boolean {
  if (!user) return false;
  return Boolean(user.emailVerified || user.phoneNumber || isSyntheticPhoneEmail(user.email));
}

export function phonesMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizeVietnamesePhone(a);
  const nb = normalizeVietnamesePhone(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const da = na.replace(/\D/g, '');
  const db = nb.replace(/\D/g, '');
  return Boolean(da && db && da === db);
}

export function isValidGmailOrEmail(raw: string): boolean {
  const clean = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

/**
 * Generates a deterministic Firestore-safe document ID for `/roleBindings/{id}`
 * from an email address or a phone-only synthetic email.
 */
export function makeRoleBindingDocId(emailOrPhone: string): string {
  const clean = normalizeEmail(emailOrPhone);
  if (!clean) return `rb_${Date.now()}`;
  if (isSyntheticPhoneEmail(clean)) {
    const digits = clean.slice(0, clean.indexOf('@')).replace(/[^0-9]/g, '');
    if (digits) return `rb_sdt_${digits}`.slice(0, 64);
  }
  const safe = clean.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `rb_${safe}`.slice(0, 64);
}

/**
 * Computes the deterministic 5-generation family scope centered on `anchorMemberId`:
 * - Ancestors up to 2 generations above (cha/mẹ [-1], ông/bà nội & ngoại [-2])
 * - Descendants of those ancestors down to 2 generations below anchor (+2: con [+1], cháu [+2],
 *   anh/chị/em ruột [0], cô/chú/bác/cậu/dì [-1], anh/chị/em họ cùng ông bà [0], con của anh chị em [+1])
 * - All spouses (via `marriages` and `spouseIds`) of everyone within the 5-generation scope.
 */
export function computeFiveGenScopeIds(
  anchorMemberId: string | undefined,
  members: Member[],
  marriages: Marriage[] = []
): Set<string> {
  const scope = new Set<string>();
  if (!anchorMemberId) return scope;

  const active = members.filter((m) => !m.isDeleted);
  const byId = new Map(active.map((m) => [m.id, m]));
  if (!byId.has(anchorMemberId)) return scope;

  // Children index
  const childrenMap = new Map<string, string[]>();
  const addChild = (parentId: string | undefined, childId: string) => {
    if (!parentId || !byId.has(parentId)) return;
    const list = childrenMap.get(parentId) ?? [];
    if (!list.includes(childId)) list.push(childId);
    childrenMap.set(parentId, list);
  };
  for (const m of active) {
    addChild(m.fatherId, m.id);
    addChild(m.motherId, m.id);
  }

  // Spouse index (bidirectional across marriages & spouseIds)
  const spouseMap = new Map<string, Set<string>>();
  const addSpousePair = (a?: string, b?: string) => {
    if (!a || !b || a === b || !byId.has(a) || !byId.has(b)) return;
    if (!spouseMap.has(a)) spouseMap.set(a, new Set());
    if (!spouseMap.has(b)) spouseMap.set(b, new Set());
    spouseMap.get(a)!.add(b);
    spouseMap.get(b)!.add(a);
  };
  for (const mr of marriages) {
    addSpousePair(mr.husbandId, mr.wifeId);
  }
  for (const m of active) {
    for (const sid of m.spouseIds ?? []) {
      addSpousePair(m.id, sid);
    }
  }

  // 1. Collect anchor + up to 2 ancestor levels (offset 0, -1, -2)
  const ancestorSeeds = new Map<string, number>(); // memberId -> relative gen offset (-2..0)
  const upQueue: Array<{ id: string; offset: number }> = [{ id: anchorMemberId, offset: 0 }];
  ancestorSeeds.set(anchorMemberId, 0);

  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    if (cur.offset <= -2) continue;
    const m = byId.get(cur.id);
    if (!m) continue;
    for (const pid of [m.fatherId, m.motherId]) {
      if (pid && byId.has(pid)) {
        const nextOffset = cur.offset - 1;
        const prevOffset = ancestorSeeds.get(pid);
        if (prevOffset === undefined || nextOffset > prevOffset) {
          ancestorSeeds.set(pid, nextOffset);
          upQueue.push({ id: pid, offset: nextOffset });
        }
      }
    }
  }

  // Also allow walking via anchor's direct spouses' parents/children (so married-in spouse can edit in-law 5-gen family too)
  for (const spId of spouseMap.get(anchorMemberId) ?? []) {
    if (!ancestorSeeds.has(spId)) {
      ancestorSeeds.set(spId, 0);
      const sp = byId.get(spId);
      if (sp) {
        for (const pid of [sp.fatherId, sp.motherId]) {
          if (pid && byId.has(pid) && !ancestorSeeds.has(pid)) {
            ancestorSeeds.set(pid, -1);
            const p = byId.get(pid);
            if (p) {
              for (const gpid of [p.fatherId, p.motherId]) {
                if (gpid && byId.has(gpid) && !ancestorSeeds.has(gpid)) {
                  ancestorSeeds.set(gpid, -2);
                }
              }
            }
          }
        }
      }
    }
  }

  // 2. From every ancestor seed, walk downward while offset <= +2
  const downVisited = new Map<string, number>();
  const downQueue: Array<{ id: string; offset: number }> = [];
  for (const [id, offset] of ancestorSeeds.entries()) {
    downVisited.set(id, offset);
    downQueue.push({ id, offset });
    scope.add(id);
  }

  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    if (cur.offset >= 2) continue;
    const kids = childrenMap.get(cur.id) ?? [];
    for (const kidId of kids) {
      const nextOffset = cur.offset + 1;
      const prev = downVisited.get(kidId);
      if (prev === undefined || nextOffset < prev) {
        downVisited.set(kidId, nextOffset);
        scope.add(kidId);
        downQueue.push({ id: kidId, offset: nextOffset });
      }
    }
  }

  // 3. Include spouses of every blood relative within the 5-generation scope
  const bloodSnapshot = [...scope];
  for (const id of bloodSnapshot) {
    for (const spId of spouseMap.get(id) ?? []) {
      scope.add(spId);
    }
  }

  return scope;
}

/**
 * Evaluates whether the current user can directly add/edit/link/unlink a member record:
 * - Admin & Manager: full access to all members
 * - Verified Member (`verified_member`): editable within their 5-generation family scope (ông bà, cha mẹ, anh chị em, vợ chồng, con, cháu)
 * - Guest: read-only
 */
export function canEditMemberRecord(params: {
  roleTier: UserRoleTier;
  verifiedMemberId?: string;
  targetMemberId?: string;
  fiveGenScopeIds?: ReadonlySet<string>;
}): boolean {
  const { roleTier, verifiedMemberId, targetMemberId, fiveGenScopeIds } = params;
  if (roleTier === 'admin' || roleTier === 'manager') return true;
  if (roleTier !== 'verified_member' || !verifiedMemberId) return false;
  if (!targetMemberId) return true; // creating a relative anchored in user's 5-gen scope
  if (targetMemberId === verifiedMemberId) return true;
  return Boolean(fiveGenScopeIds?.has(targetMemberId));
}

/**
 * 4-tier RBAC media visibility evaluator (GAS KhoAnh / Album 3-level visibility):
 * - public: Công khai (hiển thị trên Thư viện Ảnh chung, mọi người đều xem được)
 * - members: Gia đình (phạm vi 5 đời: ông bà, cha mẹ, anh chị em, con, cháu của chủ ảnh + Quản lý/Admin)
 * - private: Riêng tư (chỉ chủ hồ sơ + Quản lý/Admin)
 */
export function canViewMediaItem(params: {
  visibility?: MediaVisibility;
  itemMemberId?: string;
  itemTaggedMemberIds?: string[];
  roleTier: UserRoleTier;
  isSignedIn: boolean;
  verifiedMemberId?: string;
  fiveGenScopeIds?: ReadonlySet<string>;
}): boolean {
  const {
    visibility = 'public',
    itemMemberId,
    itemTaggedMemberIds = [],
    roleTier,
    isSignedIn,
    verifiedMemberId,
    fiveGenScopeIds,
  } = params;
  if (roleTier === 'admin' || roleTier === 'manager') return true;
  if (visibility === 'public') return true;
  if (visibility === 'members') {
    if (!isSignedIn && roleTier !== 'verified_member') return false;
    // When 5-gen scope is provided and media belongs to a member, enforce 5-generation family scope!
    if (fiveGenScopeIds && verifiedMemberId) {
      if (!itemMemberId && itemTaggedMemberIds.length === 0) {
        return true; // general clan internal media
      }
      if (itemMemberId && (itemMemberId === verifiedMemberId || fiveGenScopeIds.has(itemMemberId))) {
        return true;
      }
      if (itemTaggedMemberIds.some((mid) => mid === verifiedMemberId || fiveGenScopeIds.has(mid))) {
        return true;
      }
      return false;
    }
    return isSignedIn || roleTier === 'verified_member';
  }
  // private
  return Boolean(verifiedMemberId && itemMemberId && verifiedMemberId === itemMemberId);
}

export interface UnifiedAccountRow {
  key: string;
  uid?: string;
  email: string;
  phone?: string;
  displayName: string;
  effectiveRole: LegacyRoleCode;
  role4Tier: UserRoleTier;
  isBootstrapAdmin: boolean;
  hasAdminDoc: boolean;
  hasManagerDoc: boolean;
  hasSignedInAccount: boolean;
  roleBinding?: RoleBindingRecord;
  memberId?: string;
  memberName?: string;
  branchScope?: string;
  status: 'active' | 'revoked';
  note?: string;
  sourceLabel: string;
  updatedAt?: string;
}

const ROLE_SORT_WEIGHT: Record<LegacyRoleCode, number> = {
  admin: 0,
  manager: 1,
  editor: 1,
  user: 2,
  verified_member: 2,
  guest: 3,
  viewer: 3,
};

/**
 * Merges registered `/users`, `/admins`, `/managers`, `/roleBindings`, and Bootstrap Admins
 * into one deduplicated 4-tier directory with Gmail & Phone visibility.
 */
export function buildUnifiedAccountDirectory(params: {
  userAccounts: UserAccountRecord[];
  adminRecords: AdminRegistryRecord[];
  managerRecords?: ManagerRegistryRecord[];
  roleBindings: RoleBindingRecord[];
  members: Member[];
  privatePiiMap?: Record<string, MemberPrivatePii>;
  bootstrapAdminEmail: string;
  bootstrapAdminEmails?: readonly string[];
}): UnifiedAccountRow[] {
  const {
    userAccounts,
    adminRecords,
    managerRecords = [],
    roleBindings,
    members,
    privatePiiMap = {},
    bootstrapAdminEmail,
    bootstrapAdminEmails,
  } = params;
  const memberMap = new Map(members.filter((m) => !m.isDeleted).map((m) => [m.id, m]));
  const piiPhoneByEmail = new Map<string, string>();
  for (const pii of Object.values(privatePiiMap)) {
    const em = normalizeEmail(pii?.email);
    if (em && pii?.phone) piiPhoneByEmail.set(em, pii.phone);
  }
  const resolvePhone = (
    primary?: string,
    secondary?: string,
    memberId?: string,
    email?: string
  ): string | undefined => {
    const clean =
      primary?.trim() ||
      secondary?.trim() ||
      (memberId ? privatePiiMap[memberId]?.phone?.trim() : '') ||
      (email ? piiPhoneByEmail.get(normalizeEmail(email))?.trim() : '') ||
      '';
    return clean || undefined;
  };
  const bootSet = new Set<string>(
    [bootstrapAdminEmail, ...(bootstrapAdminEmails ?? [])]
      .map((e) => normalizeEmail(e))
      .filter(Boolean)
  );

  const adminByUid = new Map<string, AdminRegistryRecord>();
  const adminByEmail = new Map<string, AdminRegistryRecord>();
  for (const adm of adminRecords) {
    if (adm.uid) adminByUid.set(adm.uid, adm);
    const em = normalizeEmail(adm.email);
    if (em) adminByEmail.set(em, adm);
  }

  const managerByUid = new Map<string, ManagerRegistryRecord>();
  const managerByEmail = new Map<string, ManagerRegistryRecord>();
  for (const mgr of managerRecords) {
    if (mgr.uid) managerByUid.set(mgr.uid, mgr);
    const em = normalizeEmail(mgr.email);
    if (em) managerByEmail.set(em, mgr);
  }

  const bindingByEmail = new Map<string, RoleBindingRecord>();
  const bindingByPhone = new Map<string, RoleBindingRecord>();
  for (const rb of roleBindings) {
    const em = normalizeEmail(rb.email);
    if (em) bindingByEmail.set(em, rb);
    const normPhone = normalizeVietnamesePhone(rb.phone);
    if (normPhone) bindingByPhone.set(normPhone, rb);
  }

  const rowsByKey = new Map<string, UnifiedAccountRow>();
  const matchedBindingIds = new Set<string>();

  // 1. Signed-in /users records
  for (const acc of userAccounts) {
    const em = normalizeEmail(acc.email);
    const accNormPhone = normalizeVietnamesePhone(acc.phone);
    const rb =
      (em ? bindingByEmail.get(em) : undefined) ??
      (accNormPhone ? bindingByPhone.get(accNormPhone) : undefined);
    if (rb) matchedBindingIds.add(rb.id);
    const effectiveEmail = em || (rb ? normalizeEmail(rb.email) : '') || (accNormPhone ? buildSyntheticPhoneEmail(accNormPhone) : '');
    const key = effectiveEmail || `uid:${acc.uid}`;
    const adm = adminByUid.get(acc.uid) ?? (em ? adminByEmail.get(em) : undefined);
    const mgr = managerByUid.get(acc.uid) ?? (em ? managerByEmail.get(em) : undefined);
    const isBoot = Boolean(em && bootSet.has(em));
    const hasAdminDoc = Boolean(adm);
    const hasManagerDoc = Boolean(mgr);
    const bindingActive = rb && rb.status !== 'revoked';

    const memberId =
      acc.verifiedMemberId ||
      (bindingActive ? rb?.memberId : undefined) ||
      acc.linkedMemberId ||
      undefined;
    const memberObj = memberId ? memberMap.get(memberId) : undefined;

    let effectiveRole: LegacyRoleCode = 'viewer';
    if (isBoot || hasAdminDoc || (bindingActive && rb?.role === 'admin')) {
      effectiveRole = 'admin';
    } else if (hasManagerDoc || (bindingActive && rb?.role === 'manager')) {
      effectiveRole = 'manager';
    } else if (bindingActive && rb?.role === 'editor') {
      effectiveRole = 'editor';
    } else if (
      acc.verifiedMemberId ||
      (bindingActive && (rb?.role === 'verified_member' || rb?.role === 'user'))
    ) {
      effectiveRole = 'verified_member';
    }

    const status: 'active' | 'revoked' =
      rb && rb.status === 'revoked' && !isBoot && !hasAdminDoc ? 'revoked' : 'active';

    const resolvedPhone = resolvePhone(acc.phone, rb?.phone, memberId, em);
    const isPhoneOnlyAccount = !em || isSyntheticPhoneEmail(effectiveEmail);

    const sourceLabel = isBoot
      ? 'Quản trị gốc hệ thống'
      : hasAdminDoc
        ? 'Quản trị viên (/admins)'
        : hasManagerDoc
          ? 'Quản lý (/managers)'
          : rb && acc.uid
            ? isPhoneOnlyAccount
              ? 'Đăng nhập SĐT & Có phân quyền'
              : 'Đã đăng nhập & Có phân quyền'
            : acc.verifiedMemberId
              ? 'Người dùng đã xác thực chính chủ'
              : isPhoneOnlyAccount
                ? 'Tài khoản Số điện thoại (OTP)'
                : 'Tài khoản Google đã đăng nhập';

    rowsByKey.set(key, {
      key,
      uid: acc.uid,
      email: effectiveEmail || acc.uid,
      phone: resolvedPhone,
      displayName:
        acc.displayName ||
        rb?.displayName ||
        memberObj?.fullName ||
        (resolvedPhone ? formatVietnamPhoneDisplay(resolvedPhone) : '') ||
        effectiveEmail ||
        acc.uid,
      effectiveRole,
      role4Tier: normalizeRoleTo4Tier(effectiveRole),
      isBootstrapAdmin: isBoot,
      hasAdminDoc,
      hasManagerDoc,
      hasSignedInAccount: true,
      roleBinding: rb,
      memberId,
      memberName: memberObj?.fullName,
      branchScope: rb?.branchScope,
      status,
      note: rb?.note,
      sourceLabel,
      updatedAt: rb?.updatedAt || acc.updatedAt || acc.createdAt,
    });
  }

  // 2. /admins records not yet in /users
  for (const adm of adminRecords) {
    const em = normalizeEmail(adm.email);
    const key = em || `uid:${adm.uid}`;
    if (rowsByKey.has(key)) continue;
    const rb = em ? bindingByEmail.get(em) : undefined;
    const memberId = rb?.memberId || undefined;
    const memberObj = memberId ? memberMap.get(memberId) : undefined;
    const isBoot = Boolean(em && bootSet.has(em));

    rowsByKey.set(key, {
      key,
      uid: adm.uid,
      email: em || adm.uid,
      phone: resolvePhone(rb?.phone, undefined, memberId, em),
      displayName: rb?.displayName || memberObj?.fullName || em || adm.uid,
      effectiveRole: 'admin',
      role4Tier: 'admin',
      isBootstrapAdmin: isBoot,
      hasAdminDoc: true,
      hasManagerDoc: false,
      hasSignedInAccount: false,
      roleBinding: rb,
      memberId,
      memberName: memberObj?.fullName,
      branchScope: rb?.branchScope,
      status: 'active',
      note: rb?.note,
      sourceLabel: isBoot ? 'Quản trị gốc hệ thống' : 'Quản trị viên (Bảng /admins)',
      updatedAt: adm.grantedAt || rb?.updatedAt,
    });
  }

  // 3. /managers records not yet in /users or /admins
  for (const mgr of managerRecords) {
    const em = normalizeEmail(mgr.email);
    const key = em || `uid:${mgr.uid}`;
    if (rowsByKey.has(key)) continue;
    const rb = em ? bindingByEmail.get(em) : undefined;
    const memberId = rb?.memberId || undefined;
    const memberObj = memberId ? memberMap.get(memberId) : undefined;

    rowsByKey.set(key, {
      key,
      uid: mgr.uid,
      email: em || mgr.uid,
      phone: resolvePhone(rb?.phone, undefined, memberId, em),
      displayName: rb?.displayName || memberObj?.fullName || em || mgr.uid,
      effectiveRole: 'manager',
      role4Tier: 'manager',
      isBootstrapAdmin: false,
      hasAdminDoc: false,
      hasManagerDoc: true,
      hasSignedInAccount: false,
      roleBinding: rb,
      memberId,
      memberName: memberObj?.fullName,
      branchScope: rb?.branchScope,
      status: 'active',
      note: rb?.note,
      sourceLabel: 'Quản lý (Bảng /managers)',
      updatedAt: mgr.grantedAt || rb?.updatedAt,
    });
  }

  // 4. Pre-authorized /roleBindings (legacy PhanQuyen / TaiKhoan & SĐT-only bindings) not yet signed in
  for (const rb of roleBindings) {
    const em = normalizeEmail(rb.email);
    if (!em || rowsByKey.has(em) || matchedBindingIds.has(rb.id)) continue;
    const isBoot = bootSet.has(em);
    const isPhoneOnly = isSyntheticPhoneEmail(em);
    const memberId = rb.memberId || undefined;
    const memberObj = memberId ? memberMap.get(memberId) : undefined;
    const resolvedPhone = resolvePhone(rb.phone, undefined, memberId, isPhoneOnly ? undefined : em);
    const effectiveRole: LegacyRoleCode = isBoot
      ? 'admin'
      : rb.status === 'revoked'
        ? 'viewer'
        : rb.role;

    rowsByKey.set(em, {
      key: em,
      email: em,
      phone: resolvedPhone,
      displayName:
        rb.displayName ||
        memberObj?.fullName ||
        (resolvedPhone ? formatVietnamPhoneDisplay(resolvedPhone) : '') ||
        em,
      effectiveRole,
      role4Tier: normalizeRoleTo4Tier(effectiveRole),
      isBootstrapAdmin: isBoot,
      hasAdminDoc: false,
      hasManagerDoc: false,
      hasSignedInAccount: false,
      roleBinding: rb,
      memberId,
      memberName: memberObj?.fullName,
      branchScope: rb.branchScope,
      status: isBoot ? 'active' : rb.status,
      note: rb.note,
      sourceLabel: isBoot
        ? 'Quản trị gốc hệ thống'
        : isPhoneOnly
          ? 'Đăng ký SĐT (Chờ đăng nhập OTP)'
          : 'Phân quyền GAS (Chờ đăng nhập)',
      updatedAt: rb.updatedAt || rb.createdAt,
    });
  }

  // 5. Guarantee every Bootstrap Admin is always visible
  for (const bootEmail of bootSet) {
    if (!rowsByKey.has(bootEmail)) {
      rowsByKey.set(bootEmail, {
        key: bootEmail,
        email: bootEmail,
        displayName:
          bootEmail === 'thaidx86@gmail.com'
            ? 'Chủ sở hữu hệ thống (thaidx86@gmail.com)'
            : 'Quản trị viên khởi tạo (Bootstrap Admin)',
        effectiveRole: 'admin',
        role4Tier: 'admin',
        isBootstrapAdmin: true,
        hasAdminDoc: true,
        hasManagerDoc: false,
        hasSignedInAccount: false,
        status: 'active',
        note: 'Tài khoản quản trị gốc được bảo vệ bởi Firestore Security Rules.',
        sourceLabel: 'Quản trị gốc hệ thống',
      });
    }
  }

  return [...rowsByKey.values()].sort((a, b) => {
    if (a.isBootstrapAdmin !== b.isBootstrapAdmin) return a.isBootstrapAdmin ? -1 : 1;
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    const rw = ROLE_SORT_WEIGHT[a.effectiveRole] - ROLE_SORT_WEIGHT[b.effectiveRole];
    if (rw !== 0) return rw;
    return a.email.localeCompare(b.email, 'vi');
  });
}

export function filterUnifiedAccounts(
  rows: UnifiedAccountRow[],
  rawQuery: string,
  roleFilter: LegacyRoleCode | 'all' = 'all'
): UnifiedAccountRow[] {
  const qNorm = normalizeTextVi(rawQuery);
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  return rows.filter((r) => {
    if (roleFilter !== 'all') {
      if (roleFilter === 'manager') {
        if (r.role4Tier !== 'manager') return false;
      } else if (roleFilter === 'user' || roleFilter === 'verified_member') {
        if (r.role4Tier !== 'verified_member') return false;
      } else if (roleFilter === 'guest' || roleFilter === 'viewer') {
        if (r.role4Tier !== 'guest') return false;
      } else if (r.effectiveRole !== roleFilter) {
        return false;
      }
    }
    if (tokens.length === 0) return true;
    const normPhone = normalizeVietnamesePhone(r.phone);
    const e164Phone = toE164VietnamPhone(r.phone);
    const hay = normalizeTextVi(
      [
        isSyntheticPhoneEmail(r.email) ? 'sdt dien thoai otp' : r.email,
        r.phone ?? '',
        normalizePhoneDigits(r.phone),
        normPhone,
        e164Phone,
        formatVietnamPhoneDisplay(r.phone),
        r.displayName,
        r.memberId ?? '',
        r.memberName ?? '',
        r.branchScope ?? '',
        r.note ?? '',
        LEGACY_ROLE_LABELS[r.effectiveRole],
        r.sourceLabel,
      ].join(' ')
    );
    return tokens.every((tok) => hay.includes(tok));
  });
}

/**
 * Builds a privacy-aware map `memberId -> emails[]` for Gmail search across Home, Directory, and Ctrl+K.
 * - Admin & Manager: sees emails from `privatePiiMap`, `userAccounts`, and active `roleBindings`.
 * - Verified member: sees only their own `verifiedMemberId` email (never leaks other members' PII).
 * - Public guest: empty map (zero PII leakage).
 */
export function buildAuthorizedMemberEmailMap(params: {
  isAdmin: boolean;
  isManager?: boolean;
  verifiedMemberId?: string;
  currentUserEmail?: string | null;
  privatePiiMap: Record<string, MemberPrivatePii>;
  userAccounts: UserAccountRecord[];
  roleBindings: RoleBindingRecord[];
}): Record<string, string[]> {
  const {
    isAdmin,
    isManager = false,
    verifiedMemberId,
    currentUserEmail,
    privatePiiMap,
    userAccounts,
    roleBindings,
  } = params;

  const result: Record<string, string[]> = {};
  const addEmail = (memberId?: string, rawEmail?: string | null) => {
    const mid = String(memberId ?? '').trim();
    const em = normalizeEmail(rawEmail);
    if (!mid || !em) return;
    const list = result[mid] ?? [];
    if (!list.includes(em)) list.push(em);
    result[mid] = list;
  };

  if (isAdmin || isManager) {
    for (const [mid, pii] of Object.entries(privatePiiMap)) {
      addEmail(mid, pii?.email);
    }
    for (const acc of userAccounts) {
      addEmail(acc.verifiedMemberId || acc.linkedMemberId, acc.email);
    }
    for (const rb of roleBindings) {
      if (rb.status !== 'revoked' && rb.memberId) {
        addEmail(rb.memberId, rb.email);
      }
    }
    return result;
  }

  if (verifiedMemberId) {
    addEmail(verifiedMemberId, currentUserEmail);
    addEmail(verifiedMemberId, privatePiiMap[verifiedMemberId]?.email);
  }

  return result;
}

export interface GasAccountSyncPlan {
  bindingsToSave: RoleBindingRecord[];
  usersToUpdate: Array<{ uid: string; email: string; verifiedMemberId?: string; phone?: string }>;
  managersToGrant: Array<{ uid: string; email: string }>;
  adminsToGrant: Array<{ uid: string; email: string }>;
}

/**
 * Computes a safe, idempotent sync plan uniting:
 * 1. Member PII emails + phone numbers from legacy GAS `ThanhVien` -> `roleBindings` (creating or enriching phone/memberId)
 * 2. Signed-in `/users` accounts matching active `roleBindings` -> syncing `verifiedMemberId`, `phone`, `/managers`, `/admins`
 */
export function planGasAccountSync(params: {
  members: Member[];
  privatePiiMap: Record<string, MemberPrivatePii>;
  roleBindings: RoleBindingRecord[];
  userAccounts: UserAccountRecord[];
  adminRecords: AdminRegistryRecord[];
  managerRecords: ManagerRegistryRecord[];
}): GasAccountSyncPlan {
  const { members, privatePiiMap, roleBindings, userAccounts, adminRecords, managerRecords } = params;
  const memberById = new Map(members.filter((m) => !m.isDeleted).map((m) => [m.id, m]));
  const bindingByEmail = new Map<string, RoleBindingRecord>();
  for (const rb of roleBindings) {
    const em = normalizeEmail(rb.email);
    if (em) bindingByEmail.set(em, rb);
  }

  const bindingsToSaveMap = new Map<string, RoleBindingRecord>();

  // 1. Pull Gmail & Phone from member PII into roleBindings
  for (const pii of Object.values(privatePiiMap)) {
    const em = normalizeEmail(pii?.email);
    if (!em || !isValidGmailOrEmail(em)) continue;
    const member = memberById.get(pii.memberId);
    const existing = bindingByEmail.get(em);
    const cleanPhone = normalizePhoneDigits(pii.phone) || undefined;

    if (!existing) {
      const nextBinding: RoleBindingRecord = {
        id: makeRoleBindingDocId(em),
        email: em,
        phone: cleanPhone,
        displayName: member?.fullName,
        role: 'verified_member',
        memberId: pii.memberId,
        branchScope: member?.branch,
        status: 'active',
        note: 'Tự động đồng bộ từ hồ sơ Thành viên (GAS)',
      };
      bindingsToSaveMap.set(em, nextBinding);
      bindingByEmail.set(em, nextBinding);
    } else if (
      (!existing.phone && cleanPhone) ||
      (!existing.memberId && pii.memberId) ||
      (!existing.displayName && member?.fullName)
    ) {
      const enriched: RoleBindingRecord = {
        ...existing,
        phone: existing.phone || cleanPhone,
        memberId: existing.memberId || pii.memberId,
        displayName: existing.displayName || member?.fullName,
      };
      bindingsToSaveMap.set(em, enriched);
      bindingByEmail.set(em, enriched);
    }
  }

  // 2. Match signed-in /users against active roleBindings
  const adminUids = new Set(adminRecords.map((a) => a.uid));
  const managerUids = new Set(managerRecords.map((m) => m.uid));
  const usersToUpdate: GasAccountSyncPlan['usersToUpdate'] = [];
  const managersToGrant: GasAccountSyncPlan['managersToGrant'] = [];
  const adminsToGrant: GasAccountSyncPlan['adminsToGrant'] = [];

  for (const acc of userAccounts) {
    const em = normalizeEmail(acc.email);
    if (!em) continue;
    const rb = bindingByEmail.get(em);
    if (!rb || rb.status === 'revoked') continue;

    const targetMemberId = rb.memberId || acc.verifiedMemberId || '';
    const targetPhone = rb.phone || acc.phone || '';
    if (
      (targetMemberId && targetMemberId !== (acc.verifiedMemberId || '')) ||
      (targetPhone && targetPhone !== (acc.phone || ''))
    ) {
      usersToUpdate.push({
        uid: acc.uid,
        email: em,
        verifiedMemberId: targetMemberId || undefined,
        phone: targetPhone || undefined,
      });
    }

    const tier = normalizeRoleTo4Tier(rb.role);
    if (tier === 'admin' && !adminUids.has(acc.uid) && !isBootstrapAdminEmail(em)) {
      adminsToGrant.push({ uid: acc.uid, email: em });
    } else if (tier === 'manager' && !managerUids.has(acc.uid) && !adminUids.has(acc.uid)) {
      managersToGrant.push({ uid: acc.uid, email: em });
    }
  }

  return {
    bindingsToSave: [...bindingsToSaveMap.values()],
    usersToUpdate,
    managersToGrant,
    adminsToGrant,
  };
}
