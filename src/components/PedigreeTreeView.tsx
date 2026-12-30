import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  ChevronRight,
  CircleDot,
  Crosshair,
  Download,
  GitBranch,
  Home,
  Layers,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import { buildTree5, getMemberById } from '../utils/genealogy';
import { normalizeTextVi } from '../utils/lineage';
import { computeTree5Layout, type Tree5BranchChip } from '../utils/tree5Layout';
import {
  buildRelationSubtreePlan,
  collapseRootDownOneGeneration,
  computeAccordionToggleMaps,
  computeDefaultTreeV2RootId,
  computeSmartV2CollapsedMap,
  computeTreeV2Layout,
  expandRootUpOneGeneration,
  findBloodPathFromRoot,
  findClanFounderId,
  getNextRootDownId,
  loadTreeV2Prefs,
  saveTreeV2Prefs,
  TREE_V2_CFG,
  type RelationSubtreePlan,
  type TreeV2LayoutNode,
  type TreeV2Prefs,
} from '../utils/treeV2';
import { MobileTreeDrilldownView } from './MobileTreeDrilldownView';
import {
  PedigreeVectorCanvas,
  type PedigreeVectorCanvasHandle,
} from './PedigreeVectorCanvas';
import { Tree5VectorCanvas, type Tree5VectorCanvasHandle } from './Tree5VectorCanvas';
import { TreePrintStudioModal } from './TreePrintStudioModal';

interface PedigreeTreeViewProps {
  focusId: string;
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  initialMode?: 'v1' | 'v2';
  defaultTreeMode?: 'v1' | 'v2';
  canManageDefaultMode?: boolean;
  onSaveDefaultTreeMode?: (mode: 'v1' | 'v2') => Promise<void>;
  onChangeFocus: (memberId: string) => void;
  onSelectProfile: (memberId: string) => void;
  onOpenKinshipWith?: (memberId: string) => void;
}

type TreeEngineMode = 'v1' | 'v2';

const MOBILE_BREAKPOINT_PX = 760;

function detectIsMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < MOBILE_BREAKPOINT_PX;
}

function getCompactShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName.trim();
  return parts.slice(-2).join(' ');
}

export const PedigreeTreeView: React.FC<PedigreeTreeViewProps> = ({
  focusId,
  members,
  marriages = [],
  lineageMap = {},
  initialMode = 'v2',
  defaultTreeMode,
  canManageDefaultMode = false,
  onSaveDefaultTreeMode,
  onChangeFocus,
  onSelectProfile,
  onOpenKinshipWith,
}) => {
  const resolvedDefaultMode: TreeEngineMode = defaultTreeMode ?? initialMode;
  const [isMobile, setIsMobile] = useState<boolean>(() => detectIsMobileViewport());
  const [mode, setMode] = useState<TreeEngineMode>(resolvedDefaultMode);
  const userManuallySwitchedModeRef = useRef(false);
  const [savingDefaultMode, setSavingDefaultMode] = useState(false);
  const [defaultModeNotice, setDefaultModeNotice] = useState<string | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);

  // Shared smart searchable member picker state (works cleanly in both V1 and V2)
  const [memberSearch, setMemberSearch] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  // ==================== V1 (Cây 5 đời Nội – Ngoại — Vector SVG Đồng hồ cát) ====================
  // Choice 2A: Mobile defaults to Icon tròn (compact=true), PC defaults to Thẻ đầy đủ (compact=false)
  const [v1Compact, setV1Compact] = useState<boolean>(() => detectIsMobileViewport());
  const v1ManualCompactRef = useRef<boolean>(false);
  const [v1ShowSpouses, setV1ShowSpouses] = useState<boolean>(true);
  // Choice 1A: Turning off Bên ngoại hides Ông Bà Ngoại & Cậu/Dì while keeping thẻ Mẹ
  const [v1ShowMaternalSide, setV1ShowMaternalSide] = useState<boolean>(true);
  const [v1ShowSiblings, setV1ShowSiblings] = useState<boolean>(true);
  const [v1ShowPaternalAU, setV1ShowPaternalAU] = useState<boolean>(false);
  const [v1ShowMaternalAU, setV1ShowMaternalAU] = useState<boolean>(false);
  const [v1CollapsedChildIds, setV1CollapsedChildIds] = useState<Record<string, boolean>>({});
  const [selectedV1MemberId, setSelectedV1MemberId] = useState<string | null>(null);
  const [v1History, setV1History] = useState<string[]>([]);
  const v1HomeFocusIdRef = useRef<string>(focusId);
  const tree5CanvasRef = useRef<Tree5VectorCanvasHandle | null>(null);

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
      if (!v1ManualCompactRef.current) {
        setV1Compact(nextMobile);
      }
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Persist V2 preferences
  useEffect(() => {
    saveTreeV2Prefs(prefs);
  }, [prefs]);

  // Sync default mode from Firestore clan settings until user manually toggles mode in this session
  useEffect(() => {
    if (!userManuallySwitchedModeRef.current && defaultTreeMode) {
      setMode(defaultTreeMode);
    }
  }, [defaultTreeMode]);

  // Clear selected V1 popover when focusId changes
  useEffect(() => {
    setSelectedV1MemberId(null);
  }, [focusId]);

  const handleSwitchMode = useCallback((nextMode: TreeEngineMode) => {
    userManuallySwitchedModeRef.current = true;
    setMode(nextMode);
    setControlsOpen(false);
    setSelectedV1MemberId(null);
  }, []);

  const handleSaveClanDefaultMode = useCallback(
    async (nextDefault: TreeEngineMode) => {
      if (!onSaveDefaultTreeMode || savingDefaultMode) return;
      setSavingDefaultMode(true);
      setDefaultModeNotice(null);
      try {
        await onSaveDefaultTreeMode(nextDefault);
        setDefaultModeNotice(
          nextDefault === 'v2'
            ? 'Đã đặt "Phả đồ toàn họ" làm mặc định toàn họ.'
            : 'Đã đặt "Cây 5 đời" làm mặc định toàn họ.'
        );
      } finally {
        setSavingDefaultMode(false);
      }
    },
    [onSaveDefaultTreeMode, savingDefaultMode]
  );

  const navigateFocusV1 = useCallback(
    (nextId: string, pushHistory = true) => {
      if (!nextId || nextId === focusId) return;
      if (pushHistory && focusId) {
        setV1History((prev) => [...prev.slice(-14), focusId]);
      }
      setSelectedV1MemberId(null);
      onChangeFocus(nextId);
    },
    [focusId, onChangeFocus]
  );

  const handleGoBackV1 = useCallback(() => {
    setV1History((prev) => {
      if (prev.length === 0) return prev;
      const lastId = prev[prev.length - 1];
      setSelectedV1MemberId(null);
      onChangeFocus(lastId);
      return prev.slice(0, -1);
    });
  }, [onChangeFocus]);

  const handleJumpToV2WithMember = useCallback(
    (memberId: string) => {
      userManuallySwitchedModeRef.current = true;
      setSelectedV1MemberId(null);
      setControlsOpen(false);
      setMode('v2');
      if (memberId && memberId !== focusId) {
        onChangeFocus(memberId);
      } else {
        setHighlightTargetId(memberId);
      }
    },
    [focusId, onChangeFocus]
  );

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

  // ==================== V1 DATA & VECTOR HOURGLASS LAYOUT ====================
  const tree5 = useMemo(
    () => buildTree5(focusId, members, marriages),
    [focusId, members, marriages]
  );

  // Choice 2A Smart Defaults whenever Focus person changes:
  // - Siblings open if <= 5, auto-collapse into +N ACE chip if > 5
  // - Grandchildren open if total <= 8, auto-collapse per child (+N cháu) if > 8
  // - Cô/Chú/Bác & Cậu/Dì default collapsed into +N chips beside Cha/Mẹ
  useEffect(() => {
    if (!tree5) return;
    const sibCount = tree5.olderSiblings.length + tree5.youngerSiblings.length;
    setV1ShowSiblings(sibCount <= 5);
    setV1ShowPaternalAU(false);
    setV1ShowMaternalAU(false);

    const totalGc = tree5.children.reduce((sum, c) => sum + c.grandchildren.length, 0);
    if (totalGc > 8) {
      const nextCollapsed: Record<string, boolean> = {};
      for (const c of tree5.children) {
        if (c.grandchildren.length > 0) {
          nextCollapsed[c.member.id] = true;
        }
      }
      setV1CollapsedChildIds(nextCollapsed);
    } else {
      setV1CollapsedChildIds({});
    }
  }, [tree5]);

  const handleToggleV1Chip = useCallback((chip: Tree5BranchChip) => {
    if (chip.kind === 'paternal_au') {
      setV1ShowPaternalAU((v) => !v);
    } else if (chip.kind === 'maternal_au') {
      setV1ShowMaternalAU((v) => !v);
    } else if (chip.kind === 'siblings') {
      setV1ShowSiblings((v) => !v);
    } else if (chip.kind === 'child_grandchildren' && chip.childMemberId) {
      const cid = chip.childMemberId;
      setV1CollapsedChildIds((prev) => ({
        ...prev,
        [cid]: !prev[cid],
      }));
    }
  }, []);

  const tree5Layout = useMemo(() => {
    if (!tree5) return null;
    return computeTree5Layout(tree5, {
      compact: v1Compact,
      showSpouses: v1ShowSpouses,
      showMaternalSide: v1ShowMaternalSide,
      showSiblings: v1ShowSiblings,
      showPaternalAuntsUncles: v1ShowPaternalAU,
      showMaternalAuntsUncles: v1ShowMaternalAU,
      collapsedChildIds: v1CollapsedChildIds,
      lineageMap,
    });
  }, [
    tree5,
    v1Compact,
    v1ShowSpouses,
    v1ShowMaternalSide,
    v1ShowSiblings,
    v1ShowPaternalAU,
    v1ShowMaternalAU,
    v1CollapsedChildIds,
    lineageMap,
  ]);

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

  const handleResetV1Standard = () => {
    v1ManualCompactRef.current = false;
    setV1Compact(isMobile);
    setV1ShowSpouses(true);
    setV1ShowMaternalSide(true);
    setV1ShowPaternalAU(false);
    setV1ShowMaternalAU(false);
    if (tree5) {
      const sibCount = tree5.olderSiblings.length + tree5.youngerSiblings.length;
      setV1ShowSiblings(sibCount <= 5);
      const totalGc = tree5.children.reduce((sum, c) => sum + c.grandchildren.length, 0);
      if (totalGc > 8) {
        const collapsed: Record<string, boolean> = {};
        for (const c of tree5.children) {
          if (c.grandchildren.length > 0) collapsed[c.member.id] = true;
        }
        setV1CollapsedChildIds(collapsed);
      } else {
        setV1CollapsedChildIds({});
      }
    }
    setSelectedV1MemberId(null);
    setControlsOpen(false);
    window.setTimeout(() => tree5CanvasRef.current?.fitToViewport(), 40);
  };

  if (!tree5 || !tree5Layout) {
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
  const siblingsCountV1 = tree5.olderSiblings.length + tree5.youngerSiblings.length;
  const paternalAuCountV1 = tree5.paternalAuntsUncles.length;
  const maternalAuCountV1 = tree5.maternalAuntsUncles.length;
  const hasMaternalBranchDataV1 = tree5Layout.stats.hasMaternalBranchData;
  const childrenWithGcV1 = tree5.children.filter((c) => c.grandchildren.length > 0);
  const totalGrandchildrenV1 = tree5Layout.stats.totalGrandchildrenCount;
  const anyGrandchildrenVisibleV1 = childrenWithGcV1.some(
    (c) => !v1CollapsedChildIds[c.member.id]
  );

  const handleToggleAllV1Grandchildren = () => {
    if (anyGrandchildrenVisibleV1) {
      const next: Record<string, boolean> = {};
      for (const c of childrenWithGcV1) {
        next[c.member.id] = true;
      }
      setV1CollapsedChildIds(next);
    } else {
      setV1CollapsedChildIds({});
    }
  };

  const compareMemberA = getMemberById(members, compareAId);
  const compareMemberB = getMemberById(members, compareBId);

  // Count non-default active options inside the "Tùy chỉnh" drawer
  const activeCustomCount =
    mode === 'v1'
      ? Number(prefs.theme === 'classic-gold') +
        Number(v1ShowPaternalAU) +
        Number(v1ShowMaternalAU)
      : Number(prefs.theme === 'classic-gold') +
        Number(prefs.orientation === 'vertical') +
        Number(prefs.patrilinealOnly) +
        Number(!prefs.showSpouses);

  /* ==================== RENDER ==================== */
  return (
    <div className="relative w-full min-w-0 max-w-full overflow-x-clip space-y-2.5 sm:space-y-3">
      {/* ==================== ZONE 1 & 2: COMPACT ORGANIZED HEADER + SINGLE-ROW PRIMARY BAR ==================== */}
      <div className="bg-white rounded-2xl border border-[#E7E2D8] shadow-xs p-2.5 sm:p-3 space-y-2">
        {/* Row 1: Mode Switcher (Phả đồ toàn họ | Cây 5 đời Nội – Ngoại) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="grid grid-cols-2 sm:inline-flex items-center rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-0.5 w-full sm:w-auto">
              <button
                type="button"
                data-testid="tree-mode-v2-btn"
                onClick={() => handleSwitchMode('v2')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'v2'
                    ? 'bg-emerald-950 text-white shadow-xs'
                    : 'text-stone-700 hover:text-stone-950'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Phả đồ toàn họ</span>
              </button>
              <button
                type="button"
                data-testid="tree-mode-v1-btn"
                onClick={() => handleSwitchMode('v1')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'v1'
                    ? 'bg-emerald-950 text-white shadow-xs'
                    : 'text-stone-700 hover:text-stone-950'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Cây 5 đời</span>
              </button>
            </div>
          </div>

          {/* Compact desktop context hint (hidden on mobile to save screen height) */}
          <p className="hidden md:block text-xs text-stone-500 truncate">
            {mode === 'v1'
              ? 'Sơ đồ 5 đời song hệ Nội – Ngoại quanh 1 cá nhân · Chạm thẻ để xem hồ sơ hoặc đổi trung tâm'
              : relationPlan
                ? `Đang xem Cây Quan Hệ: ${relationPlan.personA.fullName} ↔ ${relationPlan.personB.fullName}`
                : 'Phả đồ Vector toàn dòng họ · Mở nhánh theo nhu cầu, phân tích xưng hô & in khổ lớn'}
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
                  ? isMobile
                    ? 'Gõ tên đổi trung tâm...'
                    : `Đang xem: ${tree5.focus.fullName} — gõ tên đổi trung tâm...`
                  : isMobile
                    ? 'Tìm thành viên trên phả đồ...'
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
              {/* Desktop quick 2-way Card Style Switch (Icon tròn | Thẻ đầy đủ) */}
              <div className="hidden lg:inline-flex items-center rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-0.5 shrink-0">
                <button
                  type="button"
                  data-testid="v1-compact-toggle"
                  onClick={() => {
                    v1ManualCompactRef.current = true;
                    setV1Compact(true);
                  }}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    v1Compact
                      ? 'bg-emerald-950 text-white shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Icon tròn</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    v1ManualCompactRef.current = true;
                    setV1Compact(false);
                  }}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    !v1Compact
                      ? 'bg-emerald-950 text-white shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Thẻ đầy đủ
                </button>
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

      {/* ==================== UNIFIED FLOATING POPOVER (DESKTOP) / BOTTOM SHEET (MOBILE) ==================== */}
      {controlsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-stone-950/40 backdrop-blur-[1px] sm:fixed sm:inset-0 sm:bg-transparent sm:backdrop-blur-none sm:pointer-events-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) setControlsOpen(false);
          }}
        >
          <div className="w-full max-h-[82dvh] overflow-y-auto bg-white rounded-t-3xl border border-[#E7E2D8] shadow-xl p-4 animate-in fade-in slide-in-from-bottom-4 duration-150 sm:pointer-events-auto sm:fixed sm:top-[132px] sm:right-6 sm:w-[336px] sm:max-h-[calc(100dvh-156px)] sm:rounded-2xl sm:p-3.5 sm:shadow-2xl sm:border-[#DDD6C7]">
            {/* Drag affordance on mobile */}
            <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto mb-2.5 sm:hidden" aria-hidden="true" />

            {/* Sheet Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EFECE4]">
              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                <h3 className="text-xs font-bold text-stone-900">
                  {mode === 'v1' ? 'Tùy chỉnh Cây 5 đời (Nội – Ngoại)' : 'Tùy chỉnh Phả đồ toàn họ'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setControlsOpen(false)}
                aria-label="Đóng bảng tùy chỉnh"
                className="w-8 h-8 rounded-full hover:bg-stone-100 inline-flex items-center justify-center text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {mode === 'v1' ? (
              /* ---------- V1 CLEAN SECONDARY POPOVER (SECONDARY BRANCH FILTERS + THEME + PNG EXPORT) ---------- */
              <div className="pt-3 space-y-3 text-xs">
                {/* Section 1: Secondary Branch Visibility */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-stone-500">
                    1. Nhánh mở rộng trên sơ đồ
                  </p>
                  <div className="divide-y divide-[#F0ECE2] rounded-xl border border-[#EAE4D8] bg-[#FCFBF8] px-2.5">
                    {siblingsCountV1 > 0 && (
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="font-medium text-stone-800">
                          Anh / Chị / Em ruột ({siblingsCountV1})
                        </span>
                        <input
                          type="checkbox"
                          checked={v1ShowSiblings}
                          onChange={(e) => setV1ShowSiblings(e.target.checked)}
                          className="w-3.5 h-3.5 accent-emerald-900 rounded"
                        />
                      </label>
                    )}
                    {paternalAuCountV1 > 0 && (
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="font-medium text-stone-800">
                          Cô / Chú / Bác — Bên nội ({paternalAuCountV1})
                        </span>
                        <input
                          type="checkbox"
                          checked={v1ShowPaternalAU}
                          onChange={(e) => setV1ShowPaternalAU(e.target.checked)}
                          className="w-3.5 h-3.5 accent-emerald-900 rounded"
                        />
                      </label>
                    )}
                    {hasMaternalBranchDataV1 && maternalAuCountV1 > 0 && (
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="font-medium text-stone-800">
                          Cậu / Dì — Bên ngoại ({maternalAuCountV1})
                        </span>
                        <input
                          type="checkbox"
                          checked={v1ShowMaternalSide && v1ShowMaternalAU}
                          onChange={(e) => {
                            if (e.target.checked && !v1ShowMaternalSide) {
                              setV1ShowMaternalSide(true);
                            }
                            setV1ShowMaternalAU(e.target.checked);
                          }}
                          className="w-3.5 h-3.5 accent-emerald-900 rounded"
                        />
                      </label>
                    )}
                    {totalGrandchildrenV1 > 0 && (
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="font-medium text-stone-800">
                          Tất cả Đời Cháu ({totalGrandchildrenV1})
                        </span>
                        <input
                          type="checkbox"
                          checked={anyGrandchildrenVisibleV1}
                          onChange={handleToggleAllV1Grandchildren}
                          className="w-3.5 h-3.5 accent-emerald-900 rounded"
                        />
                      </label>
                    )}
                    {siblingsCountV1 === 0 &&
                      paternalAuCountV1 === 0 &&
                      maternalAuCountV1 === 0 &&
                      totalGrandchildrenV1 === 0 && (
                        <p className="py-2 text-[11px] text-stone-500">
                          Chưa có thêm nhánh phụ quanh thành viên này.
                        </p>
                      )}
                  </div>
                </div>

                {/* Section 2: Visual Theme */}
                <div className="space-y-2 pt-2.5 border-t border-[#EFECE4]">
                  <p className="text-[11px] font-semibold text-stone-500">
                    2. Giao diện nền phả đồ
                  </p>
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                    <button
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, theme: 'light' }))}
                      className={`h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        prefs.theme !== 'classic-gold'
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Sáng hiện đại
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, theme: 'classic-gold' }))}
                      className={`h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        prefs.theme === 'classic-gold'
                          ? 'bg-[#211A11] text-[#F5C76B] shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Cổ điển vàng đồng
                    </button>
                  </div>
                </div>

                {/* Section 3: Export Family Image, Reset & Full Clan Tree */}
                <div className="space-y-2 pt-2.5 border-t border-[#EFECE4]">
                  <p className="text-[11px] font-semibold text-stone-500">
                    3. Lưu ảnh &amp; Tiện ích
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setControlsOpen(false);
                      void tree5CanvasRef.current?.exportPng();
                    }}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Lưu ảnh Cây 5 đời (PNG gửi Zalo)</span>
                  </button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleResetV1Standard}
                      className="min-h-[36px] px-2.5 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-stone-200/60 font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mặc định</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleJumpToV2WithMember(tree5.focus.id)}
                      className="min-h-[36px] px-2.5 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] font-semibold text-emerald-950 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Phả đồ họ</span>
                    </button>
                  </div>
                </div>

                {/* Admin-only Clan Default Tree Mode Switch */}
                {canManageDefaultMode && onSaveDefaultTreeMode && (
                  <div className="space-y-2 pt-2.5 border-t border-[#EFECE4]">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Quản trị: Chế độ mở mặc định toàn họ</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                      <button
                        type="button"
                        disabled={savingDefaultMode}
                        onClick={() => void handleSaveClanDefaultMode('v2')}
                        className={`h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                          resolvedDefaultMode === 'v2'
                            ? 'bg-emerald-950 text-white shadow-2xs'
                            : 'text-stone-700 hover:bg-white'
                        }`}
                      >
                        Phả đồ toàn họ
                      </button>
                      <button
                        type="button"
                        disabled={savingDefaultMode}
                        onClick={() => void handleSaveClanDefaultMode('v1')}
                        className={`h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                          resolvedDefaultMode === 'v1'
                            ? 'bg-emerald-950 text-white shadow-2xs'
                            : 'text-stone-700 hover:bg-white'
                        }`}
                      >
                        Cây 5 đời
                      </button>
                    </div>
                    {defaultModeNotice && (
                      <p className="text-[11px] text-emerald-700 font-medium">{defaultModeNotice}</p>
                    )}
                  </div>
                )}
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

                {/* Admin-only Clan Default Tree Mode Switch */}
                {canManageDefaultMode && onSaveDefaultTreeMode && (
                  <div className="space-y-2 pt-2.5 border-t border-[#EFECE4]">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Quản trị: Chế độ mở mặc định toàn họ</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                      <button
                        type="button"
                        disabled={savingDefaultMode}
                        onClick={() => void handleSaveClanDefaultMode('v2')}
                        className={`h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                          resolvedDefaultMode === 'v2'
                            ? 'bg-emerald-950 text-white shadow-2xs'
                            : 'text-stone-700 hover:bg-white'
                        }`}
                      >
                        Phả đồ toàn họ
                      </button>
                      <button
                        type="button"
                        disabled={savingDefaultMode}
                        onClick={() => void handleSaveClanDefaultMode('v1')}
                        className={`h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                          resolvedDefaultMode === 'v1'
                            ? 'bg-emerald-950 text-white shadow-2xs'
                            : 'text-stone-700 hover:bg-white'
                        }`}
                      >
                        Cây 5 đời
                      </button>
                    </div>
                    {defaultModeNotice && (
                      <p className="text-[11px] text-emerald-700 font-medium">{defaultModeNotice}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODE V1: CÂY 5 ĐỜI NỘI – NGOẠI (VECTOR SVG SẮC NÉT) ==================== */}
      {mode === 'v1' && (
        <div className="space-y-2">
          {/* CHOICE 2A: CALM SINGLE-TONE, ZERO-OVERFLOW QUICK BAR + INTEGRATED ANCESTOR TRAIL */}
          <div className="bg-white rounded-xl border border-[#E7E2D8] px-2.5 sm:px-3 py-1.5 sm:py-2 space-y-1.5">
            {/* Row A: Minimal Core Controls — 1 unified calm color family, fits cleanly on 375px mobile! */}
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                {/* Mobile/Tablet 1-Tap Card Style Toggle (Icon tròn | Đầy đủ) */}
                <div className="inline-flex lg:hidden items-center rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] p-0.5 shrink-0">
                  <button
                    type="button"
                    data-testid="v1-mobile-compact-toggle"
                    onClick={() => {
                      v1ManualCompactRef.current = true;
                      setV1Compact(true);
                    }}
                    className={`min-h-[30px] px-2 rounded-md text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                      v1Compact
                        ? 'bg-emerald-950 text-white shadow-2xs'
                        : 'text-stone-600'
                    }`}
                  >
                    <CircleDot className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Icon tròn</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      v1ManualCompactRef.current = true;
                      setV1Compact(false);
                    }}
                    className={`min-h-[30px] px-2 rounded-md text-[11.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      !v1Compact
                        ? 'bg-emerald-950 text-white shadow-2xs'
                        : 'text-stone-600'
                    }`}
                  >
                    Thẻ đầy đủ
                  </button>
                </div>

                {/* Unified 1-Tone Core Visibility Toggles (NO competing multi-color clutter!) */}
                <button
                  type="button"
                  onClick={() => setV1ShowSpouses((v) => !v)}
                  aria-pressed={v1ShowSpouses}
                  className={`shrink-0 min-h-[32px] px-2.5 rounded-lg border text-[11.5px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    v1ShowSpouses
                      ? 'bg-emerald-950 text-white border-emerald-950'
                      : 'bg-white text-stone-600 border-[#E2DCD0] hover:bg-[#FAF8F4]'
                  }`}
                >
                  Vợ/Chồng
                </button>

                {hasMaternalBranchDataV1 && (
                  <button
                    type="button"
                    onClick={() => setV1ShowMaternalSide((v) => !v)}
                    aria-pressed={v1ShowMaternalSide}
                    title="Bật/tắt nhánh Ông Bà Ngoại & Cậu/Dì (vẫn giữ thẻ Mẹ)"
                    className={`shrink-0 min-h-[32px] px-2.5 rounded-lg border text-[11.5px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      v1ShowMaternalSide
                        ? 'bg-emerald-950 text-white border-emerald-950'
                        : 'bg-white text-stone-600 border-[#E2DCD0] hover:bg-[#FAF8F4]'
                    }`}
                  >
                    Bên ngoại
                  </button>
                )}
              </div>

              {/* Right-aligned quiet desktop export & people count */}
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                <span className="hidden md:inline text-[11px] text-stone-500 whitespace-nowrap tabular-nums">
                  {tree5Layout.stats.totalPeople} thành viên
                </span>
                <button
                  type="button"
                  onClick={() => void tree5CanvasRef.current?.exportPng()}
                  title="Lưu ảnh Cây 5 đời sắc nét (PNG) để gửi Zalo"
                  className="min-h-[32px] px-2.5 rounded-lg border border-[#E2DCD0] bg-[#FAF8F4] hover:bg-stone-200/60 text-xs font-semibold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                  <span>Lưu ảnh 5 đời</span>
                </button>
              </div>
            </div>

            {/* Row B: Integrated Navigation (← · ↑ Cha · Về gốc) + Slim Clickable Ancestor Trail */}
            {(v1Breadcrumb.length > 0 ||
              hasV1Parent ||
              v1History.length > 0 ||
              (v1HomeFocusIdRef.current && focusId !== v1HomeFocusIdRef.current)) && (
              <div className="pt-1.5 border-t border-[#F2EFE8] flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar text-[11px]">
                {/* Compact 1-tone navigation actions */}
                {v1History.length > 0 && (
                  <button
                    type="button"
                    onClick={handleGoBackV1}
                    title="Quay lại thành viên trước đó"
                    aria-label="Quay lại"
                    className="shrink-0 h-6 px-1.5 rounded-md border border-[#E2DCD0] bg-[#FAF8F4] hover:bg-stone-200/60 text-stone-700 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" aria-hidden="true" />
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
                    title="Chuyển trung tâm lên thế hệ Cha/Mẹ"
                    className="shrink-0 h-6 px-2 rounded-md border border-[#E2DCD0] bg-[#FAF8F4] hover:bg-stone-200/60 text-emerald-950 font-semibold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <ArrowUp className="w-3 h-3" aria-hidden="true" />
                    <span>Lên Cha</span>
                  </button>
                )}

                {v1HomeFocusIdRef.current && focusId !== v1HomeFocusIdRef.current && (
                  <button
                    type="button"
                    onClick={() => navigateFocusV1(v1HomeFocusIdRef.current, true)}
                    title="Quay về người trung tâm ban đầu"
                    className="shrink-0 h-6 px-2 rounded-md border border-[#E2DCD0] bg-white hover:bg-[#FAF8F4] text-stone-700 font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Home className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                    <span>Về gốc</span>
                  </button>
                )}

                {v1Breadcrumb.length > 0 && (
                  <>
                    <div className="h-3.5 w-px bg-[#E5DFD3] shrink-0 mx-0.5" aria-hidden="true" />
                    <div className="flex items-center gap-1 text-stone-500 min-w-0">
                      {v1Breadcrumb.map((anc) => (
                        <React.Fragment key={anc.id}>
                          <button
                            type="button"
                            onClick={() => navigateFocusV1(anc.id, true)}
                            className="hover:text-emerald-900 hover:underline font-medium truncate max-w-[92px] sm:max-w-[145px] cursor-pointer shrink-0"
                          >
                            {getCompactShortName(anc.fullName)}
                          </button>
                          <ChevronRight
                            className="w-3 h-3 text-stone-400 shrink-0"
                            aria-hidden="true"
                          />
                        </React.Fragment>
                      ))}
                      <span className="font-bold text-emerald-950 truncate shrink-0">
                        {tree5.focus.fullName}
                      </span>
                      {lineageMap[tree5.focus.id]?.doi && (
                        <span className="text-stone-400 font-medium shrink-0">
                          · Đời {lineageMap[tree5.focus.id].doi}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <Tree5VectorCanvas
            ref={tree5CanvasRef}
            layout={tree5Layout}
            focusMember={tree5.focus}
            lineageMap={lineageMap}
            theme={prefs.theme}
            compact={v1Compact}
            isMobile={isMobile}
            selectedMemberId={selectedV1MemberId}
            onSelectMember={setSelectedV1MemberId}
            onToggleChip={handleToggleV1Chip}
            onOpenQuickProfile={onSelectProfile}
            onSetAsFocus={(memberId) => navigateFocusV1(memberId, true)}
            onJumpToV2WithMember={handleJumpToV2WithMember}
            onCompareWithMember={(memberId) => {
              if (memberId !== focusId) {
                userManuallySwitchedModeRef.current = true;
                setMode('v2');
                setCompareBarOpen(true);
                activateRelationSubtree(focusId, memberId);
              } else if (onOpenKinshipWith) {
                onOpenKinshipWith(memberId);
              }
            }}
            onToggleTheme={() =>
              setPrefs((p) => ({
                ...p,
                theme: p.theme === 'classic-gold' ? 'light' : 'classic-gold',
              }))
            }
          />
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
