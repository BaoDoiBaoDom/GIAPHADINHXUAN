import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SEED_CHRONICLES, SEED_EVENTS, SEED_MEMBERS } from '../data/seedData';
import { SEED_MARRIAGES, SEED_TAGS, SEED_TAG_ASSIGNMENTS } from '../data/seedV42';
import type { Marriage, Member } from '../types/genealogy';
import { normalizeVietnamese } from './genealogy';
import { computeLineageAndTagsMap } from './lineage';
import { analyzeKinshipV6 } from './kinship';
import { computeTreeV2Layout } from './treeV2';
import { computePatrilinealBranches } from './phase4Tools';
import {
  buildClanTimeline,
  generateSyntheticClanDataset,
  renderTreeV2LayoutToArchivalSvg,
  runPerformanceBenchmarkSuite,
  searchGlobalCommandPalette,
  stripChronicleMarkdown,
} from './phase5Tools';
import { buildYearlyCalendarMonths, parseDayMonth } from './mediaTools';

describe('Phase 5 — New Features (Timeline, Command Palette, Archival SVG Exporter)', () => {
  it('buildClanTimeline synthesizes chronological milestones and supports kind/branch/order filters', () => {
    const allAsc = buildClanTimeline(SEED_MEMBERS, SEED_MARRIAGES, SEED_CHRONICLES, {
      order: 'asc',
    });
    assert.ok(allAsc.length >= 20, 'Should synthesize births, memorials, marriages, and chronicles');
    for (let i = 1; i < allAsc.length; i++) {
      assert.ok(allAsc[i].year >= allAsc[i - 1].year, 'Ascending timeline must be non-decreasing');
    }

    const allDesc = buildClanTimeline(SEED_MEMBERS, SEED_MARRIAGES, SEED_CHRONICLES, {
      order: 'desc',
    });
    assert.equal(allDesc.length, allAsc.length);
    assert.ok(allDesc[0].year >= allDesc[allDesc.length - 1].year);

    const onlyMarriages = buildClanTimeline(SEED_MEMBERS, SEED_MARRIAGES, SEED_CHRONICLES, {
      kindFilter: 'marriage',
    });
    assert.ok(onlyMarriages.length > 0);
    assert.ok(onlyMarriages.every((e) => e.kind === 'marriage'));

    const onlyChronicles = buildClanTimeline(SEED_MEMBERS, SEED_MARRIAGES, SEED_CHRONICLES, {
      kindFilter: 'chronicle',
    });
    assert.ok(onlyChronicles.length >= 1);
    assert.ok(onlyChronicles.every((e) => e.kind === 'chronicle'));
  });

  it('searchGlobalCommandPalette returns curated shortcuts on empty query and accent-insensitive matches on typed query', () => {
    const lineageMap = computeLineageAndTagsMap(
      SEED_MEMBERS,
      SEED_MARRIAGES,
      SEED_TAGS,
      SEED_TAG_ASSIGNMENTS
    );

    const emptySuggestions = searchGlobalCommandPalette(
      '',
      SEED_MEMBERS,
      SEED_EVENTS,
      SEED_CHRONICLES,
      lineageMap
    );
    assert.ok(emptySuggestions.length >= 6);
    assert.ok(emptySuggestions.some((item) => item.category === 'member'));
    assert.ok(emptySuggestions.some((item) => item.category === 'event'));

    // Accent-insensitive Vietnamese search ("dinh xuan minh")
    const hits = searchGlobalCommandPalette(
      'dinh xuan minh',
      SEED_MEMBERS,
      SEED_EVENTS,
      SEED_CHRONICLES,
      lineageMap
    );
    assert.ok(hits.length > 0);
    assert.ok(
      hits.some((h) => h.category === 'member' && normalizeVietnamese(h.title).includes('dinh xuan minh'))
    );

    // Search by member ID
    const idHits = searchGlobalCommandPalette(
      'DX-01-001',
      SEED_MEMBERS,
      SEED_EVENTS,
      SEED_CHRONICLES,
      lineageMap
    );
    assert.ok(idHits.length > 0);
    assert.equal(idHits[0].targetId, 'DX-01-001');
  });

  it('renderTreeV2LayoutToArchivalSvg generates valid standalone SVG with Bezier paths and node cards', () => {
    const lineageMap = computeLineageAndTagsMap(
      SEED_MEMBERS,
      SEED_MARRIAGES,
      SEED_TAGS,
      SEED_TAG_ASSIGNMENTS
    );
    const layout = computeTreeV2Layout({
      members: SEED_MEMBERS,
      marriages: SEED_MARRIAGES,
      lineageMap,
      rootId: 'DX-01-001',
      orientation: 'vertical',
      maxDepth: 4,
      showSpouses: true,
    });
    const svg = renderTreeV2LayoutToArchivalSvg({
      layout,
      title: 'PHẢ ĐỒ DÒNG HỌ ĐINH XUÂN',
      subtitle: 'Kiểm thử xuất vector',
    });
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.endsWith('</svg>'));
    assert.ok(svg.includes('PHẢ ĐỒ DÒNG HỌ ĐINH XUÂN'));
    assert.ok(svg.includes('<path d="M'));
    assert.ok(svg.includes('<rect '));
  });
});

describe('Phase 5 — Deep Logic Edge-Case & Cycle Hardening', () => {
  it('handles cyclic parent graphs without infinite loops across Lineage, TreeV2, Patrilineal, and Kinship', () => {
    const cyclicMembers: Member[] = [
      {
        id: 'CYC-1',
        fullName: 'Đinh Xuân A',
        gender: 'male',
        generation: 1,
        branch: 'Chi Trưởng',
        fatherId: 'CYC-2',
        spouseIds: [],
        visibility: 'public',
        isLiving: false,
      },
      {
        id: 'CYC-2',
        fullName: 'Đinh Xuân B',
        gender: 'male',
        generation: 2,
        branch: 'Chi Trưởng',
        fatherId: 'CYC-1',
        spouseIds: [],
        visibility: 'public',
        isLiving: true,
      },
      {
        id: 'ISO-1',
        fullName: 'Đinh Xuân Rời',
        gender: 'male',
        generation: 3,
        branch: 'Chi Hai',
        spouseIds: [],
        visibility: 'public',
        isLiving: true,
      },
    ];
    const noMarriages: Marriage[] = [];

    const lMap = computeLineageAndTagsMap(cyclicMembers, noMarriages, [], []);
    assert.equal(Object.keys(lMap).length, 3);

    const layout = computeTreeV2Layout({
      members: cyclicMembers,
      marriages: noMarriages,
      lineageMap: lMap,
      rootId: 'CYC-1',
      orientation: 'vertical',
      maxDepth: 5,
    });
    assert.ok(layout.totalNodes >= 1 && layout.totalNodes <= 3);

    const patrilineal = computePatrilinealBranches(cyclicMembers, noMarriages, lMap);
    assert.equal(patrilineal.invariantPassed, true);
    assert.equal(patrilineal.accountedTotal, 3);

    const kin = analyzeKinshipV6('CYC-1', 'ISO-1', cyclicMembers, noMarriages);
    assert.ok(kin !== null);
    assert.equal(kin!.connected, false);
  });

  it('normalizes tricky Vietnamese diacritics (đ/Đ, ư, ơ, mixed tones) consistently', () => {
    assert.equal(normalizeVietnamese('Đinh Xuân Đạt — Nghệ An'), 'dinh xuan dat — nghe an');
    assert.equal(normalizeVietnamese('Nguyễn Thị Phượng'), 'nguyen thi phuong');
    assert.equal(normalizeVietnamese('ĐƯỜNG ƯNG ƠI'), 'duong ung oi');
  });

  it('enforces Invariant #14 on disconnected multi-island graphs with zero double counting', () => {
    const islandMembers: Member[] = [
      { id: 'R1', fullName: 'Đinh Xuân Gốc', gender: 'male', generation: 1, branch: 'Chi Trưởng', spouseIds: [], visibility: 'public', isLiving: false },
      { id: 'C1', fullName: 'Đinh Xuân Con', gender: 'male', generation: 2, branch: 'Chi Trưởng', fatherId: 'R1', spouseIds: [], visibility: 'public', isLiving: true },
      { id: 'O1', fullName: 'Người Rời 1', gender: 'male', generation: 4, branch: 'Chi Ba', spouseIds: [], visibility: 'public', isLiving: true },
      { id: 'O2', fullName: 'Người Rời 2', gender: 'female', generation: 4, branch: 'Chi Ba', spouseIds: [], visibility: 'public', isLiving: true },
    ];
    const lMap = computeLineageAndTagsMap(islandMembers, [], SEED_TAGS, []);
    const report = computePatrilinealBranches(islandMembers, [], lMap);
    assert.equal(report.invariantPassed, true);
    assert.equal(report.accountedTotal, 4);
    const unconnected = report.buckets.find((b) => b.kind === 'unconnected');
    assert.ok(unconnected);
    assert.equal(unconnected.members.length, 2);
  });
});

describe('Phase 5 — Scale & Quantitative Performance Benchmarks (500 & 1,000 Members)', () => {
  it('generates deterministic 500-member synthetic clan and passes all 7 performance & invariant benchmarks', () => {
    const dsA = generateSyntheticClanDataset(500, 202604);
    const dsB = generateSyntheticClanDataset(500, 202604);
    assert.equal(dsA.members.length, 500);
    assert.equal(dsA.members[250].fullName, dsB.members[250].fullName, 'Generator must be deterministic');

    const report = runPerformanceBenchmarkSuite(dsA);
    assert.equal(report.memberCount, 500);
    assert.equal(report.totalChecks, 7);
    assert.equal(
      report.passedCount,
      7,
      `Expected 7/7 benchmarks PASS, got failures: ${report.metrics
        .filter((m) => !m.passed)
        .map((m) => `${m.id}=${m.durationMs}ms (budget ${m.budgetMs}ms, ${m.detail})`)
        .join('; ')}`
    );
    assert.ok(report.totalMs < 900, `Total 500-member suite took ${report.totalMs}ms (>900ms)`);
  });

  it('scales cleanly to 1,000 members with strict Invariant #14 and fast sub-second execution', () => {
    const ds1000 = generateSyntheticClanDataset(1000, 202605);
    assert.equal(ds1000.members.length, 1000);

    const t0 = performance.now();
    const lMap = computeLineageAndTagsMap(
      ds1000.members,
      ds1000.marriages,
      ds1000.tags,
      ds1000.tagAssignments
    );
    const pat = computePatrilinealBranches(ds1000.members, ds1000.marriages, lMap);
    const timeline = buildClanTimeline(ds1000.members, ds1000.marriages, ds1000.chronicles);
    const elapsed = performance.now() - t0;

    assert.equal(Object.keys(lMap).length, 1000);
    assert.equal(pat.invariantPassed, true, 'Invariant #14 must hold at 1,000 members');
    assert.equal(pat.accountedTotal, 1000);
    assert.ok(timeline.length >= 1000);
    assert.ok(elapsed < 600, `1,000-member lineage+patrilineal+timeline took ${elapsed.toFixed(1)}ms (>600ms)`);
  });
});

describe('Timeline & Annual Calendar Upgrades (Option 2A & ISO/Markdown Fixes)', () => {
  it('parseDayMonth accurately handles ISO YYYY-MM-DD, DD/MM/YYYY, and DD/MM formats', () => {
    assert.deepEqual(parseDayMonth('1986-05-14'), { day: 14, month: 5 });
    assert.deepEqual(parseDayMonth('2012/08/03'), { day: 3, month: 8 });
    assert.deepEqual(parseDayMonth('15/06/1941'), { day: 15, month: 6 });
    assert.deepEqual(parseDayMonth('28/07'), { day: 28, month: 7 });
    assert.equal(parseDayMonth('1986'), null);
    assert.equal(parseDayMonth('1986-19-40'), null);
  });

  it('buildClanTimeline supports pre-1700 years, strips chronicle markdown, and sorts intra-year dates cleanly', () => {
    const sampleMembers: Member[] = [
      {
        id: 'M_EARLY',
        fullName: 'Đinh Xuân Khởi Tổ',
        gender: 'male',
        generation: 1,
        branch: 'Đinh Xuân',
        birthYear: 1650,
        deathYear: 1715,
        isLiving: false,
        spouseIds: [],
        visibility: 'public',
      },
      {
        id: 'M_MAR',
        fullName: 'Đinh Xuân Xuân',
        gender: 'male',
        generation: 14,
        branch: 'Đinh Xuân',
        birthDate: '1990-03-10',
        birthYear: 1990,
        isLiving: true,
        spouseIds: [],
        visibility: 'public',
      },
      {
        id: 'M_NOV',
        fullName: 'Đinh Xuân Đông',
        gender: 'male',
        generation: 14,
        branch: 'Đinh Xuân',
        birthDate: '25/11/1990',
        birthYear: 1990,
        isLiving: true,
        spouseIds: [],
        visibility: 'public',
      },
    ];

    const sampleChronicles = [
      {
        id: 'CH_1',
        order: 1,
        title: 'Khởi nguồn năm 1650',
        period: '1650 – 1715',
        content: '[cover:media:IMG1]\n## Chương I\n**Thủy tổ** lập ấp tại [[Đinh Xuân Khởi Tổ|M_EARLY]] năm 1650.',
        visibility: 'public' as const,
      },
    ];

    const desc = buildClanTimeline(sampleMembers, [], sampleChronicles, { order: 'desc' });
    const births1990 = desc.filter((e) => e.year === 1990 && e.kind === 'birth');
    assert.equal(births1990.length, 2);
    assert.equal(births1990[0].memberId, 'M_NOV', 'In desc order, Nov 1990 must precede Mar 1990');
    assert.equal(births1990[0].dateLabel, '25/11/1990');
    assert.equal(births1990[1].memberId, 'M_MAR');
    assert.equal(births1990[1].dateLabel, '10/03/1990');

    const earlyBirth = desc.find((e) => e.memberId === 'M_EARLY' && e.kind === 'birth');
    assert.ok(earlyBirth, 'Pre-1700 year (1650) must be included');
    assert.equal(earlyBirth!.year, 1650);

    const chr = desc.find((e) => e.kind === 'chronicle');
    assert.ok(chr);
    assert.equal(chr!.chronicleId, 'CH_1');
    assert.doesNotMatch(chr!.detail ?? '', /\[cover:|##|\*\*|\[\[/);
    assert.match(stripChronicleMarkdown('**A** ![img](u) [[B|ID]]'), /^A B$/);
  });

  it('buildYearlyCalendarMonths Option 2A maps lunar memorials to upcoming Solar month in ALL mode and keeps Lunar month in lunar mode', () => {
    const refDate = new Date(2026, 0, 1); // 01/01/2026 DL
    const members: Member[] = [
      {
        id: 'DX_MEM_LUNAR',
        fullName: 'Đinh Xuân Tiền Nhân',
        gender: 'male',
        generation: 1,
        branch: 'Đinh Xuân',
        isLiving: false,
        deathYear: 1980,
        lunarMemorialDate: '15/01', // Rằm tháng Giêng 2026 ÂL = 03/03/2026 DL (Solar month 3)
        spouseIds: [],
        visibility: 'public',
      },
      {
        id: 'DX_ISO_BDAY',
        fullName: 'Đinh Xuân Hậu Duệ',
        gender: 'male',
        generation: 2,
        branch: 'Đinh Xuân',
        fatherId: 'DX_MEM_LUNAR',
        isLiving: true,
        birthDate: '1995-03-20', // ISO format: 20/03 DL (Solar month 3)
        birthYear: 1995,
        spouseIds: [],
        visibility: 'public',
      },
    ];

    const allMode = buildYearlyCalendarMonths([], members, undefined, {
      calendarFilter: 'ALL',
      referenceDate: refDate,
    });
    const marchEntries = allMode.find((g) => g.month === 3)!.entries;
    assert.equal(marchEntries.length, 2, 'Both 15/01 ÂL (03/03/2026 DL) and 20/03 DL belong to Solar Month 3');
    assert.equal(marchEntries[0].relatedMemberId, 'DX_MEM_LUNAR');
    assert.equal(marchEntries[0].dateLabel, '15/01 ÂL');
    assert.equal(marchEntries[0].nextSolarDateLabel, '03/03/2026 DL');
    assert.equal(marchEntries[0].daysUntil, 61);
    assert.equal(marchEntries[1].relatedMemberId, 'DX_ISO_BDAY');
    assert.equal(marchEntries[1].dateLabel, '20/03 DL');

    const lunarMode = buildYearlyCalendarMonths([], members, undefined, {
      calendarFilter: 'lunar',
      referenceDate: refDate,
    });
    const lunarJan = lunarMode.find((g) => g.month === 1)!;
    assert.equal(lunarJan.monthLabel, 'Tháng 1 Âm lịch');
    assert.equal(lunarJan.entries.length, 1);
    assert.equal(lunarJan.entries[0].relatedMemberId, 'DX_MEM_LUNAR');
  });
});

