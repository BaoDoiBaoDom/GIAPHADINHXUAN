import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Eye,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  HomeBannerTone,
  HomeCustomizationConfig,
  HomeEventPreset,
} from '../types/genealogy';
import type { ChronicleCalligraphyFontId } from '../types/chronicleTheme';
import {
  CHRONICLE_CALLIGRAPHY_FONT_OPTIONS,
  CHRONICLE_CALLIGRAPHY_FONT_STACKS,
  type ChronicleCalligraphyFontMeta,
} from '../constants/themePresets';
import {
  HOME_BACKGROUND_PRESETS,
  HOME_EVENT_PRESETS,
  sanitizeSafeImageUrl,
} from '../utils/rbacTools';

export type HomeStudioTab = 'layout' | 'typography' | 'surface' | 'event';

interface HomeStudioDrawerProps {
  open: boolean;
  onClose: () => void;
  homeConfig: HomeCustomizationConfig;
  onChangeHomeConfig: (next: HomeCustomizationConfig) => void;
  onResetHomeConfig: () => void;
  draftClanName: string;
  draftMotto: string;
  onChangeDraftClanName: (val: string) => void;
  onChangeDraftMotto: (val: string) => void;
  onOpenPhotoPicker: (target: 'doodle' | 'background' | 'featured') => void;
  onSaveCloudDefaults: () => Promise<void>;
  savingCloud: boolean;
  saveNotice: string | null;
  onNotify: (msg: string) => void;
}

type FontGroupFilter = 'all' | 'vn-traditional' | 'hy-thuphap' | 'brush-cdn' | 'classic';
type BgCategoryFilter = 'watercolor' | 'heritage_art' | 'seasonal' | 'heritage';
type FontTargetField = 'titleFont' | 'mottoFont' | 'bannerFont';

const TOGGLEABLE_HOME_BLOCKS: Array<{
  key:
    | 'showHeroBanner'
    | 'showQuickStats'
    | 'showUpcomingAlerts'
    | 'showShortcuts'
    | 'showChronicleQuote'
    | 'showFeaturedGallery';
  label: string;
  hint: string;
}> = [
  { key: 'showHeroBanner', label: 'Ảnh bìa Từ đường', hint: 'Banner lớn đầu trang' },
  { key: 'showQuickStats', label: 'Thẻ thống kê nhanh', hint: '4 chỉ số tổng quan' },
  { key: 'showUpcomingAlerts', label: 'Lịch giỗ & Mừng thọ', hint: 'Nhắc lịch sắp tới' },
  { key: 'showShortcuts', label: 'Lối tắt nghiệp vụ', hint: 'Nút mở nhanh tính năng' },
  { key: 'showChronicleQuote', label: 'Trích dẫn Gia huấn', hint: 'Câu trích từ Sử tộc' },
  { key: 'showFeaturedGallery', label: 'Dải ảnh nổi bật', hint: 'Khung ảnh tiêu biểu' },
];

const TOGGLEABLE_FEATURES: Array<{ id: ActiveTab; label: string }> = [
  { id: 'directory', label: 'Danh bạ toàn họ' },
  { id: 'tree', label: 'Cây gia phả' },
  { id: 'relationship', label: 'Tra cứu xưng hô' },
  { id: 'stats', label: 'Thống kê & Biên niên' },
  { id: 'events', label: 'Lịch giỗ & Mộ phần' },
  { id: 'gallery', label: 'Thư viện Ảnh & Video' },
  { id: 'chronicle', label: 'Lịch sử & Sử tộc' },
  { id: 'timeline', label: 'Dòng thời gian & Lịch năm' },
  { id: 'community', label: 'Giao lưu & Hộp thư BQT' },
  { id: 'funds', label: 'Quỹ & Khuyến học' },
  { id: 'map', label: 'Bản đồ & Mộ phần' },
  { id: 'studio', label: 'Thiệp QR, Sách PDF & AI' },
];

const TEXT_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '', label: 'Tự động' },
  { hex: '#1C1917', label: 'Mực tàu' },
  { hex: '#064E3B', label: 'Xanh ngọc' },
  { hex: '#7C1D1D', label: 'Đỏ son' },
  { hex: '#78350F', label: 'Nâu đồng' },
  { hex: '#9A7B3E', label: 'Vàng cổ' },
  { hex: '#FFFFFF', label: 'Trắng ngà' },
];

const BORDER_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#CFC8B9', label: 'Giấy cổ' },
  { hex: '#9A7B3E', label: 'Vàng đồng' },
  { hex: '#0F4C3A', label: 'Xanh ngọc' },
  { hex: '#8B1E1E', label: 'Son trầm' },
  { hex: '#57534E', label: 'Mực khói' },
];

const CURATED_THEME_COMBOS: Array<{
  id: string;
  label: string;
  desc: string;
  swatches: [string, string, string];
  patch: Partial<HomeCustomizationConfig>;
}> = [
  {
    id: 'lotus-serenity',
    label: 'Sen Thủy mặc',
    desc: 'Tranh hoa sen · Thiên Ân · Thẻ kính mờ 82% · Chỉ vàng',
    swatches: ['#FDF4F5', '#064E3B', '#B88A1E'],
    patch: {
      backgroundImageUrl: '/images/bg_lotus_pink_watercolor.jpg',
      backgroundOpacity: 48,
      backgroundScrim: 48,
      backgroundBlur: 0,
      backgroundPosition: 'bottom',
      paperTexture: true,
      titleFont: 'utm-thuphap-thien-an',
      mottoFont: 'inherit',
      titleColor: '#064E3B',
      mottoColor: '',
      titleScale: 'md',
      textHalo: 'soft',
      titleBoxMode: 'floating',
      titleBoxOpacity: 0,
      searchBoxOpacity: 90,
      cardOpacity: 82,
      cardBlur: 'sm',
      cardBorderStyle: 'gold',
      cardBorderColor: '#9A7B3E',
      cardBorderOpacity: 55,
      festiveEffect: 'none',
    },
  },
  {
    id: 'dong-son-heritage',
    label: 'Trống đồng Di sản',
    desc: 'Trống đồng giấy dó · Ông Đồ Già · Viền đôi cổ điển',
    swatches: ['#F6EFE2', '#6E1A1A', '#9A7B3E'],
    patch: {
      backgroundImageUrl: '/images/bg_dong_son_bronze.jpg',
      backgroundOpacity: 50,
      backgroundScrim: 54,
      backgroundBlur: 0,
      backgroundPosition: 'center',
      paperTexture: true,
      titleFont: 'utm-ong-do-gia',
      mottoFont: 'inherit',
      titleColor: '#4A2511',
      mottoColor: '',
      titleScale: 'md',
      textHalo: 'soft',
      titleBoxMode: 'floating',
      titleBoxOpacity: 0,
      searchBoxOpacity: 92,
      cardOpacity: 86,
      cardBlur: 'sm',
      cardBorderStyle: 'double',
      cardBorderColor: '#9A7B3E',
      cardBorderOpacity: 72,
      festiveEffect: 'none',
    },
  },
  {
    id: 'spring-reunion',
    label: 'Xuân Đoàn viên',
    desc: 'Đào Mai ngày Xuân · HY Thư Pháp 5 · Hoa rơi dịu nhẹ',
    swatches: ['#FFF7ED', '#8B1E1E', '#D97706'],
    patch: {
      backgroundImageUrl: '/images/bg_spring_apricot_peach.jpg',
      backgroundOpacity: 52,
      backgroundScrim: 50,
      backgroundBlur: 0,
      backgroundPosition: 'top',
      paperTexture: false,
      titleFont: 'hy-thuphap-5',
      mottoFont: 'inherit',
      titleColor: '#7C1D1D',
      mottoColor: '',
      titleScale: 'md',
      textHalo: 'strong',
      titleBoxMode: 'floating',
      titleBoxOpacity: 0,
      searchBoxOpacity: 90,
      cardOpacity: 84,
      cardBlur: 'sm',
      cardBorderStyle: 'hairline',
      cardBorderColor: '#8B1E1E',
      cardBorderOpacity: 35,
      festiveEffect: 'petals',
    },
  },
  {
    id: 'village-ink',
    label: 'Mái đình Trầm ấm',
    desc: 'Mái đình cây đa thủy mặc · HY Thư Pháp 3 · Kính mờ',
    swatches: ['#F4F1EA', '#1C1917', '#57534E'],
    patch: {
      backgroundImageUrl: '/images/bg_village_banyan_ink.jpg',
      backgroundOpacity: 44,
      backgroundScrim: 55,
      backgroundBlur: 0,
      backgroundPosition: 'bottom',
      paperTexture: true,
      titleFont: 'hy-thuphap-3',
      mottoFont: 'inherit',
      titleColor: '#1C1917',
      mottoColor: '',
      titleScale: 'md',
      textHalo: 'soft',
      titleBoxMode: 'glass',
      titleBoxOpacity: 45,
      searchBoxOpacity: 88,
      cardOpacity: 80,
      cardBlur: 'md',
      cardBorderStyle: 'hairline',
      cardBorderColor: '#57534E',
      cardBorderOpacity: 45,
      festiveEffect: 'none',
    },
  },
  {
    id: 'clean-minimal',
    label: 'Tối giản Thanh lịch',
    desc: 'Giấy cổ điển trơn · Chữ Serif chuẩn · Gọn nhẹ nhất',
    swatches: ['#FAF8F4', '#1C1917', '#CFC8B9'],
    patch: {
      backgroundImageUrl: '',
      backgroundOpacity: 18,
      backgroundScrim: 55,
      backgroundBlur: 0,
      paperTexture: false,
      titleFont: 'inherit',
      mottoFont: 'inherit',
      bannerFont: 'inherit',
      titleColor: '',
      mottoColor: '',
      titleScale: 'md',
      textHalo: 'none',
      titleBoxMode: 'floating',
      titleBoxOpacity: 0,
      searchBoxOpacity: 98,
      cardOpacity: 95,
      cardBlur: 'none',
      cardBorderStyle: 'hairline',
      cardBorderColor: '#CFC8B9',
      cardBorderOpacity: 80,
      festiveEffect: 'none',
    },
  },
];

function getFontPreviewFamily(id: ChronicleCalligraphyFontId): string | undefined {
  if (id === 'inherit') return undefined;
  return CHRONICLE_CALLIGRAPHY_FONT_STACKS[id]?.fontFamily;
}

export const HomeStudioDrawer: React.FC<HomeStudioDrawerProps> = ({
  open,
  onClose,
  homeConfig,
  onChangeHomeConfig,
  onResetHomeConfig,
  draftClanName,
  draftMotto,
  onChangeDraftClanName,
  onChangeDraftMotto,
  onOpenPhotoPicker,
  onSaveCloudDefaults,
  savingCloud,
  saveNotice,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<HomeStudioTab>('layout');
  const [mobilePeeking, setMobilePeeking] = useState(false);
  const [openFontPicker, setOpenFontPicker] = useState<FontTargetField | null>(null);
  const [fontGroup, setFontGroup] = useState<FontGroupFilter>('all');
  const [bgCategory, setBgCategory] = useState<BgCategoryFilter>('watercolor');
  const [applyEventBackdrop, setApplyEventBackdrop] = useState(true);

  useEffect(() => {
    if (!open) {
      setMobilePeeking(false);
      setOpenFontPicker(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const hiddenSet = useMemo(
    () => new Set(homeConfig.hiddenFeatures ?? []),
    [homeConfig.hiddenFeatures]
  );

  const filteredFonts = useMemo<ChronicleCalligraphyFontMeta[]>(() => {
    if (fontGroup === 'all') return CHRONICLE_CALLIGRAPHY_FONT_OPTIONS;
    return CHRONICLE_CALLIGRAPHY_FONT_OPTIONS.filter(
      (f) => f.id === 'inherit' || f.group === fontGroup
    );
  }, [fontGroup]);

  const filteredBgPresets = useMemo(
    () => HOME_BACKGROUND_PRESETS.filter((b) => b.category === bgCategory),
    [bgCategory]
  );

  if (!open) return null;

  const patch = (updates: Partial<HomeCustomizationConfig>) => {
    onChangeHomeConfig({ ...homeConfig, ...updates });
  };

  const handleSelectLayoutMode = (mode: 'minimal' | 'dashboard') => {
    if (mode === 'dashboard') {
      patch({
        layoutMode: 'dashboard',
        showHeroBanner: true,
        showQuickStats: true,
        showUpcomingAlerts: true,
        showShortcuts: true,
        showChronicleQuote: true,
      });
    } else {
      patch({
        layoutMode: 'minimal',
        showHeroBanner: false,
        showQuickStats: false,
        showUpcomingAlerts: true,
        showShortcuts: true,
        showChronicleQuote: false,
      });
    }
  };

  const handleToggleHiddenFeature = (tabId: ActiveTab) => {
    const next = new Set(homeConfig.hiddenFeatures ?? []);
    if (next.has(tabId)) next.delete(tabId);
    else next.add(tabId);
    patch({ hiddenFeatures: [...next] });
  };

  const handleApplyEventPreset = (presetId: HomeEventPreset) => {
    const preset = HOME_EVENT_PRESETS[presetId];
    if (!preset) return;
    const nextPatch: Partial<HomeCustomizationConfig> = {
      eventPreset: preset.id,
      eventDoodleUrl: preset.doodleUrl,
      eventDoodleTitle: preset.doodleTitle,
      bannerText: preset.bannerText,
      bannerSubtext: preset.bannerSubtext,
      bannerTone: preset.bannerTone,
    };
    if (applyEventBackdrop) {
      if (preset.recommendedBgUrl) {
        nextPatch.backgroundImageUrl = preset.recommendedBgUrl;
        nextPatch.backgroundOpacity = 46;
      } else if (preset.id === 'default') {
        nextPatch.festiveEffect = 'none';
      }
      if (preset.recommendedFestiveEffect) {
        nextPatch.festiveEffect = preset.recommendedFestiveEffect;
      }
    }
    patch(nextPatch);
    onNotify(`Đã áp dụng chủ đề "${preset.label}".`);
  };

  const handleUpdateFeaturedCaption = (idx: number, caption: string) => {
    const list = [...(homeConfig.featuredImages ?? [])];
    if (!list[idx]) return;
    list[idx] = { ...list[idx], caption: caption.slice(0, 120) };
    patch({ featuredImages: list });
  };

  const handleRemoveFeatured = (url: string) => {
    patch({
      featuredImages: (homeConfig.featuredImages ?? []).filter((item) => item.url !== url),
    });
  };

  const safeBgUrl = sanitizeSafeImageUrl(homeConfig.backgroundImageUrl);
  const safeDoodleUrl = sanitizeSafeImageUrl(homeConfig.eventDoodleUrl);
  const bgOpacity = homeConfig.backgroundOpacity ?? 18;
  const bgScrim = homeConfig.backgroundScrim ?? 55;
  const bgBlur = homeConfig.backgroundBlur ?? 0;
  const bgPosition = homeConfig.backgroundPosition ?? 'center';
  const cardOpacity = homeConfig.cardOpacity ?? 88;
  const cardBlur = homeConfig.cardBlur ?? 'sm';
  const cardBorderStyle = homeConfig.cardBorderStyle ?? 'hairline';
  const cardBorderColor = homeConfig.cardBorderColor ?? '#CFC8B9';
  const cardBorderOpacity = homeConfig.cardBorderOpacity ?? 75;
  const titleBoxMode = homeConfig.titleBoxMode ?? 'floating';
  const titleBoxOpacity = homeConfig.titleBoxOpacity ?? 0;
  const searchBoxOpacity = homeConfig.searchBoxOpacity ?? 92;
  const bannerOpacity = homeConfig.bannerOpacity ?? 94;
  const doodleFit = homeConfig.doodleFit ?? 'cover';
  const doodleAspect = homeConfig.doodleAspect ?? '16/9';
  const doodleFocalY = homeConfig.doodleFocalY ?? 50;
  const doodleFrameStyle = homeConfig.doodleFrameStyle ?? 'soft';
  const festiveEffect = homeConfig.festiveEffect ?? 'none';

  const renderFontPickerBlock = (field: FontTargetField, previewText: string) => {
    const currentId = (homeConfig[field] ?? 'inherit') as ChronicleCalligraphyFontId;
    const currentMeta = CHRONICLE_CALLIGRAPHY_FONT_OPTIONS.find((o) => o.id === currentId);
    const isExpanded = openFontPicker === field;
    const previewFamily = getFontPreviewFamily(currentId);

    return (
      <div className="space-y-2">
        <button
          type="button"
          data-testid={`home-font-trigger-${field}`}
          onClick={() => setOpenFontPicker(isExpanded ? null : field)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] hover:bg-white transition-colors text-left cursor-pointer"
        >
          <div className="min-w-0 flex-1">
            <span className="text-[10.5px] uppercase tracking-wider font-semibold text-stone-500 block">
              Phông chữ ({currentMeta?.label ?? 'Mặc định'})
            </span>
            <p
              className="text-base text-stone-900 truncate leading-snug mt-0.5"
              style={previewFamily ? { fontFamily: previewFamily } : undefined}
            >
              {previewText || 'Đinh Xuân Tộc Phả'}
            </p>
          </div>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
          )}
        </button>

        {isExpanded && (
          <div className="rounded-xl border border-[#DCD6CA] bg-white p-2.5 space-y-2.5 shadow-sm">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'Tất cả (30)' },
                  { id: 'vn-traditional', label: 'UTM · HL · UVN' },
                  { id: 'hy-thuphap', label: 'Bộ HY 1–12' },
                  { id: 'brush-cdn', label: 'Cọ nghệ thuật' },
                  { id: 'classic', label: 'Cổ điển' },
                ] as Array<{ id: FontGroupFilter; label: string }>
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setFontGroup(g.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                    fontGroup === g.id
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#FAF8F4] text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="max-h-60 overflow-y-auto pr-1 space-y-1.5">
              {filteredFonts.map((opt) => {
                const active = currentId === opt.id;
                const fam = getFontPreviewFamily(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`home-font-opt-${field}-${opt.id}`}
                    onClick={() => {
                      patch({ [field]: opt.id });
                      setOpenFontPicker(null);
                    }}
                    className={`w-full px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-900 bg-emerald-950/[0.06]'
                        : 'border-[#EFECE4] bg-[#FAF8F4]/70 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-stone-700 truncate">
                        {opt.id === 'inherit' ? 'Mặc định hệ thống (Serif chuẩn)' : opt.label}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {opt.heavy && (
                          <span className="text-[10px] text-amber-800 font-medium">Nặng</span>
                        )}
                        {active && <Check className="w-3.5 h-3.5 text-emerald-900" />}
                      </div>
                    </div>
                    <p
                      className="text-lg text-stone-950 truncate leading-normal mt-0.5"
                      style={fam ? { fontFamily: fam } : undefined}
                    >
                      {previewText || 'Đinh Xuân Tộc Phả'}
                    </p>
                    <p className="text-[10.5px] text-stone-500 truncate">{opt.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Light non-obstructive backdrop on mobile (click to close); desktop stays unobstructed for true-color live preview */}
      {!mobilePeeking && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-stone-950/20 sm:bg-transparent transition-opacity"
        />
      )}

      {/* Compact Mobile Peek Bar when user taps "Xem trang" */}
      {mobilePeeking ? (
        <div
          data-testid="home-customize-peek-bar"
          className="fixed inset-x-3 bottom-20 z-50 sm:hidden rounded-2xl bg-emerald-950 text-white px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-2 border border-emerald-800"
        >
          <button
            type="button"
            onClick={() => setMobilePeeking(false)}
            className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer min-h-[36px]"
          >
            <ChevronUp className="w-4 h-4 text-amber-300" />
            <span>Mở lại Studio Tùy chỉnh</span>
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={savingCloud}
              onClick={onSaveCloudDefaults}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-stone-950 text-xs font-bold cursor-pointer"
            >
              {savingCloud ? 'Lưu...' : 'Lưu'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng Studio"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/80 hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <aside
          data-testid="home-customize-panel"
          role="dialog"
          aria-label="Studio Tùy chỉnh Trang chủ"
          className="fixed z-50 inset-x-0 bottom-0 max-h-[82vh] rounded-t-2xl sm:rounded-none sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:w-[440px] sm:max-w-[92vw] sm:max-h-none bg-white border-t sm:border-t-0 sm:border-l border-[#DCD6CA] shadow-2xl flex flex-col animate-slide-up sm:animate-slide-in-right"
        >
          {/* Mobile sheet drag handle */}
          <div className="sm:hidden flex justify-center pt-2 pb-0.5">
            <div className="w-10 h-1 rounded-full bg-stone-300" />
          </div>

          {/* Sticky Drawer Header */}
          <div className="px-4 py-3 border-b border-[#EFECE4] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="font-serif text-base sm:text-lg font-semibold text-stone-950 leading-tight">
                Studio Trang chủ
              </h2>
              <p className="text-[11px] text-stone-500 truncate">
                Chỉnh trực tiếp và xem thay đổi ngay trên Trang chủ
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobilePeeking(true)}
                className="sm:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FAF8F4] border border-[#DCD6CA] text-[11px] font-medium text-stone-700 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-emerald-900" />
                <span>Xem trang</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng bảng tùy chỉnh"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 4-Tab Bar */}
          <div className="px-3 pt-2.5 pb-2 border-b border-[#EFECE4] grid grid-cols-4 gap-1 shrink-0 bg-[#FAF8F4]/70">
            {(
              [
                { id: 'layout' as HomeStudioTab, label: 'Bố cục', icon: LayoutGrid },
                { id: 'typography' as HomeStudioTab, label: 'Chữ & Font', icon: Type },
                { id: 'surface' as HomeStudioTab, label: 'Nền & Khung', icon: Layers },
                { id: 'event' as HomeStudioTab, label: 'Sự kiện', icon: Sparkles },
              ]
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`studio-tab-${t.id}`}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-900 text-white shadow-xs'
                      : 'text-stone-600 hover:bg-white hover:text-stone-900'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span className="truncate max-w-full">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 text-left">
            {/* ============================================================
                TAB 1: GIAO DIỆN & BỐ CỤC (1-Click Combos + Unified Hide/Show)
               ============================================================ */}
            {activeTab === 'layout' && (
              <>
                <section className="space-y-2.5">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Bộ giao diện đồng bộ nhanh
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Chạm 1 lần để đồng bộ tranh nền, kiểu chữ, độ mờ thẻ và viền khung.
                    </p>
                  </div>
                  <div className="space-y-2">
                    {CURATED_THEME_COMBOS.map((combo) => (
                      <button
                        key={combo.id}
                        type="button"
                        data-testid={`home-combo-${combo.id}`}
                        onClick={() => {
                          patch(combo.patch);
                          onNotify(`Đã áp dụng phong cách "${combo.label}".`);
                        }}
                        className="w-full p-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] hover:bg-white hover:border-emerald-900/50 transition-colors text-left flex items-center gap-3 cursor-pointer"
                      >
                        <div className="flex -space-x-1.5 shrink-0">
                          {combo.swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="w-5 h-5 rounded-full border border-white shadow-2xs"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-stone-900">{combo.label}</p>
                          <p className="text-[11px] text-stone-500 truncate">{combo.desc}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5 pt-3 border-t border-[#EFECE4]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                    Chế độ &amp; Mật độ Trang chủ
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="home-layout-minimal"
                      onClick={() => handleSelectLayoutMode('minimal')}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        homeConfig.layoutMode === 'minimal'
                          ? 'border-emerald-900 bg-emerald-950/[0.06] text-emerald-950'
                          : 'border-[#E6E1D6] bg-[#FAF8F4] text-stone-700 hover:bg-white'
                      }`}
                    >
                      <p className="text-xs font-semibold">Tối giản tra cứu</p>
                      <p className="text-[10.5px] text-stone-500 mt-0.5">
                        Gọn nhẹ, tập trung tìm kiếm
                      </p>
                    </button>
                    <button
                      type="button"
                      data-testid="home-layout-dashboard"
                      onClick={() => handleSelectLayoutMode('dashboard')}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        homeConfig.layoutMode === 'dashboard'
                          ? 'border-emerald-900 bg-emerald-950/[0.06] text-emerald-950'
                          : 'border-[#E6E1D6] bg-[#FAF8F4] text-stone-700 hover:bg-white'
                      }`}
                    >
                      <p className="text-xs font-semibold">Tổng quan đầy đủ</p>
                      <p className="text-[10.5px] text-stone-500 mt-0.5">
                        Đầy đủ ảnh bìa, thống kê, lịch giỗ
                      </p>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <span className="text-xs text-stone-600 shrink-0">Khoảng thoáng:</span>
                    {(
                      [
                        { id: 'compact', label: 'Gọn' },
                        { id: 'balanced', label: 'Cân bằng' },
                        { id: 'airy', label: 'Thoáng' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => patch({ density: d.id })}
                        className={`flex-1 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          homeConfig.density === d.id
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-[#FAF8F4] text-stone-700 border-[#E6E1D6] hover:bg-white'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* UNIFIED HIDE/SHOW BOARD — Both Home Blocks AND Navigation Features in ONE place */}
                <section className="space-y-3 pt-3 border-t border-[#EFECE4]">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600">
                      Bật / Ẩn các khối trên Trang chủ
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Chọn chính xác những nội dung cần hiện ngoài màn hình chính.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {TOGGLEABLE_HOME_BLOCKS.map((blk) => {
                      const active = Boolean(homeConfig[blk.key]);
                      return (
                        <button
                          key={blk.key}
                          type="button"
                          data-testid={`home-toggle-${blk.key}`}
                          aria-pressed={active}
                          onClick={() => patch({ [blk.key]: !active })}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-emerald-900/35 bg-emerald-950/[0.05]'
                              : 'border-[#E6E1D6] bg-[#FAF8F4] opacity-75'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-stone-900">{blk.label}</p>
                            <p className="text-[10.5px] text-stone-500">{blk.hint}</p>
                          </div>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                              active
                                ? 'bg-emerald-900 text-white'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {active ? 'Hiện' : 'Ẩn'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">
                      Bật / Ẩn chức năng trên thanh điều hướng
                    </h4>
                    <div className="grid grid-cols-2 gap-1.5">
                      {TOGGLEABLE_FEATURES.map((feat) => {
                        const isVisible = !hiddenSet.has(feat.id);
                        return (
                          <button
                            key={feat.id}
                            type="button"
                            data-testid={`feature-toggle-${feat.id}`}
                            onClick={() => handleToggleHiddenFeature(feat.id)}
                            className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11.5px] font-medium cursor-pointer transition-colors ${
                              isVisible
                                ? 'border-emerald-900/30 bg-emerald-950/[0.04] text-emerald-950'
                                : 'border-[#E6E1D6] bg-[#FAF8F4] text-stone-400 line-through'
                            }`}
                          >
                            <span className="truncate">{feat.label}</span>
                            {isVisible && <Check className="w-3.5 h-3.5 text-emerald-900 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </>
            )}

            {/* ============================================================
                TAB 2: CHỮ & THƯ PHÁP (Unified Content + 27 Fonts + Color + Banner)
               ============================================================ */}
            {activeTab === 'typography' && (
              <>
                {/* Card A: Clan Display Name */}
                <section className="space-y-3 p-3.5 rounded-2xl border border-[#E6E1D6] bg-[#FAF8F4]/60">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      1. Tên Dòng họ (Tiêu đề lớn)
                    </h3>
                    {homeConfig.titleFont && homeConfig.titleFont !== 'inherit' && (
                      <button
                        type="button"
                        onClick={() =>
                          patch({
                            mottoFont: homeConfig.titleFont,
                            bannerFont: homeConfig.titleFont,
                          })
                        }
                        className="text-[11px] font-medium text-emerald-900 hover:underline cursor-pointer"
                      >
                        Đồng bộ 3 font
                      </button>
                    )}
                  </div>

                  <input
                    type="text"
                    value={draftClanName}
                    onChange={(e) => onChangeDraftClanName(e.target.value)}
                    placeholder="Tên dòng họ hiển thị trên Trang chủ"
                    className="w-full min-h-[38px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-sm font-medium text-stone-950 focus:border-emerald-900 focus:outline-none"
                  />

                  {renderFontPickerBlock('titleFont', draftClanName)}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="text-[11px] font-medium text-stone-600 block">Cỡ tiêu đề</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'sm', label: 'Nhỏ' },
                            { id: 'md', label: 'Vừa' },
                            { id: 'lg', label: 'Lớn' },
                          ] as const
                        ).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => patch({ titleScale: s.id })}
                            className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                              (homeConfig.titleScale ?? 'md') === s.id
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-700 border-[#DCD6CA]'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] font-medium text-stone-600 block">
                        Đệm nổi chữ trên tranh
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'none', label: 'Tắt' },
                            { id: 'soft', label: 'Nhẹ' },
                            { id: 'strong', label: 'Đậm' },
                          ] as const
                        ).map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => patch({ textHalo: h.id })}
                            className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                              (homeConfig.textHalo ?? 'soft') === h.id
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-700 border-[#DCD6CA]'
                            }`}
                          >
                            {h.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-stone-600">Màu chữ tiêu đề</span>
                      <span className="text-[10.5px] text-stone-400">
                        {homeConfig.titleColor || 'Tự động theo nền'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TEXT_COLOR_SWATCHES.map((c) => {
                        const active =
                          (homeConfig.titleColor ?? '').toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={c.hex || 'auto'}
                            type="button"
                            title={c.label}
                            onClick={() => patch({ titleColor: c.hex })}
                            className={`h-7 px-2 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer ${
                              active
                                ? 'border-emerald-900 ring-1 ring-emerald-900 bg-white text-stone-950'
                                : 'border-[#DCD6CA] bg-white text-stone-600'
                            }`}
                          >
                            {c.hex ? (
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-stone-300"
                                style={{ backgroundColor: c.hex }}
                              />
                            ) : null}
                            <span>{c.hex ? '' : 'Tự động'}</span>
                          </button>
                        );
                      })}
                      <label
                        title="Chọn màu tùy ý"
                        className="h-7 px-2 rounded-lg border border-[#DCD6CA] bg-white inline-flex items-center gap-1 text-[11px] text-stone-600 cursor-pointer"
                      >
                        <input
                          type="color"
                          value={homeConfig.titleColor || '#1C1917'}
                          onChange={(e) => patch({ titleColor: e.target.value })}
                          className="w-4 h-4 border-0 p-0 bg-transparent cursor-pointer"
                        />
                        <span>Tự chọn</span>
                      </label>
                    </div>
                  </div>
                </section>

                {/* Card B: Motto */}
                <section className="space-y-3 p-3.5 rounded-2xl border border-[#E6E1D6] bg-[#FAF8F4]/60">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    2. Khẩu hiệu / Gia huấn
                  </h3>
                  <textarea
                    rows={2}
                    value={draftMotto}
                    onChange={(e) => onChangeDraftMotto(e.target.value)}
                    placeholder="Cây có gốc, nước có nguồn — Lưu truyền thế thứ muôn đời"
                    className="w-full px-3 py-2 rounded-xl border border-[#DCD6CA] bg-white text-xs text-stone-900 focus:border-emerald-900 focus:outline-none resize-none"
                  />
                  {renderFontPickerBlock('mottoFont', draftMotto)}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-stone-600 mr-1">Màu chữ:</span>
                    {TEXT_COLOR_SWATCHES.map((c) => {
                      const active =
                        (homeConfig.mottoColor ?? '').toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={c.hex || 'auto-motto'}
                          type="button"
                          title={c.label}
                          onClick={() => patch({ mottoColor: c.hex })}
                          className={`h-6 px-2 rounded-md border text-[10.5px] font-medium flex items-center gap-1 cursor-pointer ${
                            active
                              ? 'border-emerald-900 ring-1 ring-emerald-900 bg-white text-stone-950'
                              : 'border-[#DCD6CA] bg-white text-stone-600'
                          }`}
                        >
                          {c.hex ? (
                            <span
                              className="w-3 h-3 rounded-full border border-stone-300"
                              style={{ backgroundColor: c.hex }}
                            />
                          ) : (
                            'Tự động'
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Card C: Announcement Banner */}
                <section className="space-y-3 p-3.5 rounded-2xl border border-[#E6E1D6] bg-[#FAF8F4]/60">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    3. Banner thông báo đầu trang
                  </h3>
                  <div className="space-y-2">
                    <input
                      type="text"
                      data-testid="home-banner-text-input"
                      value={homeConfig.bannerText ?? ''}
                      onChange={(e) => patch({ bannerText: e.target.value })}
                      placeholder="Nội dung chính (để trống để ẩn Banner)"
                      className="w-full min-h-[36px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-xs text-stone-900"
                    />
                    <input
                      type="text"
                      value={homeConfig.bannerSubtext ?? ''}
                      onChange={(e) => patch({ bannerSubtext: e.target.value })}
                      placeholder="Dòng phụ (địa điểm, giờ đón tiếp...)"
                      className="w-full min-h-[36px] px-3 rounded-xl border border-[#DCD6CA] bg-white text-xs text-stone-900"
                    />
                  </div>

                  {renderFontPickerBlock(
                    'bannerFont',
                    homeConfig.bannerText || 'Thông báo Họp họ & Lễ Giỗ Tổ'
                  )}

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-stone-600 block">
                      Tông màu Banner
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'emerald', label: 'Xanh Gia tộc' },
                          { id: 'amber', label: 'Vàng Cổ' },
                          { id: 'crimson', label: 'Son Lễ hội' },
                          { id: 'stone', label: 'Giấy Dó' },
                          { id: 'glass', label: 'Kính mờ' },
                        ] as Array<{ id: HomeBannerTone; label: string }>
                      ).map((tone) => (
                        <button
                          key={tone.id}
                          type="button"
                          onClick={() => patch({ bannerTone: tone.id })}
                          className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            (homeConfig.bannerTone ?? 'emerald') === tone.id
                              ? 'bg-emerald-900 text-white border-emerald-900'
                              : 'bg-white text-stone-700 border-[#DCD6CA]'
                          }`}
                        >
                          {tone.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-stone-600">
                      Độ rõ nền Banner: {bannerOpacity}%
                    </span>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      value={bannerOpacity}
                      onChange={(e) => patch({ bannerOpacity: Number(e.target.value) })}
                      className="w-full accent-emerald-900"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
                    <span className="text-xs text-stone-700">
                      Gắn đếm ngược ngày giỗ / sự kiện gần nhất
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(homeConfig.showEventCountdown)}
                      onChange={(e) => patch({ showEventCountdown: e.target.checked })}
                      className="w-4 h-4 accent-emerald-900"
                    />
                  </label>
                </section>
              </>
            )}

            {/* ============================================================
                TAB 3: TRANH NỀN, KHUNG & ĐỘ MỜ + DẢI ẢNH NỔI BẬT
               ============================================================ */}
            {activeTab === 'surface' && (
              <>
                {/* Part 1: Expanded 4-Category Background Gallery */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Tranh nền Trang chủ
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenPhotoPicker('background')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-900 text-white text-[11px] font-medium hover:bg-emerald-800 cursor-pointer"
                      >
                        <ImageIcon className="w-3 h-3" />
                        <span>Tải ảnh</span>
                      </button>
                      {safeBgUrl && (
                        <button
                          type="button"
                          onClick={() => patch({ backgroundImageUrl: '' })}
                          className="px-2 py-1 rounded-lg border border-[#DCD6CA] text-[11px] text-stone-600 hover:text-rose-700 cursor-pointer"
                        >
                          Giấy trơn
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 4 Category Pills */}
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'watercolor', label: 'Hoa sen & Thủy mặc' },
                        { id: 'heritage_art', label: 'Di sản Văn hóa' },
                        { id: 'seasonal', label: 'Bốn mùa & Lễ tiết' },
                        { id: 'heritage', label: 'Ảnh Từ đường' },
                      ] as Array<{ id: BgCategoryFilter; label: string }>
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setBgCategory(cat.id)}
                        className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          bgCategory === cat.id
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-[#FAF8F4] text-stone-700 border-[#E6E1D6] hover:bg-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {filteredBgPresets.map((bg) => {
                      const active = (homeConfig.backgroundImageUrl ?? '') === bg.url;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          data-testid={`bg-preset-${bg.id}`}
                          onClick={() =>
                            patch({
                              backgroundImageUrl: bg.url,
                              backgroundOpacity:
                                bg.url && bg.recommendedOpacity
                                  ? bg.recommendedOpacity
                                  : homeConfig.backgroundOpacity ?? 18,
                            })
                          }
                          className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                            active
                              ? 'border-emerald-900 bg-emerald-950/[0.06] ring-1 ring-emerald-900/20'
                              : 'border-[#E6E1D6] bg-[#FAF8F4] hover:bg-white'
                          }`}
                        >
                          <div className="h-14 rounded-lg overflow-hidden bg-[#EFECE4] border border-[#E6E1D6] flex items-center justify-center">
                            {bg.url ? (
                              <img
                                src={bg.url}
                                alt={bg.label}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-[10px] text-stone-400">Giấy trơn</span>
                            )}
                          </div>
                          <p className="text-[10.5px] font-medium text-stone-800 leading-tight line-clamp-2">
                            {bg.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Background Fine-Tuning Sliders */}
                  <div className="p-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4]/70 space-y-2.5">
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-medium text-stone-700">
                        <span>Độ hiện rõ tranh nền</span>
                        <span className="tabular-nums">{bgOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={bgOpacity}
                        onChange={(e) => patch({ backgroundOpacity: Number(e.target.value) })}
                        className="w-full accent-emerald-900"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-medium text-stone-700">
                        <span>Phủ sáng dịu giữa trang (giúp chữ rõ)</span>
                        <span className="tabular-nums">{bgScrim}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={90}
                        value={bgScrim}
                        onChange={(e) => patch({ backgroundScrim: Number(e.target.value) })}
                        className="w-full accent-emerald-900"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-medium text-stone-700">
                        <span>Làm mờ nền (dùng khi ảnh nhiều chi tiết)</span>
                        <span className="tabular-nums">{bgBlur}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        value={bgBlur}
                        onChange={(e) => patch({ backgroundBlur: Number(e.target.value) })}
                        className="w-full accent-emerald-900"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-medium text-stone-700">Canh dọc nền:</span>
                      <div className="flex gap-1">
                        {(
                          [
                            { id: 'top', label: 'Trên' },
                            { id: 'center', label: 'Giữa' },
                            { id: 'bottom', label: 'Dưới' },
                          ] as const
                        ).map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => patch({ backgroundPosition: pos.id })}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                              bgPosition === pos.id
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-700 border-[#DCD6CA]'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between gap-2 pt-1 border-t border-[#EFECE4] cursor-pointer">
                      <span className="text-[11.5px] text-stone-700">Phủ vân giấy dó cổ nhẹ</span>
                      <input
                        type="checkbox"
                        checked={Boolean(homeConfig.paperTexture)}
                        onChange={(e) => patch({ paperTexture: e.target.checked })}
                        className="w-4 h-4 accent-emerald-900"
                      />
                    </label>
                  </div>
                </section>

                {/* Part 2: Granular Card, Title & Border Opacity Studio (Replaces clunky page SVG borders) */}
                <section className="space-y-3 pt-3 border-t border-[#EFECE4]">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Độ mờ &amp; Viền từng khung trên Trang chủ
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Chỉnh độ trong suốt từng khung để chữ hòa tự nhiên vào tranh nền.
                    </p>
                  </div>

                  {/* Title Box Styling */}
                  <div className="p-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4]/70 space-y-2.5">
                    <span className="text-[11px] font-semibold text-stone-800 block">
                      Khối Tiêu đề Dòng họ
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'floating', label: 'Chữ nổi' },
                          { id: 'glass', label: 'Kính mờ' },
                          { id: 'framed', label: 'Có khung' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            patch({
                              titleBoxMode: m.id,
                              titleBoxOpacity:
                                m.id === 'floating'
                                  ? 0
                                  : m.id === 'glass'
                                    ? Math.max(35, titleBoxOpacity || 55)
                                    : Math.max(65, titleBoxOpacity || 82),
                            })
                          }
                          className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            titleBoxMode === m.id
                              ? 'bg-emerald-900 text-white border-emerald-900'
                              : 'bg-white text-stone-700 border-[#DCD6CA]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    {titleBoxMode !== 'floating' && (
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[11px] text-stone-700">
                          <span>Độ rõ nền khối tiêu đề</span>
                          <span className="tabular-nums">{titleBoxOpacity}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={95}
                          value={titleBoxOpacity}
                          onChange={(e) => patch({ titleBoxOpacity: Number(e.target.value) })}
                          className="w-full accent-emerald-900"
                        />
                      </label>
                    )}
                  </div>

                  {/* Search Box & Content Cards Opacity + Glass Blur */}
                  <div className="p-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4]/70 space-y-2.5">
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-medium text-stone-700">
                        <span>Độ rõ nền Ô tìm kiếm</span>
                        <span className="tabular-nums">{searchBoxOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={25}
                        max={100}
                        value={searchBoxOpacity}
                        onChange={(e) => patch({ searchBoxOpacity: Number(e.target.value) })}
                        className="w-full accent-emerald-900"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-medium text-stone-700">
                        <span>Độ rõ nền Các khung thẻ (Thống kê, Lối tắt, Trích dẫn)</span>
                        <span className="tabular-nums">{cardOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={cardOpacity}
                        onChange={(e) => patch({ cardOpacity: Number(e.target.value) })}
                        className="w-full accent-emerald-900"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-stone-700">Kính mờ sau thẻ:</span>
                      <div className="flex gap-1">
                        {(
                          [
                            { id: 'none', label: 'Tắt' },
                            { id: 'sm', label: 'Nhẹ' },
                            { id: 'md', label: 'Vừa' },
                          ] as const
                        ).map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => patch({ cardBlur: b.id })}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                              cardBlur === b.id
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-700 border-[#DCD6CA]'
                            }`}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#EFECE4] space-y-2">
                      <span className="text-[11px] font-semibold text-stone-800 block">
                        Đường viền các khung thẻ
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'none', label: 'Không viền' },
                            { id: 'hairline', label: 'Viền mảnh tinh tế' },
                            { id: 'double', label: 'Viền đôi cổ điển' },
                            { id: 'gold', label: 'Chỉ vàng di sản' },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => patch({ cardBorderStyle: st.id })}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                              cardBorderStyle === st.id
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-700 border-[#DCD6CA]'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>

                      {cardBorderStyle !== 'none' && (
                        <>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-stone-600">Màu viền:</span>
                            {BORDER_COLOR_SWATCHES.map((c) => {
                              const active =
                                cardBorderColor.toLowerCase() === c.hex.toLowerCase();
                              return (
                                <button
                                  key={c.hex}
                                  type="button"
                                  title={c.label}
                                  onClick={() => patch({ cardBorderColor: c.hex })}
                                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                                    active ? 'border-stone-950 scale-110' : 'border-white shadow-xs'
                                  }`}
                                  style={{ backgroundColor: c.hex }}
                                />
                              );
                            })}
                            <input
                              type="color"
                              title="Chọn màu viền tùy ý"
                              value={cardBorderColor}
                              onChange={(e) => patch({ cardBorderColor: e.target.value })}
                              className="w-6 h-6 rounded border border-[#DCD6CA] cursor-pointer"
                            />
                          </div>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px] text-stone-700">
                              <span>Độ đậm đường viền</span>
                              <span className="tabular-nums">{cardBorderOpacity}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={cardBorderOpacity}
                              onChange={(e) => patch({ cardBorderOpacity: Number(e.target.value) })}
                              className="w-full accent-emerald-900"
                            />
                          </label>
                        </>
                      )}
                    </div>
                  </div>
                </section>

                {/* Part 3: Featured Photo Strip Manager with Captions & Carousel/Grid */}
                <section className="space-y-2.5 pt-3 border-t border-[#EFECE4]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                        Dải ảnh nổi bật (tối đa 6 ảnh)
                      </h3>
                      <p className="text-[10.5px] text-stone-500">
                        Bật/tắt hiển thị tại tab Bố cục hoặc thêm ảnh ngay bên cạnh.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={(homeConfig.featuredImages?.length ?? 0) >= 6}
                      onClick={() => onOpenPhotoPicker('featured')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 text-white text-[11px] font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm ảnh</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-stone-600">Kiểu trình bày:</span>
                    {(
                      [
                        { id: 'carousel', label: 'Trượt ngang (Đẹp trên ĐT)' },
                        { id: 'grid', label: 'Lưới đều' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => patch({ featuredLayout: m.id })}
                        className={`flex-1 py-1 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          (homeConfig.featuredLayout ?? 'carousel') === m.id
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-[#FAF8F4] text-stone-700 border-[#E6E1D6]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {(homeConfig.featuredImages?.length ?? 0) > 0 && (
                    <div className="space-y-2">
                      {(homeConfig.featuredImages ?? []).map((img, idx) => (
                        <div
                          key={`${img.url}-${idx}`}
                          className="flex items-center gap-2 p-2 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4]"
                        >
                          <img
                            src={img.url}
                            alt={img.caption || `Ảnh ${idx + 1}`}
                            className="w-14 h-10 rounded-lg object-cover border border-[#DCD6CA] shrink-0"
                          />
                          <input
                            type="text"
                            value={img.caption ?? ''}
                            onChange={(e) => handleUpdateFeaturedCaption(idx, e.target.value)}
                            placeholder="Chú thích ảnh (tùy chọn)..."
                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[#DCD6CA] bg-white text-xs text-stone-800"
                          />
                          <button
                            type="button"
                            aria-label="Xóa ảnh nổi bật"
                            onClick={() => handleRemoveFeatured(img.url)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-stone-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* ============================================================
                TAB 4: SỰ KIỆN & ẢNH ĐẦU TRANG (DOODLE + FAMILY PHOTO FRAMING)
               ============================================================ */}
            {activeTab === 'event' && (
              <>
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Chủ đề Sự kiện &amp; Lễ tiết
                    </h3>
                  </div>

                  <label className="flex items-center gap-2 text-[11.5px] text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyEventBackdrop}
                      onChange={(e) => setApplyEventBackdrop(e.target.checked)}
                      className="w-3.5 h-3.5 accent-emerald-900"
                    />
                    <span>Tự đồng bộ tranh nền &amp; không khí khi chọn sự kiện</span>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    {Object.values(HOME_EVENT_PRESETS).map((preset) => {
                      const active = (homeConfig.eventPreset ?? 'default') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`event-preset-${preset.id}`}
                          onClick={() => handleApplyEventPreset(preset.id)}
                          className={`p-2 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-emerald-900 bg-emerald-950/[0.06] ring-1 ring-emerald-900/20'
                              : 'border-[#E6E1D6] bg-[#FAF8F4] hover:bg-white'
                          }`}
                        >
                          <div className="h-14 rounded-lg overflow-hidden bg-[#EFECE4] border border-[#E6E1D6] flex items-center justify-center">
                            {preset.doodleUrl ? (
                              <img
                                src={preset.doodleUrl}
                                alt={preset.label}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-[10.5px] text-stone-500 font-medium px-2 text-center">
                                {preset.id === 'custom' ? 'Tự tải ảnh riêng' : 'Huy hiệu chuẩn'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11.5px] font-semibold text-stone-900 truncate">
                              {preset.label}
                            </span>
                            {active && <Check className="w-3.5 h-3.5 text-emerald-900 shrink-0" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Family Photo Framing Studio */}
                <section className="space-y-3 pt-3 border-t border-[#EFECE4]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Ảnh đầu trang &amp; Căn chỉnh ảnh gia đình
                  </h3>

                  <div className="flex items-center gap-2.5">
                    {safeDoodleUrl ? (
                      <img
                        src={safeDoodleUrl}
                        alt="Xem trước ảnh đầu trang"
                        className="w-16 h-11 rounded-lg object-cover border border-[#DCD6CA] shrink-0"
                        style={{ objectPosition: `50% ${doodleFocalY}%` }}
                      />
                    ) : (
                      <div className="w-16 h-11 rounded-lg border border-dashed border-[#DCD6CA] bg-[#FAF8F4] flex items-center justify-center text-[10px] text-stone-400 shrink-0">
                        Huy hiệu
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenPhotoPicker('doodle')}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Chọn kho / Tải ảnh</span>
                    </button>
                    {safeDoodleUrl && (
                      <button
                        type="button"
                        onClick={() => patch({ eventPreset: 'custom', eventDoodleUrl: '' })}
                        className="px-2.5 min-h-[36px] rounded-lg border border-[#DCD6CA] text-xs text-stone-600 hover:text-rose-700 cursor-pointer"
                      >
                        Gỡ ảnh
                      </button>
                    )}
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-stone-600">
                      Chú thích bên dưới ảnh
                    </span>
                    <input
                      type="text"
                      value={homeConfig.eventDoodleTitle ?? ''}
                      onChange={(e) => patch({ eventDoodleTitle: e.target.value })}
                      placeholder="vd: Họp mặt Con cháu Dòng họ Đinh Xuân · Xuân 2026"
                      className="w-full min-h-[36px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                    />
                  </label>

                  {safeDoodleUrl && (
                    <div className="p-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4]/70 space-y-3">
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-stone-700 block">
                          Chế độ hiển thị ảnh (tránh cắt mặt người thân)
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => patch({ doodleFit: 'cover' })}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                              doodleFit === 'cover'
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-700 border-[#DCD6CA]'
                            }`}
                          >
                            Lấp đầy khung (Cover)
                          </button>
                          <button
                            type="button"
                            onClick={() => patch({ doodleFit: 'contain' })}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                              doodleFit === 'contain'
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-700 border-[#DCD6CA]'
                            }`}
                          >
                            Trọn ảnh (Không cắt)
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-stone-700 block">
                          Tỷ lệ khung ảnh
                        </span>
                        <div className="grid grid-cols-4 gap-1">
                          {(
                            [
                              { id: '21/9', label: '21:9' },
                              { id: '16/9', label: '16:9' },
                              { id: '4/3', label: '4:3' },
                              { id: 'auto', label: 'Tự do' },
                            ] as const
                          ).map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => patch({ doodleAspect: r.id })}
                              className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                                doodleAspect === r.id
                                  ? 'bg-emerald-900 text-white border-emerald-900'
                                  : 'bg-white text-stone-700 border-[#DCD6CA]'
                              }`}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {doodleFit === 'cover' && doodleAspect !== 'auto' && (
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[11px] font-medium text-stone-700">
                            <span>Căn vị trí dọc (tránh cắt đầu)</span>
                            <span className="tabular-nums">
                              {doodleFocalY <= 25
                                ? 'Ưu tiên trên'
                                : doodleFocalY >= 75
                                  ? 'Ưu tiên dưới'
                                  : `${doodleFocalY}%`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={doodleFocalY}
                            onChange={(e) => patch({ doodleFocalY: Number(e.target.value) })}
                            className="w-full accent-emerald-900"
                          />
                        </label>
                      )}

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-stone-700 block">
                          Kiểu viền ảnh sự kiện
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              { id: 'soft', label: 'Bo góc mềm' },
                              { id: 'gold', label: 'Viền chỉ vàng' },
                              { id: 'fade', label: 'Hòa mờ viền nền' },
                              { id: 'none', label: 'Trơn tối giản' },
                            ] as const
                          ).map((fr) => (
                            <button
                              key={fr.id}
                              type="button"
                              onClick={() => patch({ doodleFrameStyle: fr.id })}
                              className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                                doodleFrameStyle === fr.id
                                  ? 'bg-emerald-900 text-white border-emerald-900'
                                  : 'bg-white text-stone-700 border-[#DCD6CA]'
                              }`}
                            >
                              {fr.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* Auto-expiry & Subtle Festive Ambiance */}
                <section className="space-y-3 pt-3 border-t border-[#EFECE4]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Lịch tự kết thúc &amp; Không khí lễ hội
                  </h3>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-stone-700">
                        Tự ẩn sự kiện sau ngày (tùy chọn)
                      </span>
                      {homeConfig.eventEndDate && (
                        <button
                          type="button"
                          onClick={() => patch({ eventEndDate: '' })}
                          className="text-[11px] text-rose-700 hover:underline cursor-pointer"
                        >
                          Xóa ngày
                        </button>
                      )}
                    </div>
                    <input
                      type="date"
                      value={homeConfig.eventEndDate ?? ''}
                      onChange={(e) => patch({ eventEndDate: e.target.value })}
                      className="w-full min-h-[36px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900"
                    />
                    <p className="text-[10.5px] text-stone-500">
                      Qua ngày này, ảnh sự kiện &amp; Banner sẽ tự ẩn để Trang chủ trở về thanh lịch.
                    </p>
                  </label>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-stone-700 block">
                      Hiệu ứng không khí nhẹ (tôn trọng Giảm chuyển động)
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'none', label: 'Tắt' },
                          { id: 'petals', label: 'Hoa đào / mai' },
                          { id: 'lanterns', label: 'Đèn lồng ấm' },
                        ] as const
                      ).map((ef) => (
                        <button
                          key={ef.id}
                          type="button"
                          onClick={() => patch({ festiveEffect: ef.id })}
                          className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            festiveEffect === ef.id
                              ? 'bg-emerald-900 text-white border-emerald-900'
                              : 'bg-[#FAF8F4] text-stone-700 border-[#E6E1D6]'
                          }`}
                        >
                          {ef.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="px-4 py-3 border-t border-[#EFECE4] bg-[#FAF8F4] space-y-2 shrink-0 pb-safe">
            {saveNotice && (
              <p className="text-[11.5px] text-emerald-900 bg-emerald-950/[0.06] border border-emerald-900/15 rounded-lg px-2.5 py-1.5">
                {saveNotice}
              </p>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetHomeConfig();
                  onNotify('Đã khôi phục cấu hình Trang chủ mặc định.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DCD6CA] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mặc định</span>
              </button>
              <button
                type="button"
                disabled={savingCloud}
                onClick={onSaveCloudDefaults}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer shadow-xs"
              >
                <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{savingCloud ? 'Đang lưu...' : 'Lưu mặc định toàn họ'}</span>
              </button>
            </div>
          </div>
        </aside>
      )}
    </>
  );
};
