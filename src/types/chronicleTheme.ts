/**
 * Independent Theme & Layout Configuration Types for the Clan Chronicle Book
 * (Sử tộc & Sử gia tộc).
 * Covers Book Canvas, Header Chrome, TOC, Chapter Titles, Pagination, and Print.
 */

export type ChroniclePresetId =
  | 'hoang-trieu'
  | 'di-san'
  | 'thanh-lich'
  | 'thuy-mac'
  | 'custom';

export type ChronicleBorderStyle =
  | 'none'
  | 'simple-thin'
  | 'double-classic'
  | 'meander-fret'
  | 'dragon-phoenix'
  | 'lotus-corners'
  | 'ink-bamboo';

export type ChronicleWatermarkType =
  | 'none'
  | 'dong-son-drum'
  | 'lotus'
  | 'crane'
  | 'tho-character'
  | 'five-clouds'
  | 'bamboo-forest'
  | 'landscape-ink';

export type ChronicleFontPreset =
  | 'classic-serif'
  | 'heritage-garamond'
  | 'calligraphy-charm'
  | 'calligraphy-brush'
  | 'calligraphy-imperial'
  | 'modern-sans';

export type ChronicleFontSize = 'sm' | 'md' | 'lg';

export type ChronicleLineHeight = 'compact' | 'normal' | 'relaxed';

export type ChronicleTocLayout = 'sidebar' | 'top-bar' | 'hidden';

export type ChronicleTocStyle = 'cards' | 'classic-list' | 'minimal';

export type ChronicleTitleAlign = 'center' | 'left';

export type ChronicleTitleScale = 'normal' | 'large' | 'grand';

export type ChroniclePaginationMode = 'paged' | 'scroll';

export type ChroniclePageNumberStyle = 'arabic' | 'roman' | 'traditional';

export interface ChronicleThemeConfig {
  /** Active preset identifier ('custom' when manually modified beyond preset defaults) */
  presetId: ChroniclePresetId;

  /** Surface & Palette Colors (Book Page + Harmonized Chrome) */
  backgroundColor: string;
  surfaceTint: string;
  textColor: string;
  mutedTextColor: string;
  primaryColor: string;
  accentColor: string;
  borderColor: string;
  chromeBg: string;
  chromeText: string;
  tocBg: string;
  backdropBg: string;
  paperTexture: boolean;
  syncChromeWithTheme: boolean;

  /** Page Border Controls */
  borderStyle: ChronicleBorderStyle;
  /** Border stroke/ornament scale multiplier (0.75 to 1.6) */
  borderThickness: number;
  /** Border opacity (0.15 to 1.0) */
  borderOpacity: number;

  /** Center Watermark Controls */
  watermarkType: ChronicleWatermarkType;
  /** Watermark opacity (0.02 to 0.40) */
  watermarkOpacity: number;
  /** Watermark scale multiplier (0.55 to 1.50) */
  watermarkScale: number;

  /** Reading Typography & Calligraphy Controls */
  fontPreset: ChronicleFontPreset;
  fontSize: ChronicleFontSize;
  lineHeight: ChronicleLineHeight;

  /** Chapter Title & Header Presentation */
  titleAlign: ChronicleTitleAlign;
  titleScale: ChronicleTitleScale;
  showCoverBanner: boolean;
  showSealMark: boolean;
  showDropCap: boolean;

  /** Table of Contents (Mục lục) Presentation */
  tocLayout: ChronicleTocLayout;
  tocStyle: ChronicleTocStyle;
  showTocChapterNumbers: boolean;

  /** Pagination & Page Numbering */
  paginationMode: ChroniclePaginationMode;
  pageNumberStyle: ChroniclePageNumberStyle;
  showPageFooterNumber: boolean;
}

export interface ChronicleThemePreset {
  id: Exclude<ChroniclePresetId, 'custom'>;
  name: string;
  subtitle: string;
  description: string;
  /** Mini swatch strip shown in the 2-column preset selector */
  swatches: [string, string, string, string];
  config: Omit<ChronicleThemeConfig, 'presetId'>;
}

export interface ChroniclePaperSwatch {
  id: string;
  label: string;
  backgroundColor: string;
  surfaceTint: string;
  textColor: string;
  mutedTextColor: string;
  tocBg: string;
  backdropBg: string;
}

export interface ChronicleAccentSwatch {
  id: string;
  label: string;
  primaryColor: string;
  accentColor: string;
  borderColor: string;
  chromeBg: string;
  chromeText: string;
}

export interface ChronicleOptionMeta<T extends string> {
  id: T;
  label: string;
  hint: string;
}
