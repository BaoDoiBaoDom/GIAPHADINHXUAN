import test from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types/genealogy';
import {
  VN_2025_WARDS_BY_PROVINCE,
  aggregateTwoTierProvinceStats,
  buildBatchLocationHygieneReport,
  formatStandardLivingLocation,
  getTotalOfficialWards2025Count,
  getWardsForProvince2025,
  parseTwoTierLivingLocation,
  searchOfficialWards2025,
} from './vnAdmin2025';
import { LIMITS } from './validation';

test('Official 2025 Vietnam catalog contains exact 34 provinces and 3,321 wards/communes/special zones', () => {
  assert.equal(Object.keys(VN_2025_WARDS_BY_PROVINCE).length, 34);
  assert.equal(getTotalOfficialWards2025Count(), 3321);
  assert.ok(getWardsForProvince2025('vn25_tp_hcm').includes('Phường Vũng Tàu'));
  assert.ok(getWardsForProvince2025('vn25_tp_hcm').includes('Đặc khu Côn Đảo'));
  assert.ok(getWardsForProvince2025('vn25_nghe_an').includes('Xã Vạn An'));
  assert.ok(getWardsForProvince2025('vn25_an_giang').includes('Đặc khu Phú Quốc'));
});

test('Accent-insensitive ward search supports reverse lookup and legacy commune bridges', () => {
  // Reverse lookup without province selected
  const vtHits = searchOfficialWards2025('vung tau');
  assert.ok(vtHits.some((w) => w.wardName === 'Phường Vũng Tàu' && w.provinceKey === 'vn25_tp_hcm'));

  // Legacy bridge: "Xuân Hòa" in Nghệ An suggests official "Xã Vạn An"
  const xhHits = searchOfficialWards2025('xuan hoa', 'vn25_nghe_an');
  assert.equal(xhHits[0]?.wardName, 'Xã Vạn An');
  assert.equal(xhHits[0]?.provinceKey, 'vn25_nghe_an');
});

test('parseTwoTierLivingLocation handles 2-tier 2025, soft province-only, bare legacy province, overseas & pinned coords', () => {
  // Pinned 2-tier location preserves coords & upgrades "P." -> "Phường"
  const vt = parseTwoTierLivingLocation('P. Vũng Tàu, TP. Hồ Chí Minh | 10.3460,107.0843');
  assert.equal(vt.status, 'standard_2tier');
  assert.equal(vt.provinceKey, 'vn25_tp_hcm');
  assert.equal(vt.wardName, 'Phường Vũng Tàu');
  assert.equal(vt.isOfficialWard, true);
  assert.equal(vt.lat, 10.346);
  assert.equal(vt.lng, 107.0843);

  // Bare legacy province name ("Bình Dương") must NOT falsely become "Phường Bình Dương"
  const bdOnly = parseTwoTierLivingLocation('Bình Dương');
  assert.equal(bdOnly.status, 'province_only');
  assert.equal(bdOnly.provinceKey, 'vn25_tp_hcm');
  assert.equal(bdOnly.wardName, '');
  assert.equal(bdOnly.legacyProvinceLabel, 'Bình Dương');

  // Explicit "Phường Bình Dương, TP. Hồ Chí Minh" DOES match official ward
  const bdWard = parseTwoTierLivingLocation('Phường Bình Dương, TP. Hồ Chí Minh');
  assert.equal(bdWard.status, 'standard_2tier');
  assert.equal(bdWard.wardName, 'Phường Bình Dương');

  // Overseas
  const os = parseTwoTierLivingLocation('Sydney, Australia');
  assert.equal(os.scope, 'overseas');
  assert.equal(os.status, 'overseas');
  assert.equal(os.overseasCity, 'Sydney');

  // Formatter respects LIMITS.provinceMax
  const formatted = formatStandardLivingLocation({
    scope: 'vn',
    provinceLabel: 'TP. Hồ Chí Minh',
    wardName: 'Phường Vũng Tàu',
    lat: 10.346,
    lng: 107.0843,
    includeCoords: true,
  });
  assert.equal(formatted, 'Phường Vũng Tàu, TP. Hồ Chí Minh | 10.3460,107.0843');
  assert.ok(formatted.length <= LIMITS.provinceMax);
});

test('aggregateTwoTierProvinceStats eliminates raw string fragmentation and provides accurate Level-2 Ward drilldown', () => {
  const sampleMembers: Member[] = [
    {
      id: 'S1',
      fullName: 'Người 1',
      gender: 'male',
      generation: 14,
      branch: 'Chi 1',
      isLiving: true,
      spouseIds: [],
      province: 'P. Vũng Tàu, TP. Hồ Chí Minh | 10.3460,107.0843',
      visibility: 'public',
    },
    {
      id: 'S2',
      fullName: 'Người 2',
      gender: 'female',
      generation: 14,
      branch: 'Chi 1',
      isLiving: true,
      spouseIds: [],
      province: 'TP. Vũng Tàu, Bà Rịa - Vũng Tàu',
      visibility: 'public',
    },
    {
      id: 'S3',
      fullName: 'Người 3',
      gender: 'male',
      generation: 15,
      branch: 'Chi 2',
      isLiving: true,
      spouseIds: [],
      province: 'TP. Thủ Dầu Một, Bình Dương',
      visibility: 'public',
    },
    {
      id: 'S4',
      fullName: 'Người 4',
      gender: 'male',
      generation: 15,
      branch: 'Chi 2',
      isLiving: true,
      spouseIds: [],
      province: 'TP.HCM',
      visibility: 'public',
    },
    {
      id: 'S5',
      fullName: 'Người 5',
      gender: 'female',
      generation: 15,
      branch: 'Chi 1',
      isLiving: true,
      spouseIds: [],
      province: 'Sydney, Australia',
      visibility: 'public',
    },
  ];

  const stats25 = aggregateTwoTierProvinceStats(sampleMembers, 'vn_2025');
  const hcmRow = stats25.rows.find((r) => r.key === 'vn25_tp_hcm');
  assert.ok(hcmRow);
  // All 4 HCM/BD/BRVT variants merged cleanly into ONE row!
  assert.equal(hcmRow.count, 4);
  assert.equal(stats25.standard2TierCount, 3);
  assert.equal(stats25.provinceOnlyCount, 1);
  assert.equal(stats25.overseasCount, 1);

  // Level-2 Ward breakdown inside TP. Hồ Chí Minh
  const vtWard = hcmRow.wards.find((w) => w.wardLabel === 'Phường Vũng Tàu');
  const tdmWard = hcmRow.wards.find((w) => w.wardLabel === 'Phường Thủ Dầu Một');
  const unspecified = hcmRow.wards.find((w) => w.isUnspecified);
  assert.equal(vtWard?.count, 2);
  assert.equal(tdmWard?.count, 1);
  assert.equal(unspecified?.count, 1);
});

test('buildBatchLocationHygieneReport suggests clean 2025 upgrades while preserving embedded GPS pins', () => {
  const sample: Member[] = [
    {
      id: 'H1',
      fullName: 'A',
      gender: 'male',
      generation: 14,
      branch: 'Chi 1',
      isLiving: true,
      spouseIds: [],
      province: 'P. Vũng Tàu, TP. Hồ Chí Minh | 10.3460,107.0843',
      visibility: 'public',
    },
    {
      id: 'H2',
      fullName: 'B',
      gender: 'male',
      generation: 14,
      branch: 'Chi 1',
      isLiving: true,
      spouseIds: [],
      province: 'Phường Vũng Tàu, TP. Hồ Chí Minh',
      visibility: 'public',
    },
    {
      id: 'H3',
      fullName: 'C',
      gender: 'male',
      generation: 15,
      branch: 'Chi 1',
      isLiving: true,
      spouseIds: [],
      province: 'TP. Hồ Chí Minh',
      visibility: 'public',
    },
    {
      id: 'H4',
      fullName: 'D',
      gender: 'male',
      generation: 15,
      branch: 'Chi 1',
      isLiving: true,
      spouseIds: [],
      province: 'Địa chỉ lạ không tồn tại 999',
      visibility: 'public',
    },
  ];

  const report = buildBatchLocationHygieneReport(sample);
  assert.equal(report.alreadyStandard2Tier, 1);
  assert.equal(report.autoUpgradeItems.length, 1);
  assert.equal(
    report.autoUpgradeItems[0].suggestedValue,
    'Phường Vũng Tàu, TP. Hồ Chí Minh | 10.3460,107.0843'
  );
  assert.equal(report.missingWardItems.length, 1);
  assert.equal(report.unrecognizedItems.length, 1);
});
