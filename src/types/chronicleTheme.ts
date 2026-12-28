/**
 * Independent Theme & Layout Configuration Types for the Clan Chronicle Book
 * (Sử tộc & Sử gia tộc).
 * Covers Book Canvas, Header Chrome, TOC, Chapter Titles, Pagination, and Print.
 */

import type {
  BorderStyleId,
  WatermarkStyleId,
} from '../components/decorations/decorationTypes';

export type ChroniclePresetId =
  | 'hoang-trieu'
  | 'di-san'
  | 'thanh-lich'
  | 'thuy-mac'
  | 'custom';

export type ChronicleBorderStyle = BorderStyleId;

export type ChronicleWatermarkType = WatermarkStyleId;

export type ChronicleFontPreset =
  | 'classic-serif'
  | 'heritage-garamond'
  | 'calligraphy-charm'
  | 'calligraphy-brush'
  | 'calligraphy-imperial'
  | 'modern-sans';

export type ChronicleCalligraphyFontId =
  | 'inherit'
  | 'utm-ong-do-gia'
  | 'utm-ong-do-tre'
  | 'utm-thuphap-thien-an'
  | 'hl-thuphap'
  | 'uvn-thu-phap'
  | 'uvn-giong-song'
  | 'hy-thuphap-1'
  | 'hy-thuphap-2'
  | 'hy-thuphap-3'
  | 'hy-thuphap-4'
  | 'hy-thuphap-5'
  | 'hy-thuphap-6'
  | 'hy-thuphap-7'
  | 'hy-thuphap-8'
  | 'hy-thuphap-9'
  | 'hy-thuphap-10'
  | 'hy-thuphap-11'
  | 'hy-thuphap-12'
  | 'water-brush'
  | 'comforter-brush'
  | 'splash-brush'
  | 'qwitcher-grypen'
  | 'kolker-brush'
  | 'hurricane'
  | 'petemoss'
  | 'smooch'
  | 'charm'
  | 'dancing-script'
  | 'noto-serif';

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

  /** Fine-Art Watercolor / Ink-Wash Background Layer (Hoa sen thủy mặc, Sơn thủy...) */
  backgroundArtUrl: string;
  /** Background artwork opacity (0.05 to 0.55) */
  backgroundArtOpacity: number;

  /** Reading Typography & Calligraphy Controls */
  fontPreset: ChronicleFontPreset;
  /** Dedicated calligraphy/display font for Chapter Title & Book Banner */
  titleFont: ChronicleCalligraphyFontId;
  /** Dedicated calligraphy/display font for Subheadings (## / ###) */
  subheadingFont: ChronicleCalligraphyFontId;
  /** Dedicated calligraphy/display font for Table of Contents (Mục lục) */
  tocFont: ChronicleCalligraphyFontId;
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
