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
    recommendedBgUrl?: string;
    recommendedFestiveEffect?: 'none' | 'petals' | 'lanterns';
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
    recommendedFestiveEffect: 'none',
  },
  tet: {
    id: 'tet',
    label: 'Tết Nguyên Đán',
    doodleUrl: '/images/doodle_tet_heritage_1798076551144.jpg',
    doodleTitle: 'Chúc Mừng Năm Mới — Xuân An Khang Thịnh Vượng',
    bannerText: 'Chúc Mừng Năm Mới — Gia Tộc Đinh Xuân An Khang, Sum Vầy',
    bannerSubtext: 'Kính chúc các cụ cao niên bách niên giai lão, con cháu mạnh khỏe thành đạt',
    bannerTone: 'crimson',
    recommendedBgUrl: '/images/bg_spring_apricot_peach.jpg',
    recommendedFestiveEffect: 'petals',
  },
  gio_to: {
    id: 'gio_to',
    label: 'Lễ Giỗ Tổ Dòng Họ',
    doodleUrl: '/images/doodle_gio_to_1798076551492.jpg',
    doodleTitle: 'Lễ Giỗ Tổ Dòng Họ Đinh Xuân — Uống Nước Nhớ Nguồn',
    bannerText: 'Thành Kính Tưởng Niệm Tổ Tiên — Lễ Giỗ Tổ Dòng Họ Đinh Xuân',
    bannerSubtext: 'Kính mời con cháu nội ngoại về dâng hương tại Nhà thờ họ',
    bannerTone: 'amber',
    recommendedBgUrl: '/images/bg_dong_son_bronze.jpg',
    recommendedFestiveEffect: 'none',
  },
  mung_tho: {
    id: 'mung_tho',
    label: 'Lễ Mừng Thọ',
    doodleUrl: '/images/doodle_mung_tho_1798076553043.jpg',
    doodleTitle: 'Kính Chúc Bách Niên Giai Lão — Lễ Mừng Thọ Dòng Họ',
    bannerText: 'Chúc Mừng Lễ Mừng Thọ Các Cụ Cao Niên Dòng Họ Đinh Xuân',
    bannerSubtext: 'Thọ · Thượng thọ · Đại thọ · Thượng thượng thọ · Bách tuế',
    bannerTone: 'amber',
    recommendedBgUrl: '/images/bg_hoang_trieu_clouds.jpg',
    recommendedFestiveEffect: 'none',
  },
  thanh_minh: {
    id: 'thanh_minh',
    label: 'Tiết Thanh Minh',
    doodleUrl: '/images/doodle_thanh_minh_spring.jpg',
    doodleTitle: 'Tiết Thanh Minh — Tảo Mộ & Tri Ân Nguồn Cội',
    bannerText: 'Tiết Thanh Minh — Con Cháu Về Thăm Viếng Mộ Phần Tổ Tiên',
    bannerSubtext: 'Gìn giữ hương khói tổ đường, kết nối các thế hệ nội ngoại',
    bannerTone: 'emerald',
    recommendedBgUrl: '/images/bg_village_banyan_ink.jpg',
    recommendedFestiveEffect: 'none',
  },
  vu_lan: {
    id: 'vu_lan',
    label: 'Mùa Vu Lan Báo Hiếu',
    doodleUrl: '/images/doodle_vu_lan_lotus.jpg',
    doodleTitle: 'Mùa Vu Lan Báo Hiếu — Tri Ân Công Đức Sinh Thành',
    bannerText: 'Mùa Vu Lan Báo Hiếu — Tri Ân Cha Mẹ & Tổ Tiên',
    bannerSubtext: 'Công cha như núi Thái Sơn, nghĩa mẹ như nước trong nguồn chảy ra',
    bannerTone: 'emerald',
    recommendedBgUrl: '/images/bg_lotus_pink_watercolor.jpg',
    recommendedFestiveEffect: 'none',
  },
  trung_thu: {
    id: 'trung_thu',
    label: 'Trung Thu & Khuyến Học',
    doodleUrl: '/images/bg_autumn_moon_lantern.jpg',
    doodleTitle: 'Đêm Hội Trăng Rằm & Khuyến Học Dòng Họ',
    bannerText: 'Vui Tết Trung Thu & Trao Thưởng Quỹ Khuyến Học Dòng Họ',
    bannerSubtext: 'Động viên con cháu hiếu học, rạng danh truyền thống dòng họ Đinh Xuân',
    bannerTone: 'amber',
    recommendedBgUrl: '/images/bg_autumn_moon_lantern.jpg',
    recommendedFestiveEffect: 'lanterns',
  },
  hop_ho: {
    id: 'hop_ho',
    label: 'Họp Họ & Đại Hội Tộc',
    doodleUrl: '/images/courtyard_gathering_1797943274450.jpg',
    doodleTitle: 'Họp Mặt Thường Niên & Đoàn Kết Dòng Họ Đinh Xuân',
    bannerText: 'Thông Báo Họp Họ Thường Niên — Gắn Kết Các Chi Nhánh',
    bannerSubtext: 'Kính mời bà con cô bác, dâu rể nội ngoại sắp xếp về dự đông đủ',
    bannerTone: 'emerald',
    recommendedBgUrl: '/images/bg_village_banyan_ink.jpg',
    recommendedFestiveEffect: 'none',
  },
  custom: {
    id: 'custom',
    label: 'Tự tùy chỉnh ảnh & thông điệp',
    doodleUrl: '',
    doodleTitle: '',
    bannerText: '',
    bannerSubtext: '',
    bannerTone: 'emerald',
    recommendedFestiveEffect: 'none',
  },
};

export const HOME_BACKGROUND_PRESETS: Array<{
  id: string;
  label: string;
  url: string;
  category: 'watercolor' | 'heritage_art' | 'seasonal' | 'heritage';
  recommendedOpacity?: number;
}> = [
  { id: 'none', label: 'Nền giấy cổ điển (Trơn)', url: '', category: 'watercolor', recommendedOpacity: 18 },
  {
    id: 'lotus_pink_watercolor',
    label: 'Hoa sen thủy mặc (Hồng phấn)',
    url: '/images/bg_lotus_pink_watercolor.jpg',
    category: 'watercolor',
    recommendedOpacity: 48,
  },
  {
    id: 'lotus_jade_mist',
    label: 'Đầm sen sương sớm (Xanh ngọc)',
    url: '/images/bg_lotus_jade_mist.jpg',
    category: 'watercolor',
    recommendedOpacity: 46,
  },
  {
    id: 'lotus_parchment',
    label: 'Hoa sen giấy dó cổ điển',
    url: '/images/bg_parchment_lotus_1798076555703.jpg',
    category: 'watercolor',
    recommendedOpacity: 36,
  },
  {
    id: 'son_thuy_cranes',
    label: 'Sơn thủy & Song Hạc',
    url: '/images/bg_son_thuy_cranes.jpg',
    category: 'watercolor',
    recommendedOpacity: 44,
  },
  {
    id: 'truc_mai_do_paper',
    label: 'Trúc Mai cổ phong (Giấy dó)',
    url: '/images/bg_truc_mai_do_paper.jpg',
    category: 'watercolor',
    recommendedOpacity: 42,
  },
  // Nhóm Di sản Văn hóa (thay thế hoàn toàn Watermark SVG thô cũ)
  {
    id: 'dong_son_bronze',
    label: 'Trống đồng Đông Sơn (Giấy dó)',
    url: '/images/bg_dong_son_bronze.jpg',
    category: 'heritage_art',
    recommendedOpacity: 50,
  },
  {
    id: 'village_banyan_ink',
    label: 'Mái đình cây đa thủy mặc',
    url: '/images/bg_village_banyan_ink.jpg',
    category: 'heritage_art',
    recommendedOpacity: 44,
  },
  {
    id: 'scroll',
    label: 'Gia phả giấy dó cổ',
    url: '/images/chronicle_scroll_1797943272822.jpg',
    category: 'heritage_art',
    recommendedOpacity: 24,
  },
  // Nhóm Bốn mùa & Lễ tiết
  {
    id: 'spring_apricot_peach',
    label: 'Xuân Hoa Đào & Mai vàng',
    url: '/images/bg_spring_apricot_peach.jpg',
    category: 'seasonal',
    recommendedOpacity: 52,
  },
  {
    id: 'hoang_trieu_clouds',
    label: 'Mây ngũ sắc & Hoa đào',
    url: '/images/bg_hoang_trieu_clouds.jpg',
    category: 'seasonal',
    recommendedOpacity: 44,
  },
  {
    id: 'autumn_moon_lantern',
    label: 'Thu Trăng Rằm & Đèn lồng',
    url: '/images/bg_autumn_moon_lantern.jpg',
    category: 'seasonal',
    recommendedOpacity: 48,
  },
  {
    id: 'thanh_minh_art',
    label: 'Thanh Minh sơn thủy sớm mai',
    url: '/images/doodle_thanh_minh_spring.jpg',
    category: 'seasonal',
    recommendedOpacity: 36,
  },
  {
    id: 'vu_lan_art',
    label: 'Đầm sen hoa đăng Vu Lan',
    url: '/images/doodle_vu_lan_lotus.jpg',
    category: 'seasonal',
    recommendedOpacity: 34,
  },
  // Nhóm Ảnh Từ đường thực tế
  {
    id: 'ancestral_hall',
    label: 'Nhà thờ tổ Đinh Xuân',
    url: '/images/hero_ancestral_hall_1797943271920.jpg',
    category: 'heritage',
    recommendedOpacity: 22,
  },
  {
    id: 'courtyard',
    label: 'Sân đình họp họ',
    url: '/images/courtyard_gathering_1797943274450.jpg',
    category: 'heritage',
    recommendedOpacity: 22,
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
  borderStyle: 'none',
  borderColor: '#9A7B3E',
  borderOpacity: 75,
  borderThickness: 95,
  watermarkType: 'none',
  watermarkOpacity: 8,
  watermarkScale: 95,
  paperTexture: false,
  titleFont: 'inherit',
  mottoFont: 'inherit',
  bannerFont: 'inherit',
  titleColor: '',
  mottoColor: '',
  titleScale: 'md',
  textHalo: 'soft',
  bannerOpacity: 94,
  showEventCountdown: false,
  backgroundScrim: 55,
  backgroundBlur: 0,
  backgroundPosition: 'center',
  cardOpacity: 88,
  cardBlur: 'sm',
  cardBorderStyle: 'hairline',
  cardBorderColor: '#CFC8B9',
  cardBorderOpacity: 75,
  titleBoxMode: 'floating',
  titleBoxOpacity: 0,
  searchBoxOpacity: 92,
  featuredLayout: 'carousel',
  doodleFit: 'cover',
  doodleAspect: '16/9',
  doodleFocalY: 50,
  doodleFrameStyle: 'soft',
  eventEndDate: '',
  festiveEffect: 'none',
};

const ALLOWED_PRESETS: HomeEventPreset[] = [
  'default',
  'tet',
  'gio_to',
  'mung_tho',
  'thanh_minh',
  'vu_lan',
  'trung_thu',
  'hop_ho',
  'custom',
];

const ALLOWED_BANNER_TONES: HomeBannerTone[] = ['emerald', 'amber', 'crimson', 'stone', 'glass'];

const ALLOWED_HOME_BORDERS = new Set<NonNullable<HomeCustomizationConfig['borderStyle']>>([
  'none',
  'thin-single',
  'woodblock-notched',
  'meander-seal',
  'dragon-phoenix',
  'lotus-four-seasons',
  'ink-bamboo-plum',
]);

const ALLOWED_HOME_WATERMARKS = new Set<NonNullable<HomeCustomizationConfig['watermarkType']>>([
  'none',
  'dong-son-drum',
  'vietnam-lotus',
  'cranes-pine',
  'longevity-five-bats',
  'ly-tran-clouds',
  'bamboo-grove',
  'landscape-ink',
]);

const ALLOWED_HOME_CALLIGRAPHY_FONTS = new Set<
  NonNullable<HomeCustomizationConfig['titleFont']>
>([
  'inherit',
  'utm-ong-do-gia',
  'utm-ong-do-tre',
  'utm-thuphap-thien-an',
  'hl-thuphap',
  'uvn-thu-phap',
  'uvn-giong-song',
  'hy-thuphap-1',
  'hy-thuphap-2',
  'hy-thuphap-3',
  'hy-thuphap-4',
  'hy-thuphap-5',
  'hy-thuphap-6',
  'hy-thuphap-7',
  'hy-thuphap-8',
  'hy-thuphap-9',
  'hy-thuphap-10',
  'hy-thuphap-11',
  'hy-thuphap-12',
  'water-brush',
  'comforter-brush',
  'splash-brush',
  'qwitcher-grypen',
  'kolker-brush',
  'hurricane',
  'petemoss',
  'smooch',
  'charm',
  'dancing-script',
  'noto-serif',
]);

const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

  const clampNum = (val: unknown, min: number, max: number, fb: number): number => {
    const n = Number(val);
    return Number.isFinite(n) && val !== '' && val !== null && val !== undefined
      ? Math.max(min, Math.min(max, Math.round(n)))
      : fb;
  };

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
    Number.isFinite(rawOpacity) && rawOpacity >= 0 && rawOpacity <= 80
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

  const borderStyle =
    typeof obj.borderStyle === 'string' &&
    ALLOWED_HOME_BORDERS.has(obj.borderStyle as NonNullable<HomeCustomizationConfig['borderStyle']>)
      ? (obj.borderStyle as NonNullable<HomeCustomizationConfig['borderStyle']>)
      : fallback.borderStyle ?? 'none';

  const borderColor =
    typeof obj.borderColor === 'string' && HEX_COLOR_PATTERN.test(obj.borderColor.trim())
      ? obj.borderColor.trim()
      : fallback.borderColor ?? '#9A7B3E';

  const rawBorderOpacity = Number(obj.borderOpacity);
  const borderOpacity =
    Number.isFinite(rawBorderOpacity) && rawBorderOpacity >= 15 && rawBorderOpacity <= 100
      ? Math.round(rawBorderOpacity)
      : fallback.borderOpacity ?? 75;

  const rawBorderThickness = Number(obj.borderThickness);
  const borderThickness =
    Number.isFinite(rawBorderThickness) && rawBorderThickness >= 75 && rawBorderThickness <= 140
      ? Math.round(rawBorderThickness)
      : fallback.borderThickness ?? 95;

  const watermarkType =
    typeof obj.watermarkType === 'string' &&
    ALLOWED_HOME_WATERMARKS.has(
      obj.watermarkType as NonNullable<HomeCustomizationConfig['watermarkType']>
    )
      ? (obj.watermarkType as NonNullable<HomeCustomizationConfig['watermarkType']>)
      : fallback.watermarkType ?? 'none';

  const rawWmOpacity = Number(obj.watermarkOpacity);
  const watermarkOpacity =
    Number.isFinite(rawWmOpacity) && rawWmOpacity >= 2 && rawWmOpacity <= 30
      ? Math.round(rawWmOpacity)
      : fallback.watermarkOpacity ?? 8;

  const rawWmScale = Number(obj.watermarkScale);
  const watermarkScale =
    Number.isFinite(rawWmScale) && rawWmScale >= 55 && rawWmScale <= 140
      ? Math.round(rawWmScale)
      : fallback.watermarkScale ?? 95;

  const pickCalligraphy = (
    rawFont: unknown,
    fb: HomeCustomizationConfig['titleFont']
  ): NonNullable<HomeCustomizationConfig['titleFont']> =>
    typeof rawFont === 'string' &&
    ALLOWED_HOME_CALLIGRAPHY_FONTS.has(
      rawFont as NonNullable<HomeCustomizationConfig['titleFont']>
    )
      ? (rawFont as NonNullable<HomeCustomizationConfig['titleFont']>)
      : fb ?? 'inherit';

  const pickOptionalHex = (val: unknown, fb = ''): string => {
    if (val === '') return '';
    if (typeof val === 'string' && HEX_COLOR_PATTERN.test(val.trim())) return val.trim();
    return fb;
  };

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
    borderStyle,
    borderColor,
    borderOpacity,
    borderThickness,
    watermarkType,
    watermarkOpacity,
    watermarkScale,
    paperTexture:
      typeof obj.paperTexture === 'boolean' ? obj.paperTexture : fallback.paperTexture ?? false,
    titleFont: pickCalligraphy(obj.titleFont, fallback.titleFont),
    mottoFont: pickCalligraphy(obj.mottoFont, fallback.mottoFont),
    bannerFont: pickCalligraphy(obj.bannerFont, fallback.bannerFont),
    titleColor: pickOptionalHex(obj.titleColor, fallback.titleColor ?? ''),
    mottoColor: pickOptionalHex(obj.mottoColor, fallback.mottoColor ?? ''),
    titleScale:
      obj.titleScale === 'sm' || obj.titleScale === 'lg'
        ? obj.titleScale
        : obj.titleScale === 'md'
          ? 'md'
          : fallback.titleScale ?? 'md',
    textHalo:
      obj.textHalo === 'none' || obj.textHalo === 'soft' || obj.textHalo === 'strong'
        ? obj.textHalo
        : fallback.textHalo ?? 'soft',
    bannerOpacity: clampNum(obj.bannerOpacity, 20, 100, fallback.bannerOpacity ?? 94),
    showEventCountdown:
      typeof obj.showEventCountdown === 'boolean'
        ? obj.showEventCountdown
        : fallback.showEventCountdown ?? false,
    backgroundScrim: clampNum(obj.backgroundScrim, 0, 90, fallback.backgroundScrim ?? 55),
    backgroundBlur: clampNum(obj.backgroundBlur, 0, 12, fallback.backgroundBlur ?? 0),
    backgroundPosition:
      obj.backgroundPosition === 'top' ||
      obj.backgroundPosition === 'center' ||
      obj.backgroundPosition === 'bottom'
        ? obj.backgroundPosition
        : fallback.backgroundPosition ?? 'center',
    cardOpacity: clampNum(obj.cardOpacity, 0, 100, fallback.cardOpacity ?? 88),
    cardBlur:
      obj.cardBlur === 'none' || obj.cardBlur === 'sm' || obj.cardBlur === 'md'
        ? obj.cardBlur
        : fallback.cardBlur ?? 'sm',
    cardBorderStyle:
      obj.cardBorderStyle === 'none' ||
      obj.cardBorderStyle === 'hairline' ||
      obj.cardBorderStyle === 'double' ||
      obj.cardBorderStyle === 'gold'
        ? obj.cardBorderStyle
        : fallback.cardBorderStyle ?? 'hairline',
    cardBorderColor:
      typeof obj.cardBorderColor === 'string' && HEX_COLOR_PATTERN.test(obj.cardBorderColor.trim())
        ? obj.cardBorderColor.trim()
        : fallback.cardBorderColor ?? '#CFC8B9',
    cardBorderOpacity: clampNum(obj.cardBorderOpacity, 0, 100, fallback.cardBorderOpacity ?? 75),
    titleBoxMode:
      obj.titleBoxMode === 'floating' ||
      obj.titleBoxMode === 'glass' ||
      obj.titleBoxMode === 'framed'
        ? obj.titleBoxMode
        : fallback.titleBoxMode ?? 'floating',
    titleBoxOpacity: clampNum(obj.titleBoxOpacity, 0, 100, fallback.titleBoxOpacity ?? 0),
    searchBoxOpacity: clampNum(obj.searchBoxOpacity, 25, 100, fallback.searchBoxOpacity ?? 92),
    featuredLayout:
      obj.featuredLayout === 'grid' || obj.featuredLayout === 'carousel'
        ? obj.featuredLayout
        : fallback.featuredLayout ?? 'carousel',
    doodleFit:
      obj.doodleFit === 'cover' || obj.doodleFit === 'contain'
        ? obj.doodleFit
        : fallback.doodleFit ?? 'cover',
    doodleAspect:
      obj.doodleAspect === '21/9' ||
      obj.doodleAspect === '16/9' ||
      obj.doodleAspect === '4/3' ||
      obj.doodleAspect === 'auto'
        ? obj.doodleAspect
        : fallback.doodleAspect ?? '16/9',
    doodleFocalY: clampNum(obj.doodleFocalY, 0, 100, fallback.doodleFocalY ?? 50),
    doodleFrameStyle:
      obj.doodleFrameStyle === 'soft' ||
      obj.doodleFrameStyle === 'gold' ||
      obj.doodleFrameStyle === 'fade' ||
      obj.doodleFrameStyle === 'none'
        ? obj.doodleFrameStyle
        : fallback.doodleFrameStyle ?? 'soft',
    eventEndDate:
      typeof obj.eventEndDate === 'string' && ISO_DATE_PATTERN.test(obj.eventEndDate.trim())
        ? obj.eventEndDate.trim()
        : fallback.eventEndDate ?? '',
    festiveEffect:
      obj.festiveEffect === 'none' ||
      obj.festiveEffect === 'petals' ||
      obj.festiveEffect === 'lanterns'
        ? obj.festiveEffect
        : fallback.festiveEffect ?? 'none',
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
  /** All Firebase UIDs merged into this single person identity (e.g. Google UID + Phone-PIN UID) */
  linkedUids?: string[];
  /** All normalized emails merged into this identity (real Gmail + synthetic phone email if both exist) */
  mergedEmails?: string[];
  /** Available login channels linked to this unified identity */
  loginMethods?: Array<'email' | 'phone'>;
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

function getRealNormalizedEmail(raw?: string | null): string {
  const em = normalizeEmail(raw);
  if (!em || isSyntheticPhoneEmail(em) || !em.includes('@')) return '';
  return em;
}

function getNormalizedAccountPhone(phone?: string | null, email?: string | null): string {
  return normalizeVietnamesePhone(phone) || extractPhoneFromSyntheticEmail(email);
}

/**
 * Merges registered `/users`, `/admins`, `/managers`, `/roleBindings`, and Bootstrap Admins
 * into one deduplicated 4-tier directory with transitive Email + Phone + MemberId identity merging.
 * If the same clan member/account has both a Gmail login and a Phone login, they are unified into
 * ONE row sharing the highest active permission tier and all linked UIDs.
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
  const piiMemberByEmail = new Map<string, string>();
  const piiMemberByPhone = new Map<string, string>();
  for (const [mid, pii] of Object.entries(privatePiiMap)) {
    const em = getRealNormalizedEmail(pii?.email);
    const ph = normalizeVietnamesePhone(pii?.phone);
    if (em && pii?.phone) piiPhoneByEmail.set(em, pii.phone);
    if (em && mid && !piiMemberByEmail.has(em)) piiMemberByEmail.set(em, mid);
    if (ph && mid && !piiMemberByPhone.has(ph)) piiMemberByPhone.set(ph, mid);
  }
  const resolvePhone = (
    primary?: string,
    secondary?: string,
    memberId?: string,
    email?: string
  ): string | undefined => {
    const synthPhone = extractPhoneFromSyntheticEmail(email);
    const clean =
      primary?.trim() ||
      secondary?.trim() ||
      synthPhone ||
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
    const normPhone = getNormalizedAccountPhone(rb.phone, rb.email);
    if (normPhone) bindingByPhone.set(normPhone, rb);
  }

  const rawRows: UnifiedAccountRow[] = [];
  const matchedBindingIds = new Set<string>();
  const seenUserEmails = new Set<string>();
  const seenUserUids = new Set<string>();

  // 1. Signed-in /users records
  for (const acc of userAccounts) {
    const em = normalizeEmail(acc.email);
    const accNormPhone = getNormalizedAccountPhone(acc.phone, em);
    const rb =
      (em ? bindingByEmail.get(em) : undefined) ??
      (accNormPhone ? bindingByPhone.get(accNormPhone) : undefined);
    if (rb) matchedBindingIds.add(rb.id);
    const effectiveEmail =
      em || (rb ? normalizeEmail(rb.email) : '') || (accNormPhone ? buildSyntheticPhoneEmail(accNormPhone) : '');
    const key = effectiveEmail || `uid:${acc.uid}`;
    if (effectiveEmail) seenUserEmails.add(effectiveEmail);
    if (acc.uid) seenUserUids.add(acc.uid);

    const adm = adminByUid.get(acc.uid) ?? (em ? adminByEmail.get(em) : undefined);
    const mgr = managerByUid.get(acc.uid) ?? (em ? managerByEmail.get(em) : undefined);
    const isBoot = Boolean(
      (em && bootSet.has(em)) || (rb?.email && bootSet.has(normalizeEmail(rb.email)))
    );
    const hasAdminDoc = Boolean(adm);
    const hasManagerDoc = Boolean(mgr);
    const bindingActive = rb && rb.status !== 'revoked';

    const realEm = getRealNormalizedEmail(effectiveEmail);
    const memberId =
      acc.verifiedMemberId ||
      (bindingActive ? rb?.memberId : undefined) ||
      acc.linkedMemberId ||
      (realEm ? piiMemberByEmail.get(realEm) : undefined) ||
      (accNormPhone ? piiMemberByPhone.get(accNormPhone) : undefined) ||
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

    const resolvedPhone = resolvePhone(acc.phone, rb?.phone, memberId, effectiveEmail);
    const isPhoneOnlyAccount = !realEm;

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
                ? 'Tài khoản Số điện thoại'
                : 'Tài khoản Google đã đăng nhập';

    rawRows.push({
      key,
      uid: acc.uid,
      linkedUids: acc.uid ? [acc.uid] : [],
      mergedEmails: effectiveEmail ? [effectiveEmail] : [],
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
    if ((adm.uid && seenUserUids.has(adm.uid)) || (em && seenUserEmails.has(em))) continue;
    const rb = em ? bindingByEmail.get(em) : undefined;
    const realEm = getRealNormalizedEmail(em);
    const memberId = rb?.memberId || (realEm ? piiMemberByEmail.get(realEm) : undefined) || undefined;
    const memberObj = memberId ? memberMap.get(memberId) : undefined;
    const isBoot = Boolean(em && bootSet.has(em));

    rawRows.push({
      key: em || `uid:${adm.uid}`,
      uid: adm.uid,
      linkedUids: adm.uid ? [adm.uid] : [],
      mergedEmails: em ? [em] : [],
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
    if ((mgr.uid && seenUserUids.has(mgr.uid)) || (em && seenUserEmails.has(em))) continue;
    const rb = em ? bindingByEmail.get(em) : undefined;
    const realEm = getRealNormalizedEmail(em);
    const memberId = rb?.memberId || (realEm ? piiMemberByEmail.get(realEm) : undefined) || undefined;
    const memberObj = memberId ? memberMap.get(memberId) : undefined;

    rawRows.push({
      key: em || `uid:${mgr.uid}`,
      uid: mgr.uid,
      linkedUids: mgr.uid ? [mgr.uid] : [],
      mergedEmails: em ? [em] : [],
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

  // 4. Pre-authorized /roleBindings (legacy PhanQuyen / TaiKhoan & SĐT-only bindings) not yet matched
  for (const rb of roleBindings) {
    const em = normalizeEmail(rb.email);
    if (!em || matchedBindingIds.has(rb.id)) continue;
    const isBoot = bootSet.has(em);
    const isPhoneOnly = isSyntheticPhoneEmail(em);
    const normPhone = getNormalizedAccountPhone(rb.phone, em);
    const realEm = isPhoneOnly ? '' : em;
    const memberId =
      rb.memberId ||
      (realEm ? piiMemberByEmail.get(realEm) : undefined) ||
      (normPhone ? piiMemberByPhone.get(normPhone) : undefined) ||
      undefined;
    const memberObj = memberId ? memberMap.get(memberId) : undefined;
    const resolvedPhone = resolvePhone(rb.phone, undefined, memberId, em);
    const effectiveRole: LegacyRoleCode = isBoot
      ? 'admin'
      : rb.status === 'revoked'
        ? 'viewer'
        : rb.role;

    rawRows.push({
      key: em,
      linkedUids: [],
      mergedEmails: [em],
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
          ? 'Đăng ký SĐT (Chờ đăng nhập)'
          : 'Phân quyền GAS (Chờ đăng nhập)',
      updatedAt: rb.updatedAt || rb.createdAt,
    });
  }

  // 5. Guarantee every Bootstrap Admin is always visible (and enrich with PII memberId/phone so phone logins merge!)
  for (const bootEmail of bootSet) {
    const piiMemberId = piiMemberByEmail.get(bootEmail);
    const piiPhone = resolvePhone(undefined, undefined, piiMemberId, bootEmail);
    rawRows.push({
      key: bootEmail,
      linkedUids: [],
      mergedEmails: [bootEmail],
      email: bootEmail,
      phone: piiPhone,
      displayName:
        (piiMemberId ? memberMap.get(piiMemberId)?.fullName : undefined) ||
        (bootEmail === 'thaidx86@gmail.com'
          ? 'Chủ sở hữu hệ thống (thaidx86@gmail.com)'
          : 'Quản trị viên khởi tạo (Bootstrap Admin)'),
      effectiveRole: 'admin',
      role4Tier: 'admin',
      isBootstrapAdmin: true,
      hasAdminDoc: true,
      hasManagerDoc: false,
      hasSignedInAccount: false,
      memberId: piiMemberId,
      memberName: piiMemberId ? memberMap.get(piiMemberId)?.fullName : undefined,
      status: 'active',
      note: 'Tài khoản quản trị gốc được bảo vệ bởi Firestore Security Rules.',
      sourceLabel: 'Quản trị gốc hệ thống',
    });
  }

  // 6. Transitive Identity Clustering (Union-Find):
  // Merge any rows sharing the same UID, real email, normalized phone, OR active linked memberId
  // so that Email login + Phone login for the same person become ONE account with identical permissions!
  const parent = rawRows.map((_, i) => i);
  const findRoot = (i: number): number => {
    let cur = i;
    while (parent[cur] !== cur) {
      parent[cur] = parent[parent[cur]];
      cur = parent[cur];
    }
    return cur;
  };
  const unionIdx = (a: number, b: number) => {
    const ra = findRoot(a);
    const rb = findRoot(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const tokenOwner = new Map<string, number>();
  const registerToken = (token: string, idx: number) => {
    if (!token) return;
    const prev = tokenOwner.get(token);
    if (prev === undefined) {
      tokenOwner.set(token, idx);
    } else {
      unionIdx(prev, idx);
    }
  };

  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (row.uid) registerToken(`uid:${row.uid}`, i);
    const realEm = getRealNormalizedEmail(row.email);
    if (realEm) registerToken(`email:${realEm}`, i);
    const syntheticEm = isSyntheticPhoneEmail(row.email) ? normalizeEmail(row.email) : '';
    if (syntheticEm) registerToken(`synth:${syntheticEm}`, i);

    const normPhone = getNormalizedAccountPhone(row.phone, row.email);
    if (normPhone) registerToken(`phone:${normPhone}`, i);

    if (row.memberId && row.status === 'active') {
      registerToken(`member:${row.memberId}`, i);
      const pii = privatePiiMap[row.memberId];
      const piiEm = getRealNormalizedEmail(pii?.email);
      const piiPh = normalizeVietnamesePhone(pii?.phone);
      if (piiEm) registerToken(`email:${piiEm}`, i);
      if (piiPh) registerToken(`phone:${piiPh}`, i);
    }
  }

  const clusters = new Map<number, UnifiedAccountRow[]>();
  for (let i = 0; i < rawRows.length; i++) {
    const root = findRoot(i);
    const list = clusters.get(root) ?? [];
    list.push(rawRows[i]);
    clusters.set(root, list);
  }

  const mergedRows: UnifiedAccountRow[] = [];
  for (const cluster of clusters.values()) {
    const uidSet = new Set<string>();
    const emailSet = new Set<string>();
    let bestBootEmail = '';
    let bestRealEmail = '';
    let bestSyntheticEmail = '';
    let bestPhone = '';
    let primaryUid: string | undefined;
    let memberId: string | undefined;
    let branchScope: string | undefined;
    let note: string | undefined;
    let updatedAt: string | undefined;

    for (const r of cluster) {
      if (r.uid) {
        uidSet.add(r.uid);
        if (
          !primaryUid ||
          (r.hasSignedInAccount && !isSyntheticPhoneEmail(r.email)) ||
          r.hasAdminDoc ||
          r.hasManagerDoc
        ) {
          if (!primaryUid || !isSyntheticPhoneEmail(r.email)) {
            primaryUid = r.uid;
          }
        }
      }
      for (const em of [r.email, ...(r.mergedEmails ?? [])]) {
        const norm = normalizeEmail(em);
        if (!norm || !norm.includes('@')) continue;
        emailSet.add(norm);
        if (bootSet.has(norm) && !bestBootEmail) bestBootEmail = norm;
        if (!isSyntheticPhoneEmail(norm) && !bestRealEmail) bestRealEmail = norm;
        if (isSyntheticPhoneEmail(norm) && !bestSyntheticEmail) bestSyntheticEmail = norm;
      }
      const normPh = getNormalizedAccountPhone(r.phone, r.email);
      if (!bestPhone && (r.phone?.trim() || normPh)) {
        bestPhone = r.phone?.trim() || normPh;
      }
      if (!memberId && r.memberId && r.status === 'active') {
        memberId = r.memberId;
      }
      if (!branchScope && r.branchScope) branchScope = r.branchScope;
      if (!note && r.note) note = r.note;
      if (r.updatedAt && (!updatedAt || r.updatedAt > updatedAt)) {
        updatedAt = r.updatedAt;
      }
    }

    if (!memberId) {
      memberId = cluster.find((r) => Boolean(r.memberId))?.memberId;
    }
    if (memberId) {
      const pii = privatePiiMap[memberId];
      const piiEmail = getRealNormalizedEmail(pii?.email);
      const piiPhone = normalizeVietnamesePhone(pii?.phone);
      if (!bestRealEmail && piiEmail) {
        bestRealEmail = piiEmail;
        emailSet.add(piiEmail);
      }
      if (!bestPhone && piiPhone) bestPhone = piiPhone;
    }

    const isBootstrapAdmin = cluster.some((r) => r.isBootstrapAdmin);
    const hasAdminDoc = cluster.some((r) => r.hasAdminDoc);
    const hasManagerDoc = cluster.some((r) => r.hasManagerDoc);
    const hasSignedInAccount = cluster.some((r) => r.hasSignedInAccount);

    const activeBindings = cluster
      .map((r) => r.roleBinding)
      .filter((rb): rb is RoleBindingRecord => Boolean(rb && rb.status !== 'revoked'))
      .sort((a, b) => ROLE_SORT_WEIGHT[a.role] - ROLE_SORT_WEIGHT[b.role]);
    const roleBinding = activeBindings[0] ?? cluster.find((r) => Boolean(r.roleBinding))?.roleBinding;

    const hasActiveRow = cluster.some((r) => r.status === 'active');
    const status: 'active' | 'revoked' =
      isBootstrapAdmin || hasAdminDoc || hasActiveRow ? 'active' : 'revoked';

    let effectiveRole: LegacyRoleCode = 'viewer';
    if (status === 'active') {
      if (isBootstrapAdmin || hasAdminDoc) {
        effectiveRole = 'admin';
      } else {
        const activeRoles = cluster
          .filter((r) => r.status === 'active')
          .map((r) => r.effectiveRole);
        if (hasManagerDoc) activeRoles.push('manager');
        if (activeRoles.length > 0) {
          activeRoles.sort((a, b) => ROLE_SORT_WEIGHT[a] - ROLE_SORT_WEIGHT[b]);
          effectiveRole = activeRoles[0];
        }
      }
    }

    const canonicalEmail =
      bestBootEmail || bestRealEmail || bestSyntheticEmail || primaryUid || cluster[0].email;
    const memberObj = memberId ? memberMap.get(memberId) : undefined;
    const loginMethods: Array<'email' | 'phone'> = [];
    if (bestBootEmail || bestRealEmail) loginMethods.push('email');
    if (bestPhone || bestSyntheticEmail) loginMethods.push('phone');

    const hasBothChannels = loginMethods.includes('email') && loginMethods.includes('phone');
    const bestSignedRow =
      cluster.find((r) => r.hasSignedInAccount && !isSyntheticPhoneEmail(r.email)) ??
      cluster.find((r) => r.hasSignedInAccount);
    const bestDisplayName =
      memberObj?.fullName ||
      roleBinding?.displayName ||
      bestSignedRow?.displayName ||
      cluster.find((r) => r.displayName && !r.displayName.includes('@phone.tocpha.local'))?.displayName ||
      (bestPhone ? formatVietnamPhoneDisplay(bestPhone) : '') ||
      canonicalEmail;

    const baseSourceLabel = isBootstrapAdmin
      ? 'Quản trị gốc hệ thống'
      : hasAdminDoc
        ? 'Quản trị viên (/admins)'
        : hasManagerDoc
          ? 'Quản lý (/managers)'
          : hasSignedInAccount && roleBinding
            ? 'Đã đăng nhập & Có phân quyền'
            : hasSignedInAccount
              ? bestRealEmail
                ? 'Tài khoản Google đã đăng nhập'
                : 'Tài khoản Số điện thoại'
              : bestRealEmail
                ? 'Phân quyền GAS (Chờ đăng nhập)'
                : 'Đăng ký SĐT (Chờ đăng nhập)';

    const sourceLabel = hasBothChannels
      ? `Gộp Email & SĐT · ${baseSourceLabel}`
      : baseSourceLabel;

    mergedRows.push({
      key: bestBootEmail || bestRealEmail || (bestPhone ? `phone:${normalizeVietnamesePhone(bestPhone)}` : canonicalEmail),
      uid: primaryUid,
      linkedUids: [...uidSet],
      mergedEmails: [...emailSet],
      loginMethods,
      email: canonicalEmail,
      phone: bestPhone || undefined,
      displayName: bestDisplayName,
      effectiveRole,
      role4Tier: normalizeRoleTo4Tier(effectiveRole),
      isBootstrapAdmin,
      hasAdminDoc,
      hasManagerDoc,
      hasSignedInAccount,
      roleBinding,
      memberId,
      memberName: memberObj?.fullName,
      branchScope,
      status,
      note,
      sourceLabel,
      updatedAt,
    });
  }

  return mergedRows.sort((a, b) => {
    if (a.isBootstrapAdmin !== b.isBootstrapAdmin) return a.isBootstrapAdmin ? -1 : 1;
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    const rw = ROLE_SORT_WEIGHT[a.effectiveRole] - ROLE_SORT_WEIGHT[b.effectiveRole];
    if (rw !== 0) return rw;
    return a.email.localeCompare(b.email, 'vi');
  });
}

export interface ResolvedUserIdentity {
  canonicalKey: string;
  uid: string;
  linkedUids: string[];
  email: string;
  phone: string;
  displayName: string;
  verifiedMemberId?: string;
  isAdmin: boolean;
  isManager: boolean;
  isBootstrapAdmin: boolean;
  role4Tier: UserRoleTier;
  loginMethods: Array<'email' | 'phone'>;
  matchedRow?: UnifiedAccountRow;
}

/**
 * Resolves the active user's unified identity across both Google Email and Phone+PIN login.
 * If the signed-in phone or email matches an existing identified clan member or roleBinding,
 * the user inherits the exact merged permissions (admin/manager/verified_member) and linked memberId.
 */
export function resolveCurrentUserIdentity(params: {
  user: {
    uid: string;
    email?: string | null;
    emailVerified?: boolean;
    phoneNumber?: string | null;
    displayName?: string | null;
  } | null;
  userAccounts: UserAccountRecord[];
  adminRecords: AdminRegistryRecord[];
  managerRecords?: ManagerRegistryRecord[];
  roleBindings: RoleBindingRecord[];
  members: Member[];
  privatePiiMap?: Record<string, MemberPrivatePii>;
  bootstrapAdminEmail: string;
  bootstrapAdminEmails?: readonly string[];
  firestoreIsAdmin?: boolean;
  firestoreIsManager?: boolean;
  firestoreVerifiedMemberId?: string;
  myRoleBinding?: RoleBindingRecord | null;
  ownPhone?: string;
}): ResolvedUserIdentity | null {
  const {
    user,
    userAccounts,
    adminRecords,
    managerRecords = [],
    roleBindings,
    members,
    privatePiiMap = {},
    bootstrapAdminEmail,
    bootstrapAdminEmails,
    firestoreIsAdmin = false,
    firestoreIsManager = false,
    firestoreVerifiedMemberId,
    myRoleBinding,
    ownPhone,
  } = params;
  if (!user) return null;

  const authPhone = normalizeVietnamesePhone(ownPhone || getUserAuthPhone(user));
  const rawEmail = normalizeEmail(user.email);
  const augmentedUsers: UserAccountRecord[] = userAccounts.some((u) => u.uid === user.uid)
    ? userAccounts
    : [
        ...userAccounts,
        {
          uid: user.uid,
          displayName: user.displayName || (authPhone ? formatVietnamPhoneDisplay(authPhone) : rawEmail) || 'Thành viên',
          email: rawEmail || (authPhone ? buildSyntheticPhoneEmail(authPhone) : undefined),
          phone: authPhone || undefined,
          verifiedMemberId: firestoreVerifiedMemberId,
          linkedMemberId:
            firestoreVerifiedMemberId ||
            (myRoleBinding?.status === 'active' ? myRoleBinding.memberId : undefined),
        },
      ];

  const augmentedBindings: RoleBindingRecord[] =
    myRoleBinding && !roleBindings.some((rb) => rb.id === myRoleBinding.id)
      ? [...roleBindings, myRoleBinding]
      : roleBindings;

  const unified = buildUnifiedAccountDirectory({
    userAccounts: augmentedUsers,
    adminRecords,
    managerRecords,
    roleBindings: augmentedBindings,
    members,
    privatePiiMap,
    bootstrapAdminEmail,
    bootstrapAdminEmails,
  });

  const realEmail = getRealNormalizedEmail(rawEmail);
  const matchedRow = unified.find((row) => {
    if (row.uid === user.uid || row.linkedUids?.includes(user.uid)) return true;
    if (realEmail && (normalizeEmail(row.email) === realEmail || row.mergedEmails?.includes(realEmail))) {
      return true;
    }
    if (authPhone && phonesMatch(row.phone, authPhone)) return true;
    if (firestoreVerifiedMemberId && row.memberId === firestoreVerifiedMemberId) return true;
    return false;
  });

  const verifiedAuth = isUserAuthVerified(user);
  const resolvedAdmin = verifiedAuth && Boolean(firestoreIsAdmin || matchedRow?.role4Tier === 'admin');
  const resolvedManager =
    verifiedAuth && !resolvedAdmin && Boolean(firestoreIsManager || matchedRow?.role4Tier === 'manager');
  const resolvedMemberId =
    firestoreVerifiedMemberId ||
    matchedRow?.memberId ||
    (myRoleBinding?.status === 'active' ? myRoleBinding.memberId : undefined);
  const role4Tier: UserRoleTier = resolvedAdmin
    ? 'admin'
    : resolvedManager
      ? 'manager'
      : verifiedAuth && (resolvedMemberId || matchedRow?.role4Tier === 'verified_member')
        ? 'verified_member'
        : 'guest';

  const linkedUids = Array.from(new Set([user.uid, ...(matchedRow?.linkedUids ?? [])].filter(Boolean)));
  const resolvedPhone = normalizeVietnamesePhone(matchedRow?.phone || authPhone);
  const resolvedEmail = matchedRow?.email || rawEmail || (resolvedPhone ? buildSyntheticPhoneEmail(resolvedPhone) : '');
  const canonicalKey =
    (resolvedMemberId ? `member:${resolvedMemberId}` : '') ||
    (getRealNormalizedEmail(resolvedEmail) ? `email:${getRealNormalizedEmail(resolvedEmail)}` : '') ||
    (resolvedPhone ? `phone:${resolvedPhone}` : '') ||
    `uid:${user.uid}`;

  return {
    canonicalKey,
    uid: user.uid,
    linkedUids,
    email: resolvedEmail,
    phone: resolvedPhone,
    displayName:
      matchedRow?.memberName ||
      matchedRow?.displayName ||
      user.displayName ||
      (resolvedPhone ? formatVietnamPhoneDisplay(resolvedPhone) : resolvedEmail) ||
      'Thành viên',
    verifiedMemberId: resolvedMemberId,
    isAdmin: resolvedAdmin,
    isManager: resolvedManager,
    isBootstrapAdmin: Boolean(matchedRow?.isBootstrapAdmin),
    role4Tier,
    loginMethods: matchedRow?.loginMethods ?? (realEmail ? ['email'] : resolvedPhone ? ['phone'] : []),
    matchedRow,
  };
}

/**
 * Privacy-safe public directory entry for Inbox direct messaging between registered accounts.
 * Contains ZERO raw email addresses or raw phone numbers so it can be cached/shared safely.
 */
export interface RegisteredChatContact {
  /** Stable canonical key for DM routing (e.g. member:DX0021 or uid:xxx or acct:xxx) */
  key: string;
  uid?: string;
  linkedUids: string[];
  displayName: string;
  memberId?: string;
  memberName?: string;
  role4Tier: UserRoleTier;
  /** Optional admin-only search hints (never persisted to public settings) */
  emailHint?: string;
  phoneHint?: string;
  loginMethods?: Array<'email' | 'phone'>;
}

export const PUBLIC_CHAT_DIRECTORY_SETTING_KEY = 'DanhBaTaiKhoanHopThu';

export function sanitizePublicChatDisplayName(
  rawName: string | undefined | null,
  role4Tier?: UserRoleTier
): string {
  const cleaned = (rawName ?? '')
    .replace(/\([^)]*@[^)]*\)/g, ' ')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length >= 2) return cleaned.slice(0, 80);
  if (role4Tier === 'admin') return 'Quản trị viên Tộc Phả';
  if (role4Tier === 'manager') return 'Ban Quản lý Dòng họ';
  return 'Thành viên';
}

export function serializePublicChatDirectory(rows: UnifiedAccountRow[]): string {
  const safeEntries = rows
    .filter(
      (r) =>
        r.status === 'active' &&
        (r.hasSignedInAccount ||
          r.hasAdminDoc ||
          r.hasManagerDoc ||
          r.isBootstrapAdmin ||
          Boolean(r.roleBinding && r.roleBinding.status === 'active'))
    )
    .slice(0, 120)
    .map((r) => ({
      key: r.memberId ? `member:${r.memberId}` : r.uid ? `uid:${r.uid}` : `acct:${makeRoleBindingDocId(r.email)}`,
      uid: r.uid || undefined,
      linkedUids: (r.linkedUids ?? []).slice(0, 4),
      displayName: sanitizePublicChatDisplayName(r.memberName || r.displayName, r.role4Tier),
      memberId: r.memberId || undefined,
      role4Tier: r.role4Tier,
      loginMethods: r.loginMethods ?? [],
    }));
  return JSON.stringify(safeEntries);
}

export function parsePublicChatDirectory(rawJson?: string | null): RegisteredChatContact[] {
  if (!rawJson || typeof rawJson !== 'string') return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const results: RegisteredChatContact[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const key = typeof item.key === 'string' ? item.key.trim() : '';
      const rawDisplayName = typeof item.displayName === 'string' ? item.displayName.trim() : '';
      if (!key || !rawDisplayName) continue;
      const role4Tier: UserRoleTier =
        item.role4Tier === 'admin' ||
        item.role4Tier === 'manager' ||
        item.role4Tier === 'verified_member'
          ? item.role4Tier
          : 'guest';
      const displayName = sanitizePublicChatDisplayName(rawDisplayName, role4Tier);
      results.push({
        key,
        uid: typeof item.uid === 'string' ? item.uid : undefined,
        linkedUids: Array.isArray(item.linkedUids)
          ? item.linkedUids.filter((u: unknown): u is string => typeof u === 'string' && Boolean(u))
          : item.uid
            ? [String(item.uid)]
            : [],
        displayName,
        memberId: typeof item.memberId === 'string' && item.memberId ? item.memberId : undefined,
        role4Tier,
        loginMethods: Array.isArray(item.loginMethods)
          ? item.loginMethods.filter((m: unknown): m is 'email' | 'phone' => m === 'email' || m === 'phone')
          : undefined,
      });
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Builds the deduplicated list of registered accounts that can be messaged directly in Hộp thư.
 * Strictly excludes unregistered members and excludes the currently signed-in user (across merged UIDs/memberId).
 */
export function buildRegisteredChatContacts(params: {
  unifiedRows: UnifiedAccountRow[];
  publicDirectory?: RegisteredChatContact[];
  signedInMessageAuthors?: Array<{
    uid: string;
    name: string;
    memberId?: string;
  }>;
  currentIdentity?: ResolvedUserIdentity | null;
  includeAdminHints?: boolean;
}): RegisteredChatContact[] {
  const {
    unifiedRows,
    publicDirectory = [],
    signedInMessageAuthors = [],
    currentIdentity,
    includeAdminHints = false,
  } = params;

  const myUids = new Set<string>(currentIdentity?.linkedUids ?? []);
  if (currentIdentity?.uid) myUids.add(currentIdentity.uid);
  const myMemberId = currentIdentity?.verifiedMemberId;
  const myRealEmail = getRealNormalizedEmail(currentIdentity?.email);
  const myPhone = normalizeVietnamesePhone(currentIdentity?.phone);

  const isSelf = (c: {
    key?: string;
    uid?: string;
    linkedUids?: string[];
    memberId?: string;
    emailHint?: string;
    phoneHint?: string;
  }): boolean => {
    if (!currentIdentity) return false;
    if (c.key && c.key === currentIdentity.canonicalKey) return true;
    if (c.uid && myUids.has(c.uid)) return true;
    if (c.linkedUids?.some((u) => myUids.has(u))) return true;
    if (myMemberId && c.memberId && c.memberId === myMemberId) return true;
    if (myRealEmail && c.emailHint && getRealNormalizedEmail(c.emailHint) === myRealEmail) return true;
    if (myPhone && c.phoneHint && phonesMatch(c.phoneHint, myPhone)) return true;
    return false;
  };

  const byCanonical = new Map<string, RegisteredChatContact>();
  const keyByUid = new Map<string, string>();
  const keyByMember = new Map<string, string>();

  const upsert = (contact: RegisteredChatContact) => {
    if (isSelf(contact)) return;
    const existingKey =
      (contact.memberId ? keyByMember.get(contact.memberId) : undefined) ??
      (contact.uid ? keyByUid.get(contact.uid) : undefined) ??
      contact.linkedUids.map((u) => keyByUid.get(u)).find(Boolean) ??
      (byCanonical.has(contact.key) ? contact.key : undefined);

    if (existingKey) {
      const prev = byCanonical.get(existingKey)!;
      const mergedUids = Array.from(new Set([...prev.linkedUids, ...contact.linkedUids]));
      const tierWeight: Record<UserRoleTier, number> = {
        admin: 0,
        manager: 1,
        verified_member: 2,
        guest: 3,
      };
      const nextRole =
        tierWeight[contact.role4Tier] < tierWeight[prev.role4Tier]
          ? contact.role4Tier
          : prev.role4Tier;
      const merged: RegisteredChatContact = {
        ...prev,
        uid: prev.uid || contact.uid,
        linkedUids: mergedUids,
        memberId: prev.memberId || contact.memberId,
        memberName: prev.memberName || contact.memberName,
        displayName:
          prev.memberName ||
          contact.memberName ||
          (prev.displayName && !prev.displayName.includes('@') ? prev.displayName : contact.displayName),
        role4Tier: nextRole,
        emailHint: prev.emailHint || contact.emailHint,
        phoneHint: prev.phoneHint || contact.phoneHint,
        loginMethods: Array.from(
          new Set([...(prev.loginMethods ?? []), ...(contact.loginMethods ?? [])])
        ),
      };
      byCanonical.set(existingKey, merged);
      if (merged.memberId) keyByMember.set(merged.memberId, existingKey);
      for (const u of mergedUids) keyByUid.set(u, existingKey);
      return;
    }

    byCanonical.set(contact.key, contact);
    if (contact.memberId) keyByMember.set(contact.memberId, contact.key);
    for (const u of contact.linkedUids) keyByUid.set(u, contact.key);
  };

  // 1. Authoritative merged accounts (available to Managers/Admins or cached bindings)
  for (const row of unifiedRows) {
    if (row.status !== 'active') continue;
    const isRegistered =
      row.hasSignedInAccount ||
      row.hasAdminDoc ||
      row.hasManagerDoc ||
      row.isBootstrapAdmin ||
      Boolean(row.roleBinding && row.roleBinding.status === 'active');
    if (!isRegistered) continue;

    const realEm = getRealNormalizedEmail(row.email);
    const key = row.memberId
      ? `member:${row.memberId}`
      : row.uid
        ? `uid:${row.uid}`
        : `acct:${makeRoleBindingDocId(row.email)}`;
    upsert({
      key,
      uid: row.uid,
      linkedUids: row.linkedUids ?? (row.uid ? [row.uid] : []),
      displayName: row.memberName || row.displayName,
      memberId: row.memberId,
      memberName: row.memberName,
      role4Tier: row.role4Tier,
      emailHint: includeAdminHints && realEm ? realEm : undefined,
      phoneHint: includeAdminHints ? row.phone : undefined,
      loginMethods: row.loginMethods,
    });
  }

  // 2. Public privacy-safe directory snapshot from Clan Settings
  for (const pub of publicDirectory) {
    upsert(pub);
  }

  // 3. Any signed-in member authors from Clan Messages
  for (const author of signedInMessageAuthors) {
    if (!author.uid) continue;
    upsert({
      key: author.memberId ? `member:${author.memberId}` : `uid:${author.uid}`,
      uid: author.uid,
      linkedUids: [author.uid],
      displayName: author.name || 'Thành viên',
      memberId: author.memberId,
      role4Tier: author.memberId ? 'verified_member' : 'guest',
    });
  }

  const tierWeight: Record<UserRoleTier, number> = {
    admin: 0,
    manager: 1,
    verified_member: 2,
    guest: 3,
  };
  return [...byCanonical.values()].sort(
    (a, b) =>
      tierWeight[a.role4Tier] - tierWeight[b.role4Tier] ||
      a.displayName.localeCompare(b.displayName, 'vi')
  );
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
        ...(r.mergedEmails ?? []).filter((e) => !isSyntheticPhoneEmail(e)),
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
