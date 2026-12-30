import test from 'node:test';
import assert from 'node:assert/strict';
import type { Marriage, Member } from '../types/genealogy';
import { buildTree5, resolveTreeSpouses } from './genealogy';
import {
  buildRelationSubtreePlan,
  collapseRootDownOneGeneration,
  computeAccordionToggleMaps,
  computeSmartV2CollapsedMap,
  computeSpouseBranchToggleMaps,
  computeTreeV1AutoBudget,
  computeTreeV1ExtraGen,
  computeTreeV2Layout,
  expandRootUpOneGeneration,
  findBloodPathFromRoot,
  makeSpouseBranchKey,
  TREE_V2_CFG,
} from './treeV2';

function makeMember(partial: Partial<Member> & { id: string; fullName: string }): Member {
  return {
    gender: 'male',
    generation: 1,
    branch: 'Chi chính',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    ...partial,
  };
}

function createCrowdedFamily(): Member[] {
  const members: Member[] = [
    makeMember({ id: 'GGP', fullName: 'Đinh Xuân Cụ', birthYear: 1900, isLiving: false }),
    makeMember({
      id: 'GP',
      fullName: 'Đinh Xuân Ông',
      fatherId: 'GGP',
      birthYear: 1925,
      isLiving: false,
    }),
    makeMember({ id: 'DAD', fullName: 'Đinh Xuân Cha', fatherId: 'GP', birthYear: 1950 }),
    makeMember({ id: 'FOCUS', fullName: 'Đinh Xuân Trung Tâm', fatherId: 'DAD', birthYear: 1982 }),
  ];

  // 5 older siblings + 5 younger siblings
  for (let i = 1; i <= 5; i++) {
    members.push(
      makeMember({
        id: `OLD_${i}`,
        fullName: `Đinh Xuân Anh ${i}`,
        fatherId: 'DAD',
        birthYear: 1970 + i,
      })
    );
    members.push(
      makeMember({
        id: `YNG_${i}`,
        fullName: `Đinh Xuân Em ${i}`,
        fatherId: 'DAD',
        birthYear: 1985 + i,
      })
    );
  }

  // 7 children, first 2 have 3 grandchildren each, first grandchild has 1 great-grandchild
  for (let c = 1; c <= 7; c++) {
    const cid = `CH_${c}`;
    members.push(
      makeMember({
        id: cid,
        fullName: `Đinh Xuân Con ${c}`,
        fatherId: 'FOCUS',
        birthYear: 2005 + c,
      })
    );
    if (c <= 2) {
      for (let g = 1; g <= 3; g++) {
        const gcid = `GC_${c}_${g}`;
        members.push(
          makeMember({
            id: gcid,
            fullName: `Đinh Xuân Cháu ${c}.${g}`,
            fatherId: cid,
            birthYear: 2026 + g,
          })
        );
        if (c === 1 && g === 1) {
          members.push(
            makeMember({
              id: 'GGC_1',
              fullName: 'Đinh Xuân Chắt 1',
              fatherId: gcid,
              birthYear: 2050,
            })
          );
        }
      }
    }
  }

  // Wide off-path clan branches under GP (for V2 smart auto-collapse test)
  for (let u = 1; u <= 3; u++) {
    const uid = `UNCLE_${u}`;
    members.push(
      makeMember({
        id: uid,
        fullName: `Đinh Xuân Bác ${u}`,
        fatherId: 'GP',
        birthYear: 1945 + u,
      })
    );
    for (let cu = 1; cu <= 3; cu++) {
      members.push(
        makeMember({
          id: `COUSIN_${u}_${cu}`,
          fullName: `Đinh Xuân Họ ${u}.${cu}`,
          fatherId: uid,
          birthYear: 1975 + cu,
        })
      );
    }
  }

  return members;
}

test('computeTreeV1AutoBudget mirrors GAS Z1: auto-compact on mobile, 2+2/4 mobile caps & 3+3/5 desktop caps', () => {
  const members = createCrowdedFamily();
  const tree5 = buildTree5('FOCUS', members, []);
  assert.ok(tree5);

  const mobileBudget = computeTreeV1AutoBudget(tree5, {
    isMobile: true,
    displayMode: 'auto',
    autoCollapseEnabled: true,
  });
  assert.equal(mobileBudget.effectiveCompact, true);
  assert.equal(mobileBudget.olderVisible.length, 2);
  assert.equal(mobileBudget.olderHiddenCount, 3);
  assert.equal(mobileBudget.youngerVisible.length, 2);
  assert.equal(mobileBudget.youngerHiddenCount, 3);
  assert.equal(mobileBudget.childrenVisible.length, 4);
  assert.equal(mobileBudget.childrenHiddenCount, 3);
  assert.equal(mobileBudget.collapsedGrandchildrenMap['CH_1'], true);
  assert.equal(mobileBudget.collapsedGrandchildrenMap['CH_2'], true);
  assert.ok(mobileBudget.hiddenTotalCount >= 15);

  const desktopBudget = computeTreeV1AutoBudget(tree5, {
    isMobile: false,
    displayMode: 'full',
    autoCollapseEnabled: true,
  });
  assert.equal(desktopBudget.effectiveCompact, false);
  assert.equal(desktopBudget.olderVisible.length, 3);
  assert.equal(desktopBudget.olderHiddenCount, 2);
  assert.equal(desktopBudget.youngerVisible.length, 3);
  assert.equal(desktopBudget.youngerHiddenCount, 2);
  assert.equal(desktopBudget.childrenVisible.length, 5);
  assert.equal(desktopBudget.childrenHiddenCount, 2);

  // Expanding siblings, children, and CH_1 grandchildren restores full list
  const expandedBudget = computeTreeV1AutoBudget(tree5, {
    isMobile: true,
    displayMode: 'auto',
    autoCollapseEnabled: true,
    expandedSiblings: true,
    expandedChildren: true,
    expandedGrandchildrenIds: { CH_1: true },
  });
  assert.equal(expandedBudget.olderVisible.length, 5);
  assert.equal(expandedBudget.youngerVisible.length, 5);
  assert.equal(expandedBudget.childrenVisible.length, 7);
  assert.equal(expandedBudget.collapsedGrandchildrenMap['CH_1'], undefined);
  assert.equal(expandedBudget.collapsedGrandchildrenMap['CH_2'], true);
});

test('computeTreeV1ExtraGen discovers great-grandparents (Đời -3) and great-grandchildren (Đời +3)', () => {
  const members = createCrowdedFamily();
  const tree5 = buildTree5('FOCUS', members, []);
  assert.ok(tree5);

  const extra = computeTreeV1ExtraGen(tree5, members);
  assert.equal(extra.hasAnyExtraGen, true);
  assert.equal(extra.paternalGreatGrandparents.length, 1);
  assert.equal(extra.paternalGreatGrandparents[0].id, 'GGP');
  assert.equal(extra.greatGrandchildrenByGrandchildId['GC_1_1']?.length, 1);
  assert.equal(extra.greatGrandchildrenByGrandchildId['GC_1_1'][0].id, 'GGC_1');
});

test('computeSmartV2CollapsedMap keeps active bloodline open and auto-collapses off-path wide branches on mobile', () => {
  const members = createCrowdedFamily();
  const highlightPath = findBloodPathFromRoot('GP', 'FOCUS', members);
  assert.deepEqual(highlightPath, ['GP', 'DAD', 'FOCUS']);

  const smart = computeSmartV2CollapsedMap({
    members,
    marriages: [],
    rootId: 'GP',
    focusId: 'FOCUS',
    highlightPathIds: highlightPath,
    isMobile: true,
    maxDepth: 3,
  });

  // Active lineage nodes MUST stay open
  assert.equal(smart.collapsedMap['GP'], undefined);
  assert.equal(smart.collapsedMap['DAD'], undefined);
  assert.equal(smart.collapsedMap['FOCUS'], undefined);

  // Off-path uncles with children MUST be auto-collapsed on mobile
  assert.equal(smart.collapsedMap['UNCLE_1'], true);
  assert.equal(smart.collapsedMap['UNCLE_2'], true);
  assert.equal(smart.collapsedMap['UNCLE_3'], true);
  assert.ok(smart.autoCollapsedCount >= 3);

  // Verify V2 vertical layout dramatically reduces rendered width & node count when smart collapse is applied
  const fullLayout = computeTreeV2Layout({
    members,
    marriages: [],
    rootId: 'GP',
    orientation: 'vertical',
    compact: true,
    maxDepth: 3,
    collapsedMap: {},
  });
  const collapsedLayout = computeTreeV2Layout({
    members,
    marriages: [],
    rootId: 'GP',
    orientation: 'vertical',
    compact: true,
    maxDepth: 3,
    collapsedMap: smart.collapsedMap,
  });
  assert.ok(
    collapsedLayout.width < fullLayout.width,
    `Expected smart-collapsed width (${collapsedLayout.width}) < full width (${fullLayout.width})`
  );
  assert.ok(
    collapsedLayout.totalNodes < fullLayout.totalNodes,
    `Expected smart-collapsed totalNodes (${collapsedLayout.totalNodes}) < full (${fullLayout.totalNodes})`
  );
  assert.ok(collapsedLayout.nodeById['FOCUS'], 'Focus node must remain visible');
});

test('Reingold-Tilford contour packing keeps siblings overlap-free and compactCouple saves horizontal width', () => {
  const members = createCrowdedFamily();
  // Add spouses to DAD, FOCUS, UNCLE_1, UNCLE_2 to verify stacked vs side-by-side width savings
  const spouseMembers: Member[] = [
    ...members,
    makeMember({ id: 'MOM', fullName: 'Nguyễn Thị Mẹ', gender: 'female', spouseIds: ['DAD'] }),
    makeMember({ id: 'WIFE', fullName: 'Trần Thị Vợ', gender: 'female', spouseIds: ['FOCUS'] }),
    makeMember({ id: 'AUNT_1', fullName: 'Lê Thị Bác 1', gender: 'female', spouseIds: ['UNCLE_1'] }),
    makeMember({ id: 'AUNT_2', fullName: 'Phạm Thị Bác 2', gender: 'female', spouseIds: ['UNCLE_2'] }),
  ];
  const marriages = [
    { id: 'm1', husbandId: 'DAD', wifeId: 'MOM', status: 'married' as const, order: 1, visibility: 'public' as const },
    { id: 'm2', husbandId: 'FOCUS', wifeId: 'WIFE', status: 'married' as const, order: 1, visibility: 'public' as const },
    { id: 'm3', husbandId: 'UNCLE_1', wifeId: 'AUNT_1', status: 'married' as const, order: 1, visibility: 'public' as const },
    { id: 'm4', husbandId: 'UNCLE_2', wifeId: 'AUNT_2', status: 'married' as const, order: 1, visibility: 'public' as const },
  ];

  const wideLayout = computeTreeV2Layout({
    members: spouseMembers,
    marriages,
    rootId: 'GP',
    orientation: 'vertical',
    compact: false,
    compactCouple: false,
    maxDepth: 4,
    collapsedMap: {},
  });

  const stackedLayout = computeTreeV2Layout({
    members: spouseMembers,
    marriages,
    rootId: 'GP',
    orientation: 'vertical',
    compact: false,
    compactCouple: true,
    maxDepth: 4,
    collapsedMap: {},
  });

  assert.ok(
    stackedLayout.width < wideLayout.width,
    `Expected compactCouple width (${stackedLayout.width}) < side-by-side width (${wideLayout.width})`
  );

  // Verify zero bounding-box overlap between any two nodes in both layouts
  for (const layout of [wideLayout, stackedLayout]) {
    for (let i = 0; i < layout.nodes.length; i++) {
      const a = layout.nodes[i];
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const b = layout.nodes[j];
        const overlapX = a.x < b.x + b.boxW && a.x + a.boxW > b.x;
        const overlapY = a.y < b.y + b.boxH && a.y + a.boxH > b.y;
        assert.equal(
          overlapX && overlapY,
          false,
          `Nodes ${a.id} and ${b.id} must not overlap`
        );
      }
    }
  }
});

test('buildRelationSubtreePlan locates LCA, highlights exact connecting branches, and folds unrelated subtrees', () => {
  const members = createCrowdedFamily();
  const plan = buildRelationSubtreePlan('FOCUS', 'COUSIN_2_1', members, []);
  assert.ok(plan, 'Should build relation subtree plan for cousins');
  assert.equal(plan.rootId, 'GP', 'Common ancestor GP should be selected as subtree root');
  assert.equal(plan.commonAncestorId, 'GP');
  assert.ok(plan.highlightPathIds.includes('GP'));
  assert.ok(plan.highlightPathIds.includes('DAD'));
  assert.ok(plan.highlightPathIds.includes('FOCUS'));
  assert.ok(plan.highlightPathIds.includes('UNCLE_2'));
  assert.ok(plan.highlightPathIds.includes('COUSIN_2_1'));

  // Off-path uncles MUST be collapsed so the relation tree stays laser-focused
  assert.equal(plan.collapsedMap['UNCLE_1'], true);
  assert.equal(plan.collapsedMap['UNCLE_3'], true);
  // Path nodes MUST stay open
  assert.equal(plan.collapsedMap['GP'], undefined);
  assert.equal(plan.collapsedMap['DAD'], undefined);
  assert.equal(plan.collapsedMap['UNCLE_2'], undefined);
});

test('computeAccordionToggleMaps expands one branch step and collapses sibling branch in Focus Accordion mode', () => {
  const members = createCrowdedFamily();
  const initialCollapsed = { UNCLE_1: true, UNCLE_2: true, UNCLE_3: true };
  const initialExpanded = { DAD: true };

  const layout = computeTreeV2Layout({
    members,
    marriages: [],
    rootId: 'GP',
    orientation: 'horizontal',
    compact: false,
    maxDepth: 4,
    collapsedMap: initialCollapsed,
    expandedMap: initialExpanded,
  });

  const uncle1Node = layout.nodeById['UNCLE_1'];
  assert.ok(uncle1Node, 'UNCLE_1 must exist in layout');

  // Expand UNCLE_1 with focusAccordion=true -> UNCLE_1 opens, sibling DAD collapses
  const next = computeAccordionToggleMaps({
    node: uncle1Node,
    layout,
    members,
    expandedMap: initialExpanded,
    collapsedMap: initialCollapsed,
    highlightPathIds: ['GP'],
    focusAccordion: true,
  });

  assert.equal(next.didExpand, true);
  assert.equal(next.nextCollapsed['UNCLE_1'], undefined);
  assert.equal(next.nextExpanded['UNCLE_1'], true);
  assert.equal(next.nextCollapsed['DAD'], true);
  assert.equal(next.nextCollapsed['UNCLE_2'], true);
  assert.equal(next.nextCollapsed['UNCLE_3'], true);
});

test('explicit user collapse overrides highlighted bloodline so any branch can be freely folded', () => {
  const members = createCrowdedFamily();
  const layout = computeTreeV2Layout({
    members,
    marriages: [],
    rootId: 'GP',
    orientation: 'horizontal',
    compact: false,
    maxDepth: 4,
    highlightPathIds: ['GP', 'DAD', 'FOCUS'],
    collapsedMap: { DAD: true },
  });

  assert.ok(layout.nodeById['DAD'], 'DAD remains visible');
  assert.equal(layout.nodeById['FOCUS'], undefined, 'FOCUS should be hidden when user collapses DAD');
  assert.ok(layout.nodeById['DAD'].hiddenChildrenCount > 0, 'DAD shows +N hidden children count');
});

test('expandRootUpOneGeneration & collapseRootDownOneGeneration move 2-way while preserving open branches', () => {
  const members = createCrowdedFamily();
  const up = expandRootUpOneGeneration({
    rootId: 'DAD',
    members,
    marriages: [],
    expandedMap: { FOCUS: true },
    collapsedMap: { OLD_1: true },
    maxDepth: 4,
  });
  assert.ok(up, 'Should expand upward from DAD to GP');
  assert.equal(up.nextRootId, 'GP');
  assert.equal(up.nextExpanded['GP'], true);
  assert.equal(up.nextExpanded['FOCUS'], true, 'Must preserve user-opened FOCUS branch');
  assert.equal(up.nextCollapsed['OLD_1'], true, 'Must preserve user-collapsed OLD_1 branch');
  assert.equal(up.nextCollapsed['UNCLE_1'], true, 'Newly revealed sibling UNCLE_1 auto-folds cleanly');
  assert.equal(up.nextMaxDepth, 5);

  const down = collapseRootDownOneGeneration({
    rootId: up.nextRootId,
    focusId: 'FOCUS',
    members,
    marriages: [],
    expandedMap: up.nextExpanded,
    collapsedMap: up.nextCollapsed,
    maxDepth: up.nextMaxDepth,
  });
  assert.ok(down, 'Should collapse 1 ancestor generation back down to DAD');
  assert.equal(down.nextRootId, 'DAD');
  assert.equal(down.nextExpanded['FOCUS'], true, 'Must preserve open branches when folding top tier');
  assert.equal(down.nextMaxDepth, 4);
});

test('Unified fused couple card has zero gap & compact circular couple uses unified overlapping badge geometry in both orientations', () => {
  const members: Member[] = [
    makeMember({ id: 'DAD', fullName: 'Đinh Xuân Cha', birthYear: 1950 }),
    makeMember({ id: 'MOM', fullName: 'Nguyễn Thị Mẹ', gender: 'female', spouseIds: ['DAD'] }),
    makeMember({ id: 'SON', fullName: 'Đinh Xuân Con', fatherId: 'DAD', birthYear: 1980 }),
  ];
  const marriages = [
    { id: 'm1', husbandId: 'DAD', wifeId: 'MOM', status: 'married' as const, order: 1, visibility: 'public' as const },
  ];

  // Unified fused couple card (compact=false, compactCouple=true) -> 0px gap
  const fused = computeTreeV2Layout({
    members,
    marriages,
    rootId: 'DAD',
    orientation: 'horizontal',
    compact: false,
    compactCouple: true,
    showSpouses: true,
  });
  const dadFused = fused.nodeById['DAD'];
  assert.equal(dadFused.spouseY, dadFused.primaryY + dadFused.primaryH);
  assert.equal(dadFused.boxH, dadFused.primaryH + dadFused.spouseH);

  // Compact circular horizontal -> unified overlapping companion badge (zero horizontal width bloat!)
  const circH = computeTreeV2Layout({
    members,
    marriages,
    rootId: 'DAD',
    orientation: 'horizontal',
    compact: true,
    showSpouses: true,
  });
  assert.equal(circH.nodeById['DAD'].boxW, TREE_V2_CFG.COMPACT.PRIMARY_W);
  assert.equal(
    circH.nodeById['DAD'].boxH,
    TREE_V2_CFG.COMPACT.PRIMARY_H + TREE_V2_CFG.COMPACT.STACKED_SPOUSE_H
  );
  // Horizontal compact incoming edge lands flush on child circle left rim (cx - 21)
  const sonH = circH.nodeById['SON'];
  const edgeH = circH.edges.find((e) => e.id === 'DAD->SON');
  assert.ok(edgeH, 'Expected DAD->SON edge in horizontal compact layout');
  assert.ok(
    edgeH.pathD.endsWith(`${(sonH.x + sonH.boxW / 2 - 21).toFixed(1)} ${(sonH.y + 23).toFixed(1)}`),
    `Expected flush horizontal rim entry, got ${edgeH.pathD}`
  );

  // Compact circular vertical -> same unified badge height (~86px vs old 114px) & flush top rim entry
  const circV = computeTreeV2Layout({
    members,
    marriages,
    rootId: 'DAD',
    orientation: 'vertical',
    compact: true,
    showSpouses: true,
  });
  assert.equal(circV.nodeById['DAD'].boxW, TREE_V2_CFG.COMPACT.PRIMARY_W);
  assert.equal(
    circV.nodeById['DAD'].boxH,
    TREE_V2_CFG.COMPACT.PRIMARY_H + TREE_V2_CFG.COMPACT.STACKED_SPOUSE_H
  );
  const sonV = circV.nodeById['SON'];
  const edgeV = circV.edges.find((e) => e.id === 'DAD->SON');
  assert.ok(edgeV, 'Expected DAD->SON edge in vertical compact layout');
  assert.ok(
    edgeV.pathD.endsWith(`${(sonV.x + sonV.boxW / 2).toFixed(1)} ${(sonV.y + 2).toFixed(1)}`),
    `Expected flush vertical top rim entry, got ${edgeV.pathD}`
  );
});

test('resolveTreeSpouses prioritizes active over divorced, hides childless divorced by default, and preserves divorced with shared children', () => {
  const members: Member[] = [
    makeMember({ id: 'H', fullName: 'Đinh Xuân Minh', spouseIds: ['W_DIV_NO_KID', 'W_DIV_KID', 'W_CUR'] }),
    makeMember({ id: 'W_DIV_NO_KID', fullName: 'Trần Thị Một', gender: 'female', spouseIds: ['H'] }),
    makeMember({ id: 'W_DIV_KID', fullName: 'Lê Thị Hai', gender: 'female', spouseIds: ['H'] }),
    makeMember({ id: 'W_CUR', fullName: 'Phạm Thị Ba', gender: 'female', spouseIds: ['H'] }),
    makeMember({ id: 'KID', fullName: 'Đinh Xuân Con', fatherId: 'H', motherId: 'W_DIV_KID', birthYear: 2010 }),
  ];
  const marriages: Marriage[] = [
    { id: 'm1', husbandId: 'H', wifeId: 'W_DIV_NO_KID', status: 'divorced', order: 1, visibility: 'public' },
    { id: 'm2', husbandId: 'H', wifeId: 'W_DIV_KID', status: 'divorced', order: 2, visibility: 'public' },
    { id: 'm3', husbandId: 'H', wifeId: 'W_CUR', status: 'married', order: 3, visibility: 'public' },
  ];

  // Default (showDivorced = false): W_CUR first (active), W_DIV_KID kept (has shared child), W_DIV_NO_KID hidden
  const defaultSpouses = resolveTreeSpouses(members[0], members, marriages, { showDivorced: false });
  assert.deepEqual(
    defaultSpouses.map((s) => s.spouse.id),
    ['W_CUR', 'W_DIV_KID']
  );
  assert.equal(defaultSpouses[0].isDivorced, false);
  assert.equal(defaultSpouses[1].isDivorced, true);
  assert.equal(defaultSpouses[1].hasSharedChildren, true);

  // With showDivorced = true: all 3 shown, active still prioritized first
  const allSpouses = resolveTreeSpouses(members[0], members, marriages, { showDivorced: true });
  assert.deepEqual(
    allSpouses.map((s) => s.spouse.id),
    ['W_CUR', 'W_DIV_NO_KID', 'W_DIV_KID']
  );
});

test('TreeV2 1A/2A multi-spouse cluster renders side-by-side wives in vertical mode, stacked strips in horizontal mode, and supports independent per-spouse branch collapse/expand', () => {
  const members: Member[] = [
    makeMember({ id: 'NGAU', fullName: 'Đinh Xuân Ngậu', birthYear: 1867, spouseIds: ['Y', 'AN'] }),
    makeMember({ id: 'Y', fullName: 'Hoàng Thị Ý', gender: 'female', spouseIds: ['NGAU'] }),
    makeMember({ id: 'AN', fullName: 'Nguyễn Thị Ẩn', gender: 'female', spouseIds: ['NGAU'] }),
    makeMember({ id: 'CHOU', fullName: 'Đinh Xuân Chơu', fatherId: 'NGAU', motherId: 'AN', birthYear: 1919 }),
    makeMember({ id: 'VUONG', fullName: 'Đinh Xuân Vượng', fatherId: 'NGAU', motherId: 'Y', birthYear: 1911 }),
  ];
  const marriages: Marriage[] = [
    { id: 'm1', husbandId: 'NGAU', wifeId: 'Y', status: 'married', order: 1, visibility: 'public' },
    { id: 'm2', husbandId: 'NGAU', wifeId: 'AN', status: 'married', order: 2, visibility: 'public' },
  ];

  // 1. Vertical Full Card -> classic unified fused stacked couple card (174 x (58 + 2*28)) with independent bottom branch toggles
  const vLayout = computeTreeV2Layout({
    members,
    marriages,
    rootId: 'NGAU',
    orientation: 'vertical',
    compact: false,
    compactCouple: true,
    showSpouses: true,
  });

  const ngauV = vLayout.nodeById['NGAU'];
  assert.equal(ngauV.isMultiSpouseCluster, true);
  assert.equal(ngauV.compactCoupleStacked, true);
  assert.equal(ngauV.spouseEntries.length, 2);
  assert.equal(ngauV.spouseBranches.length, 2);
  assert.equal(ngauV.spouseBranches[0].spouse?.id, 'Y');
  assert.equal(ngauV.spouseBranches[1].spouse?.id, 'AN');
  assert.equal(ngauV.boxW, TREE_V2_CFG.NORMAL.PRIMARY_W, 'Vertical Full Card keeps classic 174px width');
  assert.equal(
    ngauV.boxH,
    ngauV.primaryH + 2 * TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H,
    'Vertical Full Card stacks 2 spouse strips seamlessly inside classic card'
  );
  assert.ok(
    ngauV.spouseBranches[0].toggleX < ngauV.spouseBranches[1].toggleX,
    'Wife 1 toggle sits to the left of Wife 2 toggle along bottom edge'
  );

  // Children carry accurate biological mother attribution & grouped order (Bà Ý ① left, Bà Ẩn ② right)
  const vuongNode = vLayout.nodeById['VUONG'];
  const chouNode = vLayout.nodeById['CHOU'];
  assert.equal(vuongNode.parentSpouseIndex, 1);
  assert.equal(vuongNode.parentSpouseName, 'Thị Ý');
  assert.equal(vuongNode.parentUsesSpouseCluster, true);
  assert.equal(chouNode.parentSpouseIndex, 2);
  assert.equal(chouNode.parentSpouseName, 'Thị Ẩn');
  assert.equal(chouNode.parentUsesSpouseCluster, true);
  assert.ok(vuongNode.x < chouNode.x, 'Children of wife ① group to the left of children of wife ②');

  // 1b. Vertical Compact Icon tròn -> sleek bottom-right companion spouse chain matching single-spouse height (86px)
  const vcLayout = computeTreeV2Layout({
    members,
    marriages,
    rootId: 'NGAU',
    orientation: 'vertical',
    compact: true,
    showSpouses: true,
  });
  const ngauVC = vcLayout.nodeById['NGAU'];
  assert.equal(ngauVC.isMultiSpouseCluster, true);
  assert.equal(ngauVC.boxH, TREE_V2_CFG.COMPACT.PRIMARY_H + TREE_V2_CFG.COMPACT.STACKED_SPOUSE_H);
  assert.ok(ngauVC.boxW >= 106 && ngauVC.boxW <= 120, 'Compact 2-wife kissing chain stays ultra-compact');
  assert.ok(
    ngauVC.spouseBranches[1].toggleX - ngauVC.spouseBranches[0].toggleX >= 36,
    'Compact spouse toggles keep >= 36px clearance so +N pills never overlap'
  );

  // 2. Horizontal Full Card -> stacked spouse strips with per-spouse branch toggles
  const hLayout = computeTreeV2Layout({
    members,
    marriages,
    rootId: 'NGAU',
    orientation: 'horizontal',
    compact: false,
    compactCouple: true,
    showSpouses: true,
  });
  const ngauH = hLayout.nodeById['NGAU'];
  assert.equal(ngauH.isMultiSpouseCluster, true);
  assert.equal(ngauH.boxH, ngauH.primaryH + 2 * TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H);

  // 3. Option 2A: Collapsing Bà Ý's branch hides ONLY Bà Ý's children while keeping Bà Ẩn's branch OPEN
  const wife1Branch = ngauV.spouseBranches[0];
  const { nextExpanded, nextCollapsed } = computeSpouseBranchToggleMaps({
    node: ngauV,
    branch: wife1Branch,
    members,
    expandedMap: {},
    collapsedMap: {},
  });
  assert.equal(nextCollapsed[makeSpouseBranchKey('NGAU', 'Y')], true);

  const afterFoldWife1 = computeTreeV2Layout({
    members,
    marriages,
    rootId: 'NGAU',
    orientation: 'vertical',
    compact: true,
    showSpouses: true,
    expandedMap: nextExpanded,
    collapsedMap: nextCollapsed,
  });
  assert.equal(afterFoldWife1.nodeById['VUONG'], undefined, 'Wife 1 child should be folded');
  assert.ok(afterFoldWife1.nodeById['CHOU'], 'Wife 2 child should remain visible');
  assert.equal(afterFoldWife1.nodeById['NGAU'].spouseBranches[0].hiddenChildrenCount, 1);
  assert.equal(afterFoldWife1.nodeById['NGAU'].spouseBranches[1].hiddenChildrenCount, 0);
});
