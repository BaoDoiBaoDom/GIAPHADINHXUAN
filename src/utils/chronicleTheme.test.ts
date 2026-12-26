import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHRONICLE_BORDER_OPTIONS,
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

test('Chronicle Theme: ships 4 complete presets, 7 BorderStyleId borders, 8 WatermarkStyleId watermarks, and 6 fonts', () => {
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
});

test('Chronicle Theme: sanitizes corrupted values, clamps sliders, and migrates legacy border/watermark/font IDs', () => {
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

  // Unknown border falls back to default
  assert.equal(
    sanitizeChronicleThemeConfig({ borderStyle: 'invalid-border' }).borderStyle,
    DEFAULT_CHRONICLE_THEME.borderStyle
  );

  const typo = computeChronicleTypography(sanitized);
  assert.equal(typo.isCalligraphyHeading, true);
  assert.equal(typo.lineHeightNumeric, 2.08);
  assert.match(typo.headingFontFamily, /Charm/);
  assert.match(typo.titleSizeClass, /46px/);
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
