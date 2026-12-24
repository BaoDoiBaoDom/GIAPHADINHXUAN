import type { LineageInfo, Marriage, Member } from '../types/genealogy';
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
