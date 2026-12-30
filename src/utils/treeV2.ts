import type {
  KinshipResult,
  LineageInfo,
  Marriage,
  Member,
  ResolvedTreeSpouse,
  Tree5ChildNode,
  Tree5Model,
} from '../types/genealogy';
import { getActiveMembers, getChildren, getSpouses, resolveTreeSpouses } from './genealogy';
import { analyzeKinshipV6 } from './kinship';

export type TreeV2Orientation = 'vertical' | 'horizontal';
export type TreeV2Theme = 'light' | 'classic-gold';
export type TreeV2MobileView = 'tree' | 'drilldown';

export const TREE_V2_PREFS_KEY = 'gp_dinhxuan_treev2_prefs_v62';

export interface TreeV2Prefs {
  orientation: TreeV2Orientation;
  showSpouses: boolean;
  showDivorced: boolean;
  patrilinealOnly: boolean;
  compact: boolean;
  theme: TreeV2Theme;
  focusAccordion: boolean;
  mobileView: TreeV2MobileView;
  compactCouple: boolean;
}

export const DEFAULT_TREE_V2_PREFS: TreeV2Prefs = {
  orientation: 'horizontal',
  showSpouses: true,
  showDivorced: false,
  patrilinealOnly: false,
  compact: false,
  theme: 'light',
  focusAccordion: false,
  mobileView: 'tree',
  compactCouple: true,
};

export const TREE_V2_CFG = {
  MIN_ZOOM: 0.25,
  MAX_ZOOM: 2.5,
  DEFAULT_DEPTH_NORMAL: 4, // 5 tiers (depth 0..4)
  DEFAULT_DEPTH_CLAN: 3, // 4 tiers from Thủy tổ
  MAX_RENDER_NODES: 650,
  PAD_X: 64,
  PAD_Y: 54,
  NORMAL: {
    PRIMARY_W: 174,
    PRIMARY_H: 58,
    SPOUSE_W: 154,
    SPOUSE_H: 46,
    STACKED_SPOUSE_H: 28,
    COUPLE_GAP: 10,
    LEVEL_GAP_V: 54,
    SIB_GAP_V: 16,
    LEVEL_GAP_H: 68,
    SIB_GAP_H: 14,
  },
  COMPACT: {
    PRIMARY_W: 94,
    PRIMARY_H: 70,
    SPOUSE_W: 94,
    SPOUSE_H: 16,
    STACKED_SPOUSE_H: 16,
    COUPLE_GAP: 0,
    LEVEL_GAP_V: 50,
    SIB_GAP_V: 12,
    LEVEL_GAP_H: 42,
    SIB_GAP_H: 12,
  },
} as const;

export const UNKNOWN_SPOUSE_BRANCH_ID = '__unknown__';

export function makeSpouseBranchKey(memberId: string, spouseId: string): string {
  return `${memberId}::${spouseId}`;
}

export interface TreeV2SpouseBranch {
  /** Toggle key stored in collapsedMap / expandedMap: `${memberId}::${spouseId}` */
  branchKey: string;
  /** Spouse member ID, or UNKNOWN_SPOUSE_BRANCH_ID for children with no recorded mother/father */
  spouseId: string;
  spouse: Member | null;
  isDivorced: boolean;
  displayIndex: number; // 1..n for spouses, 0 for unknown-other-parent bucket
  roleShortLabel: string;
  totalChildrenCount: number;
  totalDescendantCount: number;
  visibleChildrenCount: number;
  hiddenChildrenCount: number;
  isExpanded: boolean;
  /** Absolute SVG coords of this spouse's slot inside the cluster / card */
  slotX: number;
  slotY: number;
  slotW: number;
  slotH: number;
  /** Exact toggle badge center (x, y) */
  toggleX: number;
  toggleY: number;
  /** Exact outgoing Cubic Bezier anchor (x, y) */
  outX: number;
  outY: number;
}

export interface TreeV2LayoutNode {
  id: string;
  member: Member;
  lineage?: LineageInfo;
  depth: number;
  parentId: string | null;
  spouse: Member | null;
  spouseLineage?: LineageInfo;
  spouseEntries: ResolvedTreeSpouse[];
  extraSpousesCount: number;
  allSpouses: Member[];
  /** True when this node uses the 1A Multi-Spouse Cluster layout (2+ visible spouses) */
  isMultiSpouseCluster: boolean;
  /** Per-spouse visual slots & independent branch toggle ports (populated when isMultiSpouseCluster is true) */
  spouseBranches: TreeV2SpouseBranch[];
  /** Which spouse branch key of parentId this node belongs to (for Bezier routing & inter-spouse gap) */
  parentBranchKey?: string;
  /** True when rendered parent used a Multi-Spouse Cluster (so child needs no clunky ①/② badge) */
  parentUsesSpouseCluster?: boolean;
  /** 1-based spouse index of this child's other parent when rendered parent has >= 2 spouses */
  parentSpouseIndex?: number;
  parentSpouseName?: string;
  parentSpouseFullName?: string;
  totalChildrenCount: number;
  totalDescendantCount: number;
  visibleChildrenCount: number;
  hiddenChildrenCount: number;
  hiddenByPatrilineal: boolean;
  isExpanded: boolean;
  isHighlighted: boolean;
  compactCoupleStacked: boolean;
  // Positioned geometry (in SVG/canvas coordinates)
  x: number;
  y: number;
  boxW: number;
  boxH: number;
  primaryW: number;
  primaryH: number;
  spouseW: number;
  spouseH: number;
  coupleGap: number;
  primaryX: number;
  primaryY: number;
  spouseX: number;
  spouseY: number;
}

export interface TreeV2LayoutEdge {
  id: string;
  fromId: string;
  toId: string;
  pathD: string;
  isHighlight: boolean;
  /** Optional parent spouse branch key for visual grouping */
  branchKey?: string;
}

export interface TreeV2LayoutResult {
  rootId: string;
  orientation: TreeV2Orientation;
  nodes: TreeV2LayoutNode[];
  edges: TreeV2LayoutEdge[];
  nodeById: Record<string, TreeV2LayoutNode>;
  width: number;
  height: number;
  totalNodes: number;
  maxRenderedDepth: number;
  truncated: boolean;
  hasCollapsibleNodes: boolean;
  hasExpandableNodes: boolean;
}

export interface TreeV2LayoutOptions {
  members: Member[];
  marriages: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  rootId: string;
  orientation: TreeV2Orientation;
  maxDepth?: number;
  showSpouses?: boolean;
  showDivorced?: boolean;
  patrilinealOnly?: boolean;
  compact?: boolean;
  compactCouple?: boolean;
  expandedMap?: Record<string, boolean>;
  collapsedMap?: Record<string, boolean>;
  highlightPathIds?: string[];
}

export function loadTreeV2Prefs(): TreeV2Prefs {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_TREE_V2_PREFS };
    }
    const raw = window.localStorage.getItem(TREE_V2_PREFS_KEY);
    if (!raw) return { ...DEFAULT_TREE_V2_PREFS };
    const parsed = JSON.parse(raw) as Partial<TreeV2Prefs>;
    return {
      orientation: parsed.orientation === 'vertical' ? 'vertical' : 'horizontal',
      showSpouses: typeof parsed.showSpouses === 'boolean' ? parsed.showSpouses : true,
      showDivorced: typeof parsed.showDivorced === 'boolean' ? parsed.showDivorced : false,
      patrilinealOnly:
        typeof parsed.patrilinealOnly === 'boolean' ? parsed.patrilinealOnly : false,
      compact: typeof parsed.compact === 'boolean' ? parsed.compact : false,
      theme: parsed.theme === 'classic-gold' ? 'classic-gold' : 'light',
      focusAccordion:
        typeof parsed.focusAccordion === 'boolean' ? parsed.focusAccordion : false,
      mobileView: parsed.mobileView === 'drilldown' ? 'drilldown' : 'tree',
      compactCouple:
        typeof parsed.compactCouple === 'boolean' ? parsed.compactCouple : true,
    };
  } catch {
    return { ...DEFAULT_TREE_V2_PREFS };
  }
}

export function saveTreeV2Prefs(prefs: TreeV2Prefs): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(TREE_V2_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

/**
 * Returns the ordered ancestor chain from root ancestor -> ... -> memberId.
 * Prefers fatherId (patrilineal line), falls back to motherId if fatherId is absent.
 */
export function getAncestorChain(
  memberId: string,
  members: Member[],
  maxSteps = 15
): Member[] {
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  const start = byId.get(memberId);
  if (!start) return [];

  const chain: Member[] = [];
  const visited = new Set<string>();
  let curr: Member | undefined = start;

  while (curr && !visited.has(curr.id) && chain.length < maxSteps) {
    visited.add(curr.id);
    chain.push(curr);
    const nextParentId: string | undefined =
      curr.fatherId && byId.has(curr.fatherId)
        ? curr.fatherId
        : curr.motherId && byId.has(curr.motherId)
          ? curr.motherId
          : undefined;
    curr = nextParentId ? byId.get(nextParentId) : undefined;
  }

  return chain.reverse();
}

/**
 * Finds the clan's top Thủy tổ root ID (DX0001 / DX-01-001 / earliest Gen 1 male).
 */
export function findClanFounderId(
  members: Member[],
  lineageMap?: Record<string, LineageInfo>
): string {
  const active = getActiveMembers(members);
  if (active.length === 0) return '';
  const byId = new Map(active.map((m) => [m.id, m]));
  if (byId.has('DX0001')) return 'DX0001';
  if (byId.has('DX-01-001')) return 'DX-01-001';

  const bloodRoots = active
    .filter((m) => !m.fatherId && lineageMap?.[m.id]?.isBloodDinhXuan)
    .sort((a, b) => (a.generation ?? 99) - (b.generation ?? 99));
  if (bloodRoots.length > 0) return bloodRoots[0].id;

  const gen1 = active
    .filter((m) => !m.fatherId && m.gender === 'male')
    .sort((a, b) => (a.generation ?? 99) - (b.generation ?? 99));
  return gen1[0]?.id ?? active[0].id;
}

/**
 * Computes default Tree V2 root: climbs up to `stepsUp` (default 2) generations above `focusId`.
 * If `focusId` is an in-law with no parents in DB, switches to their spouse first before climbing.
 */
export function computeDefaultTreeV2RootId(
  focusId: string,
  members: Member[],
  marriages: Marriage[],
  stepsUp = 2
): string {
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  let curr = byId.get(focusId);
  if (!curr) return active[0]?.id ?? '';

  if (!curr.fatherId && !curr.motherId) {
    const spouses = getSpouses(curr, active, marriages);
    const rootedSpouse = spouses.find((s) => Boolean(s.fatherId || s.motherId));
    if (rootedSpouse) {
      curr = rootedSpouse;
    }
  }

  const visited = new Set<string>([curr.id]);
  for (let i = 0; i < stepsUp; i++) {
    const parentId: string | undefined =
      curr.fatherId && byId.has(curr.fatherId)
        ? curr.fatherId
        : curr.motherId && byId.has(curr.motherId)
          ? curr.motherId
          : undefined;
    if (!parentId || visited.has(parentId)) break;
    visited.add(parentId);
    curr = byId.get(parentId)!;
  }

  return curr.id;
}

/**
 * Finds the shortest bloodline path from `rootId` down to `targetId` (ordered `[rootId, ..., targetId]`).
 * If `targetId` is an in-law spouse of a descendant of `rootId`, bridges via that spouse and returns the descendant path
 * (with `targetId` appended so highlighting works smoothly on couple cards).
 */
export function findBloodPathFromRoot(
  rootId: string,
  targetId: string,
  members: Member[],
  marriages: Marriage[] = []
): string[] {
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  if (!byId.has(rootId) || !byId.has(targetId)) return [];
  if (rootId === targetId) return [rootId];

  const searchDownward = (goalId: string): string[] | null => {
    const visited = new Set<string>([rootId]);
    const parentPtr = new Map<string, string>();
    const queue: string[] = [rootId];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur === goalId) {
        const path: string[] = [];
        let node: string | undefined = goalId;
        while (node) {
          path.push(node);
          node = parentPtr.get(node);
        }
        return path.reverse();
      }
      const kids = getChildren(cur, active);
      for (const kid of kids) {
        if (!visited.has(kid.id)) {
          visited.add(kid.id);
          parentPtr.set(kid.id, cur);
          queue.push(kid.id);
        }
      }
    }
    return null;
  };

  const direct = searchDownward(targetId);
  if (direct) return direct;

  // Fallback: targetId may be a spouse of a descendant
  const targetMember = byId.get(targetId)!;
  const spouses = getSpouses(targetMember, active, marriages);
  for (const sp of spouses) {
    const viaSpouse = searchDownward(sp.id);
    if (viaSpouse) {
      return [...viaSpouse, targetId];
    }
  }

  return [];
}

interface InternalSpouseBranchSpec {
  branchKey: string;
  spouseId: string;
  spouse: Member | null;
  isDivorced: boolean;
  displayIndex: number;
  roleShortLabel: string;
  totalChildrenCount: number;
  totalDescendantCount: number;
  visibleChildrenCount: number;
  hiddenChildrenCount: number;
  isExpanded: boolean;
}

interface InternalTreeNode {
  id: string;
  member: Member;
  depth: number;
  parentId: string | null;
  spouse: Member | null;
  spouseEntries: ResolvedTreeSpouse[];
  extraSpousesCount: number;
  allSpouses: Member[];
  isMultiSpouseCluster: boolean;
  branchSpecs: InternalSpouseBranchSpec[];
  parentBranchKey?: string;
  parentUsesSpouseCluster?: boolean;
  parentSpouseIndex?: number;
  parentSpouseName?: string;
  parentSpouseFullName?: string;
  totalChildrenCount: number;
  totalDescendantCount: number;
  hiddenByPatrilineal: boolean;
  isExpanded: boolean;
  isHighlighted: boolean;
  compactCoupleStacked: boolean;
  children: InternalTreeNode[];
  boxW: number;
  boxH: number;
  primaryW: number;
  primaryH: number;
  spouseW: number;
  spouseH: number;
  coupleGap: number;
  // Reingold-Tilford contour packing fields along sibling axis
  prelim: number;
  mod: number;
  leftContour: number[];
  rightContour: number[];
  x: number;
  y: number;
}

/**
 * Computes descendant counts in O(N) using a memoized map so "+N" pills show exact hidden subtree counts.
 */
function buildDescendantCountMap(
  active: Member[],
  patrilinealOnly: boolean
): Map<string, number> {
  const childrenByParent = new Map<string, Member[]>();
  for (const m of active) {
    if (m.fatherId) {
      const list = childrenByParent.get(m.fatherId) ?? [];
      list.push(m);
      childrenByParent.set(m.fatherId, list);
    }
    if (m.motherId && m.motherId !== m.fatherId) {
      const list = childrenByParent.get(m.motherId) ?? [];
      list.push(m);
      childrenByParent.set(m.motherId, list);
    }
  }

  const byId = new Map(active.map((m) => [m.id, m]));
  const memo = new Map<string, number>();

  const countFor = (id: string, visiting: Set<string>, depth: number): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id) || depth > 20) return 0;
    const member = byId.get(id);
    if (!member) return 0;
    if (patrilinealOnly && depth > 0 && member.gender === 'female') return 0;

    visiting.add(id);
    const kids = childrenByParent.get(id) ?? [];
    let total = 0;
    for (const kid of kids) {
      if (visiting.has(kid.id)) continue;
      total += 1 + countFor(kid.id, visiting, depth + 1);
    }
    visiting.delete(id);
    memo.set(id, total);
    return total;
  };

  for (const m of active) {
    countFor(m.id, new Set<string>(), 0);
  }
  return memo;
}

/**
 * Pure Reingold–Tilford Contour-Packing Tidy Tree layout engine (V3 upgrade, 100% V2 API compatible).
 * Packs sibling subtrees tightly into open contour pockets to eliminate wide horizontal sprawl,
 * supports Vertical (top-down) and Horizontal (left-right), compact stacked couple cards,
 * per-node expand/collapse, patrilineal-only filter, highlight bloodline auto-expansion, and MAX_RENDER_NODES guard.
 */
export function computeTreeV2Layout(options: TreeV2LayoutOptions): TreeV2LayoutResult {
  const {
    members,
    marriages,
    lineageMap = {},
    rootId,
    orientation,
    maxDepth = TREE_V2_CFG.DEFAULT_DEPTH_NORMAL,
    showSpouses = true,
    showDivorced = false,
    patrilinealOnly = false,
    compact = false,
    compactCouple = false,
    expandedMap = {},
    collapsedMap = {},
    highlightPathIds = [],
  } = options;

  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  const rootMember = byId.get(rootId) ?? active[0];

  if (!rootMember) {
    return {
      rootId: '',
      orientation,
      nodes: [],
      edges: [],
      nodeById: {},
      width: 320,
      height: 240,
      totalNodes: 0,
      maxRenderedDepth: 0,
      truncated: false,
      hasCollapsibleNodes: false,
      hasExpandableNodes: false,
    };
  }

  const dims = compact ? TREE_V2_CFG.COMPACT : TREE_V2_CFG.NORMAL;
  const descendantCounts = buildDescendantCountMap(active, patrilinealOnly);
  const highlightSet = new Set(highlightPathIds);
  const seenRenderedIds = new Set<string>();
  let nodeCount = 0;
  let truncated = false;
  let maxRenderedDepth = 0;

  const getShortGivenName = (fullName: string): string => {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 2) return fullName.trim();
    return parts.slice(-2).join(' ');
  };

  // Compact (Icon tròn) sleek bottom-right kissing companion chain (zero heavy capsule!)
  const COMPACT_CHAIN_PRIMARY_CX = 39; // primary circle center (r=21 -> left rim at +18)
  const COMPACT_CHAIN_FIRST_SP_X = 55.5; // spouse 1 bottom-right badge (cx + 16.5, matching single-spouse)
  const COMPACT_CHAIN_SP_STEP_X = 24;  // kissing rims for r=11.5 circles (2*11.5 + 1px)
  const COMPACT_CHAIN_H_ROW_H = 26;    // horizontal mode compact vertical companion step
  const COMPACT_CHAIN_H_BOX_W = 124;

  const buildSubtree = (
    member: Member,
    depth: number,
    parentId: string | null,
    ancestors: Set<string>,
    parentSpouseMeta?: {
      index: number;
      shortName: string;
      fullName: string;
      branchKey?: string;
      parentUsesSpouseCluster?: boolean;
    }
  ): InternalTreeNode | null => {
    if (ancestors.has(member.id) || seenRenderedIds.has(member.id)) return null;
    if (nodeCount >= TREE_V2_CFG.MAX_RENDER_NODES) {
      truncated = true;
      return null;
    }

    seenRenderedIds.add(member.id);
    nodeCount += 1;
    if (depth > maxRenderedDepth) maxRenderedDepth = depth;

    const spouseEntries = showSpouses
      ? resolveTreeSpouses(member, active, marriages, { showDivorced })
      : [];
    const allSpouses = spouseEntries.map((e) => e.spouse);
    const primarySpouse = allSpouses.length > 0 ? allSpouses[0] : null;
    const extraSpousesCount = allSpouses.length > 1 ? allSpouses.length - 1 : 0;
    const isMultiSpouseCluster = showSpouses && spouseEntries.length >= 2;
    const visibleClusterSpouses = spouseEntries.slice(0, 4);

    // Also mark couple as highlighted if primary OR any visible spouse is in highlightSet
    const isHighlighted =
      highlightSet.has(member.id) || allSpouses.some((sp) => highlightSet.has(sp.id));

    const rawKids = getChildren(member.id, active).filter(
      (k) => !ancestors.has(k.id) && k.id !== member.id
    );

    const onHighlightLine = highlightSet.has(member.id);
    const stoppedByPatrilineal =
      patrilinealOnly && depth > 0 && member.gender === 'female' && !onHighlightLine;

    const explicitlyCollapsed = Boolean(collapsedMap[member.id]);
    const explicitlyExpanded = Boolean(expandedMap[member.id]);

    const nextAncestors = new Set(ancestors);
    nextAncestors.add(member.id);

    const childNodes: InternalTreeNode[] = [];
    const branchSpecs: InternalSpouseBranchSpec[] = [];

    if (isMultiSpouseCluster) {
      // 1A + 2A: Partition children cleanly by visible spouse (plus optional unknown-other-parent bucket)
      const visibleSpouseIdSet = new Set(visibleClusterSpouses.map((e) => e.spouse.id));
      const kidsBySpouseId = new Map<string, Member[]>();
      for (const e of visibleClusterSpouses) {
        kidsBySpouseId.set(e.spouse.id, []);
      }
      const unknownKids: Member[] = [];

      for (const kid of rawKids) {
        const otherParentId =
          kid.fatherId === member.id
            ? kid.motherId
            : kid.motherId === member.id
              ? kid.fatherId
              : undefined;
        if (otherParentId && visibleSpouseIdSet.has(otherParentId)) {
          kidsBySpouseId.get(otherParentId)!.push(kid);
        } else {
          unknownKids.push(kid);
        }
      }

      // Build ordered buckets: optional unknown-parent bucket under Primary first (leftmost), then Spouse 1..N
      const orderedBuckets: Array<{
        spouseId: string;
        spouse: Member | null;
        isDivorced: boolean;
        displayIndex: number;
        roleShortLabel: string;
        kids: Member[];
      }> = [];

      if (unknownKids.length > 0) {
        orderedBuckets.push({
          spouseId: UNKNOWN_SPOUSE_BRANCH_ID,
          spouse: null,
          isDivorced: false,
          displayIndex: 0,
          roleShortLabel: 'Chưa rõ mẹ/cha',
          kids: unknownKids,
        });
      }

      for (const entry of visibleClusterSpouses) {
        orderedBuckets.push({
          spouseId: entry.spouse.id,
          spouse: entry.spouse,
          isDivorced: entry.isDivorced,
          displayIndex: entry.displayIndex,
          roleShortLabel: entry.roleShortLabel,
          kids: kidsBySpouseId.get(entry.spouse.id) ?? [],
        });
      }

      for (const bucket of orderedBuckets) {
        const branchKey = makeSpouseBranchKey(member.id, bucket.spouseId);
        const branchExplicitlyCollapsed = Boolean(collapsedMap[branchKey]);
        const branchExplicitlyExpanded = Boolean(expandedMap[branchKey]);
        const branchHasHighlight = bucket.kids.some((k) => highlightSet.has(k.id));

        let shouldExpandBranch = false;
        if (bucket.kids.length > 0 && !stoppedByPatrilineal) {
          if (branchExplicitlyCollapsed) {
            shouldExpandBranch = false;
          } else if (explicitlyCollapsed && !branchExplicitlyExpanded) {
            shouldExpandBranch = false;
          } else if (branchExplicitlyExpanded || explicitlyExpanded || branchHasHighlight) {
            shouldExpandBranch = true;
          } else {
            shouldExpandBranch = depth < maxDepth;
          }
        }

        let visibleInBranch = 0;
        if (shouldExpandBranch) {
          for (const kid of bucket.kids) {
            const kidMeta = bucket.spouse
              ? {
                  index: bucket.displayIndex,
                  shortName: getShortGivenName(bucket.spouse.fullName),
                  fullName: bucket.spouse.fullName,
                  branchKey,
                  parentUsesSpouseCluster: true,
                }
              : {
                  index: 0,
                  shortName: '',
                  fullName: '',
                  branchKey,
                  parentUsesSpouseCluster: true,
                };
            const sub = buildSubtree(kid, depth + 1, member.id, nextAncestors, kidMeta);
            if (sub) {
              childNodes.push(sub);
              visibleInBranch += 1;
            }
          }
        }

        const branchDescCount = bucket.kids.reduce(
          (sum, k) => sum + 1 + (descendantCounts.get(k.id) ?? 0),
          0
        );

        branchSpecs.push({
          branchKey,
          spouseId: bucket.spouseId,
          spouse: bucket.spouse,
          isDivorced: bucket.isDivorced,
          displayIndex: bucket.displayIndex,
          roleShortLabel: bucket.roleShortLabel,
          totalChildrenCount: bucket.kids.length,
          totalDescendantCount: branchDescCount,
          visibleChildrenCount: visibleInBranch,
          hiddenChildrenCount: Math.max(0, bucket.kids.length - visibleInBranch),
          isExpanded: visibleInBranch > 0,
        });
      }
    } else {
      const hasHighlightedDescendant = rawKids.some((k) => highlightSet.has(k.id));
      let shouldExpandChildren = false;
      if (rawKids.length > 0 && !stoppedByPatrilineal) {
        if (explicitlyCollapsed) {
          shouldExpandChildren = false;
        } else if (explicitlyExpanded || hasHighlightedDescendant) {
          shouldExpandChildren = true;
        } else {
          shouldExpandChildren = depth < maxDepth;
        }
      }
      if (shouldExpandChildren) {
        for (const kid of rawKids) {
          const sub = buildSubtree(kid, depth + 1, member.id, nextAncestors);
          if (sub) childNodes.push(sub);
        }
      }
    }

    // Couple geometry:
    // - Compact (Icon tròn):
    //   * Single spouse: overlapping bottom-right companion badge (94 x 86).
    //   * Multi-spouse (2+): sleek bottom-right companion chain (no heavy capsule!),
    //     each spouse sitting right next to the previous with its own (+N / −) toggle!
    // - Full Card (Thẻ đầy đủ):
    //   * Always uses the classic unified fused stacked card (174 x (58 + N*28)),
    //     while preserving independent per-spouse branch split toggles!
    const useStackedCouple = Boolean(primarySpouse)
      ? compact
        ? !isMultiSpouseCluster
        : isMultiSpouseCluster || orientation === 'horizontal' || compactCouple
      : false;

    let boxW: number = dims.PRIMARY_W;
    let boxH: number = dims.PRIMARY_H;
    let primaryW: number = dims.PRIMARY_W;
    let primaryH: number = dims.PRIMARY_H;
    let spouseW: number = dims.SPOUSE_W;
    let spouseH: number = dims.SPOUSE_H;

    if (isMultiSpouseCluster) {
      const spCount = visibleClusterSpouses.length;
      if (compact) {
        if (orientation === 'vertical') {
          primaryW = COMPACT_CHAIN_PRIMARY_CX * 2;
          primaryH = dims.PRIMARY_H;
          spouseW = COMPACT_CHAIN_SP_STEP_X;
          spouseH = dims.PRIMARY_H + dims.STACKED_SPOUSE_H;
          const activeChildCount = branchSpecs.filter((s) => s.totalChildrenCount > 0).length;
          boxW = Math.max(
            110,
            Math.ceil(COMPACT_CHAIN_FIRST_SP_X + (spCount - 1) * COMPACT_CHAIN_SP_STEP_X + 29),
            activeChildCount >= 3 ? activeChildCount * 36 + 12 : 0
          );
          boxH = dims.PRIMARY_H + dims.STACKED_SPOUSE_H;
        } else {
          // Horizontal compact: primary circle top-left + compact spouses stacked at bottom-right
          primaryW = COMPACT_CHAIN_PRIMARY_CX * 2;
          primaryH = dims.PRIMARY_H;
          spouseW = COMPACT_CHAIN_H_BOX_W;
          spouseH = spCount * COMPACT_CHAIN_H_ROW_H;
          boxW = COMPACT_CHAIN_H_BOX_W;
          boxH = Math.max(
            dims.PRIMARY_H + dims.STACKED_SPOUSE_H,
            36 + (spCount - 1) * COMPACT_CHAIN_H_ROW_H + 20
          );
        }
      } else {
        // Full Card (both Vertical & Horizontal): classic unified fused stacked couple card!
        spouseW = dims.PRIMARY_W;
        spouseH = dims.STACKED_SPOUSE_H * spCount;
        boxW = dims.PRIMARY_W;
        boxH = dims.PRIMARY_H + spouseH;
      }
    } else if (primarySpouse) {
      if (compact) {
        spouseW = dims.PRIMARY_W;
        spouseH = dims.STACKED_SPOUSE_H;
        boxW = dims.PRIMARY_W;
        boxH = dims.PRIMARY_H + spouseH;
      } else if (useStackedCouple) {
        spouseW = dims.PRIMARY_W;
        spouseH = dims.STACKED_SPOUSE_H;
        boxW = dims.PRIMARY_W;
        boxH = dims.PRIMARY_H + spouseH;
      } else {
        boxW = dims.PRIMARY_W + dims.COUPLE_GAP + dims.SPOUSE_W;
        boxH = Math.max(dims.PRIMARY_H, dims.SPOUSE_H);
      }
    }

    return {
      id: member.id,
      member,
      depth,
      parentId,
      spouse: primarySpouse,
      spouseEntries,
      extraSpousesCount,
      allSpouses,
      isMultiSpouseCluster,
      branchSpecs,
      parentBranchKey: parentSpouseMeta?.branchKey,
      parentUsesSpouseCluster: parentSpouseMeta?.parentUsesSpouseCluster,
      parentSpouseIndex: parentSpouseMeta?.index || undefined,
      parentSpouseName: parentSpouseMeta?.shortName || undefined,
      parentSpouseFullName: parentSpouseMeta?.fullName || undefined,
      totalChildrenCount: rawKids.length,
      totalDescendantCount: descendantCounts.get(member.id) ?? rawKids.length,
      hiddenByPatrilineal: stoppedByPatrilineal && rawKids.length > 0,
      isExpanded: childNodes.length > 0,
      isHighlighted,
      compactCoupleStacked: useStackedCouple,
      children: childNodes,
      boxW,
      boxH,
      primaryW,
      primaryH,
      spouseW,
      spouseH,
      coupleGap: dims.COUPLE_GAP,
      prelim: 0,
      mod: 0,
      leftContour: [],
      rightContour: [],
      x: 0,
      y: 0,
    };
  };

  const rootTree = buildSubtree(rootMember, 0, null, new Set<string>());
  if (!rootTree) {
    return {
      rootId: rootMember.id,
      orientation,
      nodes: [],
      edges: [],
      nodeById: {},
      width: 320,
      height: 240,
      totalNodes: 0,
      maxRenderedDepth: 0,
      truncated: false,
      hasCollapsibleNodes: false,
      hasExpandableNodes: false,
    };
  }

  const sibGap = orientation === 'vertical' ? dims.SIB_GAP_V : dims.SIB_GAP_H;
  const levelGap = orientation === 'vertical' ? dims.LEVEL_GAP_V : dims.LEVEL_GAP_H;

  // Compute max box dimension along depth axis per depth level so generations align cleanly
  const maxDepthSizeByLevel = new Map<number, number>();
  const measureLevels = (node: InternalTreeNode) => {
    const size = orientation === 'vertical' ? node.boxH : node.boxW;
    const prev = maxDepthSizeByLevel.get(node.depth) ?? 0;
    if (size > prev) maxDepthSizeByLevel.set(node.depth, size);
    for (const ch of node.children) measureLevels(ch);
  };
  measureLevels(rootTree);

  const levelOffset = new Map<number, number>();
  let acc = orientation === 'vertical' ? TREE_V2_CFG.PAD_Y : TREE_V2_CFG.PAD_X;
  for (let d = 0; d <= maxRenderedDepth; d++) {
    levelOffset.set(d, acc);
    acc +=
      (maxDepthSizeByLevel.get(d) ??
        (orientation === 'vertical' ? dims.PRIMARY_H : dims.PRIMARY_W)) + levelGap;
  }

  // Pass 1 (Reingold–Tilford Contour Packing): assign tight relative `prelim` center coordinates
  // `prelim` is the center of the node along the sibling axis, relative to its subtree origin.
  const computeContours = (node: InternalTreeNode) => {
    const ownSpan = orientation === 'vertical' ? node.boxW : node.boxH;
    const half = ownSpan / 2;

    if (node.children.length === 0) {
      node.prelim = 0;
      node.leftContour = [-half];
      node.rightContour = [half];
      return;
    }

    for (const ch of node.children) {
      computeContours(ch);
    }

    // Place first child at offset 0, then pack every subsequent child tightly against combined rightContour
    const childOffsets: number[] = [0];
    let mergedLeft = [...node.children[0].leftContour];
    let mergedRight = [...node.children[0].rightContour];

    for (let i = 1; i < node.children.length; i++) {
      const prevCh = node.children[i - 1];
      const ch = node.children[i];
      // Add generous inter-branch breathing room when transitioning between children of different spouses!
      const isSpouseBoundary =
        node.isMultiSpouseCluster &&
        prevCh.parentBranchKey &&
        ch.parentBranchKey &&
        prevCh.parentBranchKey !== ch.parentBranchKey;
      const effectiveSibGap = isSpouseBoundary ? Math.round(sibGap * 2.25) : sibGap;

      const maxSharedDepth = Math.min(mergedRight.length, ch.leftContour.length);
      let requiredShift = -Infinity;

      for (let d = 0; d < maxSharedDepth; d++) {
        const needed = mergedRight[d] + effectiveSibGap - ch.leftContour[d];
        if (needed > requiredShift) requiredShift = needed;
      }
      if (!Number.isFinite(requiredShift)) {
        requiredShift = mergedRight[0] + effectiveSibGap - ch.leftContour[0];
      }

      childOffsets.push(requiredShift);

      // Merge child's contours into combined sibling group contours
      for (let d = 0; d < ch.leftContour.length; d++) {
        const shiftedLeft = ch.leftContour[d] + requiredShift;
        if (d >= mergedLeft.length) {
          mergedLeft.push(shiftedLeft);
        } else if (shiftedLeft < mergedLeft[d]) {
          mergedLeft[d] = shiftedLeft;
        }
      }
      for (let d = 0; d < ch.rightContour.length; d++) {
        const shiftedRight = ch.rightContour[d] + requiredShift;
        if (d >= mergedRight.length) {
          mergedRight.push(shiftedRight);
        } else if (shiftedRight > mergedRight[d]) {
          mergedRight[d] = shiftedRight;
        }
      }
    }

    // Center parent cleanly over midpoint of first & last child centers
    const firstCenter = childOffsets[0];
    const lastCenter = childOffsets[childOffsets.length - 1];
    const midCenter = (firstCenter + lastCenter) / 2;

    for (let i = 0; i < node.children.length; i++) {
      node.children[i].prelim = childOffsets[i] - midCenter;
    }

    node.prelim = 0;
    node.leftContour = [-half, ...mergedLeft.map((v) => v - midCenter)];
    node.rightContour = [half, ...mergedRight.map((v) => v - midCenter)];
  };

  computeContours(rootTree);

  // Pass 2: convert relative `prelim` centers into absolute x, y coordinates
  let minSiblingPos = Infinity;
  const assignRawCoords = (node: InternalTreeNode, centerAcc: number) => {
    const center = centerAcc + node.prelim;
    const ownSpan = orientation === 'vertical' ? node.boxW : node.boxH;
    const startPos = center - ownSpan / 2;
    const depthPos = levelOffset.get(node.depth) ?? 0;

    if (startPos < minSiblingPos) minSiblingPos = startPos;

    if (orientation === 'vertical') {
      node.x = startPos;
      node.y = depthPos;
    } else {
      node.x = depthPos;
      node.y = startPos;
    }

    for (const ch of node.children) {
      assignRawCoords(ch, center);
    }
  };

  assignRawCoords(rootTree, 0);

  // Shift entire tree so leftmost/topmost node aligns exactly with PAD_X / PAD_Y
  const padSibling = orientation === 'vertical' ? TREE_V2_CFG.PAD_X : TREE_V2_CFG.PAD_Y;
  const globalShift = padSibling - (Number.isFinite(minSiblingPos) ? minSiblingPos : 0);

  const shiftTree = (node: InternalTreeNode) => {
    if (orientation === 'vertical') {
      node.x += globalShift;
    } else {
      node.y += globalShift;
    }
    for (const ch of node.children) shiftTree(ch);
  };
  shiftTree(rootTree);

  // Pass 3: flatten nodes & generate smooth Cubic Bezier connectors
  const nodes: TreeV2LayoutNode[] = [];
  const edges: TreeV2LayoutEdge[] = [];
  const nodeById: Record<string, TreeV2LayoutNode> = {};
  let maxX = 0;
  let maxY = 0;
  let hasCollapsibleNodes = false;
  let hasExpandableNodes = false;

  const collect = (node: InternalTreeNode) => {
    const primaryX = node.x;
    const primaryY =
      !compact && orientation === 'vertical' && node.spouse && !node.compactCoupleStacked
        ? node.y + (node.boxH - node.primaryH) / 2
        : node.y;
    const spouseX =
      node.compactCoupleStacked || compact
        ? node.x
        : orientation === 'vertical'
          ? node.x + node.primaryW + node.coupleGap
          : node.x;
    const spouseY =
      node.compactCoupleStacked || compact
        ? node.y + node.primaryH
        : orientation === 'vertical'
          ? node.y + (node.boxH - node.spouseH) / 2
          : node.y + node.primaryH;

    // Build exact absolute geometry for each Multi-Spouse branch slot & its independent (+N / −) toggle port
    const spouseBranches: TreeV2SpouseBranch[] = [];
    const branchByKey = new Map<string, TreeV2SpouseBranch>();

    if (node.isMultiSpouseCluster) {
      // Pre-compute evenly distributed bottom X ports for Vertical mode (Full Card & Compact — guarantees zero pill overlap!)
      const activeVerticalKeys =
        orientation === 'vertical'
          ? node.branchSpecs.filter((s) => s.totalChildrenCount > 0).map((s) => s.branchKey)
          : [];
      const verticalBottomToggleX = (branchKey: string): number => {
        const count = activeVerticalKeys.length;
        const idx = activeVerticalKeys.indexOf(branchKey);
        if (count <= 1 || idx < 0) return node.x + node.boxW / 2;
        if (count === 2) {
          const halfSpread = compact ? 20 : 44;
          return idx === 0
            ? node.x + node.boxW / 2 - halfSpread
            : node.x + node.boxW / 2 + halfSpread;
        }
        const inset = compact ? 22 : 28;
        const span = Math.max(40, node.boxW - inset * 2);
        return node.x + inset + (idx * span) / (count - 1);
      };

      let spVisualIdx = 0;
      for (const spec of node.branchSpecs) {
        let slotX = primaryX;
        let slotY = primaryY;
        let slotW = node.primaryW;
        let slotH = node.primaryH;
        let toggleX = node.x + node.boxW / 2;
        let toggleY = node.y + node.boxH + 12;
        let outX = toggleX;
        let outY = toggleY + 6;

        if (spec.spouseId === UNKNOWN_SPOUSE_BRANCH_ID) {
          // Unknown-mother/father children descend straight from Primary slot
          slotX = primaryX;
          slotY = primaryY;
          slotW = node.primaryW;
          slotH = node.primaryH;
          if (orientation === 'vertical') {
            toggleX = verticalBottomToggleX(spec.branchKey);
            toggleY = node.y + node.boxH + (compact ? 14 : 12);
            outX = toggleX;
            outY = toggleY + 6;
          } else {
            toggleX = node.x + node.boxW + 13;
            toggleY = primaryY + (compact ? 23 : node.primaryH / 2);
            outX = toggleX + 6;
            outY = toggleY;
          }
        } else {
          if (compact) {
            if (orientation === 'vertical') {
              const spCx =
                node.x + COMPACT_CHAIN_FIRST_SP_X + spVisualIdx * COMPACT_CHAIN_SP_STEP_X;
              slotW = COMPACT_CHAIN_SP_STEP_X;
              slotH = node.boxH;
              slotX = spCx - slotW / 2;
              slotY = node.y;
              toggleX = verticalBottomToggleX(spec.branchKey);
              toggleY = node.y + node.boxH + 14;
              outX = toggleX;
              outY = toggleY + 6;
            } else {
              const spCy = node.y + 36 + spVisualIdx * COMPACT_CHAIN_H_ROW_H;
              slotX = node.x + 38;
              slotY = spCy - COMPACT_CHAIN_H_ROW_H / 2;
              slotW = node.boxW - 38;
              slotH = COMPACT_CHAIN_H_ROW_H;
              toggleX = node.x + node.boxW + 13;
              toggleY = spCy;
              outX = toggleX + 6;
              outY = toggleY;
            }
          } else {
            // Full Card (classic fused stacked strips in BOTH vertical & horizontal)
            const rowH = TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H;
            slotX = node.x;
            slotY = primaryY + node.primaryH + spVisualIdx * rowH;
            slotW = node.boxW;
            slotH = rowH;
            if (orientation === 'vertical') {
              toggleX = verticalBottomToggleX(spec.branchKey);
              toggleY = node.y + node.boxH + 12;
              outX = toggleX;
              outY = toggleY + 6;
            } else {
              toggleX = node.x + node.boxW + 13;
              toggleY = slotY + rowH / 2;
              outX = toggleX + 6;
              outY = toggleY;
            }
          }
          spVisualIdx += 1;
        }

        const built: TreeV2SpouseBranch = {
          ...spec,
          slotX,
          slotY,
          slotW,
          slotH,
          toggleX,
          toggleY,
          outX,
          outY,
        };
        spouseBranches.push(built);
        branchByKey.set(built.branchKey, built);
      }
    }

    const hiddenChildrenCount = Math.max(0, node.totalChildrenCount - node.children.length);
    if (hiddenChildrenCount > 0 && !node.hiddenByPatrilineal) hasExpandableNodes = true;
    if (node.children.length > 0 && node.depth > 0) hasCollapsibleNodes = true;

    const flat: TreeV2LayoutNode = {
      id: node.id,
      member: node.member,
      lineage: lineageMap[node.id],
      depth: node.depth,
      parentId: node.parentId,
      spouse: node.spouse,
      spouseLineage: node.spouse ? lineageMap[node.spouse.id] : undefined,
      spouseEntries: node.spouseEntries,
      extraSpousesCount: node.extraSpousesCount,
      allSpouses: node.allSpouses,
      isMultiSpouseCluster: node.isMultiSpouseCluster,
      spouseBranches,
      parentBranchKey: node.parentBranchKey,
      parentUsesSpouseCluster: node.parentUsesSpouseCluster,
      parentSpouseIndex: node.parentSpouseIndex,
      parentSpouseName: node.parentSpouseName,
      parentSpouseFullName: node.parentSpouseFullName,
      totalChildrenCount: node.totalChildrenCount,
      totalDescendantCount: node.totalDescendantCount,
      visibleChildrenCount: node.children.length,
      hiddenChildrenCount,
      hiddenByPatrilineal: node.hiddenByPatrilineal,
      isExpanded: node.isExpanded,
      isHighlighted: node.isHighlighted,
      compactCoupleStacked: node.compactCoupleStacked,
      x: node.x,
      y: node.y,
      boxW: node.boxW,
      boxH: node.boxH,
      primaryW: node.primaryW,
      primaryH: node.primaryH,
      spouseW: node.spouseW,
      spouseH: node.spouseH,
      coupleGap: node.coupleGap,
      primaryX,
      primaryY,
      spouseX,
      spouseY,
    };

    nodes.push(flat);
    nodeById[flat.id] = flat;
    maxX = Math.max(maxX, node.x + node.boxW);
    maxY = Math.max(maxY, node.y + node.boxH);

    for (const ch of node.children) {
      let pathD = '';
      const matchedBranch =
        ch.parentBranchKey ? branchByKey.get(ch.parentBranchKey) : undefined;

      // Compute child incoming anchor cleanly (lands right on Primary avatar/card, even if child is multi-spouse!)
      const chPrimaryX = ch.x;

      if (orientation === 'vertical') {
        const outX = matchedBranch
          ? matchedBranch.outX
          : !compact && node.spouse && !node.compactCoupleStacked
            ? node.x + node.primaryW + node.coupleGap / 2
            : node.x + node.boxW / 2;
        const outY = matchedBranch
          ? matchedBranch.outY
          : compact
            ? node.y + node.boxH + 14
            : node.y + node.boxH;
        const inX = ch.isMultiSpouseCluster
          ? chPrimaryX + ch.primaryW / 2
          : ch.compactCoupleStacked || compact
            ? ch.x + ch.boxW / 2
            : ch.x + ch.primaryW / 2;
        const inY = compact
          ? ch.y + 2
          : ch.isMultiSpouseCluster
            ? ch.y
            : ch.y; // Flush with top rim of child avatar circle (cy=23, r=21) or card top
        const midY = (outY + inY) / 2;
        pathD = `M ${outX.toFixed(1)} ${outY.toFixed(1)} C ${outX.toFixed(1)} ${midY.toFixed(1)}, ${inX.toFixed(1)} ${midY.toFixed(1)}, ${inX.toFixed(1)} ${inY.toFixed(1)}`;
      } else {
        const outX = matchedBranch
          ? matchedBranch.outX
          : compact
            ? node.x + node.boxW + 2
            : node.x + node.boxW;
        const outY = matchedBranch
          ? matchedBranch.outY
          : compact
            ? node.y + 23
            : node.y + node.boxH / 2;
        const inX = compact ? ch.x + ch.boxW / 2 - 21 : ch.x;
        const inY = compact
          ? ch.y + 23
          : ch.isMultiSpouseCluster
            ? ch.y + ch.primaryH / 2
            : ch.y + ch.boxH / 2;
        const midX = (outX + inX) / 2;
        pathD = `M ${outX.toFixed(1)} ${outY.toFixed(1)} C ${midX.toFixed(1)} ${outY.toFixed(1)}, ${midX.toFixed(1)} ${inY.toFixed(1)}, ${inX.toFixed(1)} ${inY.toFixed(1)}`;
      }

      const isHighlight = highlightSet.has(node.id) && highlightSet.has(ch.id);
      edges.push({
        id: `${node.id}->${ch.id}`,
        fromId: node.id,
        toId: ch.id,
        pathD,
        isHighlight,
        branchKey: ch.parentBranchKey,
      });

      collect(ch);
    }
  };

  collect(rootTree);

  return {
    rootId: rootMember.id,
    orientation,
    nodes,
    edges,
    nodeById,
    width: Math.max(360, Math.ceil(maxX + TREE_V2_CFG.PAD_X)),
    height: Math.max(260, Math.ceil(maxY + TREE_V2_CFG.PAD_Y)),
    totalNodes: nodes.length,
    maxRenderedDepth,
    truncated,
    hasCollapsibleNodes,
    hasExpandableNodes,
  };
}

/**
 * Expands every currently visible frontier node that still has hidden children by 1 additional tier.
 */
export function expandOneMoreLevelMap(
  layout: TreeV2LayoutResult,
  currentExpanded: Record<string, boolean>,
  currentCollapsed: Record<string, boolean>
): {
  nextExpanded: Record<string, boolean>;
  nextCollapsed: Record<string, boolean>;
  addedCount: number;
} {
  const nextExpanded = { ...currentExpanded };
  const nextCollapsed = { ...currentCollapsed };
  let addedCount = 0;

  for (const node of layout.nodes) {
    if (node.hiddenChildrenCount > 0 && !node.hiddenByPatrilineal) {
      nextExpanded[node.id] = true;
      delete nextCollapsed[node.id];
      addedCount += 1;
    }
  }

  return { nextExpanded, nextCollapsed, addedCount };
}

/**
 * Smart branch toggle with optional Focus Accordion:
 * - When opening a collapsed node, opens 1 level cleanly (auto-folding grandchildren that also have children
 *   so expanding a branch never explodes the canvas) and optionally folds sibling branches at the same level.
 */
export function computeAccordionToggleMaps(params: {
  node: TreeV2LayoutNode;
  layout: TreeV2LayoutResult;
  members: Member[];
  expandedMap: Record<string, boolean>;
  collapsedMap: Record<string, boolean>;
  highlightPathIds?: string[];
  focusAccordion: boolean;
}): {
  nextExpanded: Record<string, boolean>;
  nextCollapsed: Record<string, boolean>;
  didExpand: boolean;
} {
  const {
    node,
    layout,
    members,
    expandedMap,
    collapsedMap,
    highlightPathIds = [],
    focusAccordion,
  } = params;

  const nextExpanded = { ...expandedMap };
  const nextCollapsed = { ...collapsedMap };
  const highlightSet = new Set(highlightPathIds);

  if (node.hiddenChildrenCount > 0 && !node.hiddenByPatrilineal) {
    // Expand this node
    nextExpanded[node.id] = true;
    delete nextCollapsed[node.id];

    // Progressive step: fold newly revealed children that themselves have children
    // unless already explicitly expanded or on highlight line
    const active = getActiveMembers(members);
    const directKids = getChildren(node.id, active);
    for (const kid of directKids) {
      if (highlightSet.has(kid.id) || nextExpanded[kid.id]) continue;
      const grandKids = getChildren(kid.id, active);
      if (grandKids.length > 0) {
        nextCollapsed[kid.id] = true;
      }
    }

    // Focus Accordion: gently collapse sibling branches sharing the same parent (except highlighted spine)
    if (focusAccordion && node.parentId) {
      for (const other of layout.nodes) {
        if (
          other.id !== node.id &&
          other.parentId === node.parentId &&
          other.visibleChildrenCount > 0 &&
          !highlightSet.has(other.id)
        ) {
          nextCollapsed[other.id] = true;
          delete nextExpanded[other.id];
        }
      }
    }

    return { nextExpanded, nextCollapsed, didExpand: true };
  }

  if (node.totalChildrenCount > 0) {
    nextCollapsed[node.id] = true;
    delete nextExpanded[node.id];
  }

  return { nextExpanded, nextCollapsed, didExpand: false };
}

/**
 * Toggles ONE specific spouse branch (`memberId::spouseId`) independently inside a Multi-Spouse Cluster.
 * - If the branch is currently collapsed -> opens ONLY this spouse's children (progressive 1-step auto-fold on grandchildren).
 * - If the branch is currently expanded -> collapses ONLY this spouse's children while preserving sibling spouse branches!
 */
export function computeSpouseBranchToggleMaps(params: {
  node: TreeV2LayoutNode;
  branch: TreeV2SpouseBranch;
  members: Member[];
  expandedMap: Record<string, boolean>;
  collapsedMap: Record<string, boolean>;
  highlightPathIds?: string[];
}): {
  nextExpanded: Record<string, boolean>;
  nextCollapsed: Record<string, boolean>;
  didExpand: boolean;
} {
  const {
    node,
    branch,
    members,
    expandedMap,
    collapsedMap,
    highlightPathIds = [],
  } = params;

  const nextExpanded = { ...expandedMap };
  const nextCollapsed = { ...collapsedMap };
  const highlightSet = new Set(highlightPathIds);

  if (branch.hiddenChildrenCount > 0 && !node.hiddenByPatrilineal) {
    // Expand ONLY this spouse branch (even if the whole node was previously collapsed)
    if (nextCollapsed[node.id]) {
      // Transfer whole-node collapse onto the OTHER spouse branches so they stay folded
      delete nextCollapsed[node.id];
      for (const other of node.spouseBranches) {
        if (other.branchKey !== branch.branchKey && other.totalChildrenCount > 0 && !other.isExpanded) {
          nextCollapsed[other.branchKey] = true;
          delete nextExpanded[other.branchKey];
        }
      }
    }
    nextExpanded[branch.branchKey] = true;
    delete nextCollapsed[branch.branchKey];

    // Auto-fold newly revealed grandchildren so expanding a large spouse branch stays crisp
    const active = getActiveMembers(members);
    const directKids = getChildren(node.id, active).filter((kid) => {
      const otherParentId =
        kid.fatherId === node.id
          ? kid.motherId
          : kid.motherId === node.id
            ? kid.fatherId
            : undefined;
      if (branch.spouseId === UNKNOWN_SPOUSE_BRANCH_ID) {
        const knownSpouseIds = new Set(node.spouseEntries.slice(0, 4).map((e) => e.spouse.id));
        return !otherParentId || !knownSpouseIds.has(otherParentId);
      }
      return otherParentId === branch.spouseId;
    });
    for (const kid of directKids) {
      if (highlightSet.has(kid.id) || nextExpanded[kid.id]) continue;
      if (getChildren(kid.id, active).length > 0) {
        nextCollapsed[kid.id] = true;
      }
    }

    return { nextExpanded, nextCollapsed, didExpand: true };
  }

  if (branch.totalChildrenCount > 0) {
    nextCollapsed[branch.branchKey] = true;
    delete nextExpanded[branch.branchKey];
  }

  return { nextExpanded, nextCollapsed, didExpand: false };
}

/**
 * Expands the tree root upward by 1 ancestor generation WITHOUT wiping out the user's currently
 * opened/collapsed branches below. Newly revealed aunt/uncle side-branches auto-fold as "+N".
 */
export function expandRootUpOneGeneration(params: {
  rootId: string;
  members: Member[];
  marriages?: Marriage[];
  expandedMap: Record<string, boolean>;
  collapsedMap: Record<string, boolean>;
  maxDepth: number;
}): {
  nextRootId: string;
  nextExpanded: Record<string, boolean>;
  nextCollapsed: Record<string, boolean>;
  nextMaxDepth: number;
} | null {
  const { rootId, members, marriages = [], expandedMap, collapsedMap, maxDepth } = params;
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  const cur = byId.get(rootId);
  if (!cur) return null;

  let parentId =
    cur.fatherId && byId.has(cur.fatherId)
      ? cur.fatherId
      : cur.motherId && byId.has(cur.motherId)
        ? cur.motherId
        : '';

  if (!parentId) {
    const spouses = getSpouses(cur, active, marriages);
    const rootedSpouse = spouses.find((s) => Boolean(s.fatherId || s.motherId));
    if (rootedSpouse) {
      parentId =
        rootedSpouse.fatherId && byId.has(rootedSpouse.fatherId)
          ? rootedSpouse.fatherId
          : rootedSpouse.motherId && byId.has(rootedSpouse.motherId)
            ? rootedSpouse.motherId
            : '';
    }
  }
  if (!parentId || !byId.has(parentId)) return null;

  const nextExpanded = { ...expandedMap, [parentId]: true };
  const nextCollapsed = { ...collapsedMap };
  delete nextCollapsed[parentId];

  // Auto-fold newly revealed sibling branches of the old root so the tree stays tidy
  const parentKids = getChildren(parentId, active);
  for (const sib of parentKids) {
    if (sib.id === rootId) continue;
    if (nextExpanded[sib.id]) continue;
    const sibKids = getChildren(sib.id, active);
    if (sibKids.length > 0) {
      nextCollapsed[sib.id] = true;
    }
  }

  return {
    nextRootId: parentId,
    nextExpanded,
    nextCollapsed,
    nextMaxDepth: Math.min(14, maxDepth + 1),
  };
}

/**
 * Finds the immediate child of `rootId` along the bloodline toward `focusId` (or the sole child)
 * so the user can smoothly "collapse 1 ancestor generation from the top" (reverse of Root Up).
 */
export function getNextRootDownId(
  rootId: string,
  focusId: string,
  members: Member[],
  marriages: Marriage[] = []
): string | null {
  if (!rootId || rootId === focusId) return null;
  const active = getActiveMembers(members);
  const path = findBloodPathFromRoot(rootId, focusId, active, marriages);
  if (path.length >= 2) {
    return path[1];
  }
  const kids = getChildren(rootId, active);
  if (kids.length === 1) {
    return kids[0].id;
  }
  return null;
}

/**
 * Collapses the top ancestor tier by 1 generation (steps rootId down toward focusId) while
 * preserving all expanded/collapsed branch states below.
 */
export function collapseRootDownOneGeneration(params: {
  rootId: string;
  focusId: string;
  members: Member[];
  marriages?: Marriage[];
  expandedMap: Record<string, boolean>;
  collapsedMap: Record<string, boolean>;
  maxDepth: number;
}): {
  nextRootId: string;
  nextExpanded: Record<string, boolean>;
  nextCollapsed: Record<string, boolean>;
  nextMaxDepth: number;
} | null {
  const { rootId, focusId, members, marriages = [], expandedMap, collapsedMap, maxDepth } = params;
  const nextRootId = getNextRootDownId(rootId, focusId, members, marriages);
  if (!nextRootId) return null;

  const nextExpanded = { ...expandedMap };
  const nextCollapsed = { ...collapsedMap };
  delete nextCollapsed[nextRootId];

  return {
    nextRootId,
    nextExpanded,
    nextCollapsed,
    nextMaxDepth: Math.max(3, maxDepth - 1),
  };
}

/* ============================================================================
 * Tree V3 — LCA Relation Subtree & 2-Person Path Analysis Engine
 * ============================================================================ */

export interface RelationSubtreePlan {
  personA: Member;
  personB: Member;
  kinship: KinshipResult;
  rootId: string;
  commonAncestorId: string | null;
  highlightPathIds: string[];
  expandedMap: Record<string, boolean>;
  collapsedMap: Record<string, boolean>;
  requiredDepth: number;
  isMarriageBridge: boolean;
  bridgeLabel?: string;
}

/**
 * Builds a laser-focused "Relation Subtree" connecting any two members (A and B) via their
 * Lowest Common Ancestor (LCA) or marriage bridge, auto-opening ONLY the connecting paths
 * and collapsing all unrelated off-path branches into expandable "+N" pills.
 */
export function buildRelationSubtreePlan(
  personAId: string,
  personBId: string,
  members: Member[],
  marriages: Marriage[] = [],
  lineageMap?: Record<string, LineageInfo>
): RelationSubtreePlan | null {
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  const personA = byId.get(personAId);
  const personB = byId.get(personBId);
  if (!personA || !personB) return null;

  const kinship = analyzeKinshipV6(personAId, personBId, active, marriages, lineageMap);
  if (!kinship) return null;

  // Determine the best tree root so both A and B appear cleanly inside the same subtree whenever possible
  let rootId = kinship.commonAncestor?.id ?? '';
  const pathIdsSet = new Set<string>();

  for (const m of kinship.pathFromA) pathIdsSet.add(m.id);
  for (const m of kinship.pathFromB) pathIdsSet.add(m.id);
  for (const step of kinship.pathSteps) pathIdsSet.add(step.member.id);
  pathIdsSet.add(personA.id);
  pathIdsSet.add(personB.id);

  // If no blood LCA (e.g., direct spouse, thông gia, or multi-step marriage bridge),
  // pick the earliest-generation bloodline ancestor on the path or climb 2 steps above personA
  if (!rootId || !byId.has(rootId)) {
    const rootedOnPath = kinship.pathSteps
      .map((s) => s.member)
      .filter((m) => Boolean(m.fatherId || m.motherId || getChildren(m.id, active).length > 0));
    if (rootedOnPath.length > 0) {
      // Pick the member with smallest generation (highest ancestor)
      rootedOnPath.sort((x, y) => (x.generation ?? 99) - (y.generation ?? 99));
      rootId = computeDefaultTreeV2RootId(rootedOnPath[0].id, active, marriages, 1);
    } else {
      rootId = computeDefaultTreeV2RootId(personA.id, active, marriages, 2);
    }
  }

  // Ensure paths from rootId down to personA & personB are included in highlightPathIds
  const downA = findBloodPathFromRoot(rootId, personA.id, active, marriages);
  const downB = findBloodPathFromRoot(rootId, personB.id, active, marriages);

  const highlightPathIds = Array.from(
    new Set<string>([rootId, ...downA, ...downB, ...Array.from(pathIdsSet)])
  );

  // Build strict keep-open set: only ancestors strictly ABOVE A and B along downA / downB stay expanded
  const openAncestors = new Set<string>([rootId]);
  for (let i = 0; i < downA.length - 1; i++) openAncestors.add(downA[i]);
  for (let i = 0; i < downB.length - 1; i++) openAncestors.add(downB[i]);

  const expandedMap: Record<string, boolean> = {};
  const collapsedMap: Record<string, boolean> = {};

  for (const id of openAncestors) {
    expandedMap[id] = true;
  }

  // Walk from rootId along openAncestors and collapse every side-branch child that isn't an open ancestor
  const visited = new Set<string>([rootId]);
  const walkCollapse = (curId: string, depth: number) => {
    if (depth > 16) return;
    if (!openAncestors.has(curId)) {
      const kids = getChildren(curId, active);
      if (kids.length > 0) {
        collapsedMap[curId] = true;
      }
      return;
    }
    const kids = getChildren(curId, active);
    for (const kid of kids) {
      if (visited.has(kid.id)) continue;
      visited.add(kid.id);
      if (!openAncestors.has(kid.id)) {
        const gkids = getChildren(kid.id, active);
        if (gkids.length > 0) {
          collapsedMap[kid.id] = true;
        }
      } else {
        walkCollapse(kid.id, depth + 1);
      }
    }
  };
  walkCollapse(rootId, 0);

  const maxBranchDepth = Math.max(downA.length - 1, downB.length - 1, 2);
  const requiredDepth = Math.min(14, Math.max(3, maxBranchDepth + 1));

  const isMarriageBridge =
    kinship.relationType === 'spouse' ||
    kinship.relationType === 'inlaw' ||
    kinship.relationType === 'distant';

  return {
    personA,
    personB,
    kinship,
    rootId,
    commonAncestorId: kinship.commonAncestor?.id ?? null,
    highlightPathIds,
    expandedMap,
    collapsedMap,
    requiredDepth,
    isMarriageBridge,
    bridgeLabel: isMarriageBridge ? kinship.summary : undefined,
  };
}

/* ============================================================================
 * Tree V1 (Cây 5 đời) — GAS-Parity Auto-Compact & Branch Auto-Collapse Engine
 * ============================================================================ */

export type TreeV1DisplayMode = 'auto' | 'compact' | 'full';

export interface TreeV1AutoCollapseOptions {
  /** True when viewport width < 760px (matches GAS Z1 breakpoint). */
  isMobile: boolean;
  /** Tri-state display mode mirroring GAS: auto | compact | full. */
  displayMode: TreeV1DisplayMode;
  /** When true, caps dense sibling/children/grandchildren tiers automatically. */
  autoCollapseEnabled: boolean;
  expandedSiblings?: boolean;
  expandedChildren?: boolean;
  expandedParentSiblings?: boolean;
  expandedGrandchildrenIds?: Record<string, boolean>;
}

export interface TreeV1DisplayBudget {
  effectiveCompact: boolean;
  olderVisible: Member[];
  olderHiddenCount: number;
  youngerVisible: Member[];
  youngerHiddenCount: number;
  childrenVisible: Tree5ChildNode[];
  childrenHiddenCount: number;
  parentSiblingsVisible: Member[];
  parentSiblingsHiddenCount: number;
  /** Child member IDs whose grandchildren are currently auto-collapsed behind a "+N cháu" chip. */
  collapsedGrandchildrenMap: Record<string, boolean>;
  collapsedGrandchildrenTotal: number;
  /** Total hidden nodes across all auto-collapsed groups (siblings, children, parent siblings, grandchildren). */
  hiddenTotalCount: number;
}

/**
 * Computes GAS-parity display mode and auto-collapse budgets for the 5-generation tree.
 */
export function computeTreeV1AutoBudget(
  tree5: Tree5Model,
  opts: TreeV1AutoCollapseOptions
): TreeV1DisplayBudget {
  const {
    isMobile,
    displayMode,
    autoCollapseEnabled,
    expandedSiblings = false,
    expandedChildren = false,
    expandedParentSiblings = false,
    expandedGrandchildrenIds = {},
  } = opts;

  const totalTier3Nodes =
    1 + tree5.spouses.length + tree5.olderSiblings.length + tree5.youngerSiblings.length;
  const totalGrandchildren = tree5.children.reduce((acc, ch) => acc + ch.grandchildren.length, 0);

  const effectiveCompact =
    displayMode === 'compact'
      ? true
      : displayMode === 'full'
        ? false
        : isMobile || (totalTier3Nodes >= 10 && tree5.children.length >= 6);

  const siblingCapEach = isMobile ? 2 : 3;
  const childrenCap = isMobile ? 4 : 5;
  const parentSiblingCap = isMobile ? 3 : 6;
  const grandchildrenGlobalBudget = isMobile ? 3 : 8;
  const grandchildrenPerChildCap = isMobile ? 1 : 3;

  const capSiblings = autoCollapseEnabled && !expandedSiblings;
  const olderVisible = capSiblings
    ? tree5.olderSiblings.slice(-siblingCapEach)
    : tree5.olderSiblings;
  const youngerVisible = capSiblings
    ? tree5.youngerSiblings.slice(0, siblingCapEach)
    : tree5.youngerSiblings;
  const olderHiddenCount = Math.max(0, tree5.olderSiblings.length - olderVisible.length);
  const youngerHiddenCount = Math.max(0, tree5.youngerSiblings.length - youngerVisible.length);

  const capChildren = autoCollapseEnabled && !expandedChildren;
  const childrenVisible = capChildren ? tree5.children.slice(0, childrenCap) : tree5.children;
  const childrenHiddenCount = Math.max(0, tree5.children.length - childrenVisible.length);

  const capParentSiblings = autoCollapseEnabled && !expandedParentSiblings;
  const parentSiblingsVisible = capParentSiblings
    ? tree5.parentSiblings.slice(0, parentSiblingCap)
    : tree5.parentSiblings;
  const parentSiblingsHiddenCount = Math.max(
    0,
    tree5.parentSiblings.length - parentSiblingsVisible.length
  );

  const collapsedGrandchildrenMap: Record<string, boolean> = {};
  let collapsedGrandchildrenTotal = 0;

  if (autoCollapseEnabled) {
    const denseGrandchildren = totalGrandchildren > grandchildrenGlobalBudget;
    for (const childNode of childrenVisible) {
      const gcCount = childNode.grandchildren.length;
      if (gcCount === 0) continue;
      if (expandedGrandchildrenIds[childNode.member.id]) continue;
      if (denseGrandchildren || gcCount > grandchildrenPerChildCap) {
        collapsedGrandchildrenMap[childNode.member.id] = true;
        collapsedGrandchildrenTotal += gcCount;
      }
    }
  }

  const hiddenTotalCount =
    olderHiddenCount +
    youngerHiddenCount +
    childrenHiddenCount +
    collapsedGrandchildrenTotal;

  return {
    effectiveCompact,
    olderVisible,
    olderHiddenCount,
    youngerVisible,
    youngerHiddenCount,
    childrenVisible,
    childrenHiddenCount,
    parentSiblingsVisible,
    parentSiblingsHiddenCount,
    collapsedGrandchildrenMap,
    collapsedGrandchildrenTotal,
    hiddenTotalCount,
  };
}

export interface TreeV1ExtraGen {
  paternalGreatGrandparents: Member[];
  maternalGreatGrandparents: Member[];
  greatGrandchildrenByGrandchildId: Record<string, Member[]>;
  hasAnyExtraGen: boolean;
}

/**
 * Optional 7-generation extension (Cụ -3 & Chắt +3) matching legacy GAS "Mở rộng 7 đời".
 */
export function computeTreeV1ExtraGen(tree5: Tree5Model, members: Member[]): TreeV1ExtraGen {
  const active = getActiveMembers(members);
  const byId = new Map<string, Member>(active.map((m) => [m.id, m]));

  const collectParents = (list: Member[]): Member[] => {
    const seen = new Set<string>();
    const res: Member[] = [];
    for (const gp of list) {
      for (const pid of [gp.fatherId, gp.motherId]) {
        if (!pid || seen.has(pid)) continue;
        const p = byId.get(pid);
        if (p) {
          seen.add(pid);
          res.push(p);
        }
      }
    }
    return res;
  };

  const paternalGreatGrandparents = collectParents(tree5.paternalGrandparents);
  const maternalGreatGrandparents = collectParents(tree5.maternalGrandparents);

  const greatGrandchildrenByGrandchildId: Record<string, Member[]> = {};
  let hasGreatGrandchildren = false;
  for (const ch of tree5.children) {
    for (const gc of ch.grandchildren) {
      const ggc = getChildren(gc.id, active);
      if (ggc.length > 0) {
        greatGrandchildrenByGrandchildId[gc.id] = ggc;
        hasGreatGrandchildren = true;
      }
    }
  }

  return {
    paternalGreatGrandparents,
    maternalGreatGrandparents,
    greatGrandchildrenByGrandchildId,
    hasAnyExtraGen:
      paternalGreatGrandparents.length > 0 ||
      maternalGreatGrandparents.length > 0 ||
      hasGreatGrandchildren,
  };
}

/* ============================================================================
 * Tree V2/V3 (Phả đồ toàn họ) — Smart Focused 5-Gen Spine Auto-Collapse Engine
 * ============================================================================ */

export interface SmartV2CollapseParams {
  members: Member[];
  marriages: Marriage[];
  rootId: string;
  focusId?: string;
  highlightPathIds?: string[];
  patrilinealOnly?: boolean;
  isMobile: boolean;
  maxDepth?: number;
}

export interface SmartV2CollapseResult {
  collapsedMap: Record<string, boolean>;
  autoCollapsedCount: number;
  recommendedMaxDepth: number;
}

/**
 * Progressive "Trục sáng — Nhánh gập" auto-collapse engine:
 * Keeps the active bloodline (root -> ... -> focusId) 100% open across 5 generations,
 * while neatly folding off-path side branches into clickable "+N" pills so the user
 * only expands branches they actively want to inspect (on BOTH desktop and mobile).
 */
export function computeSmartV2CollapsedMap(
  params: SmartV2CollapseParams
): SmartV2CollapseResult {
  const {
    members,
    rootId,
    focusId,
    highlightPathIds = [],
    patrilinealOnly = false,
    isMobile,
  } = params;

  const active = getActiveMembers(members);
  const memberMap = new Map<string, Member>(active.map((m) => [m.id, m]));
  const root = memberMap.get(rootId);
  const isClanRoot = root ? !root.fatherId && !root.motherId : false;

  const recommendedMaxDepth = isMobile
    ? isClanRoot
      ? 2
      : 4
    : isClanRoot
      ? TREE_V2_CFG.DEFAULT_DEPTH_CLAN
      : TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;

  const effectiveMaxDepth = params.maxDepth ?? recommendedMaxDepth;
  const collapsedMap: Record<string, boolean> = {};

  if (!root) {
    return { collapsedMap, autoCollapsedCount: 0, recommendedMaxDepth };
  }

  const keepOpenSet = new Set<string>([root.id, ...highlightPathIds]);
  if (focusId) keepOpenSet.add(focusId);

  const visited = new Set<string>([root.id]);

  const walk = (member: Member, depth: number, siblingCountAtLevel: number) => {
    if (depth >= effectiveMaxDepth) return;
    if (patrilinealOnly && member.gender === 'female' && depth > 0) return;

    const children = getChildren(member.id, active).filter((c) => !visited.has(c.id));
    if (children.length === 0) return;

    const isOnFocusLine = keepOpenSet.has(member.id);

    // Progressive Spine Rule:
    // - On mobile: collapse any off-path node at depth >= 1 that has children.
    // - On desktop: collapse any off-path node at depth >= 1 when it has children
    //   (keeping root's direct children visible as selectable branches, and collapsing their subtrees unless on focus spine).
    const shouldCollapse =
      depth >= 1 &&
      !isOnFocusLine &&
      (isMobile ? true : children.length >= 1 || siblingCountAtLevel >= 3);

    if (shouldCollapse) {
      collapsedMap[member.id] = true;
      return;
    }

    for (const ch of children) {
      visited.add(ch.id);
    }
    for (const ch of children) {
      walk(ch, depth + 1, children.length);
    }
  };

  walk(root, 0, 1);

  return {
    collapsedMap,
    autoCollapsedCount: Object.keys(collapsedMap).length,
    recommendedMaxDepth,
  };
}
