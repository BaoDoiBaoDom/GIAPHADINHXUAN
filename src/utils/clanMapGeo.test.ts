import test from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types/genealogy';
import {
  VIETNAM_34_PROVINCES_2025,
  VIETNAM_63_LEGACY_PROVINCES,
  aggregateEnhancedClanMap,
  buildMultiStopMapsRouteUrl,
  buildZaloBurialShareText,
  extractBurialGeoMeta,
  formatBurialPlaceWithPin,
  formatCleanLocationLabel,
  formatLivingLocationWithPin,
  matchGeoUnit,
  matchSubLocation,
  parseLivingLocationMeta,
} from './clanMapGeo';
import { buildGoogleMapsSearchUrl } from './v54Tools';
import { LIMITS } from './validation';

const MAP_TEST_MEMBERS: Member[] = [
  {
    id: 'M1',
    fullName: 'Đinh Xuân Khởi Tổ',
    gender: 'male',
    generation: 1,
    branch: 'Chi 1',
    isLiving: false,
    spouseIds: [],
    hometown: 'Nam Đàn, Nghệ An',
    burialPlace: 'Nghĩa trang Đồi Tranh, Nam Đàn, Nghệ An | 18.7021, 105.5023',
    lunarMemorialDate: '15/03',
    visibility: 'public',
  },
  {
    id: 'M2',
    fullName: 'Đinh Xuân Cụ Hai',
    gender: 'male',
    generation: 2,
    branch: 'Chi 1',
    isLiving: false,
    spouseIds: [],
    hometown: 'Nam Đàn, Nghệ An',
    burialPlace: 'an táng tại Đồi Tranh, Nam Đàn, Nghệ An',
    lunarMemorialDate: '20/08',
    visibility: 'public',
  },
  {
    id: 'M3',
    fullName: 'Đinh Xuân Thành',
    gender: 'male',
    generation: 14,
    branch: 'Chi 1',
    isLiving: true,
    spouseIds: [],
    province: 'TP. Thủ Dầu Một, Bình Dương',
    hometown: 'Anh Sơn, Nghệ An',
    visibility: 'public',
  },
  {
    id: 'M4',
    fullName: 'Đinh Thị Liên',
    gender: 'female',
    generation: 14,
    branch: 'Chi 2',
    isLiving: true,
    spouseIds: [],
    province: 'TP. Vũng Tàu, Bà Rịa - Vũng Tàu',
    visibility: 'public',
  },
  {
    id: 'M5',
    fullName: 'Đinh Xuân Minh',
    gender: 'male',
    generation: 15,
    branch: 'Chi 2',
    isLiving: true,
    spouseIds: [],
    province: 'Mỹ Đình, Hà Nội',
    visibility: 'public',
  },
  {
    id: 'M6',
    fullName: 'Đinh Xuân Sydney',
    gender: 'male',
    generation: 15,
    branch: 'Chi 1',
    isLiving: true,
    spouseIds: [],
    province: 'Sydney, Australia',
    visibility: 'public',
  },
  {
    id: 'M7',
    fullName: 'Đinh Xuân Tokyo',
    gender: 'male',
    generation: 15,
    branch: 'Chi 2',
    isLiving: true,
    spouseIds: [],
    province: 'Tokyo, Nhật Bản',
    visibility: 'public',
  },
  {
    id: 'M8',
    fullName: 'Đinh Xuân Chưa Rõ',
    gender: 'male',
    generation: 15,
    branch: 'Chi 1',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  },
];

test('Vietnam 2025 Resolution 202/2025/QH15 catalog has exact 34 units and 63 valid legacy mappings', () => {
  assert.equal(VIETNAM_34_PROVINCES_2025.length, 34);
  assert.equal(VIETNAM_63_LEGACY_PROVINCES.length, 63);

  const keys25 = new Set(VIETNAM_34_PROVINCES_2025.map((u) => u.key));
  for (const leg of VIETNAM_63_LEGACY_PROVINCES) {
    assert.ok(
      leg.mergedInto2025Key && keys25.has(leg.mergedInto2025Key),
      `Legacy unit ${leg.label} must map to a valid 2025 unit`
    );
  }
});

test('Word-boundary geo matching avoids false positives and supports 2-tier 34-province vs 63-legacy crosswalk', () => {
  // False positive immunity: Anh Sơn (Nghệ An) != UK, Mỹ Đình (Hà Nội) != USA
  assert.equal(matchGeoUnit('Anh Sơn, Nghệ An', 'vn_2025')?.unit.key, 'vn25_nghe_an');
  assert.equal(matchGeoUnit('Mỹ Đình, Nam Từ Liêm, Hà Nội', 'vn_2025')?.unit.key, 'vn25_ha_noi');
  assert.equal(
    matchGeoUnit('xã Vạn An, tỉnh Nghệ An, TP. Hồ Chí Minh', 'vn_2025')?.unit.key,
    'vn25_tp_hcm'
  );

  // 2025 merger: Bình Dương + BR-VT -> TP. Hồ Chí Minh
  const bd25 = matchGeoUnit('TP. Thủ Dầu Một, Bình Dương', 'vn_2025');
  assert.equal(bd25?.unit.key, 'vn25_tp_hcm');
  assert.equal(bd25?.legacyUnit.label, 'Bình Dương');

  const brvt25 = matchGeoUnit('TP. Vũng Tàu, Bà Rịa - Vũng Tàu', 'vn_2025');
  assert.equal(brvt25?.unit.key, 'vn25_tp_hcm');
  assert.equal(brvt25?.legacyUnit.label, 'Bà Rịa – Vũng Tàu');

  // Legacy 63 mode keeps them distinct
  assert.equal(matchGeoUnit('TP. Thủ Dầu Một, Bình Dương', 'legacy_63')?.unit.key, 'leg_binh_duong');
  assert.equal(matchGeoUnit('TP. Vũng Tàu, Bà Rịa - Vũng Tàu', 'legacy_63')?.unit.key, 'leg_ba_ria_vung_tau');

  // Overseas separation
  assert.equal(matchGeoUnit('Sydney, Australia', 'vn_2025')?.unit.key, 'os_australia');
  assert.equal(matchGeoUnit('Tokyo, Nhật Bản', 'vn_2025')?.unit.key, 'os_japan');
  assert.equal(matchGeoUnit('California, Hoa Kỳ', 'vn_2025')?.unit.key, 'os_usa');
});

test('GPS & Google Maps URL extraction, safe formatting, multi-stop route & Zalo share text', () => {
  const gpsMeta = extractBurialGeoMeta('Nghĩa trang Đồi Tranh, Nam Đàn | 18.7021, 105.5023');
  assert.equal(gpsMeta.hasExactCoords, true);
  assert.equal(gpsMeta.lat, 18.7021);
  assert.equal(gpsMeta.lng, 105.5023);
  assert.equal(gpsMeta.placeName, 'Nghĩa trang Đồi Tranh, Nam Đàn');
  assert.match(gpsMeta.mapsUrl, /18\.7021%2C105\.5023/);

  const shortUrlMeta = extractBurialGeoMeta('Nghĩa trang Xuân Hòa — https://maps.app.goo.gl/xyz123');
  assert.equal(shortUrlMeta.hasDirectPin, true);
  assert.equal(shortUrlMeta.mapsUrl, 'https://maps.app.goo.gl/xyz123');

  // Upgraded buildGoogleMapsSearchUrl also preserves direct URLs instead of double-wrapping
  assert.equal(
    buildGoogleMapsSearchUrl('Nghĩa trang Xuân Hòa — https://maps.app.goo.gl/xyz123'),
    'https://maps.app.goo.gl/xyz123'
  );

  // Formatting respects Firestore burialPlaceMax (160 chars)
  const formatted = formatBurialPlaceWithPin({
    customPlaceName: 'Nghĩa trang nhân dân xã Vạn An, huyện Nam Đàn, tỉnh Nghệ An '.repeat(4),
    lat: 18.7021234,
    lng: 105.5023456,
  });
  assert.ok(formatted.length <= LIMITS.burialPlaceMax);
  assert.match(formatted, /18\.702123, 105\.502346$/);

  // Multi-stop tảo mộ route
  const routeUrl = buildMultiStopMapsRouteUrl([
    { placeName: 'Nghĩa trang A', lat: 18.7021, lng: 105.5023 },
    { placeName: 'Nghĩa trang B', lat: 18.681, lng: 105.681 },
    { placeName: 'Nghĩa trang C, Nghệ An' },
  ]);
  assert.match(routeUrl, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/);
  assert.match(routeUrl, /waypoints=/);

  const zaloText = buildZaloBurialShareText({
    clanName: 'Họ Đinh Xuân',
    title: 'Phần mộ Cụ Khởi Tổ',
    placeName: 'Nghĩa trang Đồi Tranh',
    regionLabel: 'Nghệ An',
    mapsUrl: gpsMeta.mapsUrl,
  });
  assert.match(zaloText, /HỌ ĐINH XUÂN/);
  assert.match(zaloText, /Nghĩa trang Đồi Tranh/);
  assert.match(zaloText, /https:\/\/www\.google\.com\/maps/);
});

test('aggregateEnhancedClanMap groups cemeteries, separates overseas countries, tracks origin/arcs & unmapped records', () => {
  const agg = aggregateEnhancedClanMap({
    members: MAP_TEST_MEMBERS,
    standard: 'vn_2025',
    ancestralHallAddress: 'Nhà thờ họ Đinh Xuân, Nam Đàn, Nghệ An',
  });

  // Origin detected as Nghệ An
  assert.equal(agg.originUnit.key, 'vn25_nghe_an');

  // Bình Dương + BR-VT merged cleanly under TP. Hồ Chí Minh with historical sub-labels preserved
  const hcm = agg.domesticRegions.find((r) => r.unit.key === 'vn25_tp_hcm');
  assert.ok(hcm);
  assert.equal(hcm.livingMembers.length, 2);
  assert.deepEqual(hcm.legacySubLabels, ['Bà Rịa – Vũng Tàu', 'Bình Dương']);

  // Two variant phrasings of Đồi Tranh cemetery collapse into 1 grouped site with GPS inherited!
  assert.equal(agg.cemeteryGroups.length, 1);
  assert.equal(agg.cemeteryGroups[0].members.length, 2);
  assert.equal(agg.cemeteryGroups[0].hasExactCoords, true);

  // Overseas split into 2 distinct countries (Australia & Japan)
  assert.equal(agg.overseasRegions.length, 2);
  assert.ok(agg.overseasRegions.some((r) => r.unit.key === 'os_australia'));
  assert.ok(agg.overseasRegions.some((r) => r.unit.key === 'os_japan'));

  // Actionable unmapped audit list catches M8
  assert.equal(agg.unmappedMembers.length, 1);
  assert.equal(agg.unmappedMembers[0].member.id, 'M8');

  // Migration arcs flow out of Nghệ An to destinations
  assert.ok(agg.migrationArcs.length >= 2);
  assert.ok(agg.migrationArcs.every((a) => a.fromUnit.key === 'vn25_nghe_an'));

  // Zoomed-in 2-tier livingAreaPins keep Vũng Tàu & Thủ Dầu Một at their REAL geographic positions inside TP.HCM 2025!
  const hcmAreaPins = agg.livingAreaPins.filter((p) => p.parentRegionKey === 'vn25_tp_hcm');
  assert.equal(hcmAreaPins.length, 2);
  const vungTauPin = hcmAreaPins.find((p) => p.label.includes('Vũng Tàu'));
  const tdmPin = hcmAreaPins.find((p) => p.label.includes('Thủ Dầu Một'));
  assert.ok(vungTauPin && tdmPin);
  assert.ok(Math.abs(vungTauPin.lat - tdmPin.lat) > 0.5, 'Vũng Tàu and Thủ Dầu Một must be separated on map');
});

test('2-tier Ward/Commune living formatting, clean label stripping & custom coordinate parsing stay within 80-char Firestore limit', () => {
  const formatted = formatLivingLocationWithPin({
    wardOrArea: 'P. Vũng Tàu',
    provinceName: 'TP. Hồ Chí Minh',
    lat: 10.346012,
    lng: 107.084311,
    includeCoords: true,
  });
  assert.equal(formatted, 'P. Vũng Tàu, TP. Hồ Chí Minh | 10.3460,107.0843');
  assert.ok(formatted.length <= LIMITS.provinceMax);

  // Clean display label hides embedded coordinates
  assert.equal(formatCleanLocationLabel(formatted), 'P. Vũng Tàu, TP. Hồ Chí Minh');
  assert.equal(
    formatCleanLocationLabel('Nghĩa trang Đồi Tranh — https://maps.app.goo.gl/abc'),
    'Nghĩa trang Đồi Tranh'
  );

  // Parsing restores exact area coordinates & clean label
  const parsed = parseLivingLocationMeta(formatted);
  assert.equal(parsed.hasCustomCoords, true);
  assert.equal(parsed.lat, 10.346);
  assert.equal(parsed.lng, 107.0843);
  assert.equal(parsed.displayLabel, 'P. Vũng Tàu, TP. Hồ Chí Minh');

  // Long ward names clip gracefully and never exceed LIMITS.provinceMax (80)
  const veryLong = formatLivingLocationWithPin({
    wardOrArea: 'Phường Trung Tâm Hành Chính Đặc Khu Biển Đảo Côn Sơn Vũng Tàu Mở Rộng',
    provinceName: 'TP. Hồ Chí Minh',
    lat: 10.346,
    lng: 107.0843,
    includeCoords: true,
  });
  assert.ok(veryLong.length <= LIMITS.provinceMax);
  assert.match(veryLong, /10\.3460,107\.0843$/);

  // Sub-location matching resolves merged wards accurately
  assert.equal(matchSubLocation('P. Vũng Tàu, TP. Hồ Chí Minh')?.key, 'sub_vung_tau');
  assert.equal(matchSubLocation('Xã Vạn An, Nghệ An')?.key, 'sub_van_an_nam_dan');

  // Custom-pinned living member flows cleanly into aggregateEnhancedClanMap
  const customAgg = aggregateEnhancedClanMap({
    members: [
      {
        id: 'M_VT',
        fullName: 'Đinh Xuân Hải',
        gender: 'male',
        generation: 15,
        branch: 'Chi 1',
        isLiving: true,
        spouseIds: [],
        province: formatted,
        visibility: 'public',
      },
    ],
    standard: 'vn_2025',
  });
  assert.equal(customAgg.domesticRegions.length, 1);
  assert.equal(customAgg.domesticRegions[0].unit.key, 'vn25_tp_hcm');
  assert.equal(customAgg.livingAreaPins.length, 1);
  assert.equal(customAgg.livingAreaPins[0].hasCustomOrWardCoords, true);
  assert.equal(customAgg.livingAreaPins[0].lat, 10.346);
  assert.equal(customAgg.livingAreaPins[0].lng, 107.0843);
  assert.equal(customAgg.livingAreaPins[0].label, 'P. Vũng Tàu, TP. Hồ Chí Minh');
});

