import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClanTag, Marriage, Member, TagAssignment } from '../types/genealogy';
import { computeLineageAndTagsMap } from './lineage';
import {
  computeDefaultTreeV2RootId,
  computeTreeV2Layout,
  expandOneMoreLevelMap,
  findBloodPathFromRoot,
  getAncestorChain,
} from './treeV2';
import {
  applyBurialStandardization,
  buildBurialDirectory,
  buildBurialDirectoryZaloSummary,
  buildProfileZaloSummary,
  computeBurialStandardizeDryRun,
  computeTagStatsRows,
  formatLunarDateLabel,
  getBurialPlaceVariants,
  groupBurialsByCemetery,
  makeBurialGroupKey,
  splitBurialLocation,
} from './x4Tools';

const SAMPLE_TAGS: ClanTag[] = [
  {
    id: 'THE0001',
    name: 'Dòng họ Đinh Xuân',
    category: 'DONG_HO',
    color: '#065f46',
    inheritance: 'phu_he',
    autoAssign: true,
    order: 1,
    visibility: 'public',
  },
  {
    id: 'THE0002',
    name: 'Chi Giáp — Xuân Hòa',
    category: 'CHI_NHANH',
    color: '#92400e',
    inheritance: 'phu_he_sp',
    autoAssign: false,
    order: 2,
    visibility: 'public',
  },
];

const SAMPLE_MEMBERS: Member[] = [
  {
    id: 'DX0001',
    fullName: 'Đinh Xuân Tổ',
    gender: 'male',
    generation: 1,
    branch: 'Chi Giáp',
    birthYear: 1920,
    deathYear: 1995,
    deathDateSolar: '15/08/1995',
    lunarMemorialDate: '20/07',
    isClanMemorial: true,
    isLiving: false,
    spouseIds: ['DX0002'],
    hometown: 'Xuân Hòa, Nam Đàn, Nghệ An',
    burialPlace: 'Nghĩa trang xã Xuân Hòa — https://maps.app.goo.gl/abc123',
    visibility: 'public',
  },
  {
    id: 'DX0002',
    fullName: 'Nguyễn Thị Cụ',
    gender: 'female',
    generation: 1,
    branch: 'Dâu Chi Giáp',
    birthYear: 1922,
    deathYear: 2001,
    lunarMemorialDate: '12/04',
    isLiving: false,
    spouseIds: ['DX0001'],
    burialPlace: 'NT Xuân Hòa',
    visibility: 'public',
  },
  {
    id: 'DX0003',
    fullName: 'Đinh Xuân Trưởng',
    gender: 'male',
    generation: 2,
    branch: 'Chi Giáp',
    birthYear: 1945,
    deathYear: 2020,
    lunarMemorialDate: '05/09',
    isLiving: false,
    fatherId: 'DX0001',
    motherId: 'DX0002',
    spouseIds: ['DX0004'],
    burialPlace: 'Nghĩa trang Xuân Hòa (18.7123, 105.5123)',
    visibility: 'public',
  },
  {
    id: 'DX0004',
    fullName: 'Trần Thị Lan',
    gender: 'female',
    generation: 2,
    branch: 'Dâu Chi Giáp',
    birthYear: 1948,
    isLiving: true,
    spouseIds: ['DX0003'],
    province: 'Nghệ An',
    visibility: 'public',
  },
  {
    id: 'DX0005',
    fullName: 'Đinh Thị Hoa',
    gender: 'female',
    generation: 2,
    branch: 'Chi Giáp',
    birthYear: 1950,
    isLiving: true,
    fatherId: 'DX0001',
    motherId: 'DX0002',
    spouseIds: ['DX0006'],
    visibility: 'public',
  },
  {
    id: 'DX0006',
    fullName: 'Lê Văn Rể',
    gender: 'male',
    generation: 2,
    branch: 'Rể Chi Giáp',
    birthYear: 1949,
    isLiving: true,
    spouseIds: ['DX0005'],
    visibility: 'public',
  },
  {
    id: 'DX0007',
    fullName: 'Đinh Xuân Minh',
    gender: 'male',
    generation: 3,
    branch: 'Chi Giáp',
    birthYear: 1974,
    isLiving: true,
    fatherId: 'DX0003',
    motherId: 'DX0004',
    spouseIds: ['DX0008'],
    province: 'TP. Hồ Chí Minh',
    occupation: 'Kỹ sư',
    visibility: 'public',
  },
  {
    id: 'DX0008',
    fullName: 'Phạm Thị Mai',
    gender: 'female',
    generation: 3,
    branch: 'Dâu Chi Giáp',
    birthYear: 1976,
    isLiving: true,
    spouseIds: ['DX0007'],
    visibility: 'public',
  },
  {
    id: 'DX0009',
    fullName: 'Lê Minh Cháu Ngoại',
    gender: 'male',
    generation: 3,
    branch: 'Ngoại Chi Giáp',
    birthYear: 1978,
    isLiving: true,
    fatherId: 'DX0006',
    motherId: 'DX0005',
    spouseIds: [],
    visibility: 'public',
  },
  {
    id: 'DX0010',
    fullName: 'Đinh Xuân An',
    gender: 'male',
    generation: 4,
    branch: 'Chi Giáp',
    birthYear: 2002,
    isLiving: true,
    fatherId: 'DX0007',
    motherId: 'DX0008',
    spouseIds: [],
    visibility: 'public',
  },
];

const SAMPLE_MARRIAGES: Marriage[] = [
  { id: 'HN01', husbandId: 'DX0001', wifeId: 'DX0002', status: 'married', order: 1, visibility: 'public' },
  { id: 'HN02', husbandId: 'DX0003', wifeId: 'DX0004', status: 'married', order: 1, visibility: 'public' },
  { id: 'HN03', husbandId: 'DX0006', wifeId: 'DX0005', status: 'married', order: 1, visibility: 'public' },
  { id: 'HN04', husbandId: 'DX0007', wifeId: 'DX0008', status: 'married', order: 1, visibility: 'public' },
];

const SAMPLE_ASSIGNMENTS: TagAssignment[] = [
  { id: 'GT01', memberId: 'DX0001', tagId: 'THE0001', exclude: false, visibility: 'public' },
  { id: 'GT02', memberId: 'DX0003', tagId: 'THE0002', exclude: false, visibility: 'public' },
];

const LINEAGE_MAP = computeLineageAndTagsMap(
  SAMPLE_MEMBERS,
  SAMPLE_MARRIAGES,
  SAMPLE_TAGS,
  SAMPLE_ASSIGNMENTS,
  'DX0001'
);

test('Tree V2: auto-root climbs 2 generations and handles in-law focus via spouse', () => {
  assert.equal(computeDefaultTreeV2RootId('DX0010', SAMPLE_MEMBERS, SAMPLE_MARRIAGES, 2), 'DX0003');
  assert.equal(computeDefaultTreeV2RootId('DX0008', SAMPLE_MEMBERS, SAMPLE_MARRIAGES, 2), 'DX0001');
});

test('Tree V2: vertical & horizontal layouts have valid non-negative coordinates and identical topology', () => {
  const vLayout = computeTreeV2Layout({
    members: SAMPLE_MEMBERS,
    marriages: SAMPLE_MARRIAGES,
    lineageMap: LINEAGE_MAP,
    rootId: 'DX0001',
    orientation: 'vertical',
    maxDepth: 4,
    showSpouses: true,
    patrilinealOnly: false,
  });

  const hLayout = computeTreeV2Layout({
    members: SAMPLE_MEMBERS,
    marriages: SAMPLE_MARRIAGES,
    lineageMap: LINEAGE_MAP,
    rootId: 'DX0001',
    orientation: 'horizontal',
    maxDepth: 4,
    showSpouses: true,
    patrilinealOnly: false,
  });

  assert.equal(vLayout.totalNodes, hLayout.totalNodes);
  assert.equal(vLayout.edges.length, hLayout.edges.length);
  assert.ok(vLayout.nodeById['DX0010']);
  assert.ok(vLayout.nodeById['DX0009']); // maternal grandson shown when patrilinealOnly=false

  for (const n of [...vLayout.nodes, ...hLayout.nodes]) {
    assert.ok(n.x >= 0 && n.y >= 0, `Invalid coordinates for ${n.id}`);
    assert.ok(n.boxW > 0 && n.boxH > 0);
  }
  for (const e of [...vLayout.edges, ...hLayout.edges]) {
    assert.ok(e.pathD.startsWith('M ') && e.pathD.includes(' C '));
  }
});

test('Tree V2: patrilinealOnly hides female descendants unless highlighted on bloodline path', () => {
  const patLayout = computeTreeV2Layout({
    members: SAMPLE_MEMBERS,
    marriages: SAMPLE_MARRIAGES,
    lineageMap: LINEAGE_MAP,
    rootId: 'DX0001',
    orientation: 'vertical',
    maxDepth: 4,
    patrilinealOnly: true,
  });

  assert.ok(patLayout.nodeById['DX0005']);
  assert.equal(patLayout.nodeById['DX0009'], undefined);
  assert.equal(patLayout.nodeById['DX0005'].hiddenByPatrilineal, true);

  const pathToMaternal = findBloodPathFromRoot('DX0001', 'DX0009', SAMPLE_MEMBERS, SAMPLE_MARRIAGES);
  assert.deepEqual(pathToMaternal, ['DX0001', 'DX0005', 'DX0009']);

  const highlightedLayout = computeTreeV2Layout({
    members: SAMPLE_MEMBERS,
    marriages: SAMPLE_MARRIAGES,
    lineageMap: LINEAGE_MAP,
    rootId: 'DX0001',
    orientation: 'vertical',
    maxDepth: 4,
    patrilinealOnly: true,
    highlightPathIds: pathToMaternal,
  });
  assert.ok(highlightedLayout.nodeById['DX0009']);
  assert.equal(highlightedLayout.edges.filter((e) => e.isHighlight).length, 2);
});

test('Tree V2: expandOneMoreLevelMap expands frontier collapsed nodes & getAncestorChain returns ordered trail', () => {
  const shallow = computeTreeV2Layout({
    members: SAMPLE_MEMBERS,
    marriages: SAMPLE_MARRIAGES,
    lineageMap: LINEAGE_MAP,
    rootId: 'DX0001',
    orientation: 'vertical',
    maxDepth: 1,
  });
  assert.equal(shallow.nodeById['DX0007'], undefined);
  assert.equal(shallow.hasExpandableNodes, true);

  const { nextExpanded, nextCollapsed, addedCount } = expandOneMoreLevelMap(shallow, {}, {});
  assert.ok(addedCount >= 1);

  const expanded = computeTreeV2Layout({
    members: SAMPLE_MEMBERS,
    marriages: SAMPLE_MARRIAGES,
    lineageMap: LINEAGE_MAP,
    rootId: 'DX0001',
    orientation: 'vertical',
    maxDepth: 1,
    expandedMap: nextExpanded,
    collapsedMap: nextCollapsed,
  });
  assert.ok(expanded.nodeById['DX0007']);

  const chain = getAncestorChain('DX0010', SAMPLE_MEMBERS);
  assert.deepEqual(
    chain.map((m) => m.id),
    ['DX0001', 'DX0003', 'DX0007', 'DX0010']
  );
});

test('X4 Burial: splitBurialLocation parses Maps URL, GPS coordinates, and plain text accurately', () => {
  const withUrl = splitBurialLocation('Nghĩa trang xã Xuân Hòa — https://maps.app.goo.gl/abc123');
  assert.equal(withUrl.hasDirectPin, true);
  assert.equal(withUrl.placeName, 'Nghĩa trang xã Xuân Hòa');
  assert.equal(withUrl.mapsUrl, 'https://maps.app.goo.gl/abc123');

  const withGps = splitBurialLocation('Nghĩa trang Xuân Hòa (18.7123, 105.5123)');
  assert.equal(withGps.hasDirectPin, true);
  assert.equal(withGps.placeName, 'Nghĩa trang Xuân Hòa');
  assert.equal(withGps.pinPart, '18.7123,105.5123');
  assert.ok(withGps.mapsUrl.includes('18.7123%2C105.5123'));

  const plain = splitBurialLocation('NT Xuân Hòa');
  assert.equal(plain.hasDirectPin, false);
  assert.equal(plain.placeName, 'NT Xuân Hòa');
  assert.ok(plain.mapsUrl.startsWith('https://www.google.com/maps/search/'));
});

test('X4 Burial: makeBurialGroupKey groups inconsistent cemetery variants together', () => {
  assert.equal(makeBurialGroupKey('Nghĩa trang xã Xuân Hòa'), 'xuan hoa');
  assert.equal(makeBurialGroupKey('NT Xuân Hòa'), 'xuan hoa');
  assert.equal(makeBurialGroupKey('Nghĩa trang Xuân Hòa (18.7123, 105.5123)'), 'xuan hoa');

  const dir = buildBurialDirectory(SAMPLE_MEMBERS, LINEAGE_MAP);
  assert.equal(dir.length, 3);
  const groups = groupBurialsByCemetery(dir);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].items.length, 3);
  assert.equal(groups[0].pinnedCount, 2);
  assert.equal(groups[0].unpinnedCount, 1);
});

test('Y2b Burial Standardization Dry-run preserves individual GPS/Maps pins & attaches shared pin only to unpinned', () => {
  const variants = getBurialPlaceVariants(SAMPLE_MEMBERS);
  const allNames = variants.map((v) => v.placeName);
  const dryRun = computeBurialStandardizeDryRun(
    SAMPLE_MEMBERS,
    allNames,
    'Nghĩa trang Xuân Hòa, Nam Đàn',
    true,
    'https://maps.app.goo.gl/sharedCemetery',
    LINEAGE_MAP
  );

  assert.equal(dryRun.totalAffected, 3);
  assert.equal(dryRun.preservedPinsCount, 2);
  assert.equal(dryRun.attachedSharedPinsCount, 1);

  const { updatedMembers, changedMembers } = applyBurialStandardization(SAMPLE_MEMBERS, dryRun);
  assert.equal(changedMembers.length, 3);

  const dx1 = updatedMembers.find((m) => m.id === 'DX0001')!;
  const dx2 = updatedMembers.find((m) => m.id === 'DX0002')!;
  const dx3 = updatedMembers.find((m) => m.id === 'DX0003')!;

  assert.equal(dx1.burialPlace, 'Nghĩa trang Xuân Hòa, Nam Đàn — https://maps.app.goo.gl/abc123');
  assert.equal(dx2.burialPlace, 'Nghĩa trang Xuân Hòa, Nam Đàn — https://maps.app.goo.gl/sharedCemetery');
  assert.equal(dx3.burialPlace, 'Nghĩa trang Xuân Hòa, Nam Đàn — 18.7123,105.5123');
});

test('X4 Zalo summary & 2-axis Tag stats format cleanly and enforce privacy', () => {
  const zaloText = buildProfileZaloSummary(
    SAMPLE_MEMBERS[0],
    SAMPLE_MEMBERS,
    SAMPLE_MARRIAGES,
    LINEAGE_MAP,
    {
      privatePii: { memberId: 'DX0001', phone: '0909123456', email: 'secret@example.com' },
      includePii: false,
    }
  );
  assert.ok(zaloText.includes('Đinh Xuân Tổ'));
  assert.ok(zaloText.includes('Đời 1'));
  assert.ok(zaloText.includes('20/07 ÂL'));
  assert.ok(zaloText.includes('https://maps.app.goo.gl/abc123'));
  assert.equal(zaloText.includes('0909123456'), false);

  const burialZalo = buildBurialDirectoryZaloSummary(buildBurialDirectory(SAMPLE_MEMBERS, LINEAGE_MAP));
  assert.ok(burialZalo.includes('DANH BẠ MỘ PHẦN'));
  assert.ok(burialZalo.includes('Đinh Xuân Tổ'));

  const tagStats = computeTagStatsRows(SAMPLE_MEMBERS, SAMPLE_TAGS, LINEAGE_MAP);
  const chiGiap = tagStats.find((r) => r.tag.id === 'THE0002')!;
  // DX0003 (direct), DX0007 (phu_he), DX0010 (phu_he), plus spouses DX0004 & DX0008 via _sp = 5 total
  assert.equal(chiGiap.total, 5);
  assert.equal(chiGiap.viaSpouseCount, 2);

  const livingOnly = computeTagStatsRows(SAMPLE_MEMBERS, SAMPLE_TAGS, LINEAGE_MAP, { onlyLiving: true });
  const chiGiapLiving = livingOnly.find((r) => r.tag.id === 'THE0002')!;
  assert.equal(chiGiapLiving.total, 4);

  assert.equal(formatLunarDateLabel('05/02 ÂL'), '05/02 ÂL');
  assert.equal(formatLunarDateLabel('20/07', true), '20/07 ÂL (nhuận)');
});
