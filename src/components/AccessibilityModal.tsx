import React from 'react';
import { Eye, RotateCcw, Sparkles, Type, X } from 'lucide-react';

export type A11yFontSize = 'normal' | 'large' | 'xlarge' | 'xxlarge';
export type A11yContrastMode = 'paper' | 'high' | 'warm' | 'dark';

export interface A11yConfig {
  fontSize: A11yFontSize;
  highContrast: boolean;
  contrastMode?: A11yContrastMode;
  autoDarkMode?: boolean;
  boldText?: boolean;
  relaxedSpacing?: boolean;
  readableFont?: boolean;
  reducedMotion?: boolean;
}

export const DEFAULT_A11Y_CONFIG: A11yConfig = {
  fontSize: 'normal',
  highContrast: false,
  contrastMode: 'paper',
  autoDarkMode: true,
  boldText: false,
  relaxedSpacing: false,
  readableFont: false,
  reducedMotion: false,
};

export function normalizeA11yConfig(raw?: Partial<A11yConfig> | null): A11yConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_A11Y_CONFIG };
  const validSizes: A11yFontSize[] = ['normal', 'large', 'xlarge', 'xxlarge'];
  const fontSize: A11yFontSize = validSizes.includes(raw.fontSize as A11yFontSize)
    ? (raw.fontSize as A11yFontSize)
    : 'normal';
  const contrastMode: A11yContrastMode =
    raw.contrastMode === 'high' ||
    raw.contrastMode === 'warm' ||
    raw.contrastMode === 'dark' ||
    raw.contrastMode === 'paper'
      ? raw.contrastMode
      : raw.highContrast
        ? 'high'
        : 'paper';

  return {
    fontSize,
    highContrast: contrastMode === 'high',
    contrastMode,
    autoDarkMode: raw.autoDarkMode === undefined ? true : Boolean(raw.autoDarkMode),
    boldText: Boolean(raw.boldText),
    relaxedSpacing: Boolean(raw.relaxedSpacing),
    readableFont: Boolean(raw.readableFont),
    reducedMotion: Boolean(raw.reducedMotion),
  };
}

export function isA11yModified(config: A11yConfig): boolean {
  const norm = normalizeA11yConfig(config);
  return (
    norm.fontSize !== 'normal' ||
    norm.contrastMode !== 'paper' ||
    norm.autoDarkMode === false ||
    Boolean(norm.boldText) ||
    Boolean(norm.relaxedSpacing) ||
    Boolean(norm.readableFont) ||
    Boolean(norm.reducedMotion)
  );
}

interface AccessibilityModalProps {
  config: A11yConfig;
  onChange: (next: A11yConfig) => void;
  onClose: () => void;
}

const FONT_SIZE_OPTIONS: Array<{
  id: A11yFontSize;
  label: string;
  percent: string;
  samplePx: number;
}> = [
  { id: 'normal', label: 'Tiêu chuẩn', percent: '100%', samplePx: 14 },
  { id: 'large', label: 'Chữ lớn', percent: '115%', samplePx: 16 },
  { id: 'xlarge', label: 'Rất lớn', percent: '130%', samplePx: 18 },
  { id: 'xxlarge', label: 'Cỡ đại', percent: '145%', samplePx: 20 },
];

const CONTRAST_OPTIONS: Array<{
  id: A11yContrastMode;
  label: string;
  desc: string;
  swatchBg: string;
  swatchText: string;
  swatchBorder: string;
}> = [
  {
    id: 'paper',
    label: 'Giấy Dó',
    desc: 'Sáng dịu truyền thống',
    swatchBg: '#FAF8F4',
    swatchText: '#1C1917',
    swatchBorder: '#CFC8B9',
  },
  {
    id: 'high',
    label: 'Tương phản cao',
    desc: 'Nền trắng, chữ đen đậm',
    swatchBg: '#FFFFFF',
    swatchText: '#09090B',
    swatchBorder: '#3F3F46',
  },
  {
    id: 'warm',
    label: 'Dịu mắt ấm',
    desc: 'Giảm chói giấy ngà',
    swatchBg: '#F4EBDA',
    swatchText: '#231A10',
    swatchBorder: '#C7B293',
  },
  {
    id: 'dark',
    label: 'Tối rõ nét',
    desc: 'Nền than, chữ trắng sáng',
    swatchBg: '#1C1B18',
    swatchText: '#FAF7F0',
    swatchBorder: '#5A5449',
  },
];

export const AccessibilityModal: React.FC<AccessibilityModalProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const norm = normalizeA11yConfig(config);
  const contrastMode = norm.contrastMode ?? 'paper';
  const browserPrefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const effectivePreviewContrast: A11yContrastMode =
    contrastMode === 'paper' && norm.autoDarkMode !== false && browserPrefersDark
      ? 'dark'
      : contrastMode;

  const patchConfig = (patch: Partial<A11yConfig>) => {
    const next = normalizeA11yConfig({ ...norm, ...patch });
    onChange(next);
  };

  const previewScale =
    norm.fontSize === 'xxlarge'
      ? 1.4
      : norm.fontSize === 'xlarge'
        ? 1.26
        : norm.fontSize === 'large'
          ? 1.14
          : 1;

  const previewPalette =
    effectivePreviewContrast === 'dark'
      ? {
          bg: '#1D1B18',
          border: '#5A5449',
          title: '#6EE7B7',
          body: '#FAF7F0',
          meta: '#D6CFC2',
          badgeBg: '#065F46',
          badgeText: '#ECFDF5',
        }
      : effectivePreviewContrast === 'high'
        ? {
            bg: '#FFFFFF',
            border: '#3F3F46',
            title: '#09090B',
            body: '#18181B',
            meta: '#27272A',
            badgeBg: '#022C22',
            badgeText: '#FFFFFF',
          }
        : effectivePreviewContrast === 'warm'
          ? {
              bg: '#FBF5E6',
              border: '#C7B293',
              title: '#231A10',
              body: '#35271A',
              meta: '#5E4934',
              badgeBg: '#6B3E1D',
              badgeText: '#FFFBF2',
            }
          : {
              bg: '#FAF8F4',
              border: '#CFC8B9',
              title: '#064E3B',
              body: '#1C1917',
              meta: '#44403C',
              badgeBg: '#065039',
              badgeText: '#FFFFFF',
            };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="a11y-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="a11y-chrome-clamp w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-[#E6E1D6] shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#EFECE4] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="a11y-modal-title"
              className="font-serif text-lg sm:text-xl font-bold text-stone-900 flex items-center gap-2"
            >
              <Type className="w-5 h-5 text-emerald-900 shrink-0" aria-hidden="true" />
              <span>Cỡ chữ &amp; Trợ năng hiển thị</span>
            </h2>
            <p className="text-xs text-stone-500 mt-0.5 leading-snug">
              Tùy chỉnh rõ rệt cho các bậc cao niên và màn hình điện thoại — tự động chống vỡ khung
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt cỡ chữ"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Quick One-Tap Senior Preset */}
          <div className="rounded-xl border border-emerald-900/20 bg-emerald-50/70 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
                <span>Chế độ đọc cho Cao niên</span>
              </p>
              <p className="text-[11px] text-emerald-900/80 mt-0.5">
                Bật nhanh chữ Rất lớn (130%) + Tương phản cao + Chữ đậm + Giãn dòng thoáng
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                patchConfig({
                  fontSize: 'xlarge',
                  contrastMode: 'high',
                  highContrast: true,
                  boldText: true,
                  relaxedSpacing: true,
                  readableFont: true,
                })
              }
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 shrink-0 cursor-pointer"
            >
              Áp dụng nhanh
            </button>
          </div>

          {/* 1. Font Size Scale (4 Clear Levels) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-stone-800 uppercase tracking-wide">
                1. Kích thước chữ toàn ứng dụng
              </p>
              <span className="font-mono text-xs font-semibold text-emerald-900">
                {FONT_SIZE_OPTIONS.find((o) => o.id === norm.fontSize)?.percent}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FONT_SIZE_OPTIONS.map((item) => {
                const active = norm.fontSize === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`a11y-font-${item.id}`}
                    onClick={() => patchConfig({ fontSize: item.id })}
                    className={`min-h-[64px] px-2.5 py-2 rounded-xl border text-center flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-900 text-white border-emerald-900 shadow-xs'
                        : 'bg-[#FAF8F4] text-stone-800 border-[#D8D1C4] hover:bg-stone-100'
                    }`}
                  >
                    <span
                      style={{ fontSize: `${item.samplePx}px`, lineHeight: 1.15 }}
                      className="font-bold"
                    >
                      Aa
                    </span>
                    <span className="text-[11px] font-semibold leading-tight">{item.label}</span>
                    <span
                      className={`font-mono text-[10px] ${
                        active ? 'text-emerald-100' : 'text-stone-500'
                      }`}
                    >
                      {item.percent}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Contrast & Background Theme */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-stone-800 uppercase tracking-wide flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
              <span>2. Nền hiển thị &amp; Độ tương phản</span>
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CONTRAST_OPTIONS.map((item) => {
                const active = effectivePreviewContrast === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`a11y-contrast-${item.id}`}
                    onClick={() =>
                      patchConfig({
                        contrastMode: item.id,
                        highContrast: item.id === 'high',
                        // Explicit pick of Giấy Dó while browser is dark switches cleanly to light paper
                        ...(item.id === 'paper' && browserPrefersDark ? { autoDarkMode: false } : {}),
                      })
                    }
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                      active
                        ? 'border-emerald-900 ring-2 ring-emerald-900/25 bg-emerald-50/40'
                        : 'border-[#DDD6C8] bg-white hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <span
                      style={{
                        backgroundColor: item.swatchBg,
                        color: item.swatchText,
                        borderColor: item.swatchBorder,
                      }}
                      className="w-full h-7 rounded-md border flex items-center justify-center text-xs font-bold"
                    >
                      Đinh Xuân
                    </span>
                    <span className="text-xs font-semibold text-stone-900 leading-tight">
                      {item.label}
                    </span>
                    <span className="text-[10.5px] text-stone-600 leading-snug">{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Ergonomic Reading Toggles */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-stone-800 uppercase tracking-wide">
              3. Tinh chỉnh độ rõ nét &amp; Giãn dòng
            </p>
            <div className="rounded-xl border border-[#E7E2D8] divide-y divide-[#EFECE4] bg-[#FAF8F4]/50">
              {(
                [
                  {
                    key: 'autoDarkMode' as const,
                    title: 'Tự động cân tương phản theo Chế độ Tối trình duyệt',
                    desc: browserPrefersDark
                      ? 'Trình duyệt đang bật nền tối — tự động dùng bảng màu tối chữ trắng rõ nét thay vì bị tối mờ'
                      : 'Khi điện thoại hoặc máy tính bật chế độ tối, tự động cân chỉnh chữ sáng rõ dễ đọc',
                  },
                  {
                    key: 'boldText' as const,
                    title: 'Tăng độ đậm chữ',
                    desc: 'Làm nét chữ dày và chắc hơn trên cả tiêu đề lẫn bảng danh bạ',
                  },
                  {
                    key: 'relaxedSpacing' as const,
                    title: 'Giãn dòng & khoảng cách thoáng',
                    desc: 'Tăng khoảng trống giữa các dòng văn bản, tránh dính chữ khi đọc dài',
                  },
                  {
                    key: 'readableFont' as const,
                    title: 'Ưu tiên phông chữ không chân rõ nét',
                    desc: 'Chuyển chữ có chân sang nét thẳng đều dễ nhìn trên màn hình nhỏ',
                  },
                  {
                    key: 'reducedMotion' as const,
                    title: 'Giảm hiệu ứng chuyển động',
                    desc: 'Tắt hiệu ứng trượt, mờ dần để thao tác nhanh và đỡ mỏi mắt',
                  },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-white/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900">{opt.title}</p>
                    <p className="text-[11px] text-stone-600 leading-snug mt-0.5">{opt.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(norm[opt.key])}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      if (opt.key === 'autoDarkMode' && checked && contrastMode === 'dark') {
                        patchConfig({ autoDarkMode: true, contrastMode: 'paper' });
                      } else {
                        patchConfig({ [opt.key]: checked });
                      }
                    }}
                    className="w-5 h-5 accent-emerald-900 shrink-0 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* 4. Live Preview Card */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-stone-800 uppercase tracking-wide">
              Xem trước thực tế
            </p>
            <div
              style={{
                backgroundColor: previewPalette.bg,
                borderColor: previewPalette.border,
                fontFamily: norm.readableFont ? 'var(--font-sans)' : undefined,
                lineHeight: norm.relaxedSpacing ? 1.72 : 1.48,
                letterSpacing: norm.relaxedSpacing ? '0.018em' : undefined,
              }}
              className="rounded-xl border-2 p-3.5 space-y-2 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  style={{
                    color: previewPalette.title,
                    fontSize: `${Math.round(16 * previewScale)}px`,
                    fontWeight: norm.boldText ? 800 : 700,
                    fontFamily: norm.readableFont ? 'var(--font-sans)' : 'var(--font-serif)',
                  }}
                >
                  Đinh Xuân Long · Đời 13
                </p>
                <span
                  style={{
                    backgroundColor: previewPalette.badgeBg,
                    color: previewPalette.badgeText,
                    fontSize: `${Math.round(11 * Math.min(previewScale, 1.25))}px`,
                  }}
                  className="px-2 py-0.5 rounded-full font-semibold"
                >
                  Còn sống
                </span>
              </div>
              <p
                style={{
                  color: previewPalette.body,
                  fontSize: `${Math.round(13.5 * previewScale)}px`,
                  fontWeight: norm.boldText ? 600 : 400,
                }}
              >
                Quê quán: Nghệ An · Chi 2. Con cháu lưu giữ gia phả, kính nhớ tổ tiên và gắn kết dòng họ.
              </p>
              <p
                style={{
                  color: previewPalette.meta,
                  fontSize: `${Math.round(11.5 * previewScale)}px`,
                  fontWeight: norm.boldText ? 600 : 500,
                }}
              >
                Ngày sinh: 1954 · Thanh công cụ trên cùng và dưới đáy luôn giữ gọn, không che nội dung.
              </p>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#EFECE4] bg-[#FAF8F4] flex items-center justify-between gap-3 shrink-0 pb-safe">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_A11Y_CONFIG })}
            className="min-h-[40px] px-3 rounded-xl border border-[#D8D1C4] bg-white text-xs font-semibold text-amber-900 hover:bg-amber-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Đặt lại mặc định</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 rounded-xl bg-emerald-900 text-white text-sm font-semibold hover:bg-emerald-800 cursor-pointer"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );
};
