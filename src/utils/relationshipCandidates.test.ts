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

test('v2 Sibling: filters out married-in Rể/Dâu of other branches (Nguyễn Doãn Chương) & hard-excludes direct brother-in-law', () => {
  const root = mkMember({ id: 'ROOT', fullName: 'Đinh Xuân Tổ', gender: 'male', generation: 10, birthYear: 1920 });
  const fatherA = mkMember({ id: 'FA', fullName: 'Đinh Xuân Dũng', gender: 'male', generation: 11, birthYear: 1945, fatherId: 'ROOT', spouseIds: ['MA'] });
  const motherA = mkMember({ id: 'MA', fullName: 'Nguyễn Thị Yên', gender: 'female', generation: 11, birthYear: 1948, spouseIds: ['FA'] });
  const uncle = mkMember({ id: 'UNC', fullName: 'Đinh Xuân Chú', gender: 'male', generation: 11, birthYear: 1949, fatherId: 'ROOT' });

  const subject = mkMember({ id: 'SUB', fullName: 'Đinh Thị Xuân', gender: 'female', generation: 12, birthYear: 1972, fatherId: 'FA' });
  const ownSister = mkMember({ id: 'SIS', fullName: 'Đinh Thị Mai', gender: 'female', generation: 12, birthYear: 1975, fatherId: 'FA', spouseIds: ['BIL'] });
  const brotherInLaw = mkMember({ id: 'BIL', fullName: 'Lê Văn Anh Rể', gender: 'male', generation: 12, birthYear: 1974, spouseIds: ['SIS'] });

  // Cousin on another branch + her husband (Rể) — exact pattern of Screenshot 1!
  const cousinWife = mkMember({ id: 'COUSIN_F', fullName: 'Đinh Thị Lê', gender: 'female', generation: 12, birthYear: 1976, fatherId: 'UNC', spouseIds: ['RE_1'] });
  const marriedInHusband = mkMember({ id: 'RE_1', fullName: 'Nguyễn Doãn Chương', gender: 'male', generation: 12, birthYear: 1974, spouseIds: ['COUSIN_F'] });

  // Tier 1 local match: child of Father's wife MA (missing Father FA)
  const momChildNoFather = mkMember({ id: 'SIB_MOM', fullName: 'Đinh Xuân Hùng', gender: 'male', generation: 12, birthYear: 1978, motherId: 'MA' });
  // Tier 2 true same-surname orphan
  const orphanSameSurname = mkMember({ id: 'ORPH_SAME', fullName: 'Đinh Xuân Mồ Côi', gender: 'male', generation: 12, birthYear: 1979 });
  // Tier 3 different-surname orphan (con nuôi / cùng mẹ khác cha)
  const orphanDiffSurname = mkMember({ id: 'ORPH_DIFF', fullName: 'Trần Văn Nuôi', gender: 'male', generation: 12, birthYear: 1980 });

  const members = [
    root, fatherA, motherA, uncle, subject, ownSister, brotherInLaw,
    cousinWife, marriedInHusband, momChildNoFather, orphanSameSurname, orphanDiffSurname,
  ];
  const marriages = [
    mkMarriage('MR1', 'FA', 'MA'),
    mkMarriage('MR2', 'BIL', 'SIS'),
    mkMarriage('MR3', 'RE_1', 'COUSIN_F'),
  ];

  const bundle = getRelationPickerCandidates(members, marriages, {
    role: 'sibling',
    subjectId: subject.id,
    subjectFullName: subject.fullName,
    subjectGender: subject.gender,
    subjectGeneration: subject.generation,
    subjectBirthYear: subject.birthYear,
    subjectBranch: subject.branch,
    subjectFatherId: subject.fatherId,
  });

  const recIds = bundle.recommended.map((c) => c.member.id);
  const allIds = [...bundle.recommended, ...bundle.extended].map((c) => c.member.id);

  // Tier 1 (child of Father's wife) & Tier 2 (same-surname orphan) are the ONLY ones in recommended!
  assert.deepEqual(recIds, ['SIB_MOM', 'ORPH_SAME']);
  assert.equal(bundle.recommended[0].tier, 1);

  // Direct brother-in-law is hard-excluded everywhere!
  assert.equal(allIds.includes('BIL'), false);

  // Married-in Rể (Nguyễn Doãn Chương) is NOT in recommended; tucked into extended with Dâu/Rể warning
  assert.equal(recIds.includes('RE_1'), false);
  const reExt = bundle.extended.find((c) => c.member.id === 'RE_1');
  assert.ok(reExt);
  assert.ok(reExt.warningLabel?.includes('Đinh Thị Lê'));

  // Different-surname orphan is NOT in recommended; stays searchable in extended with Khác họ note
  assert.equal(recIds.includes('ORPH_DIFF'), false);
  const diffExt = bundle.extended.find((c) => c.member.id === 'ORPH_DIFF');
  assert.ok(diffExt?.warningLabel?.includes('Khác họ'));
});

test('v2 Child: filters out married-in Dâu of other branches (Đào Thị Huyền), hard-excludes daughter-in-law, and respects Mother vs Father surnames', () => {
  const root = mkMember({ id: 'ROOT', fullName: 'Đinh Xuân Tổ', gender: 'male', generation: 10, birthYear: 1920 });
  const dad = mkMember({ id: 'DAD', fullName: 'Đinh Xuân Cha', gender: 'male', generation: 11, birthYear: 1955, fatherId: 'ROOT', spouseIds: ['MOM'] });
  const mom = mkMember({ id: 'MOM', fullName: 'Nguyễn Thị Mẹ', gender: 'female', generation: 11, birthYear: 1958, spouseIds: ['DAD'] });
  const uncle = mkMember({ id: 'UNC', fullName: 'Đinh Xuân Chú', gender: 'male', generation: 11, birthYear: 1957, fatherId: 'ROOT' });

  const son = mkMember({ id: 'SON', fullName: 'Đinh Xuân Con Trai', gender: 'male', generation: 12, birthYear: 1982, fatherId: 'DAD', motherId: 'MOM', spouseIds: ['DIL'] });
  const daughterInLaw = mkMember({ id: 'DIL', fullName: 'Lê Thị Con Dâu', gender: 'female', generation: 12, birthYear: 1984, spouseIds: ['SON'] });

  // Cousin on another branch + his wife (Dâu Đào Thị Huyền) — exact pattern of Screenshot 2!
  const cousinSon = mkMember({ id: 'COUSIN_M', fullName: 'Đinh Xuân Cháu Chú', gender: 'male', generation: 12, birthYear: 1983, fatherId: 'UNC', spouseIds: ['DAU_1'] });
  const marriedInWife = mkMember({ id: 'DAU_1', fullName: 'Đào Thị Huyền', gender: 'female', generation: 12, birthYear: 1985, spouseIds: ['COUSIN_M'] });

  const orphanSameSurname = mkMember({ id: 'ORPH_DINH', fullName: 'Đinh Thị Rời', gender: 'female', generation: 12, birthYear: 1986 });
  const orphanDiffSurname = mkMember({ id: 'ORPH_PHAM', fullName: 'Phạm Văn Nuôi', gender: 'male', generation: 12, birthYear: 1987 });

  const members = [root, dad, mom, uncle, son, daughterInLaw, cousinSon, marriedInWife, orphanSameSurname, orphanDiffSurname];
  const marriages = [
    mkMarriage('MR1', 'DAD', 'MOM'),
    mkMarriage('MR2', 'SON', 'DIL'),
    mkMarriage('MR3', 'COUSIN_M', 'DAU_1'),
  ];

  // When Father picks a Child:
  const dadBundle = getRelationPickerCandidates(members, marriages, {
    role: 'child',
    subjectId: dad.id,
    subjectFullName: dad.fullName,
    subjectGender: 'male',
    subjectGeneration: dad.generation,
    subjectBirthYear: dad.birthYear,
    subjectFatherId: dad.fatherId,
    subjectSpouseIds: ['MOM'],
    subjectChildIds: ['SON'],
  });
  const dadRecIds = dadBundle.recommended.map((c) => c.member.id);
  const dadAllIds = [...dadBundle.recommended, ...dadBundle.extended].map((c) => c.member.id);

  assert.deepEqual(dadRecIds, ['ORPH_DINH']);
  assert.equal(dadAllIds.includes('DIL'), false); // Own daughter-in-law hard-excluded!
  assert.equal(dadRecIds.includes('DAU_1'), false); // Đào Thị Huyền NOT in Phù hợp!
  assert.ok(dadBundle.extended.find((c) => c.member.id === 'DAU_1')?.warningLabel?.includes('Đinh Xuân Cháu Chú'));
  assert.equal(dadRecIds.includes('ORPH_PHAM'), false); // Different surname goes to Extended for Father

  // When Mother (Nguyễn Thị Mẹ) picks a Child: Đinh Thị Rời IS still recommended (no false maiden-surname block!)
  const momBundle = getRelationPickerCandidates(members, marriages, {
    role: 'child',
    subjectId: mom.id,
    subjectFullName: mom.fullName,
    subjectGender: 'female',
    subjectGeneration: mom.generation,
    subjectBirthYear: mom.birthYear,
    subjectSpouseIds: ['DAD'],
    subjectChildIds: ['SON'],
  });
  const momRecIds = momBundle.recommended.map((c) => c.member.id);
  assert.ok(momRecIds.includes('ORPH_DINH'));
  assert.equal(momRecIds.includes('DAU_1'), false); // Đào Thị Huyền still excluded from Phù hợp!
});

test('v2 Father/Mother: hides distant already-connected tree branches and parents-in-law (thông gia) from Phù hợp', () => {
  const ancestor = mkMember({ id: 'ANC', fullName: 'Đinh Xuân Tổ', gender: 'male', generation: 9, birthYear: 1900 });
  const branch1Dad = mkMember({ id: 'B1_DAD', fullName: 'Đinh Xuân Nhánh 1', gender: 'male', generation: 10, birthYear: 1928, fatherId: 'ANC' });
  const branch2Dad = mkMember({ id: 'B2_DAD', fullName: 'Đinh Xuân Nhánh 2', gender: 'male', generation: 10, birthYear: 1930, fatherId: 'ANC' });
  const distantUncle = mkMember({ id: 'DIST_M', fullName: 'Đinh Xuân Xa Tít', gender: 'male', generation: 11, birthYear: 1955, fatherId: 'B2_DAD' });

  const myDad = mkMember({ id: 'MY_DAD', fullName: 'Đinh Xuân Cha', gender: 'male', generation: 11, birthYear: 1956, fatherId: 'B1_DAD', spouseIds: ['MY_MOM'] });
  const myMom = mkMember({ id: 'MY_MOM', fullName: 'Nguyễn Thị Mẹ', gender: 'female', generation: 11, birthYear: 1959, spouseIds: ['MY_DAD'] });
  const subject = mkMember({ id: 'SUB', fullName: 'Đinh Xuân Con', gender: 'male', generation: 12, birthYear: 1984, motherId: 'MY_MOM', spouseIds: ['WIFE'] });

  // Parents-in-law (thông gia)
  const fatherInLaw = mkMember({ id: 'FIL', fullName: 'Đinh Xuân Bố Vợ', gender: 'male', generation: 11, birthYear: 1957 });
  const wife = mkMember({ id: 'WIFE', fullName: 'Đinh Thị Vợ', gender: 'female', generation: 12, birthYear: 1986, fatherId: 'FIL', spouseIds: ['SUB'] });

  // Detached orphan same surname
  const orphanFather = mkMember({ id: 'ORPH_F', fullName: 'Đinh Xuân Rời', gender: 'male', generation: 11, birthYear: 1954 });

  const members = [ancestor, branch1Dad, branch2Dad, distantUncle, myDad, myMom, subject, fatherInLaw, wife, orphanFather];
  const marriages = [
    mkMarriage('MR1', 'MY_DAD', 'MY_MOM'),
    mkMarriage('MR2', 'SUB', 'WIFE'),
  ];

  const bundle = getRelationPickerCandidates(members, marriages, {
    role: 'father',
    subjectId: subject.id,
    subjectFullName: subject.fullName,
    subjectGender: 'male',
    subjectGeneration: subject.generation,
    subjectBirthYear: subject.birthYear,
    subjectMotherId: subject.motherId,
    subjectSpouseIds: ['WIFE'],
  });

  const recIds = bundle.recommended.map((c) => c.member.id);
  // Tier 1: Mother's husband (MY_DAD); Tier 2: Detached orphan (ORPH_F)
  assert.deepEqual(recIds, ['MY_DAD', 'ORPH_F']);
  assert.equal(bundle.recommended[0].tier, 1);

  // Distant branch uncle & Father-in-law must NOT pollute Phù hợp!
  assert.equal(recIds.includes('DIST_M'), false);
  assert.equal(recIds.includes('FIL'), false);
  assert.ok(bundle.extended.find((c) => c.member.id === 'FIL')?.warningLabel?.includes('thông gia'));
});

test('v2 Spouse: hard-excludes close blood relatives (aunt, 1st cousin) and flags distant same-clan bloodline members', () => {
  const gp = mkMember({ id: 'GP', fullName: 'Đinh Xuân Nội', gender: 'male', generation: 9, birthYear: 1920 });
  const dad = mkMember({ id: 'DAD', fullName: 'Đinh Xuân Cha', gender: 'male', generation: 10, birthYear: 1948, fatherId: 'GP' });
  const aunt = mkMember({ id: 'AUNT', fullName: 'Đinh Thị Cô', gender: 'female', generation: 10, birthYear: 1952, fatherId: 'GP' });
  const uncle = mkMember({ id: 'UNC', fullName: 'Đinh Xuân Chú', gender: 'male', generation: 10, birthYear: 1950, fatherId: 'GP' });
  const cousin = mkMember({ id: 'COUSIN', fullName: 'Đinh Thị Em Họ', gender: 'female', generation: 11, birthYear: 1980, fatherId: 'UNC' });
  const self = mkMember({ id: 'SELF', fullName: 'Đinh Xuân Nam', gender: 'male', generation: 11, birthYear: 1978, fatherId: 'DAD' });
  const singleOutsider = mkMember({ id: 'OUT_F', fullName: 'Lê Thị Ngoài Họ', gender: 'female', generation: 11, birthYear: 1981 });

  const members = [gp, dad, aunt, uncle, cousin, self, singleOutsider];

  const bundle = getRelationPickerCandidates(members, [], {
    role: 'spouse',
    subjectId: self.id,
    subjectFullName: self.fullName,
    subjectGender: 'male',
    subjectGeneration: self.generation,
    subjectBirthYear: self.birthYear,
    subjectFatherId: self.fatherId,
  });

  const recIds = bundle.recommended.map((c) => c.member.id);
  const allIds = [...bundle.recommended, ...bundle.extended].map((c) => c.member.id);

  assert.deepEqual(recIds, ['OUT_F']);
  assert.equal(allIds.includes('AUNT'), false);
  assert.equal(allIds.includes('COUSIN'), false);
});

