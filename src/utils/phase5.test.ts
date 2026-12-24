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
} from './phase5Tools';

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
