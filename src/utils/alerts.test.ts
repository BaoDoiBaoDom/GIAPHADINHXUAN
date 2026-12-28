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

test('computeFiveGenScopeIds & buildAlertsBundle include Mother, Grandmother, Wife, Maternal Grandparents, and Dâu/Rể even when raw generation is 1', () => {
  const ref = new Date(2026, 11, 28); // 28/12/2026 (cận Tết 2027)
  const base = {
    ...SEED_MEMBERS[0],
    isDeleted: false,
    birthDate: undefined,
    lunarMemorialDate: undefined,
    deathDateSolar: undefined,
    burialPlace: undefined,
    spouseIds: [],
    fatherId: undefined,
    motherId: undefined,
  };

  const family: typeof SEED_MEMBERS = [
    // Đời 12 (Ông bà nội) — Bà nội là Dâu bị raw generation = 1
    {
      ...base,
      id: 'GF_PAT',
      fullName: 'Đinh Xuân Ông Nội',
      gender: 'male',
      generation: 12,
      isLiving: false,
      birthYear: 1925,
      lunarMemorialDate: '05/12',
    },
    {
      ...base,
      id: 'GM_PAT',
      fullName: 'Nguyễn Thị Bà Nội',
      gender: 'female',
      generation: 1, // raw generation sai/mặc định cho Dâu!
      isLiving: true,
      birthYear: 1932, // 2027 tròn 95 tuổi (Điều 21 Luật NCT)
    },
    // Đời 12 (Ông bà ngoại) — raw generation = 1
    {
      ...base,
      id: 'GM_MAT',
      fullName: 'Trần Thị Bà Ngoại',
      gender: 'female',
      generation: 1,
      isLiving: true,
      birthYear: 1937, // 2027 tròn 90 tuổi (UBND Tỉnh/TP)
    },
    // Đời 13 (Cha, Mẹ, Bác, Bác dâu)
    {
      ...base,
      id: 'FATHER',
      fullName: 'Đinh Xuân Phượng',
      gender: 'male',
      generation: 13,
      fatherId: 'GF_PAT',
      // Cố tình để trống motherId để kiểm tra fallback qua hôn nhân của Ông nội -> Bà nội!
      isLiving: true,
      birthYear: 1957, // 2027 tròn 70 tuổi
    },
    {
      ...base,
      id: 'MOTHER',
      fullName: 'Phạm Thị Mẹ',
      gender: 'female',
      generation: 1, // raw generation = 1 (Dâu đời 13)!
      motherId: 'GM_MAT',
      isLiving: true,
      birthYear: 1962,
      birthDate: '02/01/1962', // 5 ngày nữa -> phải xuất hiện ở fresh!
    },
    {
      ...base,
      id: 'UNCLE',
      fullName: 'Đinh Xuân Lan',
      gender: 'male',
      generation: 13,
      fatherId: 'GF_PAT',
      isLiving: true,
      birthYear: 1952,
    },
    {
      ...base,
      id: 'AUNT_INLAW',
      fullName: 'Lê Thị Bác Dâu',
      gender: 'female',
      generation: 0, // raw generation = 0
      isLiving: true,
      birthYear: 1957, // 2027 tròn 70 tuổi
    },
    {
      ...base,
      id: 'EX_AUNT_DIVORCED',
      fullName: 'Võ Thị Vợ Cũ Bác',
      gender: 'female',
      generation: 1,
      isLiving: true,
      birthYear: 1957,
    },
    // Đời 14 (Bản thân Đinh Xuân Thái & Vợ là Dâu)
    {
      ...base,
      id: 'ME',
      fullName: 'Đinh Xuân Thái',
      gender: 'male',
      generation: 14,
      fatherId: 'FATHER',
      motherId: 'MOTHER',
      isLiving: true,
      birthYear: 1986,
      birthDate: '10/01/1986',
    },
    {
      ...base,
      id: 'WIFE',
      fullName: 'Hoàng Thị Vợ',
      gender: 'female',
      generation: 1, // raw generation = 1
      fatherId: 'FIL',
      isLiving: true,
      birthYear: 1988,
      birthDate: '04/01/1988', // 7 ngày nữa -> fresh!
    },
    {
      ...base,
      id: 'FIL',
      fullName: 'Hoàng Văn Bố Vợ',
      gender: 'male',
      generation: 1,
      isLiving: true,
      birthYear: 1957, // 2027 tròn 70 tuổi
    },
    // Đời 11 (Cụ cố = -3 đời, ngoài phạm vi 5 đời)
    {
      ...base,
      id: 'GGF_OUT',
      fullName: 'Đinh Xuân Cụ Cố',
      gender: 'male',
      generation: 11,
      isLiving: false,
      lunarMemorialDate: '01/12',
    },
  ];
  family[0].fatherId = 'GGF_OUT';

  const marriages: typeof SEED_MARRIAGES = [
    { id: 'M1', husbandId: 'GF_PAT', wifeId: 'GM_PAT', status: 'married', order: 1, visibility: 'public' },
    { id: 'M2', husbandId: 'FATHER', wifeId: 'MOTHER', status: 'married', order: 1, visibility: 'public' },
    { id: 'M3', husbandId: 'UNCLE', wifeId: 'AUNT_INLAW', status: 'married', order: 1, visibility: 'public' },
    { id: 'M4', husbandId: 'UNCLE', wifeId: 'EX_AUNT_DIVORCED', status: 'divorced', order: 2, visibility: 'public' },
    { id: 'M5', husbandId: 'ME', wifeId: 'WIFE', status: 'married', order: 1, visibility: 'public' },
  ];

  const scope = computeFiveGenScopeIds(family, marriages, 'ME');
  assert.equal(scope.has('ME'), true);
  assert.equal(scope.has('FATHER'), true, 'Cha phải nằm trong 5 đời');
  assert.equal(scope.has('MOTHER'), true, 'Mẹ (Dâu raw gen 1) phải nằm trong 5 đời');
  assert.equal(scope.has('GF_PAT'), true, 'Ông nội phải nằm trong 5 đời');
  assert.equal(scope.has('GM_PAT'), true, 'Bà nội (Dâu raw gen 1, liên kết qua hôn nhân) phải nằm trong 5 đời');
  assert.equal(scope.has('GM_MAT'), true, 'Bà ngoại (raw gen 1) phải nằm trong 5 đời');
  assert.equal(scope.has('WIFE'), true, 'Vợ (Dâu raw gen 1) phải nằm trong 5 đời');
  assert.equal(scope.has('FIL'), true, 'Bố vợ (raw gen 1) phải nằm trong 5 đời');
  assert.equal(scope.has('AUNT_INLAW'), true, 'Bác dâu (raw gen 0) phải nằm trong 5 đời');
  assert.equal(scope.has('EX_AUNT_DIVORCED'), false, 'Vợ cũ đã ly hôn (không phải mẹ ruột) không làm rối 5 đời');
  assert.equal(scope.has('GGF_OUT'), false, 'Cụ cố (-3 đời) ngoài phạm vi 5 đời');

  const bundle = buildAlertsBundle({
    members: family,
    marriages,
    events: [],
    myMemberId: 'ME',
    scope: 'five_gen',
    referenceDate: ref,
  });

  // Kiểm tra thông báo của Mẹ, Bà nội, Bà ngoại, Vợ, Bác dâu đều lên đầy đủ trong 5 đời
  assert.equal(
    bundle.fresh.some((i) => i.memberId === 'MOTHER' && i.kind === 'birthday'),
    true,
    'Sinh nhật Mẹ sắp tới phải xuất hiện trong cảnh báo Mới 5 đời'
  );
  assert.equal(
    bundle.fresh.some((i) => i.memberId === 'GM_PAT' && i.kind === 'longevity'),
    true,
    'Mừng thọ Bà nội (95 tuổi Tết 2027) phải xuất hiện trong cảnh báo 5 đời'
  );
  assert.equal(
    bundle.fresh.some((i) => i.memberId === 'GM_MAT' && i.kind === 'longevity'),
    true,
    'Mừng thọ Bà ngoại (90 tuổi Tết 2027) phải xuất hiện trong cảnh báo 5 đời'
  );
  assert.equal(
    bundle.fresh.some((i) => i.memberId === 'WIFE' && i.kind === 'birthday'),
    true,
    'Sinh nhật Vợ phải xuất hiện trong cảnh báo 5 đời'
  );
  assert.equal(
    bundle.fresh.some((i) => i.memberId === 'AUNT_INLAW' && i.kind === 'longevity'),
    true,
    'Mừng thọ Bác dâu phải xuất hiện trong cảnh báo 5 đời'
  );
  assert.equal(
    bundle.upcoming.some((i) => i.memberId === 'EX_AUNT_DIVORCED' || i.memberId === 'GGF_OUT'),
    false
  );
});


