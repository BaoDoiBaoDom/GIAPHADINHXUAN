import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_EVENTS, SEED_MEMBERS } from '../data/seedData';
import { SEED_MARRIAGES } from '../data/seedV42';
import { buildAlertsBundle, computeFiveGenScopeIds, daysUntilMonthDay } from './alerts';

test('daysUntilMonthDay computes exact wrap-around days', () => {
  const ref = new Date(2026, 2, 10); // 10/03/2026
  assert.equal(daysUntilMonthDay(3, 10, ref), 0);
  assert.equal(daysUntilMonthDay(3, 15, ref), 5);
  assert.ok(daysUntilMonthDay(3, 9, ref) >= 360);
});

test('computeFiveGenScopeIds collects anchor and nearby relatives within ±2 generations', () => {
  const anchor = SEED_MEMBERS.find((m) => m.generation === 3) ?? SEED_MEMBERS[0];
  const scope = computeFiveGenScopeIds(SEED_MEMBERS, SEED_MARRIAGES, anchor.id);
  assert.ok(scope.has(anchor.id));
  assert.ok(scope.size >= 2);
  for (const id of scope) {
    const member = SEED_MEMBERS.find((m) => m.id === id);
    assert.ok(member);
    assert.ok(Math.abs(member!.generation - anchor.generation) <= 2);
  }
});

test('buildAlertsBundle builds upcoming, missing, and respects seenIds for unreadCount', () => {
  const ref = new Date(2026, 2, 1); // 01/03/2026
  const bundle1 = buildAlertsBundle({
    members: SEED_MEMBERS,
    marriages: SEED_MARRIAGES,
    events: SEED_EVENTS,
    referenceDate: ref,
  });

  assert.ok(bundle1.upcoming.length > 0, 'should surface upcoming memorials/events/longevity');
  assert.equal(bundle1.unreadCount, bundle1.fresh.length);

  // Marking all fresh alerts as seen reduces unreadCount to 0 without affecting upcoming
  const seenIds = new Set(bundle1.fresh.map((a) => a.id));
  const bundle2 = buildAlertsBundle({
    members: SEED_MEMBERS,
    marriages: SEED_MARRIAGES,
    events: SEED_EVENTS,
    seenIds,
    referenceDate: ref,
  });
  assert.equal(bundle2.unreadCount, 0);
  assert.equal(bundle2.upcoming.length, bundle1.upcoming.length);
});

test('buildAlertsBundle flags missing data cleanly without polluting unreadCount', () => {
  const incompleteMembers = [
    {
      ...SEED_MEMBERS[0],
      id: 'DX-TEST-MISS',
      fullName: 'Đinh Xuân Thiếu Dữ Liệu',
      isLiving: false,
      birthYear: undefined,
      birthDate: undefined,
      lunarMemorialDate: undefined,
      deathDateSolar: undefined,
      burialPlace: undefined,
    },
  ];
  const bundle = buildAlertsBundle({
    members: incompleteMembers,
    marriages: [],
    events: [],
    isolatedIds: new Set(['DX-TEST-MISS']),
    referenceDate: new Date(2026, 2, 1),
  });

  assert.equal(bundle.unreadCount, 0);
  assert.equal(bundle.missing.length, 1);
  assert.deepEqual(bundle.missing[0].missingFields, [
    'Năm sinh',
    'Ngày giỗ',
    'Nơi an táng',
    'Chưa gắn quan hệ',
  ]);
});
