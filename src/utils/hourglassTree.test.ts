import test from 'node:test';
import assert from 'node:assert/strict';
import type { Marriage, Member } from '../types/genealogy';
import {
  computeDefaultHourglassExpandedAncestors,
  computeHourglassLayout,
  computeHourglassSpouseBranchToggleMaps,
  HG_CFG,
  type HourglassLayoutResult,
} from './hourglassTree';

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

function assertZeroBoxOverlap(layout: HourglassLayoutResult, label: string) {
  const boxes = [
    ...layout.nodes.map((n) => ({
      id: `node:${n.id}`,
      x1: n.x,
      y1: n.y,
      x2: n.x + n.boxW,
      y2: n.y + n.boxH,
    })),
    ...layout.chips.map((c) => ({
      id: `chip:${c.id}`,
      x1: c.x,
      y1: c.y,
      x2: c.x + c.w,
      y2: c.y + c.h,
    })),
  ];

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlapX = a.x1 < b.x2 - 1 && a.x2 > b.x1 + 1;
      const overlapY = a.y1 < b.y2 - 1 && a.y2 > b.y1 + 1;
      assert.equal(
        overlapX && overlapY,
        false,
        `[${label}] Overlap detected between ${a.id} (${a.x1.toFixed(1)},${a.y1.toFixed(1)},${a.x2.toFixed(1)},${a.y2.toFixed(1)}) and ${b.id} (${b.x1.toFixed(1)},${b.y1.toFixed(1)},${b.x2.toFixed(1)},${b.y2.toFixed(1)})`
      );
    }
  }
}

function buildRichBiDirectionalClan(): { members: Member[]; marriages: Marriage[] } {
  const members: Member[] = [
    // Tier -3 (Cụ nội & Cụ ngoại)
    makeMember({ id: 'CU_NOI_ONG', fullName: 'Đinh Xuân Hòa', birthYear: 1840 }),
    makeMember({ id: 'CU_NOI_BA', fullName: 'Trần Thị Mai', gender: 'female', birthYear: 1842 }),
    makeMember({ id: 'CU_NGOAI_ONG', fullName: 'Nguyễn Văn Tùng', birthYear: 1875 }),
    makeMember({ id: 'CU_NGOAI_BA', fullName: 'Lê Thị Hoa', gender: 'female', birthYear: 1878 }),

    // Tier -2 (Ông Bà nội — Ông Ngậu has 2 wives: Bà cả Ý & Bà thứ Ẩn — plus Ông Bà ngoại)
    makeMember({ id: 'ONG_NOI', fullName: 'Đinh Xuân Ngậu', fatherId: 'CU_NOI_ONG', motherId: 'CU_NOI_BA', birthYear: 1867 }),
    makeMember({ id: 'BA_CA_Y', fullName: 'Hoàng Thị Ý', gender: 'female', birthYear: 1870 }),
    makeMember({ id: 'BA_NOI', fullName: 'Nguyễn Thị Ẩn', gender: 'female', birthYear: 1885 }),
    makeMember({ id: 'ONG_NGOAI', fullName: 'Nguyễn Văn Tám', fatherId: 'CU_NGOAI_ONG', motherId: 'CU_NGOAI_BA', birthYear: 1900 }),
    makeMember({ id: 'BA_NGOAI', fullName: 'Phạm Thị Tợ', gender: 'female', birthYear: 1902 }),

    // Tier -1 (Cha, Mẹ, Bác ruột, Chú khác mẹ con Bà cả Ý, Cậu, Dì)
    makeMember({ id: 'CHA', fullName: 'Đinh Xuân Chơu', fatherId: 'ONG_NOI', motherId: 'BA_NOI', birthYear: 1919 }),
    makeMember({ id: 'ME', fullName: 'Nguyễn Thị Cháu', gender: 'female', fatherId: 'ONG_NGOAI', motherId: 'BA_NGOAI', birthYear: 1924 }),
    makeMember({ id: 'BAC', fullName: 'Đinh Xuân Vượng', fatherId: 'ONG_NOI', motherId: 'BA_NOI', birthYear: 1911 }),
    makeMember({ id: 'CHU_KHAC_ME', fullName: 'Đinh Xuân Thỉu', fatherId: 'ONG_NOI', motherId: 'BA_CA_Y', birthYear: 1905 }),
    makeMember({ id: 'CAU', fullName: 'Nguyễn Văn Minh', fatherId: 'ONG_NGOAI', motherId: 'BA_NGOAI', birthYear: 1928 }),
    makeMember({ id: 'DI', fullName: 'Nguyễn Thị Lan', gender: 'female', fatherId: 'ONG_NGOAI', motherId: 'BA_NGOAI', birthYear: 1930 }),

    // Cousins (con của Bác & con của Cậu)
    makeMember({ id: 'COUSIN_NOI', fullName: 'Đinh Xuân Hùng', fatherId: 'BAC', birthYear: 1945 }),
    makeMember({ id: 'COUSIN_NGOAI_1', fullName: 'Nguyễn Văn Đức', fatherId: 'CAU', birthYear: 1955 }),
    makeMember({ id: 'COUSIN_NGOAI_2', fullName: 'Nguyễn Thị Ngọc', gender: 'female', fatherId: 'CAU', birthYear: 1958 }),

    // Tier 0 (Focus with 2 wives + Full Sibling + Half Sibling)
    makeMember({ id: 'FOCUS', fullName: 'Đinh Xuân Long', fatherId: 'CHA', motherId: 'ME', birthYear: 1950, spouseIds: ['WIFE_1', 'WIFE_2'] }),
    makeMember({ id: 'WIFE_1', fullName: 'Trần Thị Niêm', gender: 'female', birthYear: 1952, spouseIds: ['FOCUS'] }),
    makeMember({ id: 'WIFE_2', fullName: 'Hoàng Thị Bình', gender: 'female', birthYear: 1956, spouseIds: ['FOCUS'] }),
    makeMember({ id: 'SIB_EM', fullName: 'Đinh Xuân Lân', fatherId: 'CHA', motherId: 'ME', birthYear: 1954 }),
    makeMember({ id: 'SIB_HALF', fullName: 'Đinh Xuân Khác', fatherId: 'CHA', motherId: 'OTHER_MOM', birthYear: 1960 }),
    makeMember({ id: 'OTHER_MOM', fullName: 'Lê Thị Khác', gender: 'female', birthYear: 1930 }),

    // Tier +1 (Children of Wife 1 & Wife 2)
    makeMember({ id: 'CON_W1', fullName: 'Đinh Xuân Minh', fatherId: 'FOCUS', motherId: 'WIFE_1', birthYear: 1976 }),
    makeMember({ id: 'CON_W2', fullName: 'Đinh Xuân Văn', fatherId: 'FOCUS', motherId: 'WIFE_2', birthYear: 1982 }),

    // Tier +2 (Grandchild)
    makeMember({ id: 'CHAU_1', fullName: 'Đinh Minh Thư', gender: 'female', fatherId: 'CON_W1', birthYear: 2005 }),
  ];

  const marriages: Marriage[] = [
    { id: 'mr_p', husbandId: 'CHA', wifeId: 'ME', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_gp_n', husbandId: 'ONG_NOI', wifeId: 'BA_NOI', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_gp_m', husbandId: 'ONG_NGOAI', wifeId: 'BA_NGOAI', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_f1', husbandId: 'FOCUS', wifeId: 'WIFE_1', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_f2', husbandId: 'FOCUS', wifeId: 'WIFE_2', status: 'married', order: 2, visibility: 'public' },
  ];

  return { members, marriages };
}

test('Hourglass V2 renders 1A Multi-Spouse Cluster on Focus with independent per-spouse toggles and zero AABB overlaps (Compact & Full)', () => {
  const { members, marriages } = buildRichBiDirectionalClan();

  for (const compact of [true, false]) {
    const layout = computeHourglassLayout({
      focusId: 'FOCUS',
      members,
      marriages,
      compact,
      showSpouses: true,
      showMaternalSide: true,
      showSiblings: true,
      showPaternalAuntsUncles: true,
      showMaternalAuntsUncles: true,
      expandedAncestors: {
        ...computeDefaultHourglassExpandedAncestors('FOCUS', members),
        ONG_NOI: true,
        ONG_NGOAI: true,
      },
      expandedMap: {
        BAC: true,
        CAU: true,
      },
    });

    assert.ok(layout, 'Layout should be generated');
    assertZeroBoxOverlap(layout, compact ? 'compact-full-expand' : 'full-card-full-expand');

    // Focus should use synchronized multi-spouse geometry with 2 spouse branches
    const focusNode = layout.nodeMap['FOCUS'];
    assert.equal(focusNode.isMultiSpouseCluster, true);
    assert.equal(focusNode.spouseBranches.length, 2);
    assert.equal(focusNode.spouseBranches[0].spouse?.id, 'WIFE_1');
    assert.equal(focusNode.spouseBranches[1].spouse?.id, 'WIFE_2');
    assert.ok(
      focusNode.spouseBranches[0].toggleX < focusNode.spouseBranches[1].toggleX,
      'Wife 1 toggle sits to the left of Wife 2 toggle'
    );
    if (compact) {
      assert.equal(focusNode.boxH, 86, 'Compact multi-spouse matches single-spouse 86px height');
      assert.equal(focusNode.compactCoupleStacked, false);
    } else {
      assert.equal(focusNode.boxW, 174, 'Full card multi-spouse uses classic 174px width');
      assert.equal(focusNode.boxH, 58 + 2 * 28, 'Full card multi-spouse stacks 2 strips cleanly');
      assert.equal(focusNode.compactCoupleStacked, true);
    }

    // Children grouped under their biological mothers & no duplicate node IDs
    const con1 = layout.nodeMap['CON_W1'];
    const con2 = layout.nodeMap['CON_W2'];
    assert.ok(con1 && con2);
    assert.ok(con1.x < con2.x, 'Wife 1 child stands left of Wife 2 child');
    assert.equal(new Set(layout.nodes.map((n) => n.id)).size, layout.nodes.length);

    // 3A Unlimited Upward Maternal & Paternal Expansion reached Tier -3 (Cụ nội & Cụ ngoại)
    assert.equal(layout.nodeMap['CU_NOI_ONG'].tier, -3);
    assert.equal(layout.nodeMap['CU_NOI_ONG'].side, 'paternal');
    assert.equal(layout.nodeMap['CU_NGOAI_ONG'].tier, -3);
    assert.equal(layout.nodeMap['CU_NGOAI_ONG'].side, 'maternal');

    // 3A Expandable Cậu/Dì & Cô/Bác downward descendants (anh em họ nội & ngoại) rendered cleanly
    assert.ok(layout.nodeMap['COUSIN_NOI'], 'Paternal cousin rendered when Bác expanded');
    assert.ok(layout.nodeMap['COUSIN_NGOAI_1'], 'Maternal cousin 1 rendered when Cậu expanded');
    assert.ok(layout.nodeMap['COUSIN_NGOAI_2'], 'Maternal cousin 2 rendered when Cậu expanded');
    assert.equal(layout.nodeMap['COUSIN_NGOAI_1'].side, 'maternal');

    // Half-sibling connects directly from Cha via half_sibling edge
    const halfSibNode = layout.nodeMap['SIB_HALF'];
    assert.equal(halfSibNode.halfSiblingTag, 'Khác mẹ');
    const halfEdge = layout.edges.find((e) => e.toId === 'SIB_HALF');
    assert.equal(halfEdge?.kind, 'half_sibling');
    assert.equal(halfEdge?.fromId, 'CHA');
  }
});

test('Hourglass V2 Option 2A independent per-spouse branch collapse hides only selected spouse children', () => {
  const { members, marriages } = buildRichBiDirectionalClan();
  const initial = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: true,
    showSpouses: true,
  })!;

  const focusNode = initial.nodeMap['FOCUS'];
  const wife1Branch = focusNode.spouseBranches[0];
  const { nextExpanded, nextCollapsed } = computeHourglassSpouseBranchToggleMaps({
    node: focusNode,
    branch: wife1Branch,
    expandedMap: {},
    collapsedMap: {},
  });

  const folded = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: true,
    showSpouses: true,
    expandedMap: nextExpanded,
    collapsedMap: nextCollapsed,
  })!;

  assert.equal(folded.nodeMap['CON_W1'], undefined, 'Wife 1 child should be hidden');
  assert.equal(folded.nodeMap['CHAU_1'], undefined, 'Wife 1 grandchild should also be hidden');
  assert.ok(folded.nodeMap['CON_W2'], 'Wife 2 child must stay open');
  assertZeroBoxOverlap(folded, 'folded-wife1');
});

test('Hourglass V2 hides maternal ancestors/collaterals cleanly when showMaternalSide is false and shows +Bên ngoại 1-tap chip', () => {
  const { members, marriages } = buildRichBiDirectionalClan();
  const layout = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: true,
    showMaternalSide: false,
    showMaternalAuntsUncles: true,
  })!;

  assert.ok(layout.nodeMap['ME'], 'Mother card stays visible even when Bên ngoại is folded');
  assert.equal(layout.nodeMap['ONG_NGOAI'], undefined, 'Maternal grandfather hidden');
  assert.equal(layout.nodeMap['CAU'], undefined, 'Maternal uncle hidden');
  const matChip = layout.chips.find((c) => c.kind === 'maternal_side');
  assert.ok(matChip, '+Bên ngoại 1-tap chip should appear beside Mẹ');
  assertZeroBoxOverlap(layout, 'maternal-folded');
});

test('Hourglass V2 marks divorced parents bridge with isDivorced = true (never heart)', () => {
  const { members, marriages } = buildRichBiDirectionalClan();
  const divorcedMarriages = marriages.map((mr) =>
    mr.id === 'mr_p' ? { ...mr, status: 'divorced' as const } : mr
  );
  const layout = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages: divorcedMarriages,
    compact: false,
  })!;
  const parentBridge = layout.bridges.find((b) => b.id.startsWith('bridge-parents-'));
  assert.ok(parentBridge, 'Parents bridge should exist');
  assert.equal(parentBridge.isDivorced, true);
});

test('Hourglass V2 keeps Ancestor Couple Unit gaps strictly fixed even when Cụ nội & Cụ ngoại expand (Compact & Full)', () => {
  const { members, marriages } = buildRichBiDirectionalClan();
  for (const compact of [true, false]) {
    const cfg = compact ? HG_CFG.COMPACT : HG_CFG.FULL;
    const layout = computeHourglassLayout({
      focusId: 'FOCUS',
      members,
      marriages,
      compact,
      showSiblings: true,
      showPaternalAuntsUncles: true,
      showMaternalAuntsUncles: true,
      expandedAncestors: {
        ...computeDefaultHourglassExpandedAncestors('FOCUS', members),
        ONG_NOI: true,
        ONG_NGOAI: true,
      },
    })!;

    assertZeroBoxOverlap(layout, `fixed-couple-gap-${compact ? 'compact' : 'full'}`);

    const cha = layout.nodeMap['CHA'];
    const me = layout.nodeMap['ME'];
    const ongNoi = layout.nodeMap['ONG_NOI'];
    const baNoi = layout.nodeMap['BA_NOI'];
    const ongNgoai = layout.nodeMap['ONG_NGOAI'];
    const baNgoai = layout.nodeMap['BA_NGOAI'];

    assert.equal(
      Math.round(me.x - (cha.x + cha.boxW)),
      cfg.ANCESTOR_COUPLE_GAP,
      'Cha–Mẹ gap must stay strictly fixed and never stretch'
    );
    assert.equal(
      Math.round(baNoi.x - (ongNoi.x + ongNoi.boxW)),
      cfg.ANCESTOR_COUPLE_GAP,
      'Ông nội–Bà nội gap must stay strictly fixed and never stretch'
    );
    assert.equal(
      Math.round(baNgoai.x - (ongNgoai.x + ongNgoai.boxW)),
      cfg.ANCESTOR_COUPLE_GAP,
      'Ông ngoại–Bà ngoại gap must stay strictly fixed and never stretch'
    );
  }
});

test('Hourglass V2 centers Cha ♥ Mẹ cleanly over Tier 0 siblings group and snaps over Focus when ACE collapsed', () => {
  const { members, marriages } = buildRichBiDirectionalClan();

  // With ACE open (Focus is eldest with 2 younger siblings on right -> Cha ♥ Mẹ should center over all 3!)
  const withSibs = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: false,
    showSiblings: true,
  })!;
  const bridgeWithSibs = withSibs.bridges.find((b) => b.id.startsWith('bridge-parents-'))!;
  const focusWithSibs = withSibs.nodeMap['FOCUS'];
  const lastSib = withSibs.nodeMap['SIB_HALF'];
  const expectedTier0Mid =
    (focusWithSibs.primaryX +
      focusWithSibs.primaryW / 2 +
      (lastSib.primaryX + lastSib.primaryW / 2)) /
    2;
  assert.ok(
    Math.abs(bridgeWithSibs.midX - expectedTier0Mid) < 1.5,
    `Cha♥Mẹ midpoint (${bridgeWithSibs.midX}) should align with balanced Tier 0 midpoint (${expectedTier0Mid})`
  );

  // With ACE folded -> Cha ♥ Mẹ snaps dead-center above Focus!
  const noSibs = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: false,
    showSiblings: false,
  })!;
  const bridgeNoSibs = noSibs.bridges.find((b) => b.id.startsWith('bridge-parents-'))!;
  const focusNoSibs = noSibs.nodeMap['FOCUS'];
  const focusCx = focusNoSibs.primaryX + focusNoSibs.primaryW / 2;
  assert.ok(
    Math.abs(bridgeNoSibs.midX - focusCx) < 1.5,
    `Cha♥Mẹ midpoint (${bridgeNoSibs.midX}) should align directly over Focus (${focusCx}) when ACE are folded`
  );
});

test('Hourglass V2 connects half-uncle (Chú khác mẹ) directly from Ông nội via dashed half_sibling edge, NOT from Ông♥Bà nội heart', () => {
  const { members, marriages } = buildRichBiDirectionalClan();
  const layout = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: false,
    showPaternalAuntsUncles: true,
  })!;

  assertZeroBoxOverlap(layout, 'half-uncle-bloodline');

  const halfUncle = layout.nodeMap['CHU_KHAC_ME'];
  assert.ok(halfUncle, 'Half-uncle should be rendered');
  assert.equal(halfUncle.halfSiblingTag, 'Khác mẹ');

  const halfUncleEdge = layout.edges.find((e) => e.toId === 'CHU_KHAC_ME');
  assert.ok(halfUncleEdge, 'Half-uncle edge should exist');
  assert.equal(halfUncleEdge.kind, 'half_sibling');
  assert.equal(halfUncleEdge.fromId, 'ONG_NOI');

  // Verify the edge starts at Ông nội's horizontal center, NOT at the Ông ♥ Bà nội bridge midpoint
  const ongNoi = layout.nodeMap['ONG_NOI'];
  const gpBridge = layout.bridges.find((b) => b.leftNodeId === 'ONG_NOI' && b.rightNodeId === 'BA_NOI')!;
  const startMatch = halfUncleEdge.path.match(/^M\s+([-\d.]+)\s+([-\d.]+)/);
  assert.ok(startMatch);
  const startX = Number(startMatch[1]);
  const ongNoiCx = ongNoi.primaryX + ongNoi.primaryW / 2;
  assert.ok(Math.abs(startX - ongNoiCx) < 1.5, 'Half-uncle edge starts directly from Ông nội');
  assert.ok(Math.abs(startX - gpBridge.midX) > 20, 'Half-uncle edge must NOT start from Ông♥Bà nội heart');

  // Full uncle (Bác ruột) still connects cleanly as 'collateral' from Ông ♥ Bà nội heart!
  const fullUncle = layout.nodeMap['BAC'];
  assert.equal(fullUncle.halfSiblingTag, null);
  const fullUncleEdge = layout.edges.find((e) => e.toId === 'BAC');
  assert.equal(fullUncleEdge?.kind, 'collateral');
});

test('Hourglass V2 cascading collapse: showParents=false hides ancestors & emits ↑ Đời trên chip, and collapsing Ông Bà nội auto-hides Cô/Chú/Bác', () => {
  const { members, marriages } = buildRichBiDirectionalClan();

  // 1. showParents = false + showSiblings = false -> clean downward-only view + ↑ Đời trên chip
  const foldedUp = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: true,
    showParents: false,
    showSiblings: false,
    showPaternalAuntsUncles: true,
    showMaternalAuntsUncles: true,
  })!;
  assert.equal(foldedUp.nodeMap['CHA'], undefined);
  assert.equal(foldedUp.nodeMap['ME'], undefined);
  assert.equal(foldedUp.nodeMap['ONG_NOI'], undefined);
  assert.equal(foldedUp.nodeMap['BAC'], undefined);
  const upChip = foldedUp.chips.find((c) => c.kind === 'parents_up');
  assert.ok(upChip, '↑ Đời trên chip must appear above Focus when parents are hidden');
  assertZeroBoxOverlap(foldedUp, 'parents-collapsed');

  // 2. showParents = false + showSiblings = true -> siblings stay connected via horizontal sibling rail
  const sibsWithoutParents = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: false,
    showParents: false,
    showSiblings: true,
  })!;
  assert.ok(
    sibsWithoutParents.edges.some((e) => e.id.startsWith('edge-sib-rail-')),
    'Siblings opened without parents must stay visually connected via sibling rail'
  );
  assertZeroBoxOverlap(sibsWithoutParents, 'sibs-without-parents');

  // 3. Collapsing Ông Bà nội (CHA: false) automatically hides Cô/Chú/Bác even if showPaternalAuntsUncles is true
  const collapsedPaternalGp = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: false,
    showParents: true,
    showPaternalAuntsUncles: true,
    expandedAncestors: { CHA: false, ME: true },
  })!;
  assert.equal(collapsedPaternalGp.nodeMap['ONG_NOI'], undefined);
  assert.equal(collapsedPaternalGp.nodeMap['BAC'], undefined, 'Cô/Chú/Bác must auto-hide when Ông Bà nội are collapsed');
  assert.equal(collapsedPaternalGp.nodeMap['CHU_KHAC_ME'], undefined);
  assert.ok(
    collapsedPaternalGp.chips.some((c) => c.kind === 'paternal_au' && !c.expanded),
    '+N Cô/Bác chip remains available beside Cha for 1-tap expand'
  );
  assertZeroBoxOverlap(collapsedPaternalGp, 'collapsed-paternal-gp');
});

