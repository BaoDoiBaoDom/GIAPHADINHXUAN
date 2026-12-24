import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  Album,
  AuditLogEntry,
  ClanEvent,
  Marriage,
  MediaItem,
  Member,
  TagAssignment,
} from '../types/genealogy';
import {
  areDirectlyRelatedByBlood,
  isAncestorOf,
  sanitizeExternalUrl,
  validateMemberGraphIntegrity,
} from './validation';
import {
  exportMembersToCsv,
  planMemberMerge,
  planMemberPurge,
  planMemberRollback,
} from './phase4Tools';
import { getMediaThumbnailUrl, parseVideoPlayback } from './phase3Tools';

const SAMPLE_CHAIN: Member[] = [
  {
    id: 'A',
    fullName: 'Đinh Xuân Ông',
    gender: 'male',
    generation: 1,
    branch: 'Chi 1',
    birthYear: 1920,
    isLiving: false,
    spouseIds: ['A_WIFE'],
    visibility: 'public',
    version: 1,
  },
  {
    id: 'A_WIFE',
    fullName: 'Nguyễn Thị Bà',
    gender: 'female',
    generation: 1,
    branch: 'Chi 1',
    birthYear: 1924,
    isLiving: false,
    spouseIds: ['A'],
    visibility: 'public',
    version: 1,
  },
  {
    id: 'B',
    fullName: 'Đinh Xuân Cha',
    gender: 'male',
    generation: 2,
    branch: 'Chi 1',
    birthYear: 1950,
    isLiving: true,
    fatherId: 'A',
    motherId: 'A_WIFE',
    spouseIds: [],
    visibility: 'public',
    version: 1,
  },
  {
    id: 'C',
    fullName: 'Đinh Xuân Cháu',
    gender: 'male',
    generation: 3,
    branch: 'Chi 1',
    birthYear: 1980,
    isLiving: true,
    fatherId: 'B',
    spouseIds: [],
    visibility: 'public',
    version: 1,
  },
];

test('CRIT-05: validateMemberGraphIntegrity blocks duplicate IDs, multi-hop cycles, gender mismatch, birth year paradox, and direct blood marriage', () => {
  // 1. Duplicate ID on create
  const dupRes = validateMemberGraphIntegrity(
    { ...SAMPLE_CHAIN[3], id: 'C', fullName: 'Đinh Xuân Trùng' },
    SAMPLE_CHAIN,
    { isEdit: false }
  );
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.errors.id);

  // 2. Multi-hop ancestor-descendant cycle (setting A.fatherId = C when A -> B -> C)
  const cycleRes = validateMemberGraphIntegrity(
    { ...SAMPLE_CHAIN[0], fatherId: 'C', birthYear: undefined },
    SAMPLE_CHAIN,
    { isEdit: true }
  );
  assert.equal(cycleRes.valid, false);
  assert.ok(cycleRes.errors.fatherId?.includes('Vòng lặp'));

  // 3. Gender mismatch (assigning female A_WIFE as father)
  const genderRes = validateMemberGraphIntegrity(
    { ...SAMPLE_CHAIN[3], fatherId: 'A_WIFE' },
    SAMPLE_CHAIN,
    { isEdit: true }
  );
  assert.equal(genderRes.valid, false);
  assert.ok(genderRes.errors.fatherId?.includes('giới tính'));

  // 4. Birth year paradox (father born 1975, child born 1980 -> only 5 yrs apart)
  const ageRes = validateMemberGraphIntegrity(
    { ...SAMPLE_CHAIN[3], birthYear: 1955, fatherId: 'B' },
    SAMPLE_CHAIN,
    { isEdit: true }
  );
  assert.equal(ageRes.valid, false);
  assert.ok(ageRes.errors.fatherId?.includes('Năm sinh'));

  // 5. Direct blood marriage (A marrying grandchild C)
  const incestRes = validateMemberGraphIntegrity(
    { ...SAMPLE_CHAIN[0], spouseIds: ['C'] },
    SAMPLE_CHAIN,
    { isEdit: true, spouseIds: ['C'] }
  );
  assert.equal(incestRes.valid, false);
  assert.ok(incestRes.errors.spouseIds);

  // 6. Unsafe javascript: photo URL rejected
  const urlRes = validateMemberGraphIntegrity(
    { ...SAMPLE_CHAIN[2], photoUrl: 'javascript:alert(1)' },
    SAMPLE_CHAIN,
    { isEdit: true }
  );
  assert.equal(urlRes.valid, false);
  assert.ok(urlRes.errors.photoUrl);

  // 7. Valid child passes cleanly
  const okRes = validateMemberGraphIntegrity(
    {
      id: 'D',
      fullName: 'Đinh Xuân Chắt',
      gender: 'male',
      generation: 4,
      branch: 'Chi 1',
      birthYear: 2008,
      isLiving: true,
      fatherId: 'C',
      spouseIds: [],
      photoUrl: 'https://example.com/avatar.jpg',
      visibility: 'public',
    },
    SAMPLE_CHAIN,
    { isEdit: false }
  );
  assert.equal(okRes.valid, true);
  assert.equal(isAncestorOf('A', 'C', SAMPLE_CHAIN), true);
  assert.equal(areDirectlyRelatedByBlood('A', 'C', SAMPLE_CHAIN), true);
});

test('CRIT-04: planMemberMerge blocks multi-hop ancestor-descendant merge', () => {
  const res = planMemberMerge({
    primaryId: 'A',
    duplicateId: 'C',
    members: SAMPLE_CHAIN,
    marriages: [],
    tagAssignments: [],
    media: [],
    events: [],
  });
  assert.equal(res.ok, false);
  assert.ok(res.error?.includes('tổ tiên – hậu duệ'));
});

test('CRIT-04: planMemberRollback blocks GOP_HO_SO/XOA_VINH_VIEN and blocks restoring cycles', () => {
  const mergeLog: AuditLogEntry = {
    id: 'NK_1',
    timestamp: '2026-04-01T00:00:00.000Z',
    actorUid: 'admin',
    actorEmail: 'admin@test.com',
    action: 'GOP_HO_SO',
    table: 'ThanhVien',
    targetId: 'A',
    oldValueJson: JSON.stringify(SAMPLE_CHAIN[0]),
  };
  const mergeRb = planMemberRollback(mergeLog, SAMPLE_CHAIN);
  assert.equal(mergeRb.ok, false);
  assert.ok(mergeRb.reason?.includes('Gộp hồ sơ'));

  // Snapshot where A had fatherId = 'C' (which is currently A's grandchild)
  const cyclicLog: AuditLogEntry = {
    id: 'NK_2',
    timestamp: '2026-04-01T00:00:00.000Z',
    actorUid: 'admin',
    actorEmail: 'admin@test.com',
    action: 'CHINH_SUA',
    table: 'ThanhVien',
    targetId: 'A',
    oldValueJson: JSON.stringify({ ...SAMPLE_CHAIN[0], fatherId: 'C' }),
  };
  const cyclicRb = planMemberRollback(cyclicLog, SAMPLE_CHAIN, { force: true });
  assert.equal(cyclicRb.ok, false);
  assert.ok(cyclicRb.reason?.includes('vòng lặp'));
});

test('CRIT-03: planMemberPurge cascades cleanup across members, marriages, tagAssignments, media, events, and albums', () => {
  const marriages: Marriage[] = [
    { id: 'HN_1', husbandId: 'A', wifeId: 'A_WIFE', status: 'married', order: 1, visibility: 'public' },
  ];
  const tagAssignments: TagAssignment[] = [
    { id: 'GT_1', memberId: 'A', tagId: 'TAG_DX', exclude: false, visibility: 'public' },
    { id: 'GT_2', memberId: 'B', tagId: 'TAG_DX', exclude: false, visibility: 'public' },
  ];
  const media: MediaItem[] = [
    {
      id: 'MED_1',
      memberId: 'A',
      url: 'https://example.com/1.jpg',
      title: 'Ảnh Cụ A',
      mediaType: 'image',
      order: 1,
      taggedMemberIds: ['A', 'B'],
      faceTagsJson: JSON.stringify([
        { id: 'A', name: 'Đinh Xuân Ông', x: 20, y: 30 },
        { id: 'B', name: 'Đinh Xuân Cha', x: 60, y: 30 },
      ]),
      visibility: 'public',
    },
  ];
  const events: ClanEvent[] = [
    {
      id: 'EV_1',
      title: 'Giỗ Cụ A',
      category: 'MEMORIAL',
      calendarType: 'lunar',
      day: 10,
      month: 3,
      relatedMemberId: 'A',
      visibility: 'public',
    },
  ];
  const albums: Album[] = [
    { id: 'ALB_1', memberId: 'A', title: 'Album Cụ A', visibility: 'public' },
  ];

  const plan = planMemberPurge({
    memberId: 'A',
    members: SAMPLE_CHAIN,
    marriages,
    tagAssignments,
    media,
    events,
    albums,
  });

  // A_WIFE loses spouse 'A'; B loses fatherId 'A'
  assert.equal(plan.updatedMembers.length, 2);
  const updatedB = plan.updatedMembers.find((m) => m.id === 'B');
  const updatedWife = plan.updatedMembers.find((m) => m.id === 'A_WIFE');
  assert.equal(updatedB?.fatherId, undefined);
  assert.deepEqual(updatedWife?.spouseIds, []);

  assert.deepEqual(plan.removedMarriageIds, ['HN_1']);
  assert.deepEqual(plan.removedTagAssignmentIds, ['GT_1']);
  assert.equal(plan.updatedMedia.length, 1);
  assert.equal(plan.updatedMedia[0].memberId, undefined);
  assert.deepEqual(plan.updatedMedia[0].taggedMemberIds, ['B']);
  assert.ok(!plan.updatedMedia[0].faceTagsJson?.includes('"A"'));
  assert.equal(plan.updatedEvents[0].relatedMemberId, undefined);
  assert.equal(plan.updatedAlbums[0].memberId, undefined);
});

test('MED-03 & MED-06: URL sanitization blocks javascript: protocol and CSV neutralizes formula triggers', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeExternalUrl('https://example.com/photo.jpg'), 'https://example.com/photo.jpg');

  const playback = parseVideoPlayback({
    url: 'javascript:alert(1)',
    mediaType: 'video',
    source: 'url',
    thumbUrl: 'javascript:evil()',
  });
  assert.equal(playback.watchUrl, '');
  assert.equal(playback.directUrl, undefined);
  assert.equal(playback.autoThumbUrl, undefined);
  assert.equal(
    getMediaThumbnailUrl({
      id: 'M1',
      url: 'javascript:alert(1)',
      title: 'Test',
      mediaType: 'image',
      order: 1,
      taggedMemberIds: [],
      visibility: 'public',
    }),
    null
  );

  const csv = exportMembersToCsv([
    {
      ...SAMPLE_CHAIN[2],
      fullName: '=HYPERLINK("http://evil.com","Click")',
      occupation: '+CMD|calc',
    },
  ]);
  assert.ok(csv.includes("'=HYPERLINK"), 'Formula starting with = must be escaped with leading apostrophe');
  assert.ok(csv.includes("'+CMD|calc"), 'Formula starting with + must be escaped with leading apostrophe');
});
