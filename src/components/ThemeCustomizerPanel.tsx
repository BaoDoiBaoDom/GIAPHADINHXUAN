import React, { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  BookCheck,
  Check,
  Frame,
  Image as ImageIcon,
  LayoutList,
  Palette,
  RotateCcw,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import {
  CHRONICLE_ACCENT_SWATCHES,
  CHRONICLE_ART_BACKGROUND_OPTIONS,
  CHRONICLE_BORDER_OPTIONS,
  CHRONICLE_CALLIGRAPHY_FONT_OPTIONS,
  CHRONICLE_CALLIGRAPHY_FONT_STACKS,
  CHRONICLE_FONT_PRESET_OPTIONS,
  CHRONICLE_FONT_SIZE_OPTIONS,
  CHRONICLE_FONT_STACKS,
  CHRONICLE_LINE_HEIGHT_OPTIONS,
  CHRONICLE_PAGE_NUMBER_STYLE_OPTIONS,
  CHRONICLE_PAGINATION_MODE_OPTIONS,
  CHRONICLE_PAPER_SWATCHES,
  CHRONICLE_THEME_PRESETS,
  CHRONICLE_TITLE_ALIGN_OPTIONS,
  CHRONICLE_TITLE_SCALE_OPTIONS,
  CHRONICLE_TOC_LAYOUT_OPTIONS,
  CHRONICLE_TOC_STYLE_OPTIONS,
  CHRONICLE_WATERMARK_OPTIONS,
} from '../constants/themePresets';
import type {
  ChronicleCalligraphyFontId,
  ChroniclePresetId,
  ChronicleThemeConfig,
} from '../types/chronicleTheme';
import { BorderCornerPreview } from './decorations/ChronicleBorderOverlay';
import { WatermarkMedallionArt } from './decorations/ChronicleWatermarkLayer';

export interface ThemeCustomizerPanelProps {
  open: boolean;
  theme: ChronicleThemeConfig;
  bookAppliedNotice: string | null;
  onClose: () => void;
  onApplyPreset: (presetId: Exclude<ChroniclePresetId, 'custom'>) => void;
  onUpdateTheme: (patch: Partial<ChronicleThemeConfig>) => void;
  onResetTheme: () => void;
  onApplyToWholeBook: () => void;
}

type CustomizerTab = 'palette' | 'ornaments' | 'typography' | 'layout';

const CUSTOMIZER_TABS: Array<{
  id: CustomizerTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'palette', label: 'Mẫu & Màu', icon: Palette },
  { id: 'ornaments', label: 'Khung & Nền', icon: Frame },
  { id: 'typography', label: 'Chữ & Thư pháp', icon: Type },
  { id: 'layout', label: 'Bố cục & Trang', icon: LayoutList },
];

export const ThemeCustomizerPanel: React.FC<ThemeCustomizerPanelProps> = ({
  open,
  theme,
  bookAppliedNotice,
  onClose,
  onApplyPreset,
  onUpdateTheme,
  onResetTheme,
  onApplyToWholeBook,
}) => {
  const [activeTab, setActiveTab] = useState<CustomizerTab>('palette');
  const [fontTarget, setFontTarget] = useState<'titleFont' | 'subheadingFont' | 'tocFont'>(
    'titleFont'
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const watermarkPercent = Math.round(theme.watermarkOpacity * 100);
  const watermarkScalePercent = Math.round(theme.watermarkScale * 100);
  const borderOpacityPercent = Math.round(theme.borderOpacity * 100);
  const borderThicknessPercent = Math.round(theme.borderThickness * 100);

  const headerBg = theme.syncChromeWithTheme ? theme.chromeBg : '#3D2618';
  const headerText = theme.syncChromeWithTheme ? theme.chromeText : '#FBF6EC';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-stretch sm:justify-end no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chronicle-customizer-title"
    >
      {/* Subtle backdrop so users see Live Preview on desktop while adjusting */}
      <button
        type="button"
        aria-label="Đóng bảng tùy chỉnh"
        onClick={onClose}
        className="fixed inset-0 bg-stone-950/35 sm:bg-stone-950/15 cursor-default"
      />

      {/* Responsive Container: Bottom Sheet on Mobile PWA, Right Slide-over Drawer on Desktop */}
      <aside className="relative z-10 w-full sm:max-w-[420px] max-h-[86vh] sm:max-h-none sm:h-full bg-[#FAF6EE] border-t sm:border-t-0 sm:border-l border-[#C9B38C] rounded-t-2xl sm:rounded-none sm:rounded-l-2xl shadow-2xl flex flex-col overflow-hidden animate-slide-up sm:animate-slide-in-right">
        {/* Mobile grabber bar */}
        <div
          className="sm:hidden flex justify-center pt-2 pb-1 shrink-0"
          style={{ backgroundColor: headerBg }}
        >
          <span
            className="w-10 h-1 rounded-full opacity-45"
            style={{ backgroundColor: headerText }}
            aria-hidden="true"
          />
        </div>

        {/* Drawer Header */}
        <div
          className="px-4 sm:px-5 py-3 border-b border-black/15 flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: headerBg, color: headerText }}
        >
          <div className="min-w-0">
            <h3
              id="chronicle-customizer-title"
              className="font-serif text-base sm:text-lg font-semibold leading-tight truncate"
            >
              Tùy chỉnh Sách Sử tộc
            </h3>
            <p className="text-[11px] opacity-80 mt-0.5 truncate">
              Xem trước trực tiếp · Tự động lưu trên thiết bị
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng tùy chỉnh"
            className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0"
            style={{ color: headerText }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4-Tab Navigation Strip (Compact, Zero-Wrap on Mobile & Desktop) */}
        <div
          role="tablist"
          aria-label="Nhóm tùy chỉnh sách sử tộc"
          className="grid grid-cols-4 gap-1 px-2.5 py-2 bg-[#EFE4CE] border-b border-[#D2BD97] shrink-0"
        >
          {CUSTOMIZER_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 px-1.5 py-2 rounded-lg text-[10.5px] sm:text-[11px] font-semibold leading-tight transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#8C1D18] text-[#FBF6EC] shadow-2xs'
                    : 'text-[#4E3929] hover:bg-[#FBF6EC]/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Active Tab Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {bookAppliedNotice && (
            <div
              role="status"
              className="rounded-lg border border-emerald-900/25 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-950 flex items-start gap-2"
            >
              <Check className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{bookAppliedNotice}</span>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 1: MẪU & MÀU                                              */}
          {/* ============================================================== */}
          {activeTab === 'palette' && (
            <>
              <section className="space-y-2.5">
                <div className="flex items-center gap-2 text-[#3D2618]">
                  <Sparkles className="w-4 h-4 text-[#8C1D18]" aria-hidden="true" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">
                    Phong cách mẫu có sẵn
                  </h4>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {CHRONICLE_THEME_PRESETS.map((preset) => {
                    const isActive = theme.presetId === preset.id;
                    const [bg, primary, accent, ink] = preset.swatches;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onApplyPreset(preset.id)}
                        aria-pressed={isActive}
                        className={`text-left rounded-xl p-2.5 border transition-colors cursor-pointer flex flex-col gap-2 ${
                          isActive
                            ? 'border-[#8C1D18] bg-[#FBF6EC] ring-2 ring-[#8C1D18]/20'
                            : 'border-[#D8C5A2] bg-white/85 hover:bg-[#FBF6EC]'
                        }`}
                      >
                        <div
                          className="w-full h-14 rounded-lg p-1.5 relative overflow-hidden flex flex-col justify-between"
                          style={{
                            backgroundColor: bg,
                            border: `1.5px solid ${accent}`,
                          }}
                        >
                          <div
                            className="h-full w-full rounded-[4px] px-2 py-1.5 flex flex-col justify-between"
                            style={{
                              border:
                                preset.config.borderStyle === 'thin-single'
                                  ? 'none'
                                  : `1px solid ${accent}88`,
                            }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className="h-1.5 w-12 rounded-full"
                                style={{ backgroundColor: primary }}
                              />
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: accent }}
                              />
                            </div>
                            <div className="space-y-1">
                              <span
                                className="block h-1 w-full rounded-full opacity-55"
                                style={{ backgroundColor: ink }}
                              />
                              <span
                                className="block h-1 w-4/5 rounded-full opacity-35"
                                style={{ backgroundColor: ink }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-bold text-[#2A190F] truncate">
                              {preset.subtitle}
                            </p>
                            {isActive && (
                              <Check
                                className="w-3.5 h-3.5 text-[#8C1D18] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-[#6D5442] truncate">{preset.name}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3 pt-4 border-t border-[#DFCFAF]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#3D2618]">
                  Giấy &amp; Chất liệu nền
                </h4>

                <div className="grid grid-cols-4 gap-2">
                  {CHRONICLE_PAPER_SWATCHES.map((paper) => {
                    const selected =
                      theme.backgroundColor.toLowerCase() === paper.backgroundColor.toLowerCase();
                    return (
                      <button
                        key={paper.id}
                        type="button"
                        onClick={() =>
                          onUpdateTheme({
                            backgroundColor: paper.backgroundColor,
                            surfaceTint: paper.surfaceTint,
                            textColor: paper.textColor,
                            mutedTextColor: paper.mutedTextColor,
                            tocBg: paper.tocBg,
                            backdropBg: paper.backdropBg,
                          })
                        }
                        className={`flex flex-col items-center gap-1 p-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          selected
                            ? 'border-[#8C1D18] bg-[#FBF6EC] text-[#8C1D18]'
                            : 'border-[#D8C5A2] bg-white/80 text-[#4E3929] hover:bg-white'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-full border border-stone-300 shadow-2xs"
                          style={{ backgroundColor: paper.backgroundColor }}
                        />
                        <span className="truncate w-full text-center">{paper.label}</span>
                      </button>
                    );
                  })}
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D8C5A2] bg-white/85 px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#2A190F]">
                      Vân giấy dó cổ (Paper Texture)
                    </p>
                    <p className="text-[11px] text-[#6D5442]">
                      Tạo độ sần sợi giấy tự nhiên trên nền sách
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={theme.paperTexture}
                    onChange={(e) => onUpdateTheme({ paperTexture: e.target.checked })}
                    className="w-4 h-4 accent-[#8C1D18] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D8C5A2] bg-white/85 px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#2A190F]">
                      Đồng bộ màu Tiêu đề &amp; Mục lục
                    </p>
                    <p className="text-[11px] text-[#6D5442]">
                      Áp tông màu phong cách lên toàn bộ khung sách
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={theme.syncChromeWithTheme}
                    onChange={(e) => onUpdateTheme({ syncChromeWithTheme: e.target.checked })}
                    className="w-4 h-4 accent-[#8C1D18] cursor-pointer"
                  />
                </label>
              </section>

              <section className="space-y-2.5 pt-4 border-t border-[#DFCFAF]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#3D2618]">
                  Bảng màu chủ đạo &amp; Khung viền
                </h4>
                <div className="grid grid-cols-1 gap-1.5">
                  {CHRONICLE_ACCENT_SWATCHES.map((swatch) => {
                    const selected =
                      theme.primaryColor.toLowerCase() === swatch.primaryColor.toLowerCase() &&
                      theme.borderColor.toLowerCase() === swatch.borderColor.toLowerCase();
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        onClick={() =>
                          onUpdateTheme({
                            primaryColor: swatch.primaryColor,
                            accentColor: swatch.accentColor,
                            borderColor: swatch.borderColor,
                            chromeBg: swatch.chromeBg,
                            chromeText: swatch.chromeText,
                          })
                        }
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                          selected
                            ? 'border-[#8C1D18] bg-[#FBF6EC] font-semibold text-[#2A190F]'
                            : 'border-[#D8C5A2] bg-white/80 text-[#4E3929] hover:bg-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="inline-flex items-center -space-x-1">
                            <span
                              className="w-4 h-4 rounded-full border border-white shadow-2xs"
                              style={{ backgroundColor: swatch.primaryColor }}
                            />
                            <span
                              className="w-4 h-4 rounded-full border border-white shadow-2xs"
                              style={{ backgroundColor: swatch.borderColor }}
                            />
                            <span
                              className="w-4 h-4 rounded-full border border-white shadow-2xs"
                              style={{ backgroundColor: swatch.chromeBg }}
                            />
                          </span>
                          <span>{swatch.label}</span>
                        </span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-[#8C1D18]" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <label className="flex flex-col gap-1 px-2 py-1.5 rounded-lg border border-[#D8C5A2] bg-white/85 text-[10.5px] font-medium text-[#4E3929]">
                    <span className="truncate">Chữ tiêu đề</span>
                    <div className="flex items-center justify-between gap-1">
                      <input
                        type="color"
                        aria-label="Chọn màu chữ tiêu đề"
                        value={theme.primaryColor}
                        onChange={(e) => onUpdateTheme({ primaryColor: e.target.value })}
                        className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-[9.5px] uppercase text-[#6D5442]">
                        {theme.primaryColor}
                      </span>
                    </div>
                  </label>
                  <label className="flex flex-col gap-1 px-2 py-1.5 rounded-lg border border-[#D8C5A2] bg-white/85 text-[10.5px] font-medium text-[#4E3929]">
                    <span className="truncate">Khung &amp; Nền</span>
                    <div className="flex items-center justify-between gap-1">
                      <input
                        type="color"
                        aria-label="Chọn màu khung viền và họa tiết"
                        value={theme.borderColor}
                        onChange={(e) =>
                          onUpdateTheme({
                            borderColor: e.target.value,
                            accentColor: e.target.value,
                          })
                        }
                        className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-[9.5px] uppercase text-[#6D5442]">
                        {theme.borderColor}
                      </span>
                    </div>
                  </label>
                  <label className="flex flex-col gap-1 px-2 py-1.5 rounded-lg border border-[#D8C5A2] bg-white/85 text-[10.5px] font-medium text-[#4E3929]">
                    <span className="truncate">Thanh đầu</span>
                    <div className="flex items-center justify-between gap-1">
                      <input
                        type="color"
                        aria-label="Chọn màu thanh tiêu đề đầu trang"
                        value={theme.chromeBg}
                        onChange={(e) => onUpdateTheme({ chromeBg: e.target.value })}
                        className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-[9.5px] uppercase text-[#6D5442]">
                        {theme.chromeBg}
                      </span>
                    </div>
                  </label>
                </div>
              </section>
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 2: KHUNG & NỀN CHÌM                                        */}
          {/* ============================================================== */}
          {activeTab === 'ornaments' && (
            <>
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-[#3D2618]">
                  <Frame className="w-4 h-4 text-[#8C1D18]" aria-hidden="true" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">
                    Khung họa tiết trang sách (7 mẫu)
                  </h4>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {CHRONICLE_BORDER_OPTIONS.map((opt) => {
                    const active = theme.borderStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateTheme({ borderStyle: opt.id })}
                        aria-pressed={active}
                        className={`text-left p-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-2 ${
                          active
                            ? 'border-[#8C1D18] bg-[#8C1D18] text-[#FBF6EC] shadow-xs'
                            : 'border-[#D8C5A2] bg-white/90 text-[#3D2618] hover:bg-[#FBF6EC]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="w-10 h-10 rounded-lg border shrink-0 flex items-center justify-center overflow-hidden p-0.5"
                          style={{
                            backgroundColor: active ? '#FDF8EB' : theme.backgroundColor,
                            borderColor: active ? 'rgba(255,255,255,0.35)' : '#E2D2B5',
                            color: active ? '#8B1E1E' : theme.borderColor,
                          }}
                        >
                          {opt.id === 'none' ? (
                            <span className="text-[10px] font-mono opacity-45">—</span>
                          ) : (
                            <BorderCornerPreview styleId={opt.id} className="w-full h-full" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold leading-snug truncate">
                            {opt.label}
                          </span>
                          <span
                            className={`block text-[10px] mt-0.5 leading-snug line-clamp-2 ${
                              active ? 'text-[#FBF6EC]/80' : 'text-[#6D5442]'
                            }`}
                          >
                            {opt.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {theme.borderStyle !== 'none' && (
                  <div className="rounded-xl border border-[#D8C5A2] bg-white/85 p-3 space-y-3">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-xs text-[#4E3929]">
                        <span>Độ dày &amp; cỡ hoa văn góc</span>
                        <span className="font-mono font-semibold tabular-nums text-[#8C1D18]">
                          {borderThicknessPercent}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.75}
                        max={1.6}
                        step={0.05}
                        value={theme.borderThickness}
                        onChange={(e) =>
                          onUpdateTheme({ borderThickness: Number(e.target.value) })
                        }
                        className="w-full accent-[#8C1D18] cursor-pointer"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-xs text-[#4E3929]">
                        <span>Độ đậm nhạt khung viền</span>
                        <span className="font-mono font-semibold tabular-nums text-[#8C1D18]">
                          {borderOpacityPercent}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={theme.borderOpacity}
                        onChange={(e) =>
                          onUpdateTheme({ borderOpacity: Number(e.target.value) })
                        }
                        className="w-full accent-[#8C1D18] cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </section>

              <section className="space-y-3 pt-4 border-t border-[#DFCFAF]">
                <div className="flex items-center gap-2 text-[#3D2618]">
                  <Sparkles className="w-4 h-4 text-[#8C1D18]" aria-hidden="true" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">
                    Họa tiết nền chìm (Watermark · 8 mẫu)
                  </h4>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {CHRONICLE_WATERMARK_OPTIONS.map((opt) => {
                    const active = theme.watermarkType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateTheme({ watermarkType: opt.id })}
                        aria-pressed={active}
                        className={`text-left p-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-2 ${
                          active
                            ? 'border-[#8C1D18] bg-[#8C1D18] text-[#FBF6EC] shadow-xs'
                            : 'border-[#D8C5A2] bg-white/90 text-[#3D2618] hover:bg-[#FBF6EC]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="w-10 h-10 rounded-full border shrink-0 flex items-center justify-center overflow-hidden p-0.5"
                          style={{
                            backgroundColor: active ? '#FDF8EB' : theme.backgroundColor,
                            borderColor: active ? 'rgba(255,255,255,0.35)' : '#E2D2B5',
                            color: active ? '#8B1E1E' : theme.accentColor,
                          }}
                        >
                          {opt.id === 'none' ? (
                            <span className="text-[10px] font-mono opacity-45">—</span>
                          ) : (
                            <WatermarkMedallionArt styleId={opt.id} className="w-full h-full" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold leading-snug truncate">
                            {opt.label}
                          </span>
                          <span
                            className={`block text-[10px] mt-0.5 leading-snug line-clamp-2 ${
                              active ? 'text-[#FBF6EC]/80' : 'text-[#6D5442]'
                            }`}
                          >
                            {opt.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {theme.watermarkType !== 'none' && (
                  <div className="rounded-xl border border-[#D8C5A2] bg-white/85 p-3 space-y-3">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-xs text-[#4E3929]">
                        <span>Độ mờ họa tiết (2% – 40%)</span>
                        <span className="font-mono font-semibold tabular-nums text-[#8C1D18]">
                          {watermarkPercent}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.02}
                        max={0.4}
                        step={0.01}
                        value={theme.watermarkOpacity}
                        onChange={(e) =>
                          onUpdateTheme({ watermarkOpacity: Number(e.target.value) })
                        }
                        className="w-full accent-[#8C1D18] cursor-pointer"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-xs text-[#4E3929]">
                        <span>Kích thước họa tiết giữa trang</span>
                        <span className="font-mono font-semibold tabular-nums text-[#8C1D18]">
                          {watermarkScalePercent}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.55}
                        max={1.5}
                        step={0.05}
                        value={theme.watermarkScale}
                        onChange={(e) =>
                          onUpdateTheme({ watermarkScale: Number(e.target.value) })
                        }
                        className="w-full accent-[#8C1D18] cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </section>

              <section className="space-y-3 pt-4 border-t border-[#DFCFAF]">
                <div className="flex items-center gap-2 text-[#3D2618]">
                  <ImageIcon className="w-4 h-4 text-[#8C1D18]" aria-hidden="true" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">
                    Tranh nền Thủy mặc (Hoa sen · Sơn thủy)
                  </h4>
                </div>
                <p className="text-[11px] text-[#6D5442] leading-snug">
                  Phủ tranh màu nước nghệ thuật nhẹ nhàng quanh lề trang sách; vùng chữ giữa trang tự động cân sáng rõ nét.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {CHRONICLE_ART_BACKGROUND_OPTIONS.map((art) => {
                    const active = (theme.backgroundArtUrl || '') === art.url;
                    return (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() =>
                          onUpdateTheme({
                            backgroundArtUrl: art.url,
                            backgroundArtOpacity: art.url
                              ? art.recommendedOpacity
                              : theme.backgroundArtOpacity,
                          })
                        }
                        aria-pressed={active}
                        className={`text-left p-1.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                          active
                            ? 'border-[#8C1D18] bg-[#8C1D18] text-[#FBF6EC] shadow-xs'
                            : 'border-[#D8C5A2] bg-white/90 text-[#3D2618] hover:bg-[#FBF6EC]'
                        }`}
                      >
                        <div className="h-12 w-full rounded-lg overflow-hidden border border-black/10 bg-[#F6EFE2] flex items-center justify-center">
                          {art.url ? (
                            <img
                              src={art.url}
                              alt={art.label}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[10px] font-medium text-[#6D5442]">
                              Giấy trơn
                            </span>
                          )}
                        </div>
                        <div className="px-0.5">
                          <span className="block text-[11px] font-semibold leading-tight line-clamp-1">
                            {art.label}
                          </span>
                          <span
                            className={`block text-[9.5px] mt-0.5 leading-snug line-clamp-1 ${
                              active ? 'text-[#FBF6EC]/80' : 'text-[#6D5442]'
                            }`}
                          >
                            {art.hint}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {theme.backgroundArtUrl && (
                  <div className="rounded-xl border border-[#D8C5A2] bg-white/85 p-3">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-xs text-[#4E3929]">
                        <span>Độ hiện rõ tranh nền thủy mặc</span>
                        <span className="font-mono font-semibold tabular-nums text-[#8C1D18]">
                          {Math.round((theme.backgroundArtOpacity ?? 0.24) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={0.55}
                        step={0.01}
                        value={theme.backgroundArtOpacity ?? 0.24}
                        onChange={(e) =>
                          onUpdateTheme({ backgroundArtOpacity: Number(e.target.value) })
                        }
                        className="w-full accent-[#8C1D18] cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </section>
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 3: CHỮ & THƯ PHÁP                                          */}
          {/* ============================================================== */}
          {activeTab === 'typography' && (
            <>
              <section className="space-y-2.5">
                <div className="flex items-center gap-2 text-[#3D2618]">
                  <Type className="w-4 h-4 text-[#8C1D18]" aria-hidden="true" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">
                    Bộ chữ tổng thể (Nội dung &amp; Tiêu đề)
                  </h4>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {CHRONICLE_FONT_PRESET_OPTIONS.map((opt) => {
                    const active = theme.fontPreset === opt.id;
                    const stack = CHRONICLE_FONT_STACKS[opt.id];
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateTheme({ fontPreset: opt.id })}
                        aria-pressed={active}
                        className={`text-left px-2.5 py-2 rounded-xl border transition-colors cursor-pointer space-y-0.5 ${
                          active
                            ? 'border-[#8C1D18] bg-[#FBF6EC] ring-2 ring-[#8C1D18]/15'
                            : 'border-[#D8C5A2] bg-white/85 hover:bg-white'
                        }`}
                      >
                        <span className="block text-[11.5px] font-bold text-[#2A190F] truncate">
                          {opt.label}
                        </span>
                        <p
                          className={`truncate leading-snug ${
                            stack.isCalligraphy ? 'text-[17px]' : 'text-[13.5px] font-semibold'
                          }`}
                          style={{
                            fontFamily: stack.heading,
                            color: active ? theme.primaryColor : '#3D2618',
                          }}
                        >
                          Đinh Xuân Tộc Phả
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Granular Vietnamese Calligraphy Selector for Title, Subheadings, and TOC */}
              <section className="space-y-2.5 pt-4 border-t border-[#DFCFAF]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#3D2618] min-w-0">
                    <Sparkles className="w-4 h-4 text-[#8C1D18] shrink-0" aria-hidden="true" />
                    <h4 className="text-xs font-bold uppercase tracking-wider truncate">
                      Font Thư pháp riêng từng mục
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const chosen = theme[fontTarget];
                      onUpdateTheme({
                        titleFont: chosen,
                        subheadingFont: chosen,
                        tocFont: chosen,
                      });
                    }}
                    className="text-[10.5px] font-semibold text-[#8C1D18] hover:underline shrink-0 cursor-pointer"
                  >
                    Áp cả 3 mục
                  </button>
                </div>

                {/* Target switcher: Tiêu đề chương · Tựa đề/Đề mục · Mục lục */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#EDE1CA] border border-[#D8C5A2]">
                  {(
                    [
                      { id: 'titleFont', label: 'Tiêu đề chính' },
                      { id: 'subheadingFont', label: 'Tựa đề · Mục' },
                      { id: 'tocFont', label: 'Mục lục' },
                    ] as const
                  ).map((target) => {
                    const active = fontTarget === target.id;
                    const hasCustom = theme[target.id] !== 'inherit';
                    return (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => setFontTarget(target.id)}
                        className={`py-1.5 px-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate flex items-center justify-center gap-1 ${
                          active
                            ? 'bg-[#8C1D18] text-[#FBF6EC] shadow-2xs'
                            : 'text-[#4E3929] hover:bg-[#FBF6EC]/70'
                        }`}
                      >
                        <span className="truncate">{target.label}</span>
                        {hasCustom && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              active ? 'bg-[#F6D365]' : 'bg-[#8C1D18]'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                  {CHRONICLE_CALLIGRAPHY_FONT_OPTIONS.map((opt) => {
                    const activeFontId = theme[fontTarget];
                    const active = activeFontId === opt.id;
                    const previewStack =
                      opt.id === 'inherit'
                        ? CHRONICLE_FONT_STACKS[theme.fontPreset].heading
                        : CHRONICLE_CALLIGRAPHY_FONT_STACKS[
                            opt.id as Exclude<ChronicleCalligraphyFontId, 'inherit'>
                          ].fontFamily;
                    const isCallig =
                      opt.id === 'inherit'
                        ? CHRONICLE_FONT_STACKS[theme.fontPreset].isCalligraphy
                        : CHRONICLE_CALLIGRAPHY_FONT_STACKS[
                            opt.id as Exclude<ChronicleCalligraphyFontId, 'inherit'>
                          ].isCalligraphy;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateTheme({ [fontTarget]: opt.id })}
                        aria-pressed={active}
                        className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer space-y-0.5 ${
                          active
                            ? 'border-[#8C1D18] bg-[#FBF6EC] ring-2 ring-[#8C1D18]/15'
                            : 'border-[#D8C5A2] bg-white/85 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-bold text-[#2A190F] truncate">
                            {opt.label}
                          </span>
                          <span className="text-[10px] text-[#6D5442] truncate">{opt.hint}</span>
                        </div>
                        <p
                          className={`truncate leading-snug ${
                            isCallig ? 'text-[20px]' : 'text-[14.5px] font-semibold'
                          }`}
                          style={{
                            fontFamily: previewStack,
                            color: active ? theme.primaryColor : '#3D2618',
                          }}
                        >
                          {fontTarget === 'tocFont'
                            ? 'Chương 01 · Lời Tựa & Khởi nguồn họ Đinh Xuân'
                            : fontTarget === 'subheadingFont'
                              ? '❖ Nguồn cội lưu truyền · Tộc ước & Gia phong'
                              : 'Lời Tựa · Đinh Xuân Tộc Phả'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3 pt-4 border-t border-[#DFCFAF]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#3D2618]">
                  Cỡ chữ, giãn dòng &amp; Tiêu đề chương
                </h4>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[#4E3929]">Cỡ chữ nội dung</span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#EDE1CA] border border-[#D8C5A2]">
                      {CHRONICLE_FONT_SIZE_OPTIONS.map((opt) => {
                        const active = theme.fontSize === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateTheme({ fontSize: opt.id })}
                            className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                              active
                                ? 'bg-[#FBF6EC] text-[#8C1D18] font-bold shadow-2xs'
                                : 'text-[#5B4433]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[#4E3929]">Giãn dòng</span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#EDE1CA] border border-[#D8C5A2]">
                      {CHRONICLE_LINE_HEIGHT_OPTIONS.map((opt) => {
                        const active = theme.lineHeight === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateTheme({ lineHeight: opt.id })}
                            className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                              active
                                ? 'bg-[#FBF6EC] text-[#8C1D18] font-bold shadow-2xs'
                                : 'text-[#5B4433]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[#4E3929]">Căn lề tiêu đề</span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#EDE1CA] border border-[#D8C5A2]">
                      {CHRONICLE_TITLE_ALIGN_OPTIONS.map((opt) => {
                        const active = theme.titleAlign === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateTheme({ titleAlign: opt.id })}
                            className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                              active
                                ? 'bg-[#FBF6EC] text-[#8C1D18] font-bold shadow-2xs'
                                : 'text-[#5B4433]'
                            }`}
                          >
                            {opt.id === 'center' ? (
                              <AlignCenter className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <AlignLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[#4E3929]">Cỡ tiêu đề</span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#EDE1CA] border border-[#D8C5A2]">
                      {CHRONICLE_TITLE_SCALE_OPTIONS.map((opt) => {
                        const active = theme.titleScale === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateTheme({ titleScale: opt.id })}
                            className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                              active
                                ? 'bg-[#FBF6EC] text-[#8C1D18] font-bold shadow-2xs'
                                : 'text-[#5B4433]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D8C5A2] bg-white/85 px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#2A190F]">
                      Chữ cái đầu chương cỡ lớn (Drop-cap)
                    </p>
                    <p className="text-[11px] text-[#6D5442]">
                      Tạo điểm nhấn trang trọng cho đoạn mở đầu
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={theme.showDropCap}
                    onChange={(e) => onUpdateTheme({ showDropCap: e.target.checked })}
                    className="w-4 h-4 accent-[#8C1D18] cursor-pointer"
                  />
                </label>
              </section>
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 4: BỐ CỤC, MỤC LỤC & PHÂN TRANG                           */}
          {/* ============================================================== */}
          {activeTab === 'layout' && (
            <>
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-[#3D2618]">
                  <LayoutList className="w-4 h-4 text-[#8C1D18]" aria-hidden="true" />
                  <h4 className="text-xs font-bold uppercase tracking-wider">
                    Tùy chỉnh Mục lục Sử tộc
                  </h4>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#4E3929]">Vị trí Mục lục</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CHRONICLE_TOC_LAYOUT_OPTIONS.map((opt) => {
                      const active = theme.tocLayout === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateTheme({ tocLayout: opt.id })}
                          className={`px-2 py-2 rounded-lg border text-center cursor-pointer ${
                            active
                              ? 'border-[#8C1D18] bg-[#8C1D18] text-[#FBF6EC] font-semibold'
                              : 'border-[#D8C5A2] bg-white/85 text-[#3D2618] hover:bg-[#FBF6EC]'
                          }`}
                        >
                          <span className="block text-xs leading-snug">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {theme.tocLayout !== 'hidden' && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[#4E3929]">
                      Kiểu trình bày danh sách chương
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {CHRONICLE_TOC_STYLE_OPTIONS.map((opt) => {
                        const active = theme.tocStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateTheme({ tocStyle: opt.id })}
                            className={`px-2 py-2 rounded-lg border text-center cursor-pointer ${
                              active
                                ? 'border-[#8C1D18] bg-[#FBF6EC] text-[#8C1D18] font-bold'
                                : 'border-[#D8C5A2] bg-white/85 text-[#3D2618] hover:bg-[#FBF6EC]'
                            }`}
                          >
                            <span className="block text-xs leading-snug">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D8C5A2] bg-white/85 px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#2A190F]">
                      Hiển thị số chương ở Mục lục
                    </p>
                    <p className="text-[11px] text-[#6D5442]">
                      Hiện nhãn &ldquo;Chương 01, Chương 02...&rdquo;
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={theme.showTocChapterNumbers}
                    onChange={(e) => onUpdateTheme({ showTocChapterNumbers: e.target.checked })}
                    className="w-4 h-4 accent-[#8C1D18] cursor-pointer"
                  />
                </label>
              </section>

              <section className="space-y-3 pt-4 border-t border-[#DFCFAF]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#3D2618]">
                  Phân trang &amp; Đánh số tờ sách
                </h4>

                <div className="grid grid-cols-2 gap-2">
                  {CHRONICLE_PAGINATION_MODE_OPTIONS.map((opt) => {
                    const active = theme.paginationMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateTheme({ paginationMode: opt.id })}
                        className={`text-left px-3 py-2 rounded-lg border cursor-pointer ${
                          active
                            ? 'border-[#8C1D18] bg-[#8C1D18] text-[#FBF6EC]'
                            : 'border-[#D8C5A2] bg-white/85 text-[#3D2618] hover:bg-[#FBF6EC]'
                        }`}
                      >
                        <span className="block text-xs font-semibold">{opt.label}</span>
                        <span
                          className={`block text-[10.5px] mt-0.5 ${
                            active ? 'text-[#FBF6EC]/80' : 'text-[#6D5442]'
                          }`}
                        >
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#4E3929]">Kiểu đánh số trang</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CHRONICLE_PAGE_NUMBER_STYLE_OPTIONS.map((opt) => {
                      const active = theme.pageNumberStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateTheme({ pageNumberStyle: opt.id })}
                          className={`px-2 py-2 rounded-lg border text-center cursor-pointer ${
                            active
                              ? 'border-[#8C1D18] bg-[#FBF6EC] text-[#8C1D18] font-bold'
                              : 'border-[#D8C5A2] bg-white/85 text-[#3D2618] hover:bg-[#FBF6EC]'
                          }`}
                        >
                          <span className="block text-xs leading-snug">{opt.label}</span>
                          <span className="block text-[10px] text-[#6D5442] font-normal mt-0.5 truncate">
                            {opt.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D8C5A2] bg-white/85 px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#2A190F]">
                      Hiển thị số trang cuối tờ sách
                    </p>
                    <p className="text-[11px] text-[#6D5442]">
                      Hiện chỉ mục trang tinh tế ở chân trang đọc &amp; bản in
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={theme.showPageFooterNumber}
                    onChange={(e) => onUpdateTheme({ showPageFooterNumber: e.target.checked })}
                    className="w-4 h-4 accent-[#8C1D18] cursor-pointer"
                  />
                </label>
              </section>

              <section className="space-y-2.5 pt-4 border-t border-[#DFCFAF]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#3D2618]">
                  Thành phần đầu chương
                </h4>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D8C5A2] bg-white/85 px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#2A190F]">
                      Ảnh minh họa đầu chương
                    </p>
                    <p className="text-[11px] text-[#6D5442]">
                      Tắt để tập trung hoàn toàn vào văn bản gia phả
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={theme.showCoverBanner}
                    onChange={(e) => onUpdateTheme({ showCoverBanner: e.target.checked })}
                    className="w-4 h-4 accent-[#8C1D18] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D8C5A2] bg-white/85 px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-[#2A190F]">
                      Ấn triện số chương (Triện đỏ)
                    </p>
                    <p className="text-[11px] text-[#6D5442]">
                      Dấu ấn truyền thống ở đầu mỗi chương sử tộc
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={theme.showSealMark}
                    onChange={(e) => onUpdateTheme({ showSealMark: e.target.checked })}
                    className="w-4 h-4 accent-[#8C1D18] cursor-pointer"
                  />
                </label>
              </section>
            </>
          )}
        </div>

        {/* Sticky Footer Quick Actions */}
        <div className="px-4 sm:px-5 py-3 bg-[#EFE4CE] border-t border-[#C9B38C] flex items-center gap-2 shrink-0 pb-safe">
          <button
            type="button"
            onClick={onResetTheme}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#C9B38C] bg-[#FBF6EC] text-xs font-semibold text-[#4E3929] hover:bg-white cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mặc định</span>
          </button>
          <button
            type="button"
            onClick={onApplyToWholeBook}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#8C1D18] text-[#FBF6EC] text-xs font-semibold hover:bg-[#741612] cursor-pointer shadow-2xs"
          >
            <BookCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Áp dụng toàn bộ sách</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
