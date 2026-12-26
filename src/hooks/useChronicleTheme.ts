import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CHRONICLE_BORDER_OPTIONS,
  CHRONICLE_CALLIGRAPHY_FONT_OPTIONS,
  CHRONICLE_CALLIGRAPHY_FONT_STACKS,
  CHRONICLE_FONT_PRESET_OPTIONS,
  CHRONICLE_FONT_SIZE_OPTIONS,
  CHRONICLE_FONT_STACKS,
  CHRONICLE_LINE_HEIGHT_OPTIONS,
  CHRONICLE_PAGE_NUMBER_STYLE_OPTIONS,
  CHRONICLE_PAGINATION_MODE_OPTIONS,
  CHRONICLE_THEME_PRESETS,
  CHRONICLE_THEME_STORAGE_KEY,
  CHRONICLE_TITLE_ALIGN_OPTIONS,
  CHRONICLE_TITLE_SCALE_OPTIONS,
  CHRONICLE_TOC_LAYOUT_OPTIONS,
  CHRONICLE_TOC_STYLE_OPTIONS,
  CHRONICLE_WATERMARK_OPTIONS,
  DEFAULT_CHRONICLE_THEME,
  getPresetById,
} from '../constants/themePresets';
import type {
  ChronicleBorderStyle,
  ChronicleCalligraphyFontId,
  ChronicleFontPreset,
  ChronicleFontSize,
  ChronicleLineHeight,
  ChroniclePageNumberStyle,
  ChroniclePaginationMode,
  ChroniclePresetId,
  ChronicleThemeConfig,
  ChronicleTitleAlign,
  ChronicleTitleScale,
  ChronicleTocLayout,
  ChronicleTocStyle,
  ChronicleWatermarkType,
} from '../types/chronicleTheme';

const VALID_PRESETS = new Set<ChroniclePresetId>([
  ...CHRONICLE_THEME_PRESETS.map((p) => p.id),
  'custom',
]);
const VALID_BORDERS = new Set<ChronicleBorderStyle>(CHRONICLE_BORDER_OPTIONS.map((o) => o.id));
const VALID_WATERMARKS = new Set<ChronicleWatermarkType>(
  CHRONICLE_WATERMARK_OPTIONS.map((o) => o.id)
);
const VALID_FONTS = new Set<ChronicleFontPreset>(CHRONICLE_FONT_PRESET_OPTIONS.map((o) => o.id));
const VALID_CALLIGRAPHY_FONTS = new Set<ChronicleCalligraphyFontId>(
  CHRONICLE_CALLIGRAPHY_FONT_OPTIONS.map((o) => o.id)
);
const VALID_SIZES = new Set<ChronicleFontSize>(CHRONICLE_FONT_SIZE_OPTIONS.map((o) => o.id));
const VALID_LINE_HEIGHTS = new Set<ChronicleLineHeight>(
  CHRONICLE_LINE_HEIGHT_OPTIONS.map((o) => o.id)
);
const VALID_TOC_LAYOUTS = new Set<ChronicleTocLayout>(
  CHRONICLE_TOC_LAYOUT_OPTIONS.map((o) => o.id)
);
const VALID_TOC_STYLES = new Set<ChronicleTocStyle>(
  CHRONICLE_TOC_STYLE_OPTIONS.map((o) => o.id)
);
const VALID_TITLE_ALIGNS = new Set<ChronicleTitleAlign>(
  CHRONICLE_TITLE_ALIGN_OPTIONS.map((o) => o.id)
);
const VALID_TITLE_SCALES = new Set<ChronicleTitleScale>(
  CHRONICLE_TITLE_SCALE_OPTIONS.map((o) => o.id)
);
const VALID_PAGINATION_MODES = new Set<ChroniclePaginationMode>(
  CHRONICLE_PAGINATION_MODE_OPTIONS.map((o) => o.id)
);
const VALID_PAGE_NUMBER_STYLES = new Set<ChroniclePageNumberStyle>(
  CHRONICLE_PAGE_NUMBER_STYLE_OPTIONS.map((o) => o.id)
);

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function pickHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val.trim()) ? val.trim() : fallback;
}

function pickBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function pickEnum<T extends string>(val: unknown, valid: Set<T>, fallback: T): T {
  return typeof val === 'string' && valid.has(val as T) ? (val as T) : fallback;
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

function pickSafeBackgroundArtUrl(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/images/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  return fallback;
}

const LEGACY_BORDER_STYLE_MAP: Record<string, ChronicleBorderStyle> = {
  'simple-thin': 'thin-single',
  'double-classic': 'woodblock-notched',
  'meander-fret': 'meander-seal',
  'lotus-corners': 'lotus-four-seasons',
  'ink-bamboo': 'ink-bamboo-plum',
};

const LEGACY_WATERMARK_TYPE_MAP: Record<string, ChronicleWatermarkType> = {
  lotus: 'vietnam-lotus',
  crane: 'cranes-pine',
  'tho-character': 'longevity-five-bats',
  'five-clouds': 'ly-tran-clouds',
  'bamboo-forest': 'bamboo-grove',
};

function normalizeBorderStyle(
  raw: unknown,
  fallback: ChronicleBorderStyle
): ChronicleBorderStyle {
  if (typeof raw === 'string' && raw in LEGACY_BORDER_STYLE_MAP) {
    return LEGACY_BORDER_STYLE_MAP[raw];
  }
  return pickEnum(raw, VALID_BORDERS, fallback);
}

function normalizeWatermarkType(
  raw: unknown,
  fallback: ChronicleWatermarkType
): ChronicleWatermarkType {
  if (typeof raw === 'string' && raw in LEGACY_WATERMARK_TYPE_MAP) {
    return LEGACY_WATERMARK_TYPE_MAP[raw];
  }
  return pickEnum(raw, VALID_WATERMARKS, fallback);
}

function normalizeFontPreset(raw: unknown): ChronicleFontPreset {
  // Backward-compatible migration from earlier 'calligraphy-heading' value
  if (raw === 'calligraphy-heading') return 'calligraphy-charm';
  return pickEnum(raw, VALID_FONTS, DEFAULT_CHRONICLE_THEME.fontPreset);
}

/**
 * Validates and normalizes untrusted theme data loaded from localStorage.
 */
export function sanitizeChronicleThemeConfig(raw: unknown): ChronicleThemeConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CHRONICLE_THEME };
  }
  const obj = raw as Record<string, unknown>;
  const presetId: ChroniclePresetId =
    typeof obj.presetId === 'string' && VALID_PRESETS.has(obj.presetId as ChroniclePresetId)
      ? (obj.presetId as ChroniclePresetId)
      : 'custom';

  const base =
    presetId !== 'custom' ? getPresetById(presetId).config : DEFAULT_CHRONICLE_THEME;

  return {
    presetId,
    backgroundColor: pickHex(obj.backgroundColor, base.backgroundColor),
    surfaceTint: pickHex(obj.surfaceTint, base.surfaceTint),
    textColor: pickHex(obj.textColor, base.textColor),
    mutedTextColor: pickHex(obj.mutedTextColor, base.mutedTextColor),
    primaryColor: pickHex(obj.primaryColor, base.primaryColor),
    accentColor: pickHex(obj.accentColor, base.accentColor),
    borderColor: pickHex(obj.borderColor, base.borderColor),
    chromeBg: pickHex(obj.chromeBg, base.chromeBg),
    chromeText: pickHex(obj.chromeText, base.chromeText),
    tocBg: pickHex(obj.tocBg, base.tocBg),
    backdropBg: pickHex(obj.backdropBg, base.backdropBg),
    paperTexture: pickBool(obj.paperTexture, base.paperTexture),
    syncChromeWithTheme: pickBool(obj.syncChromeWithTheme, base.syncChromeWithTheme),
    borderStyle: normalizeBorderStyle(obj.borderStyle, base.borderStyle),
    borderThickness: clampNumber(obj.borderThickness, 0.75, 1.6, base.borderThickness),
    borderOpacity: clampNumber(obj.borderOpacity, 0.15, 1, base.borderOpacity),
    watermarkType: normalizeWatermarkType(obj.watermarkType, base.watermarkType),
    watermarkOpacity: clampNumber(obj.watermarkOpacity, 0.02, 0.4, base.watermarkOpacity),
    watermarkScale: clampNumber(obj.watermarkScale, 0.55, 1.5, base.watermarkScale),
    backgroundArtUrl: pickSafeBackgroundArtUrl(obj.backgroundArtUrl, base.backgroundArtUrl),
    backgroundArtOpacity: clampNumber(
      obj.backgroundArtOpacity,
      0.05,
      0.55,
      base.backgroundArtOpacity
    ),
    fontPreset: normalizeFontPreset(obj.fontPreset),
    titleFont: pickEnum(obj.titleFont, VALID_CALLIGRAPHY_FONTS, base.titleFont),
    subheadingFont: pickEnum(obj.subheadingFont, VALID_CALLIGRAPHY_FONTS, base.subheadingFont),
    tocFont: pickEnum(obj.tocFont, VALID_CALLIGRAPHY_FONTS, base.tocFont),
    fontSize: pickEnum(obj.fontSize, VALID_SIZES, base.fontSize),
    lineHeight: pickEnum(obj.lineHeight, VALID_LINE_HEIGHTS, base.lineHeight),
    titleAlign: pickEnum(obj.titleAlign, VALID_TITLE_ALIGNS, base.titleAlign),
    titleScale: pickEnum(obj.titleScale, VALID_TITLE_SCALES, base.titleScale),
    showCoverBanner: pickBool(obj.showCoverBanner, base.showCoverBanner),
    showSealMark: pickBool(obj.showSealMark, base.showSealMark),
    showDropCap: pickBool(obj.showDropCap, base.showDropCap),
    tocLayout: pickEnum(obj.tocLayout, VALID_TOC_LAYOUTS, base.tocLayout),
    tocStyle: pickEnum(obj.tocStyle, VALID_TOC_STYLES, base.tocStyle),
    showTocChapterNumbers: pickBool(obj.showTocChapterNumbers, base.showTocChapterNumbers),
    paginationMode: pickEnum(obj.paginationMode, VALID_PAGINATION_MODES, base.paginationMode),
    pageNumberStyle: pickEnum(
      obj.pageNumberStyle,
      VALID_PAGE_NUMBER_STYLES,
      base.pageNumberStyle
    ),
    showPageFooterNumber: pickBool(obj.showPageFooterNumber, base.showPageFooterNumber),
  };
}

export function loadStoredChronicleTheme(): ChronicleThemeConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_CHRONICLE_THEME };
  try {
    const saved = window.localStorage.getItem(CHRONICLE_THEME_STORAGE_KEY);
    if (!saved) return { ...DEFAULT_CHRONICLE_THEME };
    return sanitizeChronicleThemeConfig(JSON.parse(saved));
  } catch {
    return { ...DEFAULT_CHRONICLE_THEME };
  }
}

export function saveStoredChronicleTheme(config: ChronicleThemeConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHRONICLE_THEME_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore quota or private browsing storage restrictions cleanly
  }
}

const ROMAN_MAP: ReadonlyArray<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

/** Converts a positive integer into uppercase Roman numerals (1 -> I, 4 -> IV, 12 -> XII). */
export function toRomanNumeral(num: number): string {
  const n = Math.max(1, Math.min(3999, Math.floor(num)));
  let remaining = n;
  let result = '';
  for (const [value, symbol] of ROMAN_MAP) {
    while (remaining >= value) {
      result += symbol;
      remaining -= value;
    }
  }
  return result;
}

/** Formats a single page number button/marker according to chosen pageNumberStyle. */
export function formatChroniclePageNumber(
  pageNumber: number,
  style: ChroniclePageNumberStyle
): string {
  const safe = Math.max(1, Math.floor(pageNumber));
  if (style === 'roman') return toRomanNumeral(safe);
  if (style === 'traditional') return `Tờ ${safe}`;
  return String(safe);
}

/** Formats a page indicator string (header metadata & archival book footer). */
export function formatChroniclePageLabel(
  pageNumber: number,
  totalPages: number,
  style: ChroniclePageNumberStyle
): string {
  const safePage = Math.max(1, Math.floor(pageNumber));
  const safeTotal = Math.max(safePage, Math.floor(totalPages));
  if (style === 'roman') {
    return safeTotal > 1
      ? `Trang ${toRomanNumeral(safePage)} / ${toRomanNumeral(safeTotal)}`
      : `Trang ${toRomanNumeral(safePage)}`;
  }
  if (style === 'traditional') {
    return safeTotal > 1
      ? `Tờ ${safePage} / ${safeTotal} · Quyển Sử`
      : `Tờ ${safePage} · Quyển Sử`;
  }
  return safeTotal > 1 ? `Trang ${safePage} / ${safeTotal}` : `Trang ${safePage}`;
}

export interface ChronicleTypographyComputed {
  headingFontFamily: string;
  subheadingFontFamily: string;
  tocFontFamily: string;
  bodyFontFamily: string;
  isCalligraphyHeading: boolean;
  isCalligraphySubheading: boolean;
  isCalligraphyToc: boolean;
  fontSizeClass: string;
  lineHeightClass: string;
  lineHeightNumeric: number;
  titleSizeClass: string;
}

export function computeChronicleTypography(
  theme: ChronicleThemeConfig
): ChronicleTypographyComputed {
  const stack = CHRONICLE_FONT_STACKS[theme.fontPreset] ?? CHRONICLE_FONT_STACKS['classic-serif'];

  const titleOverride =
    theme.titleFont && theme.titleFont !== 'inherit'
      ? CHRONICLE_CALLIGRAPHY_FONT_STACKS[theme.titleFont]
      : null;
  const subheadingOverride =
    theme.subheadingFont && theme.subheadingFont !== 'inherit'
      ? CHRONICLE_CALLIGRAPHY_FONT_STACKS[theme.subheadingFont]
      : null;
  const tocOverride =
    theme.tocFont && theme.tocFont !== 'inherit'
      ? CHRONICLE_CALLIGRAPHY_FONT_STACKS[theme.tocFont]
      : null;

  const headingFontFamily = titleOverride ? titleOverride.fontFamily : stack.heading;
  const isCalligraphyHeading = titleOverride ? titleOverride.isCalligraphy : stack.isCalligraphy;

  const subheadingFontFamily = subheadingOverride
    ? subheadingOverride.fontFamily
    : headingFontFamily;
  const isCalligraphySubheading = subheadingOverride
    ? subheadingOverride.isCalligraphy
    : isCalligraphyHeading;

  const tocFontFamily = tocOverride ? tocOverride.fontFamily : stack.heading;
  const isCalligraphyToc = tocOverride ? tocOverride.isCalligraphy : stack.isCalligraphy;

  const fontSizeClass =
    theme.fontSize === 'sm'
      ? 'text-[14.5px] sm:text-[15px]'
      : theme.fontSize === 'lg'
        ? 'text-[18.5px] sm:text-[19.5px]'
        : 'text-[16px] sm:text-[16.5px]';
  const lineHeightClass =
    theme.lineHeight === 'compact'
      ? 'leading-[1.62]'
      : theme.lineHeight === 'relaxed'
        ? 'leading-[2.08]'
        : 'leading-[1.84]';
  const lineHeightNumeric =
    theme.lineHeight === 'compact' ? 1.62 : theme.lineHeight === 'relaxed' ? 2.08 : 1.84;

  // Calligraphic scripts have taller diacritics; keep mobile crisp so titles never touch frame borders
  let titleSizeClass: string;
  if (isCalligraphyHeading) {
    titleSizeClass =
      theme.titleScale === 'normal'
        ? 'text-[26px] sm:text-[34px] leading-[1.32]'
        : theme.titleScale === 'grand'
          ? 'text-[32px] sm:text-[46px] leading-[1.26]'
          : 'text-[29px] sm:text-[40px] leading-[1.28]';
  } else {
    titleSizeClass =
      theme.titleScale === 'normal'
        ? 'text-xl sm:text-2xl leading-snug'
        : theme.titleScale === 'grand'
          ? 'text-[26px] sm:text-[38px] leading-[1.22]'
          : 'text-[22px] sm:text-[32px] leading-snug';
  }

  return {
    headingFontFamily,
    subheadingFontFamily,
    tocFontFamily,
    bodyFontFamily: stack.body,
    isCalligraphyHeading,
    isCalligraphySubheading,
    isCalligraphyToc,
    fontSizeClass,
    lineHeightClass,
    lineHeightNumeric,
    titleSizeClass,
  };
}

/**
 * React hook managing Chronicle Book theme & layout state with live preview & localStorage persistence.
 */
export function useChronicleTheme() {
  const [theme, setTheme] = useState<ChronicleThemeConfig>(() => loadStoredChronicleTheme());
  const [bookAppliedNotice, setBookAppliedNotice] = useState<string | null>(null);

  useEffect(() => {
    saveStoredChronicleTheme(theme);
  }, [theme]);

  const applyPreset = useCallback((presetId: Exclude<ChroniclePresetId, 'custom'>) => {
    const preset = getPresetById(presetId);
    const next: ChronicleThemeConfig = {
      presetId: preset.id,
      ...preset.config,
    };
    setTheme(next);
    setBookAppliedNotice(null);
  }, []);

  const updateTheme = useCallback((patch: Partial<ChronicleThemeConfig>) => {
    setTheme((prev) =>
      sanitizeChronicleThemeConfig({
        ...prev,
        ...patch,
        presetId: patch.presetId ?? 'custom',
      })
    );
    setBookAppliedNotice(null);
  }, []);

  const resetTheme = useCallback(() => {
    const next = { ...DEFAULT_CHRONICLE_THEME };
    setTheme(next);
    saveStoredChronicleTheme(next);
    setBookAppliedNotice('Đã khôi phục phong cách mặc định (Trang nghiêm Cổ kính · Di Sản).');
  }, []);

  const applyToWholeBook = useCallback(() => {
    saveStoredChronicleTheme(theme);
    const label =
      theme.presetId === 'custom'
        ? 'Tùy chỉnh riêng'
        : `${getPresetById(theme.presetId).name} (${getPresetById(theme.presetId).subtitle})`;
    setBookAppliedNotice(
      `Đã lưu và áp dụng phong cách "${label}" cho toàn bộ các chương sách Sử tộc.`
    );
  }, [theme]);

  const typography = useMemo(() => computeChronicleTypography(theme), [theme]);

  return {
    theme,
    typography,
    bookAppliedNotice,
    clearBookAppliedNotice: useCallback(() => setBookAppliedNotice(null), []),
    applyPreset,
    updateTheme,
    resetTheme,
    applyToWholeBook,
  };
}
