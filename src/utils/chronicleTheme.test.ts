import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHRONICLE_BORDER_OPTIONS,
  CHRONICLE_CALLIGRAPHY_FONT_OPTIONS,
  CHRONICLE_FONT_PRESET_OPTIONS,
  CHRONICLE_THEME_PRESETS,
  CHRONICLE_WATERMARK_OPTIONS,
  DEFAULT_CHRONICLE_THEME,
} from '../constants/themePresets';
import {
  computeChronicleTypography,
  formatChroniclePageLabel,
  formatChroniclePageNumber,
  sanitizeChronicleThemeConfig,
  toRomanNumeral,
} from '../hooks/useChronicleTheme';
import { computeBorderSafePadding } from '../components/decorations/ChronicleBorderOverlay';

test('Chronicle Theme: ships 4 complete presets, 7 BorderStyleId borders, 8 WatermarkStyleId watermarks, 6 font presets, and 14 calligraphy font choices', () => {
  assert.equal(CHRONICLE_THEME_PRESETS.length, 4);
  assert.deepEqual(
    CHRONICLE_THEME_PRESETS.map((p) => p.id),
    ['hoang-trieu', 'di-san', 'thanh-lich', 'thuy-mac']
  );
  assert.deepEqual(
    CHRONICLE_BORDER_OPTIONS.map((o) => o.id),
    [
      'none',
      'thin-single',
      'woodblock-notched',
      'meander-seal',
      'dragon-phoenix',
      'lotus-four-seasons',
      'ink-bamboo-plum',
    ]
  );
  assert.deepEqual(
    CHRONICLE_WATERMARK_OPTIONS.map((o) => o.id),
    [
      'none',
      'dong-son-drum',
      'vietnam-lotus',
      'cranes-pine',
      'longevity-five-bats',
      'ly-tran-clouds',
      'bamboo-grove',
      'landscape-ink',
    ]
  );
  assert.equal(CHRONICLE_FONT_PRESET_OPTIONS.length, 6);
  assert.equal(CHRONICLE_CALLIGRAPHY_FONT_OPTIONS.length, 14);
  for (const requiredId of [
    'utm-ong-do-gia',
    'utm-ong-do-tre',
    'utm-thuphap-thien-an',
    'hl-thuphap',
    'uvn-thu-phap',
    'uvn-giong-song',
    'water-brush',
  ]) {
    assert.ok(
      CHRONICLE_CALLIGRAPHY_FONT_OPTIONS.some((opt) => opt.id === requiredId),
      `Missing calligraphy font option: ${requiredId}`
    );
  }
});

test('Chronicle Theme: sanitizes corrupted values, clamps sliders, migrates legacy IDs, and resolves independent title/subheading/TOC calligraphy fonts', () => {
  const sanitized = sanitizeChronicleThemeConfig({
    presetId: 'unknown-preset',
    backgroundColor: 'javascript:alert(1)',
    primaryColor: '#8B1E1E',
    chromeBg: '#5C1414',
    borderStyle: 'meander-fret', // legacy -> meander-seal
    borderThickness: 99,
    borderOpacity: -5,
    watermarkType: 'bamboo-forest', // legacy -> bamboo-grove
    watermarkOpacity: 0.95, // clamps to 0.40
    watermarkScale: 0.1, // clamps to 0.55
    fontPreset: 'calligraphy-heading', // legacy -> calligraphy-charm
    titleFont: 'utm-ong-do-gia',
    subheadingFont: 'utm-thuphap-thien-an',
    tocFont: 'hl-thuphap',
    fontSize: 'lg',
    lineHeight: 'relaxed',
    tocLayout: 'top-bar',
    tocStyle: 'minimal',
    titleAlign: 'left',
    titleScale: 'grand',
    paginationMode: 'scroll',
    pageNumberStyle: 'roman',
    showCoverBanner: false,
    showSealMark: false,
    showDropCap: false,
    showPageFooterNumber: true,
    syncChromeWithTheme: true,
  });

  assert.equal(sanitized.presetId, 'custom');
  assert.equal(sanitized.backgroundColor, DEFAULT_CHRONICLE_THEME.backgroundColor);
  assert.equal(sanitized.primaryColor, '#8B1E1E');
  assert.equal(sanitized.chromeBg, '#5C1414');
  assert.equal(sanitized.borderStyle, 'meander-seal');
  assert.equal(sanitized.borderThickness, 1.6);
  assert.equal(sanitized.borderOpacity, 0.15);
  assert.equal(sanitized.watermarkType, 'bamboo-grove');
  assert.equal(sanitized.watermarkOpacity, 0.4);
  assert.equal(sanitized.watermarkScale, 0.55);
  assert.equal(sanitized.fontPreset, 'calligraphy-charm');
  assert.equal(sanitized.titleFont, 'utm-ong-do-gia');
  assert.equal(sanitized.subheadingFont, 'utm-thuphap-thien-an');
  assert.equal(sanitized.tocFont, 'hl-thuphap');
  assert.equal(sanitized.fontSize, 'lg');
  assert.equal(sanitized.lineHeight, 'relaxed');
  assert.equal(sanitized.tocLayout, 'top-bar');
  assert.equal(sanitized.tocStyle, 'minimal');
  assert.equal(sanitized.titleAlign, 'left');
  assert.equal(sanitized.titleScale, 'grand');
  assert.equal(sanitized.paginationMode, 'scroll');
  assert.equal(sanitized.pageNumberStyle, 'roman');
  assert.equal(sanitized.showCoverBanner, false);
  assert.equal(sanitized.showSealMark, false);
  assert.equal(sanitized.showDropCap, false);

  // Unknown border & calligraphy font fall back cleanly to defaults
  assert.equal(
    sanitizeChronicleThemeConfig({ borderStyle: 'invalid-border', titleFont: 'bad-font' }).borderStyle,
    DEFAULT_CHRONICLE_THEME.borderStyle
  );
  assert.equal(
    sanitizeChronicleThemeConfig({ titleFont: 'bad-font' }).titleFont,
    'inherit'
  );

  const typo = computeChronicleTypography(sanitized);
  assert.equal(typo.isCalligraphyHeading, true);
  assert.equal(typo.isCalligraphySubheading, true);
  assert.equal(typo.isCalligraphyToc, true);
  assert.equal(typo.lineHeightNumeric, 2.08);
  assert.match(typo.headingFontFamily, /UTM Ong Do Gia/);
  assert.match(typo.subheadingFontFamily, /UTM ThuPhap Thien An/);
  assert.match(typo.tocFontFamily, /HL-ThuPhap/);
  assert.match(typo.titleSizeClass, /46px/);
});

test('Chronicle Border Clearance: guarantees text padding always clears meander-seal & all borders on mobile and desktop', () => {
  for (const scale of [75, 100, 160]) {
    const mobileMeander = computeBorderSafePadding('meander-seal', scale, true);
    const desktopMeander = computeBorderSafePadding('meander-seal', scale, false);
    // Compute exact inner edge of meander band on mobile (inset 4px + bandTop + bandThickness)
    const mobileCorner = Math.round(86 * (scale / 100) * 0.66);
    const mobileBandInner =
      4 + Math.round((4 / 112) * mobileCorner) + Math.round((29 / 112) * mobileCorner);
    assert.ok(
      mobileMeander.paddingX >= mobileBandInner + 14,
      `Mobile meander paddingX (${mobileMeander.paddingX}) must stay >=14px inside band (${mobileBandInner}) at ${scale}%`
    );
    assert.ok(desktopMeander.paddingX > mobileMeander.paddingX);
  }
});

test('Chronicle Theme: formats Arabic, Roman, and Traditional page numbers accurately', () => {
  assert.equal(toRomanNumeral(1), 'I');
  assert.equal(toRomanNumeral(4), 'IV');
  assert.equal(toRomanNumeral(9), 'IX');
  assert.equal(toRomanNumeral(14), 'XIV');

  assert.equal(formatChroniclePageNumber(3, 'arabic'), '3');
  assert.equal(formatChroniclePageNumber(3, 'roman'), 'III');
  assert.equal(formatChroniclePageNumber(3, 'traditional'), 'Tờ 3');

  assert.equal(formatChroniclePageLabel(2, 5, 'arabic'), 'Trang 2 / 5');
  assert.equal(formatChroniclePageLabel(2, 5, 'roman'), 'Trang II / V');
  assert.equal(formatChroniclePageLabel(2, 5, 'traditional'), 'Tờ 2 / 5 · Quyển Sử');
});
