import test from 'node:test';
import assert from 'node:assert/strict';
import type { LineageInfo, Marriage, Member, MemberPrivatePii } from '../types/genealogy';
import {
  buildFamilyRelationIndex,
  evaluateMemberSmartMatch,
  isSensitiveSearchQuery,
  parseSmartSearchQuery,
  splitHighlightSegments,
} from './smartSearch';

function makeMember(partial: Partial<Member> & Pick<Member, 'id' | 'fullName'>): Member {
  return {
    gender: 'male',
    generation: 4,
    branch: 'Chi 1',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    ...partial,
  };
}

function makeLineage(
  doi: number,
  isBloodDinhXuan: boolean,
  isInLawDinhXuan: boolean
): LineageInfo {
  return {
    doi,
    effectiveDoi: doi,
    doiLabel: `Đời ${doi}`,
    dongHoId: isBloodDinhXuan ? 'dx' : 'other',
    dongHoName: isBloodDinhXuan ? 'Họ Đinh Xuân' : 'Ngoại tộc',
    dongHoColor: '#8B261D',
    isBloodDinhXuan,
    isMaternalDinhXuan: false,
    maternalDoi: null,
    isInLawDinhXuan,
    isInLawOnly: isInLawDinhXuan && !isBloodDinhXuan,
    inLawLabel: isInLawDinhXuan ? 'Dâu/Rể' : '',
    inLawDoi: isInLawDinhXuan ? doi : null,
    hasCycle: false,
    customTags: [],
  };
}

function makeFixture() {
  const members: Member[] = [
    makeMember({
      id: 'DX-01-001',
      fullName: 'Đinh Xuân Tổ',
      generation: 1,
      isLiving: false,
      birthYear: 1850,
      deathYear: 1920,
      lunarMemorialDate: '15/08',
      hometown: 'Nghệ An',
    }),
    makeMember({
      id: 'DX-04-001',
      fullName: 'Đinh Xuân Thái',
      otherName: 'Tự Minh Đức',
      generation: 4,
      branch: 'Chi 2',
      fatherId: 'DX-03-001',
      birthYear: 1986,
      province: 'TP. Hồ Chí Minh',
      occupation: 'Kỹ sư phần mềm',
      isLiving: true,
    }),
    makeMember({
      id: 'DX-03-001',
      fullName: 'Đinh Xuân Hải',
      generation: 3,
      branch: 'Chi 2',
      birthYear: 1952,
      province: 'Nghệ An',
      occupation: 'Giáo dục',
      isLiving: true,
    }),
    makeMember({
      id: 'INLAW-01',
      fullName: 'Nguyễn Thị Mai Lan',
      gender: 'female',
      generation: 4,
      branch: 'Chi 2',
      birthYear: 1988,
      province: 'TP. Hồ Chí Minh',
      isLiving: true,
    }),
    makeMember({
      id: 'DX-05-001',
      fullName: 'Đinh Xuân Bảo An',
      generation: 5,
      branch: 'Chi 2',
      fatherId: 'DX-04-001',
      motherId: 'INLAW-01',
      birthYear: 2016,
      province: 'TP. Hồ Chí Minh',
      isLiving: true,
    }),
  ];

  const marriages: Marriage[] = [
    {
      id: 'M1',
      husbandId: 'DX-04-001',
      wifeId: 'INLAW-01',
      status: 'married',
      order: 1,
      visibility: 'public',
    },
  ];

  const lineageMap: Record<string, LineageInfo> = {
    'DX-01-001': makeLineage(1, true, false),
    'DX-03-001': makeLineage(3, true, false),
    'DX-04-001': makeLineage(4, true, false),
    'INLAW-01': makeLineage(4, false, true),
    'DX-05-001': makeLineage(5, true, false),
  };

  const piiMap: Record<string, MemberPrivatePii> = {
    'DX-04-001': {
      memberId: 'DX-04-001',
      phone: '0901.234 567',
      email: 'thaidx86@gmail.com',
    },
  };

  return {
    members,
    marriages,
    lineageMap,
    piiMap,
    memberById: new Map(members.map((m) => [m.id, m])),
    relations: buildFamilyRelationIndex(members, marriages),
  };
}

test('Smart search handles GAS-parity phone/email normalization and prevents guest PII leaks', () => {
  const { memberById, lineageMap, piiMap, relations } = makeFixture();
  const thai = memberById.get('DX-04-001')!;

  const phoneHit = evaluateMemberSmartMatch(thai, '+84 901 234 567', memberById, lineageMap, piiMap['DX-04-001'], undefined, relations);
  assert.equal(phoneHit.matched, true);
  assert.ok(phoneHit.score >= 120);
  assert.ok(phoneHit.matchReason.includes('SĐT'));

  const emailHit = evaluateMemberSmartMatch(thai, 'thaidx86', memberById, lineageMap, piiMap['DX-04-001'], undefined, relations);
  assert.equal(emailHit.matched, true);
  assert.ok(emailHit.matchReason.includes('Gmail'));

  // Guest without PII must NEVER match email or phone
  const guestLeak = evaluateMemberSmartMatch(thai, 'thaidx86@gmail.com', memberById, lineageMap, null, undefined, relations);
  assert.equal(guestLeak.matched, false);
});

test('Smart search supports initials, typo-tolerance, spouse/parent/child relation queries', () => {
  const { memberById, lineageMap, relations } = makeFixture();
  const thai = memberById.get('DX-04-001')!;
  const lan = memberById.get('INLAW-01')!;
  const an = memberById.get('DX-05-001')!;

  // Initials: "dxt" -> Đinh Xuân Thái
  const initHit = evaluateMemberSmartMatch(thai, 'dxt', memberById, lineageMap, null, undefined, relations);
  assert.equal(initHit.matched, true);
  assert.ok(initHit.matchReason.includes('Viết tắt'));

  // Typo tolerance: "thay" or "ky sy"
  const fuzzyHit = evaluateMemberSmartMatch(thai, 'dinh xuan thaai', memberById, lineageMap, null, undefined, relations);
  assert.equal(fuzzyHit.matched, true);

  // Spouse lookup: "vợ Thái" -> Nguyễn Thị Mai Lan
  const spouseHit = evaluateMemberSmartMatch(lan, 'vợ Thái', memberById, lineageMap, null, undefined, relations);
  assert.equal(spouseHit.matched, true);
  assert.ok(spouseHit.matchReason.includes('Vợ của'));

  // Parent lookup: "con ông Thái" -> Đinh Xuân Bảo An
  const parentHit = evaluateMemberSmartMatch(an, 'con ông Thái', memberById, lineageMap, null, undefined, relations);
  assert.equal(parentHit.matched, true);
  assert.ok(parentHit.matchReason.includes('Con của'));

  // Reverse child lookup: searching child's name finds parent
  const childHit = evaluateMemberSmartMatch(thai, 'Bảo An', memberById, lineageMap, null, undefined, relations);
  assert.equal(childHit.matched, true);
  assert.ok(childHit.matchReason.includes('Cha của'));
});

test('parseSmartSearchQuery extracts natural Vietnamese structured criteria cleanly', () => {
  const { memberById, lineageMap, relations } = makeFixture();

  const p1 = parseSmartSearchQuery('đời 5 còn sống');
  assert.equal(p1.doi, 5);
  assert.equal(p1.status, 'living');
  assert.equal(evaluateMemberSmartMatch(memberById.get('DX-05-001')!, p1, memberById, lineageMap, null, undefined, relations).matched, true);
  assert.equal(evaluateMemberSmartMatch(memberById.get('DX-04-001')!, p1, memberById, lineageMap, null, undefined, relations).matched, false);

  const p2 = parseSmartSearchQuery('1980-1990 chi 2');
  assert.deepEqual(p2.birthYearRange, [1980, 1990]);
  assert.equal(p2.branchToken, '2');
  assert.equal(evaluateMemberSmartMatch(memberById.get('DX-04-001')!, p2, memberById, lineageMap, null, undefined, relations).matched, true);
  assert.equal(evaluateMemberSmartMatch(memberById.get('DX-03-001')!, p2, memberById, lineageMap, null, undefined, relations).matched, false);

  const p3 = parseSmartSearchQuery('giỗ 15/8');
  assert.deepEqual(p3.memorialDayMonth, { day: 15, month: 8 });
  assert.equal(evaluateMemberSmartMatch(memberById.get('DX-01-001')!, p3, memberById, lineageMap, null, undefined, relations).matched, true);

  const p4 = parseSmartSearchQuery('dâu rể');
  assert.equal(p4.lineageGroup, 'inlaw');
  assert.equal(evaluateMemberSmartMatch(memberById.get('INLAW-01')!, p4, memberById, lineageMap, null, undefined, relations).matched, true);
  assert.equal(evaluateMemberSmartMatch(memberById.get('DX-04-001')!, p4, memberById, lineageMap, null, undefined, relations).matched, false);

  const p5 = parseSmartSearchQuery('thượng thọ');
  assert.equal(p5.ageRange?.min, 70);
  assert.equal(evaluateMemberSmartMatch(memberById.get('DX-03-001')!, p5, memberById, lineageMap, null, undefined, relations).matched, true);
});

test('splitHighlightSegments maps accent-insensitive matches back to original Vietnamese text', () => {
  const segs = splitHighlightSegments('Đinh Xuân Thái', 'thai');
  const highlighted = segs.filter((s) => s.highlight).map((s) => s.text);
  assert.deepEqual(highlighted, ['Thái']);

  const segs2 = splitHighlightSegments('Đinh Xuân Hải', 'dinh hai');
  assert.deepEqual(
    segs2.filter((s) => s.highlight).map((s) => s.text),
    ['Đinh', 'Hải']
  );
});

test('isSensitiveSearchQuery blocks phone, email, and CCCD strings from search history', () => {
  assert.equal(isSensitiveSearchQuery('0901234567'), true);
  assert.equal(isSensitiveSearchQuery('+84 901 234 567'), true);
  assert.equal(isSensitiveSearchQuery('thaidx86@gmail.com'), true);
  assert.equal(isSensitiveSearchQuery('079086001234'), true);
  assert.equal(isSensitiveSearchQuery('Đinh Xuân Thái'), false);
  assert.equal(isSensitiveSearchQuery('đời 5'), false);
});
