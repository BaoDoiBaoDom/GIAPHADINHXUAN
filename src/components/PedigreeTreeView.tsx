import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Crosshair,
  GitBranch,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import { buildTree5, getMemberById } from '../utils/genealogy';
import { normalizeTextVi } from '../utils/lineage';
import {
  buildRelationSubtreePlan,
  collapseRootDownOneGeneration,
  computeAccordionToggleMaps,
  computeDefaultTreeV2RootId,
  computeSmartV2CollapsedMap,
  computeTreeV1AutoBudget,
  computeTreeV1ExtraGen,
  computeTreeV2Layout,
  expandRootUpOneGeneration,
  findBloodPathFromRoot,
  findClanFounderId,
  getNextRootDownId,
  loadTreeV2Prefs,
  saveTreeV2Prefs,
  TREE_V2_CFG,
  type RelationSubtreePlan,
  type TreeV1DisplayMode,
  type TreeV2LayoutNode,
  type TreeV2Prefs,
} from '../utils/treeV2';
import { MemberAvatar } from './MemberAvatar';
import { MobileTreeDrilldownView } from './MobileTreeDrilldownView';
import {
  PedigreeVectorCanvas,
  type PedigreeVectorCanvasHandle,
} from './PedigreeVectorCanvas';
import { TreePrintStudioModal } from './TreePrintStudioModal';

interface PedigreeTreeViewProps {
  focusId: string;
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  initialMode?: 'v1' | 'v2';
  onChangeFocus: (memberId: string) => void;
  onSelectProfile: (memberId: string) => void;
  onOpenKinshipWith?: (memberId: string) => void;
}

type TreeEngineMode = 'v1' | 'v2';

const MOBILE_BREAKPOINT_PX = 760; // Matches legacy GAS Z1 breakpoint

function detectIsMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < MOBILE_BREAKPOINT_PX;
}

function getCompactShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName.trim();
  return parts.slice(-2).join(' ');
}

function getCompactInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ĐX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export const PedigreeTreeView: React.FC<PedigreeTreeViewProps> = ({
  focusId,
  members,
  marriages = [],
  lineageMap = {},
  initialMode = 'v1',
  onChangeFocus,
  onSelectProfile,
  onOpenKinshipWith,
}) => {
  const [isMobile, setIsMobile] = useState<boolean>(() => detectIsMobileViewport());
  const [mode, setMode] = useState<TreeEngineMode>(initialMode);
  const [controlsOpen, setControlsOpen] = useState(false);

  // Shared smart searchable member picker state (works cleanly in both V1 and V2)
  const [memberSearch, setMemberSearch] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  // ==================== V1 (Cây 5 đời — Mặc định, tham khảo GAS) ====================
  const [v1DisplayMode, setV1DisplayMode] = useState<TreeV1DisplayMode>('auto');
  const [v1AutoCollapse, setV1AutoCollapse] = useState<boolean>(true);
  const [v1ShowSpouses, setV1ShowSpouses] = useState<boolean>(true);
  const [v1ShowParentSiblings, setV1ShowParentSiblings] = useState<boolean>(
    () => !detectIsMobileViewport()
  );
  const [v1Expand7Gen, setV1Expand7Gen] = useState<boolean>(false);
  const [v1Zoom, setV1Zoom] = useState<number>(100);
  const [v1ExpandedSiblings, setV1ExpandedSiblings] = useState<boolean>(false);
  const [v1ExpandedChildren, setV1ExpandedChildren] = useState<boolean>(false);
  const [v1ExpandedParentSiblings, setV1ExpandedParentSiblings] = useState<boolean>(false);
  const [v1ExpandedGrandchildren, setV1ExpandedGrandchildren] = useState<Record<string, boolean>>(
    {}
  );
  const [v1History, setV1History] = useState<string[]>([]);
  const v1ViewportRef = useRef<HTMLDivElement | null>(null);
  const v1FocusCardRef = useRef<HTMLDivElement | null>(null);

  // ==================== V2 / V3 (Phả đồ toàn họ — Vector SVG Nâng cao) ====================
  const [prefs, setPrefs] = useState<TreeV2Prefs>(() => loadTreeV2Prefs());
  // Default ON for both Desktop & Mobile: focused 5-gen spine ("Trục sáng — Nhánh gập")
  const [v2SmartAutoCollapse, setV2SmartAutoCollapse] = useState<boolean>(true);
  const [v2MobileAutoCompact, setV2MobileAutoCompact] = useState<boolean>(() =>
    detectIsMobileViewport()
  );
  const [v2RootId, setV2RootId] = useState<string>(() =>
    computeDefaultTreeV2RootId(focusId, members, marriages, 2)
  );
  const [v2MaxDepth, setV2MaxDepth] = useState<number>(TREE_V2_CFG.DEFAULT_DEPTH_NORMAL);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [highlightTargetId, setHighlightTargetId] = useState<string | null>(focusId);
  const [selectedV2NodeId, setSelectedV2NodeId] = useState<string | null>(null);
  const [showMinimap, setShowMinimap] = useState<boolean>(() => !detectIsMobileViewport());
  const [showPrintStudio, setShowPrintStudio] = useState<boolean>(false);

  // 2-Person Relation Subtree Mode (LCA Analysis right inside Phả đồ)
  const [compareBarOpen, setCompareBarOpen] = useState<boolean>(false);
  const [compareAId, setCompareAId] = useState<string>(focusId);
  const [compareBId, setCompareBId] = useState<string>('');
  const [compareQueryA, setCompareQueryA] = useState<string>('');
  const [compareQueryB, setCompareQueryB] = useState<string>('');
  const [compareDropdown, setCompareDropdown] = useState<'a' | 'b' | null>(null);
  const [relationPlan, setRelationPlan] = useState<RelationSubtreePlan | null>(null);

  const vectorCanvasRef = useRef<PedigreeVectorCanvasHandle | null>(null);
  const v2InitializedSmartRef = useRef<boolean>(false);
  const skipNextAutoFitRef = useRef<boolean>(false);

  // Track responsive viewport width (< 760px = mobile)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      const nextMobile = window.innerWidth < MOBILE_BREAKPOINT_PX;
      setIsMobile(nextMobile);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Persist V2 preferences
  useEffect(() => {
    saveTreeV2Prefs(prefs);
  }, [prefs]);

  // Reset per-focus expansion states when focusId changes
  useEffect(() => {
    setV1ExpandedSiblings(false);
    setV1ExpandedChildren(false);
    setV1ExpandedParentSiblings(false);
    setV1ExpandedGrandchildren({});
  }, [focusId]);

  const navigateFocusV1 = useCallback(
    (nextId: string, pushHistory = true) => {
      if (!nextId || nextId === focusId) return;
      if (pushHistory && focusId) {
        setV1History((prev) => [...prev.slice(-14), focusId]);
      }
      onChangeFocus(nextId);
    },
    [focusId, onChangeFocus]
  );

  const handleGoBackV1 = useCallback(() => {
    setV1History((prev) => {
      if (prev.length === 0) return prev;
      const lastId = prev[prev.length - 1];
      onChangeFocus(lastId);
      return prev.slice(0, -1);
    });
  }, [onChangeFocus]);

  const clanFounderId = useMemo(
    () => findClanFounderId(members, lineageMap),
    [members, lineageMap]
  );

  // Keep V2 root & 5-gen progressive spine synced when focusId changes externally
  useEffect(() => {
    const nextRoot = computeDefaultTreeV2RootId(focusId, members, marriages, 2);
    setV2RootId(nextRoot);
    setHighlightTargetId(focusId);
    setRelationPlan(null);
    setCompareAId(focusId);
    setExpandedMap({});
    const targetDepth = TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
    setV2MaxDepth(targetDepth);
    if (v2SmartAutoCollapse) {
      const path = findBloodPathFromRoot(nextRoot, focusId, members, marriages);
      const smart = computeSmartV2CollapsedMap({
        members,
        marriages,
        rootId: nextRoot,
        focusId,
        highlightPathIds: path,
        patrilinealOnly: prefs.patrilinealOnly,
        isMobile,
        maxDepth: targetDepth,
      });
      setCollapsedMap(smart.collapsedMap);
    } else {
      setCollapsedMap({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  // ==================== V1 DATA & GAS AUTO-COLLAPSE BUDGET ====================
  const tree5 = useMemo(
    () => buildTree5(focusId, members, marriages),
    [focusId, members, marriages]
  );

  const v1Budget = useMemo(() => {
    if (!tree5) return null;
    return computeTreeV1AutoBudget(tree5, {
      isMobile,
      displayMode: v1DisplayMode,
      autoCollapseEnabled: v1AutoCollapse,
      expandedSiblings: v1ExpandedSiblings,
      expandedChildren: v1ExpandedChildren,
      expandedParentSiblings: v1ExpandedParentSiblings,
      expandedGrandchildrenIds: v1ExpandedGrandchildren,
    });
  }, [
    tree5,
    isMobile,
    v1DisplayMode,
    v1AutoCollapse,
    v1ExpandedSiblings,
    v1ExpandedChildren,
    v1ExpandedParentSiblings,
    v1ExpandedGrandchildren,
  ]);

  const v1ExtraGen = useMemo(() => {
    if (!tree5) return null;
    return computeTreeV1ExtraGen(tree5, members);
  }, [tree5, members]);

  const effectiveV1Compact = v1Budget?.effectiveCompact ?? isMobile;

  // Center V1 horizontal scroll viewport in full mode (matches GAS centerTreeViewport)
  const centerV1Viewport = useCallback(() => {
    const vp = v1ViewportRef.current;
    if (!vp || vp.scrollWidth <= vp.clientWidth) return;
    const focusEl = v1FocusCardRef.current;
    if (focusEl) {
      const vpRect = vp.getBoundingClientRect();
      const fRect = focusEl.getBoundingClientRect();
      const centerX = fRect.left - vpRect.left + vp.scrollLeft + fRect.width / 2;
      vp.scrollTo({
        left: Math.max(0, Math.round(centerX - vp.clientWidth / 2)),
        behavior: 'smooth',
      });
    } else {
      vp.scrollTo({
        left: Math.round((vp.scrollWidth - vp.clientWidth) / 2),
        behavior: 'smooth',
      });
    }
  }, []);

  useEffect(() => {
    if (mode === 'v1' && !effectiveV1Compact) {
      const t = window.setTimeout(centerV1Viewport, 80);
      return () => window.clearTimeout(t);
    }
  }, [mode, effectiveV1Compact, focusId, centerV1Viewport]);

  // Clickable direct ancestor breadcrumb for V1 (up to 3 steps above focus)
  const v1Breadcrumb = useMemo(() => {
    if (!tree5) return [];
    const chain: Member[] = [];
    let cur: Member | undefined = tree5.focus;
    const seen = new Set<string>([cur.id]);
    for (let i = 0; i < 3; i++) {
      const parentId = cur.fatherId || cur.motherId;
      if (!parentId || seen.has(parentId)) break;
      const parent = getMemberById(members, parentId);
      if (!parent) break;
      seen.add(parent.id);
      chain.unshift(parent);
      cur = parent;
    }
    return chain;
  }, [tree5, members]);

  // ==================== V2 / V3 DATA & SMART PROGRESSIVE 5-GEN SPINE ====================
  const highlightPathIds = useMemo(() => {
    if (relationPlan) return relationPlan.highlightPathIds;
    if (!highlightTargetId) return [];
    return findBloodPathFromRoot(v2RootId, highlightTargetId, members, marriages);
  }, [relationPlan, v2RootId, highlightTargetId, members, marriages]);

  // On mobile, effective compact defaults to true when auto-compact is enabled (user can override anytime)
  const effectiveV2Compact = prefs.compact || (isMobile && v2MobileAutoCompact);

  const applySmartV2Collapse = useCallback(
    (rootIdToUse: string, depthToUse: number, focusTarget?: string | null) => {
      const path = focusTarget
        ? findBloodPathFromRoot(rootIdToUse, focusTarget, members, marriages)
        : [];
      const smart = computeSmartV2CollapsedMap({
        members,
        marriages,
        rootId: rootIdToUse,
        focusId: focusTarget || focusId,
        highlightPathIds: path,
        patrilinealOnly: prefs.patrilinealOnly,
        isMobile,
        maxDepth: depthToUse,
      });
      setCollapsedMap(smart.collapsedMap);
      setExpandedMap({});
    },
    [members, marriages, focusId, prefs.patrilinealOnly, isMobile]
  );

  // Apply smart 5-gen progressive spine when first entering Phả đồ toàn họ (desktop + mobile)
  useEffect(() => {
    if (mode === 'v2' && v2SmartAutoCollapse && !v2InitializedSmartRef.current) {
      v2InitializedSmartRef.current = true;
      const targetDepth =
        v2RootId === clanFounderId
          ? isMobile
            ? 2
            : TREE_V2_CFG.DEFAULT_DEPTH_CLAN
          : TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
      setV2MaxDepth(targetDepth);
      applySmartV2Collapse(v2RootId, targetDepth, highlightTargetId || focusId);
    }
  }, [
    mode,
    isMobile,
    v2SmartAutoCollapse,
    v2RootId,
    clanFounderId,
    highlightTargetId,
    focusId,
    applySmartV2Collapse,
  ]);

  const v2Layout = useMemo(
    () =>
      computeTreeV2Layout({
        members,
        marriages,
        lineageMap,
        rootId: v2RootId,
        orientation: prefs.orientation,
        showSpouses: prefs.showSpouses,
        patrilinealOnly: prefs.patrilinealOnly,
        compact: effectiveV2Compact,
        compactCouple: prefs.compactCouple,
        maxDepth: v2MaxDepth,
        expandedMap,
        collapsedMap,
        highlightPathIds,
      }),
    [
      members,
      marriages,
      lineageMap,
      v2RootId,
      prefs.orientation,
      prefs.showSpouses,
      prefs.patrilinealOnly,
      effectiveV2Compact,
      prefs.compactCouple,
      v2MaxDepth,
      expandedMap,
      collapsedMap,
      highlightPathIds,
    ]
  );

  const v2CollapsedCount = useMemo(
    () => Object.keys(collapsedMap).filter((k) => collapsedMap[k]).length,
    [collapsedMap]
  );

  // Search suggestions (used by unified search bar)
  const searchResults = useMemo(() => {
    const q = normalizeTextVi(memberSearch);
    if (!q) return [];
    return members
      .filter((m) => {
        const hay = normalizeTextVi(
          `${m.fullName} ${m.id} ${m.birthYear ?? ''} ${m.branch ?? ''}`
        );
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [memberSearch, members]);

  // Search suggestions for 2-Person Relation Analyzer pickers
  const compareSuggestions = useMemo(() => {
    const rawQ = compareDropdown === 'a' ? compareQueryA : compareDropdown === 'b' ? compareQueryB : '';
    const q = normalizeTextVi(rawQ);
    if (!compareDropdown) return [];
    const list = q
      ? members.filter((m) =>
          normalizeTextVi(`${m.fullName} ${m.id} ${m.birthYear ?? ''}`).includes(q)
        )
      : members;
    return list.slice(0, 8);
  }, [compareDropdown, compareQueryA, compareQueryB, members]);

  // Auto-fit crisp SVG camera when entering V2 or switching root / orientation / relation plan
  // (skipped when doing incremental root up/down because canvas smoothly anchors camera on the node!)
  useEffect(() => {
    if (mode !== 'v2') return;
    if (skipNextAutoFitRef.current) {
      skipNextAutoFitRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      if (relationPlan) {
        vectorCanvasRef.current?.fitHighlightPath();
      } else {
        vectorCanvasRef.current?.fitToViewport();
      }
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, v2RootId, prefs.orientation, effectiveV2Compact, prefs.compactCouple, relationPlan]);

  // Activate 2-Person Relation Subtree (LCA + Gold Highlight Path + Collapsed Side Branches)
  const activateRelationSubtree = useCallback(
    (personAId: string, personBId: string) => {
      if (!personAId || !personBId || personAId === personBId) return;
      const plan = buildRelationSubtreePlan(personAId, personBId, members, marriages, lineageMap);
      if (!plan) return;
      setRelationPlan(plan);
      setCompareAId(personAId);
      setCompareBId(personBId);
      setV2RootId(plan.rootId);
      setV2MaxDepth(plan.requiredDepth);
      setExpandedMap(plan.expandedMap);
      setCollapsedMap(plan.collapsedMap);
      setHighlightTargetId(personBId);
      setSelectedV2NodeId(null);
      if (isMobile && prefs.mobileView === 'drilldown') {
        setPrefs((p) => ({ ...p, mobileView: 'tree' }));
      }
      window.setTimeout(() => {
        vectorCanvasRef.current?.fitHighlightPath();
      }, 90);
    },
    [members, marriages, lineageMap, isMobile, prefs.mobileView]
  );

  const exitRelationMode = useCallback(() => {
    setRelationPlan(null);
    setCompareBId('');
    const nextRoot = computeDefaultTreeV2RootId(focusId, members, marriages, 2);
    const depth = TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
    setV2RootId(nextRoot);
    setV2MaxDepth(depth);
    setHighlightTargetId(focusId);
    if (v2SmartAutoCollapse) {
      applySmartV2Collapse(nextRoot, depth, focusId);
    } else {
      setExpandedMap({});
      setCollapsedMap({});
    }
  }, [focusId, members, marriages, v2SmartAutoCollapse, applySmartV2Collapse]);

  const handleToggleCollapseNode = (node: TreeV2LayoutNode) => {
    const { nextExpanded, nextCollapsed } = computeAccordionToggleMaps({
      node,
      layout: v2Layout,
      members,
      expandedMap,
      collapsedMap,
      highlightPathIds,
      focusAccordion: prefs.focusAccordion,
    });
    setExpandedMap(nextExpanded);
    setCollapsedMap(nextCollapsed);
  };

  const handlePickSearchMember = (member: Member) => {
    setMemberSearch('');
    setShowSearchDropdown(false);
    if (mode === 'v1') {
      navigateFocusV1(member.id, true);
      return;
    }

    // In V2/V3: if searching the current central person, center cleanly on them
    if (member.id === focusId) {
      setSelectedV2NodeId(member.id);
      vectorCanvasRef.current?.centerOnNode(member.id, 1);
      return;
    }

    // Auto-open & highlight exact LCA path connecting searched member to Central Person (focusId)!
    const plan = buildRelationSubtreePlan(focusId, member.id, members, marriages, lineageMap);
    if (plan && plan.kinship.connected) {
      setRelationPlan(plan);
      setCompareAId(focusId);
      setCompareBId(member.id);
      setV2RootId(plan.rootId);
      setV2MaxDepth(plan.requiredDepth);
      setExpandedMap(plan.expandedMap);
      setCollapsedMap(plan.collapsedMap);
      setHighlightTargetId(member.id);
      setSelectedV2NodeId(member.id);
      if (isMobile && prefs.mobileView === 'drilldown') {
        setPrefs((p) => ({ ...p, mobileView: 'tree' }));
      }
      window.setTimeout(() => {
        vectorCanvasRef.current?.fitHighlightPath();
      }, 90);
      return;
    }

    // Fallback if member is disconnected from focusId: re-root cleanly on member's 5-gen branch
    setRelationPlan(null);
    const nextRoot = computeDefaultTreeV2RootId(member.id, members, marriages, 2);
    const nextDepth = TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
    setV2RootId(nextRoot);
    setV2MaxDepth(nextDepth);
    setHighlightTargetId(member.id);
    setSelectedV2NodeId(member.id);
    if (v2SmartAutoCollapse) {
      applySmartV2Collapse(nextRoot, nextDepth, member.id);
    } else {
      setExpandedMap({});
      setCollapsedMap({});
    }
  };

  const handleRootUpOneLevel = () => {
    const step = expandRootUpOneGeneration({
      rootId: v2RootId,
      members,
      marriages,
      expandedMap,
      collapsedMap,
      maxDepth: v2MaxDepth,
    });
    if (!step) return;
    skipNextAutoFitRef.current = true;
    setRelationPlan(null);
    setV2RootId(step.nextRootId);
    setExpandedMap(step.nextExpanded);
    setCollapsedMap(step.nextCollapsed);
    setV2MaxDepth(step.nextMaxDepth);
  };

  const handleRootDownOneLevel = () => {
    const step = collapseRootDownOneGeneration({
      rootId: v2RootId,
      focusId,
      members,
      marriages,
      expandedMap,
      collapsedMap,
      maxDepth: v2MaxDepth,
    });
    if (!step) return;
    skipNextAutoFitRef.current = true;
    setRelationPlan(null);
    setV2RootId(step.nextRootId);
    setExpandedMap(step.nextExpanded);
    setCollapsedMap(step.nextCollapsed);
    setV2MaxDepth(step.nextMaxDepth);
  };

  const handleRootFromFounder = () => {
    if (!clanFounderId) return;
    setRelationPlan(null);
    const depth = isMobile ? 2 : TREE_V2_CFG.DEFAULT_DEPTH_CLAN;
    setV2RootId(clanFounderId);
    setV2MaxDepth(depth);
    if (v2SmartAutoCollapse) {
      applySmartV2Collapse(clanFounderId, depth, highlightTargetId || focusId);
    } else {
      setExpandedMap({});
      setCollapsedMap({});
    }
    setControlsOpen(false);
  };

  const handleRootBackToFocus = () => {
    setRelationPlan(null);
    const nextRoot = computeDefaultTreeV2RootId(focusId, members, marriages, 2);
    const depth = TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
    setV2RootId(nextRoot);
    setV2MaxDepth(depth);
    setHighlightTargetId(focusId);
    if (v2SmartAutoCollapse) {
      applySmartV2Collapse(nextRoot, depth, focusId);
    } else {
      setExpandedMap({});
      setCollapsedMap({});
    }
    setControlsOpen(false);
  };

  const handleToggleV2SmartCollapse = (nextEnabled: boolean) => {
    setV2SmartAutoCollapse(nextEnabled);
    if (nextEnabled) {
      const depth = isMobile ? (v2RootId === clanFounderId ? 2 : 4) : v2MaxDepth;
      setV2MaxDepth(depth);
      applySmartV2Collapse(v2RootId, depth, highlightTargetId || focusId);
    } else {
      setCollapsedMap({});
    }
  };

  const handleExpandAllV1 = () => {
    setV1ExpandedSiblings(true);
    setV1ExpandedChildren(true);
    setV1ExpandedParentSiblings(true);
    if (tree5) {
      const allGc: Record<string, boolean> = {};
      for (const ch of tree5.children) {
        allGc[ch.member.id] = true;
      }
      setV1ExpandedGrandchildren(allGc);
    }
  };

  const handleCollapseV1Default = () => {
    setV1AutoCollapse(true);
    setV1ExpandedSiblings(false);
    setV1ExpandedChildren(false);
    setV1ExpandedParentSiblings(false);
    setV1ExpandedGrandchildren({});
  };

  const handleResetV1Standard = () => {
    setV1Zoom(100);
    setV1DisplayMode('auto');
    setV1AutoCollapse(true);
    setV1ShowSpouses(true);
    setV1ShowParentSiblings(!isMobile);
    setV1Expand7Gen(false);
    setV1ExpandedSiblings(false);
    setV1ExpandedChildren(false);
    setV1ExpandedParentSiblings(false);
    setV1ExpandedGrandchildren({});
    setControlsOpen(false);
  };

  if (!tree5 || !v1Budget) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7E2D8] p-8 text-center text-stone-500">
        Chưa có dữ liệu thành viên để dựng cây gia phả.
      </div>
    );
  }

  const rootMemberV2 = getMemberById(members, v2RootId);
  const canRootGoUpV2 = Boolean(rootMemberV2?.fatherId || rootMemberV2?.motherId);
  const canRootStepDownV2 = Boolean(getNextRootDownId(v2RootId, focusId, members, marriages));
  const hasV1Parent = Boolean(tree5.father || tree5.mother);
  const compareMemberA = getMemberById(members, compareAId);
  const compareMemberB = getMemberById(members, compareBId);

  // Count non-default active options to show a subtle badge on the "Tùy chỉnh" button
  const activeCustomCount =
    mode === 'v1'
      ? Number(v1DisplayMode !== 'auto') +
        Number(!v1AutoCollapse) +
        Number(!v1ShowSpouses) +
        Number(v1Expand7Gen)
      : Number(prefs.theme === 'classic-gold') +
        Number(prefs.orientation === 'vertical') +
        Number(prefs.patrilinealOnly) +
        Number(!prefs.showSpouses);

  /* ==================== V1 MEMBER CARD RENDERER (RESPONSIVE ZERO-OVERFLOW) ==================== */
  const renderV1Card = (
    member: Member,
    roleTag: string,
    accent: 'focus' | 'spouse' | 'parent' | 'child' | 'muted' = 'parent'
  ) => {
    const lin = lineageMap[member.id];
    const isDeceased = !member.isLiving;
    const life = member.birthYear
      ? isDeceased
        ? `${member.birthYear}–${member.deathYear ?? '?'}`
        : `SN ${member.birthYear}`
      : '';

    if (effectiveV1Compact) {
      const ringCls =
        accent === 'focus'
          ? 'border-emerald-800 ring-2 ring-emerald-700/30 shadow-sm'
          : accent === 'spouse'
            ? 'border-amber-400 ring-1 ring-amber-300/40'
            : accent === 'child'
              ? 'border-emerald-400'
              : accent === 'parent'
                ? 'border-stone-400'
                : 'border-[#D5CEC0]';

      return (
        <div
          key={`${roleTag}-${member.id}`}
          ref={accent === 'focus' ? v1FocusCardRef : undefined}
          data-compact-circle="true"
          className={`flex flex-col items-center text-center shrink-0 select-none transition-transform ${
            accent === 'focus' ? 'w-[66px] sm:w-[78px]' : 'w-[58px] sm:w-[68px]'
          }`}
        >
          <button
            type="button"
            onClick={() =>
              accent === 'focus' ? onSelectProfile(member.id) : navigateFocusV1(member.id, true)
            }
            title={`${member.fullName} — ${roleTag}${life ? ` (${life})` : ''} • ${
              accent === 'focus' ? 'Chạm để mở hồ sơ' : 'Chạm để chọn làm trung tâm'
            }`}
            className="group flex flex-col items-center cursor-pointer w-full focus:outline-none"
          >
            <div className="relative">
              <div
                className={`rounded-full overflow-hidden border-2 bg-[#FAF8F4] flex items-center justify-center transition-transform group-hover:scale-105 ${
                  accent === 'focus'
                    ? 'w-11 h-11 sm:w-12 sm:h-12'
                    : 'w-9 h-9 sm:w-10 sm:h-10'
                } ${ringCls}`}
              >
                {member.photoUrl ? (
                  <img
                    src={member.photoUrl}
                    alt={member.fullName}
                    className={`w-full h-full object-cover ${isDeceased ? 'grayscale-[30%]' : ''}`}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span
                    className={`text-[10px] sm:text-[11px] font-bold ${
                      accent === 'focus'
                        ? 'text-emerald-900'
                        : member.gender === 'female'
                          ? 'text-rose-700'
                          : 'text-stone-700'
                    }`}
                  >
                    {getCompactInitials(member.fullName)}
                  </span>
                )}
              </div>
              {lin?.doi && (
                <span className="absolute -bottom-0.5 -right-1 px-1 rounded-full bg-white border border-[#E2DDD2] text-[8.5px] font-bold text-stone-700 leading-[13px] shadow-2xs">
                  Đ{lin.doi}
                </span>
              )}
            </div>
            <span
              className={`mt-1 text-[10px] sm:text-[10.5px] font-bold leading-tight line-clamp-2 w-full ${
                accent === 'focus' ? 'text-emerald-950' : 'text-stone-800'
              }`}
            >
              {getCompactShortName(member.fullName)}
            </span>
            <span className="text-[8.5px] sm:text-[9px] text-stone-500 leading-tight truncate max-w-full">
              {roleTag}
            </span>
          </button>
        </div>
      );
    }

    // Full desktop/explicit card mode
    const styleMap = {
      focus:
        'bg-emerald-950 text-white border-emerald-900 shadow-md ring-2 ring-emerald-900/20',
      spouse: 'bg-amber-50/80 text-stone-900 border-amber-300',
      parent: 'bg-white text-stone-900 border-[#E7E2D8] hover:border-emerald-700/50',
      child: 'bg-white text-stone-900 border-emerald-200 hover:border-emerald-700/50',
      muted: 'bg-[#FAF8F4] text-stone-700 border-[#E7E2D8] hover:border-stone-400',
    };

    return (
      <div
        key={`${roleTag}-${member.id}`}
        ref={accent === 'focus' ? v1FocusCardRef : undefined}
        className={`rounded-xl border px-3 py-2.5 transition-all w-44 sm:w-48 shrink-0 text-left ${styleMap[accent]}`}
      >
        <div className="flex items-start gap-2.5">
          <MemberAvatar member={member} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span
                className={`text-[10px] font-semibold uppercase tracking-wider truncate ${
                  accent === 'focus' ? 'text-emerald-200' : 'text-stone-500'
                }`}
              >
                {roleTag}
              </span>
              {lin?.doi && (
                <span
                  className={`text-[10px] font-bold shrink-0 ${
                    accent === 'focus' ? 'text-amber-300' : 'text-stone-500'
                  }`}
                >
                  Đời {lin.doi}
                </span>
              )}
            </div>
            <p className="font-semibold text-[13px] leading-snug truncate mt-0.5">
              {member.fullName}
            </p>
            <p
              className={`text-[11px] truncate ${
                accent === 'focus' ? 'text-emerald-200/85' : 'text-stone-500'
              }`}
            >
              {life || member.id}
            </p>
          </div>
        </div>
        <div className="mt-2 pt-1.5 border-t border-current/10 flex items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => onSelectProfile(member.id)}
            className={`font-semibold cursor-pointer hover:underline ${
              accent === 'focus' ? 'text-amber-300' : 'text-emerald-900'
            }`}
          >
            Xem hồ sơ
          </button>
          {accent !== 'focus' && (
            <button
              type="button"
              onClick={() => navigateFocusV1(member.id, true)}
              className="text-stone-500 hover:text-stone-900 font-medium cursor-pointer"
            >
              Đặt trung tâm
            </button>
          )}
        </div>
      </div>
    );
  };

  /* ==================== RENDER ==================== */
  return (
    <div className="relative w-full min-w-0 max-w-full overflow-x-clip space-y-2.5 sm:space-y-3">
      {/* ==================== ZONE 1 & 2: COMPACT ORGANIZED HEADER + SINGLE-ROW PRIMARY BAR ==================== */}
      <div className="bg-white rounded-2xl border border-[#E7E2D8] shadow-xs p-2.5 sm:p-3 space-y-2">
        {/* Row 1: Mode Switcher (Default: Cây 5 đời | Advanced: Phả đồ toàn họ) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="grid grid-cols-2 sm:inline-flex items-center rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-0.5 w-full sm:w-auto">
              <button
                type="button"
                data-testid="tree-mode-v1-btn"
                onClick={() => {
                  setMode('v1');
                  setControlsOpen(false);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'v1'
                    ? 'bg-emerald-950 text-white shadow-xs'
                    : 'text-stone-700 hover:text-stone-950'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Cây 5 đời</span>
              </button>
              <button
                type="button"
                data-testid="tree-mode-v2-btn"
                onClick={() => {
                  setMode('v2');
                  setControlsOpen(false);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'v2'
                    ? 'bg-emerald-950 text-white shadow-xs'
                    : 'text-stone-700 hover:text-stone-950'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Phả đồ toàn họ</span>
                <span
                  className={`hidden xs:inline-block px-1.5 py-0.5 rounded text-[9.5px] font-bold leading-none ${
                    mode === 'v2'
                      ? 'bg-amber-400/90 text-stone-950'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  Nâng cao
                </span>
              </button>
            </div>
          </div>

          {/* Compact desktop context hint (hidden on mobile to save screen height) */}
          <p className="hidden md:block text-xs text-stone-500 truncate">
            {mode === 'v1'
              ? 'Gọn nhẹ 5 đời quanh người đang chọn · Phù hợp người lớn tuổi xem nhanh'
              : relationPlan
                ? `Đang xem Cây Quan Hệ: ${relationPlan.personA.fullName} ↔ ${relationPlan.personB.fullName}`
                : 'Phả đồ Vector sắc nét 5 đời trung tâm · Mở nhánh theo nhu cầu, hỗ trợ phân tích 2 người'}
          </p>
        </div>

        {/* Row 2: Single-Row Primary Bar (Smart Member Picker + Minimal Contextual Actions + Partitioned Controls Trigger) */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Smart Searchable Member Picker */}
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={memberSearch}
              onFocus={() => setShowSearchDropdown(true)}
              onBlur={() => window.setTimeout(() => setShowSearchDropdown(false), 180)}
              onChange={(e) => {
                setMemberSearch(e.target.value);
                setShowSearchDropdown(true);
              }}
              placeholder={
                mode === 'v1'
                  ? `Đang xem: ${tree5.focus.fullName} — gõ tên đổi trung tâm...`
                  : 'Tìm & tô sáng thành viên trên phả đồ...'
              }
              aria-label="Tìm thành viên trên cây gia phả"
              className="w-full min-h-[40px] pl-9 pr-8 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] text-xs sm:text-sm text-stone-900 placeholder:text-stone-500 focus:bg-white focus:border-emerald-800 focus:outline-none transition-colors"
            />
            {memberSearch && (
              <button
                type="button"
                onClick={() => {
                  setMemberSearch('');
                  if (mode === 'v2') setHighlightTargetId(focusId);
                }}
                aria-label="Xóa ô tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-stone-200/70 inline-flex items-center justify-center text-stone-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            {showSearchDropdown && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white rounded-xl border border-[#E7E2D8] shadow-lg overflow-hidden max-h-64 overflow-y-auto">
                {searchResults.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onMouseDown={() => handlePickSearchMember(m)}
                    className="w-full px-3 py-2.5 text-left hover:bg-[#FAF8F4] flex items-center justify-between gap-2 text-xs cursor-pointer border-b last:border-b-0 border-[#EFECE4]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">{m.fullName}</p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {m.id}
                        {m.birthYear ? ` · SN ${m.birthYear}` : ''}
                        {lineageMap[m.id]?.doi ? ` · Đời ${lineageMap[m.id].doi}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-900 shrink-0">
                      {mode === 'v1' ? 'Đặt trung tâm' : 'Tới nhánh'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Primary Contextual Quick Action (Max 1-2 ultra-clean buttons on mobile!) */}
          {mode === 'v1' ? (
            <>
              {v1History.length > 0 && (
                <button
                  type="button"
                  onClick={handleGoBackV1}
                  title="Quay lại thành viên trung tâm trước đó"
                  className="shrink-0 min-h-[40px] px-2.5 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] text-xs font-semibold text-stone-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Quay lại</span>
                </button>
              )}

              {hasV1Parent && (
                <button
                  type="button"
                  onClick={() => {
                    const pid = tree5.father?.id ?? tree5.mother?.id;
                    if (pid) navigateFocusV1(pid, true);
                  }}
                  title="Lên bậc Cha / Mẹ"
                  className="shrink-0 min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100/80 text-xs font-semibold text-emerald-950 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Lên Cha</span>
                </button>
              )}

              {/* Desktop quick GAS display mode switch */}
              <div className="hidden lg:inline-flex items-center rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-0.5 shrink-0">
                {(
                  [
                    { id: 'auto', label: 'Tự động' },
                    { id: 'compact', label: 'Icon gọn' },
                    { id: 'full', label: 'Đầy đủ' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={item.id === 'compact' ? 'v1-compact-toggle' : undefined}
                    onClick={() => setV1DisplayMode(item.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      v1DisplayMode === item.id
                        ? 'bg-white text-emerald-950 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              {/* V2 / V3 2-Person Relation Tree Trigger */}
              <button
                type="button"
                onClick={() => {
                  setCompareBarOpen((v) => !v);
                  if (!compareAId) setCompareAId(focusId);
                }}
                className={`shrink-0 min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  compareBarOpen || relationPlan
                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                    : 'bg-amber-50/80 text-amber-950 border-amber-300 hover:bg-amber-100'
                }`}
                title="Chọn 2 người để mở cây liên quan & phân tích xưng hô"
              >
                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline whitespace-nowrap">2 người</span>
              </button>

              {/* Desktop quick Compact & Print buttons */}
              <button
                type="button"
                data-testid="v2-compact-toggle"
                onClick={() => {
                  const next = !effectiveV2Compact;
                  setV2MobileAutoCompact(next);
                  setPrefs((p) => ({ ...p, compact: next }));
                }}
                className={`hidden lg:inline-flex shrink-0 min-h-[40px] px-3 rounded-xl border text-xs font-semibold items-center gap-1.5 cursor-pointer transition-colors ${
                  effectiveV2Compact
                    ? 'bg-emerald-950 text-white border-emerald-950'
                    : 'bg-white text-stone-700 border-[#E7E2D8] hover:bg-[#FAF8F4]'
                }`}
              >
                <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Icon gọn</span>
              </button>

              <button
                type="button"
                data-testid="treev2-print-studio-btn"
                onClick={() => setShowPrintStudio(true)}
                className="hidden lg:inline-flex shrink-0 min-h-[40px] px-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 text-white text-xs font-semibold items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>In khổ lớn</span>
              </button>
            </>
          )}

          {/* Unified Partitioned "Tùy chỉnh" Button (Opens organized Drawer/Popover) */}
          <button
            type="button"
            data-testid="tree-controls-toggle"
            onClick={() => setControlsOpen((v) => !v)}
            aria-expanded={controlsOpen}
            className={`shrink-0 min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              controlsOpen
                ? 'bg-emerald-950 text-white border-emerald-950'
                : 'bg-white text-stone-800 border-[#E7E2D8] hover:bg-[#FAF8F4]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xs:inline">Tùy chỉnh</span>
            {activeCustomCount > 0 && !controlsOpen && (
              <span className="w-4 h-4 rounded-full bg-emerald-900 text-white text-[10px] font-bold inline-flex items-center justify-center">
                {activeCustomCount}
              </span>
            )}
          </button>
        </div>

        {/* Inline 2-Person Relation Analyzer Bar (V2/V3 Mode) */}
        {mode === 'v2' && compareBarOpen && (
          <div className="pt-2 border-t border-[#EFECE4] grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr_auto] gap-2 items-center">
            {/* Person A Picker */}
            <div className="relative">
              <input
                type="text"
                value={
                  compareDropdown === 'a'
                    ? compareQueryA
                    : compareMemberA?.fullName ?? ''
                }
                onFocus={() => {
                  setCompareDropdown('a');
                  setCompareQueryA('');
                }}
                onBlur={() => window.setTimeout(() => setCompareDropdown(null), 180)}
                onChange={(e) => {
                  setCompareQueryA(e.target.value);
                  setCompareDropdown('a');
                }}
                placeholder="Chọn Người thứ nhất..."
                className="w-full min-h-[38px] px-3 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] focus:bg-white focus:border-emerald-800 focus:outline-none text-xs font-medium text-stone-900"
              />
              {compareDropdown === 'a' && compareSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white rounded-xl border border-[#E7E2D8] shadow-lg max-h-56 overflow-y-auto">
                  {compareSuggestions.map((m) => (
                    <button
                      key={`cmp-a-${m.id}`}
                      type="button"
                      onMouseDown={() => {
                        setCompareAId(m.id);
                        setCompareDropdown(null);
                        if (compareBId && compareBId !== m.id) {
                          activateRelationSubtree(m.id, compareBId);
                        }
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-[#FAF8F4] text-xs border-b last:border-b-0 border-[#EFECE4] cursor-pointer"
                    >
                      <span className="font-semibold text-stone-900 block truncate">
                        {m.fullName}
                      </span>
                      <span className="text-[11px] text-stone-500">
                        {lineageMap[m.id]?.doi ? `Đời ${lineageMap[m.id].doi}` : m.id}
                        {m.birthYear ? ` · SN ${m.birthYear}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Swap Button */}
            <button
              type="button"
              onClick={() => {
                const prevA = compareAId;
                const prevB = compareBId;
                setCompareAId(prevB);
                setCompareBId(prevA);
                if (prevA && prevB && prevA !== prevB) {
                  activateRelationSubtree(prevB, prevA);
                }
              }}
              aria-label="Đổi vị trí 2 người"
              title="Đổi vị trí A ↔ B"
              className="w-9 h-9 mx-auto rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] inline-flex items-center justify-center text-stone-600 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            {/* Person B Picker */}
            <div className="relative">
              <input
                type="text"
                value={
                  compareDropdown === 'b'
                    ? compareQueryB
                    : compareMemberB?.fullName ?? ''
                }
                onFocus={() => {
                  setCompareDropdown('b');
                  setCompareQueryB('');
                }}
                onBlur={() => window.setTimeout(() => setCompareDropdown(null), 180)}
                onChange={(e) => {
                  setCompareQueryB(e.target.value);
                  setCompareDropdown('b');
                }}
                placeholder="Chọn Người thứ hai để vẽ Cây quan hệ..."
                className="w-full min-h-[38px] px-3 rounded-xl border border-amber-300 bg-amber-50/50 focus:bg-white focus:border-amber-600 focus:outline-none text-xs font-medium text-stone-900"
              />
              {compareDropdown === 'b' && compareSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white rounded-xl border border-[#E7E2D8] shadow-lg max-h-56 overflow-y-auto">
                  {compareSuggestions.map((m) => (
                    <button
                      key={`cmp-b-${m.id}`}
                      type="button"
                      onMouseDown={() => {
                        setCompareBId(m.id);
                        setCompareDropdown(null);
                        const activeA = compareAId || focusId;
                        if (activeA && activeA !== m.id) {
                          activateRelationSubtree(activeA, m.id);
                        }
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-[#FAF8F4] text-xs border-b last:border-b-0 border-[#EFECE4] cursor-pointer"
                    >
                      <span className="font-semibold text-stone-900 block truncate">
                        {m.fullName}
                      </span>
                      <span className="text-[11px] text-stone-500">
                        {lineageMap[m.id]?.doi ? `Đời ${lineageMap[m.id].doi}` : m.id}
                        {m.birthYear ? ` · SN ${m.birthYear}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Action / Close */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!compareAId || !compareBId || compareAId === compareBId}
                onClick={() => activateRelationSubtree(compareAId, compareBId)}
                className="flex-1 sm:flex-initial min-h-[38px] px-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Phân tích &amp; Mở cây
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompareBarOpen(false);
                  if (relationPlan) exitRelationMode();
                }}
                aria-label="Đóng thanh phân tích 2 người"
                className="w-9 h-9 rounded-xl border border-[#E7E2D8] bg-white hover:bg-stone-100 inline-flex items-center justify-center text-stone-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ==================== COMPACT FLOATING POPOVER (DESKTOP) / BOTTOM SHEET (MOBILE) ==================== */}
      {controlsOpen && (
        <div
          className={`fixed inset-0 z-50 flex items-end bg-stone-950/40 backdrop-blur-[1px] ${
            mode === 'v2'
              ? 'sm:fixed sm:inset-0 sm:bg-transparent sm:backdrop-blur-none sm:pointer-events-none'
              : 'sm:static sm:inset-auto sm:z-30 sm:block sm:bg-transparent sm:backdrop-blur-none'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setControlsOpen(false);
          }}
        >
          <div
            className={`w-full max-h-[82dvh] overflow-y-auto bg-white rounded-t-3xl border border-[#E7E2D8] shadow-xl animate-in fade-in slide-in-from-bottom-4 duration-150 ${
              mode === 'v2'
                ? 'p-4 sm:pointer-events-auto sm:fixed sm:top-[132px] sm:right-6 sm:w-[328px] sm:max-h-[calc(100dvh-156px)] sm:rounded-2xl sm:p-3.5 sm:shadow-2xl sm:border-[#DDD6C7]'
                : 'p-4 sm:max-h-none sm:rounded-2xl sm:shadow-sm'
            }`}
          >
            {/* Sheet Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EFECE4]">
              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                <h3 className="text-xs font-bold text-stone-900">
                  {mode === 'v1' ? 'Tùy chỉnh Cây 5 đời' : 'Tùy chỉnh Phả đồ'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setControlsOpen(false)}
                aria-label="Đóng bảng tùy chỉnh"
                className="w-7 h-7 rounded-full hover:bg-stone-100 inline-flex items-center justify-center text-stone-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {mode === 'v1' ? (
              /* ---------- V1 PARTITIONED CONTROLS (3 CLEAR ZONES) ---------- */
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3.5 text-xs">
                {/* Zone 1: Display & Auto-Collapse (GAS Parity) */}
                <div className="space-y-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                    1. Kiểu thẻ &amp; Tự thu gọn (GAS)
                  </p>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#FAF8F4] border border-[#E7E2D8]">
                    {(
                      [
                        { id: 'auto', label: 'Tự động' },
                        { id: 'compact', label: 'Icon gọn' },
                        { id: 'full', label: 'Đầy đủ' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={
                          item.id === 'compact' && isMobile ? 'v1-compact-toggle' : undefined
                        }
                        onClick={() => setV1DisplayMode(item.id)}
                        className={`min-h-[34px] px-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                          v1DisplayMode === item.id
                            ? 'bg-emerald-950 text-white shadow-xs'
                            : 'text-stone-700 hover:bg-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-stone-500 leading-snug">
                    Chế độ <strong>Tự động</strong> giữ thẻ tròn gọn trên điện thoại và mở thẻ đầy
                    đủ trên máy tính.
                  </p>

                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                    <span className="font-semibold text-stone-800">
                      Tự động thu gọn nhánh đông
                    </span>
                    <input
                      type="checkbox"
                      checked={v1AutoCollapse}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setV1AutoCollapse(checked);
                        if (checked) {
                          setV1ExpandedSiblings(false);
                          setV1ExpandedChildren(false);
                          setV1ExpandedGrandchildren({});
                        }
                      }}
                      className="w-4 h-4 accent-emerald-900 rounded"
                    />
                  </label>
                </div>

                {/* Zone 2: Visible Family Groups */}
                <div className="space-y-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                    2. Nhánh hiển thị trên sơ đồ
                  </p>
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                    <span className="font-semibold text-stone-800">Hiện Vợ / Chồng</span>
                    <input
                      type="checkbox"
                      checked={v1ShowSpouses}
                      onChange={(e) => setV1ShowSpouses(e.target.checked)}
                      className="w-4 h-4 accent-emerald-900 rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                    <span className="font-semibold text-stone-800">
                      Hiện Cô / Chú / Bác ({tree5.parentSiblings.length})
                    </span>
                    <input
                      type="checkbox"
                      checked={v1ShowParentSiblings}
                      onChange={(e) => setV1ShowParentSiblings(e.target.checked)}
                      className="w-4 h-4 accent-emerald-900 rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                    <span className="font-semibold text-stone-800">
                      Mở rộng 7 đời (Cụ / Chắt)
                    </span>
                    <input
                      type="checkbox"
                      checked={v1Expand7Gen}
                      onChange={(e) => setV1Expand7Gen(e.target.checked)}
                      className="w-4 h-4 accent-amber-700 rounded"
                    />
                  </label>
                </div>

                {/* Zone 3: Quick Navigation & Reset */}
                <div className="space-y-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                    3. Điều hướng &amp; Đặt lại
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!hasV1Parent}
                      onClick={() => {
                        const pid = tree5.father?.id ?? tree5.mother?.id;
                        if (pid) navigateFocusV1(pid, true);
                        setControlsOpen(false);
                      }}
                      className="min-h-[36px] px-3 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] disabled:opacity-40 font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lên bậc Cha</span>
                    </button>

                    <button
                      type="button"
                      disabled={v1History.length === 0}
                      onClick={() => {
                        handleGoBackV1();
                        setControlsOpen(false);
                      }}
                      className="min-h-[36px] px-3 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] disabled:opacity-40 font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Quay lại</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleExpandAllV1();
                        setControlsOpen(false);
                      }}
                      className="min-h-[36px] px-3 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 font-semibold text-emerald-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mở hết nhánh</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetV1Standard}
                      className="min-h-[36px] px-3 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-stone-200/60 font-semibold text-stone-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Trục chuẩn</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* ---------- V2 / V3 ULTRA-COMPACT 3-SECTION POPOVER (ZERO DUPLICATION) ---------- */
              <div className="pt-3 space-y-3 text-xs">
                {/* Section 1: Display Style & Compact Switches */}
                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                    1. Kiểu hiển thị
                  </p>

                  {/* Compact 2-way Node Style Switch (Thẻ ghép vs Icon tròn) */}
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                    <button
                      type="button"
                      onClick={() => {
                        setV2MobileAutoCompact(false);
                        setPrefs((p) => ({ ...p, compact: false }));
                      }}
                      className={`h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        !effectiveV2Compact
                          ? 'bg-emerald-950 text-white shadow-2xs'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      Thẻ ghép cặp
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setV2MobileAutoCompact(true);
                        setPrefs((p) => ({ ...p, compact: true }));
                      }}
                      className={`h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        effectiveV2Compact
                          ? 'bg-emerald-950 text-white shadow-2xs'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      Icon tròn gọn
                    </button>
                  </div>

                  {/* Slim inline toggle list */}
                  <div className="divide-y divide-[#F0ECE2] rounded-xl border border-[#EAE4D8] bg-[#FCFBF8] px-2.5">
                    <label className="flex items-center justify-between py-2 cursor-pointer">
                      <span className="font-medium text-stone-800">Hiện vợ / chồng gắn liền</span>
                      <input
                        type="checkbox"
                        checked={prefs.showSpouses}
                        onChange={(e) =>
                          setPrefs((p) => ({ ...p, showSpouses: e.target.checked }))
                        }
                        className="w-3.5 h-3.5 accent-emerald-900 rounded"
                      />
                    </label>
                    <label className="flex items-center justify-between py-2 cursor-pointer">
                      <span className="font-medium text-stone-800">Chỉ phụ hệ (Nam ĐX)</span>
                      <input
                        type="checkbox"
                        checked={prefs.patrilinealOnly}
                        onChange={(e) =>
                          setPrefs((p) => ({ ...p, patrilinealOnly: e.target.checked }))
                        }
                        className="w-3.5 h-3.5 accent-emerald-900 rounded"
                      />
                    </label>
                    <label className="flex items-center justify-between py-2 cursor-pointer">
                      <span className="font-medium text-stone-800">Bản đồ thu nhỏ (Minimap)</span>
                      <input
                        type="checkbox"
                        checked={showMinimap}
                        onChange={(e) => setShowMinimap(e.target.checked)}
                        className="w-3.5 h-3.5 accent-emerald-900 rounded"
                      />
                    </label>
                  </div>
                </div>

                {/* Section 2: Branches & Generation Depth */}
                <div className="space-y-2 pt-2 border-t border-[#EFECE4]">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      2. Nhánh &amp; Độ sâu ({v2MaxDepth + 1} đời)
                    </p>
                  </div>

                  <div className="grid grid-cols-5 gap-1">
                    {[
                      { val: 2, label: '3 đời' },
                      { val: 3, label: '4 đời' },
                      { val: 4, label: '5 đời' },
                      { val: 6, label: '7 đời' },
                      { val: 12, label: 'Hết' },
                    ].map((d) => (
                      <button
                        key={d.val}
                        type="button"
                        onClick={() => {
                          setRelationPlan(null);
                          setV2MaxDepth(d.val);
                          if (v2SmartAutoCollapse) {
                            applySmartV2Collapse(v2RootId, d.val, highlightTargetId || focusId);
                          } else {
                            setExpandedMap({});
                          }
                        }}
                        className={`h-7 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          v2MaxDepth === d.val
                            ? 'bg-emerald-950 text-white border-emerald-950'
                            : 'bg-white text-stone-700 border-[#E7E2D8] hover:bg-[#FAF8F4]'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>

                  <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-[#EAE4D8] bg-[#FCFBF8] cursor-pointer">
                    <span className="font-medium text-stone-800 leading-tight">
                      Tự khép nhánh ngang khi mở
                    </span>
                    <input
                      type="checkbox"
                      checked={prefs.focusAccordion}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, focusAccordion: e.target.checked }))
                      }
                      className="w-3.5 h-3.5 accent-amber-700 rounded shrink-0"
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={handleRootFromFounder}
                      disabled={!clanFounderId || v2RootId === clanFounderId}
                      className="h-7 px-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 text-[11px] font-semibold text-amber-950 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">Thủy tổ</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRootBackToFocus}
                      className="h-7 px-2 rounded-lg border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] text-[11px] font-semibold text-stone-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Crosshair className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">5 đời gốc</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleToggleV2SmartCollapse(false);
                        setControlsOpen(false);
                      }}
                      className="h-7 px-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-950 inline-flex items-center justify-center cursor-pointer"
                    >
                      Mở hết
                    </button>
                  </div>
                </div>

                {/* Section 3: Device View & Large Print Studio */}
                <div className="space-y-2 pt-2 border-t border-[#EFECE4]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                    3. Chế độ xem &amp; Xuất bản
                  </p>

                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                    <button
                      type="button"
                      onClick={() => {
                        setPrefs((p) => ({ ...p, mobileView: 'tree' }));
                        setControlsOpen(false);
                      }}
                      className={`h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer ${
                        prefs.mobileView === 'tree'
                          ? 'bg-emerald-950 text-white shadow-2xs'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      Sơ đồ Vector
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPrefs((p) => ({ ...p, mobileView: 'drilldown' }));
                        setControlsOpen(false);
                      }}
                      className={`h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer ${
                        prefs.mobileView === 'drilldown'
                          ? 'bg-emerald-950 text-white shadow-2xs'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      Duyệt theo tầng
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setControlsOpen(false);
                      setShowPrintStudio(true);
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>In &amp; Xuất khổ lớn (SVG/PNG/PDF)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODE V1: CÂY 5 ĐỜI GỌN NHẸ (MẶC ĐỊNH — TỰ THU GỌN GAS) ==================== */}
      {mode === 'v1' && (
        <div
          data-testid="pedigree-tree-canvas"
          className="relative bg-white rounded-2xl border border-[#E7E2D8] shadow-xs overflow-hidden"
        >
          {/* Slim Top Context Strip inside Canvas: Ancestor Breadcrumb + Auto-Collapse Status */}
          <div className="px-3 sm:px-4 py-2 bg-[#FAF8F4]/90 border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11px]">
            {/* Clickable Ancestor Breadcrumb */}
            <div className="flex items-center gap-1 min-w-0 flex-wrap text-stone-600">
              {v1Breadcrumb.map((anc) => (
                <React.Fragment key={anc.id}>
                  <button
                    type="button"
                    onClick={() => navigateFocusV1(anc.id, true)}
                    className="hover:text-emerald-900 hover:underline font-medium truncate max-w-[115px] sm:max-w-[150px] cursor-pointer"
                  >
                    {getCompactShortName(anc.fullName)}
                  </button>
                  <ChevronRight className="w-3 h-3 text-stone-400 shrink-0" aria-hidden="true" />
                </React.Fragment>
              ))}
              <span className="font-bold text-emerald-950 truncate max-w-[160px] sm:max-w-[220px]">
                {tree5.focus.fullName}
              </span>
              {lineageMap[tree5.focus.id]?.doi && (
                <span className="px-1.5 py-0.2 rounded bg-emerald-900/10 text-emerald-900 font-semibold shrink-0">
                  Đời {lineageMap[tree5.focus.id].doi}
                </span>
              )}
            </div>

            {/* Auto-collapse status & 1-tap toggle */}
            <div className="flex items-center gap-1.5 shrink-0">
              {v1Budget.hiddenTotalCount > 0 ? (
                <button
                  type="button"
                  onClick={handleExpandAllV1}
                  className="px-2 py-0.5 rounded-full bg-amber-100/90 hover:bg-amber-200/80 text-amber-950 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Minimize2 className="w-3 h-3" aria-hidden="true" />
                  <span>Đang thu gọn {v1Budget.hiddenTotalCount} nhánh • Mở hết</span>
                </button>
              ) : (
                (v1ExpandedSiblings ||
                  v1ExpandedChildren ||
                  Object.keys(v1ExpandedGrandchildren).length > 0) && (
                  <button
                    type="button"
                    onClick={handleCollapseV1Default}
                    className="px-2 py-0.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Minimize2 className="w-3 h-3" aria-hidden="true" />
                    <span>Thu gọn lại</span>
                  </button>
                )
              )}

              {!effectiveV1Compact && (
                <button
                  type="button"
                  onClick={centerV1Viewport}
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E7E2D8] hover:bg-emerald-50 text-emerald-900 font-semibold cursor-pointer"
                >
                  <Crosshair className="w-3 h-3" aria-hidden="true" />
                  <span>Căn giữa</span>
                </button>
              )}
            </div>
          </div>

          {/* Main 5-Generation Pedigree Canvas — Clean, box-free circular layout on mobile */}
          <div
            ref={v1ViewportRef}
            className={`relative ${
              effectiveV1Compact ? 'px-2 py-3 sm:p-4 pb-10 sm:pb-7 overflow-x-hidden' : 'p-3 sm:p-5 pb-14 sm:pb-8 overflow-x-auto'
            }`}
          >
            <div
              className={
                effectiveV1Compact
                  ? 'w-full min-w-0 max-w-3xl mx-auto flex flex-col items-center space-y-2'
                  : 'w-max min-w-full mx-auto flex flex-col items-center space-y-5 px-2'
              }
              style={
                !effectiveV1Compact && v1Zoom !== 100
                  ? {
                      transform: `scale(${v1Zoom / 100})`,
                      transformOrigin: 'top center',
                    }
                  : undefined
              }
            >
              {/* OPTIONAL ĐỜI -3: CÁC CỤ (7-GEN GAS EXPANSION) */}
              {v1Expand7Gen &&
                v1ExtraGen &&
                (v1ExtraGen.paternalGreatGrandparents.length > 0 ||
                  v1ExtraGen.maternalGreatGrandparents.length > 0) && (
                  <div className="w-full flex flex-col items-center">
                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-amber-800 mb-1">
                      Đời -3 · Các Cụ
                    </span>
                    <div className="flex flex-nowrap overflow-x-auto max-w-full justify-start sm:justify-center gap-1.5 sm:gap-2 px-1">
                      {v1ExtraGen.paternalGreatGrandparents.map((m) =>
                        renderV1Card(m, 'Cụ (Nội)', 'muted')
                      )}
                      {v1ExtraGen.maternalGreatGrandparents.map((m) =>
                        renderV1Card(m, 'Cụ (Ngoại)', 'muted')
                      )}
                    </div>
                    <div className="w-px h-3 bg-amber-300/70 mt-1" />
                  </div>
                )}

              {/* TIER 1 (ĐỜI -2): ÔNG BÀ NỘI & NGOẠI */}
              {(tree5.paternalGrandparents.length > 0 ||
                tree5.maternalGrandparents.length > 0) && (
                <div className="w-full flex flex-col items-center">
                  <span className="text-[9.5px] font-semibold uppercase tracking-wider text-stone-400 mb-1">
                    Ông Bà
                  </span>
                  <div
                    className={`w-full flex items-start justify-center ${
                      effectiveV1Compact ? 'gap-3 sm:gap-6 flex-nowrap overflow-x-auto px-1' : 'flex-wrap gap-8'
                    }`}
                  >
                    {tree5.paternalGrandparents.length > 0 && (
                      <div
                        className={
                          effectiveV1Compact
                            ? 'flex flex-col items-center shrink-0'
                            : 'flex flex-col items-center bg-[#FAF8F4]/70 rounded-xl p-1.5 sm:p-2 border border-[#EFECE4]'
                        }
                      >
                        <span className="text-[9px] font-semibold text-emerald-900/75 mb-1">
                          Bên Nội
                        </span>
                        <div className="flex flex-nowrap justify-center gap-1 sm:gap-2">
                          {tree5.paternalGrandparents.map((gp) =>
                            renderV1Card(
                              gp,
                              gp.gender === 'female' ? 'Bà nội' : 'Ông nội',
                              'muted'
                            )
                          )}
                        </div>
                      </div>
                    )}
                    {effectiveV1Compact &&
                      tree5.paternalGrandparents.length > 0 &&
                      tree5.maternalGrandparents.length > 0 && (
                        <div className="w-px self-stretch my-2 bg-[#E5E0D5] shrink-0" aria-hidden="true" />
                      )}
                    {tree5.maternalGrandparents.length > 0 && (
                      <div
                        className={
                          effectiveV1Compact
                            ? 'flex flex-col items-center shrink-0'
                            : 'flex flex-col items-center bg-[#FAF8F4]/70 rounded-xl p-1.5 sm:p-2 border border-[#EFECE4]'
                        }
                      >
                        <span className="text-[9px] font-semibold text-amber-800/75 mb-1">
                          Bên Ngoại
                        </span>
                        <div className="flex flex-nowrap justify-center gap-1 sm:gap-2">
                          {tree5.maternalGrandparents.map((gp) =>
                            renderV1Card(
                              gp,
                              gp.gender === 'female' ? 'Bà ngoại' : 'Ông ngoại',
                              'muted'
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className={`w-px bg-[#D6D0C4] ${effectiveV1Compact ? 'h-3 mt-1' : 'h-4 mt-1.5'}`} />
                </div>
              )}

              {/* TIER 2 (ĐỜI -1): CHA MẸ & (TÙY CHỌN) CÔ CHÚ BÁC */}
              {(tree5.father || tree5.mother || tree5.parentSiblings.length > 0) && (
                <div className="w-full flex flex-col items-center">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[9.5px] font-semibold uppercase tracking-wider text-stone-400">
                      Cha Mẹ
                    </span>
                    {tree5.parentSiblings.length > 0 && !v1ShowParentSiblings && (
                      <button
                        type="button"
                        onClick={() => setV1ShowParentSiblings(true)}
                        className="text-[9.5px] font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-full cursor-pointer"
                      >
                        +{tree5.parentSiblings.length} Cô/Chú/Bác
                      </button>
                    )}
                  </div>

                  <div className="flex flex-nowrap items-start justify-center gap-2 sm:gap-3">
                    {tree5.father && renderV1Card(tree5.father, 'Cha', 'parent')}
                    {tree5.mother && renderV1Card(tree5.mother, 'Mẹ', 'parent')}
                  </div>

                  {v1ShowParentSiblings && tree5.parentSiblings.length > 0 && (
                    <div className="mt-1.5 w-full flex flex-col items-center">
                      <div
                        className={
                          effectiveV1Compact
                            ? 'flex flex-nowrap items-start justify-start sm:justify-center gap-1.5 overflow-x-auto max-w-full px-1 pt-1 border-t border-dashed border-[#E6E1D6]'
                            : 'flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 bg-[#FAF8F4] rounded-xl px-2 py-1.5 border border-[#EFECE4]'
                        }
                      >
                        {v1Budget.parentSiblingsVisible.map((u) =>
                          renderV1Card(u, u.gender === 'female' ? 'Cô / Dì' : 'Chú / Bác', 'muted')
                        )}
                        {v1Budget.parentSiblingsHiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setV1ExpandedParentSiblings(true)}
                            className={
                              effectiveV1Compact
                                ? 'w-9 h-9 mt-0.5 rounded-full border border-dashed border-stone-400 bg-stone-50 hover:bg-emerald-50 text-[10px] font-bold text-emerald-900 shrink-0 inline-flex items-center justify-center cursor-pointer'
                                : 'min-h-[36px] px-2.5 py-1 rounded-xl border border-dashed border-stone-300 bg-white hover:bg-emerald-50 text-[11px] font-semibold text-emerald-900 cursor-pointer'
                            }
                            title={`Xem thêm ${v1Budget.parentSiblingsHiddenCount} Cô/Chú/Bác`}
                          >
                            +{v1Budget.parentSiblingsHiddenCount}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className={`w-px bg-[#D6D0C4] ${effectiveV1Compact ? 'h-3 mt-1' : 'h-4 mt-1.5'}`} />
                </div>
              )}

              {/* TIER 3 (ĐỜI 0): NGƯỜI TRUNG TÂM + VỢ/CHỒNG + ANH CHỊ EM — CÙNG 1 HÀNG NGANG */}
              <div className="w-full flex flex-col items-center">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-900">
                    Trung tâm &amp; Anh Chị Em
                  </span>
                  {effectiveV1Compact && (
                    <button
                      type="button"
                      onClick={() => onSelectProfile(tree5.focus.id)}
                      className="text-[10px] font-semibold text-emerald-800 hover:underline cursor-pointer"
                    >
                      Xem hồ sơ ↗
                    </button>
                  )}
                </div>

                {/* Single Horizontal Generation Row: [Older Siblings] — [Focus + Spouse] — [Younger Siblings] */}
                <div className="w-full overflow-x-auto pb-1">
                  <div
                    className={`flex flex-nowrap items-start justify-center w-max min-w-full mx-auto px-1 ${
                      effectiveV1Compact ? 'gap-1.5 sm:gap-2.5' : 'gap-2.5 sm:gap-3'
                    }`}
                  >
                    {/* Older Siblings (Left of Focus on the EXACT SAME ROW) */}
                    {v1Budget.olderHiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setV1ExpandedSiblings(true)}
                        title={`Xem thêm ${v1Budget.olderHiddenCount} anh/chị`}
                        className={
                          effectiveV1Compact
                            ? 'flex flex-col items-center shrink-0 w-[48px] cursor-pointer group'
                            : 'self-center min-h-[36px] px-2.5 py-1 rounded-xl border border-dashed border-amber-400 bg-amber-50/70 hover:bg-amber-100 text-[11px] font-semibold text-amber-950 inline-flex items-center gap-1 shrink-0 cursor-pointer'
                        }
                      >
                        {effectiveV1Compact ? (
                          <>
                            <span className="w-9 h-9 rounded-full border border-dashed border-amber-500 bg-amber-50/80 group-hover:bg-amber-100 text-[10px] font-bold text-amber-950 inline-flex items-center justify-center">
                              +{v1Budget.olderHiddenCount}
                            </span>
                            <span className="mt-1 text-[8.5px] font-semibold text-amber-900 leading-tight">
                              Anh/chị
                            </span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>{v1Budget.olderHiddenCount} anh/chị</span>
                          </>
                        )}
                      </button>
                    )}

                    {v1Budget.olderVisible.map((s) =>
                      renderV1Card(s, s.gender === 'female' ? 'Chị' : 'Anh', 'muted')
                    )}

                    {/* Subtle divider between Older Siblings and Focus Core */}
                    {(v1Budget.olderVisible.length > 0 || v1Budget.olderHiddenCount > 0) && (
                      <div
                        className="w-3 h-px bg-[#D6D0C4] self-start mt-5 shrink-0"
                        aria-hidden="true"
                      />
                    )}

                    {/* Focus + Spouse Core (No nested box in compact mode!) */}
                    <div
                      className={
                        effectiveV1Compact
                          ? 'flex flex-nowrap items-start gap-1.5 shrink-0'
                          : 'flex flex-nowrap items-center gap-2 px-2.5 py-2 rounded-2xl bg-emerald-950/[0.03] border border-emerald-900/15 shrink-0'
                      }
                    >
                      {renderV1Card(tree5.focus, 'Trung tâm', 'focus')}
                      {v1ShowSpouses &&
                        tree5.spouses.map((sp) => (
                          <React.Fragment key={`sp-wrap-${sp.id}`}>
                            {effectiveV1Compact && (
                              <span
                                className="self-start mt-4 text-[10px] font-bold text-amber-600/80 select-none shrink-0"
                                aria-hidden="true"
                              >
                                &amp;
                              </span>
                            )}
                            {renderV1Card(sp, sp.gender === 'female' ? 'Vợ' : 'Chồng', 'spouse')}
                          </React.Fragment>
                        ))}
                    </div>

                    {/* Subtle divider between Focus Core and Younger Siblings */}
                    {(v1Budget.youngerVisible.length > 0 || v1Budget.youngerHiddenCount > 0) && (
                      <div
                        className="w-3 h-px bg-[#D6D0C4] self-start mt-5 shrink-0"
                        aria-hidden="true"
                      />
                    )}

                    {/* Younger Siblings (Right of Focus on the EXACT SAME ROW) */}
                    {v1Budget.youngerVisible.map((s) => renderV1Card(s, 'Em', 'muted'))}

                    {v1Budget.youngerHiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setV1ExpandedSiblings(true)}
                        title={`Xem thêm ${v1Budget.youngerHiddenCount} em`}
                        className={
                          effectiveV1Compact
                            ? 'flex flex-col items-center shrink-0 w-[48px] cursor-pointer group'
                            : 'self-center min-h-[36px] px-2.5 py-1 rounded-xl border border-dashed border-amber-400 bg-amber-50/70 hover:bg-amber-100 text-[11px] font-semibold text-amber-950 inline-flex items-center gap-1 shrink-0 cursor-pointer'
                        }
                      >
                        {effectiveV1Compact ? (
                          <>
                            <span className="w-9 h-9 rounded-full border border-dashed border-amber-500 bg-amber-50/80 group-hover:bg-amber-100 text-[10px] font-bold text-amber-950 inline-flex items-center justify-center">
                              +{v1Budget.youngerHiddenCount}
                            </span>
                            <span className="mt-1 text-[8.5px] font-semibold text-amber-900 leading-tight">
                              em
                            </span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>{v1Budget.youngerHiddenCount} em</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {v1ExpandedSiblings &&
                  (tree5.olderSiblings.length > (isMobile ? 2 : 3) ||
                    tree5.youngerSiblings.length > (isMobile ? 2 : 3)) && (
                    <button
                      type="button"
                      onClick={() => setV1ExpandedSiblings(false)}
                      className="mt-1 text-[10.5px] font-semibold text-stone-500 hover:text-stone-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronUp className="w-3 h-3" aria-hidden="true" />
                      <span>Thu gọn anh chị em</span>
                    </button>
                  )}

                {tree5.children.length > 0 && (
                  <div className={`w-px bg-[#D6D0C4] ${effectiveV1Compact ? 'h-3 mt-1' : 'h-4 mt-2'}`} />
                )}
              </div>

              {/* TIER 4 & 5 (ĐỜI +1 & +2): CÁC CON & CÁC CHÁU (KHÔNG KHUNG VUÔNG LỒNG NHAU) */}
              {tree5.children.length > 0 && (
                <div className="w-full flex flex-col items-center">
                  <span className="text-[9.5px] font-semibold uppercase tracking-wider text-stone-400 mb-1.5">
                    Các con ({tree5.children.length}) &amp; Các cháu
                  </span>

                  <div
                    className={`w-full ${
                      effectiveV1Compact
                        ? 'flex flex-wrap items-start justify-center gap-x-4 gap-y-3 pt-1.5 border-t border-[#E6E1D6]/80'
                        : 'flex flex-wrap justify-center gap-4'
                    }`}
                  >
                    {v1Budget.childrenVisible.map((childNode) => {
                      const gcCount = childNode.grandchildren.length;
                      const isGcCollapsed = Boolean(
                        v1Budget.collapsedGrandchildrenMap[childNode.member.id]
                      );

                      return (
                        <div
                          key={childNode.member.id}
                          className={
                            effectiveV1Compact
                              ? 'flex flex-col items-center min-w-[66px]'
                              : 'flex flex-col items-center rounded-2xl border border-[#EFECE4] bg-[#FAF8F4]/55 p-3'
                          }
                        >
                          <div className="flex flex-nowrap items-start justify-center gap-1">
                            {renderV1Card(
                              childNode.member,
                              childNode.member.gender === 'female' ? 'Con gái' : 'Con trai',
                              'child'
                            )}
                            {v1ShowSpouses &&
                              childNode.spouses.map((sp) =>
                                renderV1Card(
                                  sp,
                                  sp.gender === 'female' ? 'Con dâu' : 'Con rể',
                                  'spouse'
                                )
                              )}
                          </div>

                          {/* Tier 5: Grandchildren — auto-collapsed into tap-to-expand chip when crowded */}
                          {gcCount > 0 && (
                            <div
                              className={`flex flex-col items-center ${
                                effectiveV1Compact
                                  ? 'mt-1 pt-1'
                                  : 'mt-2 pt-2 border-t border-[#E7E2D8]/80 w-full'
                              }`}
                            >
                              {effectiveV1Compact && (
                                <div className="w-px h-2.5 bg-[#D6D0C4] mb-1" aria-hidden="true" />
                              )}
                              {isGcCollapsed ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setV1ExpandedGrandchildren((prev) => ({
                                      ...prev,
                                      [childNode.member.id]: true,
                                    }))
                                  }
                                  className={
                                    effectiveV1Compact
                                      ? 'px-2 py-0.5 rounded-full bg-emerald-50/90 hover:bg-emerald-100 border border-emerald-200/80 text-[9.5px] font-semibold text-emerald-900 inline-flex items-center gap-0.5 cursor-pointer'
                                      : 'min-h-[32px] px-2.5 py-1 rounded-full bg-white hover:bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900 inline-flex items-center gap-1 shadow-xs cursor-pointer'
                                  }
                                >
                                  <ChevronDown className="w-3 h-3" aria-hidden="true" />
                                  <span>{gcCount} cháu</span>
                                </button>
                              ) : (
                                <>
                                  <div className="flex flex-wrap justify-center gap-1">
                                    {childNode.grandchildren.map((gc) => {
                                      const ggcList =
                                        v1Expand7Gen && v1ExtraGen
                                          ? v1ExtraGen.greatGrandchildrenByGrandchildId[gc.id] || []
                                          : [];
                                      return (
                                        <div key={gc.id} className="flex flex-col items-center">
                                          {renderV1Card(gc, 'Cháu', 'muted')}
                                          {ggcList.length > 0 && (
                                            <div className="mt-1 pt-1 border-t border-amber-200/60 flex flex-wrap justify-center gap-1">
                                              {ggcList.map((ggc) =>
                                                renderV1Card(ggc, 'Chắt', 'muted')
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                  {v1ExpandedGrandchildren[childNode.member.id] && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setV1ExpandedGrandchildren((prev) => {
                                          const next = { ...prev };
                                          delete next[childNode.member.id];
                                          return next;
                                        })
                                      }
                                      className="mt-1 text-[9.5px] font-semibold text-stone-500 hover:text-stone-800 inline-flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <ChevronUp className="w-3 h-3" aria-hidden="true" />
                                      <span>Thu gọn</span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Children Auto-Collapse Expand / Collapse Pill */}
                  {v1Budget.childrenHiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setV1ExpandedChildren(true)}
                      className="mt-3 min-h-[38px] px-4 py-1.5 rounded-full border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-950 inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Xem thêm {v1Budget.childrenHiddenCount} người con nữa (tổng{' '}
                        {tree5.children.length})
                      </span>
                    </button>
                  )}

                  {v1ExpandedChildren && tree5.children.length > (isMobile ? 4 : 5) && (
                    <button
                      type="button"
                      onClick={() => setV1ExpandedChildren(false)}
                      className="mt-2 text-xs font-semibold text-stone-500 hover:text-stone-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Thu gọn danh sách con</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Floating Mini Zoom Pill inside V1 Canvas (Only visible in Full mode to keep Mobile Compact 100% clutter-free) */}
          {!effectiveV1Compact && (
            <div className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-0.5 rounded-xl border border-[#E7E2D8] bg-white/95 backdrop-blur px-1.5 py-1 shadow-sm">
              <button
                type="button"
                onClick={() => setV1Zoom((z) => Math.max(70, z - 10))}
                aria-label="Thu nhỏ sơ đồ 5 đời"
                className="w-7 h-7 rounded-lg hover:bg-stone-100 inline-flex items-center justify-center text-stone-700 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setV1Zoom(100)}
                className="px-1.5 text-[11px] font-bold text-stone-700 cursor-pointer"
                title="Đặt lại 100%"
              >
                {v1Zoom}%
              </button>
              <button
                type="button"
                onClick={() => setV1Zoom((z) => Math.min(130, z + 10))}
                aria-label="Phóng to sơ đồ 5 đời"
                className="w-7 h-7 rounded-lg hover:bg-stone-100 inline-flex items-center justify-center text-stone-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Subtle Bottom Helper Tip */}
          <div className="px-3 py-1.5 border-t border-[#EFECE4] bg-[#FAF8F4]/70 flex items-center justify-between gap-2 text-[10.5px] text-stone-500">
            <span className="truncate">
              Chạm vào thành viên để đặt trung tâm · Bấm <strong>Hồ sơ</strong> để xem chi tiết
            </span>
            <button
              type="button"
              onClick={() => setMode('v2')}
              className="shrink-0 font-semibold text-emerald-900 hover:underline cursor-pointer"
            >
              Mở Phả đồ toàn họ →
            </button>
          </div>
        </div>
      )}

      {/* ==================== MODE V2 / V3: PHẢ ĐỒ TOÀN HỌ (VECTOR SVG SẮC NÉT + MOBILE DRILL-DOWN) ==================== */}
      {mode === 'v2' &&
        (prefs.mobileView === 'drilldown' ? (
          <MobileTreeDrilldownView
            focusId={focusId}
            members={members}
            marriages={marriages}
            lineageMap={lineageMap}
            isGoldTheme={prefs.theme === 'classic-gold'}
            onChangeFocus={(id) => onChangeFocus(id)}
            onOpenQuickProfile={onSelectProfile}
            onCompareWithMember={(id) => {
              setCompareAId(id);
              setCompareBarOpen(true);
              setPrefs((p) => ({ ...p, mobileView: 'tree' }));
            }}
            onSwitchToCanvas={() => setPrefs((p) => ({ ...p, mobileView: 'tree' }))}
          />
        ) : (
          <PedigreeVectorCanvas
            ref={vectorCanvasRef}
            layout={v2Layout}
            members={members}
            lineageMap={lineageMap}
            focusId={focusId}
            rootMember={rootMemberV2}
            theme={prefs.theme}
            orientation={prefs.orientation}
            compact={effectiveV2Compact}
            showSpouses={prefs.showSpouses}
            showMinimap={showMinimap}
            isMobile={isMobile}
            canRootGoUp={canRootGoUpV2}
            canRootStepDown={canRootStepDownV2}
            collapsedCount={v2CollapsedCount}
            smartAutoCollapse={v2SmartAutoCollapse}
            relationPlan={relationPlan}
            selectedNodeId={selectedV2NodeId}
            onSelectNode={setSelectedV2NodeId}
            onToggleCollapseNode={handleToggleCollapseNode}
            onOpenQuickProfile={onSelectProfile}
            onSetAsFocus={(memberId) => {
              setRelationPlan(null);
              onChangeFocus(memberId);
            }}
            onSetAsRoot={(memberId) => {
              setRelationPlan(null);
              setV2RootId(memberId);
              const depth = TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
              setV2MaxDepth(depth);
              if (v2SmartAutoCollapse) {
                applySmartV2Collapse(memberId, depth, memberId);
              } else {
                setExpandedMap({});
                setCollapsedMap({});
              }
            }}
            onCompareWithMember={(memberId) => {
              setCompareBarOpen(true);
              if (memberId !== focusId) {
                activateRelationSubtree(focusId, memberId);
              } else {
                setCompareAId(memberId);
                if (onOpenKinshipWith) onOpenKinshipWith(memberId);
              }
            }}
            onToggleTheme={() =>
              setPrefs((p) => ({
                ...p,
                theme: p.theme === 'classic-gold' ? 'light' : 'classic-gold',
              }))
            }
            onToggleOrientation={() =>
              setPrefs((p) => ({
                ...p,
                orientation: p.orientation === 'horizontal' ? 'vertical' : 'horizontal',
              }))
            }
            onRootUpOneLevel={handleRootUpOneLevel}
            onRootDownOneLevel={handleRootDownOneLevel}
            onToggleSmartCollapse={handleToggleV2SmartCollapse}
            onOpenControls={() => setControlsOpen((v) => !v)}
            onExitRelationMode={exitRelationMode}
            onFocusCommonAncestor={(ancestorId) => {
              setRelationPlan(null);
              setV2RootId(ancestorId);
              setV2MaxDepth(TREE_V2_CFG.DEFAULT_DEPTH_NORMAL);
              applySmartV2Collapse(ancestorId, TREE_V2_CFG.DEFAULT_DEPTH_NORMAL, focusId);
            }}
            onSwitchToMobileDrilldown={() =>
              setPrefs((p) => ({ ...p, mobileView: 'drilldown' }))
            }
          />
        ))}

      {/* Print & Large-Format Export Studio Modal (A4/A3/A2/A1/A0 + SVG/PNG/PDF) */}
      {showPrintStudio && (
        <TreePrintStudioModal
          layout={v2Layout}
          rootName={rootMemberV2?.fullName ?? 'Đinh Xuân Tộc Phả'}
          onClose={() => setShowPrintStudio(false)}
        />
      )}
    </div>
  );
};
