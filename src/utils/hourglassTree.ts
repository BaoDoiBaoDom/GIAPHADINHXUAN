import type {
  LineageInfo,
  Marriage,
  Member,
  ResolvedTreeSpouse,
} from '../types/genealogy';
import {
  findMarriageBetween,
  getActiveMembers,
  getChildren,
  getHalfSiblingTag,
  getMemberById,
  getSiblings,
  resolveTreeSpouses,
} from './genealogy';
import { isDivorcedMarriage } from './lineage';
import {
  makeSpouseBranchKey,
  TREE_V2_CFG,
  UNKNOWN_SPOUSE_BRANCH_ID,
  type TreeV2SpouseBranch,
} from './treeV2';

export type HourglassSide = 'paternal' | 'maternal' | 'inlaw' | 'center';

export type HourglassNodeRole =
  | 'focus'
  | 'sibling'
  | 'inlaw_sibling'
  | 'descendant'
  | 'ancestor'
  | 'paternal_au'
  | 'maternal_au'
  | 'collateral_descendant';

export interface HourglassCoupleSlot {
  member: Member;
  isPrimary: boolean;
  isBioSpouse: boolean;
  isDivorced: boolean;
  displayIndex: number; // 0 for primary, 1..4 for spouses
  roleLabel: string;
  slotX: number; // world X of slot area
  slotY: number; // world Y of slot area
  slotW: number;
  slotH: number;
  avatarCx: number; // exact world center X of avatar circle
  avatarCy: number; // exact world center Y of avatar circle
  topAnchorX: number; // exact world X where upward stem/pill attaches
  doi?: number | null;
  /** Sibling count for ancestors Tier <= -2 (passive indicator badge; zero wire crossings) */
  siblingsCount?: number;
}

export interface HourglassNode {
  id: string; // unique visual unit ID (usually primary member.id)
  member: Member;
  tier: number; // 0 = focus/siblings, negative = ancestors (-1, -2, -3...), positive = descendants (+1, +2...)
  side: HourglassSide;
  role: HourglassNodeRole;
  roleLabel: string;
  halfSiblingTag?: 'Khác mẹ' | 'Khác cha' | null;
  // Spouse info (unified across ALL nodes: Ancestors, Focus, Siblings, Descendants, Collaterals)
  spouse: Member | null;
  spouseIsDivorced?: boolean;
  spouseEntries: ResolvedTreeSpouse[];
  extraSpousesCount: number;
  isMultiSpouseCluster: boolean;
  spouseBranches: TreeV2SpouseBranch[];
  compactCoupleStacked: boolean;
  // V4 Equal-Weight Side-by-Side Core Couple Row (Focus, Parents, Grandparents, In-Law Parents/Grandparents)
  isCoreCoupleRow?: boolean;
  coupleSlots?: HourglassCoupleSlot[];
  heartMidX?: number | null;
  heartMidY?: number | null;
  heartIsDivorced?: boolean;
  // Ancestor cluster metadata (unified 1-unit ancestors + twin upward stems)
  bioSpouseId?: string | null;
  bioSpouseRoleLabel?: string | null;
  spouseCanExpandUp?: boolean;
  spouseIsExpandedUp?: boolean;
  spouseUpParentsCount?: number;
  spouseMemberIdForUp?: string | null;
  upLeftSide?: HourglassSide;
  upRightSide?: HourglassSide;
  // Parent provenance (for children of multi-spouse parents)
  parentSpouseId?: string | null;
  parentSpouseIndex?: number | null;
  parentSpouseName?: string | null;
  parentUsesSpouseCluster?: boolean;
  // Geometry (world coordinates)
  x: number;
  y: number;
  boxW: number;
  boxH: number;
  primaryX: number;
  primaryY: number;
  primaryW: number;
  primaryH: number;
  spouseX: number;
  spouseY: number;
  spouseW: number;
  spouseH: number;
  // Downward expand/collapse (for single-spouse or non-cluster downward nodes)
  canExpandDown: boolean;
  isCollapsedDown: boolean;
  hiddenDownCount: number;
  totalDownCount: number;
  // Upward expand/collapse (for ancestor nodes & Focus)
  canExpandUp: boolean;
  isExpandedUp: boolean;
  upParentsCount: number;
  // Lineage info helper
  doi?: number | null;
  /** Sibling count for single-person ancestors Tier <= -2 (passive indicator badge) */
  ancestorSiblingsCount?: number;
}

export interface HourglassCoupleBridge {
  id: string;
  leftNodeId: string;
  rightNodeId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
  side: HourglassSide;
  isDivorced: boolean;
}

export interface HourglassEdge {
  id: string;
  fromId: string;
  toId: string;
  path: string;
  side: HourglassSide;
  kind: 'ancestor' | 'descendant' | 'sibling' | 'collateral' | 'half_sibling' | 'inlaw';
  branchKey?: string;
}

export type HourglassChipKind =
  | 'paternal_au'
  | 'maternal_au'
  | 'siblings'
  | 'inlaw_siblings'
  | 'maternal_side'
  | 'parents_up'
  | 'inlaw_side';

export interface HourglassChip {
  id: string;
  kind: HourglassChipKind;
  label: string;
  count: number;
  expanded: boolean;
  side: HourglassSide;
  x: number;
  y: number;
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
}

export interface HourglassSectionLabel {
  id: string;
  text: string;
  side: HourglassSide;
  x: number;
  y: number;
}

export interface HourglassLayoutResult {
  focusId: string;
  nodes: HourglassNode[];
  nodeMap: Record<string, HourglassNode>;
  memberToNodeId: Record<string, string>;
  bridges: HourglassCoupleBridge[];
  edges: HourglassEdge[];
  chips: HourglassChip[];
  sectionLabels: HourglassSectionLabel[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
  stats: {
    totalNodes: number;
    ancestorTiers: number;
    descendantTiers: number;
    siblingsCount: number;
    inLawSiblingsCount: number;
    paternalAuCount: number;
    maternalAuCount: number;
    totalGrandchildrenCount: number;
    hasMaternalBranchData: boolean;
    hasParents: boolean;
    hasInLawBranchData: boolean;
    inLawLabel: string | null;
  };
}

export interface HourglassLayoutOptions {
  focusId: string;
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  compact?: boolean;
  showSpouses?: boolean;
  showDivorced?: boolean;
  /** Toggle entire upward lineage from Focus (default true). Collapsing hides parents, ancestors & collaterals cleanly. */
  showParents?: boolean;
  showMaternalSide?: boolean;
  /** V4 Choice 2A: In-Law branch (Nhà vợ / Nhà chồng), defaults true when spouse has recorded parents (1 tier open) */
  showInLawSide?: boolean;
  showSiblings?: boolean;
  /** V4 Right-Wing In-Law siblings (Anh/Chị/Em vợ hoặc chồng), default false behind 1-tap chip */
  showInLawSiblings?: boolean;
  showPaternalAuntsUncles?: boolean;
  showMaternalAuntsUncles?: boolean;
  /** Per ancestor memberId: true = expand 1 tier up to their father & mother */
  expandedAncestors?: Record<string, boolean>;
  /** Downward node/spouse-branch explicit expansion map (memberId or memberId::spouseId) */
  expandedMap?: Record<string, boolean>;
  /** Downward node/spouse-branch explicit collapse map (memberId or memberId::spouseId) */
  collapsedMap?: Record<string, boolean>;
}

export const HG_CFG = {
  COMPACT: {
    PRIMARY_W: TREE_V2_CFG.COMPACT.PRIMARY_W, // 94
    PRIMARY_H: TREE_V2_CFG.COMPACT.PRIMARY_H, // 70
    ANCESTOR_BOX_W: 94,
    SINGLE_SPOUSE_EXTRA_H: TREE_V2_CFG.COMPACT.STACKED_SPOUSE_H, // 16
    CHAIN_PRIMARY_W: 78, // primary circle center at node.x + 39
    CHAIN_FIRST_SP_X: 55.5, // spouse 1 bottom-right companion center (cx + 16.5)
    CHAIN_SP_STEP_X: 24, // kissing rims for r=11.5 circles (2*11.5 + 1px)
    // V4 Equal-Weight Touching Core Couple (r=20 equal circles, kissing seam + heart, zero bar)
    CORE_PAIR_W: 152,
    CORE_PAIR_H: 82,
    CORE_CIRCLE_STEP: 44, // r=20 + r=20 + 4px kissing seam bridged directly by heart badge
    CORE_MULTI_COL_W: 56,
    CORE_MULTI_H: 86,
    SIB_GAP: 22,
    LEVEL_GAP: 68,
    ANCESTOR_COUPLE_GAP: 2,
    ANCESTOR_TREE_GAP: 46, // generous clearance so twin upward pills on adjacent ancestor clusters never touch
    ANCESTOR_LEVEL_GAP: 76,
    COLLATERAL_GAP: 32,
  },
  FULL: {
    PRIMARY_W: TREE_V2_CFG.NORMAL.PRIMARY_W, // 174
    PRIMARY_H: TREE_V2_CFG.NORMAL.PRIMARY_H, // 58
    ANCESTOR_BOX_W: 174,
    SINGLE_SPOUSE_EXTRA_H: TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H, // 28
    // V4 Equal-Weight Joined Core Couple Cards (seamlessly joined, heart on seam, zero bar)
    CORE_HALF_W: 156,
    CORE_PAIR_H: 62,
    CORE_MULTI_PRIMARY_W: 152,
    CORE_MULTI_SPOUSE_W: 142,
    CORE_MULTI_H: 66,
    SIB_GAP: 28,
    LEVEL_GAP: 74,
    ANCESTOR_COUPLE_GAP: 28,
    ANCESTOR_TREE_GAP: 46,
    ANCESTOR_LEVEL_GAP: 80,
    COLLATERAL_GAP: 38,
  },
  PADDING: 72,
} as const;

function getShortSpouseLabel(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName.trim();
  return parts.slice(-2).join(' ');
}

function getDoiForMember(m: Member, lineageMap?: Record<string, LineageInfo>): number | null {
  const info = lineageMap?.[m.id];
  if (!info) return null;
  if (info.isBloodDinhXuan && info.doi != null) return info.doi;
  if (info.isMaternalDinhXuan && info.maternalDoi != null) return info.maternalDoi;
  return info.doi ?? null;
}

function makeVerticalBezier(x1: number, y1: number, x2: number, y2: number): string {
  const dy = y2 - y1;
  const ctrl = Math.max(20, Math.abs(dy) * 0.52);
  const c1y = dy >= 0 ? y1 + ctrl : y1 - ctrl;
  const c2y = dy >= 0 ? y2 - ctrl : y2 + ctrl;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${c1y.toFixed(1)}, ${x2.toFixed(1)} ${c2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function getAncestorRoleLabel(
  tier: number,
  gender: Member['gender'],
  side: HourglassSide,
  inLawSuffix?: string
): string {
  const isFemale = gender === 'female';
  if (side === 'inlaw') {
    const suf = inLawSuffix || 'vợ';
    if (tier === -1) return isFemale ? `Mẹ ${suf}` : `Bố ${suf}`;
    if (tier === -2) return isFemale ? `Bà bên ${suf}` : `Ông bên ${suf}`;
    if (tier === -3) return isFemale ? `Cụ bà (${suf})` : `Cụ ông (${suf})`;
    return `${isFemale ? 'Tổ bà' : 'Tổ ông'} (${suf})`;
  }
  const sideText = side === 'maternal' ? 'ngoại' : 'nội';
  if (tier === -1) return isFemale ? 'Mẹ' : 'Cha';
  if (tier === -2) return isFemale ? `Bà ${sideText}` : `Ông ${sideText}`;
  if (tier === -3) return isFemale ? `Cụ bà ${sideText}` : `Cụ ông ${sideText}`;
  if (tier === -4) return isFemale ? `Kỵ bà ${sideText}` : `Kỵ ông ${sideText}`;
  return isFemale ? 'Tổ bà' : 'Tổ ông';
}

function getSiblingRoleLabel(focus: Member, sibling: Member): string {
  const isOlder =
    focus.birthYear && sibling.birthYear
      ? sibling.birthYear < focus.birthYear
      : (sibling.birthOrder ?? 99) < (focus.birthOrder ?? 99);
  if (isOlder) {
    return sibling.gender === 'female' ? 'Chị gái' : 'Anh trai';
  }
  return sibling.gender === 'female' ? 'Em gái' : 'Em trai';
}

function getInLawSiblingRoleLabel(
  inLawSpouse: Member,
  sibling: Member,
  inLawSuffix: string
): string {
  const suf = inLawSuffix || (inLawSpouse.gender === 'female' ? 'vợ' : 'chồng');
  const isOlder =
    inLawSpouse.birthYear && sibling.birthYear
      ? sibling.birthYear < inLawSpouse.birthYear
      : (sibling.birthOrder ?? 99) < (inLawSpouse.birthOrder ?? 99);
  if (isOlder) {
    return sibling.gender === 'female' ? `Chị ${suf}` : `Anh ${suf}`;
  }
  return sibling.gender === 'female' ? `Em gái ${suf}` : `Em trai ${suf}`;
}

function getAuntUncleRoleLabel(
  parent: Member,
  au: Member,
  side: 'paternal' | 'maternal'
): string {
  if (side === 'maternal') {
    return au.gender === 'female' ? 'Dì' : 'Cậu';
  }
  if (au.gender === 'female') return 'Cô';
  const isOlder =
    parent.birthYear && au.birthYear
      ? au.birthYear < parent.birthYear
      : (au.birthOrder ?? 99) < (parent.birthOrder ?? 99);
  return isOlder ? 'Bác' : 'Chú';
}

function getDescendantRoleLabel(
  relDepthFromRoot: number,
  member: Member,
  parentMember: Member | null,
  rootKind: 'focus' | 'sibling' | 'inlaw_sibling' | 'paternal_au' | 'maternal_au',
  inLawSuffix?: string
): string {
  if (rootKind === 'focus') {
    if (relDepthFromRoot === 1) return member.gender === 'female' ? 'Con gái' : 'Con trai';
    if (relDepthFromRoot === 2) {
      return parentMember?.gender === 'female' ? 'Cháu ngoại' : 'Cháu nội';
    }
    if (relDepthFromRoot === 3) return 'Chắt';
    return 'Chút';
  }
  if (rootKind === 'sibling') {
    return relDepthFromRoot === 1 ? 'Cháu (con ACE)' : 'Cháu họ';
  }
  if (rootKind === 'inlaw_sibling') {
    const suf = inLawSuffix || 'vợ';
    return relDepthFromRoot === 1 ? `Cháu bên ${suf}` : `Cháu họ (${suf})`;
  }
  if (rootKind === 'paternal_au') {
    if (relDepthFromRoot === 1) {
      return member.gender === 'female' ? 'Chị/Em họ nội' : 'Anh/Em họ nội';
    }
    return 'Cháu họ nội';
  }
  if (relDepthFromRoot === 1) {
    return member.gender === 'female' ? 'Chị/Em họ ngoại' : 'Anh/Em họ ngoại';
  }
  return 'Cháu họ ngoại';
}

function compareBirthOrder(a: Member, b: Member): number {
  const ay = a.birthYear ?? 9999;
  const by = b.birthYear ?? 9999;
  if (ay !== by) return ay - by;
  const ao = a.birthOrder ?? 99;
  const bo = b.birthOrder ?? 99;
  if (ao !== bo) return ao - bo;
  return a.fullName.localeCompare(b.fullName, 'vi');
}

/** Count total reachable descendants of a member (cycle-safe) */
function countTotalDescendants(
  memberId: string,
  members: Member[],
  memo: Map<string, number>,
  stack: Set<string> = new Set()
): number {
  const cached = memo.get(memberId);
  if (cached !== undefined) return cached;
  if (stack.has(memberId)) return 0;
  stack.add(memberId);
  const children = getChildren(memberId, members);
  let total = 0;
  for (const ch of children) {
    if (stack.has(ch.id)) continue;
    total += 1 + countTotalDescendants(ch.id, members, memo, stack);
  }
  stack.delete(memberId);
  memo.set(memberId, total);
  return total;
}

/** Local (node-origin relative) slot template before final world (x, y) translation */
interface CoreCoupleSlotTemplate {
  member: Member;
  isPrimary: boolean;
  isBioSpouse: boolean;
  isDivorced: boolean;
  displayIndex: number;
  roleLabel: string;
  slotOffX: number;
  slotOffY: number;
  slotW: number;
  slotH: number;
  avatarOffX: number;
  avatarOffY: number;
  topAnchorOffX: number;
  doi?: number | null;
}

/** Internal Reingold-Tilford downward subtree node */
interface DownTreeNode {
  member: Member;
  tier: number;
  relDepth: number;
  side: HourglassSide;
  role: HourglassNodeRole;
  roleLabel: string;
  halfSiblingTag?: 'Khác mẹ' | 'Khác cha' | null;
  spouse: Member | null;
  spouseIsDivorced: boolean;
  spouseEntries: ResolvedTreeSpouse[];
  extraSpousesCount: number;
  isMultiSpouseCluster: boolean;
  spouseBranches: TreeV2SpouseBranch[];
  compactCoupleStacked: boolean;
  isCoreCoupleRow: boolean;
  coupleSlotTemplates: CoreCoupleSlotTemplate[];
  heartOffX: number | null;
  heartOffY: number | null;
  heartIsDivorced: boolean;
  parentSpouseId?: string | null;
  parentSpouseIndex?: number | null;
  parentSpouseName?: string | null;
  parentUsesSpouseCluster?: boolean;
  parentBranchKey?: string;
  boxW: number;
  boxH: number;
  primaryOffX: number;
  primaryOffY: number;
  primaryW: number;
  primaryH: number;
  spouseOffX: number;
  spouseOffY: number;
  spouseW: number;
  spouseH: number;
  canExpandDown: boolean;
  isCollapsedDown: boolean;
  hiddenDownCount: number;
  totalDownCount: number;
  children: DownTreeNode[];
  // Reingold-Tilford coordinates (relative to subtree root)
  prelimX: number;
  mod: number;
  finalX: number;
  finalY: number;
}

/**
 * V4 Unified Equal-Weight Core Ancestor Cluster Unit:
 * - Equal-size touching circles (Compact) or seamlessly joined equal-height cards (Full) with kissing heart (no horizontal bar).
 * - Supports 1 spouse OR 2–4 wives/husbands cleanly side-by-side `[Chồng ♥ Vợ cả][Vợ 2][Vợ 3]`.
 * - Twin upward stems emit cleanly from each exact person's head (Primary & Biological Co-Parent).
 * - Zero stretching, zero AABB overlap across any ancestor tier.
 */
interface AncestorClusterUnit {
  tier: number; // -1, -2, -3...
  side: HourglassSide; // 'center' | 'paternal' | 'maternal' | 'inlaw'
  primary: Member;
  bioPartner: Member | null;
  primarySide: HourglassSide;
  bioSide: HourglassSide;
  roleLabel: string;
  bioSpouseRoleLabel: string | null;
  spouseEntries: ResolvedTreeSpouse[];
  visibleClusterSpouses: ResolvedTreeSpouse[];
  isMultiSpouseCluster: boolean;
  compactCoupleStacked: boolean;
  isCoreCoupleRow: boolean;
  coupleSlotTemplates: CoreCoupleSlotTemplate[];
  heartOffX: number | null;
  heartOffY: number | null;
  heartIsDivorced: boolean;
  primaryCanExpandUp: boolean;
  primaryIsExpandedUp: boolean;
  primaryUpParentsCount: number;
  bioCanExpandUp: boolean;
  bioIsExpandedUp: boolean;
  bioUpParentsCount: number;
  // Geometry
  boxW: number;
  boxH: number;
  primaryOffX: number;
  primaryOffY: number;
  primaryW: number;
  primaryH: number;
  spouseOffX: number;
  spouseOffY: number;
  spouseW: number;
  spouseH: number;
  // Upper clusters
  leftUpper: AncestorClusterUnit | null;
  rightUpper: AncestorClusterUnit | null;
  // Computed coordinates (anchorX = horizontal center of this unit)
  x: number;
  anchorX: number;
  minX: number;
  maxX: number;
  minXByTier: Map<number, number>;
  maxXByTier: Map<number, number>;
}

function measureDownNodeGeometry(
  _member: Member,
  spouseEntries: ResolvedTreeSpouse[],
  showSpouses: boolean,
  compact: boolean
): {
  boxW: number;
  boxH: number;
  primaryOffX: number;
  primaryOffY: number;
  primaryW: number;
  primaryH: number;
  spouseOffX: number;
  spouseOffY: number;
  spouseW: number;
  spouseH: number;
  isMultiSpouseCluster: boolean;
  compactCoupleStacked: boolean;
  visibleClusterSpouses: ResolvedTreeSpouse[];
} {
  const cfg = compact ? HG_CFG.COMPACT : HG_CFG.FULL;
  const primaryW = cfg.PRIMARY_W;
  const primaryH = cfg.PRIMARY_H;

  if (!showSpouses || spouseEntries.length === 0) {
    return {
      boxW: primaryW,
      boxH: primaryH,
      primaryOffX: 0,
      primaryOffY: 0,
      primaryW,
      primaryH,
      spouseOffX: 0,
      spouseOffY: 0,
      spouseW: 0,
      spouseH: 0,
      isMultiSpouseCluster: false,
      compactCoupleStacked: false,
      visibleClusterSpouses: [],
    };
  }

  if (spouseEntries.length === 1) {
    const extraH = cfg.SINGLE_SPOUSE_EXTRA_H;
    return {
      boxW: primaryW,
      boxH: primaryH + extraH,
      primaryOffX: 0,
      primaryOffY: 0,
      primaryW,
      primaryH,
      spouseOffX: 0,
      spouseOffY: primaryH,
      spouseW: primaryW,
      spouseH: extraH,
      isMultiSpouseCluster: false,
      compactCoupleStacked: true,
      visibleClusterSpouses: spouseEntries,
    };
  }

  // Multi-spouse node (2+ wives/husbands)
  const visibleClusterSpouses = spouseEntries.slice(0, 4);

  if (compact) {
    const chainPrimaryW = HG_CFG.COMPACT.CHAIN_PRIMARY_W;
    const boxW = Math.max(
      110,
      Math.ceil(
        HG_CFG.COMPACT.CHAIN_FIRST_SP_X +
          (visibleClusterSpouses.length - 1) * HG_CFG.COMPACT.CHAIN_SP_STEP_X +
          29
      ),
      visibleClusterSpouses.length >= 3 ? visibleClusterSpouses.length * 36 + 12 : 0
    );
    const boxH = primaryH + HG_CFG.COMPACT.SINGLE_SPOUSE_EXTRA_H;
    return {
      boxW,
      boxH,
      primaryOffX: 0,
      primaryOffY: 0,
      primaryW: chainPrimaryW,
      primaryH,
      spouseOffX: HG_CFG.COMPACT.CHAIN_FIRST_SP_X - HG_CFG.COMPACT.CHAIN_SP_STEP_X / 2,
      spouseOffY: 0,
      spouseW: HG_CFG.COMPACT.CHAIN_SP_STEP_X,
      spouseH: boxH,
      isMultiSpouseCluster: true,
      compactCoupleStacked: false,
      visibleClusterSpouses,
    };
  }

  const stripH = HG_CFG.FULL.SINGLE_SPOUSE_EXTRA_H;
  const totalSpouseH = visibleClusterSpouses.length * stripH;
  return {
    boxW: primaryW,
    boxH: primaryH + totalSpouseH,
    primaryOffX: 0,
    primaryOffY: 0,
    primaryW,
    primaryH,
    spouseOffX: 0,
    spouseOffY: primaryH,
    spouseW: primaryW,
    spouseH: totalSpouseH,
    isMultiSpouseCluster: true,
    compactCoupleStacked: true,
    visibleClusterSpouses,
  };
}

/**
 * V4 Equal-Weight Side-by-Side Core Couple Geometry (Focus Couple, Parents, Grandparents, In-Law Parents/Grandparents)
 * - Compact (Icon Tròn): Equal r=20 circles touching side-by-side (`step = 44px`), kissing heart on seam 0-1 (NO horizontal bar!).
 * - Full Card: Seamlessly joined equal-height halves (`156 + 156 = 312px` for 1 spouse; `152 + N*142` for multi-spouse) with heart centered on divider seam 0-1 (NO horizontal bar!).
 */
function measureCoreCoupleGeometry(params: {
  primary: Member;
  spouseEntries: ResolvedTreeSpouse[];
  showSpouses: boolean;
  compact: boolean;
  primaryRoleLabel: string;
  bioSpouseId?: string | null;
  bioSpouseRoleLabel?: string | null;
  lineageMap?: Record<string, LineageInfo>;
}): {
  boxW: number;
  boxH: number;
  primaryOffX: number;
  primaryOffY: number;
  primaryW: number;
  primaryH: number;
  spouseOffX: number;
  spouseOffY: number;
  spouseW: number;
  spouseH: number;
  isMultiSpouseCluster: boolean;
  compactCoupleStacked: boolean;
  isCoreCoupleRow: boolean;
  visibleClusterSpouses: ResolvedTreeSpouse[];
  coupleSlotTemplates: CoreCoupleSlotTemplate[];
  heartOffX: number | null;
  heartOffY: number | null;
  heartIsDivorced: boolean;
} {
  const {
    primary,
    spouseEntries,
    showSpouses,
    compact,
    primaryRoleLabel,
    bioSpouseId,
    bioSpouseRoleLabel,
    lineageMap,
  } = params;

  if (!showSpouses || spouseEntries.length === 0) {
    const base = measureDownNodeGeometry(primary, [], false, compact);
    return {
      ...base,
      isCoreCoupleRow: false,
      coupleSlotTemplates: [],
      heartOffX: null,
      heartOffY: null,
      heartIsDivorced: false,
    };
  }

  const visibleSpouses = spouseEntries.slice(0, 4);
  const isMulti = visibleSpouses.length >= 2;
  const heartIsDivorced = Boolean(visibleSpouses[0]?.isDivorced);

  const resolveSpouseSlotRole = (entry: ResolvedTreeSpouse): string => {
    const isBio = Boolean(bioSpouseId && entry.spouse.id === bioSpouseId);
    if (!isMulti) {
      if (isBio && bioSpouseRoleLabel) return bioSpouseRoleLabel;
      return entry.spouse.gender === 'female' ? 'Vợ' : 'Chồng';
    }
    const baseTag =
      entry.displayIndex === 1
        ? entry.spouse.gender === 'female'
          ? 'Vợ cả'
          : 'Chồng 1'
        : entry.spouse.gender === 'female'
          ? `Vợ ${entry.displayIndex}`
          : `Chồng ${entry.displayIndex}`;
    if (isBio && bioSpouseRoleLabel) {
      if (compact) {
        // Concise biological-ancestor label that fits 100% cleanly inside 56px compact column
        const compactBio = bioSpouseRoleLabel
          .replace(/^Cụ bà.*/i, 'Cụ bà')
          .replace(/^Kỵ bà.*/i, 'Kỵ bà')
          .replace(/^Tổ bà.*/i, 'Tổ bà')
          .replace(/^Bà nội.*/i, 'Bà nội')
          .replace(/^Bà ngoại.*/i, 'Bà ngoại');
        return compactBio.length <= 9 ? compactBio : baseTag;
      }
      return `${baseTag} · ${bioSpouseRoleLabel}`;
    }
    return baseTag;
  };

  if (compact) {
    const circleY = 23;
    if (!isMulti) {
      const boxW = HG_CFG.COMPACT.CORE_PAIR_W; // 152
      const boxH = HG_CFG.COMPACT.CORE_PAIR_H; // 82
      const midX = boxW / 2; // 76
      const halfStep = HG_CFG.COMPACT.CORE_CIRCLE_STEP / 2; // 22
      const cx0 = midX - halfStep; // 54
      const cx1 = midX + halfStep; // 98
      const sp = visibleSpouses[0];

      const templates: CoreCoupleSlotTemplate[] = [
        {
          member: primary,
          isPrimary: true,
          isBioSpouse: false,
          isDivorced: false,
          displayIndex: 0,
          roleLabel: primaryRoleLabel,
          slotOffX: 0,
          slotOffY: 0,
          slotW: midX,
          slotH: boxH,
          avatarOffX: cx0,
          avatarOffY: circleY,
          topAnchorOffX: cx0,
          doi: getDoiForMember(primary, lineageMap),
        },
        {
          member: sp.spouse,
          isPrimary: false,
          isBioSpouse: Boolean(bioSpouseId && sp.spouse.id === bioSpouseId),
          isDivorced: sp.isDivorced,
          displayIndex: sp.displayIndex,
          roleLabel: resolveSpouseSlotRole(sp),
          slotOffX: midX,
          slotOffY: 0,
          slotW: midX,
          slotH: boxH,
          avatarOffX: cx1,
          avatarOffY: circleY,
          topAnchorOffX: cx1,
          doi: getDoiForMember(sp.spouse, lineageMap),
        },
      ];

      return {
        boxW,
        boxH,
        primaryOffX: 0,
        primaryOffY: 0,
        primaryW: midX,
        primaryH: boxH,
        spouseOffX: midX,
        spouseOffY: 0,
        spouseW: midX,
        spouseH: boxH,
        isMultiSpouseCluster: false,
        compactCoupleStacked: false,
        isCoreCoupleRow: true,
        visibleClusterSpouses: visibleSpouses,
        coupleSlotTemplates: templates,
        heartOffX: midX,
        heartOffY: circleY,
        heartIsDivorced,
      };
    }

    // Compact Multi-Spouse Core Row (2..4 wives/husbands touching side-by-side)
    const count = 1 + visibleSpouses.length;
    const step = HG_CFG.COMPACT.CORE_CIRCLE_STEP; // 44
    const colW = HG_CFG.COMPACT.CORE_MULTI_COL_W; // 56
    const circlesSpan = 40 + (count - 1) * step;
    const boxW = Math.max(circlesSpan + 24, count * colW);
    const boxH = HG_CFG.COMPACT.CORE_MULTI_H; // 86
    const firstCircleCx = (boxW - circlesSpan) / 2 + 20;
    const slotW = boxW / count;

    const templates: CoreCoupleSlotTemplate[] = [
      {
        member: primary,
        isPrimary: true,
        isBioSpouse: false,
        isDivorced: false,
        displayIndex: 0,
        roleLabel: primaryRoleLabel,
        slotOffX: 0,
        slotOffY: 0,
        slotW,
        slotH: boxH,
        avatarOffX: firstCircleCx,
        avatarOffY: circleY,
        topAnchorOffX: firstCircleCx,
        doi: getDoiForMember(primary, lineageMap),
      },
      ...visibleSpouses.map((sp, idx) => {
        const slotIdx = idx + 1;
        const cx = firstCircleCx + slotIdx * step;
        return {
          member: sp.spouse,
          isPrimary: false,
          isBioSpouse: Boolean(bioSpouseId && sp.spouse.id === bioSpouseId),
          isDivorced: sp.isDivorced,
          displayIndex: sp.displayIndex,
          roleLabel: resolveSpouseSlotRole(sp),
          slotOffX: slotIdx * slotW,
          slotOffY: 0,
          slotW,
          slotH: boxH,
          avatarOffX: cx,
          avatarOffY: circleY,
          topAnchorOffX: cx,
          doi: getDoiForMember(sp.spouse, lineageMap),
        };
      }),
    ];

    return {
      boxW,
      boxH,
      primaryOffX: 0,
      primaryOffY: 0,
      primaryW: slotW,
      primaryH: boxH,
      spouseOffX: slotW,
      spouseOffY: 0,
      spouseW: boxW - slotW,
      spouseH: boxH,
      isMultiSpouseCluster: true,
      compactCoupleStacked: false,
      isCoreCoupleRow: true,
      visibleClusterSpouses: visibleSpouses,
      coupleSlotTemplates: templates,
      heartOffX: firstCircleCx + step / 2,
      heartOffY: circleY,
      heartIsDivorced,
    };
  }

  // FULL ARCHIVAL CARD MODE: Equal-height seamlessly joined side-by-side cards with heart on seam 0-1
  if (!isMulti) {
    const halfW = HG_CFG.FULL.CORE_HALF_W; // 156
    const boxW = halfW * 2; // 312
    const boxH = HG_CFG.FULL.CORE_PAIR_H; // 62
    const cy = boxH / 2; // 31
    const sp = visibleSpouses[0];

    const templates: CoreCoupleSlotTemplate[] = [
      {
        member: primary,
        isPrimary: true,
        isBioSpouse: false,
        isDivorced: false,
        displayIndex: 0,
        roleLabel: primaryRoleLabel,
        slotOffX: 0,
        slotOffY: 0,
        slotW: halfW,
        slotH: boxH,
        avatarOffX: 25,
        avatarOffY: cy,
        topAnchorOffX: halfW / 2,
        doi: getDoiForMember(primary, lineageMap),
      },
      {
        member: sp.spouse,
        isPrimary: false,
        isBioSpouse: Boolean(bioSpouseId && sp.spouse.id === bioSpouseId),
        isDivorced: sp.isDivorced,
        displayIndex: sp.displayIndex,
        roleLabel: resolveSpouseSlotRole(sp),
        slotOffX: halfW,
        slotOffY: 0,
        slotW: halfW,
        slotH: boxH,
        avatarOffX: halfW + 29,
        avatarOffY: cy,
        topAnchorOffX: halfW + halfW / 2,
        doi: getDoiForMember(sp.spouse, lineageMap),
      },
    ];

    return {
      boxW,
      boxH,
      primaryOffX: 0,
      primaryOffY: 0,
      primaryW: halfW,
      primaryH: boxH,
      spouseOffX: halfW,
      spouseOffY: 0,
      spouseW: halfW,
      spouseH: boxH,
      isMultiSpouseCluster: false,
      compactCoupleStacked: false,
      isCoreCoupleRow: true,
      visibleClusterSpouses: visibleSpouses,
      coupleSlotTemplates: templates,
      heartOffX: halfW,
      heartOffY: cy,
      heartIsDivorced,
    };
  }

  // Full Card Multi-Spouse Core Row (`[Primary ♥ Wife 1][Wife 2][Wife 3]`)
  const pW = HG_CFG.FULL.CORE_MULTI_PRIMARY_W; // 152
  const sW = HG_CFG.FULL.CORE_MULTI_SPOUSE_W; // 142
  const boxW = pW + visibleSpouses.length * sW;
  const boxH = HG_CFG.FULL.CORE_MULTI_H; // 66
  const cy = boxH / 2;

  const templates: CoreCoupleSlotTemplate[] = [
    {
      member: primary,
      isPrimary: true,
      isBioSpouse: false,
      isDivorced: false,
      displayIndex: 0,
      roleLabel: primaryRoleLabel,
      slotOffX: 0,
      slotOffY: 0,
      slotW: pW,
      slotH: boxH,
      avatarOffX: 24,
      avatarOffY: cy,
      topAnchorOffX: pW / 2,
      doi: getDoiForMember(primary, lineageMap),
    },
    ...visibleSpouses.map((sp, idx) => {
      const slotX = pW + idx * sW;
      const avatarMargin = idx === 0 ? 28 : 23;
      return {
        member: sp.spouse,
        isPrimary: false,
        isBioSpouse: Boolean(bioSpouseId && sp.spouse.id === bioSpouseId),
        isDivorced: sp.isDivorced,
        displayIndex: sp.displayIndex,
        roleLabel: resolveSpouseSlotRole(sp),
        slotOffX: slotX,
        slotOffY: 0,
        slotW: sW,
        slotH: boxH,
        avatarOffX: slotX + avatarMargin,
        avatarOffY: cy,
        topAnchorOffX: slotX + sW / 2,
        doi: getDoiForMember(sp.spouse, lineageMap),
      };
    }),
  ];

  return {
    boxW,
    boxH,
    primaryOffX: 0,
    primaryOffY: 0,
    primaryW: pW,
    primaryH: boxH,
    spouseOffX: pW,
    spouseOffY: 0,
    spouseW: boxW - pW,
    spouseH: boxH,
    isMultiSpouseCluster: true,
    compactCoupleStacked: false,
    isCoreCoupleRow: true,
    visibleClusterSpouses: visibleSpouses,
    coupleSlotTemplates: templates,
    heartOffX: pW,
    heartOffY: cy,
    heartIsDivorced,
  };
}

function resolveOtherParentId(parent: Member, child: Member): string | null {
  if (child.fatherId === parent.id) return child.motherId ?? null;
  if (child.motherId === parent.id) return child.fatherId ?? null;
  return null;
}

/**
 * Helper to toggle an individual spouse branch on a Multi-Spouse Cluster in Hourglass mode
 * (works seamlessly for BOTH downward clusters AND multi-spouse Tier -1 Parents!)
 */
export function computeHourglassSpouseBranchToggleMaps(params: {
  node: HourglassNode;
  branch: TreeV2SpouseBranch;
  expandedMap: Record<string, boolean>;
  collapsedMap: Record<string, boolean>;
}): {
  nextExpanded: Record<string, boolean>;
  nextCollapsed: Record<string, boolean>;
} {
  const { node, branch, expandedMap, collapsedMap } = params;
  const nextExpanded = { ...expandedMap };
  const nextCollapsed = { ...collapsedMap };
  const isCurrentlyCollapsed = branch.hiddenChildrenCount > 0;

  if (isCurrentlyCollapsed) {
    const wholeNodeCollapsed = Boolean(collapsedMap[node.id]);
    if (wholeNodeCollapsed) {
      delete nextCollapsed[node.id];
      for (const other of node.spouseBranches) {
        if (other.branchKey !== branch.branchKey && other.totalChildrenCount > 0) {
          nextCollapsed[other.branchKey] = true;
          delete nextExpanded[other.branchKey];
        }
      }
    }
    delete nextCollapsed[branch.branchKey];
    nextExpanded[branch.branchKey] = true;
  } else {
    delete nextExpanded[branch.branchKey];
    nextCollapsed[branch.branchKey] = true;
  }

  return { nextExpanded, nextCollapsed };
}

/**
 * Helper to toggle a single-spouse / non-cluster downward node in Hourglass mode
 */
export function computeHourglassNodeToggleMaps(params: {
  node: HourglassNode;
  expandedMap: Record<string, boolean>;
  collapsedMap: Record<string, boolean>;
}): {
  nextExpanded: Record<string, boolean>;
  nextCollapsed: Record<string, boolean>;
} {
  const { node, expandedMap, collapsedMap } = params;
  const nextExpanded = { ...expandedMap };
  const nextCollapsed = { ...collapsedMap };

  if (node.isCollapsedDown) {
    delete nextCollapsed[node.id];
    nextExpanded[node.id] = true;
  } else {
    delete nextExpanded[node.id];
    nextCollapsed[node.id] = true;
  }

  return { nextExpanded, nextCollapsed };
}

/**
 * Compute default expandedAncestors map for a focus member:
 * Cha & Mẹ open by default so Tier -2 (Ông Bà nội & Ông Bà ngoại) are immediately visible,
 * while Ông/Bà have clickable `↑ +1 đời` pills to expand dynamically to Cụ → Kỵ...
 */
export function computeDefaultHourglassExpandedAncestors(
  focusId: string,
  members: Member[]
): Record<string, boolean> {
  const active = getActiveMembers(members);
  const focus = getMemberById(active, focusId);
  if (!focus) return {};
  const map: Record<string, boolean> = {};
  if (focus.fatherId) map[focus.fatherId] = true;
  if (focus.motherId) map[focus.motherId] = true;
  return map;
}

/** Helper: finalize spouse branch slot & bottom toggle coordinates on any multi-spouse node */
function finalizeMultiSpouseBranches(
  branches: TreeV2SpouseBranch[],
  nodeX: number,
  nodeY: number,
  boxW: number,
  boxH: number,
  primaryX: number,
  primaryY: number,
  primaryW: number,
  primaryH: number,
  compact: boolean,
  coreSlots?: HourglassCoupleSlot[]
): TreeV2SpouseBranch[] {
  // V4 Core Couple Row: place each wife's branch toggle cleanly underneath her own equal-weight slot!
  if (coreSlots && coreSlots.length >= 2) {
    const slotByMemberId = new Map<string, HourglassCoupleSlot>();
    for (const s of coreSlots) slotByMemberId.set(s.member.id, s);
    const primarySlot = coreSlots[0];
    const tY = nodeY + boxH + (compact ? 14 : 13);

    return branches.map((br) => {
      if (br.spouseId === UNKNOWN_SPOUSE_BRANCH_ID) {
        const tx = compact ? primarySlot.avatarCx : primarySlot.slotX + primarySlot.slotW / 2;
        return {
          ...br,
          slotX: primarySlot.slotX,
          slotY: primarySlot.slotY,
          slotW: primarySlot.slotW,
          slotH: primarySlot.slotH,
          toggleX: tx,
          toggleY: tY,
          outX: tx,
          outY: tY + 6,
        };
      }
      const matchedSlot = slotByMemberId.get(br.spouseId);
      const tx = matchedSlot
        ? compact
          ? matchedSlot.avatarCx
          : matchedSlot.slotX + matchedSlot.slotW / 2
        : nodeX + boxW / 2;
      return {
        ...br,
        slotX: matchedSlot?.slotX ?? nodeX,
        slotY: matchedSlot?.slotY ?? nodeY,
        slotW: matchedSlot?.slotW ?? boxW,
        slotH: matchedSlot?.slotH ?? boxH,
        toggleX: tx,
        toggleY: tY,
        outX: tx,
        outY: tY + 6,
      };
    });
  }

  const activeChildBranches = branches.filter((b) => b.totalChildrenCount > 0);
  const activeToggleXMap = new Map<string, number>();
  const activeCount = activeChildBranches.length;
  for (let i = 0; i < activeCount; i++) {
    const b = activeChildBranches[i];
    let tx = nodeX + boxW / 2;
    if (activeCount === 2) {
      const halfSpread = compact ? 20 : 44;
      tx = i === 0 ? nodeX + boxW / 2 - halfSpread : nodeX + boxW / 2 + halfSpread;
    } else if (activeCount >= 3) {
      const inset = compact ? 22 : 28;
      tx = nodeX + inset + ((boxW - inset * 2) * i) / (activeCount - 1);
    }
    activeToggleXMap.set(b.branchKey, tx);
  }

  const finalized: TreeV2SpouseBranch[] = [];
  if (compact) {
    let spIdx = 0;
    for (const br of branches) {
      const tX = activeToggleXMap.get(br.branchKey) ?? nodeX + boxW / 2;
      const tY = nodeY + boxH + 14;
      if (br.spouseId === UNKNOWN_SPOUSE_BRANCH_ID) {
        finalized.push({
          ...br,
          slotX: primaryX,
          slotY: primaryY,
          slotW: primaryW,
          slotH: primaryH,
          toggleX: tX,
          toggleY: tY,
          outX: tX,
          outY: tY + 6,
        });
      } else {
        const spCx =
          nodeX + HG_CFG.COMPACT.CHAIN_FIRST_SP_X + spIdx * HG_CFG.COMPACT.CHAIN_SP_STEP_X;
        const sW = HG_CFG.COMPACT.CHAIN_SP_STEP_X;
        const sX = spCx - sW / 2;
        finalized.push({
          ...br,
          slotX: sX,
          slotY: nodeY,
          slotW: sW,
          slotH: boxH,
          toggleX: tX,
          toggleY: tY,
          outX: tX,
          outY: tY + 6,
        });
        spIdx++;
      }
    }
  } else {
    const stripH = HG_CFG.FULL.SINGLE_SPOUSE_EXTRA_H;
    let spIdx = 0;
    for (const br of branches) {
      const tX = activeToggleXMap.get(br.branchKey) ?? nodeX + boxW / 2;
      const tY = nodeY + boxH + 12;
      if (br.spouseId === UNKNOWN_SPOUSE_BRANCH_ID) {
        finalized.push({
          ...br,
          slotX: primaryX,
          slotY: primaryY,
          slotW: primaryW,
          slotH: primaryH,
          toggleX: tX,
          toggleY: tY,
          outX: tX,
          outY: tY + 6,
        });
      } else {
        const sY = primaryY + primaryH + spIdx * stripH;
        finalized.push({
          ...br,
          slotX: nodeX,
          slotY: sY,
          slotW: boxW,
          slotH: stripH,
          toggleX: tX,
          toggleY: tY,
          outX: tX,
          outY: tY + 6,
        });
        spIdx++;
      }
    }
  }
  return finalized;
}

/**
 * Main Unified Hourglass V3 Layout Engine (Option 2A + Option 3A)
 * - Unified Multi-Spouse Ancestor Clusters (100% synchronized with Phả đồ toàn họ & bottom half)
 * - Twin upward stems (`↑ Nội` / `↑ Ngoại` / `↑ +1 đời`) above unified ancestor units
 * - Per-wife independent half-sibling branch collapse/expand on multi-spouse parents (Tier -1)
 * - Collapsible On-Demand In-Law Branch (`Nhà vợ` / `Nhà chồng`) with infinite upward expansion
 * - Mathematically guaranteed zero AABB overlap across all nodes, clusters, and chips
 */
export function computeHourglassLayout(
  options: HourglassLayoutOptions
): HourglassLayoutResult | null {
  const activeMembers = getActiveMembers(options.members);
  const focus = getMemberById(activeMembers, options.focusId);
  if (!focus) return null;

  const marriages = options.marriages ?? [];
  const lineageMap = options.lineageMap ?? {};
  const compact = Boolean(options.compact);
  const showSpouses = options.showSpouses ?? true;
  const showDivorced = Boolean(options.showDivorced);
  const showParents = options.showParents ?? true;
  const showMaternalSide = options.showMaternalSide ?? true;
  // V4 Choice 2A: Default ON (1 tier Bố ♥ Mẹ vợ/chồng) whenever spouse has recorded parents
  const showInLawSide = options.showInLawSide ?? true;
  const showSiblings = options.showSiblings ?? true;
  const showInLawSiblings = Boolean(options.showInLawSiblings);
  const expandedAncestors =
    options.expandedAncestors ?? computeDefaultHourglassExpandedAncestors(focus.id, activeMembers);
  const expandedMap = options.expandedMap ?? {};
  const collapsedMap = options.collapsedMap ?? {};

  const cfg = compact ? HG_CFG.COMPACT : HG_CFG.FULL;
  const descMemo = new Map<string, number>();

  // Cycle/duplicate protection prioritizing: Focus -> Direct Ancestors -> In-Law Ancestors -> Descendants -> Siblings -> Collaterals
  const visitedIds = new Set<string>([focus.id]);

  // Pre-collect Focus's direct spouses so they aren't duplicated as standalone nodes
  const focusSpouses = resolveTreeSpouses(focus, activeMembers, marriages, { showDivorced });
  const focusSpouseIdSet = new Set(focusSpouses.map((s) => s.spouse.id));

  // Detect first spouse of Focus who has recorded parents in activeMembers
  const inLawSpouseEntry =
    focusSpouses.find((entry) => {
      const sp = entry.spouse;
      return Boolean(
        getMemberById(activeMembers, sp.fatherId) || getMemberById(activeMembers, sp.motherId)
      );
    }) ?? null;
  const inLawSpouse = inLawSpouseEntry?.spouse ?? null;
  const hasInLawBranchData = Boolean(inLawSpouse);
  const inLawSuffix = inLawSpouse ? (inLawSpouse.gender === 'female' ? 'vợ' : 'chồng') : '';
  const inLawLabel = inLawSpouse
    ? inLawSpouse.gender === 'female'
      ? 'Nhà vợ'
      : 'Nhà chồng'
    : null;

  // Helper: resolve spouse list for an ancestor primary member, guaranteeing bioPartner is included
  const resolveAncestorSpouseEntries = (
    primary: Member,
    bioPartner: Member | null
  ): ResolvedTreeSpouse[] => {
    const resolved = resolveTreeSpouses(primary, activeMembers, marriages, { showDivorced });
    const makeFallbackMarriage = (p: Member, b: Member, order: number): Marriage => ({
      id: `bio_${p.id}_${b.id}`,
      husbandId: p.gender === 'female' ? b.id : p.id,
      wifeId: p.gender === 'female' ? p.id : b.id,
      status: 'married',
      order,
      visibility: 'public',
    });

    if (!showSpouses) {
      // Even when "Hiện vợ/chồng" is unchecked, keep biological co-parent visible so Mẹ/Bà stays on the tree
      if (!bioPartner) return [];
      const existing = resolved.find((e) => e.spouse.id === bioPartner.id);
      if (existing) return [{ ...existing, displayIndex: 1 }];
      const mr =
        findMarriageBetween(primary.id, bioPartner.id, marriages) ??
        makeFallbackMarriage(primary, bioPartner, 1);
      return [
        {
          spouse: bioPartner,
          marriage: mr,
          isDivorced: isDivorcedMarriage(mr),
          hasSharedChildren: true,
          displayIndex: 1,
          roleShortLabel: bioPartner.gender === 'female' ? 'Vợ' : 'Chồng',
        },
      ];
    }

    if (bioPartner && !resolved.some((e) => e.spouse.id === bioPartner.id)) {
      const nextIdx = resolved.length + 1;
      const mr =
        findMarriageBetween(primary.id, bioPartner.id, marriages) ??
        makeFallbackMarriage(primary, bioPartner, nextIdx);
      resolved.push({
        spouse: bioPartner,
        marriage: mr,
        isDivorced: isDivorcedMarriage(mr),
        hasSharedChildren: true,
        displayIndex: nextIdx,
        roleShortLabel: bioPartner.gender === 'female' ? 'Vợ' : 'Chồng',
      });
    }
    return resolved;
  };

  // Pre-reserve direct expanded ancestors (and all their cluster spouses) so downward trees / collaterals never steal an ancestor
  const reserveAncestors = (memberId: string | undefined, depthGuard: number) => {
    if (!memberId || depthGuard > 12 || visitedIds.has(memberId)) return;
    const m = getMemberById(activeMembers, memberId);
    if (!m) return;
    visitedIds.add(m.id);
    if (expandedAncestors[m.id]) {
      reserveAncestors(m.fatherId, depthGuard + 1);
      reserveAncestors(m.motherId, depthGuard + 1);
    }
  };

  const father = getMemberById(activeMembers, focus.fatherId);
  const mother = getMemberById(activeMembers, focus.motherId);
  const hasParents = Boolean(father || mother);
  const parentsPrimary = father ?? mother ?? null;
  const parentsBioPartner = father && mother ? mother : null;
  const parentsSpouseEntries = parentsPrimary
    ? resolveAncestorSpouseEntries(parentsPrimary, parentsBioPartner)
    : [];
  const parentsIsMultiSpouse = Boolean(
    showParents && parentsPrimary && showSpouses && parentsSpouseEntries.length >= 2
  );

  const fatherHasParents = Boolean(
    father &&
      (getMemberById(activeMembers, father.fatherId) ||
        getMemberById(activeMembers, father.motherId))
  );
  const motherHasParents = Boolean(
    mother &&
      (getMemberById(activeMembers, mother.fatherId) ||
        getMemberById(activeMembers, mother.motherId))
  );

  // Cascading visibility: collapsing Ông Bà nội/ngoại automatically hides Cô/Chú/Bác or Cậu/Dì
  const effectiveShowPaternalAU = Boolean(
    showParents &&
      options.showPaternalAuntsUncles &&
      father &&
      (!fatherHasParents || expandedAncestors[father.id])
  );
  const effectiveShowMaternalAU = Boolean(
    showParents &&
      showMaternalSide &&
      options.showMaternalAuntsUncles &&
      mother &&
      (!motherHasParents || expandedAncestors[mother.id])
  );

  if (showParents) {
    if (father) {
      visitedIds.add(father.id);
      for (const sp of parentsSpouseEntries) visitedIds.add(sp.spouse.id);
      if (expandedAncestors[father.id]) {
        reserveAncestors(father.fatherId, 1);
        reserveAncestors(father.motherId, 1);
      }
    }
    if (mother) {
      visitedIds.add(mother.id);
      if (showMaternalSide && expandedAncestors[mother.id]) {
        reserveAncestors(mother.fatherId, 1);
        reserveAncestors(mother.motherId, 1);
      }
    }
  }

  // Reserve In-Law ancestors if expanded
  const ilFather = inLawSpouse ? getMemberById(activeMembers, inLawSpouse.fatherId) : null;
  const ilMother = inLawSpouse ? getMemberById(activeMembers, inLawSpouse.motherId) : null;
  if (showInLawSide && inLawSpouse) {
    if (ilFather) {
      visitedIds.add(ilFather.id);
      if (expandedAncestors[ilFather.id]) {
        reserveAncestors(ilFather.fatherId, 1);
        reserveAncestors(ilFather.motherId, 1);
      }
    }
    if (ilMother) {
      visitedIds.add(ilMother.id);
      if (expandedAncestors[ilMother.id]) {
        reserveAncestors(ilMother.fatherId, 1);
        reserveAncestors(ilMother.motherId, 1);
      }
    }
  }

  // Active Dual-Wing Axis flag: true whenever In-Law parents will be rendered on the Right Wing
  const hasActiveInLawWing = Boolean(showInLawSide && inLawSpouse && (ilFather || ilMother));

  // ==================== 1. BUILD DOWNWARD REINGOLD-TILFORD TREE HELPER ====================
  const buildDownSubtree = (
    member: Member,
    tier: number,
    relDepth: number,
    defaultMaxRelDepth: number,
    side: HourglassSide,
    rootKind: 'focus' | 'sibling' | 'inlaw_sibling' | 'paternal_au' | 'maternal_au',
    parentMember: Member | null,
    parentMeta?: {
      parentSpouseId?: string | null;
      parentSpouseIndex?: number | null;
      parentSpouseName?: string | null;
      parentUsesSpouseCluster?: boolean;
      parentBranchKey?: string;
      halfSiblingTag?: 'Khác mẹ' | 'Khác cha' | null;
    }
  ): DownTreeNode => {
    const spouseEntries = resolveTreeSpouses(member, activeMembers, marriages, { showDivorced });

    const role: HourglassNodeRole =
      relDepth === 0
        ? rootKind === 'focus'
          ? 'focus'
          : rootKind === 'sibling'
            ? 'sibling'
            : rootKind === 'inlaw_sibling'
              ? 'inlaw_sibling'
              : rootKind === 'paternal_au'
                ? 'paternal_au'
                : 'maternal_au'
        : rootKind === 'focus'
          ? 'descendant'
          : 'collateral_descendant';

    const roleLabel =
      relDepth === 0
        ? rootKind === 'focus'
          ? 'Bản thân'
          : rootKind === 'sibling'
            ? getSiblingRoleLabel(focus, member)
            : rootKind === 'inlaw_sibling' && inLawSpouse
              ? getInLawSiblingRoleLabel(inLawSpouse, member, inLawSuffix)
              : rootKind === 'paternal_au' && father
                ? getAuntUncleRoleLabel(father, member, 'paternal')
                : rootKind === 'maternal_au' && mother
                  ? getAuntUncleRoleLabel(mother, member, 'maternal')
                  : ''
        : getDescendantRoleLabel(relDepth, member, parentMember, rootKind, inLawSuffix);

    // V4 Equal-Weight Side-by-Side Core Couple for Focus (when spouses are shown)
    const useCoreRow = role === 'focus' && showSpouses && spouseEntries.length >= 1;
    const coreGeom = useCoreRow
      ? measureCoreCoupleGeometry({
          primary: member,
          spouseEntries,
          showSpouses,
          compact,
          primaryRoleLabel: 'Bản thân',
          lineageMap,
        })
      : null;
    const geom = coreGeom ?? {
      ...measureDownNodeGeometry(member, spouseEntries, showSpouses, compact),
      isCoreCoupleRow: false,
      coupleSlotTemplates: [] as CoreCoupleSlotTemplate[],
      heartOffX: null as number | null,
      heartOffY: null as number | null,
      heartIsDivorced: false,
    };

    const rawChildren = getChildren(member.id, activeMembers).filter(
      (ch) => !visitedIds.has(ch.id) && !focusSpouseIdSet.has(ch.id)
    );
    const totalDownCount = countTotalDescendants(member.id, activeMembers, descMemo);

    const explicitExpandNode = Boolean(expandedMap[member.id]);
    const explicitCollapseNode = Boolean(collapsedMap[member.id]);

    const defaultNodeOpen = relDepth < defaultMaxRelDepth;
    const isNodeOpen = explicitCollapseNode ? false : explicitExpandNode || defaultNodeOpen;

    const childNodes: DownTreeNode[] = [];
    const spouseBranches: TreeV2SpouseBranch[] = [];
    let hiddenDownCount = 0;

    if (geom.isMultiSpouseCluster && showSpouses) {
      const visibleSpouses = geom.visibleClusterSpouses;
      const visibleSpouseIds = new Set(visibleSpouses.map((e) => e.spouse.id));
      const buckets = new Map<string, Member[]>();
      for (const sp of visibleSpouses) buckets.set(sp.spouse.id, []);
      const unknownChildren: Member[] = [];

      for (const ch of rawChildren) {
        const otherId = resolveOtherParentId(member, ch);
        if (otherId && visibleSpouseIds.has(otherId)) {
          buckets.get(otherId)!.push(ch);
        } else {
          unknownChildren.push(ch);
        }
      }

      if (unknownChildren.length > 0) {
        const bKey = makeSpouseBranchKey(member.id, UNKNOWN_SPOUSE_BRANCH_ID);
        const brOpen = collapsedMap[bKey] ? false : expandedMap[bKey] ? true : isNodeOpen;
        let brDescCount = 0;
        for (const ch of unknownChildren) {
          brDescCount += 1 + countTotalDescendants(ch.id, activeMembers, descMemo);
        }
        const brHidden = brOpen ? 0 : unknownChildren.length;
        hiddenDownCount += brHidden;

        spouseBranches.push({
          spouseId: UNKNOWN_SPOUSE_BRANCH_ID,
          branchKey: bKey,
          spouse: null,
          isDivorced: false,
          displayIndex: 0,
          roleShortLabel: 'Con chung',
          slotX: 0,
          slotY: 0,
          slotW: geom.primaryW,
          slotH: geom.primaryH,
          toggleX: 0,
          toggleY: 0,
          outX: 0,
          outY: 0,
          totalChildrenCount: unknownChildren.length,
          visibleChildrenCount: brOpen ? unknownChildren.length : 0,
          hiddenChildrenCount: brHidden,
          totalDescendantCount: brDescCount,
          isExpanded: brOpen,
        });

        if (brOpen) {
          for (const ch of unknownChildren) {
            if (visitedIds.has(ch.id)) continue;
            visitedIds.add(ch.id);
            childNodes.push(
              buildDownSubtree(
                ch,
                tier + 1,
                relDepth + 1,
                defaultMaxRelDepth,
                side,
                rootKind,
                member,
                {
                  parentSpouseId: UNKNOWN_SPOUSE_BRANCH_ID,
                  parentSpouseIndex: null,
                  parentSpouseName: null,
                  parentUsesSpouseCluster: true,
                  parentBranchKey: bKey,
                }
              )
            );
          }
        }
      }

      for (const spEntry of visibleSpouses) {
        const bKey = makeSpouseBranchKey(member.id, spEntry.spouse.id);
        const spChildren = buckets.get(spEntry.spouse.id) ?? [];
        const brOpen = collapsedMap[bKey] ? false : expandedMap[bKey] ? true : isNodeOpen;

        let brDescCount = 0;
        for (const ch of spChildren) {
          brDescCount += 1 + countTotalDescendants(ch.id, activeMembers, descMemo);
        }
        const brHidden = brOpen ? 0 : spChildren.length;
        hiddenDownCount += brHidden;

        spouseBranches.push({
          spouseId: spEntry.spouse.id,
          branchKey: bKey,
          spouse: spEntry.spouse,
          isDivorced: spEntry.isDivorced,
          displayIndex: spEntry.displayIndex,
          roleShortLabel: spEntry.roleShortLabel,
          slotX: 0,
          slotY: 0,
          slotW: compact ? HG_CFG.COMPACT.CHAIN_SP_STEP_X : geom.primaryW,
          slotH: compact ? geom.boxH : HG_CFG.FULL.SINGLE_SPOUSE_EXTRA_H,
          toggleX: 0,
          toggleY: 0,
          outX: 0,
          outY: 0,
          totalChildrenCount: spChildren.length,
          visibleChildrenCount: brOpen ? spChildren.length : 0,
          hiddenChildrenCount: brHidden,
          totalDescendantCount: brDescCount,
          isExpanded: brOpen,
        });

        if (brOpen) {
          const spShort = getShortSpouseLabel(spEntry.spouse.fullName);
          for (const ch of spChildren) {
            if (visitedIds.has(ch.id)) continue;
            visitedIds.add(ch.id);
            childNodes.push(
              buildDownSubtree(
                ch,
                tier + 1,
                relDepth + 1,
                defaultMaxRelDepth,
                side,
                rootKind,
                member,
                {
                  parentSpouseId: spEntry.spouse.id,
                  parentSpouseIndex: spEntry.displayIndex,
                  parentSpouseName: spShort,
                  parentUsesSpouseCluster: true,
                  parentBranchKey: bKey,
                }
              )
            );
          }
        }
      }
    } else {
      if (isNodeOpen) {
        const spLookup = new Map<string, ResolvedTreeSpouse>();
        for (const e of spouseEntries) spLookup.set(e.spouse.id, e);
        for (const ch of rawChildren) {
          if (visitedIds.has(ch.id)) continue;
          visitedIds.add(ch.id);
          const otherId = resolveOtherParentId(member, ch);
          const matchedSp = otherId ? spLookup.get(otherId) : undefined;
          childNodes.push(
            buildDownSubtree(
              ch,
              tier + 1,
              relDepth + 1,
              defaultMaxRelDepth,
              side,
              rootKind,
              member,
              {
                parentSpouseId: matchedSp?.spouse.id ?? null,
                parentSpouseIndex:
                  spouseEntries.length >= 2 && matchedSp ? matchedSp.displayIndex : null,
                parentSpouseName:
                  spouseEntries.length >= 2 && matchedSp
                    ? getShortSpouseLabel(matchedSp.spouse.fullName)
                    : null,
                parentUsesSpouseCluster: false,
              }
            )
          );
        }
      } else {
        hiddenDownCount = rawChildren.length;
      }
    }

    return {
      member,
      tier,
      relDepth,
      side,
      role,
      roleLabel,
      halfSiblingTag: parentMeta?.halfSiblingTag ?? null,
      spouse: spouseEntries[0]?.spouse ?? null,
      spouseIsDivorced: Boolean(spouseEntries[0]?.isDivorced),
      spouseEntries,
      extraSpousesCount: Math.max(0, spouseEntries.length - 1),
      isMultiSpouseCluster: geom.isMultiSpouseCluster,
      spouseBranches,
      compactCoupleStacked: geom.compactCoupleStacked,
      isCoreCoupleRow: geom.isCoreCoupleRow,
      coupleSlotTemplates: geom.coupleSlotTemplates,
      heartOffX: geom.heartOffX,
      heartOffY: geom.heartOffY,
      heartIsDivorced: geom.heartIsDivorced,
      parentSpouseId: parentMeta?.parentSpouseId ?? null,
      parentSpouseIndex: parentMeta?.parentSpouseIndex ?? null,
      parentSpouseName: parentMeta?.parentSpouseName ?? null,
      parentUsesSpouseCluster: Boolean(parentMeta?.parentUsesSpouseCluster),
      parentBranchKey: parentMeta?.parentBranchKey,
      boxW: geom.boxW,
      boxH: geom.boxH,
      primaryOffX: geom.primaryOffX,
      primaryOffY: geom.primaryOffY,
      primaryW: geom.primaryW,
      primaryH: geom.primaryH,
      spouseOffX: geom.spouseOffX,
      spouseOffY: geom.spouseOffY,
      spouseW: geom.spouseW,
      spouseH: geom.spouseH,
      canExpandDown: rawChildren.length > 0,
      isCollapsedDown: rawChildren.length > 0 && childNodes.length === 0,
      hiddenDownCount,
      totalDownCount,
      children: childNodes,
      prelimX: 0,
      mod: 0,
      finalX: 0,
      finalY: 0,
    };
  };

  // Reingold-Tilford contour layout for any DownTreeNode (centered at root x = 0)
  const layoutDownSubtree = (
    root: DownTreeNode
  ): {
    minX: number;
    maxX: number;
    leftContour: number[];
    rightContour: number[];
  } => {
    const computeContours = (
      node: DownTreeNode
    ): { left: number[]; right: number[] } => {
      const halfW = node.boxW / 2;
      if (node.children.length === 0) {
        node.prelimX = 0;
        node.mod = 0;
        return { left: [-halfW], right: [halfW] };
      }

      const childContours = node.children.map((ch) => computeContours(ch));
      const placedShifts: number[] = [0];
      let combinedLeft = [...childContours[0].left];
      let combinedRight = [...childContours[0].right];

      for (let i = 1; i < node.children.length; i++) {
        const prevChild = node.children[i - 1];
        const curChild = node.children[i];
        const curC = childContours[i];
        const isDifferentSpouseGroup =
          node.isMultiSpouseCluster &&
          prevChild.parentBranchKey &&
          curChild.parentBranchKey &&
          prevChild.parentBranchKey !== curChild.parentBranchKey;
        const requiredGap = isDifferentSpouseGroup
          ? Math.round(cfg.SIB_GAP * 2.25)
          : cfg.SIB_GAP;

        const minOverlapDepth = Math.min(combinedRight.length, curC.left.length);
        let shift = 0;
        for (let d = 0; d < minOverlapDepth; d++) {
          const needed = combinedRight[d] + requiredGap - curC.left[d];
          if (needed > shift) shift = needed;
        }
        if (shift < requiredGap) shift = requiredGap;
        placedShifts.push(shift);

        const maxDepth = Math.max(combinedLeft.length, curC.left.length);
        const nextLeft: number[] = [];
        const nextRight: number[] = [];
        for (let d = 0; d < maxDepth; d++) {
          const l1 = d < combinedLeft.length ? combinedLeft[d] : Infinity;
          const l2 = d < curC.left.length ? curC.left[d] + shift : Infinity;
          nextLeft.push(Math.min(l1, l2));

          const r1 = d < combinedRight.length ? combinedRight[d] : -Infinity;
          const r2 = d < curC.right.length ? curC.right[d] + shift : -Infinity;
          nextRight.push(Math.max(r1, r2));
        }
        combinedLeft = nextLeft;
        combinedRight = nextRight;
      }

      const firstMid = placedShifts[0];
      const lastMid = placedShifts[placedShifts.length - 1];
      const childrenCenter = (firstMid + lastMid) / 2;

      for (let i = 0; i < node.children.length; i++) {
        node.children[i].prelimX = placedShifts[i] - childrenCenter;
      }

      const mergedLeft = [-halfW, ...combinedLeft.map((v) => v - childrenCenter)];
      const mergedRight = [halfW, ...combinedRight.map((v) => v - childrenCenter)];
      node.prelimX = 0;
      node.mod = 0;
      return { left: mergedLeft, right: mergedRight };
    };

    const contour = computeContours(root);

    const assignX = (node: DownTreeNode, centerAcc: number) => {
      node.finalX = centerAcc - node.boxW / 2;
      for (const ch of node.children) {
        assignX(ch, centerAcc + ch.prelimX);
      }
    };
    assignX(root, 0);

    let minX = Infinity;
    let maxX = -Infinity;
    const measureBounds = (node: DownTreeNode) => {
      if (node.finalX < minX) minX = node.finalX;
      if (node.finalX + node.boxW > maxX) maxX = node.finalX + node.boxW;
      for (const ch of node.children) measureBounds(ch);
    };
    measureBounds(root);

    return {
      minX,
      maxX,
      leftContour: contour.left,
      rightContour: contour.right,
    };
  };

  const shiftDownSubtree = (node: DownTreeNode, dx: number) => {
    node.finalX += dx;
    for (const ch of node.children) shiftDownSubtree(ch, dx);
  };

  // ==================== 2. BUILD FOCUS + DESCENDANTS (BOTTOM HALF) ====================
  const focusDirectChildren = getChildren(focus.id, activeMembers);
  let totalGrandchildrenCount = 0;
  for (const ch of focusDirectChildren) {
    totalGrandchildrenCount += getChildren(ch.id, activeMembers).length;
  }
  const focusDefaultDepth = totalGrandchildrenCount > 8 ? 1 : 2;

  const focusTree = buildDownSubtree(
    focus,
    0,
    0,
    focusDefaultDepth,
    'center',
    'focus',
    null
  );
  const focusLayout = layoutDownSubtree(focusTree);

  // ==================== 3. BUILD TIER 0 DUAL-WING SIBLINGS + MULTI-SPOUSE PARENT BRANCHES ====================
  const allSiblings = getSiblings(focus, activeMembers).filter(
    (s) => !visitedIds.has(s.id) && !focusSpouseIdSet.has(s.id)
  );
  const inLawSiblingsRaw = inLawSpouse
    ? getSiblings(inLawSpouse, activeMembers).filter(
        (s) => !visitedIds.has(s.id) && s.id !== focus.id && !focusSpouseIdSet.has(s.id)
      )
    : [];

  const olderSiblingTrees: DownTreeNode[] = [];
  const youngerSiblingTrees: DownTreeNode[] = [];
  const inLawSiblingTrees: DownTreeNode[] = [];
  const parentsTierBranchesRaw: TreeV2SpouseBranch[] = [];
  let hiddenSiblingsCount = 0;

  if (parentsIsMultiSpouse && parentsPrimary) {
    // Partition ALL Tier 0 members (Focus + siblings) by their other parent (each wife/husband of parentsPrimary)
    const visibleSpouses = parentsSpouseEntries.slice(0, 4);
    const visibleSpouseIds = new Set(visibleSpouses.map((e) => e.spouse.id));
    const buckets = new Map<string, Member[]>();
    for (const sp of visibleSpouses) buckets.set(sp.spouse.id, []);
    const unknownMembers: Member[] = [];

    const allTier0Members = [...allSiblings, focus].sort(compareBirthOrder);
    for (const mem of allTier0Members) {
      const otherId = resolveOtherParentId(parentsPrimary, mem);
      if (otherId && visibleSpouseIds.has(otherId)) {
        buckets.get(otherId)!.push(mem);
      } else {
        unknownMembers.push(mem);
      }
    }

    const focusOtherParentId = resolveOtherParentId(parentsPrimary, focus);
    const focusBranchKey =
      focusOtherParentId && visibleSpouseIds.has(focusOtherParentId)
        ? makeSpouseBranchKey(parentsPrimary.id, focusOtherParentId)
        : makeSpouseBranchKey(parentsPrimary.id, UNKNOWN_SPOUSE_BRANCH_ID);

    interface OrderedTier0Entry {
      member: Member;
      branchKey: string;
      parentSpouseId: string;
      parentSpouseIndex: number | null;
      parentSpouseName: string | null;
    }

    const orderedVisibleTier0: OrderedTier0Entry[] = [];

    // Unknown bucket (if any)
    if (unknownMembers.length > 0) {
      const bKey = makeSpouseBranchKey(parentsPrimary.id, UNKNOWN_SPOUSE_BRANCH_ID);
      const isFocusBucket = bKey === focusBranchKey;
      const sibsInBucket = unknownMembers.filter((m) => m.id !== focus.id);
      const defaultOpen = isFocusBucket ? showSiblings : showSiblings && allSiblings.length <= 5;
      const brOpen = collapsedMap[bKey] ? false : expandedMap[bKey] ? true : defaultOpen;

      const visibleList = brOpen
        ? unknownMembers
        : isFocusBucket
          ? [focus]
          : [];
      const hiddenCount = brOpen ? 0 : sibsInBucket.length;
      hiddenSiblingsCount += hiddenCount;

      parentsTierBranchesRaw.push({
        spouseId: UNKNOWN_SPOUSE_BRANCH_ID,
        branchKey: bKey,
        spouse: null,
        isDivorced: false,
        displayIndex: 0,
        roleShortLabel: 'Con chung',
        slotX: 0,
        slotY: 0,
        slotW: 0,
        slotH: 0,
        toggleX: 0,
        toggleY: 0,
        outX: 0,
        outY: 0,
        totalChildrenCount: unknownMembers.length,
        visibleChildrenCount: visibleList.length,
        hiddenChildrenCount: hiddenCount,
        totalDescendantCount: sibsInBucket.length,
        isExpanded: brOpen,
      });

      for (const m of visibleList) {
        orderedVisibleTier0.push({
          member: m,
          branchKey: bKey,
          parentSpouseId: UNKNOWN_SPOUSE_BRANCH_ID,
          parentSpouseIndex: null,
          parentSpouseName: null,
        });
      }
    }

    // Visible spouse slots (Wife 1, Wife 2, ...)
    for (const spEntry of visibleSpouses) {
      const bKey = makeSpouseBranchKey(parentsPrimary.id, spEntry.spouse.id);
      const bucketMembers = buckets.get(spEntry.spouse.id) ?? [];
      const isFocusBucket = bKey === focusBranchKey;
      const sibsInBucket = bucketMembers.filter((m) => m.id !== focus.id);
      const defaultOpen = isFocusBucket ? showSiblings : showSiblings && allSiblings.length <= 5;
      const brOpen = collapsedMap[bKey] ? false : expandedMap[bKey] ? true : defaultOpen;

      const visibleList = brOpen
        ? bucketMembers
        : isFocusBucket
          ? [focus]
          : [];
      const hiddenCount = brOpen ? 0 : sibsInBucket.length;
      hiddenSiblingsCount += hiddenCount;

      parentsTierBranchesRaw.push({
        spouseId: spEntry.spouse.id,
        branchKey: bKey,
        spouse: spEntry.spouse,
        isDivorced: spEntry.isDivorced,
        displayIndex: spEntry.displayIndex,
        roleShortLabel: spEntry.roleShortLabel,
        slotX: 0,
        slotY: 0,
        slotW: 0,
        slotH: 0,
        toggleX: 0,
        toggleY: 0,
        outX: 0,
        outY: 0,
        totalChildrenCount: bucketMembers.length,
        visibleChildrenCount: visibleList.length,
        hiddenChildrenCount: hiddenCount,
        totalDescendantCount: isFocusBucket ? sibsInBucket.length : bucketMembers.length,
        isExpanded: brOpen,
      });

      const spShort = getShortSpouseLabel(spEntry.spouse.fullName);
      for (const m of visibleList) {
        orderedVisibleTier0.push({
          member: m,
          branchKey: bKey,
          parentSpouseId: spEntry.spouse.id,
          parentSpouseIndex: spEntry.displayIndex,
          parentSpouseName: spShort,
        });
      }
    }

    // Tag Focus with its parent branch metadata
    const focusEntryIdx = orderedVisibleTier0.findIndex((e) => e.member.id === focus.id);
    if (focusEntryIdx >= 0) {
      const fEntry = orderedVisibleTier0[focusEntryIdx];
      focusTree.parentBranchKey = fEntry.branchKey;
      focusTree.parentSpouseId = fEntry.parentSpouseId;
      focusTree.parentSpouseIndex = fEntry.parentSpouseIndex;
      focusTree.parentSpouseName = fEntry.parentSpouseName;
      focusTree.parentUsesSpouseCluster = true;

      if (hasActiveInLawWing) {
        // V4 ZERO-CROSSING DUAL-WING AXIS: place ALL of Focus's siblings strictly LEFT of Focus Couple
        const allLeftEntries = orderedVisibleTier0.filter((e) => e.member.id !== focus.id);
        let cursorLeft = focusLayout.minX;
        let prevBranchKey = fEntry.branchKey;
        for (let i = allLeftEntries.length - 1; i >= 0; i--) {
          const entry = allLeftEntries[i];
          const sib = entry.member;
          if (visitedIds.has(sib.id)) continue;
          visitedIds.add(sib.id);
          const gap =
            entry.branchKey !== prevBranchKey
              ? Math.round(cfg.SIB_GAP * 2.25)
              : i === allLeftEntries.length - 1
                ? cfg.SIB_GAP + 6
                : cfg.SIB_GAP;
          cursorLeft -= gap;
          const halfTag = getHalfSiblingTag(focus, sib);
          const sibTree = buildDownSubtree(sib, 0, 0, 0, 'center', 'sibling', null, {
            halfSiblingTag: halfTag,
            parentBranchKey: entry.branchKey,
            parentSpouseId: entry.parentSpouseId,
            parentSpouseIndex: entry.parentSpouseIndex,
            parentSpouseName: entry.parentSpouseName,
            parentUsesSpouseCluster: true,
          });
          const sibLayout = layoutDownSubtree(sibTree);
          const dx = cursorLeft - sibLayout.maxX;
          shiftDownSubtree(sibTree, dx);
          cursorLeft = sibLayout.minX + dx;
          prevBranchKey = entry.branchKey;
          olderSiblingTrees.unshift(sibTree);
        }
      } else {
        // Balanced Centering (no active In-Law wing): before Focus left, after Focus right
        let cursorLeft = focusLayout.minX;
        let prevBranchKey = fEntry.branchKey;
        for (let i = focusEntryIdx - 1; i >= 0; i--) {
          const entry = orderedVisibleTier0[i];
          const sib = entry.member;
          if (visitedIds.has(sib.id)) continue;
          visitedIds.add(sib.id);
          const gap =
            entry.branchKey !== prevBranchKey
              ? Math.round(cfg.SIB_GAP * 2.25)
              : i === focusEntryIdx - 1
                ? cfg.SIB_GAP + 6
                : cfg.SIB_GAP;
          cursorLeft -= gap;
          const halfTag = getHalfSiblingTag(focus, sib);
          const sibTree = buildDownSubtree(sib, 0, 0, 0, 'center', 'sibling', null, {
            halfSiblingTag: halfTag,
            parentBranchKey: entry.branchKey,
            parentSpouseId: entry.parentSpouseId,
            parentSpouseIndex: entry.parentSpouseIndex,
            parentSpouseName: entry.parentSpouseName,
            parentUsesSpouseCluster: true,
          });
          const sibLayout = layoutDownSubtree(sibTree);
          const dx = cursorLeft - sibLayout.maxX;
          shiftDownSubtree(sibTree, dx);
          cursorLeft = sibLayout.minX + dx;
          prevBranchKey = entry.branchKey;
          olderSiblingTrees.unshift(sibTree);
        }

        let cursorRight = focusLayout.maxX;
        prevBranchKey = fEntry.branchKey;
        for (let i = focusEntryIdx + 1; i < orderedVisibleTier0.length; i++) {
          const entry = orderedVisibleTier0[i];
          const sib = entry.member;
          if (visitedIds.has(sib.id)) continue;
          visitedIds.add(sib.id);
          const gap =
            entry.branchKey !== prevBranchKey
              ? Math.round(cfg.SIB_GAP * 2.25)
              : i === focusEntryIdx + 1
                ? cfg.SIB_GAP + 6
                : cfg.SIB_GAP;
          cursorRight += gap;
          const halfTag = getHalfSiblingTag(focus, sib);
          const sibTree = buildDownSubtree(sib, 0, 0, 0, 'center', 'sibling', null, {
            halfSiblingTag: halfTag,
            parentBranchKey: entry.branchKey,
            parentSpouseId: entry.parentSpouseId,
            parentSpouseIndex: entry.parentSpouseIndex,
            parentSpouseName: entry.parentSpouseName,
            parentUsesSpouseCluster: true,
          });
          const sibLayout = layoutDownSubtree(sibTree);
          const dx = cursorRight - sibLayout.minX;
          shiftDownSubtree(sibTree, dx);
          cursorRight = sibLayout.maxX + dx;
          prevBranchKey = entry.branchKey;
          youngerSiblingTrees.push(sibTree);
        }
      }
    }
  } else if (showSiblings && allSiblings.length > 0) {
    if (hasActiveInLawWing) {
      // V4 ZERO-CROSSING DUAL-WING AXIS: pack ALL Focus siblings chronologically strictly LEFT of Focus Couple
      const sortedFocusSibs = [...allSiblings].sort(compareBirthOrder);
      let cursorLeft = focusLayout.minX - cfg.SIB_GAP - 6;
      for (let i = sortedFocusSibs.length - 1; i >= 0; i--) {
        const sib = sortedFocusSibs[i];
        if (visitedIds.has(sib.id)) continue;
        visitedIds.add(sib.id);
        const halfTag = getHalfSiblingTag(focus, sib);
        const sibTree = buildDownSubtree(sib, 0, 0, 0, 'center', 'sibling', null, {
          halfSiblingTag: halfTag,
        });
        const sibLayout = layoutDownSubtree(sibTree);
        const dx = cursorLeft - sibLayout.maxX;
        shiftDownSubtree(sibTree, dx);
        cursorLeft = sibLayout.minX + dx - cfg.SIB_GAP;
        olderSiblingTrees.unshift(sibTree);
      }
    } else {
      // Classic single-spouse balanced layout when no In-Law wing: older left, younger right
      const olderSiblingsRaw: Member[] = [];
      const youngerSiblingsRaw: Member[] = [];
      for (const sib of allSiblings) {
        const isOlder =
          focus.birthYear && sib.birthYear
            ? sib.birthYear < focus.birthYear
            : (sib.birthOrder ?? 99) < (focus.birthOrder ?? 99);
        if (isOlder) olderSiblingsRaw.push(sib);
        else youngerSiblingsRaw.push(sib);
      }

      let cursorLeft = focusLayout.minX - cfg.SIB_GAP - 6;
      for (let i = olderSiblingsRaw.length - 1; i >= 0; i--) {
        const sib = olderSiblingsRaw[i];
        if (visitedIds.has(sib.id)) continue;
        visitedIds.add(sib.id);
        const halfTag = getHalfSiblingTag(focus, sib);
        const sibTree = buildDownSubtree(sib, 0, 0, 0, 'center', 'sibling', null, {
          halfSiblingTag: halfTag,
        });
        const sibLayout = layoutDownSubtree(sibTree);
        const dx = cursorLeft - sibLayout.maxX;
        shiftDownSubtree(sibTree, dx);
        cursorLeft = sibLayout.minX + dx - cfg.SIB_GAP;
        olderSiblingTrees.unshift(sibTree);
      }

      let cursorRight = focusLayout.maxX + cfg.SIB_GAP + 6;
      for (const sib of youngerSiblingsRaw) {
        if (visitedIds.has(sib.id)) continue;
        visitedIds.add(sib.id);
        const halfTag = getHalfSiblingTag(focus, sib);
        const sibTree = buildDownSubtree(sib, 0, 0, 0, 'center', 'sibling', null, {
          halfSiblingTag: halfTag,
        });
        const sibLayout = layoutDownSubtree(sibTree);
        const dx = cursorRight - sibLayout.minX;
        shiftDownSubtree(sibTree, dx);
        cursorRight = sibLayout.maxX + dx + cfg.SIB_GAP;
        youngerSiblingTrees.push(sibTree);
      }
    }
  } else {
    hiddenSiblingsCount = allSiblings.length;
  }

  // V4 RIGHT-WING IN-LAW SIBLINGS (Anh/Chị/Em vợ hoặc chồng) strictly to the RIGHT of Focus Couple
  if (hasActiveInLawWing && showInLawSiblings && inLawSiblingsRaw.length > 0 && inLawSpouse) {
    const sortedInLawSibs = [...inLawSiblingsRaw].sort(compareBirthOrder);
    let cursorRight = focusLayout.maxX + cfg.SIB_GAP + 6;
    for (const sib of sortedInLawSibs) {
      if (visitedIds.has(sib.id)) continue;
      visitedIds.add(sib.id);
      const halfTag = getHalfSiblingTag(inLawSpouse, sib);
      const sibTree = buildDownSubtree(sib, 0, 0, 0, 'inlaw', 'inlaw_sibling', null, {
        halfSiblingTag: halfTag,
      });
      const sibLayout = layoutDownSubtree(sibTree);
      const dx = cursorRight - sibLayout.minX;
      shiftDownSubtree(sibTree, dx);
      cursorRight = sibLayout.maxX + dx + cfg.SIB_GAP;
      inLawSiblingTrees.push(sibTree);
    }
  }

  // ==================== 4. BUILD UNIFIED ANCESTOR CLUSTER UNITS (TOP HALF + IN-LAW BRANCH) ====================
  const ancestorPlacedIds = new Set<string>();

  const shiftAncestorUnit = (unit: AncestorClusterUnit, dx: number) => {
    unit.x += dx;
    unit.anchorX += dx;
    unit.minX += dx;
    unit.maxX += dx;
    for (const [t, v] of unit.minXByTier.entries()) unit.minXByTier.set(t, v + dx);
    for (const [t, v] of unit.maxXByTier.entries()) unit.maxXByTier.set(t, v + dx);
    if (unit.leftUpper) shiftAncestorUnit(unit.leftUpper, dx);
    if (unit.rightUpper) shiftAncestorUnit(unit.rightUpper, dx);
  };

  const buildAncestorClusterUnit = (
    fatherRaw: Member | null,
    motherRaw: Member | null,
    tier: number,
    unitSide: HourglassSide,
    allowExpandPrimary: boolean,
    allowExpandBioPartner: boolean,
    customInLawSuffix?: string
  ): AncestorClusterUnit | null => {
    const f = fatherRaw && !ancestorPlacedIds.has(fatherRaw.id) ? fatherRaw : null;
    const m = motherRaw && !ancestorPlacedIds.has(motherRaw.id) ? motherRaw : null;
    if (!f && !m) return null;

    const primary = (f ?? m)!;
    const bioPartner = f && m ? m : null;

    ancestorPlacedIds.add(primary.id);
    if (bioPartner) ancestorPlacedIds.add(bioPartner.id);

    const primarySide: HourglassSide =
      unitSide === 'inlaw' ? 'inlaw' : tier === -1 ? 'paternal' : unitSide;
    const bioSide: HourglassSide =
      unitSide === 'inlaw' ? 'inlaw' : tier === -1 ? 'maternal' : unitSide;

    const spouseEntries = resolveAncestorSpouseEntries(primary, bioPartner);
    for (const sp of spouseEntries) {
      ancestorPlacedIds.add(sp.spouse.id);
    }

    // Role labels for primary & biological partner
    const primaryRole = getAncestorRoleLabel(tier, primary.gender, primarySide, customInLawSuffix);
    const bioRole = bioPartner
      ? getAncestorRoleLabel(tier, bioPartner.gender, bioSide, customInLawSuffix)
      : null;

    const effectiveShowSpouses = showSpouses || Boolean(bioPartner);
    const geom = measureCoreCoupleGeometry({
      primary,
      spouseEntries,
      showSpouses: effectiveShowSpouses,
      compact,
      primaryRoleLabel: primaryRole,
      bioSpouseId: bioPartner?.id ?? null,
      bioSpouseRoleLabel: bioRole,
      lineageMap,
    });

    const pf = getMemberById(activeMembers, primary.fatherId);
    const pm = getMemberById(activeMembers, primary.motherId);
    const primaryUpParentsCount = (pf ? 1 : 0) + (pm ? 1 : 0);
    const primaryCanExpandUp = primaryUpParentsCount > 0;
    const shouldExpandPrimary = Boolean(
      allowExpandPrimary && primaryCanExpandUp && expandedAncestors[primary.id]
    );

    const bf = bioPartner ? getMemberById(activeMembers, bioPartner.fatherId) : null;
    const bm = bioPartner ? getMemberById(activeMembers, bioPartner.motherId) : null;
    const bioUpParentsCount = (bf ? 1 : 0) + (bm ? 1 : 0);
    const bioCanExpandUp = bioUpParentsCount > 0;
    const shouldExpandBio = Boolean(
      bioPartner && allowExpandBioPartner && bioCanExpandUp && expandedAncestors[bioPartner.id]
    );

    const leftUpper = shouldExpandPrimary
      ? buildAncestorClusterUnit(
          pf ?? null,
          pm ?? null,
          tier - 1,
          primarySide,
          true,
          true,
          customInLawSuffix
        )
      : null;
    const rightUpper = shouldExpandBio
      ? buildAncestorClusterUnit(
          bf ?? null,
          bm ?? null,
          tier - 1,
          bioSide,
          true,
          true,
          customInLawSuffix
        )
      : null;

    // Center this unified cluster around x = 0
    const unitX = -geom.boxW / 2;
    const primaryAnchorLocal =
      geom.coupleSlotTemplates[0] !== undefined
        ? unitX + geom.coupleSlotTemplates[0].topAnchorOffX
        : -(compact ? 36 : 44);
    const bioTemplate = bioPartner
      ? geom.coupleSlotTemplates.find((s) => s.member.id === bioPartner.id)
      : undefined;
    const bioAnchorLocal =
      bioTemplate !== undefined ? unitX + bioTemplate.topAnchorOffX : compact ? 36 : 44;

    if (leftUpper && rightUpper) {
      shiftAncestorUnit(leftUpper, primaryAnchorLocal - leftUpper.anchorX);
      shiftAncestorUnit(rightUpper, bioAnchorLocal - rightUpper.anchorX);

      let maxPush = 0;
      for (const [t, lMax] of leftUpper.maxXByTier.entries()) {
        const rMin = rightUpper.minXByTier.get(t);
        if (rMin !== undefined) {
          const needed = lMax + cfg.ANCESTOR_TREE_GAP - rMin;
          if (needed > maxPush) maxPush = needed;
        }
      }
      if (maxPush > 0) {
        shiftAncestorUnit(leftUpper, -maxPush / 2);
        shiftAncestorUnit(rightUpper, maxPush / 2);
      }
    } else if (leftUpper) {
      shiftAncestorUnit(leftUpper, primaryAnchorLocal - leftUpper.anchorX);
    } else if (rightUpper) {
      shiftAncestorUnit(rightUpper, bioAnchorLocal - rightUpper.anchorX);
    }

    const minXByTier = new Map<number, number>();
    const maxXByTier = new Map<number, number>();
    const recordTierSpan = (t: number, x1: number, x2: number) => {
      const prevMin = minXByTier.get(t);
      const prevMax = maxXByTier.get(t);
      minXByTier.set(t, prevMin === undefined ? x1 : Math.min(prevMin, x1));
      maxXByTier.set(t, prevMax === undefined ? x2 : Math.max(prevMax, x2));
    };

    recordTierSpan(tier, unitX, unitX + geom.boxW);
    if (leftUpper) {
      for (const [t, v] of leftUpper.minXByTier.entries()) {
        recordTierSpan(t, v, leftUpper.maxXByTier.get(t)!);
      }
    }
    if (rightUpper) {
      for (const [t, v] of rightUpper.minXByTier.entries()) {
        recordTierSpan(t, v, rightUpper.maxXByTier.get(t)!);
      }
    }

    let minX = Infinity;
    let maxX = -Infinity;
    for (const v of minXByTier.values()) minX = Math.min(minX, v);
    for (const v of maxXByTier.values()) maxX = Math.max(maxX, v);

    let combinedRoleLabel = primaryRole;
    if (bioPartner) {
      if (unitSide === 'inlaw') {
        if (tier === -1) combinedRoleLabel = `Bố Mẹ ${customInLawSuffix || 'vợ'}`;
        else if (tier === -2) combinedRoleLabel = `Ông Bà bên ${customInLawSuffix || 'vợ'}`;
        else if (tier === -3) combinedRoleLabel = `Cụ bên ${customInLawSuffix || 'vợ'}`;
      } else if (tier === -1) {
        combinedRoleLabel = 'Cha & Mẹ';
      } else if (tier === -2) {
        combinedRoleLabel = unitSide === 'maternal' ? 'Ông Bà ngoại' : 'Ông Bà nội';
      } else if (tier === -3) {
        combinedRoleLabel = unitSide === 'maternal' ? 'Cụ ngoại' : 'Cụ nội';
      } else if (tier === -4) {
        combinedRoleLabel = unitSide === 'maternal' ? 'Kỵ ngoại' : 'Kỵ nội';
      }
    }

    return {
      tier,
      side: unitSide,
      primary,
      bioPartner,
      primarySide,
      bioSide,
      roleLabel: combinedRoleLabel,
      bioSpouseRoleLabel: bioRole,
      spouseEntries,
      visibleClusterSpouses: geom.visibleClusterSpouses,
      isMultiSpouseCluster: geom.isMultiSpouseCluster,
      compactCoupleStacked: geom.compactCoupleStacked,
      isCoreCoupleRow: geom.isCoreCoupleRow,
      coupleSlotTemplates: geom.coupleSlotTemplates,
      heartOffX: geom.heartOffX,
      heartOffY: geom.heartOffY,
      heartIsDivorced: geom.heartIsDivorced,
      primaryCanExpandUp,
      primaryIsExpandedUp: Boolean(leftUpper),
      primaryUpParentsCount,
      bioCanExpandUp,
      bioIsExpandedUp: Boolean(rightUpper),
      bioUpParentsCount,
      boxW: geom.boxW,
      boxH: geom.boxH,
      primaryOffX: geom.primaryOffX,
      primaryOffY: geom.primaryOffY,
      primaryW: geom.primaryW,
      primaryH: geom.primaryH,
      spouseOffX: geom.spouseOffX,
      spouseOffY: geom.spouseOffY,
      spouseW: geom.spouseW,
      spouseH: geom.spouseH,
      leftUpper,
      rightUpper,
      x: unitX,
      anchorX: 0,
      minX,
      maxX,
      minXByTier,
      maxXByTier,
    };
  };

  const parentsClusterUnit =
    showParents && hasParents
      ? buildAncestorClusterUnit(
          father ?? null,
          mother ?? null,
          -1,
          'center',
          true,
          showMaternalSide
        )
      : null;

  // Compute exact Focus Couple central symmetry axis & left/right head anchors
  const focusPrimaryTopAnchorX =
    focusTree.isCoreCoupleRow && focusTree.coupleSlotTemplates[0]
      ? focusTree.finalX + focusTree.coupleSlotTemplates[0].topAnchorOffX
      : focusTree.finalX + focusTree.primaryOffX + focusTree.primaryW / 2;
  const focusInLawSlotTemplate =
    focusTree.isCoreCoupleRow && inLawSpouse
      ? focusTree.coupleSlotTemplates.find((s) => s.member.id === inLawSpouse.id) ?? null
      : null;
  const focusInLawTopAnchorX = focusInLawSlotTemplate
    ? focusTree.finalX + focusInLawSlotTemplate.topAnchorOffX
    : focusTree.finalX + focusTree.boxW - (compact ? 18 : 26);
  const focusAxisX =
    focusTree.isCoreCoupleRow && focusTree.heartOffX !== null
      ? focusTree.finalX + focusTree.heartOffX
      : focusTree.finalX + focusTree.boxW / 2;

  // Balanced Centering: center parentsClusterUnit cleanly over Focus's family wing
  let tier0LeftWingCenterX = focusPrimaryTopAnchorX;
  if (olderSiblingTrees.length > 0 || youngerSiblingTrees.length > 0) {
    const tier0First = olderSiblingTrees.length > 0 ? olderSiblingTrees[0] : focusTree;
    const tier0Last =
      youngerSiblingTrees.length > 0
        ? youngerSiblingTrees[youngerSiblingTrees.length - 1]
        : focusTree;
    const firstCx =
      tier0First === focusTree
        ? focusPrimaryTopAnchorX
        : tier0First.finalX + tier0First.primaryOffX + tier0First.primaryW / 2;
    const lastCx =
      tier0Last === focusTree
        ? focusPrimaryTopAnchorX
        : tier0Last.finalX + tier0Last.primaryOffX + tier0Last.primaryW / 2;
    tier0LeftWingCenterX = (firstCx + lastCx) / 2;
  }

  if (parentsClusterUnit) {
    shiftAncestorUnit(parentsClusterUnit, tier0LeftWingCenterX - parentsClusterUnit.anchorX);
    // In Dual-Wing mode, keep Tier -1 Cha ♥ Mẹ cleanly on the LEFT side of the central heart axis
    // so Cha ♥ Mẹ and Bố ♥ Mẹ vợ/chồng form a crisp mirror symmetry over [Bản thân ♥ Vợ/Chồng]!
    if (hasActiveInLawWing) {
      const maxAllowedTier1Right = focusAxisX - cfg.ANCESTOR_TREE_GAP / 2;
      const curTier1Right = parentsClusterUnit.x + parentsClusterUnit.boxW;
      if (curTier1Right > maxAllowedTier1Right) {
        shiftAncestorUnit(parentsClusterUnit, maxAllowedTier1Right - curTier1Right);
      }
    }
  }

  // ==================== 5. BUILD COLLATERAL SUBTREES + SYMMETRIC IN-LAW WING ====================
  const paternalAuRaw = father
    ? getSiblings(father, activeMembers).filter(
        (m) => !visitedIds.has(m.id) && !ancestorPlacedIds.has(m.id) && !focusSpouseIdSet.has(m.id)
      )
    : [];
  const maternalAuRaw = mother
    ? getSiblings(mother, activeMembers).filter(
        (m) => !visitedIds.has(m.id) && !ancestorPlacedIds.has(m.id) && !focusSpouseIdSet.has(m.id)
      )
    : [];

  const hasMaternalAncestors = Boolean(mother && (mother.fatherId || mother.motherId));
  const hasMaternalBranchData = Boolean(
    mother && (hasMaternalAncestors || maternalAuRaw.length > 0)
  );

  // Per-tier occupied spans guarantee 0 AABB overlap across every tier!
  const occupiedMinXByTier = new Map<number, number>();
  const occupiedMaxXByTier = new Map<number, number>();
  const recordOccupied = (tier: number, x1: number, x2: number) => {
    const pMin = occupiedMinXByTier.get(tier);
    const pMax = occupiedMaxXByTier.get(tier);
    occupiedMinXByTier.set(tier, pMin === undefined ? x1 : Math.min(pMin, x1));
    occupiedMaxXByTier.set(tier, pMax === undefined ? x2 : Math.max(pMax, x2));
  };

  const recordDownOccupied = (node: DownTreeNode) => {
    recordOccupied(node.tier, node.finalX, node.finalX + node.boxW);
    for (const ch of node.children) recordDownOccupied(ch);
  };
  recordDownOccupied(focusTree);
  for (const t of olderSiblingTrees) recordDownOccupied(t);
  for (const t of youngerSiblingTrees) recordDownOccupied(t);
  for (const t of inLawSiblingTrees) recordDownOccupied(t);

  if (parentsClusterUnit) {
    for (const [t, x1] of parentsClusterUnit.minXByTier.entries()) {
      recordOccupied(t, x1, parentsClusterUnit.maxXByTier.get(t)!);
    }
  }

  // Reserve room on Tier 0 for (+N ACE / − ACE) chip before packing collaterals
  if (allSiblings.length > 0) {
    const allOpen = showSiblings && hiddenSiblingsCount === 0;
    const sibLabelPreview = allOpen
      ? '− ACE'
      : `+${hiddenSiblingsCount > 0 ? hiddenSiblingsCount : allSiblings.length} ACE`;
    const sibChipWPreview = Math.max(66, sibLabelPreview.length * 6.8 + 18);
    if (hasActiveInLawWing) {
      const leftmostLeftWing =
        olderSiblingTrees.length > 0 ? olderSiblingTrees[0] : focusTree;
      const chipEndX = leftmostLeftWing.finalX - 14;
      recordOccupied(0, chipEndX - sibChipWPreview - 8, chipEndX + 4);
    } else {
      const rightmostTier0Preview =
        youngerSiblingTrees.length > 0
          ? youngerSiblingTrees[youngerSiblingTrees.length - 1]
          : focusTree;
      const chipStartX = rightmostTier0Preview.finalX + rightmostTier0Preview.boxW + 14;
      recordOccupied(0, chipStartX - 4, chipStartX + sibChipWPreview + 8);
    }
  }

  // Reserve room on Tier 0 Right Wing for (+N ACE vợ/chồng / − ACE vợ/chồng) chip
  if (hasActiveInLawWing && inLawSiblingsRaw.length > 0) {
    const ilSibLabelPreview = showInLawSiblings
      ? `− ACE ${inLawSuffix}`
      : `+${inLawSiblingsRaw.length} ACE ${inLawSuffix}`;
    const ilSibChipW = Math.max(78, ilSibLabelPreview.length * 6.6 + 18);
    const rightmostRightWing =
      inLawSiblingTrees.length > 0
        ? inLawSiblingTrees[inLawSiblingTrees.length - 1]
        : focusTree;
    const chipStartX = rightmostRightWing.finalX + rightmostRightWing.boxW + 14;
    recordOccupied(0, chipStartX - 4, chipStartX + ilSibChipW + 8);
  }

  const collectDownBoundsByTier = (
    node: DownTreeNode,
    minMap: Map<number, number>,
    maxMap: Map<number, number>
  ) => {
    const pMin = minMap.get(node.tier);
    const pMax = maxMap.get(node.tier);
    minMap.set(node.tier, pMin === undefined ? node.finalX : Math.min(pMin, node.finalX));
    maxMap.set(
      node.tier,
      pMax === undefined ? node.finalX + node.boxW : Math.max(pMax, node.finalX + node.boxW)
    );
    for (const ch of node.children) collectDownBoundsByTier(ch, minMap, maxMap);
  };

  const paternalAuTrees: DownTreeNode[] = [];
  const maternalAuTrees: DownTreeNode[] = [];

  if (effectiveShowPaternalAU && paternalAuRaw.length > 0 && father && parentsClusterUnit) {
    for (let i = paternalAuRaw.length - 1; i >= 0; i--) {
      const au = paternalAuRaw[i];
      if (visitedIds.has(au.id)) continue;
      visitedIds.add(au.id);
      const halfTag = getHalfSiblingTag(father, au);
      const auTree = buildDownSubtree(au, -1, 0, 0, 'paternal', 'paternal_au', null, {
        halfSiblingTag: halfTag,
      });
      const auLayout = layoutDownSubtree(auTree);
      const auMin = new Map<number, number>();
      const auMax = new Map<number, number>();
      collectDownBoundsByTier(auTree, auMin, auMax);

      let dx = Infinity;
      for (const [t, rightEdge] of auMax.entries()) {
        const occMin = occupiedMinXByTier.get(t);
        if (occMin !== undefined) {
          const gap = t === -1 && paternalAuTrees.length === 0 ? cfg.COLLATERAL_GAP : cfg.SIB_GAP;
          const candidate = occMin - gap - rightEdge;
          if (candidate < dx) dx = candidate;
        }
      }
      if (!Number.isFinite(dx)) {
        dx = parentsClusterUnit.x - cfg.COLLATERAL_GAP - auLayout.maxX;
      }
      shiftDownSubtree(auTree, dx);
      for (const [t, x1] of auMin.entries()) {
        recordOccupied(t, x1 + dx, auMax.get(t)! + dx);
      }
      paternalAuTrees.unshift(auTree);
    }
  }

  if (effectiveShowMaternalAU && maternalAuRaw.length > 0 && mother && parentsClusterUnit) {
    for (const au of maternalAuRaw) {
      if (visitedIds.has(au.id)) continue;
      visitedIds.add(au.id);
      const halfTag = getHalfSiblingTag(mother, au);
      const auTree = buildDownSubtree(au, -1, 0, 0, 'maternal', 'maternal_au', null, {
        halfSiblingTag: halfTag,
      });
      const auLayout = layoutDownSubtree(auTree);
      const auMin = new Map<number, number>();
      const auMax = new Map<number, number>();
      collectDownBoundsByTier(auTree, auMin, auMax);

      let dx = -Infinity;
      for (const [t, leftEdge] of auMin.entries()) {
        const occMax = occupiedMaxXByTier.get(t);
        if (occMax !== undefined) {
          const gap = t === -1 && maternalAuTrees.length === 0 ? cfg.COLLATERAL_GAP : cfg.SIB_GAP;
          const candidate = occMax + gap - leftEdge;
          if (candidate > dx) dx = candidate;
        }
      }
      if (!Number.isFinite(dx)) {
        dx = parentsClusterUnit.x + parentsClusterUnit.boxW + cfg.COLLATERAL_GAP - auLayout.minX;
      }
      shiftDownSubtree(auTree, dx);
      for (const [t, x1] of auMin.entries()) {
        recordOccupied(t, x1 + dx, auMax.get(t)! + dx);
      }
      maternalAuTrees.push(auTree);
    }
  }

  // Reserve room on Tier -1 right side for `+Bên ngoại` or `+N Cậu/Dì` chip before placing In-Law branch!
  if (parentsClusterUnit && mother && hasMaternalBranchData) {
    const rightTier1Max = occupiedMaxXByTier.get(-1);
    if (rightTier1Max !== undefined) {
      const chipReserveW = !showMaternalSide ? 112 : maternalAuRaw.length > 0 ? 116 : 0;
      if (chipReserveW > 0) {
        recordOccupied(-1, rightTier1Max, rightTier1Max + chipReserveW);
      }
    }
  }

  // V4 Symmetric Right-Wing In-Law Ancestor Tree (mirrors Cha ♥ Mẹ cleanly across focusAxisX)
  const inLawClusterUnit =
    hasActiveInLawWing && inLawSpouse && (ilFather || ilMother)
      ? buildAncestorClusterUnit(
          ilFather ?? null,
          ilMother ?? null,
          -1,
          'inlaw',
          true,
          true,
          inLawSuffix
        )
      : null;

  if (inLawClusterUnit) {
    const rightmostInLawSib =
      inLawSiblingTrees.length > 0 ? inLawSiblingTrees[inLawSiblingTrees.length - 1] : null;
    const rightWingEndCx = rightmostInLawSib
      ? rightmostInLawSib.finalX + rightmostInLawSib.primaryOffX + rightmostInLawSib.primaryW / 2
      : focusInLawTopAnchorX;
    const desiredRightWingCenterX = (focusInLawTopAnchorX + rightWingEndCx) / 2;

    let dx = desiredRightWingCenterX - inLawClusterUnit.anchorX;
    // Enforce mirror symmetry around focusAxisX when parents are also visible
    if (parentsClusterUnit) {
      const minAllowedTier1Left = focusAxisX + cfg.ANCESTOR_TREE_GAP / 2;
      if (inLawClusterUnit.x + dx < minAllowedTier1Left) {
        dx = minAllowedTier1Left - inLawClusterUnit.x;
      }
    }
    // Enforce guaranteed zero AABB overlap across every upper tier (Tier -1, -2, -3...)
    for (const [t, ilMin] of inLawClusterUnit.minXByTier.entries()) {
      const occMax = occupiedMaxXByTier.get(t);
      if (occMax !== undefined) {
        const candidate = occMax + cfg.ANCESTOR_TREE_GAP + 10 - ilMin;
        if (candidate > dx) dx = candidate;
      }
    }
    shiftAncestorUnit(inLawClusterUnit, dx);
    for (const [t, x1] of inLawClusterUnit.minXByTier.entries()) {
      recordOccupied(t, x1, inLawClusterUnit.maxXByTier.get(t)!);
    }
  }

  // ==================== 6. COMPUTE UNIFORM TIER Y COORDINATES ====================
  const maxBoxHByTier = new Map<number, number>();
  const recordTierH = (tier: number, h: number) => {
    const prev = maxBoxHByTier.get(tier) ?? 0;
    if (h > prev) maxBoxHByTier.set(tier, h);
  };

  const scanDownHeights = (node: DownTreeNode) => {
    recordTierH(node.tier, node.boxH);
    for (const ch of node.children) scanDownHeights(ch);
  };
  scanDownHeights(focusTree);
  for (const t of olderSiblingTrees) scanDownHeights(t);
  for (const t of youngerSiblingTrees) scanDownHeights(t);
  for (const t of inLawSiblingTrees) scanDownHeights(t);
  for (const t of paternalAuTrees) scanDownHeights(t);
  for (const t of maternalAuTrees) scanDownHeights(t);

  const scanAncestorUnitHeights = (unit: AncestorClusterUnit | null) => {
    if (!unit) return;
    recordTierH(unit.tier, unit.boxH);
    scanAncestorUnitHeights(unit.leftUpper);
    scanAncestorUnitHeights(unit.rightUpper);
  };
  scanAncestorUnitHeights(parentsClusterUnit);
  scanAncestorUnitHeights(inLawClusterUnit);

  const allTiers = Array.from(maxBoxHByTier.keys());
  const minTier = Math.min(0, ...allTiers);
  const maxTier = Math.max(0, ...allTiers);

  const tierTopY = new Map<number, number>();
  tierTopY.set(0, 0);
  // Downward tiers (+1, +2, ...)
  for (let t = 1; t <= maxTier; t++) {
    const prevY = tierTopY.get(t - 1) ?? 0;
    const prevH = maxBoxHByTier.get(t - 1) ?? cfg.PRIMARY_H;
    tierTopY.set(t, prevY + prevH + cfg.LEVEL_GAP);
  }
  // Upward tiers (-1, -2, ...)
  for (let t = -1; t >= minTier; t--) {
    const belowY = tierTopY.get(t + 1) ?? 0;
    const curH = maxBoxHByTier.get(t) ?? cfg.PRIMARY_H;
    // Extra breathing room when Tier -1 has multi-spouse bottom branch toggles
    const extraGap = t === -1 && parentsIsMultiSpouse ? 16 : 0;
    tierTopY.set(t, belowY - cfg.ANCESTOR_LEVEL_GAP - extraGap - curH);
  }

  // ==================== 7. EMIT FINAL NODES, SPOUSE BRANCH COORDS & EDGES ====================
  const nodes: HourglassNode[] = [];
  const nodeMap: Record<string, HourglassNode> = {};
  const memberToNodeId: Record<string, string> = {};
  const bridges: HourglassCoupleBridge[] = [];
  const edges: HourglassEdge[] = [];
  const chips: HourglassChip[] = [];
  const sectionLabels: HourglassSectionLabel[] = [];

  const registerNode = (hn: HourglassNode) => {
    nodes.push(hn);
    nodeMap[hn.id] = hn;
    memberToNodeId[hn.member.id] = hn.id;
    for (const sp of hn.spouseEntries) {
      if (!memberToNodeId[sp.spouse.id]) {
        memberToNodeId[sp.spouse.id] = hn.id;
      }
    }
  };

  const materializeCoreSlots = (
    templates: CoreCoupleSlotTemplate[],
    originX: number,
    originY: number,
    includeSiblingCounts = false
  ): HourglassCoupleSlot[] =>
    templates.map((t) => ({
      member: t.member,
      isPrimary: t.isPrimary,
      isBioSpouse: t.isBioSpouse,
      isDivorced: t.isDivorced,
      displayIndex: t.displayIndex,
      roleLabel: t.roleLabel,
      slotX: originX + t.slotOffX,
      slotY: originY + t.slotOffY,
      slotW: t.slotW,
      slotH: t.slotH,
      avatarCx: originX + t.avatarOffX,
      avatarCy: originY + t.avatarOffY,
      topAnchorX: originX + t.topAnchorOffX,
      doi: t.doi,
      siblingsCount: includeSiblingCounts
        ? getSiblings(t.member, activeMembers).length
        : undefined,
    }));

  const emitDownSubtree = (node: DownTreeNode) => {
    const y = tierTopY.get(node.tier) ?? 0;
    node.finalY = y;

    const primaryX = node.finalX + node.primaryOffX;
    const primaryY = y + node.primaryOffY;
    const spouseX = node.finalX + node.spouseOffX;
    const spouseY = y + node.spouseOffY;

    const coreSlots = node.isCoreCoupleRow
      ? materializeCoreSlots(node.coupleSlotTemplates, node.finalX, y)
      : undefined;

    const finalizedBranches =
      node.isMultiSpouseCluster && showSpouses
        ? finalizeMultiSpouseBranches(
            node.spouseBranches,
            node.finalX,
            y,
            node.boxW,
            node.boxH,
            primaryX,
            primaryY,
            node.primaryW,
            node.primaryH,
            compact,
            coreSlots
          )
        : [];

    const hn: HourglassNode = {
      id: node.member.id,
      member: node.member,
      tier: node.tier,
      side: node.side,
      role: node.role,
      roleLabel: node.roleLabel,
      halfSiblingTag: node.halfSiblingTag,
      spouse: node.spouse,
      spouseIsDivorced: node.spouseIsDivorced,
      spouseEntries: node.spouseEntries,
      extraSpousesCount: node.extraSpousesCount,
      isMultiSpouseCluster: node.isMultiSpouseCluster,
      spouseBranches: finalizedBranches,
      compactCoupleStacked: node.compactCoupleStacked,
      isCoreCoupleRow: node.isCoreCoupleRow,
      coupleSlots: coreSlots,
      heartMidX:
        node.isCoreCoupleRow && node.heartOffX !== null ? node.finalX + node.heartOffX : null,
      heartMidY: node.isCoreCoupleRow && node.heartOffY !== null ? y + node.heartOffY : null,
      heartIsDivorced: node.heartIsDivorced,
      parentSpouseId: node.parentSpouseId,
      parentSpouseIndex: node.parentSpouseIndex,
      parentSpouseName: node.parentSpouseName,
      parentUsesSpouseCluster: node.parentUsesSpouseCluster,
      x: node.finalX,
      y,
      boxW: node.boxW,
      boxH: node.boxH,
      primaryX,
      primaryY,
      primaryW: node.primaryW,
      primaryH: node.primaryH,
      spouseX,
      spouseY,
      spouseW: node.spouseW,
      spouseH: node.spouseH,
      canExpandDown: node.canExpandDown,
      isCollapsedDown: node.isCollapsedDown,
      hiddenDownCount: node.hiddenDownCount,
      totalDownCount: node.totalDownCount,
      canExpandUp: false,
      isExpandedUp: false,
      upParentsCount: 0,
      doi: getDoiForMember(node.member, lineageMap),
    };
    registerNode(hn);

    const branchOutMap = new Map<string, { x: number; y: number }>();
    for (const br of finalizedBranches) {
      branchOutMap.set(br.branchKey, { x: br.outX, y: br.outY });
    }

    const defaultOutX =
      hn.isCoreCoupleRow && hn.heartMidX != null ? hn.heartMidX : node.finalX + node.boxW / 2;
    const defaultOutY =
      y + node.boxH + (node.canExpandDown ? (compact ? 22 : 20) : 0);

    for (const ch of node.children) {
      emitDownSubtree(ch);
      const chNode = nodeMap[ch.member.id];
      const outPt =
        ch.parentBranchKey && branchOutMap.has(ch.parentBranchKey)
          ? branchOutMap.get(ch.parentBranchKey)!
          : { x: defaultOutX, y: defaultOutY };
      const inX = chNode.primaryX + chNode.primaryW / 2;
      const inY = chNode.y + (compact ? 3 : 0);
      edges.push({
        id: `edge-${hn.id}-${chNode.id}`,
        fromId: hn.id,
        toId: chNode.id,
        path: makeVerticalBezier(outPt.x, outPt.y, inX, inY),
        side: chNode.side,
        kind:
          hn.role === 'inlaw_sibling'
            ? 'inlaw'
            : hn.role === 'paternal_au' ||
                hn.role === 'maternal_au' ||
                hn.role === 'collateral_descendant'
              ? 'collateral'
              : 'descendant',
        branchKey: ch.parentBranchKey,
      });
    }
  };

  emitDownSubtree(focusTree);
  for (const t of olderSiblingTrees) emitDownSubtree(t);
  for (const t of youngerSiblingTrees) emitDownSubtree(t);
  for (const t of inLawSiblingTrees) emitDownSubtree(t);
  for (const t of paternalAuTrees) emitDownSubtree(t);
  for (const t of maternalAuTrees) emitDownSubtree(t);

  // Helper: compute downward exit point of a unified AncestorClusterUnit
  const getAncestorUnitExitPoint = (
    unit: AncestorClusterUnit
  ): { x: number; y: number; fromId: string } => {
    const hn = nodeMap[unit.primary.id];
    let exitX = hn.x + hn.boxW / 2;
    if (hn.isCoreCoupleRow) {
      if (hn.isMultiSpouseCluster && hn.bioSpouseId && hn.coupleSlots) {
        // Multi-spouse ancestor (e.g. Xuân Ngậu ♥ Thị Ý | Thị Ân): exit straight beneath the biological mother's slot!
        const bioSlot = hn.coupleSlots.find((s) => s.member.id === hn.bioSpouseId);
        if (bioSlot) {
          exitX = compact ? bioSlot.avatarCx : bioSlot.slotX + bioSlot.slotW / 2;
        }
      } else if (!hn.isMultiSpouseCluster && hn.heartMidX != null) {
        // Single-spouse core couple: exit directly beneath the kissing heart seam!
        exitX = hn.heartMidX;
      }
    }
    return {
      x: exitX,
      y: hn.y + hn.boxH,
      fromId: hn.id,
    };
  };

  // Helper: emit unified AncestorClusterUnit recursively (with exact-slot twin upward stems!)
  const emitAncestorClusterUnit = (
    unit: AncestorClusterUnit | null,
    overrideSpouseBranches?: TreeV2SpouseBranch[]
  ) => {
    if (!unit) return;
    const y = tierTopY.get(unit.tier) ?? 0;
    const primaryX = unit.x + unit.primaryOffX;
    const primaryY = y + unit.primaryOffY;
    const spouseX = unit.x + unit.spouseOffX;
    const spouseY = y + unit.spouseOffY;

    const coreSlots = unit.isCoreCoupleRow
      ? materializeCoreSlots(unit.coupleSlotTemplates, unit.x, y, unit.tier <= -2)
      : undefined;

    let rawBranches: TreeV2SpouseBranch[] = [];
    if (overrideSpouseBranches && overrideSpouseBranches.length > 0) {
      rawBranches = overrideSpouseBranches;
    } else if (unit.isMultiSpouseCluster) {
      rawBranches = unit.visibleClusterSpouses.map((spEntry) => ({
        spouseId: spEntry.spouse.id,
        branchKey: makeSpouseBranchKey(unit.primary.id, spEntry.spouse.id),
        spouse: spEntry.spouse,
        isDivorced: spEntry.isDivorced,
        displayIndex: spEntry.displayIndex,
        roleShortLabel: spEntry.roleShortLabel,
        slotX: 0,
        slotY: 0,
        slotW: 0,
        slotH: 0,
        toggleX: 0,
        toggleY: 0,
        outX: 0,
        outY: 0,
        totalChildrenCount: 0,
        visibleChildrenCount: 0,
        hiddenChildrenCount: 0,
        totalDescendantCount: 0,
        isExpanded: true,
      }));
    }

    const finalizedBranches =
      unit.isMultiSpouseCluster && rawBranches.length > 0
        ? finalizeMultiSpouseBranches(
            rawBranches,
            unit.x,
            y,
            unit.boxW,
            unit.boxH,
            primaryX,
            primaryY,
            unit.primaryW,
            unit.primaryH,
            compact,
            coreSlots
          )
        : [];

    const firstSpouse = unit.spouseEntries[0] ?? null;
    const hn: HourglassNode = {
      id: unit.primary.id,
      member: unit.primary,
      tier: unit.tier,
      side: unit.side === 'center' ? 'paternal' : unit.side,
      role: 'ancestor',
      roleLabel: unit.roleLabel,
      spouse: firstSpouse?.spouse ?? null,
      spouseIsDivorced: Boolean(firstSpouse?.isDivorced),
      spouseEntries: unit.spouseEntries,
      extraSpousesCount: Math.max(0, unit.spouseEntries.length - 1),
      isMultiSpouseCluster: unit.isMultiSpouseCluster,
      spouseBranches: finalizedBranches,
      compactCoupleStacked: unit.compactCoupleStacked,
      isCoreCoupleRow: unit.isCoreCoupleRow,
      coupleSlots: coreSlots,
      heartMidX:
        unit.isCoreCoupleRow && unit.heartOffX !== null ? unit.x + unit.heartOffX : null,
      heartMidY: unit.isCoreCoupleRow && unit.heartOffY !== null ? y + unit.heartOffY : null,
      heartIsDivorced: unit.heartIsDivorced,
      bioSpouseId: unit.bioPartner?.id ?? null,
      bioSpouseRoleLabel: unit.bioSpouseRoleLabel,
      spouseCanExpandUp: unit.bioCanExpandUp,
      spouseIsExpandedUp: unit.bioIsExpandedUp,
      spouseUpParentsCount: unit.bioUpParentsCount,
      spouseMemberIdForUp: unit.bioPartner?.id ?? null,
      upLeftSide: unit.primarySide,
      upRightSide: unit.bioSide,
      x: unit.x,
      y,
      boxW: unit.boxW,
      boxH: unit.boxH,
      primaryX,
      primaryY,
      primaryW: unit.primaryW,
      primaryH: unit.primaryH,
      spouseX,
      spouseY,
      spouseW: unit.spouseW,
      spouseH: unit.spouseH,
      canExpandDown: false,
      isCollapsedDown: false,
      hiddenDownCount: 0,
      totalDownCount: 0,
      canExpandUp: unit.primaryCanExpandUp,
      isExpandedUp: unit.primaryIsExpandedUp,
      upParentsCount: unit.primaryUpParentsCount,
      doi: getDoiForMember(unit.primary, lineageMap),
      ancestorSiblingsCount:
        unit.tier <= -2 ? getSiblings(unit.primary, activeMembers).length : 0,
    };
    registerNode(hn);

    // Exact per-slot top-entry anchors: Primary's head for Nội, BioPartner's exact head for Ngoại!
    const centerInX = hn.x + hn.boxW / 2;
    const primarySlot = coreSlots?.[0];
    const bioSlot = unit.bioPartner
      ? coreSlots?.find((s) => s.member.id === unit.bioPartner!.id)
      : undefined;
    const leftInX = primarySlot ? primarySlot.topAnchorX : centerInX;
    const rightInX = bioSlot ? bioSlot.topAnchorX : centerInX;
    const inY = hn.y + (compact ? 3 : 0);

    if (unit.leftUpper) {
      emitAncestorClusterUnit(unit.leftUpper);
      const exit = getAncestorUnitExitPoint(unit.leftUpper);
      edges.push({
        id: `edge-anc-${exit.fromId}-${hn.id}-l`,
        fromId: exit.fromId,
        toId: hn.id,
        path: makeVerticalBezier(exit.x, exit.y, leftInX, inY),
        side: unit.primarySide,
        kind: unit.side === 'inlaw' ? 'inlaw' : 'ancestor',
      });
    }

    if (unit.rightUpper) {
      emitAncestorClusterUnit(unit.rightUpper);
      const exit = getAncestorUnitExitPoint(unit.rightUpper);
      edges.push({
        id: `edge-anc-${exit.fromId}-${hn.id}-r`,
        fromId: exit.fromId,
        toId: hn.id,
        path: makeVerticalBezier(exit.x, exit.y, rightInX, inY),
        side: unit.bioSide,
        kind: unit.side === 'inlaw' ? 'inlaw' : 'ancestor',
      });
    }
  };

  emitAncestorClusterUnit(
    parentsClusterUnit,
    parentsIsMultiSpouse ? parentsTierBranchesRaw : undefined
  );
  emitAncestorClusterUnit(inLawClusterUnit);

  // Set Focus upward toggle metadata so user can collapse/expand entire upper lineage directly from Focus
  const focusNode = nodeMap[focus.id];
  focusNode.canExpandUp = hasParents;
  focusNode.isExpandedUp = showParents && hasParents;
  focusNode.upParentsCount = (father ? 1 : 0) + (mother ? 1 : 0);

  const focusHeadInX =
    focusNode.isCoreCoupleRow && focusNode.coupleSlots?.[0]
      ? focusNode.coupleSlots[0].topAnchorX
      : focusNode.primaryX + focusNode.primaryW / 2;
  const focusInLawSlot =
    focusNode.isCoreCoupleRow && inLawSpouse
      ? focusNode.coupleSlots?.find((s) => s.member.id === inLawSpouse.id) ?? null
      : null;
  const focusSpouseHeadInX = focusInLawSlot
    ? focusInLawSlot.topAnchorX
    : focusNode.x + focusNode.boxW - (compact ? 18 : 26);

  // Connect Parents Cluster (Tier -1) down to Focus + Siblings (Tier 0 Left Wing)
  const parentsNode = parentsClusterUnit ? nodeMap[parentsClusterUnit.primary.id] : null;

  if (parentsClusterUnit && parentsNode) {
    const parentsExit = getAncestorUnitExitPoint(parentsClusterUnit);
    const parentBranchOutMap = new Map<string, { x: number; y: number }>();
    for (const br of parentsNode.spouseBranches) {
      parentBranchOutMap.set(br.branchKey, { x: br.outX, y: br.outY });
    }

    const tier0Targets = [
      ...olderSiblingTrees.map((t) => ({ tree: t, node: nodeMap[t.member.id] })),
      { tree: focusTree, node: focusNode },
      ...youngerSiblingTrees.map((t) => ({ tree: t, node: nodeMap[t.member.id] })),
    ];

    for (const { tree, node: target } of tier0Targets) {
      const inX =
        target.id === focus.id
          ? focusHeadInX
          : target.primaryX + target.primaryW / 2;
      const inY = target.y + (compact ? 3 : 0);

      if (
        parentsNode.isMultiSpouseCluster &&
        tree.parentBranchKey &&
        parentBranchOutMap.has(tree.parentBranchKey)
      ) {
        const outPt = parentBranchOutMap.get(tree.parentBranchKey)!;
        edges.push({
          id: `edge-p0-br-${parentsNode.id}-${target.id}`,
          fromId: parentsNode.id,
          toId: target.id,
          path: makeVerticalBezier(outPt.x, outPt.y, inX, inY),
          side: 'paternal',
          kind: target.id === focus.id ? 'ancestor' : 'sibling',
          branchKey: tree.parentBranchKey,
        });
      } else {
        edges.push({
          id: `edge-p0-${parentsNode.id}-${target.id}`,
          fromId: parentsNode.id,
          toId: target.id,
          path: makeVerticalBezier(parentsExit.x, parentsExit.y, inX, inY),
          side: father ? 'paternal' : 'maternal',
          kind: target.halfSiblingTag
            ? 'half_sibling'
            : target.id === focus.id
              ? 'ancestor'
              : 'sibling',
        });
      }
    }
  } else if (
    !showParents &&
    showSiblings &&
    (olderSiblingTrees.length > 0 || youngerSiblingTrees.length > 0)
  ) {
    const focusTopX = focusHeadInX;
    const focusTopY = focusNode.y + (compact ? 3 : 0);
    const railY = focusNode.y - 16;
    const sibNodes = [
      ...olderSiblingTrees.map((t) => nodeMap[t.member.id]),
      ...youngerSiblingTrees.map((t) => nodeMap[t.member.id]),
    ];
    for (const sibNode of sibNodes) {
      const sibTopX = sibNode.primaryX + sibNode.primaryW / 2;
      const sibTopY = sibNode.y + (compact ? 3 : 0);
      edges.push({
        id: `edge-sib-rail-${focusNode.id}-${sibNode.id}`,
        fromId: focusNode.id,
        toId: sibNode.id,
        path: `M ${focusTopX.toFixed(1)} ${focusTopY.toFixed(1)} C ${focusTopX.toFixed(1)} ${railY.toFixed(1)}, ${sibTopX.toFixed(1)} ${railY.toFixed(1)}, ${sibTopX.toFixed(1)} ${sibTopY.toFixed(1)}`,
        side: 'center',
        kind: sibNode.halfSiblingTag ? 'half_sibling' : 'sibling',
      });
    }
  }

  // V4 Right Wing: Connect Bố ♥ Mẹ vợ/chồng down to Spouse's exact head + Right-Wing In-Law Siblings!
  if (inLawClusterUnit) {
    const ilExit = getAncestorUnitExitPoint(inLawClusterUnit);
    const targetY = focusNode.y + (compact ? 3 : 0);
    edges.push({
      id: `edge-inlaw-${ilExit.fromId}-${focusNode.id}`,
      fromId: ilExit.fromId,
      toId: focusNode.id,
      path: makeVerticalBezier(ilExit.x, ilExit.y, focusSpouseHeadInX, targetY),
      side: 'inlaw',
      kind: 'inlaw',
    });

    for (const ilSibTree of inLawSiblingTrees) {
      const ilSibNode = nodeMap[ilSibTree.member.id];
      const sibInX = ilSibNode.primaryX + ilSibNode.primaryW / 2;
      const sibInY = ilSibNode.y + (compact ? 3 : 0);
      edges.push({
        id: `edge-inlaw-sib-${ilExit.fromId}-${ilSibNode.id}`,
        fromId: ilExit.fromId,
        toId: ilSibNode.id,
        path: makeVerticalBezier(ilExit.x, ilExit.y, sibInX, sibInY),
        side: 'inlaw',
        kind: ilSibNode.halfSiblingTag ? 'half_sibling' : 'inlaw',
      });
    }
  }

  // Connect Paternal Collaterals (Cô/Chú/Bác) to Ông Bà nội
  if (paternalAuTrees.length > 0 && parentsNode) {
    const pgpUnit = parentsClusterUnit?.leftUpper ?? null;
    const gpExit = pgpUnit ? getAncestorUnitExitPoint(pgpUnit) : null;

    for (const auTree of paternalAuTrees) {
      const auNode = nodeMap[auTree.member.id];
      const inX = auNode.primaryX + auNode.primaryW / 2;
      const inY = auNode.y + (compact ? 3 : 0);

      if (gpExit) {
        edges.push({
          id: `edge-pau-${gpExit.fromId}-${auNode.id}`,
          fromId: gpExit.fromId,
          toId: auNode.id,
          path: makeVerticalBezier(gpExit.x, gpExit.y, inX, inY),
          side: 'paternal',
          kind: auNode.halfSiblingTag ? 'half_sibling' : 'collateral',
        });
      } else {
        const fTopX =
          parentsNode.isCoreCoupleRow && parentsNode.coupleSlots?.[0]
            ? parentsNode.coupleSlots[0].topAnchorX
            : parentsNode.primaryX + parentsNode.primaryW / 2;
        const arcY = Math.min(parentsNode.y, auNode.y) - 22;
        edges.push({
          id: `edge-pau-sib-${parentsNode.id}-${auNode.id}`,
          fromId: parentsNode.id,
          toId: auNode.id,
          path: `M ${fTopX.toFixed(1)} ${inY.toFixed(1)} C ${fTopX.toFixed(1)} ${arcY.toFixed(1)}, ${inX.toFixed(1)} ${arcY.toFixed(1)}, ${inX.toFixed(1)} ${inY.toFixed(1)}`,
          side: 'paternal',
          kind: auNode.halfSiblingTag ? 'half_sibling' : 'collateral',
        });
      }
    }
  }

  // Connect Maternal Collaterals (Cậu/Dì) to Ông Bà ngoại
  if (maternalAuTrees.length > 0 && parentsNode) {
    const mgpUnit = parentsClusterUnit?.rightUpper ?? null;
    const gpExit = mgpUnit ? getAncestorUnitExitPoint(mgpUnit) : null;

    for (const auTree of maternalAuTrees) {
      const auNode = nodeMap[auTree.member.id];
      const inX = auNode.primaryX + auNode.primaryW / 2;
      const inY = auNode.y + (compact ? 3 : 0);

      if (gpExit) {
        edges.push({
          id: `edge-mau-${gpExit.fromId}-${auNode.id}`,
          fromId: gpExit.fromId,
          toId: auNode.id,
          path: makeVerticalBezier(gpExit.x, gpExit.y, inX, inY),
          side: 'maternal',
          kind: auNode.halfSiblingTag ? 'half_sibling' : 'collateral',
        });
      } else {
        const bioSlot = parentsNode.bioSpouseId
          ? parentsNode.coupleSlots?.find((s) => s.member.id === parentsNode.bioSpouseId)
          : undefined;
        const mTopX = bioSlot
          ? bioSlot.topAnchorX
          : parentsNode.x + parentsNode.boxW - (compact ? 22 : 30);
        const arcY = Math.min(parentsNode.y, auNode.y) - 22;
        edges.push({
          id: `edge-mau-sib-${parentsNode.id}-${auNode.id}`,
          fromId: parentsNode.id,
          toId: auNode.id,
          path: `M ${mTopX.toFixed(1)} ${inY.toFixed(1)} C ${mTopX.toFixed(1)} ${arcY.toFixed(1)}, ${inX.toFixed(1)} ${arcY.toFixed(1)}, ${inX.toFixed(1)} ${inY.toFixed(1)}`,
          side: 'maternal',
          kind: auNode.halfSiblingTag ? 'half_sibling' : 'collateral',
        });
      }
    }
  }

  // ==================== 8. INTERACTIVE BRANCH CHIPS (GUARANTEED NON-OVERLAPPING) ====================
  const chipH = 24;
  const focusCenterMidX =
    focusNode.isCoreCoupleRow && focusNode.heartMidX != null
      ? focusNode.heartMidX
      : focusNode.primaryX + focusNode.primaryW / 2;
  const hasOpenSibs = olderSiblingTrees.length > 0 || youngerSiblingTrees.length > 0;

  // 8.0 Focus "↑ Đời trên" chip when upward lineage is collapsed
  if (!showParents && hasParents) {
    const label = '↑ Đời trên';
    const chipW = 76;
    const chipY = focusNode.y - (hasOpenSibs ? 44 : 34);
    const chipX = hasInLawBranchData
      ? Math.min(focusHeadInX - chipW / 2, focusCenterMidX - chipW - 6)
      : focusHeadInX - chipW / 2;
    chips.push({
      id: 'chip-parents-up',
      kind: 'parents_up',
      label,
      count: (father ? 1 : 0) + (mother ? 1 : 0),
      expanded: false,
      side: 'center',
      x: chipX,
      y: chipY,
      w: chipW,
      h: 22,
      anchorX: focusHeadInX,
      anchorY: focusNode.y + (compact ? 3 : 0),
    });
  }

  // 8.0b Focus "↑ Nhà vợ" / "− Nhà vợ" (or Nhà chồng) chip directly above Spouse's head (clear of `− Đời trên` / `↑ Đời trên`)
  if (hasInLawBranchData && inLawLabel) {
    const label = showInLawSide ? `− ${inLawLabel}` : `↑ ${inLawLabel}`;
    const chipW = Math.max(70, label.length * 6.5 + 18);
    const ilChipH = 20;
    let chipX: number;
    let chipY: number;
    if (!showParents && hasParents) {
      chipX = Math.max(focusSpouseHeadInX - chipW / 2, focusCenterMidX + 6);
      chipY = focusNode.y - (hasOpenSibs ? 44 : 34) + 1;
    } else if (showParents && hasParents) {
      chipX = Math.max(focusSpouseHeadInX - chipW / 2, focusCenterMidX + (compact ? 8 : 10));
      chipY = focusNode.y - 24;
    } else {
      chipX = focusSpouseHeadInX - chipW / 2;
      chipY = focusNode.y - 34;
    }
    chips.push({
      id: 'chip-inlaw-side',
      kind: 'inlaw_side',
      label,
      count: (ilFather ? 1 : 0) + (ilMother ? 1 : 0),
      expanded: showInLawSide,
      side: 'inlaw',
      x: chipX,
      y: chipY,
      w: chipW,
      h: ilChipH,
      anchorX: focusSpouseHeadInX,
      anchorY: focusNode.y + (compact ? 3 : 0),
    });
  }

  // 8A. Paternal Cô/Chú/Bác chip (to the left of Parents cluster or outermost left Cô/Bác)
  if (parentsNode && father && paternalAuRaw.length > 0) {
    const label = effectiveShowPaternalAU ? '− Cô/Bác' : `+${paternalAuRaw.length} Cô/Bác`;
    const chipW = Math.max(76, label.length * 6.8 + 18);
    const leftmostPaternalNode =
      paternalAuTrees.length > 0 ? nodeMap[paternalAuTrees[0].member.id] : parentsNode;
    const anchorX =
      compact && leftmostPaternalNode.isCoreCoupleRow && leftmostPaternalNode.coupleSlots?.[0]
        ? leftmostPaternalNode.coupleSlots[0].avatarCx - 21
        : compact && !leftmostPaternalNode.isMultiSpouseCluster
          ? leftmostPaternalNode.x + leftmostPaternalNode.boxW / 2 - 21
          : leftmostPaternalNode.x;
    const anchorY = compact
      ? leftmostPaternalNode.y + 23
      : leftmostPaternalNode.y + leftmostPaternalNode.primaryH / 2;
    const x = leftmostPaternalNode.x - 16 - chipW;
    chips.push({
      id: 'chip-paternal-au',
      kind: 'paternal_au',
      label,
      count: paternalAuRaw.length,
      expanded: effectiveShowPaternalAU,
      side: 'paternal',
      x,
      y: anchorY - chipH / 2,
      w: chipW,
      h: chipH,
      anchorX,
      anchorY,
    });
  }

  // 8B. Maternal Cậu/Dì chip OR Master "+Bên ngoại" chip on right side of Parents cluster
  if (parentsNode && mother && hasMaternalBranchData) {
    const parentsRightEdgeAnchor =
      compact && parentsNode.isCoreCoupleRow && parentsNode.coupleSlots?.length
        ? parentsNode.coupleSlots[parentsNode.coupleSlots.length - 1].avatarCx + 21
        : compact && !parentsNode.isMultiSpouseCluster
          ? parentsNode.x + parentsNode.boxW / 2 + 22
          : parentsNode.x + parentsNode.boxW;

    if (!showMaternalSide) {
      const label = '+Bên ngoại';
      const chipW = 86;
      const anchorY = compact
        ? parentsNode.y + 23
        : parentsNode.y + parentsNode.primaryH / 2;
      chips.push({
        id: 'chip-maternal-side',
        kind: 'maternal_side',
        label,
        count: (mother.fatherId ? 1 : 0) + (mother.motherId ? 1 : 0) + maternalAuRaw.length,
        expanded: false,
        side: 'maternal',
        x: parentsNode.x + parentsNode.boxW + 16,
        y: anchorY - chipH / 2,
        w: chipW,
        h: chipH,
        anchorX: parentsRightEdgeAnchor,
        anchorY,
      });
    } else if (maternalAuRaw.length > 0) {
      const label = effectiveShowMaternalAU ? '− Cậu/Dì' : `+${maternalAuRaw.length} Cậu/Dì`;
      const chipW = Math.max(76, label.length * 6.8 + 18);
      const rightmostMaternalNode =
        maternalAuTrees.length > 0
          ? nodeMap[maternalAuTrees[maternalAuTrees.length - 1].member.id]
          : parentsNode;
      const anchorX =
        rightmostMaternalNode === parentsNode
          ? parentsRightEdgeAnchor
          : compact && !rightmostMaternalNode.isMultiSpouseCluster
            ? rightmostMaternalNode.x + rightmostMaternalNode.boxW / 2 + 22
            : rightmostMaternalNode.x + rightmostMaternalNode.boxW;
      const anchorY = compact
        ? rightmostMaternalNode.y + 23
        : rightmostMaternalNode.y + rightmostMaternalNode.primaryH / 2;
      chips.push({
        id: 'chip-maternal-au',
        kind: 'maternal_au',
        label,
        count: maternalAuRaw.length,
        expanded: effectiveShowMaternalAU,
        side: 'maternal',
        x: rightmostMaternalNode.x + rightmostMaternalNode.boxW + 16,
        y: anchorY - chipH / 2,
        w: chipW,
        h: chipH,
        anchorX,
        anchorY,
      });
    }
  }

  // 8C. Focus Siblings chip (+N ACE / − ACE) on Tier 0
  // Left Wing outer edge when Dual-Wing In-Law is active; Right outer edge when classic centered!
  if (allSiblings.length > 0) {
    const allSibsCurrentlyOpen = showSiblings && hiddenSiblingsCount === 0;
    const label = allSibsCurrentlyOpen
      ? '− ACE'
      : `+${hiddenSiblingsCount > 0 ? hiddenSiblingsCount : allSiblings.length} ACE`;
    const chipW = Math.max(66, label.length * 6.8 + 18);

    if (hasActiveInLawWing) {
      const leftmostLeftWing =
        olderSiblingTrees.length > 0
          ? nodeMap[olderSiblingTrees[0].member.id]
          : focusNode;
      const anchorX =
        compact && leftmostLeftWing.isCoreCoupleRow && leftmostLeftWing.coupleSlots?.[0]
          ? leftmostLeftWing.coupleSlots[0].avatarCx - 21
          : compact && !leftmostLeftWing.isMultiSpouseCluster
            ? leftmostLeftWing.x + leftmostLeftWing.boxW / 2 - 21
            : leftmostLeftWing.x;
      const anchorY = compact
        ? leftmostLeftWing.y + 23
        : leftmostLeftWing.y + leftmostLeftWing.primaryH / 2;
      const chipX = leftmostLeftWing.x - 14 - chipW;

      chips.push({
        id: 'chip-siblings',
        kind: 'siblings',
        label,
        count: allSiblings.length,
        expanded: allSibsCurrentlyOpen,
        side: 'center',
        x: chipX,
        y: anchorY - chipH / 2,
        w: chipW,
        h: chipH,
        anchorX,
        anchorY,
      });
    } else {
      const rightmostTier0 =
        youngerSiblingTrees.length > 0
          ? nodeMap[youngerSiblingTrees[youngerSiblingTrees.length - 1].member.id]
          : focusNode;
      const anchorX =
        compact && rightmostTier0.isCoreCoupleRow && rightmostTier0.coupleSlots?.length
          ? rightmostTier0.coupleSlots[rightmostTier0.coupleSlots.length - 1].avatarCx + 21
          : compact && !rightmostTier0.isMultiSpouseCluster
            ? rightmostTier0.x + rightmostTier0.boxW / 2 + 22
            : rightmostTier0.x + rightmostTier0.boxW;
      const anchorY = compact
        ? rightmostTier0.y + 23
        : rightmostTier0.y + rightmostTier0.primaryH / 2;
      const chipX = rightmostTier0.x + rightmostTier0.boxW + 14;

      chips.push({
        id: 'chip-siblings',
        kind: 'siblings',
        label,
        count: allSiblings.length,
        expanded: allSibsCurrentlyOpen,
        side: 'center',
        x: chipX,
        y: anchorY - chipH / 2,
        w: chipW,
        h: chipH,
        anchorX,
        anchorY,
      });
    }
  }

  // 8D. Right-Wing In-Law Siblings chip (+N ACE vợ / − ACE vợ or chồng) on Tier 0 Right outer edge
  if (hasActiveInLawWing && inLawSiblingsRaw.length > 0) {
    const label = showInLawSiblings
      ? `− ACE ${inLawSuffix}`
      : `+${inLawSiblingsRaw.length} ACE ${inLawSuffix}`;
    const chipW = Math.max(78, label.length * 6.6 + 18);
    const rightmostRightWing =
      inLawSiblingTrees.length > 0
        ? nodeMap[inLawSiblingTrees[inLawSiblingTrees.length - 1].member.id]
        : focusNode;
    const anchorX =
      compact && rightmostRightWing.isCoreCoupleRow && rightmostRightWing.coupleSlots?.length
        ? rightmostRightWing.coupleSlots[rightmostRightWing.coupleSlots.length - 1].avatarCx + 21
        : compact && !rightmostRightWing.isMultiSpouseCluster
          ? rightmostRightWing.x + rightmostRightWing.boxW / 2 + 22
          : rightmostRightWing.x + rightmostRightWing.boxW;
    const anchorY = compact
      ? rightmostRightWing.y + 23
      : rightmostRightWing.y + rightmostRightWing.primaryH / 2;
    const chipX = rightmostRightWing.x + rightmostRightWing.boxW + 14;

    chips.push({
      id: 'chip-inlaw-siblings',
      kind: 'inlaw_siblings',
      label,
      count: inLawSiblingsRaw.length,
      expanded: showInLawSiblings,
      side: 'inlaw',
      x: chipX,
      y: anchorY - chipH / 2,
      w: chipW,
      h: chipH,
      anchorX,
      anchorY,
    });
  }

  // ==================== 9. SECTION LABELS ("Bên nội" / "Bên ngoại" / "Bên nhà vợ") ====================
  const topY = tierTopY.get(minTier) ?? 0;
  const labelY = topY - 52;
  const pendingLabels: HourglassSectionLabel[] = [];

  if (parentsClusterUnit && parentsNode) {
    let paternalLabelX: number | null = null;
    let maternalLabelX: number | null = null;

    if (father) {
      paternalLabelX = parentsClusterUnit.leftUpper
        ? (parentsClusterUnit.leftUpper.minX + parentsClusterUnit.leftUpper.maxX) / 2
        : parentsNode.coupleSlots?.[0]?.topAnchorX ?? parentsNode.x + parentsNode.boxW / 2;
    }
    if (mother && showMaternalSide && hasMaternalBranchData) {
      const bioSlot = parentsNode.coupleSlots?.find((s) => s.member.id === mother.id);
      maternalLabelX = parentsClusterUnit.rightUpper
        ? (parentsClusterUnit.rightUpper.minX + parentsClusterUnit.rightUpper.maxX) / 2
        : bioSlot?.topAnchorX ?? parentsNode.x + parentsNode.boxW / 2 + 52;
    }

    if (paternalLabelX !== null && maternalLabelX !== null) {
      const minLabelGap = 96;
      const curGap = maternalLabelX - paternalLabelX;
      if (curGap < minLabelGap) {
        const push = (minLabelGap - curGap) / 2;
        paternalLabelX -= push;
        maternalLabelX += push;
      }
    }

    if (paternalLabelX !== null) {
      pendingLabels.push({
        id: 'label-paternal',
        text: 'Bên nội',
        side: 'paternal',
        x: paternalLabelX,
        y: labelY,
      });
    }
    if (maternalLabelX !== null) {
      pendingLabels.push({
        id: 'label-maternal',
        text: 'Bên ngoại',
        side: 'maternal',
        x: maternalLabelX,
        y: labelY,
      });
    }
  }

  if (inLawClusterUnit && inLawLabel) {
    let ilLabelX = (inLawClusterUnit.minX + inLawClusterUnit.maxX) / 2;
    const prevLast = pendingLabels[pendingLabels.length - 1];
    if (prevLast && ilLabelX - prevLast.x < 112) {
      ilLabelX = prevLast.x + 112;
    }
    pendingLabels.push({
      id: 'label-inlaw',
      text: `Bên ${inLawLabel.toLowerCase()}`,
      side: 'inlaw',
      x: ilLabelX,
      y: labelY,
    });
  }

  for (const lbl of pendingLabels) sectionLabels.push(lbl);

  // ==================== 10. COMPUTE WORLD BOUNDS ====================
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    const hasTwinPills = Boolean(n.canExpandUp && n.spouseCanExpandUp);
    const pillPadX = hasTwinPills ? 22 : 0;
    minX = Math.min(minX, n.x - pillPadX);
    minY = Math.min(minY, n.y - (n.canExpandUp || n.spouseCanExpandUp ? 38 : 10));
    maxX = Math.max(maxX, n.x + n.boxW + pillPadX);
    maxY = Math.max(
      maxY,
      n.y + n.boxH + (n.canExpandDown || n.spouseBranches.some((b) => b.totalChildrenCount > 0) ? 28 : 8)
    );
  }
  for (const c of chips) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + c.w);
    maxY = Math.max(maxY, c.y + c.h);
  }
  for (const lbl of sectionLabels) {
    minY = Math.min(minY, lbl.y - 26);
  }

  if (!Number.isFinite(minX)) {
    minX = -200;
    minY = -200;
    maxX = 200;
    maxY = 200;
  }

  const pad = HG_CFG.PADDING;
  const bounds = {
    minX: minX - pad,
    minY: minY - pad,
    maxX: maxX + pad,
    maxY: maxY + pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
  };

  return {
    focusId: focus.id,
    nodes,
    nodeMap,
    memberToNodeId,
    bridges,
    edges,
    chips,
    sectionLabels,
    bounds,
    stats: {
      totalNodes: nodes.length,
      ancestorTiers: Math.abs(minTier),
      descendantTiers: maxTier,
      siblingsCount: allSiblings.length,
      inLawSiblingsCount: inLawSiblingsRaw.length,
      paternalAuCount: paternalAuRaw.length,
      maternalAuCount: maternalAuRaw.length,
      totalGrandchildrenCount,
      hasMaternalBranchData,
      hasParents,
      hasInLawBranchData,
      inLawLabel,
    },
  };
}
