import type { LineageInfo, Member, Tree5Model } from '../types/genealogy';
import { getHalfSiblingTag, isOlderThan, toCircledNumber } from './genealogy';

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
  /** True when this spouse relationship is marked as divorced */
  isDivorced?: boolean;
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
  /** The spouse member ID connected by this bridge (used for split child descent) */
  spouseId?: string;
  /** True when this marriage is divorced — renders neutral dashed line + slash icon instead of heart */
  isDivorced?: boolean;
  /** True when separating 3+ adjacent spouses so no heart is drawn between two spouses */
  isSeparatorOnly?: boolean;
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
  /** True for Circle-mode child couples enclosed in a delicate soft capsule (distinguishing couples from siblings) */
  showCoupleCapsule?: boolean;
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
  singleW: 82,
  singleH: 78,
  gpHalfW: 76,
  gpBridgeW: 18,
  parentHalfW: 82,
  parentBridgeW: 44,
  focusSingleW: 94,
  focusHalfW: 82,
  focusH: 86,
  focusBridgeW: 20,
  childSpouseStackedH: 0,
  childSpouseCircleW: 64,
  childSpouseCircleBridgeW: 4,
  gcStackCardW: 142,
  gcStackCardH: 46,
  gcStackGapY: 8,
  gcStackIndentX: 16,
  gapX: 14,
  groupGapX: 40,
  childClusterGapX: 20,
  tierGapY: 38,
  childToGcGapY: 44,
  padX: 26,
  padY: 26,
};

const CIRCLE_COUPLE_CAPSULE_PAD_X = 6;
const CIRCLE_CHILD_PRIMARY_W = 68;
const CIRCLE_CHILD_COUPLE_H = 80;

function getCircleAvatarRadius(slot: Pick<Tree5PersonSlot, 'isFocus' | 'isSecondaryCircle'>): number {
  if (slot.isFocus) return 22;
  if (slot.isSecondaryCircle) return 16;
  return 19;
}

function getCircleAvatarCenterY(y: number, isFocusUnit: boolean): number {
  return y + (isFocusUnit ? 27 : 23);
}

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
 * Builds ONE continuous smooth vector path from (startX, startY) -> elbowY -> vertical spineX ->
 * rounded corner directly into (cardLeftX, targetMidY). Eliminates corner kinks and subpixel seams.
 */
function buildGrandchildSpinePath(
  startX: number,
  startY: number,
  spineX: number,
  cardLeftX: number,
  targetMidY: number,
  elbowY: number
): string {
  const dx = spineX - startX;
  const dirX = dx >= 0 ? 1 : -1;
  const dy1 = elbowY - startY;
  const dy2 = targetMidY - elbowY;
  const r1 = Math.min(7, Math.abs(dx) / 2, Math.max(0, dy1 - 0.5));
  const r2 = Math.min(7, Math.abs(dx) / 2, Math.max(0, dy2 / 2));
  const r3 = Math.min(7, Math.max(0, (cardLeftX - spineX) * 0.72), Math.max(0, dy2 / 2));

  if (Math.abs(dx) < 1) {
    return [
      `M ${fmt(spineX)} ${fmt(startY)}`,
      `L ${fmt(spineX)} ${fmt(targetMidY - r3)}`,
      `Q ${fmt(spineX)} ${fmt(targetMidY)} ${fmt(spineX + r3)} ${fmt(targetMidY)}`,
      `L ${fmt(cardLeftX)} ${fmt(targetMidY)}`,
    ].join(' ');
  }

  return [
    `M ${fmt(startX)} ${fmt(startY)}`,
    `L ${fmt(startX)} ${fmt(elbowY - r1)}`,
    `Q ${fmt(startX)} ${fmt(elbowY)} ${fmt(startX + dirX * r1)} ${fmt(elbowY)}`,
    `L ${fmt(spineX - dirX * r2)} ${fmt(elbowY)}`,
    `Q ${fmt(spineX)} ${fmt(elbowY)} ${fmt(spineX)} ${fmt(elbowY + r2)}`,
    `L ${fmt(spineX)} ${fmt(targetMidY - r3)}`,
    `Q ${fmt(spineX)} ${fmt(targetMidY)} ${fmt(spineX + r3)} ${fmt(targetMidY)}`,
    `L ${fmt(cardLeftX)} ${fmt(targetMidY)}`,
  ].join(' ');
}

/**
 * Builds a single seamless outer spine from chip bottom all the way to the last grandchild,
 * plus smoothly curved branch offshoots for every upper grandchild (zero broken joints!).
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
  const elbowY = startY + 10;
  const lastMidY = cardMidYs[cardMidYs.length - 1];

  // 1. One continuous outer spine from chip bottom -> smooth turn -> vertical spine -> last card
  edges.push({
    id: `${idPrefix}-spine`,
    kind,
    pathD: buildGrandchildSpinePath(startX, startY, spineX, cardLeftX, lastMidY, elbowY),
    isHighlight: false,
  });

  // 2. Smooth curved branch offshoots for upper grandchildren (idx < last)
  const branchR = Math.min(6, Math.max(2, (cardLeftX - spineX) * 0.65));
  for (let idx = 0; idx < cardMidYs.length - 1; idx += 1) {
    const midY = cardMidYs[idx];
    const startBranchY = Math.max(elbowY + 6, midY - branchR);
    const effR = Math.max(0, midY - startBranchY);
    edges.push({
      id: `${idPrefix}-tick-${idx}`,
      kind,
      pathD:
        effR >= 2
          ? [
              `M ${fmt(spineX)} ${fmt(midY - effR)}`,
              `Q ${fmt(spineX)} ${fmt(midY)} ${fmt(spineX + effR)} ${fmt(midY)}`,
              `L ${fmt(cardLeftX)} ${fmt(midY)}`,
            ].join(' ')
          : `M ${fmt(spineX)} ${fmt(midY)} L ${fmt(cardLeftX)} ${fmt(midY)}`,
      isHighlight: false,
    });
  }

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

function shortGivenName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName.trim();
  return parts.slice(-2).join(' ');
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
      CIRCLE_COUPLE_CAPSULE_PAD_X * 2 +
      CIRCLE_CHILD_PRIMARY_W +
      spouseCount * (dim.childSpouseCircleBridgeW + dim.childSpouseCircleW),
    h: CIRCLE_CHILD_COUPLE_H,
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
  spouses?: Array<{
    member: Member;
    roleLabel: string;
    side?: Tree5Side;
    isDivorced?: boolean;
  }>;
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
      isDivorced: sp.isDivorced,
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

  // Circle-mode Child with compact companion spouse circle(s) enclosed in a delicate soft capsule
  if (isChild && isCouple && dim.isCircle) {
    const primary: Tree5PersonSlot = {
      member: primaryMember,
      roleLabel: primaryRole,
      x: x + CIRCLE_COUPLE_CAPSULE_PAD_X,
      y,
      w: CIRCLE_CHILD_PRIMARY_W,
      h: CIRCLE_CHILD_COUPLE_H,
      isPrimary: true,
      isSpouse: false,
      isFocus: false,
      side,
    };
    const spouseSlots: Tree5PersonSlot[] = [];
    const bridges: Tree5MarriageBridge[] = [];
    let prevSlot = primary;
    let cursorX = primary.x + primary.w;
    const bridgeY = getCircleAvatarCenterY(y, false);
    spouses.forEach((sp, spIdx) => {
      const spX = cursorX + dim.childSpouseCircleBridgeW;
      const spSlot: Tree5PersonSlot = {
        member: sp.member,
        roleLabel: sp.roleLabel,
        x: spX,
        y,
        w: dim.childSpouseCircleW,
        h: CIRCLE_CHILD_COUPLE_H,
        isPrimary: false,
        isSpouse: true,
        isFocus: false,
        isSecondaryCircle: true,
        isDivorced: sp.isDivorced,
        side: sp.side ?? side,
      };
      // Rim-to-rim marriage bridge touching BOTH avatar circles cleanly (zero floating air!)
      const rimX1 = prevSlot.x + prevSlot.w / 2 + getCircleAvatarRadius(prevSlot) - 0.5;
      const rimX2 = spSlot.x + spSlot.w / 2 - getCircleAvatarRadius(spSlot) + 0.5;
      bridges.push({
        x1: rimX1,
        y1: bridgeY,
        x2: rimX2,
        y2: bridgeY,
        midX: (rimX1 + rimX2) / 2,
        midY: bridgeY,
        style: 'lightweight',
        spouseId: sp.member.id,
        isDivorced: sp.isDivorced,
        isSeparatorOnly: spIdx > 0,
      });
      spouseSlots.push(spSlot);
      prevSlot = spSlot;
      cursorX = spX + dim.childSpouseCircleW;
    });
    const totalW = cursorX - x + CIRCLE_COUPLE_CAPSULE_PAD_X;
    return {
      id,
      tier,
      kind,
      side,
      x,
      y,
      w: totalW,
      h: CIRCLE_CHILD_COUPLE_H,
      primary,
      spouses: spouseSlots,
      bridges,
      isCouple: true,
      showCeremonialFrame: false,
      showCoupleCapsule: true,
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
  const bridgeY = computeBridgeY(y, h, dim.isCircle, isFocus);

  // Special Focus Dual-Spouse Centered Layout: [Spouse 1] —♥— [Focus] —♥— [Spouse 2]
  // Eliminates wife-to-wife hearts and enables direct split child descent from each marriage bridge!
  if (isFocus && spouses.length === 2) {
    const [spLeft, spRight] = spouses;
    const spLeftSlot: Tree5PersonSlot = {
      member: spLeft.member,
      roleLabel: spLeft.roleLabel,
      x,
      y,
      w: halfW,
      h,
      isPrimary: false,
      isSpouse: true,
      isFocus: false,
      isDivorced: spLeft.isDivorced,
      side: spLeft.side ?? side,
    };
    const primaryX = x + halfW + bridgeW;
    const primary: Tree5PersonSlot = {
      member: primaryMember,
      roleLabel: primaryRole,
      x: primaryX,
      y,
      w: halfW,
      h,
      isPrimary: true,
      isSpouse: false,
      isFocus: true,
      side,
    };
    const spRightX = primaryX + halfW + bridgeW;
    const spRightSlot: Tree5PersonSlot = {
      member: spRight.member,
      roleLabel: spRight.roleLabel,
      x: spRightX,
      y,
      w: halfW,
      h,
      isPrimary: false,
      isSpouse: true,
      isFocus: false,
      isDivorced: spRight.isDivorced,
      side: spRight.side ?? side,
    };

    const leftLineX1 = dim.isCircle
      ? spLeftSlot.x + spLeftSlot.w / 2 + getCircleAvatarRadius(spLeftSlot) - 0.5
      : x + halfW;
    const leftLineX2 = dim.isCircle
      ? primary.x + primary.w / 2 - getCircleAvatarRadius(primary) + 0.5
      : primaryX;

    const rightLineX1 = dim.isCircle
      ? primary.x + primary.w / 2 + getCircleAvatarRadius(primary) - 0.5
      : primaryX + halfW;
    const rightLineX2 = dim.isCircle
      ? spRightSlot.x + spRightSlot.w / 2 - getCircleAvatarRadius(spRightSlot) + 0.5
      : spRightX;

    const bridges: Tree5MarriageBridge[] = [
      {
        x1: leftLineX1,
        y1: bridgeY,
        x2: leftLineX2,
        y2: bridgeY,
        midX: (leftLineX1 + leftLineX2) / 2,
        midY: bridgeY,
        style: bridgeStyle,
        spouseId: spLeft.member.id,
        isDivorced: spLeft.isDivorced,
      },
      {
        x1: rightLineX1,
        y1: bridgeY,
        x2: rightLineX2,
        y2: bridgeY,
        midX: (rightLineX1 + rightLineX2) / 2,
        midY: bridgeY,
        style: bridgeStyle,
        spouseId: spRight.member.id,
        isDivorced: spRight.isDivorced,
      },
    ];

    return {
      id,
      tier,
      kind,
      side,
      x,
      y,
      w: spRightX + halfW - x,
      h,
      primary,
      spouses: [spLeftSlot, spRightSlot],
      bridges,
      isCouple: true,
      showCeremonialFrame: true,
      showCoupleCapsule: false,
      stackedSpouses: false,
      groupTag,
    };
  }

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
  let prevSlot = primary;
  let cursorX = x + primaryW;

  spouses.forEach((sp, spIdx) => {
    const bx1 = cursorX;
    const bx2 = cursorX + bridgeW;
    const spSlot: Tree5PersonSlot = {
      member: sp.member,
      roleLabel: sp.roleLabel,
      x: bx2,
      y,
      w: halfW,
      h,
      isPrimary: false,
      isSpouse: true,
      isFocus: false,
      isDivorced: sp.isDivorced,
      side: sp.side ?? side,
    };
    // In Circle mode, extend marriage bridge flush to both avatar circle rims (zero floating dashes!)
    const lineX1 = dim.isCircle
      ? prevSlot.x + prevSlot.w / 2 + getCircleAvatarRadius(prevSlot) - 0.5
      : bx1;
    const lineX2 = dim.isCircle
      ? spSlot.x + spSlot.w / 2 - getCircleAvatarRadius(spSlot) + 0.5
      : bx2;
    bridges.push({
      x1: lineX1,
      y1: bridgeY,
      x2: lineX2,
      y2: bridgeY,
      midX: (lineX1 + lineX2) / 2,
      midY: bridgeY,
      style: bridgeStyle,
      spouseId: sp.member.id,
      isDivorced: sp.isDivorced,
      isSeparatorOnly: spIdx > 0,
    });
    spouseSlots.push(spSlot);
    prevSlot = spSlot;
    cursorX = bx2 + halfW;
  });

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
    showCoupleCapsule: false,
    stackedSpouses: false,
    groupTag,
  };
}

function getSlotTopAnchorY(slot: Tree5PersonSlot, dim: DimSpec, isFocusUnit = false): number {
  if (!dim.isCircle || slot.isStackedGrandchild) {
    return slot.y;
  }
  const cy = getCircleAvatarCenterY(slot.y, isFocusUnit || slot.isFocus);
  const r = getCircleAvatarRadius(slot);
  return cy - r + 0.8;
}

function getUnitTopAnchorY(unit: Tree5UnitNode, dim: DimSpec): number {
  if (unit.showCeremonialFrame) {
    return unit.y - 7;
  }
  if (unit.showCoupleCapsule) {
    return unit.y;
  }
  return getSlotTopAnchorY(unit.primary, dim, unit.kind === 'focus');
}

function getDescentAnchor(
  unit: Tree5UnitNode,
  _dim: DimSpec
): { x: number; y: number } {
  if (unit.stackedSpouses || unit.showCoupleCapsule) {
    return { x: unit.x + unit.w / 2, y: unit.y + unit.h };
  }
  if (unit.bridges.length === 1) {
    const b = unit.bridges[0];
    if (unit.kind === 'parents' || unit.kind === 'paternal_gp' || unit.kind === 'maternal_gp') {
      // Anchor slightly behind the centered heart medallion so there is zero hairline gap at any zoom
      return {
        x: b.midX,
        y: b.midY + 4,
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
  const normalizedFocusSpouses: Array<{
    spouse: Member;
    isDivorced: boolean;
    displayIndex: number;
    roleShortLabel: string;
  }> =
    model.spouseEntries && model.spouseEntries.length > 0
      ? model.spouseEntries
      : model.spouses.map((sp, idx) => ({
          spouse: sp,
          isDivorced: false,
          displayIndex: idx + 1,
          roleShortLabel: getSpouseRole(sp, model.focus),
        }));

  const focusSpouses = showSpouses
    ? normalizedFocusSpouses.map((entry) => {
        const baseRole = entry.roleShortLabel || getSpouseRole(entry.spouse, model.focus);
        let roleLabel = baseRole;
        if (normalizedFocusSpouses.length > 1) {
          roleLabel = `${toCircledNumber(entry.displayIndex)} ${baseRole}`;
        }
        if (entry.isDivorced && !roleLabel.includes('Ly hôn')) {
          roleLabel = `${roleLabel} · Ly hôn`;
        }
        return {
          member: entry.spouse,
          roleLabel,
          side: 'center' as Tree5Side,
          isDivorced: entry.isDivorced,
          displayIndex: entry.displayIndex,
        };
      })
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
      const halfTag = getHalfSiblingTag(model.focus, sib);
      const baseSibRole = getSiblingRole(sib, true);
      const sibRole = halfTag
        ? dim.isCircle
          ? `${sib.gender === 'female' ? 'Chị' : 'Anh'} · ${halfTag}`
          : `${baseSibRole} · ${halfTag}`
        : baseSibRole;
      const u = createStandardUnit({
        id: `sib-older-${sib.id}`,
        tier: 0,
        kind: 'older_sibling',
        side: 'paternal',
        x: sx,
        y: tierY[0]! + siblingOffsetY,
        primaryMember: sib,
        primaryRole: sibRole,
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
      const halfTag = getHalfSiblingTag(model.focus, sib);
      const baseSibRole = getSiblingRole(sib, false);
      const sibRole = halfTag
        ? dim.isCircle
          ? `Em · ${halfTag}`
          : `${baseSibRole} · ${halfTag}`
        : baseSibRole;
      const u = createStandardUnit({
        id: `sib-younger-${sib.id}`,
        tier: 0,
        kind: 'younger_sibling',
        side: 'paternal',
        x: rightCursor,
        y: tierY[0]! + siblingOffsetY,
        primaryMember: sib,
        primaryRole: sibRole,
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
    const lastYounger =
      showSiblings && youngerSiblingUnits.length > 0
        ? youngerSiblingUnits[youngerSiblingUnits.length - 1]
        : null;
    const anchorRightX = lastYounger
      ? lastYounger.x + lastYounger.w
      : focusUnit.x + focusUnit.w + (focusUnit.showCeremonialFrame ? 7 : 0);
    const chipX = anchorRightX + (dim.isCircle ? 12 : 16);
    const chipY = dim.isCircle
      ? (lastYounger ? lastYounger.y + 23 : tierY[0]! + 27) - chipH / 2
      : tierY[0]! + (dim.focusH - chipH) / 2;
    const stemY = chipY + chipH / 2;
    // In Circle mode, extend dashed stem flush to the circle rim (or ceremonial frame edge)
    const connectorStartX = !dim.isCircle
      ? anchorRightX
      : lastYounger
        ? lastYounger.primary.x + lastYounger.primary.w / 2 + getCircleAvatarRadius(lastYounger.primary)
        : focusUnit.showCeremonialFrame
          ? focusUnit.x + focusUnit.w + 7
          : focusUnit.primary.x + focusUnit.primary.w / 2 + getCircleAvatarRadius(focusUnit.primary);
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
      connectorPathD: `M ${fmt(connectorStartX)} ${fmt(stemY)} L ${fmt(chipX)} ${fmt(stemY)}`,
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
        spouses: [
          {
            member: model.mother,
            roleLabel: model.parentsDivorced ? 'Mẹ · Ly hôn' : 'Mẹ',
            side: 'maternal',
            isDivorced: Boolean(model.parentsDivorced),
          },
        ],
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
        const chipX = leftEdge - (dim.isCircle ? 12 : 16) - chipW;
        const chipY = dim.isCircle
          ? py + 23 - chipH / 2
          : py + (dim.singleH - chipH) / 2;
        const stemY = chipY + chipH / 2;
        const leftMostSlot =
          paternalAuUnits.length > 0 ? paternalAuUnits[0].primary : parentsUnit.primary;
        const connectorEndX = dim.isCircle
          ? leftMostSlot.x + leftMostSlot.w / 2 - getCircleAvatarRadius(leftMostSlot)
          : leftEdge;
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
          connectorPathD: `M ${fmt(chipX + chipW)} ${fmt(stemY)} L ${fmt(connectorEndX)} ${fmt(stemY)}`,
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
        const chipX = rightEdge + (dim.isCircle ? 12 : 16);
        const chipY = dim.isCircle
          ? py + 23 - chipH / 2
          : py + (dim.singleH - chipH) / 2;
        const stemY = chipY + chipH / 2;
        const rightMostSlot =
          maternalAuUnits.length > 0
            ? maternalAuUnits[maternalAuUnits.length - 1].primary
            : motherSlot ?? parentsUnit.primary;
        const connectorStartX = dim.isCircle
          ? rightMostSlot.x + rightMostSlot.w / 2 + getCircleAvatarRadius(rightMostSlot)
          : rightEdge;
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
          connectorPathD: `M ${fmt(connectorStartX)} ${fmt(stemY)} L ${fmt(chipX)} ${fmt(stemY)}`,
        });
      }

      const parentsDescent = getDescentAnchor(parentsUnit, dim);
      const parentsBottomForRail = parentsUnit.y + parentsUnit.h;
      const tier0RailY = Math.round(
        parentsBottomForRail + (tierY[0]! - parentsBottomForRail) * 0.48
      );
      const focusTopY = getUnitTopAnchorY(focusUnit, dim);

      const tier0Targets: Array<{
        id: string;
        x: number;
        y: number;
        isHighlight?: boolean;
      }> = [
        ...olderSiblingUnits.map((u) => ({
          id: u.id,
          x: u.primary.x + u.primary.w / 2,
          y: getUnitTopAnchorY(u, dim),
        })),
        {
          id: focusUnit.id,
          x: focusBloodX,
          y: focusTopY,
          isHighlight: true,
        },
        ...youngerSiblingUnits.map((u) => ({
          id: u.id,
          x: u.primary.x + u.primary.w / 2,
          y: getUnitTopAnchorY(u, dim),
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
        focusTopY,
        tier0RailY
      );
      selectionPaths[parentsUnit.id] = [parentsToFocusPath];
      selectionUnitIds[parentsUnit.id] = [parentsUnit.id, focusUnit.id];

      for (const sibUnit of [...olderSiblingUnits, ...youngerSiblingUnits]) {
        const sibPath = buildOrthogonalPath(
          parentsDescent.x,
          parentsDescent.y,
          sibUnit.primary.x + sibUnit.primary.w / 2,
          getUnitTopAnchorY(sibUnit, dim),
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
      const baseRole2 = gp2 ? (gp2.gender === 'female' ? 'Bà nội' : 'Ông nội') : '';
      const role2 =
        baseRole2 && model.paternalGpDivorced ? `${baseRole2} · Ly hôn` : baseRole2;
      paternalGpUnit = createStandardUnit({
        id: `pgp-${gp1.id}`,
        tier: -2,
        kind: 'paternal_gp',
        side: 'paternal',
        x: patX,
        y: gy,
        primaryMember: gp1,
        primaryRole: role1,
        spouses: gp2
          ? [
              {
                member: gp2,
                roleLabel: role2,
                side: 'paternal',
                isDivorced: Boolean(model.paternalGpDivorced),
              },
            ]
          : [],
        groupTag: 'Bên nội',
        dim,
      });
      registerUnit(paternalGpUnit);
    }

    if (visibleMaternalGp.length > 0) {
      const [gp1, gp2] = visibleMaternalGp;
      const role1 = gp1.gender === 'female' ? 'Bà ngoại' : 'Ông ngoại';
      const baseRole2 = gp2 ? (gp2.gender === 'female' ? 'Bà ngoại' : 'Ông ngoại') : '';
      const role2 =
        baseRole2 && model.maternalGpDivorced ? `${baseRole2} · Ly hôn` : baseRole2;
      maternalGpUnit = createStandardUnit({
        id: `mgp-${gp1.id}`,
        tier: -2,
        kind: 'maternal_gp',
        side: 'maternal',
        x: matX,
        y: gy,
        primaryMember: gp1,
        primaryRole: role1,
        spouses: gp2
          ? [
              {
                member: gp2,
                roleLabel: role2,
                side: 'maternal',
                isDivorced: Boolean(model.maternalGpDivorced),
              },
            ]
          : [],
        groupTag: 'Bên ngoại',
        dim,
      });
      registerUnit(maternalGpUnit);
    }

    if (paternalGpUnit && fatherSlot) {
      const pgpDescent = getDescentAnchor(paternalGpUnit, dim);
      const pgpBottom = paternalGpUnit.y + paternalGpUnit.h;
      const railY = Math.round(pgpBottom + (tierY[-1]! - pgpBottom) * 0.45);
      const fatherTopY = getSlotTopAnchorY(fatherSlot, dim);
      const targets = [
        ...paternalAuUnits.map((u) => ({
          id: u.id,
          x: u.primary.x + u.primary.w / 2,
          y: getUnitTopAnchorY(u, dim),
        })),
        {
          id: `father-${fatherSlot.member.id}`,
          x: fatherSlot.x + fatherSlot.w / 2,
          y: fatherTopY,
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
        fatherTopY,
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
          getUnitTopAnchorY(auUnit, dim),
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
      const motherTopY = getSlotTopAnchorY(motherSlot, dim);
      const targets = [
        {
          id: `mother-${motherSlot.member.id}`,
          x: motherSlot.x + motherSlot.w / 2,
          y: motherTopY,
          isHighlight: false,
        },
        ...maternalAuUnits.map((u) => ({
          id: u.id,
          x: u.primary.x + u.primary.w / 2,
          y: getUnitTopAnchorY(u, dim),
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
        motherTopY,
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
          getUnitTopAnchorY(auUnit, dim),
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

    const hasDualFocusBridges =
      focusSpouses.length === 2 &&
      focusUnit.bridges.length === 2 &&
      !focusUnit.bridges[0].isSeparatorOnly &&
      !focusUnit.bridges[1].isSeparatorOnly;
    const focusHasMultiSpouses = focusSpouses.length >= 2;

    const focusSpouseMeta = new Map<
      string,
      {
        idx: number;
        displayIndex: number;
        shortName: string;
        originX: number;
        groupBucket: number;
      }
    >();
    if (focusHasMultiSpouses) {
      focusSpouses.forEach((sp, idx) => {
        const bridge = focusUnit.bridges.find((b) => b.spouseId === sp.member.id);
        focusSpouseMeta.set(sp.member.id, {
          idx,
          displayIndex: sp.displayIndex,
          shortName: shortGivenName(sp.member.fullName),
          originX: hasDualFocusBridges && bridge ? bridge.midX : focusBloodX,
          groupBucket: hasDualFocusBridges ? (idx === 0 ? 0 : 2) : idx,
        });
      });
    }

    const rawChildSpecs = model.children.map((childNode, origIdx) => {
      const normalizedChildSpouses: Array<{
        spouse: Member;
        isDivorced: boolean;
        displayIndex: number;
      }> =
        childNode.spouseEntries && childNode.spouseEntries.length > 0
          ? childNode.spouseEntries
          : childNode.spouses.map((sp, idx) => ({
              spouse: sp,
              isDivorced: false,
              displayIndex: idx + 1,
            }));

      const childSpouses = showSpouses
        ? normalizedChildSpouses.map((entry) => {
            const base = getSpouseRole(entry.spouse, childNode.member, 'Con');
            let roleLabel =
              normalizedChildSpouses.length > 1
                ? `${toCircledNumber(entry.displayIndex)} ${base}`
                : base;
            if (entry.isDivorced) {
              roleLabel = `${roleLabel} · Ly hôn`;
            }
            return {
              member: entry.spouse,
              roleLabel,
              side: 'center' as Tree5Side,
              isDivorced: entry.isDivorced,
            };
          })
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

      const otherParentId =
        childNode.member.fatherId === model.focus.id
          ? childNode.member.motherId
          : childNode.member.fatherId;
      const matchedSpouse = otherParentId
        ? focusSpouseMeta.get(otherParentId) ?? null
        : null;
      const groupBucket = hasDualFocusBridges
        ? matchedSpouse
          ? matchedSpouse.groupBucket
          : 1
        : matchedSpouse
          ? matchedSpouse.idx
          : 99;
      const originX = hasDualFocusBridges
        ? matchedSpouse
          ? matchedSpouse.originX
          : focusBloodX
        : focusDescent.x;

      return {
        origIdx,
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
        matchedSpouse,
        groupBucket,
        originX,
      };
    });

    // When Focus has >= 2 spouses, group children cleanly by their other parent left-to-right
    // so split descent lines never cross and biological parentage is unmistakable.
    const childSpecs = focusHasMultiSpouses
      ? [...rawChildSpecs].sort((a, b) =>
          a.groupBucket !== b.groupBucket
            ? a.groupBucket - b.groupBucket
            : a.origIdx - b.origIdx
        )
      : rawChildSpecs;

    const totalChildrenRowW =
      childSpecs.reduce((sum, s) => sum + s.clusterW, 0) +
      Math.max(0, childSpecs.length - 1) * dim.childClusterGapX;

    let cursorX = focusDescent.x - totalChildrenRowW / 2;

    const focusBottomY =
      focusUnit.y + focusUnit.h + (focusUnit.showCeremonialFrame ? 7 : 0);
    const childRailY = Math.round(focusBottomY + (cy - focusBottomY) * 0.5);

    const distinctBuckets = new Set(childSpecs.map((s) => s.groupBucket));
    const useStaggeredRails = hasDualFocusBridges && distinctBuckets.size > 1;
    const getRailYForBucket = (bucket: number): number => {
      if (!useStaggeredRails) return childRailY;
      if (bucket === 0) return childRailY - 4;
      if (bucket === 2) return childRailY + 4;
      return childRailY;
    };

    const groupedTargets = new Map<
      number,
      {
        originX: number;
        railY: number;
        targets: Array<{ id: string; x: number; y: number; isHighlight?: boolean }>;
      }
    >();

    for (const spec of childSpecs) {
      const clusterCenterX = cursorX + spec.clusterW / 2;
      const childX = clusterCenterX - spec.childUnitW / 2;

      const baseChildRole =
        spec.childNode.member.gender === 'female' ? 'Con gái' : 'Con trai';
      const childRole =
        focusHasMultiSpouses && spec.matchedSpouse
          ? dim.isCircle
            ? `${baseChildRole} ${toCircledNumber(spec.matchedSpouse.displayIndex)}`
            : `${baseChildRole} · ${toCircledNumber(spec.matchedSpouse.displayIndex)} ${spec.matchedSpouse.shortName}`
          : baseChildRole;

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
      const childTopY = getUnitTopAnchorY(childUnit, dim);
      const bucketKey = hasDualFocusBridges ? spec.groupBucket : 0;
      const bucketRailY = getRailYForBucket(bucketKey);
      let groupEntry = groupedTargets.get(bucketKey);
      if (!groupEntry) {
        groupEntry = {
          originX: spec.originX,
          railY: bucketRailY,
          targets: [],
        };
        groupedTargets.set(bucketKey, groupEntry);
      }
      groupEntry.targets.push({
        id: childUnit.id,
        x: childTopX,
        y: childTopY,
        isHighlight: true,
      });

      const focusToChildPath = buildOrthogonalPath(
        spec.originX,
        focusBottomY,
        childTopX,
        childTopY,
        bucketRailY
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
        const chipConnectorPath = `M ${fmt(childDescent.x)} ${fmt(childDescent.y)} L ${fmt(childDescent.x)} ${fmt(chipY)}`;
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
            // Compact vertical indented branch stack directly below this Child — 1 continuous seamless spine!
            const blockLeft = clusterCenterX - spec.gcBlockW / 2;
            const spineX = blockLeft + 4;
            const cardLeftX = blockLeft + dim.gcStackIndentX;
            const stackStartY = Math.max(gcy, stemStartY + 18);
            const elbowY = stemStartY + 10;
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

              // Continuous single-stroke highlight path from Focus -> Child -> Chip -> Smooth Spine -> this Grandchild
              const gcHighlightSpine = buildGrandchildSpinePath(
                childDescent.x,
                stemStartY,
                spineX,
                cardLeftX,
                midY,
                elbowY
              );
              selectionPaths[gcUnit.id] = [
                focusToChildPath,
                chipConnectorPath,
                gcHighlightSpine,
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
            // Single grandchild: ruler-straight vertical drop aligned directly on childDescent.x -> avatar rim!
            const gc = spec.visibleGcList[0];
            const gcX = childDescent.x - dim.singleW / 2;
            const gcY = Math.max(gcy, stemStartY + 14);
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
            const gcTopX = gcUnit.primary.x + gcUnit.primary.w / 2;
            const gcTopY = getUnitTopAnchorY(gcUnit, dim);
            const railY = Math.round(stemStartY + (gcTopY - stemStartY) * 0.5);
            const gcSinglePath = buildOrthogonalPath(
              childDescent.x,
              stemStartY,
              gcTopX,
              gcTopY,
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
                    x: gcTopX,
                    y: gcTopY,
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

    // Edge: Focus (or each Focus marriage bridge) -> Children
    for (const [bucketKey, group] of groupedTargets.entries()) {
      edges.push(
        ...buildBracketFanEdges(
          hasDualFocusBridges
            ? `edge-focus-children-g${bucketKey}`
            : 'edge-focus-children',
          group.originX,
          focusBottomY,
          group.railY,
          group.targets,
          'descendant'
        )
      );
    }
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
