import type { LineageInfo, Member, Tree5Model } from '../types/genealogy';
import { isOlderThan } from './genealogy';

export type Tree5TierLevel = -2 | -1 | 0 | 1 | 2;

export type Tree5Side = 'paternal' | 'maternal' | 'center';

export type Tree5UnitKind =
  | 'paternal_gp'
  | 'maternal_gp'
  | 'parents'
  | 'paternal_au'
  | 'maternal_au'
  | 'older_sibling'
  | 'focus'
  | 'younger_sibling'
  | 'child'
  | 'grandchild';

export type Tree5EdgeKind =
  | 'paternal'
  | 'maternal'
  | 'focus_spine'
  | 'sibling'
  | 'descendant';

export type Tree5BranchChipKind =
  | 'paternal_au'
  | 'maternal_au'
  | 'siblings'
  | 'child_grandchildren';

export interface Tree5PersonSlot {
  member: Member;
  roleLabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  isPrimary: boolean;
  isSpouse: boolean;
  isFocus: boolean;
  /** True when rendered as a compact stacked spouse strip inside a Child card (Full mode) */
  isStackedSpouse?: boolean;
  /** True when rendered as a smaller companion circle next to a Child (Icon mode) */
  isSecondaryCircle?: boolean;
  /** True when rendered as a compact card inside a vertical indented Grandchild branch stack */
  isStackedGrandchild?: boolean;
  side: Tree5Side;
}

export interface Tree5MarriageBridge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
  style: 'ceremonial' | 'parents_split' | 'lightweight';
}

export interface Tree5UnitNode {
  id: string;
  tier: Tree5TierLevel;
  kind: Tree5UnitKind;
  side: Tree5Side;
  x: number;
  y: number;
  w: number;
  h: number;
  primary: Tree5PersonSlot;
  spouses: Tree5PersonSlot[];
  bridges: Tree5MarriageBridge[];
  isCouple: boolean;
  /** True ONLY for Focus couple (the sole ceremonial framed unit — Choice 2A) */
  showCeremonialFrame: boolean;
  /** True when Child spouses are stacked cleanly as footer bands under Primary */
  stackedSpouses: boolean;
  groupTag?: string;
}

export interface Tree5Edge {
  id: string;
  kind: Tree5EdgeKind;
  pathD: string;
  isHighlight?: boolean;
}

export interface Tree5BranchChip {
  id: string;
  kind: Tree5BranchChipKind;
  side: Tree5Side;
  label: string;
  count: number;
  expanded: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  childMemberId?: string;
  connectorPathD?: string;
}

export interface Tree5TierBanner {
  tier: Tree5TierLevel;
  y: number;
  h: number;
  label: string;
  doiHint?: string;
}

export interface Tree5LayoutOptions {
  /** true = Circular Emblem (Icon tròn), false = Rich Profile Card (Thẻ đầy đủ) */
  compact: boolean;
  showSpouses: boolean;
  showSiblings: boolean;
  /** Choice 1A: when false, hides Ông Bà Ngoại & Cậu/Dì Ngoại while keeping thẻ Mẹ */
  showMaternalSide?: boolean;
  /** Independent toggle for Cô/Chú/Bác bên Nội */
  showPaternalAuntsUncles?: boolean;
  /** Independent toggle for Cậu/Dì bên Ngoại */
  showMaternalAuntsUncles?: boolean;
  /** Legacy combined toggle fallback */
  showAuntsUncles?: boolean;
  /** Global toggle fallback for grandchildren */
  showGrandchildren?: boolean;
  /** Per-child grandchild collapse map (childMemberId -> true means collapsed into +N chip) */
  collapsedChildIds?: Record<string, boolean>;
  lineageMap?: Record<string, LineageInfo>;
}

export interface Tree5LayoutResult {
  units: Tree5UnitNode[];
  edges: Tree5Edge[];
  chips: Tree5BranchChip[];
  tiers: Tree5TierBanner[];
  memberToSlot: Record<string, { unit: Tree5UnitNode; slot: Tree5PersonSlot }>;
  focusUnitId: string;
  focusCenter: { x: number; y: number };
  /** Exact SVG pathD segments connecting each unitId to the Focus unit for live lineage highlighting */
  selectionPaths: Record<string, string[]>;
  /** Unit IDs along the active lineage path from each unitId to the Focus unit */
  selectionUnitIds: Record<string, string[]>;
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
  stats: {
    totalPeople: number;
    hasPaternalSide: boolean;
    hasMaternalSide: boolean;
    hasMaternalBranchData: boolean;
    paternalAuntsUnclesCount: number;
    maternalAuntsUnclesCount: number;
    siblingsCount: number;
    totalGrandchildrenCount: number;
  };
}

interface DimSpec {
  isCircle: boolean;
  singleW: number;
  singleH: number;
  gpHalfW: number;
  gpBridgeW: number;
  parentHalfW: number;
  parentBridgeW: number;
  focusSingleW: number;
  focusHalfW: number;
  focusH: number;
  focusBridgeW: number;
  childSpouseStackedH: number;
  childSpouseCircleW: number;
  childSpouseCircleBridgeW: number;
  /** Vertical indented branch dimensions when a Child has 2+ grandchildren */
  gcStackCardW: number;
  gcStackCardH: number;
  gcStackGapY: number;
  gcStackIndentX: number;
  gapX: number;
  groupGapX: number;
  childClusterGapX: number;
  tierGapY: number;
  childToGcGapY: number;
  padX: number;
  padY: number;
}

/**
 * Mode B: Rich Full Profile Card (Thẻ đầy đủ — Balanced & Tighter Proportions)
 * Eliminates dead horizontal gaps via indented vertical Grandchild stacks (├ / └).
 */
const FULL_DIM: DimSpec = {
  isCircle: false,
  singleW: 178,
  singleH: 74,
  gpHalfW: 174,
  gpBridgeW: 30,
  parentHalfW: 178,
  parentBridgeW: 54,
  focusSingleW: 204,
  focusHalfW: 186,
  focusH: 82,
  focusBridgeW: 26,
  childSpouseStackedH: 32,
  childSpouseCircleW: 0,
  childSpouseCircleBridgeW: 0,
  gcStackCardW: 166,
  gcStackCardH: 58,
  gcStackGapY: 10,
  gcStackIndentX: 16,
  gapX: 18,
  groupGapX: 46,
  childClusterGapX: 24,
  tierGapY: 42,
  childToGcGapY: 42,
  padX: 34,
  padY: 30,
};

/**
 * Mode A: Circular Emblem (Icon tròn — Ultra-Compact Mobile & Overview Mode)
 * Uses compact vertical indented mini-list when a Child has 2+ grandchildren so
 * multiple children sit comfortably side-by-side even on phone screens.
 */
const CIRCLE_DIM: DimSpec = {
  isCircle: true,
  singleW: 84,
  singleH: 78,
  gpHalfW: 80,
  gpBridgeW: 24,
  parentHalfW: 84,
  parentBridgeW: 48,
  focusSingleW: 94,
  focusHalfW: 86,
  focusH: 86,
  focusBridgeW: 24,
  childSpouseStackedH: 0,
  childSpouseCircleW: 64,
  childSpouseCircleBridgeW: 16,
  gcStackCardW: 142,
  gcStackCardH: 46,
  gcStackGapY: 8,
  gcStackIndentX: 14,
  gapX: 14,
  groupGapX: 40,
  childClusterGapX: 20,
  tierGapY: 38,
  childToGcGapY: 40,
  padX: 26,
  padY: 26,
};

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/**
 * Builds a clean rounded-elbow orthogonal path from (x1, y1) -> railY -> (x2, y2).
 */
function buildOrthogonalPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  railY: number,
  radius = 7
): string {
  if (Math.abs(x1 - x2) < 0.8) {
    return `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x2)} ${fmt(y2)}`;
  }
  const dy1 = railY - y1;
  const dy2 = y2 - railY;
  const dx = x2 - x1;
  const dirX = dx > 0 ? 1 : -1;
  const dirY1 = dy1 >= 0 ? 1 : -1;
  const dirY2 = dy2 >= 0 ? 1 : -1;
  const r = Math.min(
    radius,
    Math.abs(dx) / 2,
    Math.abs(dy1) / 2,
    Math.abs(dy2) / 2
  );
  if (r < 2) {
    return `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x1)} ${fmt(railY)} L ${fmt(x2)} ${fmt(railY)} L ${fmt(x2)} ${fmt(y2)}`;
  }
  return [
    `M ${fmt(x1)} ${fmt(y1)}`,
    `L ${fmt(x1)} ${fmt(railY - dirY1 * r)}`,
    `Q ${fmt(x1)} ${fmt(railY)} ${fmt(x1 + dirX * r)} ${fmt(railY)}`,
    `L ${fmt(x2 - dirX * r)} ${fmt(railY)}`,
    `Q ${fmt(x2)} ${fmt(railY)} ${fmt(x2)} ${fmt(railY + dirY2 * r)}`,
    `L ${fmt(x2)} ${fmt(y2)}`,
  ].join(' ');
}

/**
 * Builds a clean 1-to-N bracket fan from a parent point (parentX, parentY)
 * down to a shared railY, spanning all targets with individual vertical drops.
 */
function buildBracketFanEdges(
  idPrefix: string,
  parentX: number,
  parentY: number,
  railY: number,
  targets: Array<{ id: string; x: number; y: number; isHighlight?: boolean }>,
  baseKind: Tree5EdgeKind
): Tree5Edge[] {
  if (targets.length === 0) return [];
  const edges: Tree5Edge[] = [];

  if (targets.length === 1) {
    const t = targets[0];
    edges.push({
      id: `${idPrefix}-${t.id}`,
      kind: t.isHighlight ? 'focus_spine' : baseKind,
      pathD: buildOrthogonalPath(parentX, parentY, t.x, t.y, railY),
      isHighlight: Boolean(t.isHighlight),
    });
    return edges;
  }

  edges.push({
    id: `${idPrefix}-stem`,
    kind: baseKind,
    pathD: `M ${fmt(parentX)} ${fmt(parentY)} L ${fmt(parentX)} ${fmt(railY)}`,
    isHighlight: false,
  });

  const allXs = [parentX, ...targets.map((t) => t.x)];
  const minX = Math.min(...allXs);
  const maxX = Math.max(...allXs);
  edges.push({
    id: `${idPrefix}-rail`,
    kind: baseKind,
    pathD: `M ${fmt(minX)} ${fmt(railY)} L ${fmt(maxX)} ${fmt(railY)}`,
    isHighlight: false,
  });

  for (const t of targets) {
    edges.push({
      id: `${idPrefix}-drop-${t.id}`,
      kind: baseKind,
      pathD: `M ${fmt(t.x)} ${fmt(railY)} L ${fmt(t.x)} ${fmt(t.y)}`,
      isHighlight: false,
    });
    if (t.isHighlight) {
      edges.push({
        id: `${idPrefix}-hl-${t.id}`,
        kind: 'focus_spine',
        pathD: buildOrthogonalPath(parentX, parentY, t.x, t.y, railY),
        isHighlight: true,
      });
    }
  }

  return edges;
}

/**
 * Builds crisp indented vertical spine + horizontal ticks (├ / └)
 * from (startX, startY) down to a vertical stack of grandchild cards.
 */
function buildVerticalBranchStackEdges(
  idPrefix: string,
  startX: number,
  startY: number,
  spineX: number,
  cardLeftX: number,
  cardMidYs: number[],
  kind: Tree5EdgeKind
): Tree5Edge[] {
  if (cardMidYs.length === 0) return [];
  const edges: Tree5Edge[] = [];
  const elbowY = startY + 8;
  const lastMidY = cardMidYs[cardMidYs.length - 1];
  const r = 6;

  // 1. Entry from chip bottom -> elbow -> vertical spine down to last grandchild
  const entryPath = buildOrthogonalPath(startX, startY, spineX, elbowY + 6, elbowY, 5);
  edges.push({
    id: `${idPrefix}-entry`,
    kind,
    pathD: entryPath,
    isHighlight: false,
  });

  // 2. Vertical trunk running from elbow down to final curved corner
  const trunkStartY = elbowY + 5;
  const trunkEndY = Math.max(trunkStartY, lastMidY - r);
  edges.push({
    id: `${idPrefix}-trunk`,
    kind,
    pathD: `M ${fmt(spineX)} ${fmt(trunkStartY)} L ${fmt(spineX)} ${fmt(trunkEndY)}`,
    isHighlight: false,
  });

  // 3. Horizontal ticks (├ for upper items, rounded └ for final item)
  cardMidYs.forEach((midY, idx) => {
    const isLast = idx === cardMidYs.length - 1;
    if (isLast) {
      const cornerR = Math.min(r, (cardLeftX - spineX) / 2, Math.max(2, midY - trunkStartY));
      edges.push({
        id: `${idPrefix}-tick-${idx}`,
        kind,
        pathD: [
          `M ${fmt(spineX)} ${fmt(midY - cornerR)}`,
          `Q ${fmt(spineX)} ${fmt(midY)} ${fmt(spineX + cornerR)} ${fmt(midY)}`,
          `L ${fmt(cardLeftX)} ${fmt(midY)}`,
        ].join(' '),
        isHighlight: false,
      });
    } else {
      edges.push({
        id: `${idPrefix}-tick-${idx}`,
        kind,
        pathD: `M ${fmt(spineX)} ${fmt(midY)} L ${fmt(cardLeftX)} ${fmt(midY)}`,
        isHighlight: false,
      });
    }
  });

  return edges;
}

function getPaternalAuntUncleRole(relative: Member, father: Member): string {
  const older = isOlderThan(relative, father);
  if (relative.gender === 'female') return older ? 'Bác gái (Cô)' : 'Cô ruột';
  return older ? 'Bác trai' : 'Chú ruột';
}

function getMaternalAuntUncleRole(relative: Member, mother: Member): string {
  const older = isOlderThan(relative, mother);
  if (relative.gender === 'female') return older ? 'Bác gái (Dì)' : 'Dì ruột';
  return older ? 'Bác trai (Cậu)' : 'Cậu ruột';
}

function getSiblingRole(relative: Member, isOlder: boolean): string {
  if (isOlder) return relative.gender === 'female' ? 'Chị gái' : 'Anh trai';
  return relative.gender === 'female' ? 'Em gái' : 'Em trai';
}

function getSpouseRole(spouse: Member, primary: Member, prefix = ''): string {
  if (prefix) {
    return spouse.gender === 'female' ? `${prefix} dâu` : `${prefix} rể`;
  }
  if (spouse.gender === 'female') return 'Vợ';
  if (spouse.gender === 'male') return 'Chồng';
  return primary.gender === 'male' ? 'Vợ' : 'Chồng';
}

function computeBridgeY(y: number, h: number, isCircle: boolean, isFocus: boolean): number {
  if (isCircle) {
    return y + (isFocus ? 27 : 23);
  }
  return y + h / 2;
}

function computeChildUnitSize(
  spouseCount: number,
  dim: DimSpec
): { w: number; h: number; stacked: boolean } {
  if (spouseCount <= 0) {
    return { w: dim.singleW, h: dim.singleH, stacked: false };
  }
  if (!dim.isCircle) {
    return {
      w: dim.singleW,
      h: dim.singleH + spouseCount * dim.childSpouseStackedH,
      stacked: true,
    };
  }
  return {
    w:
      dim.singleW +
      spouseCount * (dim.childSpouseCircleBridgeW + dim.childSpouseCircleW),
    h: dim.singleH,
    stacked: false,
  };
}

function createStandardUnit(params: {
  id: string;
  tier: Tree5TierLevel;
  kind: Tree5UnitKind;
  side: Tree5Side;
  x: number;
  y: number;
  primaryMember: Member;
  primaryRole: string;
  spouses?: Array<{ member: Member; roleLabel: string; side?: Tree5Side }>;
  dim: DimSpec;
  groupTag?: string;
  customW?: number;
  customH?: number;
  isStackedGrandchild?: boolean;
}): Tree5UnitNode {
  const {
    id,
    tier,
    kind,
    side,
    x,
    y,
    primaryMember,
    primaryRole,
    spouses = [],
    dim,
    groupTag,
    customW,
    customH,
    isStackedGrandchild = false,
  } = params;

  const isFocus = kind === 'focus';
  const isParents = kind === 'parents';
  const isGp = kind === 'paternal_gp' || kind === 'maternal_gp';
  const isChild = kind === 'child';
  const isCouple = spouses.length > 0;

  // Compact vertical stacked grandchild card
  if (isStackedGrandchild && customW && customH) {
    const primary: Tree5PersonSlot = {
      member: primaryMember,
      roleLabel: primaryRole,
      x,
      y,
      w: customW,
      h: customH,
      isPrimary: true,
      isSpouse: false,
      isFocus: false,
      isStackedGrandchild: true,
      side,
    };
    return {
      id,
      tier,
      kind,
      side,
      x,
      y,
      w: customW,
      h: customH,
      primary,
      spouses: [],
      bridges: [],
      isCouple: false,
      showCeremonialFrame: false,
      stackedSpouses: false,
    };
  }

  // Full-mode Child with stacked lightweight spouse footer(s)
  if (isChild && isCouple && !dim.isCircle) {
    const primary: Tree5PersonSlot = {
      member: primaryMember,
      roleLabel: primaryRole,
      x,
      y,
      w: dim.singleW,
      h: dim.singleH,
      isPrimary: true,
      isSpouse: false,
      isFocus: false,
      side,
    };
    const spouseSlots: Tree5PersonSlot[] = spouses.map((sp, idx) => ({
      member: sp.member,
      roleLabel: sp.roleLabel,
      x,
      y: y + dim.singleH + idx * dim.childSpouseStackedH,
      w: dim.singleW,
      h: dim.childSpouseStackedH,
      isPrimary: false,
      isSpouse: true,
      isFocus: false,
      isStackedSpouse: true,
      side: sp.side ?? side,
    }));
    return {
      id,
      tier,
      kind,
      side,
      x,
      y,
      w: dim.singleW,
      h: dim.singleH + spouses.length * dim.childSpouseStackedH,
      primary,
      spouses: spouseSlots,
      bridges: [],
      isCouple: true,
      showCeremonialFrame: false,
      stackedSpouses: true,
      groupTag,
    };
  }

  // Circle-mode Child with compact companion spouse circle(s)
  if (isChild && isCouple && dim.isCircle) {
    const primary: Tree5PersonSlot = {
      member: primaryMember,
      roleLabel: primaryRole,
      x,
      y,
      w: dim.singleW,
      h: dim.singleH,
      isPrimary: true,
      isSpouse: false,
      isFocus: false,
      side,
    };
    const spouseSlots: Tree5PersonSlot[] = [];
    const bridges: Tree5MarriageBridge[] = [];
    let cursorX = x + dim.singleW;
    const bridgeY = computeBridgeY(y, dim.singleH, true, false);
    for (const sp of spouses) {
      const bx1 = cursorX;
      const bx2 = cursorX + dim.childSpouseCircleBridgeW;
      bridges.push({
        x1: bx1,
        y1: bridgeY,
        x2: bx2,
        y2: bridgeY,
        midX: (bx1 + bx2) / 2,
        midY: bridgeY,
        style: 'lightweight',
      });
      spouseSlots.push({
        member: sp.member,
        roleLabel: sp.roleLabel,
        x: bx2,
        y,
        w: dim.childSpouseCircleW,
        h: dim.singleH,
        isPrimary: false,
        isSpouse: true,
        isFocus: false,
        isSecondaryCircle: true,
        side: sp.side ?? side,
      });
      cursorX = bx2 + dim.childSpouseCircleW;
    }
    return {
      id,
      tier,
      kind,
      side,
      x,
      y,
      w: cursorX - x,
      h: dim.singleH,
      primary,
      spouses: spouseSlots,
      bridges,
      isCouple: true,
      showCeremonialFrame: false,
      stackedSpouses: false,
      groupTag,
    };
  }

  // Side-by-side units: Focus, Parents (separated), Grandparents (lightweight), Singles
  const h = isFocus ? dim.focusH : dim.singleH;
  const halfW = isFocus
    ? dim.focusHalfW
    : isParents
      ? dim.parentHalfW
      : isGp
        ? dim.gpHalfW
        : dim.singleW;
  const primaryW = isCouple ? halfW : isFocus ? dim.focusSingleW : dim.singleW;
  const bridgeW = isFocus
    ? dim.focusBridgeW
    : isParents
      ? dim.parentBridgeW
      : dim.gpBridgeW;
  const bridgeStyle: Tree5MarriageBridge['style'] = isFocus
    ? 'ceremonial'
    : isParents
      ? 'parents_split'
      : 'lightweight';

  const primary: Tree5PersonSlot = {
    member: primaryMember,
    roleLabel: primaryRole,
    x,
    y,
    w: primaryW,
    h,
    isPrimary: true,
    isSpouse: false,
    isFocus,
    side,
  };

  const spouseSlots: Tree5PersonSlot[] = [];
  const bridges: Tree5MarriageBridge[] = [];
  let cursorX = x + primaryW;
  const bridgeY = computeBridgeY(y, h, dim.isCircle, isFocus);

  for (const sp of spouses) {
    const bx1 = cursorX;
    const bx2 = cursorX + bridgeW;
    bridges.push({
      x1: bx1,
      y1: bridgeY,
      x2: bx2,
      y2: bridgeY,
      midX: (bx1 + bx2) / 2,
      midY: bridgeY,
      style: bridgeStyle,
    });
    spouseSlots.push({
      member: sp.member,
      roleLabel: sp.roleLabel,
      x: bx2,
      y,
      w: halfW,
      h,
      isPrimary: false,
      isSpouse: true,
      isFocus: false,
      side: sp.side ?? side,
    });
    cursorX = bx2 + halfW;
  }

  return {
    id,
    tier,
    kind,
    side,
    x,
    y,
    w: cursorX - x,
    h,
    primary,
    spouses: spouseSlots,
    bridges,
    isCouple,
    showCeremonialFrame: isFocus && isCouple,
    stackedSpouses: false,
    groupTag,
  };
}

function getDescentAnchor(
  unit: Tree5UnitNode,
  dim: DimSpec
): { x: number; y: number } {
  if (unit.stackedSpouses) {
    return { x: unit.x + unit.w / 2, y: unit.y + unit.h };
  }
  if (unit.bridges.length === 1) {
    const b = unit.bridges[0];
    if (unit.kind === 'parents' || unit.kind === 'paternal_gp' || unit.kind === 'maternal_gp') {
      // Drop straight from the bottom of the centered heart medallion!
      return {
        x: b.midX,
        y: b.midY + (unit.kind === 'parents' ? 9 : 8),
      };
    }
    return { x: b.midX, y: unit.y + unit.h };
  }
  return { x: unit.primary.x + unit.primary.w / 2, y: unit.y + unit.h };
}

function estimateChipWidth(label: string, compact: boolean): number {
  const charW = compact ? 6.1 : 6.4;
  return Math.max(compact ? 56 : 64, Math.round(label.length * charW + 18));
}

/**
 * Pure geometric layout engine for the 5-Generation Bilateral Hourglass Pedigree (v3).
 * Features:
 * - Indented vertical Grandchild stacks (├ / └) under each Child with 2+ grandchildren,
 *   cutting Tier +1/+2 horizontal bloat by ~50% so Children sit harmoniously side-by-side!
 * - Tighter vertical rhythm & zero side tier labels
 * - Separated Cha – Mẹ with centered heart bridge; ceremonial Focus frame (Choice 2A)
 * - Per-branch & per-child interactive +N chips with guaranteed zero AABB overlap
 */
export function computeTree5Layout(
  model: Tree5Model,
  options: Tree5LayoutOptions
): Tree5LayoutResult {
  const dim = options.compact ? CIRCLE_DIM : FULL_DIM;
  const showSpouses = options.showSpouses;
  const showSiblings = options.showSiblings;
  const showMaternalSide = options.showMaternalSide ?? true;
  const showPaternalAU =
    options.showPaternalAuntsUncles ?? options.showAuntsUncles ?? false;
  const showMaternalAU =
    showMaternalSide &&
    (options.showMaternalAuntsUncles ?? options.showAuntsUncles ?? false);
  const globalShowGrandchildren = options.showGrandchildren ?? true;
  const collapsedChildIds = options.collapsedChildIds ?? {};

  const units: Tree5UnitNode[] = [];
  const edges: Tree5Edge[] = [];
  const chips: Tree5BranchChip[] = [];
  const memberToSlot: Record<string, { unit: Tree5UnitNode; slot: Tree5PersonSlot }> = {};
  const selectionPaths: Record<string, string[]> = {};
  const selectionUnitIds: Record<string, string[]> = {};

  const registerUnit = (u: Tree5UnitNode) => {
    units.push(u);
    if (!memberToSlot[u.primary.member.id]) {
      memberToSlot[u.primary.member.id] = { unit: u, slot: u.primary };
    }
    for (const sp of u.spouses) {
      if (!memberToSlot[sp.member.id]) {
        memberToSlot[sp.member.id] = { unit: u, slot: sp };
      }
    }
  };

  const visibleMaternalGp = showMaternalSide ? model.maternalGrandparents : [];
  const visiblePaternalGp = model.paternalGrandparents;
  const hasGrandparents = visiblePaternalGp.length > 0 || visibleMaternalGp.length > 0;
  const hasParents = Boolean(model.father || model.mother);
  const hasChildren = model.children.length > 0;
  const totalGrandchildrenCount = model.children.reduce(
    (sum, c) => sum + c.grandchildren.length,
    0
  );

  const isChildCollapsed = (childId: string): boolean => {
    if (!globalShowGrandchildren) return true;
    return Boolean(collapsedChildIds[childId]);
  };

  const hasVisibleGrandchildren = model.children.some(
    (c) => c.grandchildren.length > 0 && !isChildCollapsed(c.member.id)
  );

  const maxChildH = hasChildren
    ? Math.max(
        ...model.children.map((c) => {
          const spCount = showSpouses ? c.spouses.length : 0;
          return computeChildUnitSize(spCount, dim).h;
        })
      )
    : dim.singleH;

  // Tight, balanced vertical tier Y coordinates
  const tierY: Partial<Record<Tree5TierLevel, number>> = {};
  let cursorY = 0;

  if (hasGrandparents) {
    tierY[-2] = cursorY;
    cursorY += dim.singleH + dim.tierGapY + 2;
  }
  if (hasParents) {
    tierY[-1] = cursorY;
    cursorY += dim.singleH + dim.tierGapY + 2;
  }

  tierY[0] = cursorY;
  cursorY += dim.focusH + dim.tierGapY + 4;

  if (hasChildren) {
    tierY[1] = cursorY;
    cursorY += maxChildH + dim.childToGcGapY;
  }
  if (hasVisibleGrandchildren) {
    tierY[2] = cursorY;
  }

  // ---------------------------------------------------------------------------
  // TIER 0: FOCUS HERO COUPLE + OLDER SIBLINGS (LEFT) + YOUNGER SIBLINGS (RIGHT)
  // ---------------------------------------------------------------------------
  const focusSpouses = showSpouses
    ? model.spouses.map((sp, idx) => ({
        member: sp,
        roleLabel:
          model.spouses.length > 1
            ? `${getSpouseRole(sp, model.focus)} (${idx + 1})`
            : getSpouseRole(sp, model.focus),
        side: 'center' as Tree5Side,
      }))
    : [];

  const focusUnitW =
    focusSpouses.length > 0
      ? dim.focusHalfW * (1 + focusSpouses.length) +
        dim.focusBridgeW * focusSpouses.length
      : dim.focusSingleW;

  const focusUnit = createStandardUnit({
    id: `focus-${model.focus.id}`,
    tier: 0,
    kind: 'focus',
    side: 'center',
    x: -focusUnitW / 2,
    y: tierY[0]!,
    primaryMember: model.focus,
    primaryRole: 'Bản thân',
    spouses: focusSpouses,
    dim,
  });
  registerUnit(focusUnit);

  const focusBloodX = focusUnit.primary.x + focusUnit.primary.w / 2;
  const focusDescent = getDescentAnchor(focusUnit, dim);

  const olderSiblingUnits: Tree5UnitNode[] = [];
  const youngerSiblingUnits: Tree5UnitNode[] = [];
  const totalSiblingsCount =
    model.olderSiblings.length + model.youngerSiblings.length;

  const siblingOffsetY = Math.round((dim.focusH - dim.singleH) / 2);

  if (showSiblings && totalSiblingsCount > 0) {
    let leftCursor = focusUnit.x - (focusUnit.showCeremonialFrame ? dim.gapX + 10 : dim.gapX);
    for (let i = model.olderSiblings.length - 1; i >= 0; i -= 1) {
      const sib = model.olderSiblings[i];
      const sx = leftCursor - dim.singleW;
      const u = createStandardUnit({
        id: `sib-older-${sib.id}`,
        tier: 0,
        kind: 'older_sibling',
        side: 'paternal',
        x: sx,
        y: tierY[0]! + siblingOffsetY,
        primaryMember: sib,
        primaryRole: getSiblingRole(sib, true),
        dim,
      });
      registerUnit(u);
      olderSiblingUnits.unshift(u);
      leftCursor = sx - dim.gapX;
    }

    let rightCursor =
      focusUnit.x +
      focusUnit.w +
      (focusUnit.showCeremonialFrame ? dim.gapX + 10 : dim.gapX);
    for (const sib of model.youngerSiblings) {
      const u = createStandardUnit({
        id: `sib-younger-${sib.id}`,
        tier: 0,
        kind: 'younger_sibling',
        side: 'paternal',
        x: rightCursor,
        y: tierY[0]! + siblingOffsetY,
        primaryMember: sib,
        primaryRole: getSiblingRole(sib, false),
        dim,
      });
      registerUnit(u);
      youngerSiblingUnits.push(u);
      rightCursor += u.w + dim.gapX;
    }
  }

  // Siblings expand/collapse chip on Tier 0
  if (totalSiblingsCount > 0) {
    const chipH = 26;
    const label = showSiblings ? '− ACE' : `+${totalSiblingsCount} ACE`;
    const chipW = estimateChipWidth(label, dim.isCircle);
    const anchorRightX =
      showSiblings && youngerSiblingUnits.length > 0
        ? youngerSiblingUnits[youngerSiblingUnits.length - 1].x +
          youngerSiblingUnits[youngerSiblingUnits.length - 1].w
        : focusUnit.x + focusUnit.w + (focusUnit.showCeremonialFrame ? 8 : 0);
    const chipX = anchorRightX + (dim.isCircle ? 14 : 16);
    const chipY = dim.isCircle
      ? tierY[0]! + 23 - chipH / 2
      : tierY[0]! + (dim.focusH - chipH) / 2;
    const stemY = chipY + chipH / 2;
    chips.push({
      id: 'chip-siblings',
      kind: 'siblings',
      side: 'paternal',
      label,
      count: totalSiblingsCount,
      expanded: showSiblings,
      x: chipX,
      y: chipY,
      w: chipW,
      h: chipH,
      connectorPathD: `M ${fmt(anchorRightX)} ${fmt(stemY)} L ${fmt(chipX)} ${fmt(stemY)}`,
    });
  }

  // ---------------------------------------------------------------------------
  // TIER -1: SEPARATED CHA – MẸ (HEART BRIDGE) + CÔ/BÁC (LEFT) & CẬU/DÌ (RIGHT)
  // ---------------------------------------------------------------------------
  let parentsUnit: Tree5UnitNode | null = null;
  let fatherSlot: Tree5PersonSlot | null = null;
  let motherSlot: Tree5PersonSlot | null = null;
  const paternalAuUnits: Tree5UnitNode[] = [];
  const maternalAuUnits: Tree5UnitNode[] = [];

  if (hasParents) {
    const py = tierY[-1]!;
    if (model.father && model.mother) {
      const pw = dim.parentHalfW * 2 + dim.parentBridgeW;
      const px = focusBloodX - pw / 2;
      parentsUnit = createStandardUnit({
        id: `parents-${model.father.id}-${model.mother.id}`,
        tier: -1,
        kind: 'parents',
        side: 'paternal',
        x: px,
        y: py,
        primaryMember: model.father,
        primaryRole: 'Cha',
        spouses: [{ member: model.mother, roleLabel: 'Mẹ', side: 'maternal' }],
        dim,
      });
      fatherSlot = parentsUnit.primary;
      motherSlot = parentsUnit.spouses[0];
    } else if (model.father) {
      parentsUnit = createStandardUnit({
        id: `parents-${model.father.id}`,
        tier: -1,
        kind: 'parents',
        side: 'paternal',
        x: focusBloodX - dim.singleW / 2,
        y: py,
        primaryMember: model.father,
        primaryRole: 'Cha',
        dim,
      });
      fatherSlot = parentsUnit.primary;
    } else if (model.mother) {
      parentsUnit = createStandardUnit({
        id: `parents-${model.mother.id}`,
        tier: -1,
        kind: 'parents',
        side: 'maternal',
        x: focusBloodX - dim.singleW / 2,
        y: py,
        primaryMember: model.mother,
        primaryRole: 'Mẹ',
        dim,
      });
      motherSlot = parentsUnit.primary;
    }

    if (parentsUnit) {
      registerUnit(parentsUnit);

      if (model.father && model.paternalAuntsUncles.length > 0) {
        let leftEdge = parentsUnit.x;
        if (showPaternalAU) {
          let leftCursor = parentsUnit.x - (dim.gapX + 8);
          for (let i = model.paternalAuntsUncles.length - 1; i >= 0; i -= 1) {
            const au = model.paternalAuntsUncles[i];
            const ax = leftCursor - dim.singleW;
            const u = createStandardUnit({
              id: `pau-${au.id}`,
              tier: -1,
              kind: 'paternal_au',
              side: 'paternal',
              x: ax,
              y: py,
              primaryMember: au,
              primaryRole: getPaternalAuntUncleRole(au, model.father),
              dim,
            });
            registerUnit(u);
            paternalAuUnits.unshift(u);
            leftCursor = ax - dim.gapX;
            leftEdge = ax;
          }
        }
        const chipH = 26;
        const label = showPaternalAU
          ? '− Cô/Bác'
          : `+${model.paternalAuntsUncles.length} Cô/Bác`;
        const chipW = estimateChipWidth(label, dim.isCircle);
        const chipX = leftEdge - (dim.isCircle ? 14 : 16) - chipW;
        const chipY = dim.isCircle
          ? py + 23 - chipH / 2
          : py + (dim.singleH - chipH) / 2;
        const stemY = chipY + chipH / 2;
        chips.push({
          id: 'chip-paternal-au',
          kind: 'paternal_au',
          side: 'paternal',
          label,
          count: model.paternalAuntsUncles.length,
          expanded: showPaternalAU,
          x: chipX,
          y: chipY,
          w: chipW,
          h: chipH,
          connectorPathD: `M ${fmt(chipX + chipW)} ${fmt(stemY)} L ${fmt(leftEdge)} ${fmt(stemY)}`,
        });
      }

      if (showMaternalSide && model.mother && model.maternalAuntsUncles.length > 0) {
        let rightEdge = parentsUnit.x + parentsUnit.w;
        if (showMaternalAU) {
          let rightCursor = rightEdge + (dim.gapX + 8);
          for (const au of model.maternalAuntsUncles) {
            const u = createStandardUnit({
              id: `mau-${au.id}`,
              tier: -1,
              kind: 'maternal_au',
              side: 'maternal',
              x: rightCursor,
              y: py,
              primaryMember: au,
              primaryRole: getMaternalAuntUncleRole(au, model.mother),
              dim,
            });
            registerUnit(u);
            maternalAuUnits.push(u);
            rightEdge = u.x + u.w;
            rightCursor = rightEdge + dim.gapX;
          }
        }
        const chipH = 26;
        const label = showMaternalAU
          ? '− Cậu/Dì'
          : `+${model.maternalAuntsUncles.length} Cậu/Dì`;
        const chipW = estimateChipWidth(label, dim.isCircle);
        const chipX = rightEdge + (dim.isCircle ? 14 : 16);
        const chipY = dim.isCircle
          ? py + 23 - chipH / 2
          : py + (dim.singleH - chipH) / 2;
        const stemY = chipY + chipH / 2;
        chips.push({
          id: 'chip-maternal-au',
          kind: 'maternal_au',
          side: 'maternal',
          label,
          count: model.maternalAuntsUncles.length,
          expanded: showMaternalAU,
          x: chipX,
          y: chipY,
          w: chipW,
          h: chipH,
          connectorPathD: `M ${fmt(rightEdge)} ${fmt(stemY)} L ${fmt(chipX)} ${fmt(stemY)}`,
        });
      }

      const parentsDescent = getDescentAnchor(parentsUnit, dim);
      const parentsBottomForRail = parentsUnit.y + parentsUnit.h;
      const tier0RailY = Math.round(
        parentsBottomForRail + (tierY[0]! - parentsBottomForRail) * 0.48
      );

      const tier0Targets: Array<{
        id: string;
        x: number;
        y: number;
        isHighlight?: boolean;
      }> = [
        ...olderSiblingUnits.map((u) => ({
          id: u.id,
          x: u.primary.x + u.primary.w / 2,
          y: u.primary.y,
        })),
        {
          id: focusUnit.id,
          x: focusBloodX,
          y: focusUnit.primary.y - (focusUnit.showCeremonialFrame ? 6 : 0),
          isHighlight: true,
        },
        ...youngerSiblingUnits.map((u) => ({
          id: u.id,
          x: u.primary.x + u.primary.w / 2,
          y: u.primary.y,
        })),
      ];

      edges.push(
        ...buildBracketFanEdges(
          'edge-parents-t0',
          parentsDescent.x,
          parentsDescent.y,
          tier0RailY,
          tier0Targets,
          model.father ? 'paternal' : 'maternal'
        )
      );

      // Register exact selection highlight paths for Parents & Siblings -> Focus
      const parentsToFocusPath = buildOrthogonalPath(
        parentsDescent.x,
        parentsDescent.y,
        focusBloodX,
        focusUnit.primary.y - (focusUnit.showCeremonialFrame ? 6 : 0),
        tier0RailY
      );
      selectionPaths[parentsUnit.id] = [parentsToFocusPath];
      selectionUnitIds[parentsUnit.id] = [parentsUnit.id, focusUnit.id];

      for (const sibUnit of [...olderSiblingUnits, ...youngerSiblingUnits]) {
        const sibPath = buildOrthogonalPath(
          parentsDescent.x,
          parentsDescent.y,
          sibUnit.primary.x + sibUnit.primary.w / 2,
          sibUnit.primary.y,
          tier0RailY
        );
        selectionPaths[sibUnit.id] = [parentsToFocusPath, sibPath];
        selectionUnitIds[sibUnit.id] = [sibUnit.id, parentsUnit.id, focusUnit.id];
      }
    }
  }

  // ---------------------------------------------------------------------------
  // TIER -2: ÔNG BÀ NỘI (LEFT / PATERNAL) & ÔNG BÀ NGOẠI (RIGHT / MATERNAL)
  // ---------------------------------------------------------------------------
  let paternalGpUnit: Tree5UnitNode | null = null;
  let maternalGpUnit: Tree5UnitNode | null = null;

  if (hasGrandparents) {
    const gy = tierY[-2]!;

    const gpWidth = (gpList: Member[]) => {
      if (gpList.length === 0) return 0;
      return gpList.length >= 2 ? dim.gpHalfW * 2 + dim.gpBridgeW : dim.singleW;
    };

    const patGpW = gpWidth(visiblePaternalGp);
    const matGpW = gpWidth(visibleMaternalGp);

    const fatherCenterX = fatherSlot
      ? fatherSlot.x + fatherSlot.w / 2
      : focusBloodX - dim.groupGapX;
    let patCenterX = fatherCenterX;
    if (paternalAuUnits.length > 0 && fatherSlot) {
      const spanLeft = paternalAuUnits[0].x + paternalAuUnits[0].w / 2;
      patCenterX = (spanLeft + fatherCenterX) / 2;
    }

    const motherCenterX = motherSlot
      ? motherSlot.x + motherSlot.w / 2
      : focusBloodX + dim.groupGapX;
    let matCenterX = motherCenterX;
    if (maternalAuUnits.length > 0 && motherSlot) {
      const lastAu = maternalAuUnits[maternalAuUnits.length - 1];
      const spanRight = lastAu.x + lastAu.w / 2;
      matCenterX = (motherCenterX + spanRight) / 2;
    }

    let patX = patCenterX - patGpW / 2;
    let matX = matCenterX - matGpW / 2;

    if (patGpW > 0 && matGpW > 0) {
      const currentGap = matX - (patX + patGpW);
      if (currentGap < dim.groupGapX) {
        const push = (dim.groupGapX - currentGap) / 2;
        patX -= push;
        matX += push;
      }
    }

    if (visiblePaternalGp.length > 0) {
      const [gp1, gp2] = visiblePaternalGp;
      const role1 = gp1.gender === 'female' ? 'Bà nội' : 'Ông nội';
      const role2 = gp2 ? (gp2.gender === 'female' ? 'Bà nội' : 'Ông nội') : '';
      paternalGpUnit = createStandardUnit({
        id: `pgp-${gp1.id}`,
        tier: -2,
        kind: 'paternal_gp',
        side: 'paternal',
        x: patX,
        y: gy,
        primaryMember: gp1,
        primaryRole: role1,
        spouses: gp2 ? [{ member: gp2, roleLabel: role2, side: 'paternal' }] : [],
        groupTag: 'Bên nội',
        dim,
      });
      registerUnit(paternalGpUnit);
    }

    if (visibleMaternalGp.length > 0) {
      const [gp1, gp2] = visibleMaternalGp;
      const role1 = gp1.gender === 'female' ? 'Bà ngoại' : 'Ông ngoại';
      const role2 = gp2 ? (gp2.gender === 'female' ? 'Bà ngoại' : 'Ông ngoại') : '';
      maternalGpUnit = createStandardUnit({
        id: `mgp-${gp1.id}`,
        tier: -2,
        kind: 'maternal_gp',
        side: 'maternal',
        x: matX,
        y: gy,
        primaryMember: gp1,
        primaryRole: role1,
        spouses: gp2 ? [{ member: gp2, roleLabel: role2, side: 'maternal' }] : [],
        groupTag: 'Bên ngoại',
        dim,
      });
      registerUnit(maternalGpUnit);
    }

    if (paternalGpUnit && fatherSlot) {
      const pgpDescent = getDescentAnchor(paternalGpUnit, dim);
      const pgpBottom = paternalGpUnit.y + paternalGpUnit.h;
      const railY = Math.round(pgpBottom + (tierY[-1]! - pgpBottom) * 0.45);
      const targets = [
        ...paternalAuUnits.map((u) => ({
          id: u.id,
          x: u.primary.x + u.primary.w / 2,
          y: u.primary.y,
        })),
        {
          id: `father-${fatherSlot.member.id}`,
          x: fatherSlot.x + fatherSlot.w / 2,
          y: fatherSlot.y,
          isHighlight: true,
        },
      ];
      edges.push(
        ...buildBracketFanEdges(
          'edge-pgp',
          pgpDescent.x,
          pgpDescent.y,
          railY,
          targets,
          'paternal'
        )
      );

      const pgpToFatherPath = buildOrthogonalPath(
        pgpDescent.x,
        pgpDescent.y,
        fatherSlot.x + fatherSlot.w / 2,
        fatherSlot.y,
        railY
      );
      const parentsBasePaths = parentsUnit ? selectionPaths[parentsUnit.id] ?? [] : [];
      const parentsBaseUnits = parentsUnit ? selectionUnitIds[parentsUnit.id] ?? [focusUnit.id] : [focusUnit.id];

      selectionPaths[paternalGpUnit.id] = [pgpToFatherPath, ...parentsBasePaths];
      selectionUnitIds[paternalGpUnit.id] = [paternalGpUnit.id, ...parentsBaseUnits];

      for (const auUnit of paternalAuUnits) {
        const pgpToAuPath = buildOrthogonalPath(
          pgpDescent.x,
          pgpDescent.y,
          auUnit.primary.x + auUnit.primary.w / 2,
          auUnit.primary.y,
          railY
        );
        selectionPaths[auUnit.id] = [pgpToAuPath, pgpToFatherPath, ...parentsBasePaths];
        selectionUnitIds[auUnit.id] = [auUnit.id, paternalGpUnit.id, ...parentsBaseUnits];
      }
    }

    if (maternalGpUnit && motherSlot) {
      const mgpDescent = getDescentAnchor(maternalGpUnit, dim);
      const mgpBottom = maternalGpUnit.y + maternalGpUnit.h;
      const railY = Math.round(mgpBottom + (tierY[-1]! - mgpBottom) * 0.56);
      const targets = [
        {
          id: `mother-${motherSlot.member.id}`,
          x: motherSlot.x + motherSlot.w / 2,
          y: motherSlot.y,
          isHighlight: false,
        },
        ...maternalAuUnits.map((u) => ({
          id: u.id,
          x: u.primary.x + u.primary.w / 2,
          y: u.primary.y,
        })),
      ];
      edges.push(
        ...buildBracketFanEdges(
          'edge-mgp',
          mgpDescent.x,
          mgpDescent.y,
          railY,
          targets,
          'maternal'
        )
      );

      const mgpToMotherPath = buildOrthogonalPath(
        mgpDescent.x,
        mgpDescent.y,
        motherSlot.x + motherSlot.w / 2,
        motherSlot.y,
        railY
      );
      const parentsBasePaths = parentsUnit ? selectionPaths[parentsUnit.id] ?? [] : [];
      const parentsBaseUnits = parentsUnit ? selectionUnitIds[parentsUnit.id] ?? [focusUnit.id] : [focusUnit.id];

      selectionPaths[maternalGpUnit.id] = [mgpToMotherPath, ...parentsBasePaths];
      selectionUnitIds[maternalGpUnit.id] = [maternalGpUnit.id, ...parentsBaseUnits];

      for (const auUnit of maternalAuUnits) {
        const mgpToAuPath = buildOrthogonalPath(
          mgpDescent.x,
          mgpDescent.y,
          auUnit.primary.x + auUnit.primary.w / 2,
          auUnit.primary.y,
          railY
        );
        selectionPaths[auUnit.id] = [mgpToAuPath, mgpToMotherPath, ...parentsBasePaths];
        selectionUnitIds[auUnit.id] = [auUnit.id, maternalGpUnit.id, ...parentsBaseUnits];
      }
    }
  }

  // ---------------------------------------------------------------------------
  // TIER +1 & TIER +2: COMPACT CHILDREN -> VERTICAL INDENTED GRANDCHILD STACKS (├ / └)
  // ---------------------------------------------------------------------------
  if (hasChildren) {
    const cy = tierY[1]!;
    const gcy = tierY[2];

    const childSpecs = model.children.map((childNode) => {
      const childSpouses = showSpouses
        ? childNode.spouses.map((sp) => ({
            member: sp,
            roleLabel: getSpouseRole(sp, childNode.member, 'Con'),
            side: 'center' as Tree5Side,
          }))
        : [];
      const size = computeChildUnitSize(childSpouses.length, dim);
      const hasGc = childNode.grandchildren.length > 0;
      const collapsed = hasGc && isChildCollapsed(childNode.member.id);
      const visibleGcList = hasGc && !collapsed ? childNode.grandchildren : [];

      // Choice 1A: 2+ grandchildren stack vertically in a compact indented branch (├ / └)!
      // Single grandchild centers cleanly directly below the Child.
      const useVerticalStack = visibleGcList.length >= 2;
      const gcBlockW =
        visibleGcList.length === 0
          ? 0
          : useVerticalStack
            ? dim.gcStackIndentX + dim.gcStackCardW
            : dim.singleW;

      const chipLabel = collapsed
        ? `+${childNode.grandchildren.length} cháu`
        : '−';
      const chipW = hasGc
        ? collapsed
          ? estimateChipWidth(chipLabel, dim.isCircle)
          : 24
        : 0;

      const clusterW = Math.max(size.w, gcBlockW, chipW + 8);
      return {
        childNode,
        childSpouses,
        childUnitW: size.w,
        childUnitH: size.h,
        hasGc,
        collapsed,
        visibleGcList,
        useVerticalStack,
        gcBlockW,
        chipLabel,
        chipW,
        clusterW,
      };
    });

    const totalChildrenRowW =
      childSpecs.reduce((sum, s) => sum + s.clusterW, 0) +
      Math.max(0, childSpecs.length - 1) * dim.childClusterGapX;

    let cursorX = focusDescent.x - totalChildrenRowW / 2;
    const childTargets: Array<{ id: string; x: number; y: number; isHighlight?: boolean }> =
      [];

    const focusBottomY =
      focusUnit.y + focusUnit.h + (focusUnit.showCeremonialFrame ? 7 : 0);
    const childRailY = Math.round(focusBottomY + (cy - focusBottomY) * 0.5);

    for (const spec of childSpecs) {
      const clusterCenterX = cursorX + spec.clusterW / 2;
      const childX = clusterCenterX - spec.childUnitW / 2;

      const childRole =
        spec.childNode.member.gender === 'female' ? 'Con gái' : 'Con trai';
      const childUnit = createStandardUnit({
        id: `child-${spec.childNode.member.id}`,
        tier: 1,
        kind: 'child',
        side: 'paternal',
        x: childX,
        y: cy,
        primaryMember: spec.childNode.member,
        primaryRole: childRole,
        spouses: spec.childSpouses,
        dim,
      });
      registerUnit(childUnit);

      const childTopX = childUnit.primary.x + childUnit.primary.w / 2;
      const childTopY = childUnit.primary.y;
      childTargets.push({
        id: childUnit.id,
        x: childTopX,
        y: childTopY,
        isHighlight: true,
      });

      const focusToChildPath = buildOrthogonalPath(
        focusDescent.x,
        focusBottomY,
        childTopX,
        childTopY,
        childRailY
      );
      selectionPaths[childUnit.id] = [focusToChildPath];
      selectionUnitIds[childUnit.id] = [focusUnit.id, childUnit.id];

      const childDescent = getDescentAnchor(childUnit, dim);
      const childSide: Tree5Side =
        spec.childNode.member.gender === 'female' ? 'maternal' : 'paternal';
      const gcEdgeKind: Tree5EdgeKind =
        spec.childNode.member.gender === 'female' ? 'maternal' : 'descendant';

      if (spec.hasGc) {
        const chipH = 22;
        const chipX = childDescent.x - spec.chipW / 2;
        const chipY = childUnit.y + childUnit.h + 7;
        const chipConnectorPath = `M ${fmt(childDescent.x)} ${fmt(childUnit.y + childUnit.h)} L ${fmt(childDescent.x)} ${fmt(chipY)}`;
        chips.push({
          id: `chip-gc-${spec.childNode.member.id}`,
          kind: 'child_grandchildren',
          side: childSide,
          label: spec.chipLabel,
          count: spec.childNode.grandchildren.length,
          expanded: !spec.collapsed,
          x: chipX,
          y: chipY,
          w: spec.chipW,
          h: chipH,
          childMemberId: spec.childNode.member.id,
          connectorPathD: chipConnectorPath,
        });

        if (gcy !== undefined && spec.visibleGcList.length > 0) {
          const gcBaseRole =
            spec.childNode.member.gender === 'female' ? 'Cháu ngoại' : 'Cháu nội';
          const stemStartY = chipY + chipH;

          if (spec.useVerticalStack) {
            // Compact vertical indented branch stack (├ / └) directly below this Child!
            const blockLeft = clusterCenterX - spec.gcBlockW / 2;
            const spineX = blockLeft + 4;
            const cardLeftX = blockLeft + dim.gcStackIndentX;
            const stackStartY = Math.max(gcy, stemStartY + 14);
            const cardMidYs: number[] = [];

            spec.visibleGcList.forEach((gc, idx) => {
              const cardY =
                stackStartY + idx * (dim.gcStackCardH + dim.gcStackGapY);
              const gcUnit = createStandardUnit({
                id: `gc-${gc.id}`,
                tier: 2,
                kind: 'grandchild',
                side: childSide,
                x: cardLeftX,
                y: cardY,
                primaryMember: gc,
                primaryRole: gcBaseRole,
                dim,
                customW: dim.gcStackCardW,
                customH: dim.gcStackCardH,
                isStackedGrandchild: true,
              });
              registerUnit(gcUnit);
              const midY = cardY + dim.gcStackCardH / 2;
              cardMidYs.push(midY);

              // Continuous highlight path from Focus -> Child -> Chip -> Vertical Spine -> this Grandchild!
              const elbowY = stemStartY + 8;
              const entryPath = buildOrthogonalPath(
                childDescent.x,
                stemStartY,
                spineX,
                elbowY + 6,
                elbowY,
                5
              );
              const cornerR = Math.min(
                6,
                (cardLeftX - spineX) / 2,
                Math.max(2, midY - (elbowY + 5))
              );
              const spineToCardPath = [
                `M ${fmt(spineX)} ${fmt(elbowY + 5)}`,
                `L ${fmt(spineX)} ${fmt(midY - cornerR)}`,
                `Q ${fmt(spineX)} ${fmt(midY)} ${fmt(spineX + cornerR)} ${fmt(midY)}`,
                `L ${fmt(cardLeftX)} ${fmt(midY)}`,
              ].join(' ');
              selectionPaths[gcUnit.id] = [
                focusToChildPath,
                chipConnectorPath,
                entryPath,
                spineToCardPath,
              ];
              selectionUnitIds[gcUnit.id] = [focusUnit.id, childUnit.id, gcUnit.id];
            });

            edges.push(
              ...buildVerticalBranchStackEdges(
                `edge-gc-stack-${spec.childNode.member.id}`,
                childDescent.x,
                stemStartY,
                spineX,
                cardLeftX,
                cardMidYs,
                gcEdgeKind
              )
            );
          } else {
            // Single grandchild: clean centered straight vertical drop!
            const gc = spec.visibleGcList[0];
            const gcX = clusterCenterX - dim.singleW / 2;
            const gcY = Math.max(gcy, stemStartY + 12);
            const gcUnit = createStandardUnit({
              id: `gc-${gc.id}`,
              tier: 2,
              kind: 'grandchild',
              side: childSide,
              x: gcX,
              y: gcY,
              primaryMember: gc,
              primaryRole: gcBaseRole,
              dim,
            });
            registerUnit(gcUnit);
            const railY = Math.round(stemStartY + (gcY - stemStartY) * 0.5);
            const gcSinglePath = buildOrthogonalPath(
              childDescent.x,
              stemStartY,
              gcUnit.primary.x + gcUnit.primary.w / 2,
              gcUnit.primary.y,
              railY
            );
            edges.push(
              ...buildBracketFanEdges(
                `edge-gc-${spec.childNode.member.id}`,
                childDescent.x,
                stemStartY,
                railY,
                [
                  {
                    id: gcUnit.id,
                    x: gcUnit.primary.x + gcUnit.primary.w / 2,
                    y: gcUnit.primary.y,
                  },
                ],
                gcEdgeKind
              )
            );
            selectionPaths[gcUnit.id] = [
              focusToChildPath,
              chipConnectorPath,
              gcSinglePath,
            ];
            selectionUnitIds[gcUnit.id] = [focusUnit.id, childUnit.id, gcUnit.id];
          }
        }
      }

      cursorX += spec.clusterW + dim.childClusterGapX;
    }

    // Edge: Focus -> Children
    edges.push(
      ...buildBracketFanEdges(
        'edge-focus-children',
        focusDescent.x,
        focusBottomY,
        childRailY,
        childTargets,
        'descendant'
      )
    );
  }

  // ---------------------------------------------------------------------------
  // CLEAN SYMMETRICAL BOUNDING BOX (NO SIDE TIER MARGIN!)
  // ---------------------------------------------------------------------------
  let rawMinX = Infinity;
  let rawMinY = Infinity;
  let rawMaxX = -Infinity;
  let rawMaxY = -Infinity;

  const includeBox = (x: number, y: number, w: number, h: number) => {
    if (x < rawMinX) rawMinX = x;
    if (y < rawMinY) rawMinY = y;
    if (x + w > rawMaxX) rawMaxX = x + w;
    if (y + h > rawMaxY) rawMaxY = y + h;
  };

  for (const u of units) {
    const pad = u.showCeremonialFrame ? 9 : 0;
    includeBox(u.x - pad, u.y - pad, u.w + pad * 2, u.h + pad * 2);
  }
  for (const ch of chips) {
    includeBox(ch.x, ch.y, ch.w, ch.h);
  }

  if (!Number.isFinite(rawMinX)) {
    rawMinX = -200;
    rawMaxX = 200;
    rawMinY = 0;
    rawMaxY = 200;
  }

  const minX = rawMinX - dim.padX;
  const maxX = rawMaxX + dim.padX;
  const minY = rawMinY - dim.padY - (hasGrandparents ? 16 : 0);
  const maxY = rawMaxY + dim.padY;

  selectionPaths[focusUnit.id] = [];
  selectionUnitIds[focusUnit.id] = [focusUnit.id];

  return {
    units,
    edges,
    chips,
    tiers: [],
    memberToSlot,
    focusUnitId: focusUnit.id,
    focusCenter: {
      x: focusUnit.x + focusUnit.w / 2,
      y: focusUnit.y + focusUnit.h / 2,
    },
    selectionPaths,
    selectionUnitIds,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
    stats: {
      totalPeople: Object.keys(memberToSlot).length,
      hasPaternalSide: Boolean(
        model.paternalGrandparents.length > 0 || model.father
      ),
      hasMaternalSide: Boolean(
        visibleMaternalGp.length > 0 || model.mother
      ),
      hasMaternalBranchData: Boolean(
        model.maternalGrandparents.length > 0 ||
          model.maternalAuntsUncles.length > 0
      ),
      paternalAuntsUnclesCount: model.paternalAuntsUncles.length,
      maternalAuntsUnclesCount: model.maternalAuntsUncles.length,
      siblingsCount: totalSiblingsCount,
      totalGrandchildrenCount,
    },
  };
}
