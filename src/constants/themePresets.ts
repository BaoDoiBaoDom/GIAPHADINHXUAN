import type {
  ChronicleAccentSwatch,
  ChronicleBorderStyle,
  ChronicleCalligraphyFontId,
  ChronicleFontPreset,
  ChronicleFontSize,
  ChronicleLineHeight,
  ChronicleOptionMeta,
  ChroniclePageNumberStyle,
  ChroniclePaginationMode,
  ChroniclePaperSwatch,
  ChronicleThemeConfig,
  ChronicleThemePreset,
  ChronicleTitleAlign,
  ChronicleTitleScale,
  ChronicleTocLayout,
  ChronicleTocStyle,
  ChronicleWatermarkType,
} from '../types/chronicleTheme';

export const CHRONICLE_THEME_STORAGE_KEY = 'dx_chronicle_theme_v1';

/**
 * 4 Curated Vietnamese Heritage & Archival Publishing Presets
 */
export const CHRONICLE_THEME_PRESETS: ChronicleThemePreset[] = [
  {
    id: 'hoang-trieu',
    name: 'Truyền thống Cổ kính',
    subtitle: 'Hoàng Triều',
    description: 'Đỏ son, vàng kim, giấy vàng ngà kèm khung góc Rồng Phượng & chữ Thọ chìm.',
    swatches: ['#FDF8EB', '#8B1E1E', '#D4AF37', '#2C1A11'],
    config: {
      backgroundColor: '#FDF8EB',
      surfaceTint: '#F6ECCF',
      textColor: '#2C1A11',
      mutedTextColor: '#6E4E37',
      primaryColor: '#8B1E1E',
      accentColor: '#B88A1E',
      borderColor: '#C59B27',
      chromeBg: '#5C1414',
      chromeText: '#FDF6E3',
      tocBg: '#F4E8C8',
      backdropBg: '#EFE0BC',
      paperTexture: true,
      syncChromeWithTheme: true,
      borderStyle: 'dragon-phoenix',
      borderThickness: 1.05,
      borderOpacity: 0.88,
      watermarkType: 'longevity-five-bats',
      watermarkOpacity: 0.11,
      watermarkScale: 1.0,
      backgroundArtUrl: '',
      backgroundArtOpacity: 0.24,
      fontPreset: 'calligraphy-charm',
      titleFont: 'inherit',
      subheadingFont: 'inherit',
      tocFont: 'inherit',
      fontSize: 'md',
      lineHeight: 'normal',
      titleAlign: 'center',
      titleScale: 'grand',
      showCoverBanner: true,
      showSealMark: true,
      showDropCap: true,
      tocLayout: 'sidebar',
      tocStyle: 'cards',
      showTocChapterNumbers: true,
      paginationMode: 'paged',
      pageNumberStyle: 'traditional',
      showPageFooterNumber: true,
    },
  },
  {
    id: 'di-san',
    name: 'Trang nghiêm Cổ kính',
    subtitle: 'Di Sản',
    description: 'Đỏ son trầm, vàng đồng sậm, giấy dó cổ, khung triện hồi văn & Trống đồng Đông Sơn.',
    swatches: ['#F6EFE2', '#6E1A1A', '#9A7B3E', '#4A3222'],
    config: {
      backgroundColor: '#F6EFE2',
      surfaceTint: '#EDE1CA',
      textColor: '#362216',
      mutedTextColor: '#6A4E3A',
      primaryColor: '#6E1A1A',
      accentColor: '#9A7B3E',
      borderColor: '#9A7B3E',
      chromeBg: '#3D2618',
      chromeText: '#FBF6EC',
      tocBg: '#EFE5D1',
      backdropBg: '#E9DEC8',
      paperTexture: true,
      syncChromeWithTheme: true,
      borderStyle: 'meander-seal',
      borderThickness: 1.0,
      borderOpacity: 0.86,
      watermarkType: 'dong-son-drum',
      watermarkOpacity: 0.11,
      watermarkScale: 1.05,
      backgroundArtUrl: '',
      backgroundArtOpacity: 0.24,
      fontPreset: 'classic-serif',
      titleFont: 'inherit',
      subheadingFont: 'inherit',
      tocFont: 'inherit',
      fontSize: 'md',
      lineHeight: 'relaxed',
      titleAlign: 'center',
      titleScale: 'large',
      showCoverBanner: true,
      showSealMark: true,
      showDropCap: true,
      tocLayout: 'sidebar',
      tocStyle: 'classic-list',
      showTocChapterNumbers: true,
      paginationMode: 'paged',
      pageNumberStyle: 'arabic',
      showPageFooterNumber: true,
    },
  },
  {
    id: 'thanh-lich',
    name: 'Tối giản Hiện đại',
    subtitle: 'Thanh Lịch',
    description: 'Nền trắng ngà dịu mắt, chữ đen than rõ nét, viền mảnh tinh giản chuẩn sách xuất bản.',
    swatches: ['#FAFAFA', '#1F2937', '#B4975A', '#6B7280'],
    config: {
      backgroundColor: '#FAFAFA',
      surfaceTint: '#F2F1ED',
      textColor: '#1F2937',
      mutedTextColor: '#6B7280',
      primaryColor: '#1F2937',
      accentColor: '#B4975A',
      borderColor: '#CFC8B8',
      chromeBg: '#1F2937',
      chromeText: '#F9FAFB',
      tocBg: '#F4F4F2',
      backdropBg: '#ECECE8',
      paperTexture: false,
      syncChromeWithTheme: true,
      borderStyle: 'thin-single',
      borderThickness: 1.0,
      borderOpacity: 0.9,
      watermarkType: 'none',
      watermarkOpacity: 0.05,
      watermarkScale: 0.95,
      backgroundArtUrl: '',
      backgroundArtOpacity: 0.24,
      fontPreset: 'modern-sans',
      titleFont: 'inherit',
      subheadingFont: 'inherit',
      tocFont: 'inherit',
      fontSize: 'md',
      lineHeight: 'normal',
      titleAlign: 'left',
      titleScale: 'normal',
      showCoverBanner: true,
      showSealMark: false,
      showDropCap: false,
      tocLayout: 'sidebar',
      tocStyle: 'minimal',
      showTocChapterNumbers: true,
      paginationMode: 'paged',
      pageNumberStyle: 'arabic',
      showPageFooterNumber: true,
    },
  },
  {
    id: 'thuy-mac',
    name: 'Thủy mặc / Giấy Dó',
    subtitle: 'Mực Tàu',
    description: 'Nền giấy dó xơ nhẹ, mực tàu cổ điển, triện đỏ son và nét cọ Trúc Mai thanh tao.',
    swatches: ['#F4F1EA', '#1C1C1C', '#A62626', '#5C5C5C'],
    config: {
      backgroundColor: '#F4F1EA',
      surfaceTint: '#EAE4D8',
      textColor: '#1C1C1C',
      mutedTextColor: '#5C5C5C',
      primaryColor: '#A62626',
      accentColor: '#3F3D39',
      borderColor: '#4A4640',
      chromeBg: '#232220',
      chromeText: '#F4F1EA',
      tocBg: '#ECE7DD',
      backdropBg: '#E4DED2',
      paperTexture: true,
      syncChromeWithTheme: true,
      borderStyle: 'ink-bamboo-plum',
      borderThickness: 1.05,
      borderOpacity: 0.82,
      watermarkType: 'landscape-ink',
      watermarkOpacity: 0.12,
      watermarkScale: 1.08,
      backgroundArtUrl: '',
      backgroundArtOpacity: 0.24,
      fontPreset: 'calligraphy-brush',
      titleFont: 'inherit',
      subheadingFont: 'inherit',
      tocFont: 'inherit',
      fontSize: 'md',
      lineHeight: 'relaxed',
      titleAlign: 'center',
      titleScale: 'grand',
      showCoverBanner: true,
      showSealMark: true,
      showDropCap: true,
      tocLayout: 'sidebar',
      tocStyle: 'classic-list',
      showTocChapterNumbers: true,
      paginationMode: 'paged',
      pageNumberStyle: 'roman',
      showPageFooterNumber: true,
    },
  },
];

export const DEFAULT_CHRONICLE_PRESET_ID = 'di-san' as const;

export function getPresetById(id: string): ChronicleThemePreset {
  return (
    CHRONICLE_THEME_PRESETS.find((preset) => preset.id === id) ??
    CHRONICLE_THEME_PRESETS[1]
  );
}

export const DEFAULT_CHRONICLE_THEME: ChronicleThemeConfig = {
  presetId: DEFAULT_CHRONICLE_PRESET_ID,
  ...getPresetById(DEFAULT_CHRONICLE_PRESET_ID).config,
};

/** Paper background options */
export const CHRONICLE_PAPER_SWATCHES: ChroniclePaperSwatch[] = [
  {
    id: 'pure-white',
    label: 'Trắng tinh',
    backgroundColor: '#FFFFFF',
    surfaceTint: '#F4F4F5',
    textColor: '#1F2937',
    mutedTextColor: '#57534E',
    tocBg: '#F7F7F5',
    backdropBg: '#EDEDEB',
  },
  {
    id: 'ivory-paper',
    label: 'Giấy ngà',
    backgroundColor: '#FDF8EB',
    surfaceTint: '#F6ECCF',
    textColor: '#2C1A11',
    mutedTextColor: '#6E4E37',
    tocBg: '#F4E8C8',
    backdropBg: '#EFE0BC',
  },
  {
    id: 'antique-do',
    label: 'Giấy dó cổ',
    backgroundColor: '#F6EFE2',
    surfaceTint: '#EDE1CA',
    textColor: '#362216',
    mutedTextColor: '#6A4E3A',
    tocBg: '#EFE5D1',
    backdropBg: '#E9DEC8',
  },
  {
    id: 'warm-parchment',
    label: 'Vàng nhạt',
    backgroundColor: '#F4E8CD',
    surfaceTint: '#E9D9B6',
    textColor: '#2E1E12',
    mutedTextColor: '#694F39',
    tocBg: '#EBDCBC',
    backdropBg: '#E3D1AB',
  },
];

/** Curated heritage accent & border palettes */
export const CHRONICLE_ACCENT_SWATCHES: ChronicleAccentSwatch[] = [
  {
    id: 'vermilion-gold',
    label: 'Đỏ son · Vàng kim',
    primaryColor: '#8B1E1E',
    accentColor: '#C99B27',
    borderColor: '#C59B27',
    chromeBg: '#5C1414',
    chromeText: '#FDF6E3',
  },
  {
    id: 'heritage-bronze',
    label: 'Son trầm · Vàng đồng',
    primaryColor: '#6E1A1A',
    accentColor: '#9A7B3E',
    borderColor: '#9A7B3E',
    chromeBg: '#3D2618',
    chromeText: '#FBF6EC',
  },
  {
    id: 'antique-wood',
    label: 'Nâu gỗ · Đồng cổ',
    primaryColor: '#4A3222',
    accentColor: '#8B6834',
    borderColor: '#8B6834',
    chromeBg: '#332217',
    chromeText: '#FBF5EA',
  },
  {
    id: 'jade-modern',
    label: 'Xanh ngọc · Vàng nhạt',
    primaryColor: '#0F4C3A',
    accentColor: '#B4975A',
    borderColor: '#8E8264',
    chromeBg: '#0E3A2D',
    chromeText: '#F5FAF7',
  },
  {
    id: 'charcoal-ink',
    label: 'Mực tàu · Triện đỏ',
    primaryColor: '#A62626',
    accentColor: '#3F3D39',
    borderColor: '#4A4640',
    chromeBg: '#232220',
    chromeText: '#F4F1EA',
  },
];

export const CHRONICLE_BORDER_OPTIONS: ChronicleOptionMeta<ChronicleBorderStyle>[] = [
  { id: 'none', label: 'Không khung', hint: 'Lề trắng tự do' },
  { id: 'thin-single', label: 'Viền đơn mảnh', hint: 'Viền mảnh có dấu kê in' },
  { id: 'woodblock-notched', label: 'Mộc bản góc khuyết', hint: 'Góc khuyết Hoa Thị & Ngọc Khánh' },
  { id: 'meander-seal', label: 'Triện hồi văn', hint: 'Hồi văn 4 cạnh & Ngọc Khánh' },
  { id: 'dragon-phoenix', label: 'Rồng Phượng & Châu', hint: 'Rồng trên, Phượng dưới & Minh Châu' },
  { id: 'lotus-four-seasons', label: 'Đài Sen Tứ Quý', hint: 'Hoa sen nở, lá sen & búp sen' },
  { id: 'ink-bamboo-plum', label: 'Thủy mặc Trúc Mai', hint: 'Đốt trúc rõ & hoa mai 5 cánh' },
];

export const CHRONICLE_WATERMARK_OPTIONS: ChronicleOptionMeta<ChronicleWatermarkType>[] = [
  { id: 'none', label: 'Không có', hint: 'Nền giấy sạch hoàn toàn' },
  { id: 'dong-son-drum', label: 'Trống đồng Đông Sơn', hint: 'Mặt trời 14 tia & 8 chim Lạc' },
  { id: 'vietnam-lotus', label: 'Đài Sen Việt Nam', hint: 'Hoa sen nở, lá sen & sóng nước' },
  { id: 'cranes-pine', label: 'Song Hạc & Tùng', hint: 'Đôi hạc tiên, cành tùng & mây' },
  { id: 'longevity-five-bats', label: 'Viên Thọ Ngũ Phúc', hint: 'Chữ Thọ tròn & 5 Dơi Ngũ Phúc' },
  { id: 'ly-tran-clouds', label: 'Vân mây Đao Lửa', hint: 'Mây Lý–Trần & Ngọc Minh Châu' },
  { id: 'bamboo-grove', label: 'Rừng Trúc Quân Tử', hint: 'Thân trúc đốt rõ & Thái Hồ thạch' },
  { id: 'landscape-ink', label: 'Tranh Sơn thủy', hint: 'Núi thác, Đình mái đao & thuyền nan' },
];

export interface ChronicleArtBackgroundOption {
  id: string;
  label: string;
  hint: string;
  url: string;
  recommendedOpacity: number;
}

export const CHRONICLE_ART_BACKGROUND_OPTIONS: ChronicleArtBackgroundOption[] = [
  {
    id: 'none',
    label: 'Giấy trơn truyền thống',
    hint: 'Chỉ dùng nền giấy & họa tiết nét mảnh',
    url: '',
    recommendedOpacity: 0.24,
  },
  {
    id: 'lotus-pink',
    label: 'Hoa sen thủy mặc (Hồng phấn)',
    hint: 'Đóa sen hồng thanh thoát góc trang',
    url: '/images/bg_lotus_pink_watercolor.jpg',
    recommendedOpacity: 0.34,
  },
  {
    id: 'lotus-jade',
    label: 'Đầm sen sương sớm (Xanh ngọc)',
    hint: 'Sen trắng & lá ngọc nhẹ nhàng',
    url: '/images/bg_lotus_jade_mist.jpg',
    recommendedOpacity: 0.32,
  },
  {
    id: 'lotus-classic',
    label: 'Hoa sen giấy dó cổ điển',
    hint: 'Sắc giấy trầm kết hợp sen thủy mặc',
    url: '/images/bg_parchment_lotus_1798076555703.jpg',
    recommendedOpacity: 0.24,
  },
  {
    id: 'son-thuy-cranes',
    label: 'Sơn thủy & Song Hạc',
    hint: 'Mây trắng, cành tùng & đôi hạc tiên',
    url: '/images/bg_son_thuy_cranes.jpg',
    recommendedOpacity: 0.3,
  },
  {
    id: 'truc-mai-do',
    label: 'Trúc Mai cổ phong',
    hint: 'Nét mực trúc xanh & mai vàng nhạt',
    url: '/images/bg_truc_mai_do_paper.jpg',
    recommendedOpacity: 0.28,
  },
  {
    id: 'hoang-trieu-clouds',
    label: 'Mây ngũ sắc & Hoa đào',
    hint: 'Vân mây Lý–Trần dịu nhẹ cho dịp Lễ Tết',
    url: '/images/bg_hoang_trieu_clouds.jpg',
    recommendedOpacity: 0.3,
  },
  {
    id: 'dong-son-bronze',
    label: 'Trống đồng Đông Sơn (Giấy dó)',
    hint: 'Hoa văn Trống đồng ánh vàng trầm ở góc trang',
    url: '/images/bg_dong_son_bronze.jpg',
    recommendedOpacity: 0.34,
  },
  {
    id: 'village-banyan-ink',
    label: 'Mái đình cây đa thủy mặc',
    hint: 'Đình làng, cây đa & đầm sen thanh tịnh',
    url: '/images/bg_village_banyan_ink.jpg',
    recommendedOpacity: 0.3,
  },
  {
    id: 'spring-apricot-peach',
    label: 'Xuân Hoa Đào & Mai vàng',
    hint: 'Cành đào phai & mai vàng ngày Tết đoàn viên',
    url: '/images/bg_spring_apricot_peach.jpg',
    recommendedOpacity: 0.34,
  },
  {
    id: 'autumn-moon-lantern',
    label: 'Thu Trăng Rằm & Đèn lồng',
    hint: 'Trăng thu dịu nhẹ & đèn lồng ấm áp',
    url: '/images/bg_autumn_moon_lantern.jpg',
    recommendedOpacity: 0.32,
  },
];

export const CHRONICLE_FONT_PRESET_OPTIONS: ChronicleOptionMeta<ChronicleFontPreset>[] = [
  {
    id: 'classic-serif',
    label: 'Cổ điển Sách xưa',
    hint: 'Noto Serif & Lora trang nghiêm',
  },
  {
    id: 'heritage-garamond',
    label: 'Thư tịch Gia phả',
    hint: 'Cormorant & EB Garamond thanh thoát',
  },
  {
    id: 'calligraphy-charm',
    label: 'Thư pháp Duyên dáng',
    hint: 'Tiêu đề nét bút Charm cổ điển',
  },
  {
    id: 'calligraphy-brush',
    label: 'Thư pháp Bút lông',
    hint: 'Tiêu đề nét cọ Dancing Script mềm mại',
  },
  {
    id: 'calligraphy-imperial',
    label: 'Thư pháp Hoa mỹ',
    hint: 'Tiêu đề Charmonman uyển chuyển',
  },
  {
    id: 'modern-sans',
    label: 'Hiện đại Thanh lịch',
    hint: 'Be Vietnam Pro sạch, dễ đọc',
  },
];

export const CHRONICLE_FONT_SIZE_OPTIONS: ChronicleOptionMeta<ChronicleFontSize>[] = [
  { id: 'sm', label: 'Nhỏ', hint: '14.5px' },
  { id: 'md', label: 'Vừa', hint: '16.5px' },
  { id: 'lg', label: 'Lớn', hint: '19.5px' },
];

export const CHRONICLE_LINE_HEIGHT_OPTIONS: ChronicleOptionMeta<ChronicleLineHeight>[] = [
  { id: 'compact', label: 'Gọn', hint: '1.62' },
  { id: 'normal', label: 'Chuẩn', hint: '1.84' },
  { id: 'relaxed', label: 'Thoáng', hint: '2.08' },
];

export const CHRONICLE_TOC_LAYOUT_OPTIONS: ChronicleOptionMeta<ChronicleTocLayout>[] = [
  { id: 'sidebar', label: 'Cột bên trái', hint: 'Hiển thị song song trên PC' },
  { id: 'top-bar', label: 'Dải ngang gọn', hint: 'Mở rộng trang sách tối đa' },
  { id: 'hidden', label: 'Ẩn mục lục', hint: 'Đọc tập trung toàn chiều rộng' },
];

export const CHRONICLE_TOC_STYLE_OPTIONS: ChronicleOptionMeta<ChronicleTocStyle>[] = [
  { id: 'cards', label: 'Thẻ chương', hint: 'Tách ô rõ từng chương' },
  { id: 'classic-list', label: 'Danh mục sách cổ', hint: 'Đường kẻ mảnh kiểu mục lục xưa' },
  { id: 'minimal', label: 'Tối giản', hint: 'Gọn nhẹ, ít đường viền' },
];

export const CHRONICLE_TITLE_ALIGN_OPTIONS: ChronicleOptionMeta<ChronicleTitleAlign>[] = [
  { id: 'center', label: 'Căn giữa', hint: 'Trang trọng kiểu sách cổ' },
  { id: 'left', label: 'Căn trái', hint: 'Hiện đại, gọn mạch đọc' },
];

export const CHRONICLE_TITLE_SCALE_OPTIONS: ChronicleOptionMeta<ChronicleTitleScale>[] = [
  { id: 'normal', label: 'Vừa', hint: 'Cân đối' },
  { id: 'large', label: 'Lớn', hint: 'Nổi bật' },
  { id: 'grand', label: 'Đại tự', hint: 'Hoành tráng' },
];

export const CHRONICLE_PAGINATION_MODE_OPTIONS: ChronicleOptionMeta<ChroniclePaginationMode>[] = [
  { id: 'paged', label: 'Lật từng trang', hint: 'Chia trang 1, 2, 3 như sách giấy' },
  { id: 'scroll', label: 'Đọc liền mạch', hint: 'Cuộn cả chương, mượt trên điện thoại' },
];

export const CHRONICLE_PAGE_NUMBER_STYLE_OPTIONS: ChronicleOptionMeta<ChroniclePageNumberStyle>[] = [
  { id: 'arabic', label: 'Số 1, 2, 3', hint: 'Trang 1 / 3' },
  { id: 'roman', label: 'La Mã I, II', hint: 'Trang I / III' },
  { id: 'traditional', label: 'Tờ cổ điển', hint: 'Tờ 1 · Quyển Sử' },
];

/** CSS font stacks for each font preset (100% Vietnamese diacritic-safe Google Fonts) */
export const CHRONICLE_FONT_STACKS: Record<
  ChronicleFontPreset,
  { heading: string; body: string; isCalligraphy: boolean }
> = {
  'classic-serif': {
    heading: '"Noto Serif", "Playfair Display", Georgia, serif',
    body: '"Lora", "Noto Serif", Georgia, serif',
    isCalligraphy: false,
  },
  'heritage-garamond': {
    heading: '"Cormorant Garamond", "Noto Serif", Georgia, serif',
    body: '"EB Garamond", "Lora", Georgia, serif',
    isCalligraphy: false,
  },
  'calligraphy-charm': {
    heading: '"Charm", "Playfair Display", Georgia, serif',
    body: '"Lora", "Noto Serif", Georgia, serif',
    isCalligraphy: true,
  },
  'calligraphy-brush': {
    heading: '"Dancing Script", "Charm", Georgia, cursive',
    body: '"Noto Serif", "Lora", Georgia, serif',
    isCalligraphy: true,
  },
  'calligraphy-imperial': {
    heading: '"Charmonman", "Charm", Georgia, cursive',
    body: '"EB Garamond", "Lora", Georgia, serif',
    isCalligraphy: true,
  },
  'modern-sans': {
    heading: '"Playfair Display", "Noto Serif", Georgia, serif',
    body: '"Be Vietnam Pro", "Plus Jakarta Sans", system-ui, sans-serif',
    isCalligraphy: false,
  },
};

export interface ChronicleCalligraphyFontMeta
  extends ChronicleOptionMeta<ChronicleCalligraphyFontId> {
  group: 'default' | 'vn-traditional' | 'hy-thuphap' | 'brush-cdn' | 'classic';
  /** Marks heavier font files (>500KB) so admins can consider mobile bandwidth */
  heavy?: boolean;
}

export const CHRONICLE_CALLIGRAPHY_FONT_OPTIONS: ChronicleCalligraphyFontMeta[] = [
  {
    id: 'inherit',
    label: 'Theo bộ chữ chung',
    hint: 'Tự động khớp kiểu chữ chuẩn hệ thống',
    group: 'default',
  },
  // Nhóm 1: Thư pháp Việt truyền thống (UTM · HL · UVN)
  {
    id: 'utm-ong-do-gia',
    label: 'UTM Ông Đồ Già',
    hint: 'Thư pháp cổ truyền nét trầm hùng (87KB)',
    group: 'vn-traditional',
  },
  {
    id: 'utm-ong-do-tre',
    label: 'UTM Ông Đồ Trẻ',
    hint: 'Thư pháp Việt phóng khoáng, mềm mại (145KB)',
    group: 'vn-traditional',
  },
  {
    id: 'utm-thuphap-thien-an',
    label: 'UTM Thư Pháp Thiên Ân',
    hint: 'Nét bút lông thanh thoát uyển chuyển (457KB)',
    group: 'vn-traditional',
  },
  {
    id: 'hl-thuphap',
    label: 'HL Thư Pháp',
    hint: 'Thư pháp Unicode nét mực sắc sảo (222KB)',
    group: 'vn-traditional',
  },
  {
    id: 'uvn-thu-phap',
    label: 'UVN Thư Pháp',
    hint: 'Chữ thư pháp cổ điển cân đối (73KB)',
    group: 'vn-traditional',
  },
  {
    id: 'uvn-giong-song',
    label: 'UVN Giòng Sông',
    hint: 'Nét bút mềm mại uyển chuyển (73KB)',
    group: 'vn-traditional',
  },
  // Nhóm 2: Bộ HY Thư Pháp 1–12 (sutoc-fonts)
  {
    id: 'hy-thuphap-1',
    label: 'HY Thư Pháp 1',
    hint: 'Bút mực đậm cổ phong (649KB)',
    group: 'hy-thuphap',
    heavy: true,
  },
  {
    id: 'hy-thuphap-2',
    label: 'HY Thư Pháp 2',
    hint: 'Nét mảnh thanh nhã, nhẹ máy (67KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-3',
    label: 'HY Thư Pháp 3',
    hint: 'Thư pháp hành thư trang trọng (225KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-4',
    label: 'HY Thư Pháp 4',
    hint: 'Nét cọ mềm bay bổng (214KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-5',
    label: 'HY Thư Pháp 5',
    hint: 'Gọn sắc, siêu nhẹ cho điện thoại (31KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-6',
    label: 'HY Thư Pháp 6',
    hint: 'Đại tự nét mực khô nghệ thuật (1.5MB)',
    group: 'hy-thuphap',
    heavy: true,
  },
  {
    id: 'hy-thuphap-7',
    label: 'HY Thư Pháp 7',
    hint: 'Bút lông nét xước cổ điển (453KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-8',
    label: 'HY Thư Pháp 8',
    hint: 'Thanh thoát, dễ đọc, siêu nhẹ (47KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-9',
    label: 'HY Thư Pháp 9',
    hint: 'Nét tròn ấm áp, nhẹ máy (90KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-10',
    label: 'HY Thư Pháp 10',
    hint: 'Thư pháp hiện đại sắc nét (80KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-11',
    label: 'HY Thư Pháp 11',
    hint: 'Nét bút mềm nghiêng duyên dáng (87KB)',
    group: 'hy-thuphap',
  },
  {
    id: 'hy-thuphap-12',
    label: 'HY Thư Pháp 12',
    hint: 'Nét chữ gọn cổ điển, siêu nhẹ (48KB)',
    group: 'hy-thuphap',
  },
  // Nhóm 3: Cọ nghệ thuật & Bút lông hiện đại (sutoc-fonts)
  {
    id: 'water-brush',
    label: 'Water Brush',
    hint: 'Bút mực nước đậm nét (322KB)',
    group: 'brush-cdn',
  },
  {
    id: 'comforter-brush',
    label: 'Comforter Brush',
    hint: 'Cọ thư pháp bản lớn nổi bật (587KB)',
    group: 'brush-cdn',
    heavy: true,
  },
  {
    id: 'splash-brush',
    label: 'Splash Brush',
    hint: 'Nét cọ phóng khoáng tự nhiên (1.2MB)',
    group: 'brush-cdn',
    heavy: true,
  },
  {
    id: 'qwitcher-grypen',
    label: 'Qwitcher Grypen',
    hint: 'Bút lông thanh mảnh nghệ thuật (180KB)',
    group: 'brush-cdn',
  },
  {
    id: 'kolker-brush',
    label: 'Kolker Brush',
    hint: 'Nét cọ nghiêng tinh tế (256KB)',
    group: 'brush-cdn',
  },
  {
    id: 'hurricane',
    label: 'Hurricane',
    hint: 'Nét bút lượn sóng mềm mại (177KB)',
    group: 'brush-cdn',
  },
  {
    id: 'petemoss',
    label: 'Petemoss',
    hint: 'Chữ viết tay cổ điển thanh tao (138KB)',
    group: 'brush-cdn',
  },
  {
    id: 'smooch',
    label: 'Smooch',
    hint: 'Cọ đậm hiện đại nổi bật (264KB)',
    group: 'brush-cdn',
  },
  // Nhóm 4: Cổ điển chuẩn sách (Google Fonts)
  {
    id: 'charm',
    label: 'Charm Cổ điển',
    hint: 'Thư pháp nghiêng duyên dáng, dễ đọc',
    group: 'classic',
  },
  {
    id: 'dancing-script',
    label: 'Dancing Script',
    hint: 'Nét bút mềm mại thân thiện',
    group: 'classic',
  },
  {
    id: 'noto-serif',
    label: 'Noto Serif Sách cổ',
    hint: 'Chữ có chân trang nghiêm, rõ ràng',
    group: 'classic',
  },
];

export const CHRONICLE_CALLIGRAPHY_FONT_STACKS: Record<
  Exclude<ChronicleCalligraphyFontId, 'inherit'>,
  { fontFamily: string; isCalligraphy: boolean }
> = {
  'utm-ong-do-gia': {
    fontFamily: '"UTM Ong Do Gia", "Water Brush", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'utm-ong-do-tre': {
    fontFamily: '"UTM Ong Do Tre", "Comforter Brush", "Dancing Script", Georgia, cursive',
    isCalligraphy: true,
  },
  'utm-thuphap-thien-an': {
    fontFamily: '"UTM ThuPhap Thien An", "Splash", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hl-thuphap': {
    fontFamily: '"HL-ThuPhap", "Qwitcher Grypen", "Charmonman", Georgia, cursive',
    isCalligraphy: true,
  },
  'uvn-thu-phap': {
    fontFamily: '"UVN Thu Phap", "Kolker Brush", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'uvn-giong-song': {
    fontFamily: '"UVN Giong Song", "Hurricane", "Dancing Script", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-1': {
    fontFamily: '"HY Thu Phap 1", "UTM Ong Do Gia", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-2': {
    fontFamily: '"HY Thu Phap 2", "UTM Ong Do Tre", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-3': {
    fontFamily: '"HY Thu Phap 3", "HL-ThuPhap", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-4': {
    fontFamily: '"HY Thu Phap 4", "UVN Thu Phap", "Dancing Script", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-5': {
    fontFamily: '"HY Thu Phap 5", "UVN Giong Song", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-6': {
    fontFamily: '"HY Thu Phap 6", "UTM Ong Do Gia", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-7': {
    fontFamily: '"HY Thu Phap 7", "UTM Ong Do Tre", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-8': {
    fontFamily: '"HY Thu Phap 8", "UVN Thu Phap", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-9': {
    fontFamily: '"HY Thu Phap 9", "UVN Giong Song", "Dancing Script", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-10': {
    fontFamily: '"HY Thu Phap 10", "HL-ThuPhap", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-11': {
    fontFamily: '"HY Thu Phap 11", "UTM Ong Do Tre", "Dancing Script", Georgia, cursive',
    isCalligraphy: true,
  },
  'hy-thuphap-12': {
    fontFamily: '"HY Thu Phap 12", "UVN Thu Phap", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'water-brush': {
    fontFamily: '"Water Brush", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'comforter-brush': {
    fontFamily: '"Comforter Brush", "Dancing Script", Georgia, cursive',
    isCalligraphy: true,
  },
  'splash-brush': {
    fontFamily: '"Splash", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'qwitcher-grypen': {
    fontFamily: '"Qwitcher Grypen", "Charmonman", Georgia, cursive',
    isCalligraphy: true,
  },
  'kolker-brush': {
    fontFamily: '"Kolker Brush", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  hurricane: {
    fontFamily: '"Hurricane", "Dancing Script", Georgia, cursive',
    isCalligraphy: true,
  },
  petemoss: {
    fontFamily: '"Petemoss", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  smooch: {
    fontFamily: '"Smooch", "Dancing Script", Georgia, cursive',
    isCalligraphy: true,
  },
  charm: {
    fontFamily: '"Charm", "Playfair Display", Georgia, serif',
    isCalligraphy: true,
  },
  'dancing-script': {
    fontFamily: '"Dancing Script", "Charm", Georgia, cursive',
    isCalligraphy: true,
  },
  'noto-serif': {
    fontFamily: '"Noto Serif", "Playfair Display", Georgia, serif',
    isCalligraphy: false,
  },
};
