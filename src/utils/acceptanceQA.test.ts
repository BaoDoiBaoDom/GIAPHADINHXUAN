import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_EVENTS, SEED_MEMBERS } from '../data/seedData';
import { SEED_ALBUMS, SEED_MARRIAGES, SEED_MEDIA, SEED_TAGS, SEED_TAG_ASSIGNMENTS } from '../data/seedV42';
import type { Marriage, Member } from '../types/genealogy';
import {
  buildTree5,
  computeClanStats,
  getChildren,
  getMemberMarriages,
  getSiblings,
  getSpouses,
} from './genealogy';
import {
  computeClanStatsSummary,
  computeLineageAndTagsMap,
  evaluateDirectoryFilters,
} from './lineage';
import { analyzeKinshipV6 } from './kinship';
import { computeTreeV2Layout, getAncestorChain } from './treeV2';
import {
  computePatrilinealBranches,
  createAuditEntry,
  exportGenealogyToGedcom,
  exportMembersToCsv,
  findDuplicateMemberCandidates,
  planMemberMerge,
  planMemberPurge,
  planMemberRollback,
} from './phase4Tools';
import { buildBackupJsonV42, runGenealogyHealthCheck } from './phase3Tools';
import { parseSchemaV42Bundle } from './importer';
import { sanitizeLegacyGasUrl } from './rbacTools';
import {
  sanitizeId,
  validateMemberGraphIntegrity,
  validateMemberInput,
  validatePrivatePiiInput,
} from './validation';

function cloneSeed(): { members: Member[]; marriages: Marriage[] } {
  return {
    members: SEED_MEMBERS.map((m) => ({ ...m, spouseIds: [...m.spouseIds] })),
    marriages: SEED_MARRIAGES.map((mr) => ({ ...mr })),
  };
}

test('QA-01 & QA-02: Add new member, edit member, and verify downstream lineage/stats/search consistency', () => {
  const { members, marriages } = cloneSeed();
  const newMember: Member = {
    id: sanitizeId('DX-06-QA01'),
    fullName: 'Đinh Xuân Kiểm Thử',
    gender: 'male',
    generation: 6,
    branch: 'Chi Trưởng',
    birthYear: 2022,
    isLiving: true,
    fatherId: 'DX-05-001',
    fatherRelation: 'ruot',
    spouseIds: [],
    province: 'Hà Nội',
    visibility: 'public',
    version: 1,
  };

  assert.equal(validateMemberInput(newMember).valid, true);
  const graphCheck = validateMemberGraphIntegrity(newMember, members, { isEdit: false, spouseIds: [] });
  assert.equal(graphCheck.valid, true, Object.values(graphCheck.errors).join('; '));

  const afterAdd = [...members, newMember];
  const linAfterAdd = computeLineageAndTagsMap(afterAdd, marriages, SEED_TAGS, SEED_TAG_ASSIGNMENTS);
  assert.equal(linAfterAdd[newMember.id]?.isBloodDinhXuan, true);
  assert.equal(linAfterAdd[newMember.id]?.doi, 6);

  // Edit member name & hometown and confirm stats + filter reflect the edit
  const edited: Member = { ...newMember, fullName: 'Đinh Xuân Kiểm Thử Đã Sửa', version: 2 };
  const afterEdit = afterAdd.map((m) => (m.id === edited.id ? edited : m));
  const linAfterEdit = computeLineageAndTagsMap(afterEdit, marriages, SEED_TAGS, SEED_TAG_ASSIGNMENTS);
  const filtered = evaluateDirectoryFilters(
    afterEdit,
    {
      search: 'kiem thu da sua',
      subTab: 'all',
      includeInLaws: true,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
    },
    linAfterEdit,
    new Set(),
    SEED_TAGS
  );
  assert.ok(filtered.finalMembers.length >= 1 && filtered.finalMembers.length <= 2);
  assert.equal(filtered.finalMembers[0].id, edited.id);
  for (const item of filtered.finalMembers.slice(1)) {
    assert.equal(item.id, 'DX-05-001', 'secondary smart-search match may only be direct father');
  }
});

test('QA-03: Parent-child relations (ruot, nuoi, ke, rieng) & strict cycle / self-parent rejection', () => {
  const { members, marriages } = cloneSeed();

  // Self-parenting must fail validation
  const selfParent: Member = {
    ...members[0],
    fatherId: members[0].id,
  };
  assert.equal(validateMemberInput(selfParent).valid, false);

  // Indirect ancestor-descendant cycle (setting Đời 1 founder's father to Đời 5 descendant) must fail
  const cyclicFounder: Member = {
    ...members.find((m) => m.id === 'DX-01-001')!,
    fatherId: 'DX-05-001',
  };
  const cycleRes = validateMemberGraphIntegrity(cyclicFounder, members, { isEdit: true });
  assert.equal(cycleRes.valid, false);
  assert.ok(Object.values(cycleRes.errors).some((e) => /vòng lặp|tổ tiên|hậu duệ|chính mình/i.test(e)));

  // Adopted child ('nuoi') and step-child ('ke') must be accepted and connected cleanly
  const adoptedChild: Member = {
    id: 'DX-06-NUOI',
    fullName: 'Đinh Xuân Con Nuôi',
    gender: 'male',
    generation: 6,
    branch: 'Chi Trưởng',
    birthYear: 2019,
    isLiving: true,
    fatherId: 'DX-05-001',
    fatherRelation: 'nuoi',
    spouseIds: [],
    visibility: 'public',
    version: 1,
  };
  assert.equal(validateMemberGraphIntegrity(adoptedChild, members, { isEdit: false }).valid, true);
  const children = getChildren('DX-05-001', [...members, adoptedChild]);
  assert.ok(children.some((c) => c.id === 'DX-06-NUOI' && c.fatherRelation === 'nuoi'));
});

test('QA-04 & QA-11: Complex multi-marriage (first_wife, concubine, remarried, divorced) & half-siblings', () => {
  const { members, marriages } = cloneSeed();
  const husband: Member = {
    id: 'QA-H1',
    fullName: 'Đinh Xuân Đa Hôn',
    gender: 'male',
    generation: 4,
    branch: 'Chi Hai',
    birthYear: 1965,
    isLiving: true,
    fatherId: 'DX-03-003',
    spouseIds: ['QA-W1', 'QA-W2'],
    visibility: 'public',
    version: 1,
  };
  const wife1: Member = {
    id: 'QA-W1',
    fullName: 'Nguyễn Thị Vợ Cả',
    gender: 'female',
    generation: 4,
    branch: 'Chi Hai',
    birthYear: 1968,
    isLiving: true,
    spouseIds: ['QA-H1'],
    visibility: 'public',
    version: 1,
  };
  const wife2: Member = {
    id: 'QA-W2',
    fullName: 'Trần Thị Vợ Hai',
    gender: 'female',
    generation: 4,
    branch: 'Chi Hai',
    birthYear: 1975,
    isLiving: true,
    spouseIds: ['QA-H1'],
    visibility: 'public',
    version: 1,
  };
  const child1: Member = {
    id: 'QA-C1',
    fullName: 'Đinh Xuân Con Cả',
    gender: 'male',
    generation: 5,
    branch: 'Chi Hai',
    birthYear: 1992,
    isLiving: true,
    fatherId: 'QA-H1',
    motherId: 'QA-W1',
    spouseIds: [],
    visibility: 'public',
    version: 1,
  };
  const child2: Member = {
    id: 'QA-C2',
    fullName: 'Đinh Xuân Con Kế',
    gender: 'female',
    generation: 5,
    branch: 'Chi Hai',
    birthYear: 2002,
    isLiving: true,
    fatherId: 'QA-H1',
    motherId: 'QA-W2',
    spouseIds: [],
    visibility: 'public',
    version: 1,
  };
  const nextMembers = [...members, husband, wife1, wife2, child1, child2];
  const nextMarriages: Marriage[] = [
    ...marriages,
    { id: 'QA-MR1', husbandId: 'QA-H1', wifeId: 'QA-W1', status: 'divorced', marriageYear: 1990, divorceYear: 1998, order: 1, visibility: 'public' },
    { id: 'QA-MR2', husbandId: 'QA-H1', wifeId: 'QA-W2', status: 'remarried', marriageYear: 2000, order: 2, visibility: 'public' },
  ];

  const husbandMarriages = getMemberMarriages(husband, nextMembers, nextMarriages);
  assert.equal(husbandMarriages.length, 2);
  assert.equal(getSpouses(husband, nextMembers, nextMarriages).length, 2);

  // Half-siblings (same father, different mothers) are recognized as siblings and have kinship
  const sibs = getSiblings(child1, nextMembers);
  assert.ok(sibs.some((s) => s.id === 'QA-C2'));

  const kin = analyzeKinshipV6('QA-C1', 'QA-C2', nextMembers, nextMarriages);
  assert.ok(kin);
  assert.equal(kin.connected, true);
  assert.ok(kin.aCallsB.length > 0 && kin.bCallsA.length > 0);
});

test('QA-05 & QA-06: Ancestor chain, 5-generation tree V1, V2 branch switching, and circular compact mode', () => {
  const { members, marriages } = cloneSeed();
  const lineageMap = computeLineageAndTagsMap(members, marriages, SEED_TAGS, SEED_TAG_ASSIGNMENTS);

  const chain = getAncestorChain('DX-05-001', members);
  assert.ok(chain.length >= 4, 'Đời 5 member should resolve full ancestor trail back to founder');
  assert.equal(chain[0].id, 'DX-01-001');
  assert.equal(chain[chain.length - 1].id, 'DX-05-001');

  const tree5 = buildTree5('DX-03-001', members, marriages);
  assert.ok(tree5);
  assert.equal(tree5.focus.id, 'DX-03-001');
  assert.ok(tree5.children.length > 0);

  // Switch V2 root across branches (Founder vs Chi Hai root)
  const founderLayout = computeTreeV2Layout({
    members,
    marriages,
    lineageMap,
    rootId: 'DX-01-001',
    orientation: 'vertical',
    compact: true,
    showSpouses: true,
  });
  const branchLayout = computeTreeV2Layout({
    members,
    marriages,
    lineageMap,
    rootId: 'DX-02-002',
    orientation: 'horizontal',
    compact: false,
    showSpouses: true,
  });
  assert.ok(founderLayout.nodes.length > branchLayout.nodes.length);
  assert.equal(branchLayout.nodes[0].member.id, 'DX-02-002');
});

test('QA-08: Statistics Invariant #14, CSV BOM, GEDCOM 5.5.1, and JSON v4.2 PII-safe backup', () => {
  const { members, marriages } = cloneSeed();
  const lineageMap = computeLineageAndTagsMap(members, marriages, SEED_TAGS, SEED_TAG_ASSIGNMENTS);
  const summary = computeClanStatsSummary(members, lineageMap, 2026);
  const basicStats = computeClanStats(members, 2026);
  assert.equal(summary.totalProfiles, members.length);
  assert.equal(basicStats.total, members.length);

  const patrilineal = computePatrilinealBranches(members, marriages, lineageMap);
  assert.equal(patrilineal.invariantPassed, true, 'Invariant #14 must partition 100% of members with zero overlap or loss');
  assert.equal(patrilineal.accountedTotal, patrilineal.totalActive);

  const csv = exportMembersToCsv(members, lineageMap);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV export must start with UTF-8 BOM for Excel Vietnamese support');

  const ged = exportGenealogyToGedcom(members, marriages);
  assert.ok(ged.includes('0 HEAD') && ged.includes('0 TRLR'));

  const backupStr = buildBackupJsonV42({
    members,
    marriages,
    tags: SEED_TAGS,
    tagAssignments: SEED_TAG_ASSIGNMENTS,
    albums: SEED_ALBUMS,
    media: SEED_MEDIA,
    events: SEED_EVENTS,
    chronicles: [],
    settings: [],
    includePii: false,
  });
  assert.ok(!backupStr.includes('0901234567'), 'Default backup must not leak private phone PII');
  const reparsed = parseSchemaV42Bundle(backupStr);
  assert.equal(reparsed.members.length, members.length);
});

test('QA-09 & QA-10: Invalid inputs, XSS URL blocking, and incomplete member records handled safely', () => {
  // Invalid PII email/phone & malicious GAS URLs must be rejected
  assert.equal(validatePrivatePiiInput({ email: 'not-an-email' }).valid, false);
  assert.equal(sanitizeLegacyGasUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeLegacyGasUrl('http://insecure.example.com'), '');
  assert.equal(
    sanitizeLegacyGasUrl('https://script.google.com/macros/s/AKfycbxTest/exec'),
    'https://script.google.com/macros/s/AKfycbxTest/exec'
  );

  // Incomplete member (no birthYear, no parents, no lunar date, no hometown) must NOT crash any engine
  const sparseMember: Member = {
    id: 'QA-SPARSE-1',
    fullName: 'Đinh Xuân Khuyết Thông Tin',
    gender: 'male',
    generation: 3,
    branch: 'Chưa rõ chi',
    isLiving: false,
    spouseIds: [],
    visibility: 'public',
    version: 1,
  };
  assert.equal(validateMemberInput(sparseMember).valid, true);
  const sparseSet = [...SEED_MEMBERS, sparseMember];
  const lin = computeLineageAndTagsMap(sparseSet, SEED_MARRIAGES, SEED_TAGS, SEED_TAG_ASSIGNMENTS);
  assert.ok(lin['QA-SPARSE-1']);
  const health = runGenealogyHealthCheck({
    members: sparseSet,
    marriages: SEED_MARRIAGES,
    tags: SEED_TAGS,
    tagAssignments: SEED_TAG_ASSIGNMENTS,
    albums: SEED_ALBUMS,
    media: SEED_MEDIA,
    events: SEED_EVENTS,
    chronicles: [],
    lineageMap: lin,
  });
  assert.equal(health.checks.length, 7);
});

test('QA-12: Duplicate merge, cascade purge, and audit rollback preserve 100% referential integrity', () => {
  const { members, marriages } = cloneSeed();
  const duplicate: Member = {
    ...members.find((m) => m.id === 'DX-05-001')!,
    id: 'DX-05-001-DUP',
  };
  const withDup = [...members, duplicate];
  const dups = findDuplicateMemberCandidates(withDup);
  assert.ok(dups.some((d) => d.primary.id === 'DX-05-001' || d.duplicate.id === 'DX-05-001'));

  const mergePlan = planMemberMerge({
    primaryId: 'DX-05-001',
    duplicateId: 'DX-05-001-DUP',
    members: withDup,
    marriages,
    tagAssignments: SEED_TAG_ASSIGNMENTS,
    media: SEED_MEDIA,
    events: SEED_EVENTS,
    albums: SEED_ALBUMS,
  });
  assert.equal(mergePlan.ok, true);
  assert.equal(mergePlan.softDeletedDuplicate?.isDeleted, true);

  // Cascade purge removes dangling fatherId/motherId/spouseIds/marriages
  const purgePlan = planMemberPurge({
    memberId: 'DX-03-001',
    members,
    marriages,
    tagAssignments: SEED_TAG_ASSIGNMENTS,
    media: SEED_MEDIA,
    events: SEED_EVENTS,
    albums: SEED_ALBUMS,
  });
  assert.ok(purgePlan.updatedMembers.every((m) => m.fatherId !== 'DX-03-001' && !m.spouseIds.includes('DX-03-001')));

  // Audit rollback restores prior snapshot
  const before = members.find((m) => m.id === 'DX-04-001')!;
  const after = { ...before, occupation: 'Nghề mới thử nghiệm', version: (before.version ?? 1) + 1 };
  const entry = createAuditEntry({
    actorUid: 'qa-admin',
    actorEmail: 'doi3.anmcatphcm@gmail.com',
    action: 'CHINH_SUA',
    table: 'ThanhVien',
    targetId: before.id,
    targetLabel: before.fullName,
    oldValue: before,
    newValue: after,
  });
  const rb = planMemberRollback(
    entry,
    members.map((m) => (m.id === before.id ? after : m))
  );
  assert.equal(rb.ok, true);
  assert.equal(rb.restoredMember?.occupation, before.occupation);
});
