import type { LineageInfo, Marriage, Member, Tree5ChildNode, Tree5Model } from '../types/genealogy';
import { getActiveMembers, getChildren, getSpouses } from './genealogy';

export type TreeV2Orientation = 'vertical' | 'horizontal';

export const TREE_V2_PREFS_KEY = 'gp_dinhxuan_treev2_prefs_v62';

export interface TreeV2Prefs {
  orientation: TreeV2Orientation;
  showSpouses: boolean;
  patrilinealOnly: boolean;
  compact: boolean;
}

export const DEFAULT_TREE_V2_PREFS: TreeV2Prefs = {
  orientation: 'vertical',
  showSpouses: true,
  patrilinealOnly: false,
  compact: false,
};

export const TREE_V2_CFG = {
  MIN_ZOOM: 0.35,
  MAX_ZOOM: 1.5,
  DEFAULT_DEPTH_NORMAL: 4, // 5 tiers (depth 0..4)
  DEFAULT_DEPTH_CLAN: 3, // 4 tiers from Thủy tổ
  MAX_RENDER_NODES: 450,
  PAD_X: 36,
  PAD_Y: 34,
  NORMAL: {
    PRIMARY_W: 178,
    PRIMARY_H: 70,
    SPOUSE_W: 160,
    SPOUSE_H: 52,
    COUPLE_GAP: 12,
    LEVEL_GAP_V: 58,
    SIB_GAP_V: 18,
    LEVEL_GAP_H: 58,
    SIB_GAP_H: 16,
  },
  COMPACT: {
    PRIMARY_W: 88,
    PRIMARY_H: 88,
    SPOUSE_W: 78,
    SPOUSE_H: 84,
    COUPLE_GAP: 10,
    LEVEL_GAP_V: 44,
    SIB_GAP_V: 12,
    LEVEL_GAP_H: 42,
    SIB_GAP_H: 10,
  },
} as const;

export interface TreeV2LayoutNode {
  id: string;
  member: Member;
  lineage?: LineageInfo;
  depth: number;
  spouse: Member | null;
  spouseLineage?: LineageInfo;
  extraSpousesCount: number;
  allSpouses: Member[];
  totalChildrenCount: number;
  visibleChildrenCount: number;
  hiddenChildrenCount: number;
  hiddenByPatrilineal: boolean;
  isExpanded: boolean;
  isHighlighted: boolean;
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
  patrilinealOnly?: boolean;
  compact?: boolean;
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
      orientation: parsed.orientation === 'horizontal' ? 'horizontal' : 'vertical',
      showSpouses: typeof parsed.showSpouses === 'boolean' ? parsed.showSpouses : true,
      patrilinealOnly: typeof parsed.patrilinealOnly === 'boolean' ? parsed.patrilinealOnly : false,
      compact: typeof parsed.compact === 'boolean' ? parsed.compact : false,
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

interface InternalTreeNode {
  id: string;
  member: Member;
  depth: number;
  spouse: Member | null;
  extraSpousesCount: number;
  allSpouses: Member[];
  totalChildrenCount: number;
  hiddenByPatrilineal: boolean;
  isExpanded: boolean;
  isHighlighted: boolean;
  children: InternalTreeNode[];
  boxW: number;
  boxH: number;
  primaryW: number;
  primaryH: number;
  spouseW: number;
  spouseH: number;
  coupleGap: number;
  subtreeSpan: number;
  x: number;
  y: number;
}

/**
 * Pure Tidy Tree layout engine ported directly from V6.2.0 `giapha-pwa/js/treeV2Pwa.js`.
 * Supports Vertical (top-down) and Horizontal (left-right), couple cards, per-node expand/collapse,
 * patrilineal-only filter, highlight bloodline auto-expansion, and MAX_RENDER_NODES guard.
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
    patrilinealOnly = false,
    compact = false,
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
  const highlightSet = new Set(highlightPathIds);
  const seenRenderedIds = new Set<string>();
  let nodeCount = 0;
  let truncated = false;
  let maxRenderedDepth = 0;

  const buildSubtree = (
    member: Member,
    depth: number,
    ancestors: Set<string>
  ): InternalTreeNode | null => {
    if (ancestors.has(member.id) || seenRenderedIds.has(member.id)) return null;
    if (nodeCount >= TREE_V2_CFG.MAX_RENDER_NODES) {
      truncated = true;
      return null;
    }

    seenRenderedIds.add(member.id);
    nodeCount += 1;
    if (depth > maxRenderedDepth) maxRenderedDepth = depth;

    const allSpouses = getSpouses(member, active, marriages);
    const primarySpouse = showSpouses && allSpouses.length > 0 ? allSpouses[0] : null;
    const extraSpousesCount = showSpouses && allSpouses.length > 1 ? allSpouses.length - 1 : 0;

    // Also mark spouse as highlighted if either partner is in highlightSet
    const isHighlighted =
      highlightSet.has(member.id) || Boolean(primarySpouse && highlightSet.has(primarySpouse.id));

    const allKids = getChildren(member.id, active).filter(
      (k) => !ancestors.has(k.id) && k.id !== member.id
    );

    const onHighlightLine = highlightSet.has(member.id);
    const stoppedByPatrilineal =
      patrilinealOnly && depth > 0 && member.gender === 'female' && !onHighlightLine;

    const explicitlyCollapsed = Boolean(collapsedMap[member.id]);
    const explicitlyExpanded = Boolean(expandedMap[member.id]);
    const hasHighlightedDescendant = allKids.some((k) => highlightSet.has(k.id));

    let shouldExpandChildren = false;
    if (allKids.length > 0 && !stoppedByPatrilineal) {
      if (hasHighlightedDescendant) {
        shouldExpandChildren = true;
      } else if (explicitlyCollapsed) {
        shouldExpandChildren = false;
      } else if (explicitlyExpanded) {
        shouldExpandChildren = true;
      } else {
        shouldExpandChildren = depth < maxDepth;
      }
    }

    const nextAncestors = new Set(ancestors);
    nextAncestors.add(member.id);

    const childNodes: InternalTreeNode[] = [];
    if (shouldExpandChildren) {
      for (const kid of allKids) {
        const sub = buildSubtree(kid, depth + 1, nextAncestors);
        if (sub) childNodes.push(sub);
      }
    }

    let boxW: number = dims.PRIMARY_W;
    let boxH: number = dims.PRIMARY_H;
    if (primarySpouse) {
      if (orientation === 'vertical') {
        boxW = dims.PRIMARY_W + dims.COUPLE_GAP + dims.SPOUSE_W;
        boxH = Math.max(dims.PRIMARY_H, dims.SPOUSE_H);
      } else {
        boxW = Math.max(dims.PRIMARY_W, dims.SPOUSE_W);
        boxH = dims.PRIMARY_H + 6 + dims.SPOUSE_H;
      }
    }

    return {
      id: member.id,
      member,
      depth,
      spouse: primarySpouse,
      extraSpousesCount,
      allSpouses,
      totalChildrenCount: allKids.length,
      hiddenByPatrilineal: stoppedByPatrilineal && allKids.length > 0,
      isExpanded: childNodes.length > 0,
      isHighlighted,
      children: childNodes,
      boxW,
      boxH,
      primaryW: dims.PRIMARY_W,
      primaryH: dims.PRIMARY_H,
      spouseW: dims.SPOUSE_W,
      spouseH: dims.SPOUSE_H,
      coupleGap: dims.COUPLE_GAP,
      subtreeSpan: 0,
      x: 0,
      y: 0,
    };
  };

  const rootTree = buildSubtree(rootMember, 0, new Set<string>());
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

  // Compute max box dimension along depth axis per depth level so tiers align cleanly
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
    acc += (maxDepthSizeByLevel.get(d) ?? (orientation === 'vertical' ? dims.PRIMARY_H : dims.PRIMARY_W)) + levelGap;
  }

  // Pass 1: compute subtree span along sibling axis
  const calcSpan = (node: InternalTreeNode): number => {
    const ownSpan = orientation === 'vertical' ? node.boxW : node.boxH;
    if (node.children.length === 0) {
      node.subtreeSpan = ownSpan;
      return ownSpan;
    }
    let childrenSpan = 0;
    for (let i = 0; i < node.children.length; i++) {
      childrenSpan += calcSpan(node.children[i]);
      if (i > 0) childrenSpan += sibGap;
    }
    node.subtreeSpan = Math.max(ownSpan, childrenSpan);
    return node.subtreeSpan;
  };
  calcSpan(rootTree);

  // Pass 2: assign absolute x, y coordinates
  const placeNode = (node: InternalTreeNode, spanStart: number) => {
    const ownSpan = orientation === 'vertical' ? node.boxW : node.boxH;
    const depthPos = levelOffset.get(node.depth) ?? 0;

    if (node.children.length === 0) {
      const pos = spanStart + (node.subtreeSpan - ownSpan) / 2;
      if (orientation === 'vertical') {
        node.x = pos;
        node.y = depthPos;
      } else {
        node.x = depthPos;
        node.y = pos;
      }
      return;
    }

    let totalKidsSpan = 0;
    for (let i = 0; i < node.children.length; i++) {
      totalKidsSpan += node.children[i].subtreeSpan;
      if (i > 0) totalKidsSpan += sibGap;
    }

    let cursor = spanStart + Math.max(0, (node.subtreeSpan - totalKidsSpan) / 2);
    for (const ch of node.children) {
      placeNode(ch, cursor);
      cursor += ch.subtreeSpan + sibGap;
    }

    const firstChild = node.children[0];
    const lastChild = node.children[node.children.length - 1];

    if (orientation === 'vertical') {
      const firstCenter = firstChild.x + firstChild.boxW / 2;
      const lastCenter = lastChild.x + lastChild.boxW / 2;
      const midCenter = (firstCenter + lastCenter) / 2;
      node.x = Math.max(spanStart, midCenter - node.boxW / 2);
      node.y = depthPos;
    } else {
      const firstCenter = firstChild.y + firstChild.boxH / 2;
      const lastCenter = lastChild.y + lastChild.boxH / 2;
      const midCenter = (firstCenter + lastCenter) / 2;
      node.x = depthPos;
      node.y = Math.max(spanStart, midCenter - node.boxH / 2);
    }
  };

  placeNode(rootTree, orientation === 'vertical' ? TREE_V2_CFG.PAD_X : TREE_V2_CFG.PAD_Y);

  // Pass 3: flatten nodes & generate Cubic Bezier edges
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
      orientation === 'vertical' && node.spouse
        ? node.y + (node.boxH - node.primaryH) / 2
        : node.y;
    const spouseX =
      orientation === 'vertical'
        ? node.x + node.primaryW + node.coupleGap
        : node.x;
    const spouseY =
      orientation === 'vertical'
        ? node.y + (node.boxH - node.spouseH) / 2
        : node.y + node.primaryH + 6;

    const hiddenChildrenCount = Math.max(0, node.totalChildrenCount - node.children.length);
    if (hiddenChildrenCount > 0 && !node.hiddenByPatrilineal) hasExpandableNodes = true;
    if (node.children.length > 0 && node.depth > 0) hasCollapsibleNodes = true;

    const flat: TreeV2LayoutNode = {
      id: node.id,
      member: node.member,
      lineage: lineageMap[node.id],
      depth: node.depth,
      spouse: node.spouse,
      spouseLineage: node.spouse ? lineageMap[node.spouse.id] : undefined,
      extraSpousesCount: node.extraSpousesCount,
      allSpouses: node.allSpouses,
      totalChildrenCount: node.totalChildrenCount,
      visibleChildrenCount: node.children.length,
      hiddenChildrenCount,
      hiddenByPatrilineal: node.hiddenByPatrilineal,
      isExpanded: node.isExpanded,
      isHighlighted: node.isHighlighted,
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
      if (orientation === 'vertical') {
        const outX = node.spouse
          ? node.x + node.primaryW + node.coupleGap / 2
          : node.x + node.primaryW / 2;
        const outY = node.y + node.boxH;
        const inX = ch.x + ch.primaryW / 2;
        const inY = ch.y;
        const midY = (outY + inY) / 2;
        pathD = `M ${outX.toFixed(1)} ${outY.toFixed(1)} C ${outX.toFixed(1)} ${midY.toFixed(1)}, ${inX.toFixed(1)} ${midY.toFixed(1)}, ${inX.toFixed(1)} ${inY.toFixed(1)}`;
      } else {
        const outX = node.x + node.boxW;
        const outY = node.y + node.primaryH / 2;
        const inX = ch.x;
        const inY = ch.y + ch.primaryH / 2;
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
 * - Mobile (< 760px) in 'auto' mode automatically switches to compact circular/mini cards so the tree never overflows horizontally.
 * - Dense sibling rows cap at 2+2 (mobile) or 3+3 (desktop, exact GAS Z1 rule).
 * - Dense children rows cap at 4 (mobile) or 5 (desktop, exact GAS Z1 rule).
 * - Dense grandchildren auto-collapse per child into expandable "+N cháu" pills when total grandchildren exceed the screen budget.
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

  // GAS Z1 rule: 'compact' forces compact, 'full' forces full, 'auto' activates compact on mobile (<760px)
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
 * Tree V2 (Phả đồ toàn họ) — Smart Mobile / Wide-Branch Auto-Collapse Engine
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
 * Automatically collapses off-path wide branches in Phả đồ toàn họ (V2) so mobile screens
 * never sprawl horizontally across thousands of pixels, while keeping the focused person's
 * direct lineage (highlightPathIds) 100% open and scannable.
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
      : 3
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

    // On mobile: collapse any off-path node at depth >= 1 that has children so side subtrees
    // appear cleanly as "+N" pills ready to tap, while direct lineage stays fully open.
    // On desktop: collapse off-path nodes at depth >= 2 when fan-out is wide (>= 2 children or >= 4 siblings).
    const shouldCollapse =
      depth >= 1 &&
      !isOnFocusLine &&
      (isMobile ? true : depth >= 2 && (children.length >= 2 || siblingCountAtLevel >= 4));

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

