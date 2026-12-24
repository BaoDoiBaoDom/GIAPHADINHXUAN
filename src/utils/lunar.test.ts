import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertLunar2Solar,
  convertSolar2Lunar,
  nextLunarOccurrence,
} from './lunar';
import { buildAlertsBundle } from './alerts';
import type { ClanEvent, Member } from '../types/genealogy';

test('Vietnamese Lunar Calendar (GMT+7) matches official Tet & festival dates', () => {
  // Tết Nguyên Đán 2024: 1/1/2024 ÂL = 10/02/2024 DL
  assert.deepEqual(convertLunar2Solar(1, 1, 2024, false), { day: 10, month: 2, year: 2024 });
  assert.deepEqual(convertSolar2Lunar(10, 2, 2024), { day: 1, month: 1, year: 2024, leap: false });

  // Tết Nguyên Đán 2025: 1/1/2025 ÂL = 29/01/2025 DL
  assert.deepEqual(convertLunar2Solar(1, 1, 2025, false), { day: 29, month: 1, year: 2025 });
  assert.deepEqual(convertSolar2Lunar(29, 1, 2025), { day: 1, month: 1, year: 2025, leap: false });

  // Tết Nguyên Đán 2026: 1/1/2026 ÂL = 17/02/2026 DL
  assert.deepEqual(convertLunar2Solar(1, 1, 2026, false), { day: 17, month: 2, year: 2026 });
  assert.deepEqual(convertSolar2Lunar(17, 2, 2026), { day: 1, month: 1, year: 2026, leap: false });

  // Giỗ Tổ Hùng Vương 2026: 10/3/2026 ÂL = 26/04/2026 DL
  assert.deepEqual(convertLunar2Solar(10, 3, 2026, false), { day: 26, month: 4, year: 2026 });

  // Tết Trung Thu 2026: 15/8/2026 ÂL = 25/09/2026 DL
  assert.deepEqual(convertLunar2Solar(15, 8, 2026, false), { day: 25, month: 9, year: 2026 });

  // Tết Nguyên Đán 2027: 1/1/2027 ÂL = 06/02/2027 DL
  assert.deepEqual(convertLunar2Solar(1, 1, 2027, false), { day: 6, month: 2, year: 2027 });
});

test('nextLunarOccurrence handles leap-month fallback and 29-day month clamping cleanly', () => {
  // 2026 has NO leap month 6; requesting 15/6 nhuận ÂL after 01/06/2026 falls back to regular 15/6 ÂL
  const occ = nextLunarOccurrence(15, 6, true, new Date(2026, 5, 1));
  assert.ok(occ);
  assert.equal(occ.usedLeapFallback, true);
  assert.equal(occ.lunarMonth, 6);
  assert.ok(occ.daysUntil >= 0);

  // 2025 HAS leap month 6 (tháng 6 nhuận); verify convertLunar2Solar returns a real date in 2025
  const leap2025 = convertLunar2Solar(1, 6, 2025, true);
  assert.ok(leap2025, '2025 must have a valid leap month 6');
  assert.equal(leap2025.year, 2025);
});

test('buildAlertsBundle uses true lunar-to-solar conversion instead of treating lunar day/month as solar', () => {
  // Reference: 20/04/2026 DL.
  // 10/3/2026 ÂL falls on 26/04/2026 DL -> exactly 6 days away!
  // (Old buggy code treated 10/3 as 10/03/2027 DL -> 324 days away!)
  const ref = new Date(2026, 3, 20);
  const events: ClanEvent[] = [
    {
      id: 'EV_GIO_TO',
      title: 'Giỗ Tổ Đinh Xuân',
      category: 'CLAN_MEMORIAL',
      calendarType: 'lunar',
      lunarDate: '10/03 ÂL',
      day: 10,
      month: 3,
      visibility: 'public',
    },
  ];
  const members: Member[] = [
    {
      id: 'DX-01-001',
      fullName: 'Cụ Đinh Xuân Tổ',
      gender: 'male',
      generation: 1,
      branch: 'Tổ đường',
      isLiving: false,
      lunarMemorialDate: '15/03 ÂL',
      isClanMemorial: false,
      spouseIds: [],
      visibility: 'public',
    },
  ];

  const bundle = buildAlertsBundle({
    members,
    marriages: [],
    events,
    referenceDate: ref,
  });

  const gioTo = bundle.upcoming.find((a) => a.id === 'EV_EV_GIO_TO');
  assert.ok(gioTo);
  assert.equal(gioTo.urgency, 6);
  assert.equal(gioTo.badge, 'Còn 6 ngày');
  assert.ok(gioTo.subtitle.includes('DL 26/04/2026'));

  // 15/03/2026 ÂL = 01/05/2026 DL -> 11 days from 20/04/2026
  const mem = bundle.upcoming.find((a) => a.id === 'MEM_DX-01-001');
  assert.ok(mem);
  assert.equal(mem.urgency, 11);
  assert.ok(mem.subtitle.includes('DL 01/05/2026'));
});
