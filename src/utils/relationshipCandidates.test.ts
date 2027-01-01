import test from 'node:test';
import assert from 'node:assert/strict';
import type { Marriage, Member } from '../types/genealogy';
import {
  getRelationPickerCandidates,
  inspectLinkCandidateWarning,
} from './relationshipCandidates';
import {
  planLinkParentChild,
  planLinkSibling,
  planLinkSpouseMarriage,
} from './relationshipEngine';

function mkMember(overrides: Partial<Member> & { id: string; fullName: string }): Member {
  return {
    gender: 'male',
    generation: 10,
    branch: 'Đinh Xuân',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    ...overrides,
  };
}

function mkMarriage(id: string, husbandId: string, wifeId: string, status: Marriage['status'] = 'married'): Marriage {
  return {
    id,
    husbandId,
    wifeId,
    status,
    order: 1,
    visibility: 'public',
  };
}

test('Picking Mother when Father is linked prioritizes Father wives (Tier 1) and excludes cycles/distant noise', () => {
  const distantAncestor = mkMember({
    id: 'ANC_F1',
    fullName: 'Cụ Bà Đời 2',
    gender: 'female',
    generation: 2,
    birthYear: 1710,
    isLiving: false,
  });
  const father = mkMember({
    id: 'F1',
    fullName: 'Đinh Xuân Dũng',
    gender: 'male',
    generation: 11,
    birthYear: 1955,
    spouseIds: ['M1', 'M2'],
  });
  const wife1 = mkMember({
    id: 'M1',
    fullName: 'Nguyễn Thị Yên',
    gender: 'female',
    generation: 11,
    birthYear: 1958,
    spouseIds: ['F1'],
  });
  const wife2 = mkMember({
    id: 'M2',
    fullName: 'Trần Thị Kế',
    gender: 'female',
    generation: 11,
    birthYear: 1962,
    spouseIds: ['F1'],
  });
  const child = mkMember({
    id: 'C1',
    fullName: 'Đinh Xuân Minh',
    gender: 'male',
    generation: 12,
    birthYear: 1984,
    fatherId: 'F1',
  });
  const grandDaughter = mkMember({
    id: 'GC1',
    fullName: 'Đinh Thị Cháu',
    gender: 'female',
    generation: 13,
    birthYear: 2012,
    fatherId: 'C1',
  });
  const orphanLady = mkMember({
    id: 'ORPHAN_F',
    fullName: 'Lê Thị Rời',
    gender: 'female',
    generation: 11,
    birthYear: 1960,
  });

  const members = [distantAncestor, father, wife1, wife2, child, grandDaughter, orphanLady];
  const marriages = [
    mkMarriage('MR1', 'F1', 'M1', 'first_wife'),
    mkMarriage('MR2', 'F1', 'M2', 'concubine'),
  ];

  const bundle = getRelationPickerCandidates(members, marriages, {
    role: 'mother',
    subjectId: child.id,
    subjectGender: child.gender,
    subjectGeneration: child.generation,
    subjectBirthYear: child.birthYear,
    subjectBranch: child.branch,
    subjectFatherId: child.fatherId,
  });

  // Tier 1 must put both Father's wives at the very top!
  const tier1Ids = bundle.recommended.filter((c) => c.tier === 1).map((c) => c.member.id);
  assert.deepEqual(tier1Ids.sort(), ['M1', 'M2']);
  assert.ok(bundle.recommended[0].reasonLabel.includes('Vợ của Cha'));

  // Descendant GC1 and Father F1 must NEVER appear in recommended OR extended!
  const allShownIds = [...bundle.recommended, ...bundle.extended].map((c) => c.member.id);
  assert.equal(allShownIds.includes('GC1'), false);
  assert.equal(allShownIds.includes('F1'), false);

  // Distant Đời 2 ancestor must NOT pollute recommended (only in extended with age warning)
  assert.equal(bundle.recommended.some((c) => c.member.id === 'ANC_F1'), false);
  const ancExt = bundle.extended.find((c) => c.member.id === 'ANC_F1');
  assert.ok(ancExt);
  assert.ok(ancExt.warningLabel?.includes('Chênh lệch tuổi'));
});

test('Picking Child prioritizes spouse unlinked child & orphans, hides already-fathered children by default, and excludes ancestors', () => {
  const grandFather = mkMember({
    id: 'GF',
    fullName: 'Ông Nội',
    gender: 'male',
    generation: 10,
    birthYear: 1930,
  });
  const father = mkMember({
    id: 'F1',
    fullName: 'Đinh Xuân Cha',
    gender: 'male',
    generation: 11,
    birthYear: 1960,
    fatherId: 'GF',
    spouseIds: ['M1'],
  });
  const mother = mkMember({
    id: 'M1',
    fullName: 'Nguyễn Thị Mẹ',
    gender: 'female',
    generation: 11,
    birthYear: 1962,
    spouseIds: ['F1'],
  });
  const spouseChildNoFather = mkMember({
    id: 'C_MOM',
    fullName: 'Đinh Xuân An',
    gender: 'male',
    generation: 12,
    birthYear: 1988,
    motherId: 'M1',
  });
  const orphanChild = mkMember({
    id: 'C_ORPHAN',
    fullName: 'Đinh Thị Mồ Côi',
    gender: 'female',
    generation: 12,
    birthYear: 1990,
  });
  const otherFather = mkMember({
    id: 'F_OTHER',
    fullName: 'Đinh Xuân Khác',
    gender: 'male',
    generation: 11,
    birthYear: 1958,
  });
  const takenChild = mkMember({
    id: 'C_TAKEN',
    fullName: 'Đinh Xuân Đã Có Cha',
    gender: 'male',
    generation: 12,
    birthYear: 1989,
    fatherId: 'F_OTHER',
  });

  const members = [grandFather, father, mother, spouseChildNoFather, orphanChild, otherFather, takenChild];
  const marriages = [mkMarriage('MR1', 'F1', 'M1')];

  const bundle = getRelationPickerCandidates(members, marriages, {
    role: 'child',
    subjectId: father.id,
    subjectGender: father.gender,
    subjectGeneration: father.generation,
    subjectBirthYear: father.birthYear,
    subjectBranch: father.branch,
    subjectFatherId: father.fatherId,
    subjectSpouseIds: ['M1'],
  });

  // Tier 1: spouse's child missing Father
  assert.equal(bundle.recommended[0].member.id, 'C_MOM');
  assert.equal(bundle.recommended[0].tier, 1);

  // Tier 2: orphan child
  assert.ok(bundle.recommended.some((c) => c.member.id === 'C_ORPHAN' && c.tier === 2));

  // Already-fathered child is NOT in recommended; only in extended with wouldReplaceParent warning
  assert.equal(bundle.recommended.some((c) => c.member.id === 'C_TAKEN'), false);
  const takenExt = bundle.extended.find((c) => c.member.id === 'C_TAKEN');
  assert.ok(takenExt);
  assert.equal(takenExt.wouldReplaceParent, true);
  assert.ok(takenExt.warningLabel?.includes('Đinh Xuân Khác'));

  // Ancestor GF & Spouse M1 are hard-excluded everywhere
  const allShownIds = [...bundle.recommended, ...bundle.extended].map((c) => c.member.id);
  assert.equal(allShownIds.includes('GF'), false);
  assert.equal(allShownIds.includes('M1'), false);

  // inspectLinkCandidateWarning flags takenChild clearly
  const warn = inspectLinkCandidateWarning('C_TAKEN', members, marriages, {
    role: 'child',
    subjectId: father.id,
    subjectGender: 'male',
  });
  assert.equal(warn.wouldReplaceParent, true);
  assert.equal(warn.existingParentName, 'Đinh Xuân Khác');
});

test('Picking Spouse prioritizes co-parent of shared child, excludes siblings/ancestors/descendants, and flags married profiles', () => {
  const dad = mkMember({ id: 'DAD', fullName: 'Cha', gender: 'male', generation: 10, birthYear: 1940 });
  const self = mkMember({
    id: 'SELF',
    fullName: 'Đinh Xuân Nam',
    gender: 'male',
    generation: 11,
    birthYear: 1970,
    fatherId: 'DAD',
  });
  const sister = mkMember({
    id: 'SIS',
    fullName: 'Đinh Thị Em Gái',
    gender: 'female',
    generation: 11,
    birthYear: 1973,
    fatherId: 'DAD',
  });
  const coparent = mkMember({
    id: 'COPARENT',
    fullName: 'Lê Thị Mẹ Con Chung',
    gender: 'female',
    generation: 11,
    birthYear: 1972,
  });
  const sharedChild = mkMember({
    id: 'KID',
    fullName: 'Đinh Xuân Con',
    gender: 'male',
    generation: 12,
    birthYear: 1998,
    fatherId: 'SELF',
    motherId: 'COPARENT',
  });
  const singleWoman = mkMember({
    id: 'SINGLE_F',
    fullName: 'Phạm Thị Độc Thân',
    gender: 'female',
    generation: 11,
    birthYear: 1974,
  });
  const otherHusband = mkMember({
    id: 'H_OTHER',
    fullName: 'Chồng Khác',
    gender: 'male',
    generation: 11,
    birthYear: 1969,
    spouseIds: ['MARRIED_F'],
  });
  const marriedWoman = mkMember({
    id: 'MARRIED_F',
    fullName: 'Vũ Thị Đã Có Chồng',
    gender: 'female',
    generation: 11,
    birthYear: 1971,
    spouseIds: ['H_OTHER'],
  });

  const members = [dad, self, sister, coparent, sharedChild, singleWoman, otherHusband, marriedWoman];
  const marriages = [mkMarriage('MR_OTHER', 'H_OTHER', 'MARRIED_F')];

  const bundle = getRelationPickerCandidates(members, marriages, {
    role: 'spouse',
    subjectId: self.id,
    subjectGender: self.gender,
    subjectGeneration: self.generation,
    subjectBirthYear: self.birthYear,
    subjectFatherId: self.fatherId,
    subjectChildIds: ['KID'],
  });

  // Co-parent ranks #1 in Tier 1
  assert.equal(bundle.recommended[0].member.id, 'COPARENT');
  assert.equal(bundle.recommended[0].tier, 1);

  // Single opposite-gender peer is Tier 2
  assert.ok(bundle.recommended.some((c) => c.member.id === 'SINGLE_F' && c.tier === 2));

  // Married woman is tucked into extended with warning
  assert.equal(bundle.recommended.some((c) => c.member.id === 'MARRIED_F'), false);
  const marriedExt = bundle.extended.find((c) => c.member.id === 'MARRIED_F');
  assert.ok(marriedExt?.warningLabel?.includes('Chồng Khác'));

  // Sister, Father, and Child are hard-excluded everywhere!
  const allShownIds = [...bundle.recommended, ...bundle.extended].map((c) => c.member.id);
  assert.equal(allShownIds.includes('SIS'), false);
  assert.equal(allShownIds.includes('DAD'), false);
  assert.equal(allShownIds.includes('KID'), false);
});

test('Picking Sibling excludes profiles with conflicting parents and backend guards block unsafe overwrites/incest', () => {
  const f1 = mkMember({ id: 'F1', fullName: 'Cha 1', gender: 'male', generation: 10, birthYear: 1945 });
  const f2 = mkMember({ id: 'F2', fullName: 'Cha 2', gender: 'male', generation: 10, birthYear: 1946 });
  const a = mkMember({
    id: 'A',
    fullName: 'Đinh Xuân Anh',
    gender: 'male',
    generation: 11,
    birthYear: 1975,
    fatherId: 'F1',
  });
  const orphanPeer = mkMember({
    id: 'ORPHAN_SIB',
    fullName: 'Đinh Xuân Em Rời',
    gender: 'male',
    generation: 11,
    birthYear: 1978,
  });
  const otherFamilyPeer = mkMember({
    id: 'OTHER_SIB',
    fullName: 'Đinh Xuân Nhà Khác',
    gender: 'male',
    generation: 11,
    birthYear: 1977,
    fatherId: 'F2',
  });
  const sis = mkMember({
    id: 'SIS_A',
    fullName: 'Đinh Thị Chị',
    gender: 'female',
    generation: 11,
    birthYear: 1972,
    fatherId: 'F1',
  });

  const members = [f1, f2, a, orphanPeer, otherFamilyPeer, sis];

  const bundle = getRelationPickerCandidates(members, [], {
    role: 'sibling',
    subjectId: a.id,
    subjectGender: a.gender,
    subjectGeneration: a.generation,
    subjectBirthYear: a.birthYear,
    subjectFatherId: a.fatherId,
  });

  // Orphan peer is recommended; other-family peer with different father F2 is hard-excluded!
  assert.ok(bundle.recommended.some((c) => c.member.id === 'ORPHAN_SIB'));
  const allShownIds = [...bundle.recommended, ...bundle.extended].map((c) => c.member.id);
  assert.equal(allShownIds.includes('OTHER_SIB'), false);

  // Backend guard 1: planLinkSibling blocks conflicting parents instead of silently overwriting
  const sibConflict = planLinkSibling('A', 'OTHER_SIB', members);
  assert.equal(sibConflict.ok, false);
  assert.ok(sibConflict.error?.includes('Cha 2'));

  // Backend guard 2: planLinkParentChild blocks silently overwriting existing father unless explicitly confirmed
  const blockedSteal = planLinkParentChild('F1', 'OTHER_SIB', 'father', members, [], 'ruot');
  assert.equal(blockedSteal.ok, false);
  assert.ok(blockedSteal.error?.includes('Cha 2'));

  const allowedReplace = planLinkParentChild('F1', 'OTHER_SIB', 'father', members, [], 'ruot', {
    allowReplaceExistingParent: true,
  });
  assert.equal(allowedReplace.ok, true);
  assert.equal(allowedReplace.updatedMembers[0].fatherId, 'F1');

  // Backend guard 3: planLinkSpouseMarriage blocks sibling-to-sibling marriage
  const sibMarriage = planLinkSpouseMarriage('A', 'SIS_A', members, []);
  assert.equal(sibMarriage.ok, false);
  assert.ok(sibMarriage.error?.includes('anh/chị/em'));
});
