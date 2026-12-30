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

export type HourglassSide = 'paternal' | 'maternal' | 'center';

export type HourglassNodeRole =
  | 'focus'
  | 'sibling'
  | 'descendant'
  | 'ancestor'
  | 'paternal_au'
  | 'maternal_au'
  | 'collateral_descendant';

export interface HourglassNode {
  id: string; // unique visual unit ID (usually member.id)
  member: Member;
  tier: number; // 0 = focus/siblings, negative = ancestors (-1, -2, -3...), positive = descendants (+1, +2...)
  side: HourglassSide;
  role: HourglassNodeRole;
  roleLabel: string;
  halfSiblingTag?: 'Khác mẹ' | 'Khác cha' | null;
  // Spouse info (for downward nodes: Focus, descendants, siblings, collaterals)
  spouse: Member | null;
  spouseIsDivorced?: boolean;
  spouseEntries: ResolvedTreeSpouse[];
  extraSpousesCount: number;
  isMultiSpouseCluster: boolean;
  spouseBranches: TreeV2SpouseBranch[];
  compactCoupleStacked: boolean;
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
  // Upward expand/collapse (for ancestor nodes: Cha, Mẹ, Ông, Bà, Cụ...)
  canExpandUp: boolean;
  isExpandedUp: boolean;
  upParentsCount: number;
  // Lineage info helper
  doi?: number | null;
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
  kind: 'ancestor' | 'descendant' | 'sibling' | 'collateral' | 'half_sibling';
  branchKey?: string;
}

export type HourglassChipKind =
  | 'paternal_au'
  | 'maternal_au'
  | 'siblings'
  | 'maternal_side'
  | 'parents_up';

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
    paternalAuCount: number;
    maternalAuCount: number;
    totalGrandchildrenCount: number;
    hasMaternalBranchData: boolean;
    hasParents: boolean;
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
  showSiblings?: boolean;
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
    ANCESTOR_BOX_W: 78, // equal circle unit (r=20); rims 40px apart with crisp centered heart
    SINGLE_SPOUSE_EXTRA_H: TREE_V2_CFG.COMPACT.STACKED_SPOUSE_H, // 16
    CHAIN_PRIMARY_W: 78, // primary circle center at node.x + 39
    CHAIN_FIRST_SP_X: 55.5, // spouse 1 bottom-right companion center (cx + 16.5)
    CHAIN_SP_STEP_X: 24, // kissing rims for r=11.5 circles (2*11.5 + 1px)
    SIB_GAP: 22,
    LEVEL_GAP: 68,
    ANCESTOR_COUPLE_GAP: 2, // FIXED gap between paired ancestor boxes (Cha ♥ Mẹ, Ông ♥ Bà) — NEVER stretches
    ANCESTOR_TREE_GAP: 28,
    ANCESTOR_LEVEL_GAP: 72,
    COLLATERAL_GAP: 30,
  },
  FULL: {
    PRIMARY_W: TREE_V2_CFG.NORMAL.PRIMARY_W, // 174
    PRIMARY_H: TREE_V2_CFG.NORMAL.PRIMARY_H, // 58
    ANCESTOR_BOX_W: 174,
    SINGLE_SPOUSE_EXTRA_H: TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H, // 28
    SIB_GAP: 28,
    LEVEL_GAP: 74,
    ANCESTOR_COUPLE_GAP: 28, // FIXED 28px heart gap between paired ancestor cards — NEVER stretches
    ANCESTOR_TREE_GAP: 40,
    ANCESTOR_LEVEL_GAP: 76,
    COLLATERAL_GAP: 36,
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
  side: HourglassSide
): string {
  const isFemale = gender === 'female';
  const sideText = side === 'maternal' ? 'ngoại' : 'nội';
  if (tier === -1) return isFemale ? 'Mẹ' : 'Cha';
  if (tier === -2) return isFemale ? `Bà ${sideText}` : `Ông ${sideText}`;
  if (tier === -3) return isFemale ? `Cụ bà ${sideText}` : `Cụ ông ${sideText}`;
  if (tier === -4) return isFemale ? `Kỵ bà ${sideText}` : `Kỵ ông ${sideText}`;
  return `${isFemale ? 'Tổ bà' : 'Tổ ông'} ${sideText} (-${Math.abs(tier)})`;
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
  rootKind: 'focus' | 'sibling' | 'paternal_au' | 'maternal_au'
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
 * Indivisible Fixed Ancestor Couple Unit (Cha ♥ Mẹ, Ông ♥ Bà nội, Ông ♥ Bà ngoại, Cụ...).
 * The horizontal gap between `left` and `right` is ALWAYS fixed (`cfg.ANCESTOR_COUPLE_GAP`)
 * regardless of how wide upper ancestor subtrees (`leftUpper`, `rightUpper`) expand.
 */
interface AncestorCoupleUnit {
  tier: number; // -1, -2, -3...
  side: HourglassSide; // 'center' at tier -1, 'paternal' | 'maternal' at tier <= -2
  left: Member | null;
  right: Member | null;
  leftSide: HourglassSide;
  rightSide: HourglassSide;
  leftRoleLabel: string;
  rightRoleLabel: string;
  leftCanExpandUp: boolean;
  leftIsExpandedUp: boolean;
  leftUpParentsCount: number;
  rightCanExpandUp: boolean;
  rightIsExpandedUp: boolean;
  rightUpParentsCount: number;
  isDivorced: boolean;
  boxW: number;
  boxH: number;
  coupleGap: number;
  leftUpper: AncestorCoupleUnit | null;
  rightUpper: AncestorCoupleUnit | null;
  // Computed coordinates (before global alignment, anchorX = 0)
  leftX: number;
  rightX: number;
  anchorX: number;
  minX: number;
  maxX: number;
  minXByTier: Map<number, number>;
  maxXByTier: Map<number, number>;
}

function measureDownNodeGeometry(
  member: Member,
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
    // Sleek bottom-right kissing companion chain matching single-spouse height (boxH = 86) & aesthetic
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

  // Full Card: classic unified fused stacked couple card (174 x (58 + N*28)) with independent bottom branch toggles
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

function resolveOtherParentId(parent: Member, child: Member): string | null {
  if (child.fatherId === parent.id) return child.motherId ?? null;
  if (child.motherId === parent.id) return child.fatherId ?? null;
  return null;
}

/**
 * Helper to toggle an individual spouse branch on a Multi-Spouse Cluster in Hourglass mode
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
    // If whole node was collapsed, keep sibling spouse branches explicitly collapsed so only tapped spouse opens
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

/**
 * Main Unified Hourglass V2 Layout Engine (3A + 1A + 2A)
 * - Bottom half: Reingold-Tilford + Cubic Bezier + 1A Multi-Spouse Cluster + infinite downward expansion
 * - Center (Tier 0): Focus + expandable Siblings (with half-sibling tags + expandable nephews/nieces)
 * - Top half: Bi-Directional Paternal & Maternal Ancestor Trees (infinite upward `↑ +1 đời`)
 *   + Expandable Cô/Chú/Bác (left) & Cậu/Dì (right) with full downward cousin subtrees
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
  const showSiblings = options.showSiblings ?? true;
  const expandedAncestors =
    options.expandedAncestors ?? computeDefaultHourglassExpandedAncestors(focus.id, activeMembers);
  const expandedMap = options.expandedMap ?? {};
  const collapsedMap = options.collapsedMap ?? {};

  const cfg = compact ? HG_CFG.COMPACT : HG_CFG.FULL;
  const descMemo = new Map<string, number>();

  // Cycle/duplicate protection prioritizing: Focus -> Direct Ancestors -> Descendants -> Siblings -> Collaterals
  const visitedIds = new Set<string>([focus.id]);

  // Pre-collect Focus's direct spouses so they aren't duplicated as standalone nodes
  const focusSpouses = resolveTreeSpouses(focus, activeMembers, marriages, { showDivorced });
  const focusSpouseIdSet = new Set(focusSpouses.map((s) => s.spouse.id));

  // Pre-reserve direct expanded ancestors so downward trees / collaterals never steal an ancestor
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

  // ==================== 1. BUILD DOWNWARD REINGOLD-TILFORD TREE HELPER ====================
  const buildDownSubtree = (
    member: Member,
    tier: number,
    relDepth: number,
    defaultMaxRelDepth: number,
    side: HourglassSide,
    rootKind: 'focus' | 'sibling' | 'paternal_au' | 'maternal_au',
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
    const geom = measureDownNodeGeometry(member, spouseEntries, showSpouses, compact);

    const role: HourglassNodeRole =
      relDepth === 0
        ? rootKind === 'focus'
          ? 'focus'
          : rootKind === 'sibling'
            ? 'sibling'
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
            : rootKind === 'paternal_au' && father
              ? getAuntUncleRoleLabel(father, member, 'paternal')
              : rootKind === 'maternal_au' && mother
                ? getAuntUncleRoleLabel(mother, member, 'maternal')
                : ''
        : getDescendantRoleLabel(relDepth, member, parentMember, rootKind);

    const rawChildren = getChildren(member.id, activeMembers).filter(
      (ch) => !visitedIds.has(ch.id) && !focusSpouseIdSet.has(ch.id)
    );
    const totalDownCount = countTotalDescendants(member.id, activeMembers, descMemo);

    const explicitExpandNode = Boolean(expandedMap[member.id]);
    const explicitCollapseNode = Boolean(collapsedMap[member.id]);

    // Determine default open vs collapsed state for this node
    const defaultNodeOpen = relDepth < defaultMaxRelDepth;
    const isNodeOpen = explicitCollapseNode
      ? false
      : explicitExpandNode || defaultNodeOpen;

    const childNodes: DownTreeNode[] = [];
    const spouseBranches: TreeV2SpouseBranch[] = [];
    let hiddenDownCount = 0;

    if (geom.isMultiSpouseCluster && showSpouses) {
      // Partition children by visible spouse slots + optional unknown bucket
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

      // Optional unknown-parent bucket under Primary
      if (unknownChildren.length > 0) {
        const bKey = makeSpouseBranchKey(member.id, UNKNOWN_SPOUSE_BRANCH_ID);
        const brOpen = collapsedMap[bKey]
          ? false
          : expandedMap[bKey]
            ? true
            : isNodeOpen;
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

      // Visible spouse slots (1..N)
      for (const spEntry of visibleSpouses) {
        const bKey = makeSpouseBranchKey(member.id, spEntry.spouse.id);
        const spChildren = buckets.get(spEntry.spouse.id) ?? [];
        // Option 2A: when parent is open, all spouse branches default open unless individually collapsed
        const brOpen = collapsedMap[bKey]
          ? false
          : expandedMap[bKey]
            ? true
            : isNodeOpen;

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
      // Single spouse or no spouse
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

    // Assign preliminary finalX (root center at 0)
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
  // Count Focus grandchildren to apply smart default (open Con & Cháu if <= 8 grandchildren, else fold Cháu)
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

  // ==================== 3. BUILD TIER 0 SIBLINGS (OLDER LEFT, YOUNGER RIGHT) ====================
  const allSiblings = getSiblings(focus, activeMembers).filter(
    (s) => !visitedIds.has(s.id) && !focusSpouseIdSet.has(s.id)
  );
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

  const olderSiblingTrees: DownTreeNode[] = [];
  const youngerSiblingTrees: DownTreeNode[] = [];

  let centerBandMinX = focusLayout.minX;
  let centerBandMaxX = focusLayout.maxX;

  if (showSiblings && allSiblings.length > 0) {
    // Pack older siblings right-to-left starting left of focusTree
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
      centerBandMinX = Math.min(centerBandMinX, sibLayout.minX + dx);
    }

    // Pack younger siblings left-to-right starting right of focusTree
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
      centerBandMaxX = Math.max(centerBandMaxX, sibLayout.maxX + dx);
    }
  }

  // ==================== 4. BUILD FIXED ANCESTOR COUPLE UNITS (TOP HALF: PATERNAL & MATERNAL) ====================
  const ancestorPlacedIds = new Set<string>();

  const shiftAncestorUnit = (unit: AncestorCoupleUnit, dx: number) => {
    unit.leftX += dx;
    unit.rightX += dx;
    unit.anchorX += dx;
    unit.minX += dx;
    unit.maxX += dx;
    for (const [t, v] of unit.minXByTier.entries()) unit.minXByTier.set(t, v + dx);
    for (const [t, v] of unit.maxXByTier.entries()) unit.maxXByTier.set(t, v + dx);
    if (unit.leftUpper) shiftAncestorUnit(unit.leftUpper, dx);
    if (unit.rightUpper) shiftAncestorUnit(unit.rightUpper, dx);
  };

  const buildAncestorCoupleUnit = (
    leftRaw: Member | null,
    rightRaw: Member | null,
    tier: number,
    unitSide: HourglassSide,
    allowExpandLeft: boolean,
    allowExpandRight: boolean
  ): AncestorCoupleUnit | null => {
    const left = leftRaw && !ancestorPlacedIds.has(leftRaw.id) ? leftRaw : null;
    const right = rightRaw && !ancestorPlacedIds.has(rightRaw.id) ? rightRaw : null;
    if (!left && !right) return null;

    if (left) ancestorPlacedIds.add(left.id);
    if (right) ancestorPlacedIds.add(right.id);

    const leftSide: HourglassSide = tier === -1 ? 'paternal' : unitSide;
    const rightSide: HourglassSide = tier === -1 ? 'maternal' : unitSide;

    const lf = left ? getMemberById(activeMembers, left.fatherId) : null;
    const lm = left ? getMemberById(activeMembers, left.motherId) : null;
    const leftUpParentsCount = (lf ? 1 : 0) + (lm ? 1 : 0);
    const leftCanExpandUp = leftUpParentsCount > 0;
    const shouldExpandLeft = Boolean(
      left && allowExpandLeft && leftCanExpandUp && expandedAncestors[left.id]
    );

    const rf = right ? getMemberById(activeMembers, right.fatherId) : null;
    const rm = right ? getMemberById(activeMembers, right.motherId) : null;
    const rightUpParentsCount = (rf ? 1 : 0) + (rm ? 1 : 0);
    const rightCanExpandUp = rightUpParentsCount > 0;
    const shouldExpandRight = Boolean(
      right && allowExpandRight && rightCanExpandUp && expandedAncestors[right.id]
    );

    const leftUpper = shouldExpandLeft
      ? buildAncestorCoupleUnit(lf ?? null, lm ?? null, tier - 1, leftSide, true, true)
      : null;
    const rightUpper = shouldExpandRight
      ? buildAncestorCoupleUnit(rf ?? null, rm ?? null, tier - 1, rightSide, true, true)
      : null;

    const mr = left && right ? findMarriageBetween(left.id, right.id, marriages) : undefined;
    const isDivorced = Boolean(mr && isDivorcedMarriage(mr));

    const boxW = cfg.ANCESTOR_BOX_W;
    const boxH = cfg.PRIMARY_H;
    const coupleGap = cfg.ANCESTOR_COUPLE_GAP;

    let leftX = 0;
    let rightX = 0;
    if (left && right) {
      const unitW = boxW * 2 + coupleGap;
      leftX = -unitW / 2;
      rightX = leftX + boxW + coupleGap;
    } else if (left) {
      leftX = -boxW / 2;
    } else if (right) {
      rightX = -boxW / 2;
    }

    const leftCenterX = left ? leftX + boxW / 2 : 0;
    const rightCenterX = right ? rightX + boxW / 2 : 0;

    // Position upper couple units above left/right WITHOUT ever stretching this couple's fixed gap!
    if (leftUpper && rightUpper) {
      shiftAncestorUnit(leftUpper, leftCenterX - leftUpper.anchorX);
      shiftAncestorUnit(rightUpper, rightCenterX - rightUpper.anchorX);

      // Compute tightest per-tier separation so leftUpper and rightUpper NEVER overlap across any tier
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
      shiftAncestorUnit(leftUpper, leftCenterX - leftUpper.anchorX);
    } else if (rightUpper) {
      shiftAncestorUnit(rightUpper, rightCenterX - rightUpper.anchorX);
    }

    const minXByTier = new Map<number, number>();
    const maxXByTier = new Map<number, number>();
    const recordTierSpan = (t: number, x1: number, x2: number) => {
      const prevMin = minXByTier.get(t);
      const prevMax = maxXByTier.get(t);
      minXByTier.set(t, prevMin === undefined ? x1 : Math.min(prevMin, x1));
      maxXByTier.set(t, prevMax === undefined ? x2 : Math.max(prevMax, x2));
    };

    if (left) recordTierSpan(tier, leftX, leftX + boxW);
    if (right) recordTierSpan(tier, rightX, rightX + boxW);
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

    return {
      tier,
      side: unitSide,
      left,
      right,
      leftSide,
      rightSide,
      leftRoleLabel: left ? getAncestorRoleLabel(tier, left.gender, leftSide) : '',
      rightRoleLabel: right ? getAncestorRoleLabel(tier, right.gender, rightSide) : '',
      leftCanExpandUp,
      leftIsExpandedUp: Boolean(leftUpper),
      leftUpParentsCount,
      rightCanExpandUp,
      rightIsExpandedUp: Boolean(rightUpper),
      rightUpParentsCount,
      isDivorced,
      boxW,
      boxH,
      coupleGap,
      leftUpper,
      rightUpper,
      leftX,
      rightX,
      anchorX: 0,
      minX,
      maxX,
      minXByTier,
      maxXByTier,
    };
  };

  const parentsCoupleUnit =
    showParents && hasParents
      ? buildAncestorCoupleUnit(
          father ?? null,
          mother ?? null,
          -1,
          'center',
          true,
          showMaternalSide
        )
      : null;

  // Balanced Centering: center Cha ♥ Mẹ cleanly over the visible Tier 0 row
  // (equals Focus center when ACE are folded; balanced center of all siblings + Focus when ACE are open!)
  const focusPrimaryCenterX =
    focusTree.finalX + focusTree.primaryOffX + focusTree.primaryW / 2;
  let tier0BalancedCenterX = focusPrimaryCenterX;
  if (olderSiblingTrees.length > 0 || youngerSiblingTrees.length > 0) {
    const tier0First = olderSiblingTrees.length > 0 ? olderSiblingTrees[0] : focusTree;
    const tier0Last =
      youngerSiblingTrees.length > 0
        ? youngerSiblingTrees[youngerSiblingTrees.length - 1]
        : focusTree;
    const firstCx = tier0First.finalX + tier0First.primaryOffX + tier0First.primaryW / 2;
    const lastCx = tier0Last.finalX + tier0Last.primaryOffX + tier0Last.primaryW / 2;
    tier0BalancedCenterX = (firstCx + lastCx) / 2;
  }

  if (parentsCoupleUnit) {
    shiftAncestorUnit(parentsCoupleUnit, tier0BalancedCenterX - parentsCoupleUnit.anchorX);
  }

  // ==================== 5. BUILD COLLATERAL SUBTREES WITH PER-TIER CLEARANCE & HALF-SIBLING TAGS ====================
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

  // Build per-tier occupied horizontal spans so childless Cô/Bác & Cậu/Dì pack snugly beside Cha/Mẹ
  // without 600px cross-screen wires, while strictly guaranteeing 0 AABB overlap across every tier!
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

  if (parentsCoupleUnit) {
    for (const [t, x1] of parentsCoupleUnit.minXByTier.entries()) {
      recordOccupied(t, x1, parentsCoupleUnit.maxXByTier.get(t)!);
    }
  }

  // Reserve room on Tier 0 right side for the (+N ACE / − ACE) chip before packing Cậu/Dì
  if (allSiblings.length > 0) {
    const sibLabelPreview = showSiblings ? '− ACE' : `+${allSiblings.length} ACE`;
    const sibChipWPreview = Math.max(66, sibLabelPreview.length * 6.8 + 18);
    const rightmostTier0Preview =
      showSiblings && youngerSiblingTrees.length > 0
        ? youngerSiblingTrees[youngerSiblingTrees.length - 1]
        : focusTree;
    const chipStartX = rightmostTier0Preview.finalX + rightmostTier0Preview.boxW + 14;
    recordOccupied(0, chipStartX - 4, chipStartX + sibChipWPreview + 8);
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

  if (effectiveShowPaternalAU && paternalAuRaw.length > 0 && father && parentsCoupleUnit?.left) {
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
        dx = parentsCoupleUnit.leftX - cfg.COLLATERAL_GAP - auLayout.maxX;
      }
      shiftDownSubtree(auTree, dx);
      for (const [t, x1] of auMin.entries()) {
        recordOccupied(t, x1 + dx, auMax.get(t)! + dx);
      }
      paternalAuTrees.unshift(auTree);
    }
  }

  if (effectiveShowMaternalAU && maternalAuRaw.length > 0 && mother && parentsCoupleUnit?.right) {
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
        dx = parentsCoupleUnit.rightX + parentsCoupleUnit.boxW + cfg.COLLATERAL_GAP - auLayout.minX;
      }
      shiftDownSubtree(auTree, dx);
      for (const [t, x1] of auMin.entries()) {
        recordOccupied(t, x1 + dx, auMax.get(t)! + dx);
      }
      maternalAuTrees.push(auTree);
    }
  }

  void centerBandMinX;
  void centerBandMaxX;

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
  for (const t of paternalAuTrees) scanDownHeights(t);
  for (const t of maternalAuTrees) scanDownHeights(t);

  const scanAncestorUnitHeights = (unit: AncestorCoupleUnit | null) => {
    if (!unit) return;
    recordTierH(unit.tier, unit.boxH);
    scanAncestorUnitHeights(unit.leftUpper);
    scanAncestorUnitHeights(unit.rightUpper);
  };
  scanAncestorUnitHeights(parentsCoupleUnit);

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
    tierTopY.set(t, belowY - cfg.ANCESTOR_LEVEL_GAP - curH);
  }

  // ==================== 7. EMIT FINAL NODES, SPOUSE BRANCH COORDS, BRIDGES & EDGES ====================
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

  const emitDownSubtree = (node: DownTreeNode) => {
    const y = tierTopY.get(node.tier) ?? 0;
    node.finalY = y;

    const primaryX = node.finalX + node.primaryOffX;
    const primaryY = y + node.primaryOffY;
    const spouseX = node.finalX + node.spouseOffX;
    const spouseY = y + node.spouseOffY;

    // Finalize Multi-Spouse branch slot & evenly distributed bottom toggle coordinates
    const finalizedBranches: TreeV2SpouseBranch[] = [];
    if (node.isMultiSpouseCluster && showSpouses) {
      const activeChildBranches = node.spouseBranches.filter(
        (b) => b.totalChildrenCount > 0
      );
      const activeToggleXMap = new Map<string, number>();
      const activeCount = activeChildBranches.length;
      for (let i = 0; i < activeCount; i++) {
        const b = activeChildBranches[i];
        let tx = node.finalX + node.boxW / 2;
        if (activeCount === 2) {
          const halfSpread = compact ? 20 : 44;
          tx =
            i === 0
              ? node.finalX + node.boxW / 2 - halfSpread
              : node.finalX + node.boxW / 2 + halfSpread;
        } else if (activeCount >= 3) {
          const inset = compact ? 22 : 28;
          tx =
            node.finalX +
            inset +
            ((node.boxW - inset * 2) * i) / (activeCount - 1);
        }
        activeToggleXMap.set(b.branchKey, tx);
      }

      if (compact) {
        let spIdx = 0;
        for (const br of node.spouseBranches) {
          const tX =
            activeToggleXMap.get(br.branchKey) ?? node.finalX + node.boxW / 2;
          const tY = y + node.boxH + 14;
          if (br.spouseId === UNKNOWN_SPOUSE_BRANCH_ID) {
            finalizedBranches.push({
              ...br,
              slotX: primaryX,
              slotY: primaryY,
              slotW: node.primaryW,
              slotH: node.primaryH,
              toggleX: tX,
              toggleY: tY,
              outX: tX,
              outY: tY + 6,
            });
          } else {
            const spCx =
              node.finalX +
              HG_CFG.COMPACT.CHAIN_FIRST_SP_X +
              spIdx * HG_CFG.COMPACT.CHAIN_SP_STEP_X;
            const sW = HG_CFG.COMPACT.CHAIN_SP_STEP_X;
            const sX = spCx - sW / 2;
            finalizedBranches.push({
              ...br,
              slotX: sX,
              slotY: y,
              slotW: sW,
              slotH: node.boxH,
              toggleX: tX,
              toggleY: tY,
              outX: tX,
              outY: tY + 6,
            });
            spIdx++;
          }
        }
      } else {
        // Full Card: classic unified fused stacked couple card + evenly distributed bottom toggles
        const stripH = HG_CFG.FULL.SINGLE_SPOUSE_EXTRA_H;
        let spIdx = 0;
        for (const br of node.spouseBranches) {
          const tX =
            activeToggleXMap.get(br.branchKey) ?? node.finalX + node.boxW / 2;
          const tY = y + node.boxH + 12;
          if (br.spouseId === UNKNOWN_SPOUSE_BRANCH_ID) {
            finalizedBranches.push({
              ...br,
              slotX: primaryX,
              slotY: primaryY,
              slotW: node.primaryW,
              slotH: node.primaryH,
              toggleX: tX,
              toggleY: tY,
              outX: tX,
              outY: tY + 6,
            });
          } else {
            const sY = primaryY + node.primaryH + spIdx * stripH;
            finalizedBranches.push({
              ...br,
              slotX: node.finalX,
              slotY: sY,
              slotW: node.boxW,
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
    }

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

    const defaultOutX = node.finalX + node.boxW / 2;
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
          hn.role === 'paternal_au' ||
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
  for (const t of paternalAuTrees) emitDownSubtree(t);
  for (const t of maternalAuTrees) emitDownSubtree(t);

  // Helper: compute the exact downward exit point of an AncestorCoupleUnit (heart midpoint or single parent bottom)
  const getAncestorUnitExitPoint = (
    unit: AncestorCoupleUnit
  ): { x: number; y: number; fromId: string } => {
    const leftNode = unit.left ? nodeMap[unit.left.id] : null;
    const rightNode = unit.right ? nodeMap[unit.right.id] : null;
    if (leftNode && rightNode) {
      const bY = compact ? leftNode.y + 23 : leftNode.y + leftNode.boxH / 2;
      const x1 = compact ? leftNode.x + leftNode.boxW / 2 + 21 : leftNode.x + leftNode.boxW;
      const x2 = compact ? rightNode.x + rightNode.boxW / 2 - 21 : rightNode.x;
      return { x: (x1 + x2) / 2, y: bY + 9, fromId: leftNode.id };
    }
    const single = (leftNode ?? rightNode)!;
    return {
      x: single.primaryX + single.primaryW / 2,
      y: single.y + single.boxH,
      fromId: single.id,
    };
  };

  const emitAncestorCoupleUnit = (unit: AncestorCoupleUnit | null) => {
    if (!unit) return;
    const y = tierTopY.get(unit.tier) ?? 0;

    let leftNode: HourglassNode | null = null;
    let rightNode: HourglassNode | null = null;

    if (unit.left) {
      leftNode = {
        id: unit.left.id,
        member: unit.left,
        tier: unit.tier,
        side: unit.leftSide,
        role: 'ancestor',
        roleLabel: unit.leftRoleLabel,
        spouse: null,
        spouseEntries: [],
        extraSpousesCount: 0,
        isMultiSpouseCluster: false,
        spouseBranches: [],
        compactCoupleStacked: false,
        x: unit.leftX,
        y,
        boxW: unit.boxW,
        boxH: unit.boxH,
        primaryX: unit.leftX,
        primaryY: y,
        primaryW: unit.boxW,
        primaryH: unit.boxH,
        spouseX: 0,
        spouseY: 0,
        spouseW: 0,
        spouseH: 0,
        canExpandDown: false,
        isCollapsedDown: false,
        hiddenDownCount: 0,
        totalDownCount: 0,
        canExpandUp: unit.leftCanExpandUp,
        isExpandedUp: unit.leftIsExpandedUp,
        upParentsCount: unit.leftUpParentsCount,
        doi: getDoiForMember(unit.left, lineageMap),
      };
      registerNode(leftNode);
    }

    if (unit.right) {
      rightNode = {
        id: unit.right.id,
        member: unit.right,
        tier: unit.tier,
        side: unit.rightSide,
        role: 'ancestor',
        roleLabel: unit.rightRoleLabel,
        spouse: null,
        spouseEntries: [],
        extraSpousesCount: 0,
        isMultiSpouseCluster: false,
        spouseBranches: [],
        compactCoupleStacked: false,
        x: unit.rightX,
        y,
        boxW: unit.boxW,
        boxH: unit.boxH,
        primaryX: unit.rightX,
        primaryY: y,
        primaryW: unit.boxW,
        primaryH: unit.boxH,
        spouseX: 0,
        spouseY: 0,
        spouseW: 0,
        spouseH: 0,
        canExpandDown: false,
        isCollapsedDown: false,
        hiddenDownCount: 0,
        totalDownCount: 0,
        canExpandUp: unit.rightCanExpandUp,
        isExpandedUp: unit.rightIsExpandedUp,
        upParentsCount: unit.rightUpParentsCount,
        doi: getDoiForMember(unit.right, lineageMap),
      };
      registerNode(rightNode);
    }

    // Fixed couple bridge between left & right (never stretches!)
    if (leftNode && rightNode) {
      const bY = compact ? leftNode.y + 23 : leftNode.y + leftNode.boxH / 2;
      const x1 = compact ? leftNode.x + leftNode.boxW / 2 + 21 : leftNode.x + leftNode.boxW;
      const x2 = compact ? rightNode.x + rightNode.boxW / 2 - 21 : rightNode.x;
      const midX = (x1 + x2) / 2;
      bridges.push({
        id:
          unit.tier === -1
            ? `bridge-parents-${leftNode.id}-${rightNode.id}`
            : `bridge-${leftNode.id}-${rightNode.id}`,
        leftNodeId: leftNode.id,
        rightNodeId: rightNode.id,
        x1,
        y1: bY,
        x2,
        y2: bY,
        midX,
        midY: bY,
        side: unit.side,
        isDivorced: unit.isDivorced,
      });
    }

    // Emit upper ancestor couple units & smooth Cubic Bezier curves down to left/right
    if (unit.leftUpper && leftNode) {
      emitAncestorCoupleUnit(unit.leftUpper);
      const exit = getAncestorUnitExitPoint(unit.leftUpper);
      const inX = leftNode.primaryX + leftNode.primaryW / 2;
      const inY = leftNode.y + (compact ? 3 : 0);
      edges.push({
        id: `edge-anc-${exit.fromId}-${leftNode.id}`,
        fromId: exit.fromId,
        toId: leftNode.id,
        path: makeVerticalBezier(exit.x, exit.y, inX, inY),
        side: unit.leftSide,
        kind: 'ancestor',
      });
    }

    if (unit.rightUpper && rightNode) {
      emitAncestorCoupleUnit(unit.rightUpper);
      const exit = getAncestorUnitExitPoint(unit.rightUpper);
      const inX = rightNode.primaryX + rightNode.primaryW / 2;
      const inY = rightNode.y + (compact ? 3 : 0);
      edges.push({
        id: `edge-anc-${exit.fromId}-${rightNode.id}`,
        fromId: exit.fromId,
        toId: rightNode.id,
        path: makeVerticalBezier(exit.x, exit.y, inX, inY),
        side: unit.rightSide,
        kind: 'ancestor',
      });
    }
  };

  emitAncestorCoupleUnit(parentsCoupleUnit);

  // Set Focus upward toggle metadata so user can collapse/expand entire upper lineage directly from Focus
  const focusNode = nodeMap[focus.id];
  focusNode.canExpandUp = hasParents;
  focusNode.isExpandedUp = showParents && hasParents;
  focusNode.upParentsCount = (father ? 1 : 0) + (mother ? 1 : 0);

  // Connect Cha —♥— Mẹ (Tier -1) down to Focus + Siblings (Tier 0)
  const fatherNode = parentsCoupleUnit?.left ? nodeMap[parentsCoupleUnit.left.id] : null;
  const motherNode = parentsCoupleUnit?.right ? nodeMap[parentsCoupleUnit.right.id] : null;

  if (parentsCoupleUnit && (fatherNode || motherNode)) {
    const parentsExit = getAncestorUnitExitPoint(parentsCoupleUnit);
    const tier0Targets = [
      ...olderSiblingTrees.map((t) => nodeMap[t.member.id]),
      focusNode,
      ...youngerSiblingTrees.map((t) => nodeMap[t.member.id]),
    ];
    for (const target of tier0Targets) {
      const inX = target.primaryX + target.primaryW / 2;
      const inY = target.y + (compact ? 3 : 0);

      // Half-siblings connect directly from their shared biological parent!
      if (target.halfSiblingTag === 'Khác mẹ' && fatherNode) {
        const fx = fatherNode.primaryX + fatherNode.primaryW / 2;
        const fy = fatherNode.y + fatherNode.boxH;
        edges.push({
          id: `edge-half-f-${fatherNode.id}-${target.id}`,
          fromId: fatherNode.id,
          toId: target.id,
          path: makeVerticalBezier(fx, fy, inX, inY),
          side: 'paternal',
          kind: 'half_sibling',
        });
      } else if (target.halfSiblingTag === 'Khác cha' && motherNode) {
        const mx = motherNode.primaryX + motherNode.primaryW / 2;
        const my = motherNode.y + motherNode.boxH;
        edges.push({
          id: `edge-half-m-${motherNode.id}-${target.id}`,
          fromId: motherNode.id,
          toId: target.id,
          path: makeVerticalBezier(mx, my, inX, inY),
          side: 'maternal',
          kind: 'half_sibling',
        });
      } else {
        edges.push({
          id: `edge-p0-${fatherNode?.id ?? motherNode!.id}-${target.id}`,
          fromId: fatherNode?.id ?? motherNode!.id,
          toId: target.id,
          path: makeVerticalBezier(parentsExit.x, parentsExit.y, inX, inY),
          side: fatherNode ? 'paternal' : 'maternal',
          kind: target.id === focus.id ? 'ancestor' : 'sibling',
        });
      }
    }
  } else if (
    !showParents &&
    showSiblings &&
    (olderSiblingTrees.length > 0 || youngerSiblingTrees.length > 0)
  ) {
    // When parents are hidden but user explicitly opened ACE, connect siblings to Focus with a clean horizontal arch
    const focusTopX = focusNode.primaryX + focusNode.primaryW / 2;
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

  // Connect Paternal Collaterals (Cô/Chú/Bác) to Ông Bà nội — respecting half-sibling bloodline!
  if (paternalAuTrees.length > 0 && fatherNode) {
    const pgpUnit = parentsCoupleUnit?.leftUpper ?? null;
    const pgfNode = pgpUnit?.left ? nodeMap[pgpUnit.left.id] : null;
    const pgmNode = pgpUnit?.right ? nodeMap[pgpUnit.right.id] : null;
    const gpExit = pgpUnit ? getAncestorUnitExitPoint(pgpUnit) : null;

    for (const auTree of paternalAuTrees) {
      const auNode = nodeMap[auTree.member.id];
      const inX = auNode.primaryX + auNode.primaryW / 2;
      const inY = auNode.y + (compact ? 3 : 0);

      if (auNode.halfSiblingTag === 'Khác mẹ' && pgfNode) {
        // Biological child of Ông nội with a DIFFERENT wife (not Bà nội) -> dashed curve directly from Ông nội!
        const outX = pgfNode.primaryX + pgfNode.primaryW / 2;
        const outY = pgfNode.y + pgfNode.boxH;
        edges.push({
          id: `edge-pau-half-f-${pgfNode.id}-${auNode.id}`,
          fromId: pgfNode.id,
          toId: auNode.id,
          path: makeVerticalBezier(outX, outY, inX, inY),
          side: 'paternal',
          kind: 'half_sibling',
        });
      } else if (auNode.halfSiblingTag === 'Khác cha' && pgmNode) {
        const outX = pgmNode.primaryX + pgmNode.primaryW / 2;
        const outY = pgmNode.y + pgmNode.boxH;
        edges.push({
          id: `edge-pau-half-m-${pgmNode.id}-${auNode.id}`,
          fromId: pgmNode.id,
          toId: auNode.id,
          path: makeVerticalBezier(outX, outY, inX, inY),
          side: 'paternal',
          kind: 'half_sibling',
        });
      } else if (gpExit) {
        edges.push({
          id: `edge-pau-${gpExit.fromId}-${auNode.id}`,
          fromId: gpExit.fromId,
          toId: auNode.id,
          path: makeVerticalBezier(gpExit.x, gpExit.y, inX, inY),
          side: 'paternal',
          kind: 'collateral',
        });
      } else {
        // Arc gently over Tier -1 from Cha's top to Cô/Bác's top
        const fTopX = fatherNode.primaryX + fatherNode.primaryW / 2;
        const arcY = Math.min(fatherNode.y, auNode.y) - 22;
        edges.push({
          id: `edge-pau-sib-${fatherNode.id}-${auNode.id}`,
          fromId: fatherNode.id,
          toId: auNode.id,
          path: `M ${fTopX.toFixed(1)} ${inY.toFixed(1)} C ${fTopX.toFixed(1)} ${arcY.toFixed(1)}, ${inX.toFixed(1)} ${arcY.toFixed(1)}, ${inX.toFixed(1)} ${inY.toFixed(1)}`,
          side: 'paternal',
          kind: auNode.halfSiblingTag ? 'half_sibling' : 'collateral',
        });
      }
    }
  }

  // Connect Maternal Collaterals (Cậu/Dì) to Ông Bà ngoại — respecting half-sibling bloodline!
  if (maternalAuTrees.length > 0 && motherNode) {
    const mgpUnit = parentsCoupleUnit?.rightUpper ?? null;
    const mgfNode = mgpUnit?.left ? nodeMap[mgpUnit.left.id] : null;
    const mgmNode = mgpUnit?.right ? nodeMap[mgpUnit.right.id] : null;
    const gpExit = mgpUnit ? getAncestorUnitExitPoint(mgpUnit) : null;

    for (const auTree of maternalAuTrees) {
      const auNode = nodeMap[auTree.member.id];
      const inX = auNode.primaryX + auNode.primaryW / 2;
      const inY = auNode.y + (compact ? 3 : 0);

      if (auNode.halfSiblingTag === 'Khác mẹ' && mgfNode) {
        const outX = mgfNode.primaryX + mgfNode.primaryW / 2;
        const outY = mgfNode.y + mgfNode.boxH;
        edges.push({
          id: `edge-mau-half-f-${mgfNode.id}-${auNode.id}`,
          fromId: mgfNode.id,
          toId: auNode.id,
          path: makeVerticalBezier(outX, outY, inX, inY),
          side: 'maternal',
          kind: 'half_sibling',
        });
      } else if (auNode.halfSiblingTag === 'Khác cha' && mgmNode) {
        const outX = mgmNode.primaryX + mgmNode.primaryW / 2;
        const outY = mgmNode.y + mgmNode.boxH;
        edges.push({
          id: `edge-mau-half-m-${mgmNode.id}-${auNode.id}`,
          fromId: mgmNode.id,
          toId: auNode.id,
          path: makeVerticalBezier(outX, outY, inX, inY),
          side: 'maternal',
          kind: 'half_sibling',
        });
      } else if (gpExit) {
        edges.push({
          id: `edge-mau-${gpExit.fromId}-${auNode.id}`,
          fromId: gpExit.fromId,
          toId: auNode.id,
          path: makeVerticalBezier(gpExit.x, gpExit.y, inX, inY),
          side: 'maternal',
          kind: 'collateral',
        });
      } else {
        const mTopX = motherNode.primaryX + motherNode.primaryW / 2;
        const arcY = Math.min(motherNode.y, auNode.y) - 22;
        edges.push({
          id: `edge-mau-sib-${motherNode.id}-${auNode.id}`,
          fromId: motherNode.id,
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

  // 8.0 Focus "↑ Đời trên" chip when upward lineage is collapsed
  if (!showParents && hasParents) {
    const label = '↑ Đời trên';
    const chipW = 78;
    const focusCx = focusNode.primaryX + focusNode.primaryW / 2;
    const hasOpenSibs =
      showSiblings && (olderSiblingTrees.length > 0 || youngerSiblingTrees.length > 0);
    const chipY = focusNode.y - (hasOpenSibs ? 44 : 34);
    chips.push({
      id: 'chip-parents-up',
      kind: 'parents_up',
      label,
      count: (father ? 1 : 0) + (mother ? 1 : 0),
      expanded: false,
      side: 'center',
      x: focusCx - chipW / 2,
      y: chipY,
      w: chipW,
      h: 22,
      anchorX: focusCx,
      anchorY: focusNode.y + (compact ? 3 : 0),
    });
  }

  // 8A. Paternal Cô/Chú/Bác chip (to the left of Cha or outermost left Cô/Bác)
  if (fatherNode && paternalAuRaw.length > 0) {
    const label = effectiveShowPaternalAU ? '− Cô/Bác' : `+${paternalAuRaw.length} Cô/Bác`;
    const chipW = Math.max(76, label.length * 6.8 + 18);
    const leftmostPaternalNode =
      paternalAuTrees.length > 0 ? nodeMap[paternalAuTrees[0].member.id] : fatherNode;
    const anchorX = compact
      ? leftmostPaternalNode.x + leftmostPaternalNode.boxW / 2 - 21
      : leftmostPaternalNode.x;
    const anchorY = compact
      ? leftmostPaternalNode.y + 23
      : leftmostPaternalNode.y + leftmostPaternalNode.boxH / 2;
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

  // 8B. Maternal Cậu/Dì chip OR Master "+Bên ngoại" chip on Mẹ
  if (motherNode && hasMaternalBranchData) {
    if (!showMaternalSide) {
      const label = '+Bên ngoại';
      const chipW = 86;
      const anchorX = compact
        ? motherNode.x + motherNode.boxW / 2 + 21
        : motherNode.x + motherNode.boxW;
      const anchorY = compact ? motherNode.y + 23 : motherNode.y + motherNode.boxH / 2;
      chips.push({
        id: 'chip-maternal-side',
        kind: 'maternal_side',
        label,
        count: (mother?.fatherId ? 1 : 0) + (mother?.motherId ? 1 : 0) + maternalAuRaw.length,
        expanded: false,
        side: 'maternal',
        x: motherNode.x + motherNode.boxW + 16,
        y: anchorY - chipH / 2,
        w: chipW,
        h: chipH,
        anchorX,
        anchorY,
      });
    } else if (maternalAuRaw.length > 0) {
      const label = effectiveShowMaternalAU ? '− Cậu/Dì' : `+${maternalAuRaw.length} Cậu/Dì`;
      const chipW = Math.max(76, label.length * 6.8 + 18);
      const rightmostMaternalNode =
        maternalAuTrees.length > 0
          ? nodeMap[maternalAuTrees[maternalAuTrees.length - 1].member.id]
          : motherNode;
      const anchorX = compact
        ? rightmostMaternalNode.x + rightmostMaternalNode.boxW / 2 + 21
        : rightmostMaternalNode.x + rightmostMaternalNode.boxW;
      const anchorY = compact
        ? rightmostMaternalNode.y + 23
        : rightmostMaternalNode.y + rightmostMaternalNode.boxH / 2;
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

  // 8C. Siblings chip (+N ACE / − ACE) on Tier 0
  if (allSiblings.length > 0) {
    const label = showSiblings ? '− ACE' : `+${allSiblings.length} ACE`;
    const chipW = Math.max(66, label.length * 6.8 + 18);
    const rightmostTier0 =
      showSiblings && youngerSiblingTrees.length > 0
        ? nodeMap[youngerSiblingTrees[youngerSiblingTrees.length - 1].member.id]
        : focusNode;
    const anchorX =
      compact && !rightmostTier0.isMultiSpouseCluster
        ? rightmostTier0.x + rightmostTier0.boxW / 2 + 22
        : rightmostTier0.x + rightmostTier0.boxW;
    const anchorY = compact
      ? rightmostTier0.y + 23
      : rightmostTier0.y + rightmostTier0.primaryH / 2;
    const chipX = rightmostTier0.x + rightmostTier0.boxW + 14;

    // Fallback safety check (already reserved in occupiedMaxXByTier, kept for belt-and-suspenders)
    const collidesRight = maternalAuTrees.some((t) => {
      let overlap = false;
      const walk = (n: DownTreeNode) => {
        const hn = nodeMap[n.member.id];
        if (
          hn &&
          hn.tier === 0 &&
          hn.x < chipX + chipW + 10 &&
          hn.x + hn.boxW > chipX - 6
        ) {
          overlap = true;
        }
        for (const c of n.children) walk(c);
      };
      walk(t);
      return overlap;
    });

    if (collidesRight) {
      const extraShift = chipW + 26;
      const shiftMaternalNodeIds = new Set<string>();
      const collectIds = (n: DownTreeNode) => {
        shiftMaternalNodeIds.add(n.member.id);
        for (const c of n.children) collectIds(c);
      };
      for (const t of maternalAuTrees) collectIds(t);
      for (const id of shiftMaternalNodeIds) {
        const hn = nodeMap[id];
        if (!hn) continue;
        hn.x += extraShift;
        hn.primaryX += extraShift;
        hn.spouseX += extraShift;
        for (const br of hn.spouseBranches) {
          br.slotX += extraShift;
          br.toggleX += extraShift;
          br.outX += extraShift;
        }
      }
      for (const c of chips) {
        if (c.kind === 'maternal_au') {
          c.x += extraShift;
          c.anchorX += extraShift;
        }
      }
      const mgpUnit = parentsCoupleUnit?.rightUpper ?? null;
      const mgpExit = mgpUnit ? getAncestorUnitExitPoint(mgpUnit) : null;
      for (const edge of edges) {
        if (shiftMaternalNodeIds.has(edge.toId) || shiftMaternalNodeIds.has(edge.fromId)) {
          const fromN = nodeMap[edge.fromId];
          const toN = nodeMap[edge.toId];
          if (!fromN || !toN) continue;
          const inX = toN.primaryX + toN.primaryW / 2;
          const inY = toN.y + (compact ? 3 : 0);
          if (edge.id.startsWith('edge-mau-sib-')) {
            const mTopX = fromN.primaryX + fromN.primaryW / 2;
            const arcY = Math.min(fromN.y, toN.y) - 22;
            edge.path = `M ${mTopX.toFixed(1)} ${inY.toFixed(1)} C ${mTopX.toFixed(1)} ${arcY.toFixed(1)}, ${inX.toFixed(1)} ${arcY.toFixed(1)}, ${inX.toFixed(1)} ${inY.toFixed(1)}`;
          } else if (edge.id.startsWith('edge-mau-half-')) {
            const outX = fromN.primaryX + fromN.primaryW / 2;
            const outY = fromN.y + fromN.boxH;
            edge.path = makeVerticalBezier(outX, outY, inX, inY);
          } else if (edge.id.startsWith('edge-mau-') && mgpExit) {
            edge.path = makeVerticalBezier(mgpExit.x, mgpExit.y, inX, inY);
          } else {
            const br = edge.branchKey
              ? fromN.spouseBranches.find((b) => b.branchKey === edge.branchKey)
              : undefined;
            const outX = br ? br.outX : fromN.x + fromN.boxW / 2;
            const outY = br
              ? br.outY
              : fromN.y + fromN.boxH + (fromN.canExpandDown ? (compact ? 22 : 20) : 0);
            edge.path = makeVerticalBezier(outX, outY, inX, inY);
          }
        }
      }
    }

    chips.push({
      id: 'chip-siblings',
      kind: 'siblings',
      label,
      count: allSiblings.length,
      expanded: showSiblings,
      side: 'center',
      x: chipX,
      y: anchorY - chipH / 2,
      w: chipW,
      h: chipH,
      anchorX,
      anchorY,
    });
  }

  // ==================== 9. SECTION LABELS ("Bên nội" / "Bên ngoại") ====================
  const topY = tierTopY.get(minTier) ?? 0;
  if (parentsCoupleUnit) {
    let paternalLabelX: number | null = null;
    let maternalLabelX: number | null = null;

    if (fatherNode) {
      if (parentsCoupleUnit.leftUpper) {
        paternalLabelX =
          (parentsCoupleUnit.leftUpper.minX + parentsCoupleUnit.leftUpper.maxX) / 2;
      } else {
        paternalLabelX = fatherNode.x + fatherNode.boxW / 2;
      }
    }
    if (motherNode && showMaternalSide && hasMaternalBranchData) {
      if (parentsCoupleUnit.rightUpper) {
        maternalLabelX =
          (parentsCoupleUnit.rightUpper.minX + parentsCoupleUnit.rightUpper.maxX) / 2;
      } else {
        maternalLabelX = motherNode.x + motherNode.boxW / 2;
      }
    }

    // Ensure crisp horizontal spacing between "BÊN NỘI" and "BÊN NGOẠI" even when both are collapsed in Compact mode
    if (paternalLabelX !== null && maternalLabelX !== null) {
      const minLabelGap = 92;
      const curGap = maternalLabelX - paternalLabelX;
      if (curGap < minLabelGap) {
        const push = (minLabelGap - curGap) / 2;
        paternalLabelX -= push;
        maternalLabelX += push;
      }
    }

    if (paternalLabelX !== null) {
      sectionLabels.push({
        id: 'label-paternal',
        text: 'Bên nội',
        side: 'paternal',
        x: paternalLabelX,
        y: topY - 46,
      });
    }
    if (maternalLabelX !== null) {
      sectionLabels.push({
        id: 'label-maternal',
        text: 'Bên ngoại',
        side: 'maternal',
        x: maternalLabelX,
        y: topY - 46,
      });
    }
  }

  // ==================== 10. COMPUTE WORLD BOUNDS ====================
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y - (n.canExpandUp ? 36 : 10));
    maxX = Math.max(maxX, n.x + n.boxW);
    maxY = Math.max(maxY, n.y + n.boxH + (n.canExpandDown ? 28 : 8));
  }
  for (const c of chips) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + c.w);
    maxY = Math.max(maxY, c.y + c.h);
  }
  for (const lbl of sectionLabels) {
    minY = Math.min(minY, lbl.y - 16);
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
      paternalAuCount: paternalAuRaw.length,
      maternalAuCount: maternalAuRaw.length,
      totalGrandchildrenCount,
      hasMaternalBranchData,
      hasParents,
    },
  };
}
