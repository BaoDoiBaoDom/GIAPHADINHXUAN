import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CircleDot,
  Crosshair,
  Download,
  GitBranch,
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
import { getChildren, getMemberById } from '../utils/genealogy';
import {
  computeDefaultHourglassExpandedAncestors,
  computeHourglassLayout,
  computeHourglassNodeToggleMaps,
  computeHourglassSpouseBranchToggleMaps,
  type HourglassChip,
  type HourglassNode,
} from '../utils/hourglassTree';
import { normalizeTextVi } from '../utils/lineage';
import { resolveV2ToV1TransferFocusId } from '../utils/focusResolver';
import {
  buildRelationSubtreePlan,
  collapseRootDownOneGeneration,
  computeAccordionToggleMaps,
  computeDefaultTreeV2RootId,
  computeSmartV2CollapsedMap,
  computeSpouseBranchToggleMaps,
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
  type TreeV2SpouseBranch,
} from '../utils/treeV2';
import {
  HourglassVectorCanvas,
  type HourglassVectorCanvasHandle,
} from './HourglassVectorCanvas';
import { MobileTreeDrilldownView } from './MobileTreeDrilldownView';
import {
  PedigreeVectorCanvas,
  type PedigreeVectorCanvasHandle,
} from './PedigreeVectorCanvas';
import { TreePrintStudioModal } from './TreePrintStudioModal';

interface PedigreeTreeViewProps {
  focusId: string;
  homeFocusId?: string;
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
  homeFocusId,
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

  // ==================== V1 (Cây 5 đời Nội – Ngoại — Unified Hourglass V2 Engine) ====================
  // Choice 2A: Mobile defaults to Icon tròn (compact=true), PC defaults to Thẻ đầy đủ (compact=false)
  const [v1Compact, setV1Compact] = useState<boolean>(() => detectIsMobileViewport());
  const v1ManualCompactRef = useRef<boolean>(false);
  const [v1ShowSpouses, setV1ShowSpouses] = useState<boolean>(true);
  const [v1ShowParents, setV1ShowParents] = useState<boolean>(true);
  // Choice 3A: Maternal side open by default & expandable infinitely up (Cụ ngoại...) + down (Cậu/Dì -> anh em họ ngoại)
  const [v1ShowMaternalSide, setV1ShowMaternalSide] = useState<boolean>(true);
  // V4 Choice 2A: Default-ON 1 tier In-Law branch (Bố ♥ Mẹ vợ/chồng) when recorded; Ông Bà & ACE vợ/chồng expand on 1-tap
  const [v1ShowInLawSide, setV1ShowInLawSide] = useState<boolean>(true);
  const [v1ShowInLawSiblings, setV1ShowInLawSiblings] = useState<boolean>(false);
  const [v1ShowSiblings, setV1ShowSiblings] = useState<boolean>(true);
  const [v1ShowPaternalAU, setV1ShowPaternalAU] = useState<boolean>(false);
  const [v1ShowMaternalAU, setV1ShowMaternalAU] = useState<boolean>(false);
  const [v1ExpandedAncestors, setV1ExpandedAncestors] = useState<Record<string, boolean>>(() =>
    computeDefaultHourglassExpandedAncestors(focusId, members)
  );
  const [v1ExpandedMap, setV1ExpandedMap] = useState<Record<string, boolean>>({});
  const [v1CollapsedMap, setV1CollapsedMap] = useState<Record<string, boolean>>({});
  const [selectedV1MemberId, setSelectedV1MemberId] = useState<string | null>(null);
  const [v1History, setV1History] = useState<string[]>([]);
  const v1HomeFocusIdRef = useRef<string>(focusId);
  const skipNextV2ResetForFocusRef = useRef<string | null>(null);
  const tree5CanvasRef = useRef<HourglassVectorCanvasHandle | null>(null);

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

  const validMemberIds = useMemo(() => new Set(members.map((m) => m.id)), [members]);

  // Keep session fallback home ID valid once real members/focus arrive
  useEffect(() => {
    if ((!v1HomeFocusIdRef.current || !validMemberIds.has(v1HomeFocusIdRef.current)) && focusId && validMemberIds.has(focusId)) {
      v1HomeFocusIdRef.current = focusId;
    }
  }, [focusId, validMemberIds]);

  const effectiveHomeFocusId = useMemo(() => {
    if (homeFocusId && validMemberIds.has(homeFocusId)) return homeFocusId;
    if (v1HomeFocusIdRef.current && validMemberIds.has(v1HomeFocusIdRef.current)) {
      return v1HomeFocusIdRef.current;
    }
    return focusId;
  }, [homeFocusId, validMemberIds, focusId]);

  const handleSwitchMode = useCallback(
    (nextMode: TreeEngineMode) => {
      userManuallySwitchedModeRef.current = true;
      if (nextMode === 'v1' && mode === 'v2') {
        const transferId = resolveV2ToV1TransferFocusId({
          focusId,
          selectedV2NodeId,
          highlightTargetId,
          v2RootId,
          validMemberIds,
        });
        if (transferId && transferId !== focusId) {
          onChangeFocus(transferId);
        }
      }
      setMode(nextMode);
      setControlsOpen(false);
      setSelectedV1MemberId(null);
    },
    [mode, focusId, selectedV2NodeId, highlightTargetId, v2RootId, validMemberIds, onChangeFocus]
  );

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
    if (skipNextV2ResetForFocusRef.current === focusId) {
      skipNextV2ResetForFocusRef.current = null;
      return;
    }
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

  // ==================== V1 DATA & UNIFIED HOURGLASS V2 LAYOUT ====================
  const focusMemberV1 = useMemo(
    () => getMemberById(members, focusId),
    [members, focusId]
  );

  // Reset per-focus expansion maps cleanly whenever Focus person changes
  useEffect(() => {
    if (!focusMemberV1) return;
    setV1ShowParents(true);
    setV1ShowInLawSide(true);
    setV1ShowInLawSiblings(false);
    setV1ExpandedAncestors(computeDefaultHourglassExpandedAncestors(focusId, members));
    setV1ExpandedMap({});
    setV1CollapsedMap({});
    setV1ShowPaternalAU(false);
    setV1ShowMaternalAU(false);
    // Siblings open if <= 5 OR if parent is multi-spouse (other wives auto-fold neatly into +N toggles!)
    const sibs = members.filter(
      (m) =>
        !m.isDeleted &&
        m.id !== focusMemberV1.id &&
        ((focusMemberV1.fatherId && m.fatherId === focusMemberV1.fatherId) ||
          (focusMemberV1.motherId && m.motherId === focusMemberV1.motherId))
    );
    const parentId = focusMemberV1.fatherId ?? focusMemberV1.motherId;
    const distinctMothers = new Set(sibs.map((s) => s.motherId).filter(Boolean));
    if (focusMemberV1.motherId) distinctMothers.add(focusMemberV1.motherId);
    const parentHasMultiSpouses = Boolean(parentId && distinctMothers.size >= 2);
    setV1ShowSiblings(sibs.length <= 5 || parentHasMultiSpouses);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  const handleToggleV1ParentsUp = useCallback(() => {
    setV1ShowParents((prev) => {
      const next = !prev;
      if (!next) {
        // Collapsing Đời trên cleanly folds ACE and collaterals so no orphan siblings float
        setV1ShowSiblings(false);
        setV1ShowPaternalAU(false);
        setV1ShowMaternalAU(false);
      } else if (focusMemberV1) {
        const sibCount = members.filter(
          (m) =>
            !m.isDeleted &&
            m.id !== focusMemberV1.id &&
            ((focusMemberV1.fatherId && m.fatherId === focusMemberV1.fatherId) ||
              (focusMemberV1.motherId && m.motherId === focusMemberV1.motherId))
        ).length;
        setV1ShowSiblings(sibCount <= 5);
      }
      return next;
    });
  }, [focusMemberV1, members]);

  const hourglassLayout = useMemo(() => {
    if (!focusMemberV1) return null;
    return computeHourglassLayout({
      focusId,
      members,
      marriages,
      lineageMap,
      compact: v1Compact,
      showSpouses: v1ShowSpouses,
      showDivorced: prefs.showDivorced,
      showParents: v1ShowParents,
      showMaternalSide: v1ShowMaternalSide,
      showInLawSide: v1ShowInLawSide,
      showInLawSiblings: v1ShowInLawSiblings,
      showSiblings: v1ShowSiblings,
      showPaternalAuntsUncles: v1ShowPaternalAU,
      showMaternalAuntsUncles: v1ShowMaternalAU,
      expandedAncestors: v1ExpandedAncestors,
      expandedMap: v1ExpandedMap,
      collapsedMap: v1CollapsedMap,
    });
  }, [
    focusMemberV1,
    focusId,
    members,
    marriages,
    lineageMap,
    v1Compact,
    v1ShowSpouses,
    prefs.showDivorced,
    v1ShowParents,
    v1ShowMaternalSide,
    v1ShowInLawSide,
    v1ShowInLawSiblings,
    v1ShowSiblings,
    v1ShowPaternalAU,
    v1ShowMaternalAU,
    v1ExpandedAncestors,
    v1ExpandedMap,
    v1CollapsedMap,
  ]);

  const handleToggleV1Chip = useCallback(
    (chip: HourglassChip) => {
      if (chip.kind === 'parents_up') {
        handleToggleV1ParentsUp();
      } else if (chip.kind === 'inlaw_side') {
        setV1ShowInLawSide((v) => {
          const next = !v;
          if (!next) setV1ShowInLawSiblings(false);
          return next;
        });
      } else if (chip.kind === 'inlaw_siblings') {
        setV1ShowInLawSiblings((v) => !v);
      } else if (chip.kind === 'paternal_au') {
        const nextOn = !chip.expanded;
        setV1ShowPaternalAU(nextOn);
        if (nextOn) {
          setV1ShowParents(true);
          if (focusMemberV1?.fatherId) {
            setV1ExpandedAncestors((prev) => ({ ...prev, [focusMemberV1.fatherId!]: true }));
          }
        }
      } else if (chip.kind === 'maternal_au') {
        const nextOn = !chip.expanded;
        setV1ShowMaternalAU(nextOn);
        if (nextOn) {
          setV1ShowParents(true);
          setV1ShowMaternalSide(true);
          if (focusMemberV1?.motherId) {
            setV1ExpandedAncestors((prev) => ({ ...prev, [focusMemberV1.motherId!]: true }));
          }
        }
      } else if (chip.kind === 'siblings') {
        const nextOpen = !chip.expanded;
        const parentKeyPrefix = `${focusMemberV1?.fatherId ?? focusMemberV1?.motherId ?? ''}::`;
        if (parentKeyPrefix.length > 2) {
          setV1ExpandedMap((prev) => {
            const next = { ...prev };
            for (const k of Object.keys(next)) {
              if (k.startsWith(parentKeyPrefix)) delete next[k];
            }
            if (nextOpen && hourglassLayout) {
              const pNode =
                hourglassLayout.nodeMap[focusMemberV1?.fatherId ?? focusMemberV1?.motherId ?? ''];
              if (pNode?.isMultiSpouseCluster) {
                for (const br of pNode.spouseBranches) {
                  next[br.branchKey] = true;
                }
              }
            }
            return next;
          });
          setV1CollapsedMap((prev) => {
            const next = { ...prev };
            for (const k of Object.keys(next)) {
              if (k.startsWith(parentKeyPrefix)) delete next[k];
            }
            return next;
          });
        }
        setV1ShowSiblings(nextOpen);
      } else if (chip.kind === 'maternal_side') {
        setV1ShowParents(true);
        setV1ShowMaternalSide(true);
        if (focusMemberV1?.motherId) {
          setV1ExpandedAncestors((prev) => ({ ...prev, [focusMemberV1.motherId!]: true }));
        }
      }
    },
    [focusMemberV1, handleToggleV1ParentsUp, hourglassLayout]
  );

  const handleToggleV1AncestorUp = useCallback(
    (ancestorId: string) => {
      setV1ExpandedAncestors((prev) => {
        const nextVal = !prev[ancestorId];
        if (!nextVal) {
          if (focusMemberV1?.fatherId === ancestorId) {
            setV1ShowPaternalAU(false);
          }
          if (focusMemberV1?.motherId === ancestorId) {
            setV1ShowMaternalAU(false);
          }
        }
        return {
          ...prev,
          [ancestorId]: nextVal,
        };
      });
    },
    [focusMemberV1]
  );

  const handleToggleV1DownNode = useCallback(
    (node: HourglassNode) => {
      const { nextExpanded, nextCollapsed } = computeHourglassNodeToggleMaps({
        node,
        expandedMap: v1ExpandedMap,
        collapsedMap: v1CollapsedMap,
      });
      setV1ExpandedMap(nextExpanded);
      setV1CollapsedMap(nextCollapsed);
    },
    [v1ExpandedMap, v1CollapsedMap]
  );

  const handleToggleV1SpouseBranch = useCallback(
    (node: HourglassNode, branch: TreeV2SpouseBranch) => {
      const { nextExpanded, nextCollapsed } = computeHourglassSpouseBranchToggleMaps({
        node,
        branch,
        expandedMap: v1ExpandedMap,
        collapsedMap: v1CollapsedMap,
      });
      setV1ExpandedMap(nextExpanded);
      setV1CollapsedMap(nextCollapsed);
    },
    [v1ExpandedMap, v1CollapsedMap]
  );

  // Clickable direct ancestor breadcrumb for V1 (up to 3 steps above focus)
  const v1Breadcrumb = useMemo(() => {
    if (!focusMemberV1) return [];
    const chain: Member[] = [];
    let cur: Member | undefined = focusMemberV1;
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
  }, [focusMemberV1, members]);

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
        showDivorced: prefs.showDivorced,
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
      prefs.showDivorced,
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

  const handleToggleSpouseBranchV2 = (
    node: TreeV2LayoutNode,
    branch: TreeV2SpouseBranch
  ) => {
    const { nextExpanded, nextCollapsed } = computeSpouseBranchToggleMaps({
      node,
      branch,
      members,
      expandedMap,
      collapsedMap,
      highlightPathIds,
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

    // Fallback if member is disconnected from focusId: re-root cleanly on member's 5-gen branch & follow them
    setRelationPlan(null);
    const nextRoot = computeDefaultTreeV2RootId(member.id, members, marriages, 2);
    const nextDepth = TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
    skipNextV2ResetForFocusRef.current = member.id;
    onChangeFocus(member.id);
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
    setV1ShowParents(true);
    setV1ShowMaternalSide(true);
    setV1ShowInLawSide(true);
    setV1ShowInLawSiblings(false);
    setV1ShowPaternalAU(false);
    setV1ShowMaternalAU(false);
    setV1ExpandedAncestors(computeDefaultHourglassExpandedAncestors(focusId, members));
    setV1ExpandedMap({});
    setV1CollapsedMap({});
    if (hourglassLayout) {
      setV1ShowSiblings(hourglassLayout.stats.siblingsCount <= 5);
    }
    setSelectedV1MemberId(null);
    setControlsOpen(false);
    window.setTimeout(() => tree5CanvasRef.current?.fitToViewport(), 40);
  };

  if (!focusMemberV1 || !hourglassLayout) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7E2D8] p-8 text-center text-stone-500">
        Chưa có dữ liệu thành viên để dựng cây gia phả.
      </div>
    );
  }

  const rootMemberV2 = getMemberById(members, v2RootId);
  const canRootGoUpV2 = Boolean(rootMemberV2?.fatherId || rootMemberV2?.motherId);
  const canRootStepDownV2 = Boolean(getNextRootDownId(v2RootId, focusId, members, marriages));
  const hasV1Parent = Boolean(focusMemberV1.fatherId || focusMemberV1.motherId);
  const siblingsCountV1 = hourglassLayout.stats.siblingsCount;
  const inLawSiblingsCountV1 = hourglassLayout.stats.inLawSiblingsCount;
  const hasInLawBranchDataV1 = hourglassLayout.stats.hasInLawBranchData;
  const paternalAuCountV1 = hourglassLayout.stats.paternalAuCount;
  const maternalAuCountV1 = hourglassLayout.stats.maternalAuCount;
  const hasMaternalBranchDataV1 = hourglassLayout.stats.hasMaternalBranchData;
  const directChildrenV1 = getChildren(focusMemberV1.id, members);
  const childrenWithGcV1 = directChildrenV1.filter((c) => getChildren(c.id, members).length > 0);
  const totalGrandchildrenV1 = hourglassLayout.stats.totalGrandchildrenCount;
  const anyGrandchildrenVisibleV1 = hourglassLayout.nodes.some(
    (n) => n.role === 'descendant' && n.tier === 2
  );

  const handleToggleAllV1Grandchildren = () => {
    const nextExpanded = { ...v1ExpandedMap };
    const nextCollapsed = { ...v1CollapsedMap };
    if (anyGrandchildrenVisibleV1) {
      for (const c of childrenWithGcV1) {
        delete nextExpanded[c.id];
        nextCollapsed[c.id] = true;
      }
    } else {
      for (const c of childrenWithGcV1) {
        delete nextCollapsed[c.id];
        nextExpanded[c.id] = true;
      }
    }
    setV1ExpandedMap(nextExpanded);
    setV1CollapsedMap(nextCollapsed);
  };

  const compareMemberA = getMemberById(members, compareAId);
  const compareMemberB = getMemberById(members, compareBId);

  // Count non-default active options inside the "Tùy chỉnh" drawer
  const activeCustomCount =
    mode === 'v1'
      ? Number(prefs.theme === 'classic-gold') +
        Number(!v1ShowSpouses) +
        Number(prefs.showDivorced) +
        Number(hasV1Parent && !v1ShowParents) +
        Number(hasMaternalBranchDataV1 && !v1ShowMaternalSide) +
        Number(hasInLawBranchDataV1 && !v1ShowInLawSide) +
        Number(v1ShowInLawSiblings) +
        Number(v1ShowPaternalAU) +
        Number(v1ShowMaternalAU)
      : Number(prefs.theme === 'classic-gold') +
        Number(prefs.orientation === 'vertical') +
        Number(prefs.patrilinealOnly) +
        Number(!prefs.showSpouses) +
        Number(prefs.showDivorced);

  /* ==================== RENDER ==================== */
  return (
    <div className="relative flex-1 w-full min-w-0 max-w-full overflow-x-clip flex flex-col gap-1.5 sm:gap-2">
      {/* ==================== ULTRA-SLIM UNIFIED SINGLE-ROW HEADER BAR (DESKTOP) / COMPACT 2-ROW (MOBILE) ==================== */}
      <div className="shrink-0 bg-white rounded-xl sm:rounded-2xl border border-[#E7E2D8] shadow-xs p-1.5 sm:px-2.5 sm:py-1.5 flex flex-col lg:flex-row lg:items-center gap-1.5 sm:gap-2">
        {/* Mode Switcher (Phả đồ toàn họ | Cây 5 đời) */}
        <div className="grid grid-cols-2 sm:inline-flex items-center rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-0.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            data-testid="tree-mode-v2-btn"
            onClick={() => handleSwitchMode('v2')}
            className={`min-h-[32px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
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
            className={`min-h-[32px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'v1'
                ? 'bg-emerald-950 text-white shadow-xs'
                : 'text-stone-700 hover:text-stone-950'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Cây 5 đời</span>
          </button>
        </div>

        {/* Search Picker + Minimal Contextual Actions + Partitioned Controls Trigger */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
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
                    : `Đang xem: ${focusMemberV1.fullName} — gõ tên đổi trung tâm...`
                  : isMobile
                    ? 'Tìm thành viên trên phả đồ...'
                    : `Trung tâm: ${focusMemberV1.fullName} — tìm & tô sáng trên phả đồ...`
              }
              aria-label="Tìm thành viên trên cây gia phả"
              className="w-full min-h-[34px] sm:min-h-[36px] pl-9 pr-8 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] text-xs sm:text-sm text-stone-900 placeholder:text-stone-500 focus:bg-white focus:border-emerald-800 focus:outline-none transition-colors"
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

          {/* Primary Contextual Quick Action */}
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
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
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
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
                className={`shrink-0 min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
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
                className={`hidden lg:inline-flex shrink-0 min-h-[36px] px-3 rounded-xl border text-xs font-semibold items-center gap-1.5 cursor-pointer transition-colors ${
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
                className="hidden lg:inline-flex shrink-0 min-h-[36px] px-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 text-white text-xs font-semibold items-center gap-1.5 shadow-xs cursor-pointer"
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
            className={`shrink-0 min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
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
      </div>

      {/* Inline 2-Person Relation Analyzer Bar (V2/V3 Mode) */}
      {mode === 'v2' && compareBarOpen && (
        <div className="shrink-0 bg-white rounded-xl sm:rounded-2xl border border-[#E7E2D8] shadow-xs p-2 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr_auto] gap-2 items-center">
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

      {/* ==================== UNIFIED FLOATING POPOVER (DESKTOP) / BOTTOM SHEET (MOBILE) ==================== */}
      {controlsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-stone-950/40 backdrop-blur-[1px] sm:fixed sm:inset-0 sm:bg-transparent sm:backdrop-blur-none sm:pointer-events-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) setControlsOpen(false);
          }}
        >
          <div className="w-full max-h-[82dvh] overflow-y-auto bg-white rounded-t-3xl border border-[#E7E2D8] shadow-xl p-4 animate-in fade-in slide-in-from-bottom-4 duration-150 sm:pointer-events-auto sm:fixed sm:top-[112px] sm:right-5 sm:w-[336px] sm:max-h-[calc(100dvh-132px)] sm:rounded-2xl sm:p-3.5 sm:shadow-2xl sm:border-[#DDD6C7]">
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
              /* ---------- V1 ORGANIZED SETTINGS POPOVER (ALL DISPLAY & BRANCH TOGGLES IN ONE CALM PLACE) ---------- */
              <div className="pt-3 space-y-3 text-xs">
                {/* Section 1: Card Style & Core Displays (Vợ/Chồng, Bên ngoại, Branches) */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-stone-500">
                    1. Hiển thị &amp; Nhánh trên sơ đồ
                  </p>

                  {/* 2-way Card Style Switch */}
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
                    <button
                      type="button"
                      data-testid="v1-drawer-compact-circle"
                      onClick={() => {
                        v1ManualCompactRef.current = true;
                        setV1Compact(true);
                      }}
                      className={`h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        v1Compact
                          ? 'bg-emerald-950 text-white shadow-2xs'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      Icon tròn gọn
                    </button>
                    <button
                      type="button"
                      data-testid="v1-drawer-compact-full"
                      onClick={() => {
                        v1ManualCompactRef.current = true;
                        setV1Compact(false);
                      }}
                      className={`h-7 px-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        !v1Compact
                          ? 'bg-emerald-950 text-white shadow-2xs'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      Thẻ đầy đủ
                    </button>
                  </div>

                  <div className="divide-y divide-[#F0ECE2] rounded-xl border border-[#EAE4D8] bg-[#FCFBF8] px-2.5">
                    <label className="flex items-center justify-between py-2 cursor-pointer">
                      <span className="font-medium text-stone-800">Hiện Vợ / Chồng (Dâu · Rể)</span>
                      <input
                        type="checkbox"
                        checked={v1ShowSpouses}
                        onChange={(e) => setV1ShowSpouses(e.target.checked)}
                        className="w-3.5 h-3.5 accent-emerald-900 rounded"
                      />
                    </label>
                    {v1ShowSpouses && (
                      <label className="flex items-center justify-between py-2 cursor-pointer gap-2">
                        <span className="font-medium text-stone-700 leading-tight">
                          Hiện hôn nhân cũ (đã ly hôn)
                        </span>
                        <input
                          type="checkbox"
                          data-testid="v1-show-divorced-toggle"
                          checked={prefs.showDivorced}
                          onChange={(e) =>
                            setPrefs((p) => ({ ...p, showDivorced: e.target.checked }))
                          }
                          className="w-3.5 h-3.5 accent-emerald-900 rounded shrink-0"
                        />
                      </label>
                    )}
                    {hasV1Parent && (
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="font-medium text-stone-800">Hiện Đời trên (Cha Mẹ &amp; Ông Bà)</span>
                        <input
                          type="checkbox"
                          checked={v1ShowParents}
                          onChange={() => handleToggleV1ParentsUp()}
                          className="w-3.5 h-3.5 accent-emerald-900 rounded"
                        />
                      </label>
                    )}
                    {hasMaternalBranchDataV1 && (
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="font-medium text-stone-800">Hiện Bên ngoại (Ông Bà ngoại)</span>
                        <input
                          type="checkbox"
                          checked={v1ShowParents && v1ShowMaternalSide}
                          onChange={(e) => {
                            if (e.target.checked) setV1ShowParents(true);
                            setV1ShowMaternalSide(e.target.checked);
                          }}
                          className="w-3.5 h-3.5 accent-emerald-900 rounded"
                        />
                      </label>
                    )}
                    {hasInLawBranchDataV1 && (
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="font-medium text-stone-800">
                          Hiện Bên {hourglassLayout.stats.inLawLabel?.toLowerCase() ?? 'nhà vợ/chồng'}
                        </span>
                        <input
                          type="checkbox"
                          data-testid="v1-show-inlaw-toggle"
                          checked={v1ShowInLawSide}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setV1ShowInLawSide(checked);
                            if (!checked) setV1ShowInLawSiblings(false);
                          }}
                          className="w-3.5 h-3.5 accent-rose-700 rounded"
                        />
                      </label>
                    )}
                    {hasInLawBranchDataV1 && inLawSiblingsCountV1 > 0 && (
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="font-medium text-stone-800">
                          Anh / Chị / Em {hourglassLayout.stats.inLawLabel === 'Nhà chồng' ? 'chồng' : 'vợ'} ({inLawSiblingsCountV1})
                        </span>
                        <input
                          type="checkbox"
                          data-testid="v1-show-inlaw-siblings-toggle"
                          checked={v1ShowInLawSide && v1ShowInLawSiblings}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            if (checked) setV1ShowInLawSide(true);
                            setV1ShowInLawSiblings(checked);
                          }}
                          className="w-3.5 h-3.5 accent-rose-700 rounded"
                        />
                      </label>
                    )}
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
                          checked={v1ShowParents && v1ShowPaternalAU}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setV1ShowPaternalAU(checked);
                            if (checked) {
                              setV1ShowParents(true);
                              if (focusMemberV1.fatherId) {
                                setV1ExpandedAncestors((prev) => ({
                                  ...prev,
                                  [focusMemberV1.fatherId!]: true,
                                }));
                              }
                            }
                          }}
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
                          checked={v1ShowParents && v1ShowMaternalSide && v1ShowMaternalAU}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setV1ShowMaternalAU(checked);
                            if (checked) {
                              setV1ShowParents(true);
                              setV1ShowMaternalSide(true);
                              if (focusMemberV1.motherId) {
                                setV1ExpandedAncestors((prev) => ({
                                  ...prev,
                                  [focusMemberV1.motherId!]: true,
                                }));
                              }
                            }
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
                      onClick={() => handleJumpToV2WithMember(focusMemberV1.id)}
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
                    {prefs.showSpouses && (
                      <label className="flex items-center justify-between py-2 cursor-pointer gap-2">
                        <span className="font-medium text-stone-700 leading-tight">
                          Hiện hôn nhân cũ (đã ly hôn)
                        </span>
                        <input
                          type="checkbox"
                          data-testid="v2-show-divorced-toggle"
                          checked={prefs.showDivorced}
                          onChange={(e) =>
                            setPrefs((p) => ({ ...p, showDivorced: e.target.checked }))
                          }
                          className="w-3.5 h-3.5 accent-emerald-900 rounded shrink-0"
                        />
                      </label>
                    )}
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

      {/* ==================== MODE V1: CÂY 5 ĐỜI NỘI – NGOẠI (UNIFIED HOURGLASS V2 ENGINE) ==================== */}
      {mode === 'v1' && (
        <HourglassVectorCanvas
          ref={tree5CanvasRef}
          layout={hourglassLayout}
          focusMember={focusMemberV1}
          members={members}
          lineageMap={lineageMap}
          theme={prefs.theme}
          compact={v1Compact}
          showSpouses={v1ShowSpouses}
          isMobile={isMobile}
          selectedMemberId={selectedV1MemberId}
          onSelectMember={setSelectedV1MemberId}
          onToggleChip={handleToggleV1Chip}
          onToggleAncestorUp={handleToggleV1AncestorUp}
          onToggleParentsUp={handleToggleV1ParentsUp}
          onToggleDownNode={handleToggleV1DownNode}
          onToggleSpouseBranch={handleToggleV1SpouseBranch}
          onOpenQuickProfile={onSelectProfile}
          onSetAsFocus={(memberId) => navigateFocusV1(memberId, true)}
          onJumpToV2WithMember={handleJumpToV2WithMember}
          onToggleTheme={() =>
            setPrefs((p) => ({
              ...p,
              theme: p.theme === 'classic-gold' ? 'light' : 'classic-gold',
            }))
          }
          onToggleCompact={() => {
            v1ManualCompactRef.current = true;
            setV1Compact((v) => !v);
          }}
          canGoUpParent={hasV1Parent}
          onGoUpParent={() => {
            const pid = focusMemberV1.fatherId ?? focusMemberV1.motherId;
            if (pid) navigateFocusV1(pid, true);
          }}
          canGoBack={v1History.length > 0}
          onGoBack={handleGoBackV1}
          canGoHome={Boolean(effectiveHomeFocusId && focusId !== effectiveHomeFocusId)}
          onGoHome={() => {
            if (effectiveHomeFocusId) {
              navigateFocusV1(effectiveHomeFocusId, true);
            }
          }}
          breadcrumb={v1Breadcrumb.map((anc) => ({
            id: anc.id,
            shortName: getCompactShortName(anc.fullName),
          }))}
          focusDoi={
            lineageMap[focusMemberV1.id]?.isBloodDinhXuan
              ? lineageMap[focusMemberV1.id]?.doi
              : lineageMap[focusMemberV1.id]?.isMaternalDinhXuan
                ? lineageMap[focusMemberV1.id]?.maternalDoi
                : lineageMap[focusMemberV1.id]?.doi ?? null
          }
        />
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
            onToggleSpouseBranch={handleToggleSpouseBranchV2}
            onOpenQuickProfile={onSelectProfile}
            onSetAsFocus={(memberId) => {
              setRelationPlan(null);
              onChangeFocus(memberId);
            }}
            onSetAsRoot={(memberId) => {
              setRelationPlan(null);
              skipNextV2ResetForFocusRef.current = memberId;
              onChangeFocus(memberId);
              setV2RootId(memberId);
              setHighlightTargetId(memberId);
              setSelectedV2NodeId(memberId);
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
            onToggleCompact={() => {
              const nextCompact = !effectiveV2Compact;
              setV2MobileAutoCompact(false);
              setPrefs((p) => ({ ...p, compact: nextCompact }));
            }}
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
