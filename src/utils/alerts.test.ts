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

test('buildAlertsBundle scopes strictly to 5 generations, adds upcoming birthdays, and suppresses noisy non-milestone longevity', () => {
  const ref = new Date(2026, 2, 10); // 10/03/2026
  const customMembers = [
    {
      ...SEED_MEMBERS[0],
      id: 'G10-ANCHOR',
      fullName: 'Đinh Xuân Gốc',
      generation: 10,
      isLiving: true,
      birthYear: 1986,
      birthDate: '18/03/1986', // 8 ngày nữa -> vào cả upcoming và fresh
    },
    {
      ...SEED_MEMBERS[0],
      id: 'G9-FATHER',
      fullName: 'Đinh Xuân Cha',
      generation: 9,
      isLiving: true,
      birthYear: 1953, // 73 tuổi (không phải mốc chẵn 5 năm) -> có trong upcoming nhưng KHÔNG spam chuông fresh
      birthDate: '02/04/1953', // 23 ngày nữa -> có trong upcoming (<=30d) nhưng không spam chuông fresh (>14d)
    },
    {
      ...SEED_MEMBERS[0],
      id: 'G14-FAR',
      fullName: 'Đinh Xuân Xa Đời',
      generation: 14,
      isLiving: true,
      birthYear: 1946, // 80 tuổi mốc chẵn nhưng ngoài phạm vi 5 đời!
      birthDate: '12/03/1946',
    },
  ];
  customMembers[0].fatherId = 'G9-FATHER';

  const bundle = buildAlertsBundle({
    members: customMembers,
    marriages: [],
    events: [],
    myMemberId: 'G10-ANCHOR',
    scope: 'five_gen',
    referenceDate: ref,
  });

  // Chỉ gồm 2 người trong phạm vi 5 đời (loại trừ G14-FAR)
  assert.equal(bundle.scopeMemberCount, 2);
  assert.equal(
    bundle.upcoming.some((item) => item.memberId === 'G14-FAR'),
    false,
    'far-generation member must be excluded in five_gen scope'
  );

  // Sinh nhật 8 ngày nữa của G10-ANCHOR vào cả upcoming và fresh
  assert.equal(
    bundle.fresh.some((item) => item.kind === 'birthday' && item.memberId === 'G10-ANCHOR'),
    true
  );

  // Sinh nhật 23 ngày nữa & mừng thọ 73 tuổi (không chẵn 5 năm) chỉ nằm ở upcoming, không làm ồn chuông fresh
  assert.equal(
    bundle.upcoming.some((item) => item.kind === 'longevity' && item.memberId === 'G9-FATHER'),
    true
  );
  assert.equal(
    bundle.fresh.some((item) => item.memberId === 'G9-FATHER'),
    false
  );
});

