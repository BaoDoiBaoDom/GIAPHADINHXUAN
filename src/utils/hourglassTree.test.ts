import test from 'node:test';
import assert from 'node:assert/strict';
import type { Marriage, Member } from '../types/genealogy';
import {
  computeDefaultHourglassExpandedAncestors,
  computeHourglassLayout,
  computeHourglassSpouseBranchToggleMaps,
  type HourglassLayoutResult,
} from './hourglassTree';
import { sanitizePublicChatDisplayName } from './rbacTools';
import { generateGuestTicketId, isGuestTicketId } from '../lib/v54Service';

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

function parseBezierEndpoints(path: string): { x1: number; y1: number; x2: number; y2: number } | null {
  const m = path.match(
    /^M\s+([-\d.]+)\s+([-\d.]+)\s+C\s+[-\d.]+\s+[-\d.]+,\s+[-\d.]+\s+[-\d.]+,\s+([-\d.]+)\s+([-\d.]+)$/
  );
  if (!m) return null;
  return {
    x1: Number(m[1]),
    y1: Number(m[2]),
    x2: Number(m[3]),
    y2: Number(m[4]),
  };
}

function assertZeroTierMinus1ToTier0Crossings(
  layout: HourglassLayoutResult,
  label: string,
  lineageOnly = false
) {
  const tierEdges = layout.edges
    .filter((e) => {
      if (lineageOnly && e.kind === 'collateral') return false;
      const from = layout.nodeMap[e.fromId];
      const to = layout.nodeMap[e.toId];
      return from && to && from.tier === -1 && to.tier === 0;
    })
    .map((e) => ({ edge: e, pts: parseBezierEndpoints(e.path) }))
    .filter((x): x is { edge: HourglassLayoutResult['edges'][number]; pts: NonNullable<ReturnType<typeof parseBezierEndpoints>> } => x.pts !== null);

  for (let i = 0; i < tierEdges.length; i++) {
    for (let j = i + 1; j < tierEdges.length; j++) {
      const a = tierEdges[i];
      const b = tierEdges[j];
      const dxTop = a.pts.x1 - b.pts.x1;
      const dxBot = a.pts.x2 - b.pts.x2;
      // Strict geometric crossing occurs when top endpoints and bottom endpoints invert left-to-right order
      const crosses = Math.abs(dxTop) > 1 && Math.abs(dxBot) > 1 && dxTop * dxBot < 0;
      assert.equal(
        crosses,
        false,
        `[${label}] Wire crossing detected between ${a.edge.id} (${a.pts.x1.toFixed(1)}->${a.pts.x2.toFixed(1)}) and ${b.edge.id} (${b.pts.x1.toFixed(1)}->${b.pts.x2.toFixed(1)})`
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
    makeMember({
      id: 'ONG_NOI',
      fullName: 'Đinh Xuân Ngậu',
      fatherId: 'CU_NOI_ONG',
      motherId: 'CU_NOI_BA',
      birthYear: 1867,
      spouseIds: ['BA_CA_Y', 'BA_NOI'],
    }),
    makeMember({ id: 'BA_CA_Y', fullName: 'Hoàng Thị Ý', gender: 'female', birthYear: 1870, spouseIds: ['ONG_NOI'] }),
    makeMember({ id: 'BA_NOI', fullName: 'Nguyễn Thị Ẩn', gender: 'female', birthYear: 1885, spouseIds: ['ONG_NOI'] }),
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

    // In-Law Family (Bố mẹ vợ & Ông bà bên vợ of WIFE_1)
    makeMember({ id: 'ONG_VO', fullName: 'Trần Công Đức', birthYear: 1898 }),
    makeMember({ id: 'BA_VO', fullName: 'Vũ Thị Sen', gender: 'female', birthYear: 1900 }),
    makeMember({ id: 'BO_VO', fullName: 'Trần Văn Báu', fatherId: 'ONG_VO', motherId: 'BA_VO', birthYear: 1924 }),
    makeMember({ id: 'ME_VO', fullName: 'Phan Thị Hoa', gender: 'female', birthYear: 1926 }),

    // Tier 0 (Focus with 2 wives + Full Sibling + Half Sibling)
    makeMember({ id: 'FOCUS', fullName: 'Đinh Xuân Long', fatherId: 'CHA', motherId: 'ME', birthYear: 1950, spouseIds: ['WIFE_1', 'WIFE_2'] }),
    makeMember({
      id: 'WIFE_1',
      fullName: 'Trần Thị Niêm',
      gender: 'female',
      birthYear: 1952,
      fatherId: 'BO_VO',
      motherId: 'ME_VO',
      spouseIds: ['FOCUS'],
    }),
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
    { id: 'mr_gp_n1', husbandId: 'ONG_NOI', wifeId: 'BA_CA_Y', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_gp_n2', husbandId: 'ONG_NOI', wifeId: 'BA_NOI', status: 'married', order: 2, visibility: 'public' },
    { id: 'mr_gp_m', husbandId: 'ONG_NGOAI', wifeId: 'BA_NGOAI', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_il_p', husbandId: 'BO_VO', wifeId: 'ME_VO', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_il_gp', husbandId: 'ONG_VO', wifeId: 'BA_VO', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_f1', husbandId: 'FOCUS', wifeId: 'WIFE_1', status: 'married', order: 1, visibility: 'public' },
    { id: 'mr_f2', husbandId: 'FOCUS', wifeId: 'WIFE_2', status: 'married', order: 2, visibility: 'public' },
  ];

  return { members, marriages };
}

test('Hourglass V3 renders Unified Ancestor Clusters (Option 2A) + Multi-Spouse Focus with zero AABB overlaps (Compact & Full)', () => {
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
    // Direct lineage + sibling + in-law edges remain 100% crossing-free even with BAC & CAU cousins + In-Law all open simultaneously
    assertZeroTierMinus1ToTier0Crossings(layout, compact ? 'compact-full-expand' : 'full-card-full-expand', true);

    // Unified Cha ♥ Mẹ core couple contains ME as bioSpouse and maps ME -> CHA in memberToNodeId
    const chaNode = layout.nodeMap['CHA'];
    assert.ok(chaNode, 'Unified parents cluster node CHA should exist');
    assert.equal(chaNode.isCoreCoupleRow, true, 'Cha ♥ Mẹ renders as V4 equal-weight core couple');
    assert.equal(chaNode.coupleSlots?.length, 2);
    assert.ok(chaNode.heartMidX != null, 'Cha ♥ Mẹ has kissing heart coordinate');
    assert.equal(chaNode.bioSpouseId, 'ME');
    assert.equal(chaNode.canExpandUp, true);
    assert.equal(chaNode.spouseCanExpandUp, true);
    assert.equal(chaNode.spouseMemberIdForUp, 'ME');
    assert.equal(layout.memberToNodeId['ME'], 'CHA', 'Mother maps to unified parent cluster');

    // Unified Ông Bà nội core couple includes BOTH wives (Bà cả Ý + Bà thứ Ẩn) side-by-side cleanly!
    const ongNoiNode = layout.nodeMap['ONG_NOI'];
    assert.ok(ongNoiNode, 'Unified paternal grandparents cluster should exist');
    assert.equal(ongNoiNode.isCoreCoupleRow, true);
    assert.equal(ongNoiNode.coupleSlots?.length, 3);
    assert.equal(ongNoiNode.isMultiSpouseCluster, true);
    assert.equal(ongNoiNode.spouseEntries.length, 2);
    assert.equal(ongNoiNode.bioSpouseId, 'BA_NOI');
    assert.equal(layout.memberToNodeId['BA_CA_Y'], 'ONG_NOI');
    assert.equal(layout.memberToNodeId['BA_NOI'], 'ONG_NOI');

    // Phương án 1 fix: Multi-spouse ancestor downward edge MUST exit directly beneath biological mother (BA_NOI / Thị Ân), NOT Vợ cả (BA_CA_Y)!
    const ongNoiToChaEdge = layout.edges.find(
      (e) => e.fromId === 'ONG_NOI' && e.toId === 'CHA'
    );
    assert.ok(ongNoiToChaEdge, 'Edge from ONG_NOI to CHA should exist');
    const ongNoiExitPts = parseBezierEndpoints(ongNoiToChaEdge.path)!;
    const bioMotherSlot = ongNoiNode.coupleSlots!.find((s) => s.member.id === 'BA_NOI')!;
    const wife1Slot = ongNoiNode.coupleSlots!.find((s) => s.member.id === 'BA_CA_Y')!;
    const expectedBioExitX = compact
      ? bioMotherSlot.avatarCx
      : bioMotherSlot.slotX + bioMotherSlot.slotW / 2;
    assert.ok(
      Math.abs(ongNoiExitPts.x1 - expectedBioExitX) < 0.6,
      `Multi-spouse ancestor exit (${ongNoiExitPts.x1}) must align with biological mother slot (${expectedBioExitX}), not Wife 1 (${wife1Slot.avatarCx})`
    );
    if (compact) {
      assert.equal(wife1Slot.roleLabel, 'Vợ cả');
      assert.equal(bioMotherSlot.roleLabel, 'Bà nội');
    }

    // Focus renders as V4 equal-weight core couple row with 2 spouse branches aligned under each wife's column
    const focusNode = layout.nodeMap['FOCUS'];
    assert.equal(focusNode.isCoreCoupleRow, true);
    assert.equal(focusNode.coupleSlots?.length, 3);
    assert.equal(focusNode.isMultiSpouseCluster, true);
    assert.equal(focusNode.spouseBranches.length, 2);
    assert.equal(focusNode.spouseBranches[0].spouse?.id, 'WIFE_1');
    assert.equal(focusNode.spouseBranches[1].spouse?.id, 'WIFE_2');
    assert.ok(
      focusNode.spouseBranches[0].toggleX < focusNode.spouseBranches[1].toggleX,
      'Wife 1 toggle sits to the left of Wife 2 toggle'
    );
    if (compact) {
      assert.equal(focusNode.boxH, 86, 'Compact multi-spouse core couple uses 86px height');
      assert.equal(focusNode.compactCoupleStacked, false);
    } else {
      assert.equal(
        focusNode.boxW,
        152 + 2 * 142,
        'Full card multi-spouse core couple joins primary (152) + 2 equal spouse columns (142 each)'
      );
      assert.equal(focusNode.boxH, 66, 'Full card multi-spouse core couple uses unified 66px height');
      assert.equal(focusNode.compactCoupleStacked, false);
    }

    // Children grouped under their biological mothers & no duplicate node IDs
    const con1 = layout.nodeMap['CON_W1'];
    const con2 = layout.nodeMap['CON_W2'];
    assert.ok(con1 && con2);
    assert.ok(con1.x < con2.x, 'Wife 1 child stands left of Wife 2 child');
    assert.equal(new Set(layout.nodes.map((n) => n.id)).size, layout.nodes.length);

    // Unlimited Upward Maternal & Paternal Expansion reached Tier -3 (Cụ nội & Cụ ngoại)
    assert.equal(layout.nodeMap['CU_NOI_ONG'].tier, -3);
    assert.equal(layout.nodeMap['CU_NOI_ONG'].side, 'paternal');
    assert.equal(layout.nodeMap['CU_NGOAI_ONG'].tier, -3);
    assert.equal(layout.nodeMap['CU_NGOAI_ONG'].side, 'maternal');

    // Expandable Cậu/Dì & Cô/Bác downward descendants rendered cleanly
    assert.ok(layout.nodeMap['COUSIN_NOI'], 'Paternal cousin rendered when Bác expanded');
    assert.ok(layout.nodeMap['COUSIN_NGOAI_1'], 'Maternal cousin 1 rendered when Cậu expanded');
    assert.ok(layout.nodeMap['COUSIN_NGOAI_2'], 'Maternal cousin 2 rendered when Cậu expanded');
    assert.equal(layout.nodeMap['COUSIN_NGOAI_1'].side, 'maternal');
  }
});

test('Hourglass V3 Multi-Spouse Tier -1 Parent (Đinh Xuân Ngậu) splits half-siblings cleanly under independent per-wife branch toggles', () => {
  // Build the exact Đinh Xuân Ngậu (2 wives: Hoàng Thị Ý [6 children] & Nguyễn Thị Ân [Focus + 3 full siblings]) scenario
  const members: Member[] = [
    makeMember({ id: 'ONG_HOA', fullName: 'Đinh Xuân Hòa', birthYear: 1840 }),
    makeMember({
      id: 'NGAU',
      fullName: 'Đinh Xuân Ngậu',
      fatherId: 'ONG_HOA',
      birthYear: 1867,
      spouseIds: ['VO_Y', 'VO_AN'],
    }),
    makeMember({ id: 'VO_Y', fullName: 'Hoàng Thị Ý', gender: 'female', birthYear: 1870, spouseIds: ['NGAU'] }),
    makeMember({ id: 'VO_AN', fullName: 'Nguyễn Thị Ân', gender: 'female', birthYear: 1877, spouseIds: ['NGAU'] }),

    // 6 children of Vợ cả Hoàng Thị Ý (half-siblings of Focus)
    makeMember({ id: 'Y1', fullName: 'Đinh Thị Lê', gender: 'female', fatherId: 'NGAU', motherId: 'VO_Y', birthYear: 1895 }),
    makeMember({ id: 'Y2', fullName: 'Đinh Thị Hữu', gender: 'female', fatherId: 'NGAU', motherId: 'VO_Y', birthYear: 1897 }),
    makeMember({ id: 'Y3', fullName: 'Đinh Thị Lơm', gender: 'female', fatherId: 'NGAU', motherId: 'VO_Y', birthYear: 1899 }),
    makeMember({ id: 'Y4', fullName: 'Đinh Thị Nhỏ', gender: 'female', fatherId: 'NGAU', motherId: 'VO_Y', birthYear: 1901 }),
    makeMember({ id: 'Y5', fullName: 'Đinh Xuân Thỉu', fatherId: 'NGAU', motherId: 'VO_Y', birthYear: 1903 }),
    makeMember({ id: 'Y6', fullName: 'Đinh Xuân Hảo', fatherId: 'NGAU', motherId: 'VO_Y', birthYear: 1905 }),

    // 4 children of Vợ thứ Nguyễn Thị Ân (Focus = Đinh Xuân Chơu + 3 full siblings)
    makeMember({ id: 'A1', fullName: 'Đinh Xuân Vượng', fatherId: 'NGAU', motherId: 'VO_AN', birthYear: 1915 }),
    makeMember({ id: 'CHOU', fullName: 'Đinh Xuân Chơu', fatherId: 'NGAU', motherId: 'VO_AN', birthYear: 1919 }),
    makeMember({ id: 'A3', fullName: 'Đinh Xuân Võ', fatherId: 'NGAU', motherId: 'VO_AN', birthYear: 1922 }),
    makeMember({ id: 'A4', fullName: 'Đinh Thị Em', gender: 'female', fatherId: 'NGAU', motherId: 'VO_AN', birthYear: 1925 }),
  ];

  const marriages: Marriage[] = [
    { id: 'm1', husbandId: 'NGAU', wifeId: 'VO_Y', status: 'married', order: 1, visibility: 'public' },
    { id: 'm2', husbandId: 'NGAU', wifeId: 'VO_AN', status: 'married', order: 2, visibility: 'public' },
  ];

  for (const compact of [true, false]) {
    // 1. Default view: Focus's full siblings open, Wife 1's 6 half-siblings auto-folded into +6 toggle!
    const initial = computeHourglassLayout({
      focusId: 'CHOU',
      members,
      marriages,
      compact,
      showSpouses: true,
      showSiblings: true,
    })!;

    assertZeroBoxOverlap(initial, `ngau-default-${compact ? 'compact' : 'full'}`);
    const parentNode = initial.nodeMap['NGAU'];
    assert.ok(parentNode);
    assert.equal(parentNode.isMultiSpouseCluster, true);
    assert.equal(parentNode.bioSpouseId, 'VO_AN');
    assert.equal(parentNode.spouseBranches.length, 2);

    const branchY = parentNode.spouseBranches.find((b) => b.spouseId === 'VO_Y')!;
    const branchAn = parentNode.spouseBranches.find((b) => b.spouseId === 'VO_AN')!;
    assert.equal(branchY.hiddenChildrenCount, 6, 'Wife 1 6 half-siblings auto-fold into +6 pill');
    assert.equal(branchAn.hiddenChildrenCount, 0, 'Focus full siblings stay open by default');
    assert.equal(initial.nodeMap['Y1'], undefined);
    assert.ok(initial.nodeMap['A1'] && initial.nodeMap['A3'] && initial.nodeMap['A4']);

    // 2. Tap Wife 1's +6 toggle -> unfolds all 6 half-siblings cleanly connected to branchY's outX!
    const { nextExpanded, nextCollapsed } = computeHourglassSpouseBranchToggleMaps({
      node: parentNode,
      branch: branchY,
      expandedMap: {},
      collapsedMap: {},
    });

    const unfolded = computeHourglassLayout({
      focusId: 'CHOU',
      members,
      marriages,
      compact,
      showSpouses: true,
      showSiblings: true,
      expandedMap: nextExpanded,
      collapsedMap: nextCollapsed,
    })!;

    assertZeroBoxOverlap(unfolded, `ngau-unfolded-${compact ? 'compact' : 'full'}`);
    assert.ok(unfolded.nodeMap['Y1'] && unfolded.nodeMap['Y6'], 'All 6 half-siblings now visible');
    const y6Edge = unfolded.edges.find((e) => e.toId === 'Y6');
    assert.equal(y6Edge?.branchKey, branchY.branchKey, 'Half-sibling flows directly out of Wife 1 branch toggle');
    assert.ok(unfolded.nodeMap['Y6'].x < unfolded.nodeMap['A1'].x, 'Wife 1 branch stays cleanly separated left of Wife 2 branch');
  }
});

test('Hourglass V4 Choice 2A In-Law Branch (Nhà vợ) defaults ON 1 tier, supports collapsing, expands ↑ +1 đời with zero overlap and zero wire crossings (Compact & Full)', () => {
  const { members, marriages } = buildRichBiDirectionalClan();

  for (const compact of [true, false]) {
    // 0. Default call (showInLawSide omitted -> true): Bố Mẹ vợ rendered 1 tier by default, Ông Bà vợ still folded!
    const defaultLayout = computeHourglassLayout({
      focusId: 'FOCUS',
      members,
      marriages,
      compact,
    })!;
    assertZeroBoxOverlap(defaultLayout, `inlaw-default-on-${compact ? 'compact' : 'full'}`);
    assertZeroTierMinus1ToTier0Crossings(defaultLayout, `inlaw-default-on-${compact ? 'compact' : 'full'}`);
    assert.ok(defaultLayout.nodeMap['BO_VO'], 'Bố Mẹ vợ opens 1 tier by default when recorded');
    assert.equal(defaultLayout.nodeMap['BO_VO'].isCoreCoupleRow, true);
    assert.equal(defaultLayout.nodeMap['ONG_VO'], undefined, 'Ông Bà vợ stays folded until user taps ↑ Nội/Ngoại');

    // 1. Explicitly collapsed (showInLawSide: false): shows ↑ Nhà vợ chip, BO_VO hidden, younger siblings auto-rebalance right
    const collapsed = computeHourglassLayout({
      focusId: 'FOCUS',
      members,
      marriages,
      compact,
      showInLawSide: false,
    })!;
    assertZeroBoxOverlap(collapsed, `inlaw-off-${compact ? 'compact' : 'full'}`);
    assertZeroTierMinus1ToTier0Crossings(collapsed, `inlaw-off-${compact ? 'compact' : 'full'}`);
    assert.equal(collapsed.stats.hasInLawBranchData, true);
    assert.equal(collapsed.stats.inLawLabel, 'Nhà vợ');
    assert.equal(collapsed.nodeMap['BO_VO'], undefined);
    const ilChipOff = collapsed.chips.find((c) => c.kind === 'inlaw_side');
    assert.ok(ilChipOff && !ilChipOff.expanded && ilChipOff.label.includes('Nhà vợ'));

    // 2. Expanded ON + ALL other branches expanded simultaneously -> guaranteed zero AABB overlap & zero wire crossings!
    const expanded = computeHourglassLayout({
      focusId: 'FOCUS',
      members,
      marriages,
      compact,
      showSpouses: true,
      showParents: true,
      showMaternalSide: true,
      showInLawSide: true,
      showSiblings: true,
      showPaternalAuntsUncles: true,
      showMaternalAuntsUncles: true,
      expandedAncestors: {
        ...computeDefaultHourglassExpandedAncestors('FOCUS', members),
        ONG_NOI: true,
        ONG_NGOAI: true,
        BO_VO: true,
      },
    })!;
    assertZeroBoxOverlap(expanded, `inlaw-on-all-open-${compact ? 'compact' : 'full'}`);
    assertZeroTierMinus1ToTier0Crossings(expanded, `inlaw-on-all-open-${compact ? 'compact' : 'full'}`);

    const boVoNode = expanded.nodeMap['BO_VO'];
    assert.ok(boVoNode, 'Bố Mẹ vợ unified cluster rendered');
    assert.equal(boVoNode.side, 'inlaw');
    assert.equal(boVoNode.tier, -1);
    assert.equal(boVoNode.bioSpouseId, 'ME_VO');
    assert.equal(expanded.memberToNodeId['ME_VO'], 'BO_VO');

    const ongVoNode = expanded.nodeMap['ONG_VO'];
    assert.ok(ongVoNode, 'Ông Bà bên vợ (Tier -2) rendered when expanded');
    assert.equal(ongVoNode.side, 'inlaw');
    assert.equal(ongVoNode.tier, -2);

    assert.ok(
      expanded.edges.some((e) => e.kind === 'inlaw' && e.toId === 'FOCUS'),
      'Smooth in-law edge connects Bố Mẹ vợ cluster to Focus'
    );
    assert.ok(
      expanded.sectionLabels.some((l) => l.side === 'inlaw'),
      'Bên nhà vợ section label rendered'
    );
  }
});

test('Hourglass V4 Choice 1A Symmetric Dual-Wing Axis eliminates ALL wire crossings for Eldest Brother & Female Focus + supports Right-Wing ACE vợ/chồng and auto-rebalancing', () => {
  // Exact real-world cases reported by user:
  // Case A: Đinh Xuân Thái (eldest brother with 2 younger brothers Sơn & Hưng) married to Nguyễn Thị Thu (has parents & 2 siblings)
  // Case B: Lê Thị Thúy Huỳnh (female Focus with younger sister Trúc Huỳnh) married to Đinh Xuân Hưng (has parents & 2 brothers Thái & Sơn)
  const members: Member[] = [
    // Đinh family (parents + 3 brothers)
    makeMember({ id: 'PHUONG', fullName: 'Đinh Xuân Phượng', birthYear: 1957, spouseIds: ['SOA'] }),
    makeMember({ id: 'SOA', fullName: 'Đậu Thị Soa', gender: 'female', birthYear: 1957, spouseIds: ['PHUONG'] }),
    makeMember({ id: 'THAI', fullName: 'Đinh Xuân Thái', fatherId: 'PHUONG', motherId: 'SOA', birthYear: 1986, spouseIds: ['THU'] }),
    makeMember({ id: 'SON', fullName: 'Đinh Xuân Sơn', fatherId: 'PHUONG', motherId: 'SOA', birthYear: 1987 }),
    makeMember({ id: 'HUNG', fullName: 'Đinh Xuân Hưng', fatherId: 'PHUONG', motherId: 'SOA', birthYear: 1989, spouseIds: ['HUYNH'] }),

    // Nguyễn family (Thu's parents + Thu + 2 siblings of Thu)
    makeMember({ id: 'THANH', fullName: 'Nguyễn Trọng Thành', birthYear: 1958, spouseIds: ['HOA'] }),
    makeMember({ id: 'HOA', fullName: 'Bùi Thị Hoa', gender: 'female', birthYear: 1960, spouseIds: ['THANH'] }),
    makeMember({ id: 'THU', fullName: 'Nguyễn Thị Thu', gender: 'female', fatherId: 'THANH', motherId: 'HOA', birthYear: 1988, spouseIds: ['THAI'] }),
    makeMember({ id: 'THU_ANH', fullName: 'Nguyễn Trọng Tuấn', fatherId: 'THANH', motherId: 'HOA', birthYear: 1984 }),
    makeMember({ id: 'THU_EM', fullName: 'Nguyễn Thị Lan', gender: 'female', fatherId: 'THANH', motherId: 'HOA', birthYear: 1991 }),

    // Lê family (Huỳnh's parents + Huỳnh + younger sister Trúc Huỳnh)
    makeMember({ id: 'VINH', fullName: 'Lê Thế Vĩnh', birthYear: 1957, spouseIds: ['CHI'] }),
    makeMember({ id: 'CHI', fullName: 'Đào Thị Kim Chi', gender: 'female', birthYear: 1959, spouseIds: ['VINH'] }),
    makeMember({ id: 'HUYNH', fullName: 'Lê Thị Thúy Huỳnh', gender: 'female', fatherId: 'VINH', motherId: 'CHI', birthYear: 1989, spouseIds: ['HUNG'] }),
    makeMember({ id: 'TRUC', fullName: 'Lê Thị Trúc Huỳnh', gender: 'female', fatherId: 'VINH', motherId: 'CHI', birthYear: 1990 }),

    // Children of Hưng & Huỳnh
    makeMember({ id: 'DUNG', fullName: 'Đinh Lê Việt Dũng', fatherId: 'HUNG', motherId: 'HUYNH', birthYear: 2017 }),
    makeMember({ id: 'HOANG', fullName: 'Đinh Lê Việt Hoàng', fatherId: 'HUNG', motherId: 'HUYNH', birthYear: 2019 }),
  ];

  const marriages: Marriage[] = [
    { id: 'm_ps', husbandId: 'PHUONG', wifeId: 'SOA', status: 'married', order: 1, visibility: 'public' },
    { id: 'm_th', husbandId: 'THANH', wifeId: 'HOA', status: 'married', order: 1, visibility: 'public' },
    { id: 'm_vc', husbandId: 'VINH', wifeId: 'CHI', status: 'married', order: 1, visibility: 'public' },
    { id: 'm_tt', husbandId: 'THAI', wifeId: 'THU', status: 'married', order: 1, visibility: 'public' },
    { id: 'm_hh', husbandId: 'HUNG', wifeId: 'HUYNH', status: 'married', order: 1, visibility: 'public' },
  ];

  for (const compact of [true, false]) {
    // Case A: Eldest brother THAI with In-Law ON + ACE vợ ON
    const thaiDual = computeHourglassLayout({
      focusId: 'THAI',
      members,
      marriages,
      compact,
      showSiblings: true,
      showInLawSide: true,
      showInLawSiblings: true,
    })!;
    assertZeroBoxOverlap(thaiDual, `thai-dual-${compact ? 'compact' : 'full'}`);
    assertZeroTierMinus1ToTier0Crossings(thaiDual, `thai-dual-${compact ? 'compact' : 'full'}`);
    assert.equal(thaiDual.stats.inLawSiblingsCount, 2);
    // ALL of Thái's siblings (even younger brothers Sơn & Hưng) sit strictly LEFT of Focus Couple
    assert.ok(thaiDual.nodeMap['SON'].x + thaiDual.nodeMap['SON'].boxW < thaiDual.nodeMap['THAI'].x);
    assert.ok(thaiDual.nodeMap['HUNG'].x + thaiDual.nodeMap['HUNG'].boxW < thaiDual.nodeMap['THAI'].x);
    // ALL of Thu's siblings (ACE vợ) sit strictly RIGHT of Focus Couple
    assert.ok(thaiDual.nodeMap['THU_ANH'].x > thaiDual.nodeMap['THAI'].x + thaiDual.nodeMap['THAI'].boxW);
    assert.ok(thaiDual.nodeMap['THU_EM'].x > thaiDual.nodeMap['THAI'].x + thaiDual.nodeMap['THAI'].boxW);
    assert.equal(thaiDual.nodeMap['THU_ANH'].role, 'inlaw_sibling');
    assert.equal(thaiDual.nodeMap['THU_ANH'].roleLabel, 'Anh vợ');
    assert.equal(thaiDual.nodeMap['THU_EM'].roleLabel, 'Em gái vợ');

    // Case A2: Auto-rebalance when In-Law collapsed -> younger brothers Sơn & Hưng cleanly return RIGHT of Focus!
    const thaiRebalanced = computeHourglassLayout({
      focusId: 'THAI',
      members,
      marriages,
      compact,
      showSiblings: true,
      showInLawSide: false,
    })!;
    assertZeroBoxOverlap(thaiRebalanced, `thai-rebalanced-${compact ? 'compact' : 'full'}`);
    assertZeroTierMinus1ToTier0Crossings(thaiRebalanced, `thai-rebalanced-${compact ? 'compact' : 'full'}`);
    assert.ok(
      thaiRebalanced.nodeMap['SON'].x > thaiRebalanced.nodeMap['THAI'].x + thaiRebalanced.nodeMap['THAI'].boxW,
      'Younger brother automatically rebalances back right of Focus when In-Law wing is closed'
    );

    // Case B: Female Focus HUYNH with In-Law (Nhà chồng) ON + ACE chồng ON
    const huynhDual = computeHourglassLayout({
      focusId: 'HUYNH',
      members,
      marriages,
      compact,
      showSiblings: true,
      showInLawSide: true,
      showInLawSiblings: true,
    })!;
    assertZeroBoxOverlap(huynhDual, `huynh-dual-${compact ? 'compact' : 'full'}`);
    assertZeroTierMinus1ToTier0Crossings(huynhDual, `huynh-dual-${compact ? 'compact' : 'full'}`);
    assert.equal(huynhDual.stats.inLawLabel, 'Nhà chồng');
    assert.equal(huynhDual.stats.inLawSiblingsCount, 2);
    // Huỳnh's younger sister Trúc sits strictly LEFT of Focus Couple; Husband's brothers Thái & Sơn sit strictly RIGHT!
    assert.ok(huynhDual.nodeMap['TRUC'].x + huynhDual.nodeMap['TRUC'].boxW < huynhDual.nodeMap['HUYNH'].x);
    assert.ok(huynhDual.nodeMap['THAI'].x > huynhDual.nodeMap['HUYNH'].x + huynhDual.nodeMap['HUYNH'].boxW);
    assert.ok(huynhDual.nodeMap['SON'].x > huynhDual.nodeMap['HUYNH'].x + huynhDual.nodeMap['HUYNH'].boxW);
    assert.equal(huynhDual.nodeMap['THAI'].roleLabel, 'Anh chồng');
  }
});

test('Hourglass V3 independent per-spouse branch collapse on Focus hides only selected spouse children', () => {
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

test('Hourglass V3 hides maternal ancestors/collaterals cleanly when showMaternalSide is false and shows +Bên ngoại 1-tap chip', () => {
  const { members, marriages } = buildRichBiDirectionalClan();
  const layout = computeHourglassLayout({
    focusId: 'FOCUS',
    members,
    marriages,
    compact: true,
    showMaternalSide: false,
    showMaternalAuntsUncles: true,
  })!;

  assert.equal(layout.memberToNodeId['ME'], 'CHA', 'Mother stays visible inside unified parent cluster');
  assert.equal(layout.nodeMap['ONG_NGOAI'], undefined, 'Maternal grandfather hidden');
  assert.equal(layout.nodeMap['CAU'], undefined, 'Maternal uncle hidden');
  const matChip = layout.chips.find((c) => c.kind === 'maternal_side');
  assert.ok(matChip, '+Bên ngoại 1-tap chip should appear beside parents cluster');
  assertZeroBoxOverlap(layout, 'maternal-folded');
});

test('Hourglass V3 preserves divorced status on unified parents cluster', () => {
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
  const chaNode = layout.nodeMap['CHA'];
  assert.ok(chaNode);
  assert.equal(chaNode.spouseIsDivorced, true);
});

test('Hourglass V3 cascading collapse: showParents=false hides ancestors & emits ↑ Đời trên chip, and collapsing Ông Bà nội auto-hides Cô/Chú/Bác', () => {
  const { members, marriages } = buildRichBiDirectionalClan();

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
  assert.equal(foldedUp.nodeMap['ONG_NOI'], undefined);
  assert.equal(foldedUp.nodeMap['BAC'], undefined);
  const upChip = foldedUp.chips.find((c) => c.kind === 'parents_up');
  assert.ok(upChip, '↑ Đời trên chip must appear above Focus when parents are hidden');
  assertZeroBoxOverlap(foldedUp, 'parents-collapsed');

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
  assert.ok(
    collapsedPaternalGp.chips.some((c) => c.kind === 'paternal_au' && !c.expanded),
    '+N Cô/Bác chip remains available beside parents cluster'
  );
  assertZeroBoxOverlap(collapsedPaternalGp, 'collapsed-paternal-gp');
});

test('Hourglass V4 Phương án 1: Tier <= -2 ancestors expose passive sibling counts without adding extra nodes or wire crossings', () => {
  const { members, marriages } = buildRichBiDirectionalClan();
  const extendedMembers: Member[] = [
    ...members,
    makeMember({
      id: 'ONG_NOI_SIB_1',
      fullName: 'Đinh Xuân Tám',
      fatherId: 'CU_NOI_ONG',
      motherId: 'CU_NOI_BA',
      birthYear: 1871,
    }),
    makeMember({
      id: 'ONG_NOI_SIB_2',
      fullName: 'Đinh Thị Cúc',
      gender: 'female',
      fatherId: 'CU_NOI_ONG',
      motherId: 'CU_NOI_BA',
      birthYear: 1874,
    }),
  ];

  for (const compact of [true, false]) {
    const layout = computeHourglassLayout({
      focusId: 'FOCUS',
      members: extendedMembers,
      marriages,
      compact,
      expandedAncestors: {
        ...computeDefaultHourglassExpandedAncestors('FOCUS', extendedMembers),
        ONG_NOI: true,
      },
    })!;
    assertZeroBoxOverlap(layout, `tier-m2-sib-badge-${compact ? 'compact' : 'full'}`);
    assertZeroTierMinus1ToTier0Crossings(layout, `tier-m2-sib-badge-${compact ? 'compact' : 'full'}`);
    const ongNoi = layout.nodeMap['ONG_NOI'];
    assert.ok(ongNoi);
    assert.equal(ongNoi.ancestorSiblingsCount, 2, 'ONG_NOI reports 2 siblings passively');
    assert.equal(ongNoi.coupleSlots?.[0]?.siblingsCount, 2, 'Primary slot carries sibling count for +2 ACE badge');
    // Siblings of Tier -2 ancestors are NOT rendered as extra boxes on the canvas
    assert.equal(layout.nodeMap['ONG_NOI_SIB_1'], undefined);
    assert.equal(layout.nodeMap['ONG_NOI_SIB_2'], undefined);
  }
});

test('Community Hub privacy sanitizer strips admin emails and Guest Ticket IDs satisfy strict high-entropy format', () => {
  assert.equal(
    sanitizePublicChatDisplayName('Chủ sở hữu (thaidx86@gmail.com)', 'admin'),
    'Chủ sở hữu'
  );
  assert.equal(
    sanitizePublicChatDisplayName('thaidx86@gmail.com', 'admin'),
    'Quản trị viên Tộc Phả'
  );
  assert.equal(
    sanitizePublicChatDisplayName('Đinh Xuân Thái', 'manager'),
    'Đinh Xuân Thái'
  );

  const code = generateGuestTicketId();
  assert.equal(isGuestTicketId(code), true, `Generated guest ticket ${code} must pass validator`);
  assert.equal(isGuestTicketId('GT_short'), false);
  assert.equal(isGuestTicketId('inbox_12345678901234567890'), false);
});
