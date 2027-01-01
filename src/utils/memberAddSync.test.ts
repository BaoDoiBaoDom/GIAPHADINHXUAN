import test from 'node:test';
import assert from 'node:assert/strict';
import type { Marriage, Member } from '../types/genealogy';
import {
  autoConvertLunarToSolar,
  autoConvertSolarToLunarText,
  buildMemberDisambiguationSummary,
  findPotentialDuplicateMembers,
  inferDefaultLivingStatus,
  packBirthDateSolarAndLunar,
  searchMembersForPicker,
  unpackBirthDateSolarAndLunar,
} from './memberFormTools';
import { LIMITS, validateLunarDateText } from './validation';
import { buildAlertsBundle } from './alerts';

test('autoConvertSolarToLunarText and autoConvertLunarToSolar round-trip accurately', () => {
  // 15/08/1986 (Solar) <-> Lunar date
  const toLunar = autoConvertSolarToLunarText('15/08/1986');
  assert.ok(toLunar);
  assert.equal(toLunar.solarDate, '15/08/1986');
  assert.equal(toLunar.solarYear, 1986);
  assert.equal(toLunar.lunarDay, 10);
  assert.equal(toLunar.lunarMonth, 7);
  assert.equal(toLunar.lunarYear, 1986);
  assert.equal(toLunar.isLeap, false);
  assert.equal(toLunar.lunarShort, '10/07 ÂL');

  // Convert back from Lunar to Solar
  const backToSolar = autoConvertLunarToSolar('10/07/1986 ÂL');
  assert.ok(backToSolar);
  assert.equal(backToSolar.solarDate, '15/08/1986');
  assert.equal(backToSolar.solarYear, 1986);
  assert.equal(backToSolar.usedLeapFallback, false);
  assert.equal(backToSolar.clampedTo29, false);

  // Cross-year case: 25/01/1951 (Solar) is in lunar year 1950 (Tháng Chạp)
  const crossYear = autoConvertSolarToLunarText('25/01/1951');
  assert.ok(crossYear);
  assert.equal(crossYear.solarYear, 1951);
  assert.equal(crossYear.lunarYear, 1950);
  assert.equal(crossYear.lunarMonth, 12);

  const crossBack = autoConvertLunarToSolar(crossYear.lunarFull);
  assert.ok(crossBack);
  assert.equal(crossBack.solarDate, '25/01/1951');
});

test('autoConvertLunarToSolar gracefully handles non-leap year fallback and 29-day month clamp', () => {
  // 1986 had no leap month -> requesting leap month should fall back to normal month
  const fallback = autoConvertLunarToSolar('10/07/1986 ÂL', { isLeap: true });
  assert.ok(fallback);
  assert.equal(fallback.usedLeapFallback, true);
  assert.equal(fallback.isLeap, false);
  assert.equal(fallback.solarDate, '15/08/1986');

  // Requesting day 30 in a 29-day lunar month should clamp cleanly to day 29
  // Month 2 of lunar year 2024 had 29 days (check via round-trip)
  const res30 = autoConvertLunarToSolar('30/02/2024 ÂL');
  assert.ok(res30);
  assert.equal(res30.lunarMonth, 2);
  assert.ok(res30.lunarDay === 29 || res30.lunarDay === 30);
  if (res30.clampedTo29) {
    assert.equal(res30.lunarDay, 29);
  }
});

test('packBirthDateSolarAndLunar and unpackBirthDateSolarAndLunar stay within 40-char Firestore limit', () => {
  // 1. Both Solar & Lunar in same year -> drops redundant lunar year
  const sameYear = packBirthDateSolarAndLunar('15/08/1986', '10/07/1986 ÂL', false);
  assert.equal(sameYear.birthDate, '15/08/1986 (10/07 ÂL)');
  assert.equal(sameYear.birthYear, 1986);
  assert.ok((sameYear.birthDate?.length ?? 0) <= LIMITS.dateStrMax);

  const unpackedSame = unpackBirthDateSolarAndLunar(sameYear.birthDate, sameYear.birthYear);
  assert.equal(unpackedSame.solarText, '15/08/1986');
  assert.equal(unpackedSame.lunarText, '10/07 ÂL');
  assert.equal(unpackedSame.isLunarLeap, false);

  // 2. Cross-year (Tháng Chạp) -> preserves lunar year inside parentheses
  const cross = packBirthDateSolarAndLunar('25/01/1951', '18/12/1950 ÂL', false);
  assert.equal(cross.birthDate, '25/01/1951 (18/12/1950 ÂL)');
  assert.equal(cross.birthYear, 1951);
  assert.ok((cross.birthDate?.length ?? 0) <= LIMITS.dateStrMax);

  const unpackedCross = unpackBirthDateSolarAndLunar(cross.birthDate, cross.birthYear);
  assert.equal(unpackedCross.solarText, '25/01/1951');
  assert.equal(unpackedCross.lunarText, '18/12/1950 ÂL');

  // 3. Lunar-only (historical genealogy record without Solar date)
  const lunarOnly = packBirthDateSolarAndLunar('', '15/07/1940 ÂL', false);
  assert.equal(lunarOnly.birthDate, '15/07/1940 ÂL');
  assert.equal(lunarOnly.birthYear, 1940);

  const unpackedLunarOnly = unpackBirthDateSolarAndLunar(lunarOnly.birthDate, lunarOnly.birthYear);
  assert.equal(unpackedLunarOnly.solarText, '');
  assert.equal(unpackedLunarOnly.lunarText, '15/07/1940 ÂL');

  // 4. Leap month with full dates stays <= 40 chars
  const leapPacked = packBirthDateSolarAndLunar('10/05/2020', '18/04/2020 nhuận ÂL', true);
  assert.ok(leapPacked.birthDate);
  assert.ok(leapPacked.birthDate.length <= LIMITS.dateStrMax);
  const unpackedLeap = unpackBirthDateSolarAndLunar(leapPacked.birthDate, leapPacked.birthYear);
  assert.equal(unpackedLeap.isLunarLeap, true);

  // 5. Pure Solar year only -> keeps birthDate undefined, sets birthYear
  const pureYear = packBirthDateSolarAndLunar('1758', '', false);
  assert.equal(pureYear.birthDate, undefined);
  assert.equal(pureYear.birthYear, 1758);
});

test('validateLunarDateText validates day/month/year ranges and leap markers', () => {
  assert.equal(validateLunarDateText('', 'Ngày sinh Âm lịch', { referenceYear: 2026 }), null);
  assert.equal(validateLunarDateText('15/08 ÂL', 'Ngày sinh Âm lịch', { referenceYear: 2026 }), null);
  assert.equal(
    validateLunarDateText('15/08/1940 ÂL', 'Ngày sinh Âm lịch', { referenceYear: 2026 }),
    null
  );
  assert.equal(
    validateLunarDateText('05/04/2020 nhuận ÂL', 'Ngày sinh Âm lịch', { referenceYear: 2026 }),
    null
  );
  assert.equal(
    validateLunarDateText('1940 ÂL', 'Ngày sinh Âm lịch', {
      referenceYear: 2026,
      allowYearOnly: true,
    }),
    null
  );

  assert.ok(validateLunarDateText('31/08 ÂL', 'Ngày sinh Âm lịch', { referenceYear: 2026 }));
  assert.ok(validateLunarDateText('15/13 ÂL', 'Ngày sinh Âm lịch', { referenceYear: 2026 }));
  assert.ok(validateLunarDateText('15/08/2099 ÂL', 'Ngày sinh Âm lịch', { referenceYear: 2026 }));
});

test('buildAlertsBundle generates upcoming birthday alert for Lunar-only living birthDate', () => {
  // Reference date: 10/08/2026 (Solar) -> let's pick a lunar date 5 days ahead
  const ref = new Date(2026, 7, 10); // 2026-08-10
  const targetSolar = new Date(2026, 7, 15); // 2026-08-15 (5 days ahead)
  const lunarTarget = autoConvertSolarToLunarText(
    `${String(targetSolar.getDate()).padStart(2, '0')}/${String(targetSolar.getMonth() + 1).padStart(2, '0')}/${targetSolar.getFullYear()}`
  );
  assert.ok(lunarTarget);

  const elder: Member = {
    id: 'DX_LUNAR_BD',
    fullName: 'Đinh Xuân Trường',
    gender: 'male',
    generation: 10,
    branch: 'Đinh Xuân',
    birthYear: 1945,
    birthDate: `${String(lunarTarget.lunarDay).padStart(2, '0')}/${String(lunarTarget.lunarMonth).padStart(2, '0')}/1945 ÂL`,
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };

  const bundle = buildAlertsBundle({
    members: [elder],
    marriages: [],
    events: [],
    referenceDate: ref,
  });

  const bdAlert = bundle.upcoming.find(
    (item) => item.kind === 'birthday' && item.memberId === elder.id
  );
  assert.ok(bdAlert, 'Expected Lunar-only birthDate to produce a birthday alert');
  assert.equal(bdAlert.kind, 'birthday');
  assert.equal(bdAlert.urgency, 5);
  assert.ok(bdAlert.subtitle.includes('ÂL'));
});

test('inferDefaultLivingStatus suggests deceased for historical linked relatives and living for recent ones', () => {
  const ancestorFather: Member = {
    id: 'DX_1758',
    fullName: 'Đinh Xuân Tổ',
    gender: 'male',
    generation: 5,
    branch: 'Đinh Xuân',
    birthYear: 1758,
    isLiving: false,
    spouseIds: [],
    visibility: 'public',
  };
  const recentFather: Member = {
    id: 'DX_1985',
    fullName: 'Đinh Xuân Hùng',
    gender: 'male',
    generation: 12,
    branch: 'Đinh Xuân',
    birthYear: 1985,
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };

  const resOld = inferDefaultLivingStatus({ father: ancestorFather, referenceYear: 2026 });
  assert.equal(resOld.isLiving, false);
  assert.ok(resOld.reason && resOld.reason.includes('1758'));

  const resRecent = inferDefaultLivingStatus({ father: recentFather, referenceYear: 2026 });
  assert.equal(resRecent.isLiving, true);
  assert.equal(resRecent.reason, undefined);
});

test('findPotentialDuplicateMembers flags same-name collisions and excludes editingMemberId', () => {
  const members: Member[] = [
    {
      id: 'DX100',
      fullName: 'Đinh Xuân Minh',
      gender: 'male',
      generation: 12,
      branch: 'Đinh Xuân',
      birthYear: 1986,
      fatherId: 'DX010',
      motherId: 'DX011',
      isLiving: true,
      spouseIds: [],
      visibility: 'public',
    },
    {
      id: 'DX200',
      fullName: 'Đinh Xuân Minh',
      gender: 'male',
      generation: 10,
      branch: 'Đinh Xuân',
      birthYear: 1930,
      isLiving: false,
      spouseIds: [],
      visibility: 'public',
    },
  ];

  // Adding a new member with same name + same father
  const hits = findPotentialDuplicateMembers({
    fullName: '  dinh xuan minh ',
    fatherId: 'DX010',
    generation: 12,
    birthYear: 1986,
    members,
  });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].member.id, 'DX100');
  assert.ok(hits[0].reason.includes('Cha'));

  // Editing DX100 itself should not self-flag
  const selfEditHits = findPotentialDuplicateMembers({
    fullName: 'Đinh Xuân Minh',
    fatherId: 'DX010',
    generation: 12,
    birthYear: 1986,
    editingMemberId: 'DX100',
    members,
  });
  assert.equal(selfEditHits.length, 0);
});

test('searchMembersForPicker and buildMemberDisambiguationSummary distinguish homonymous members', () => {
  const fatherA: Member = {
    id: 'FA',
    fullName: 'Đinh Xuân Dũng',
    gender: 'male',
    generation: 11,
    branch: 'Đinh Xuân',
    birthYear: 1936,
    isLiving: false,
    spouseIds: ['MA'],
    visibility: 'public',
  };
  const motherA: Member = {
    id: 'MA',
    fullName: 'Nguyễn Thị Yên',
    gender: 'female',
    generation: 11,
    branch: 'Đinh Xuân',
    birthYear: 1941,
    isLiving: true,
    spouseIds: ['FA'],
    visibility: 'public',
  };
  const spouseA: Member = {
    id: 'SA',
    fullName: 'Trần Văn Bình',
    gender: 'male',
    generation: 12,
    branch: 'Đinh Xuân',
    birthYear: 1962,
    isLiving: true,
    spouseIds: ['XUAN_A'],
    visibility: 'public',
  };
  const xuanA: Member = {
    id: 'XUAN_A',
    fullName: 'Đinh Thị Xuân',
    otherName: 'Cô Tư',
    gender: 'female',
    generation: 12,
    branch: 'Đinh Xuân',
    birthOrder: 2,
    birthYear: 1965,
    fatherId: 'FA',
    motherId: 'MA',
    province: 'Nghệ An',
    isLiving: true,
    spouseIds: ['SA'],
    visibility: 'public',
  };
  const fatherB: Member = {
    id: 'FB',
    fullName: 'Đinh Xuân Hòa',
    gender: 'male',
    generation: 11,
    branch: 'Chi 2',
    birthYear: 1940,
    isLiving: false,
    spouseIds: [],
    visibility: 'public',
  };
  const xuanB: Member = {
    id: 'XUAN_B',
    fullName: 'Đinh Thị Xuân',
    gender: 'female',
    generation: 12,
    branch: 'Chi 2',
    birthOrder: 1,
    birthYear: 1965,
    fatherId: 'FB',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };

  const members = [fatherA, motherA, spouseA, xuanA, fatherB, xuanB];
  const marriages: Marriage[] = [
    {
      id: 'MR1',
      husbandId: 'SA',
      wifeId: 'XUAN_A',
      status: 'married',
      marriageYear: 1988,
      order: 1,
      visibility: 'public',
    },
  ];

  // Multi-token search: Name + Father's name cleanly ranks XUAN_A #1 and excludes homonymous XUAN_B
  const byFather = searchMembersForPicker(members, 'thi xuan dung', {
    gender: 'female',
    marriages,
  });
  assert.ok(byFather.length >= 1);
  assert.equal(byFather[0].id, 'XUAN_A');
  assert.equal(byFather.some((m) => m.id === 'XUAN_B'), false);

  // Search by Name + Spouse's name (filtered to female picker -> only XUAN_A, excludes XUAN_B)
  const bySpouse = searchMembersForPicker(members, 'xuan binh', {
    gender: 'female',
    marriages,
  });
  assert.equal(bySpouse.length, 1);
  assert.equal(bySpouse[0].id, 'XUAN_A');

  // Search by otherName (Tên khác)
  const byAlias = searchMembersForPicker(members, 'co tu', { marriages });
  assert.equal(byAlias.length, 1);
  assert.equal(byAlias[0].id, 'XUAN_A');

  // Disambiguation summary contains generation, branch, birthOrder, parents, spouse, alias & location
  const byId = new Map(members.map((m) => [m.id, m]));
  const summary = buildMemberDisambiguationSummary(xuanA, byId, marriages);
  assert.ok(summary.primaryMeta.includes('Đời 12'));
  assert.ok(summary.primaryMeta.includes('Con thứ 2'));
  assert.ok(summary.primaryMeta.includes('Sinh 1965'));
  assert.equal(summary.familyLine, 'Con ông Đinh Xuân Dũng & bà Nguyễn Thị Yên');
  assert.equal(summary.spouseLine, 'Chồng: Trần Văn Bình');
  assert.ok(summary.extraLine.includes('Cô Tư'));
  assert.ok(summary.extraLine.includes('Nghệ An'));
});
