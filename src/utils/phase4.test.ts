import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_EVENTS, SEED_MEMBERS } from '../data/seedData';
import { SEED_MARRIAGES, SEED_MEDIA, SEED_TAGS, SEED_TAG_ASSIGNMENTS } from '../data/seedV42';
import { computeLineageAndTagsMap } from './lineage';
import {
  buildHomeAlertSlides,
  computePatrilinealBranches,
  createAuditEntry,
  diffMemberSnapshots,
  exportGenealogyToGedcom,
  exportMembersToCsv,
  findDuplicateMemberCandidates,
  getDaysRemainingInTrash,
  getTrashEntries,
  parseChronicleRichSegments,
  parseGedcomToBundle,
  planMemberMerge,
  planMemberRollback,
} from './phase4Tools';
import type { Member } from '../types/genealogy';

test('Phase 4: Trash 30-day calculation & snapshot filtering', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');
  const fiveDaysAgo = '2026-12-17T12:00:00.000Z';
  const expiredDate = '2026-11-10T12:00:00.000Z';

  const r1 = getDaysRemainingInTrash(fiveDaysAgo, 30, now);
  assert.equal(r1.daysRemaining, 25);
  assert.equal(r1.isExpired, false);

  const r2 = getDaysRemainingInTrash(expiredDate, 30, now);
  assert.equal(r2.daysRemaining, 0);
  assert.equal(r2.isExpired, true);

  const modifiedMembers = SEED_MEMBERS.map((m, idx) =>
    idx === 0 ? { ...m, isDeleted: true, deletedAt: fiveDaysAgo, deletedBy: 'admin@test' } : m
  );
  const modifiedMedia = SEED_MEDIA.map((m, idx) =>
    idx === 0 ? { ...m, isDeleted: true, deletedAt: expiredDate, deletedBy: 'admin@test' } : m
  );

  const trash = getTrashEntries(modifiedMembers, modifiedMedia, 30, now);
  assert.equal(trash.members.length, 1);
  assert.equal(trash.media.length, 1);
  assert.equal(trash.total, 2);
  assert.equal(trash.members[0].daysRemaining, 25);
  assert.equal(trash.media[0].isExpired, true);
});

test('Phase 4: Audit Log diff & Rollback with optimistic version conflict check', () => {
  const original = { ...SEED_MEMBERS[0], version: 2, occupation: 'Nho học' };
  const updated = { ...original, version: 3, occupation: 'Thầy đồ làng' };

  const entry = createAuditEntry({
    actorUid: 'uid-admin',
    actorEmail: 'admin@dinhxuan.vn',
    action: 'CHINH_SUA',
    table: 'ThanhVien',
    targetId: original.id,
    targetLabel: original.fullName,
    oldValue: original,
    newValue: updated,
    note: 'Cập nhật nghề nghiệp',
  });

  const diffs = diffMemberSnapshots(entry.oldValueJson, entry.newValueJson);
  assert.ok(diffs.some((d) => d.field === 'occupation' && d.before === 'Nho học' && d.after === 'Thầy đồ làng'));

  // Clean rollback when version matches v3
  const okPlan = planMemberRollback(entry, [updated]);
  assert.equal(okPlan.ok, true);
  assert.equal(okPlan.conflict, false);
  assert.equal(okPlan.restoredMember?.occupation, 'Nho học');
  assert.equal(okPlan.restoredMember?.version, 4);

  // Conflict when someone else already bumped to v5
  const bumped = { ...updated, version: 5 };
  const conflictPlan = planMemberRollback(entry, [bumped]);
  assert.equal(conflictPlan.ok, false);
  assert.equal(conflictPlan.conflict, true);

  // Force rollback succeeds and bumps to v6
  const forcedPlan = planMemberRollback(entry, [bumped], { force: true });
  assert.equal(forcedPlan.ok, true);
  assert.equal(forcedPlan.restoredMember?.version, 6);
});

test('Phase 4: Duplicate member detection & atomic merge plan re-pointing all references', () => {
  const primary = SEED_MEMBERS.find((m) => m.id === 'DX-03-001')!;
  const dup: Member = {
    id: 'DX-DUP-999',
    fullName: primary.fullName,
    gender: primary.gender,
    generation: primary.generation,
    branch: primary.branch,
    birthYear: primary.birthYear,
    isLiving: primary.isLiving,
    spouseIds: [],
    otherName: 'Biệt hiệu Minh Đức',
    birthPlace: 'Xã Xuân Hòa, Nam Đàn',
    visibility: 'public',
    version: 1,
  };
  const childOfDup: Member = {
    id: 'DX-CHILD-999',
    fullName: 'Đinh Xuân Test Con',
    gender: 'male',
    generation: 4,
    branch: primary.branch,
    fatherId: dup.id,
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    version: 1,
  };

  const allMembers = [...SEED_MEMBERS, dup, childOfDup];
  const candidates = findDuplicateMemberCandidates(allMembers);
  assert.ok(
    candidates.some(
      (c) =>
        (c.primary.id === primary.id && c.duplicate.id === dup.id) ||
        (c.primary.id === dup.id && c.duplicate.id === primary.id)
    ),
    'Duplicate candidate must be detected automatically'
  );

  const merge = planMemberMerge({
    primaryId: primary.id,
    duplicateId: dup.id,
    members: allMembers,
    marriages: SEED_MARRIAGES,
    tagAssignments: [
      ...SEED_TAG_ASSIGNMENTS,
      { id: 'GT_DUP', memberId: dup.id, tagId: 'THE0002', exclude: false, visibility: 'public' },
    ],
    media: [
      ...SEED_MEDIA,
      {
        id: 'ANH_DUP',
        memberId: dup.id,
        url: 'https://example.com/a.jpg',
        title: 'Ảnh trùng',
        mediaType: 'image',
        order: 99,
        taggedMemberIds: [dup.id],
        visibility: 'public',
      },
    ],
    events: [
      ...SEED_EVENTS,
      {
        id: 'SK_DUP',
        title: 'Sự kiện test',
        category: 'EVENT',
        month: 5,
        day: 10,
        relatedMemberId: dup.id,
        visibility: 'public',
      },
    ],
  });

  assert.equal(merge.ok, true);
  assert.equal(merge.mergedPrimary?.otherName, primary.otherName);
  assert.equal(merge.mergedPrimary?.birthPlace, 'Xã Xuân Hòa, Nam Đàn');
  assert.equal(merge.softDeletedDuplicate?.isDeleted, true);
  assert.equal(merge.updatedChildren.length, 1);
  assert.equal(merge.updatedChildren[0].fatherId, primary.id);
  assert.equal(merge.updatedMedia.length, 1);
  assert.equal(merge.updatedMedia[0].memberId, primary.id);
  assert.equal(merge.updatedEvents.length, 1);
  assert.equal(merge.updatedEvents[0].relatedMemberId, primary.id);
});

test('Phase 4: CSV UTF-8 BOM & GEDCOM 5.5.1 round-trip export and import', () => {
  const lineageMap = computeLineageAndTagsMap(
    SEED_MEMBERS,
    SEED_MARRIAGES,
    SEED_TAGS,
    SEED_TAG_ASSIGNMENTS
  );
  const csv = exportMembersToCsv(SEED_MEMBERS, lineageMap);
  assert.ok(csv.startsWith('\uFEFFID,Họ và tên,'));
  assert.ok(csv.includes('Đinh Xuân Phúc'));

  const gedcom = exportGenealogyToGedcom(SEED_MEMBERS, SEED_MARRIAGES);
  assert.ok(gedcom.includes('0 HEAD'));
  assert.ok(gedcom.includes('2 VERS 5.5.1'));
  assert.ok(gedcom.includes('0 @IDX-01-001@ INDI'));
  assert.ok(gedcom.includes('0 TRLR'));

  const parsed = parseGedcomToBundle(gedcom);
  assert.equal(parsed.members.length, SEED_MEMBERS.length);
  assert.ok(parsed.marriages.length >= 1);
  const root = parsed.members.find((m) => m.id === 'DX-01-001');
  assert.equal(root?.fullName, 'Đinh Xuân Phúc');
  assert.equal(root?.generation, 1);
  const gen2 = parsed.members.find((m) => m.id === 'DX-02-001');
  assert.equal(gen2?.fatherId, 'DX-01-001');
  assert.equal(gen2?.generation, 2);
});

test('Phase 4: Patrilineal Branch Statistics satisfies Invariant #14 (100% exact partition)', () => {
  const lineageMap = computeLineageAndTagsMap(
    SEED_MEMBERS,
    SEED_MARRIAGES,
    SEED_TAGS,
    SEED_TAG_ASSIGNMENTS
  );

  // Add an unconnected member to verify the "Chưa nối cây" bucket catches it cleanly
  const orphan: Member = {
    id: 'DX-ORPHAN-1',
    fullName: 'Đinh Xuân Chưa Nối',
    gender: 'male',
    generation: 4,
    branch: 'Khác',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };
  const withOrphan = [...SEED_MEMBERS, orphan];
  const lineageWithOrphan = computeLineageAndTagsMap(
    withOrphan,
    SEED_MARRIAGES,
    SEED_TAGS,
    SEED_TAG_ASSIGNMENTS
  );

  const report = computePatrilinealBranches(withOrphan, SEED_MARRIAGES, lineageWithOrphan);
  assert.equal(report.invariantPassed, true);
  assert.equal(report.accountedTotal, withOrphan.length);
  assert.ok(report.buckets.some((b) => b.kind === 'ancestor'));
  assert.ok(report.buckets.some((b) => b.kind === 'branch'));
  assert.ok(report.buckets.some((b) => b.kind === 'unconnected' && b.members.some((m) => m.id === orphan.id)));

  // Also test clean seed dataset
  const cleanReport = computePatrilinealBranches(SEED_MEMBERS, SEED_MARRIAGES, lineageMap);
  assert.equal(cleanReport.invariantPassed, true);
  assert.equal(cleanReport.accountedTotal, SEED_MEMBERS.length);
});

test('Phase 4: Home Alert Slides & Chronicle Rich Text parser', () => {
  const slides = buildHomeAlertSlides(SEED_EVENTS, SEED_MEMBERS, 2026);
  assert.ok(slides.length >= 2);
  assert.ok(slides.some((s) => s.kind === 'clan_memorial'));

  const segments = parseChronicleRichSegments(
    'Cụ **Đinh Xuân Phúc** ([[DX-01-001|Cụ Tổ Đinh Xuân Phúc]]) khai cơ lập ấp.'
  );
  assert.equal(segments.length, 5);
  assert.deepEqual(segments[1], { type: 'bold', text: 'Đinh Xuân Phúc' });
  assert.deepEqual(segments[3], {
    type: 'member',
    memberId: 'DX-01-001',
    text: 'Cụ Tổ Đinh Xuân Phúc',
  });
});
