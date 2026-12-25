import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Columns2,
  Crosshair,
  GitBranch,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Rows2,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import { buildTree5, getMemberById } from '../utils/genealogy';
import { normalizeTextVi } from '../utils/lineage';
import {
  computeDefaultTreeV2RootId,
  computeSmartV2CollapsedMap,
  computeTreeV1AutoBudget,
  computeTreeV1ExtraGen,
  computeTreeV2Layout,
  expandOneMoreLevelMap,
  findBloodPathFromRoot,
  findClanFounderId,
  loadTreeV2Prefs,
  saveTreeV2Prefs,
  TREE_V2_CFG,
  type TreeV1DisplayMode,
  type TreeV2LayoutNode,
  type TreeV2Prefs,
} from '../utils/treeV2';
import { MemberAvatar } from './MemberAvatar';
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

  // ==================== V2 (Phả đồ toàn họ — Nâng cao) ====================
  const [prefs, setPrefs] = useState<TreeV2Prefs>(() => loadTreeV2Prefs());
  const [v2SmartAutoCollapse, setV2SmartAutoCollapse] = useState<boolean>(() =>
    detectIsMobileViewport()
  );
  const [v2MobileAutoCompact, setV2MobileAutoCompact] = useState<boolean>(() =>
    detectIsMobileViewport()
  );
  const [v2RootId, setV2RootId] = useState<string>(() =>
    computeDefaultTreeV2RootId(focusId, members, marriages, 2)
  );
  const [v2MaxDepth, setV2MaxDepth] = useState<number>(() =>
    detectIsMobileViewport() ? 2 : TREE_V2_CFG.DEFAULT_DEPTH_NORMAL
  );
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [highlightTargetId, setHighlightTargetId] = useState<string | null>(null);
  const [selectedV2NodeId, setSelectedV2NodeId] = useState<string | null>(null);
  const [showMinimap, setShowMinimap] = useState<boolean>(() => !detectIsMobileViewport());
  const [showPrintStudio, setShowPrintStudio] = useState<boolean>(false);

  // Viewport transform state (pan & zoom) for V2
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 24, y: 20 });
  const [viewportSize, setViewportSize] = useState({ w: 960, h: 560 });
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
    moved: false,
  });

  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    midX: number;
    midY: number;
    origPanX: number;
    origPanY: number;
  }>({
    active: false,
    startDist: 0,
    startZoom: 1,
    midX: 0,
    midY: 0,
    origPanX: 0,
    origPanY: 0,
  });

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const v2InitializedSmartRef = useRef<boolean>(false);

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

  // Keep V2 root synced when focusId changes externally
  useEffect(() => {
    const nextRoot = computeDefaultTreeV2RootId(focusId, members, marriages, 2);
    setV2RootId(nextRoot);
    setHighlightTargetId(focusId);
    setExpandedMap({});
    const targetDepth = isMobile ? 3 : TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
    setV2MaxDepth(targetDepth);
    if (v2SmartAutoCollapse) {
      const path = findBloodPathFromRoot(nextRoot, focusId, members);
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

  // Measure V2 viewport container size
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [mode]);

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

  // ==================== V2 DATA & SMART AUTO-COLLAPSE ====================
  const highlightPathIds = useMemo(() => {
    if (!highlightTargetId) return [];
    return findBloodPathFromRoot(v2RootId, highlightTargetId, members);
  }, [v2RootId, highlightTargetId, members]);

  // On mobile, effective compact defaults to true when auto-compact is enabled (user can override anytime)
  const effectiveV2Compact = prefs.compact || (isMobile && v2MobileAutoCompact);

  // Automatically apply smart mobile collapse when first switching into V2 on mobile
  const applySmartV2Collapse = useCallback(
    (rootIdToUse: string, depthToUse: number, focusTarget?: string | null) => {
      const path = focusTarget ? findBloodPathFromRoot(rootIdToUse, focusTarget, members) : [];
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

  useEffect(() => {
    if (mode === 'v2' && isMobile && v2SmartAutoCollapse && !v2InitializedSmartRef.current) {
      v2InitializedSmartRef.current = true;
      const mobileDepth = v2RootId === clanFounderId ? 2 : 3;
      setV2MaxDepth(mobileDepth);
      applySmartV2Collapse(v2RootId, mobileDepth, highlightTargetId || focusId);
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

  // Search suggestions (used by the unified smart member search bar)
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

  const centerOnV2Node = useCallback(
    (node: TreeV2LayoutNode | undefined, targetZoom?: number) => {
      if (!node) return;
      const z = targetZoom ?? zoom;
      const cx = node.x + node.boxW / 2;
      const cy = node.y + node.boxH / 2;
      setPan({
        x: Math.round(viewportSize.w / 2 - cx * z),
        y: Math.round(viewportSize.h / 2 - cy * z),
      });
    },
    [viewportSize.w, viewportSize.h, zoom]
  );

  const fitV2ToViewport = useCallback(() => {
    if (!v2Layout.width || !v2Layout.height) return;
    const pad = isMobile ? 20 : 36;
    const fitW = (viewportSize.w - pad) / v2Layout.width;
    const fitH = (viewportSize.h - pad) / v2Layout.height;
    const nextZoom = Math.max(
      TREE_V2_CFG.MIN_ZOOM,
      Math.min(1.05, Number(Math.min(fitW, fitH).toFixed(2)))
    );
    const scaledW = v2Layout.width * nextZoom;
    const scaledH = v2Layout.height * nextZoom;
    setZoom(nextZoom);
    setPan({
      x: Math.round((viewportSize.w - scaledW) / 2),
      y: Math.max(14, Math.round((viewportSize.h - scaledH) / 2)),
    });
  }, [v2Layout.width, v2Layout.height, viewportSize.w, viewportSize.h, isMobile]);

  // Auto-fit when switching to V2 or changing root / orientation
  useEffect(() => {
    if (mode !== 'v2') return;
    const timer = window.setTimeout(() => {
      fitV2ToViewport();
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, v2RootId, prefs.orientation, effectiveV2Compact]);

  // Zoom around viewport center
  const adjustV2Zoom = useCallback(
    (delta: number) => {
      setZoom((prev) => {
        const next = Math.max(
          TREE_V2_CFG.MIN_ZOOM,
          Math.min(TREE_V2_CFG.MAX_ZOOM, Number((prev + delta).toFixed(2)))
        );
        if (next === prev) return prev;
        const cx = viewportSize.w / 2;
        const cy = viewportSize.h / 2;
        setPan((p) => ({
          x: Math.round(cx - ((cx - p.x) / prev) * next),
          y: Math.round(cy - ((cy - p.y) / prev) * next),
        }));
        return next;
      });
    },
    [viewportSize.w, viewportSize.h]
  );

  // Pointer drag & pinch-to-zoom handlers for V2 canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, select, a, [data-treev2-interactive="true"]')) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values()) as Array<{ x: number; y: number }>;
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = e.currentTarget.getBoundingClientRect();
      pinchRef.current = {
        active: true,
        startDist: Math.max(1, dist),
        startZoom: zoom,
        midX: (pts[0].x + pts[1].x) / 2 - rect.left,
        midY: (pts[0].y + pts[1].y) / 2 - rect.top,
        origPanX: pan.x,
        origPanY: pan.y,
      };
      dragRef.current.active = false;
      setIsDragging(false);
      return;
    }

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pinchRef.current.active && activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values()) as Array<{ x: number; y: number }>;
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const scaleRatio = dist / pinchRef.current.startDist;
      const nextZoom = Math.max(
        TREE_V2_CFG.MIN_ZOOM,
        Math.min(TREE_V2_CFG.MAX_ZOOM, Number((pinchRef.current.startZoom * scaleRatio).toFixed(2)))
      );
      const { midX, midY, startZoom, origPanX, origPanY } = pinchRef.current;
      setZoom(nextZoom);
      setPan({
        x: Math.round(midX - ((midX - origPanX) / startZoom) * nextZoom),
        y: Math.round(midY - ((midY - origPanY) / startZoom) * nextZoom),
      });
      return;
    }

    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
    }
    setPan({
      x: Math.round(dragRef.current.origPanX + dx),
      y: Math.round(dragRef.current.origPanY + dy),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current.active = false;
    }
    if (dragRef.current.pointerId === e.pointerId) {
      dragRef.current.active = false;
      setIsDragging(false);
    }
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      adjustV2Zoom(e.deltaY < 0 ? 0.1 : -0.1);
    }
  };

  const handleToggleCollapseNode = (node: TreeV2LayoutNode) => {
    if (node.hiddenChildrenCount > 0 && !node.hiddenByPatrilineal) {
      setExpandedMap((prev) => ({ ...prev, [node.id]: true }));
      setCollapsedMap((prev) => {
        const next = { ...prev };
        delete next[node.id];
        return next;
      });
    } else if (node.totalChildrenCount > 0) {
      setCollapsedMap((prev) => ({ ...prev, [node.id]: true }));
      setExpandedMap((prev) => {
        const next = { ...prev };
        delete next[node.id];
        return next;
      });
    }
  };

  const handlePickSearchMember = (member: Member) => {
    setMemberSearch('');
    setShowSearchDropdown(false);
    if (mode === 'v1') {
      navigateFocusV1(member.id, true);
      return;
    }
    // V2 search highlight & jump
    setHighlightTargetId(member.id);
    setSelectedV2NodeId(member.id);

    const path = findBloodPathFromRoot(v2RootId, member.id, members);
    if (path.length > 0) {
      const nextExp = { ...expandedMap };
      const nextCol = { ...collapsedMap };
      for (const pid of path) {
        nextExp[pid] = true;
        delete nextCol[pid];
      }
      setExpandedMap(nextExp);
      setCollapsedMap(nextCol);
      if (path.length - 1 > v2MaxDepth) {
        setV2MaxDepth(Math.min(12, path.length));
      }
      window.setTimeout(() => {
        const node = v2Layout.nodeById[member.id];
        if (node) centerOnV2Node(node);
      }, 90);
    } else {
      const nextRoot = computeDefaultTreeV2RootId(member.id, members, marriages, 2);
      const nextDepth = isMobile ? 3 : TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
      setV2RootId(nextRoot);
      setV2MaxDepth(nextDepth);
      if (v2SmartAutoCollapse) {
        applySmartV2Collapse(nextRoot, nextDepth, member.id);
      } else {
        setExpandedMap({});
        setCollapsedMap({});
      }
    }
  };

  const handleRootUpOneLevel = () => {
    const cur = getMemberById(members, v2RootId);
    if (!cur) return;
    const parentId = cur.fatherId || cur.motherId;
    if (!parentId) return;
    setV2RootId(parentId);
    if (v2SmartAutoCollapse) {
      applySmartV2Collapse(parentId, v2MaxDepth, highlightTargetId || focusId);
    } else {
      setExpandedMap({});
      setCollapsedMap({});
    }
  };

  const handleRootFromFounder = () => {
    if (!clanFounderId) return;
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
    const nextRoot = computeDefaultTreeV2RootId(focusId, members, marriages, 2);
    const depth = isMobile ? 3 : TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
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

  const handleExpandOneMore = () => {
    const { nextExpanded, nextCollapsed, addedCount } = expandOneMoreLevelMap(
      v2Layout,
      expandedMap,
      collapsedMap
    );
    if (addedCount > 0) {
      setExpandedMap(nextExpanded);
      setCollapsedMap(nextCollapsed);
    } else if (v2MaxDepth < 12) {
      setV2MaxDepth((d) => Math.min(12, d + 1));
    }
  };

  const handleToggleV2SmartCollapse = (nextEnabled: boolean) => {
    setV2SmartAutoCollapse(nextEnabled);
    if (nextEnabled) {
      const depth = isMobile ? (v2RootId === clanFounderId ? 2 : 3) : v2MaxDepth;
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
  const selectedV2Node = selectedV2NodeId ? v2Layout.nodeById[selectedV2NodeId] : null;
  const hasV1Parent = Boolean(tree5.father || tree5.mother);

  // Count non-default active options to show a subtle badge on the "Tùy chỉnh" button
  const activeCustomCount =
    mode === 'v1'
      ? Number(v1DisplayMode !== 'auto') +
        Number(!v1AutoCollapse) +
        Number(!v1ShowSpouses) +
        Number(v1Expand7Gen)
      : Number(prefs.orientation === 'horizontal') +
        Number(prefs.patrilinealOnly) +
        Number(!prefs.showSpouses) +
        Number(v2SmartAutoCollapse);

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

  /* ==================== V2 NODE CARD RENDERER ==================== */
  const renderV2NodeCard = (node: TreeV2LayoutNode) => {
    const m = node.member;
    const lin = lineageMap[m.id];
    const isFocus = m.id === focusId;
    const isSelected = selectedV2NodeId === m.id;
    const isDeceased = !m.isLiving;
    const life = m.birthYear
      ? isDeceased
        ? `${m.birthYear}–${m.deathYear ?? '?'}`
        : `SN ${m.birthYear}`
      : '';

    const canToggle = node.totalChildrenCount > 0 && !node.hiddenByPatrilineal;
    const isCollapsed = node.hiddenChildrenCount > 0 && !node.hiddenByPatrilineal;

    const cardBorder = node.isHighlighted
      ? 'border-amber-500 ring-2 ring-amber-400/35 bg-amber-50/70'
      : isSelected
        ? 'border-emerald-800 ring-2 ring-emerald-700/25 bg-emerald-50/50'
        : isFocus
          ? 'border-emerald-900 bg-emerald-950 text-white'
          : isDeceased
            ? 'border-stone-300 bg-[#FAF8F4] text-stone-800'
            : 'border-[#E7E2D8] bg-white text-stone-900 hover:border-emerald-700/60';

    if (effectiveV2Compact) {
      const circleBorder = node.isHighlighted
        ? 'border-amber-500 ring-2 ring-amber-400/35'
        : isSelected
          ? 'border-emerald-800 ring-2 ring-emerald-700/30'
          : isFocus
            ? 'border-emerald-900 ring-2 ring-emerald-900/25'
            : m.gender === 'female'
              ? 'border-rose-300'
              : 'border-emerald-300';

      return (
        <div
          key={node.id}
          style={{
            position: 'absolute',
            left: node.x,
            top: node.y,
            width: node.boxW,
            height: node.boxH,
          }}
          className="select-none"
        >
          <div className="flex items-start" style={{ gap: node.coupleGap }}>
            <div
              data-treev2-interactive="true"
              data-compact-circle="true"
              onClick={() => setSelectedV2NodeId(m.id)}
              onDoubleClick={() => onSelectProfile(m.id)}
              style={{ width: node.primaryW, height: node.primaryH }}
              className="relative flex flex-col items-center justify-start pt-0.5 cursor-pointer group"
              title={`${m.fullName}${lin?.doi ? ` — Đời ${lin.doi}` : ''}${life ? ` (${life})` : ''}`}
            >
              <div
                className={`w-11 h-11 rounded-full border-2 overflow-hidden bg-white shadow-xs flex items-center justify-center transition-transform group-hover:scale-105 ${circleBorder}`}
              >
                {m.photoUrl ? (
                  <img
                    src={m.photoUrl}
                    alt={m.fullName}
                    className={`w-full h-full object-cover ${isDeceased ? 'grayscale-[35%]' : ''}`}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span
                    className={`text-[11px] font-bold ${
                      isFocus
                        ? 'text-emerald-900'
                        : m.gender === 'female'
                          ? 'text-rose-700'
                          : 'text-emerald-900'
                    }`}
                  >
                    {getCompactInitials(m.fullName)}
                  </span>
                )}
              </div>
              {lin?.doi && (
                <span className="absolute top-0 right-1 px-1 py-0.2 rounded-full bg-white/95 border border-[#E7E2D8] text-[8.5px] font-bold text-stone-700 leading-tight shadow-xs">
                  Đ{lin.doi}
                </span>
              )}
              <p
                className={`mt-1 text-[10px] font-bold leading-tight text-center line-clamp-2 w-full px-0.5 rounded ${
                  isFocus
                    ? 'bg-emerald-950 text-white py-0.5'
                    : node.isHighlighted
                      ? 'bg-amber-100 text-amber-950 py-0.5'
                      : 'text-stone-900'
                }`}
              >
                {getCompactShortName(m.fullName)}
              </p>

              {canToggle && (
                <button
                  type="button"
                  data-treev2-interactive="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleCollapseNode(node);
                  }}
                  title={
                    isCollapsed
                      ? `Mở ${node.hiddenChildrenCount} con của ${m.fullName}`
                      : `Thu gọn nhánh con của ${m.fullName}`
                  }
                  className={`absolute ${
                    prefs.orientation === 'vertical'
                      ? '-bottom-2.5 left-1/2 -translate-x-1/2'
                      : 'top-1/2 -right-2.5 -translate-y-1/2'
                  } z-10 min-w-[22px] h-[22px] px-1.5 rounded-full border text-[10px] font-bold flex items-center justify-center shadow-sm cursor-pointer transition-colors ${
                    isCollapsed
                      ? 'bg-amber-500 border-amber-600 text-white hover:bg-amber-600'
                      : 'bg-white border-stone-300 text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {isCollapsed ? `+${node.hiddenChildrenCount}` : '−'}
                </button>
              )}
            </div>

            {prefs.showSpouses && node.allSpouses.length > 0 && (
              <div className="flex flex-col gap-1 justify-center pt-1.5">
                {node.allSpouses.slice(0, 2).map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    data-treev2-interactive="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectProfile(sp.id);
                    }}
                    style={{ width: node.spouseW, height: node.spouseH }}
                    className="flex flex-col items-center justify-center cursor-pointer group"
                    title={`Phối ngẫu: ${sp.fullName}`}
                  >
                    <div className="w-8 h-8 rounded-full border-2 border-amber-300 overflow-hidden bg-amber-50 flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                      {sp.photoUrl ? (
                        <img
                          src={sp.photoUrl}
                          alt={sp.fullName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="text-[9px] font-bold text-amber-900">
                          {getCompactInitials(sp.fullName)}
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 text-[9px] font-semibold text-amber-950 truncate w-full text-center leading-tight">
                      {getCompactShortName(sp.fullName)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        key={node.id}
        style={{
          position: 'absolute',
          left: node.x,
          top: node.y,
          width: node.boxW,
          height: node.boxH,
        }}
        className="select-none"
      >
        <div className="flex items-start" style={{ gap: node.coupleGap }}>
          <div
            data-treev2-interactive="true"
            onClick={() => setSelectedV2NodeId(m.id)}
            onDoubleClick={() => onSelectProfile(m.id)}
            style={{ width: node.primaryW, height: node.primaryH }}
            className={`relative rounded-xl border px-2.5 py-2 shadow-xs transition-all cursor-pointer flex items-center gap-2 ${cardBorder}`}
          >
            <MemberAvatar member={m} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wide truncate ${
                    isFocus && !node.isHighlighted ? 'text-emerald-200' : 'text-stone-500'
                  }`}
                >
                  {lin?.doi ? `Đời ${lin.doi}` : m.gender === 'female' ? 'Nữ' : 'Nam'}
                </span>
                {isFocus && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-stone-950 shrink-0">
                    Đang xem
                  </span>
                )}
              </div>
              <p className="font-semibold text-xs leading-tight truncate mt-0.5">{m.fullName}</p>
              <p
                className={`text-[10px] truncate mt-0.5 ${
                  isFocus && !node.isHighlighted ? 'text-emerald-200/85' : 'text-stone-500'
                }`}
              >
                {life || m.id}
              </p>
            </div>

            {canToggle && (
              <button
                type="button"
                data-treev2-interactive="true"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleCollapseNode(node);
                }}
                title={
                  isCollapsed
                    ? `Mở ${node.hiddenChildrenCount} con của ${m.fullName}`
                    : `Thu gọn nhánh con của ${m.fullName}`
                }
                className={`absolute ${
                  prefs.orientation === 'vertical'
                    ? '-bottom-3 left-1/2 -translate-x-1/2'
                    : 'top-1/2 -right-3 -translate-y-1/2'
                } z-10 min-w-[24px] h-[22px] px-1.5 rounded-full border text-[10px] font-bold flex items-center justify-center shadow-sm cursor-pointer transition-colors ${
                  isCollapsed
                    ? 'bg-amber-500 border-amber-600 text-white hover:bg-amber-600'
                    : 'bg-white border-stone-300 text-stone-600 hover:bg-stone-100'
                }`}
              >
                {isCollapsed ? `+${node.hiddenChildrenCount}` : '−'}
              </button>
            )}
          </div>

          {prefs.showSpouses && node.allSpouses.length > 0 && (
            <div className="flex flex-col gap-1 justify-center">
              {node.allSpouses.slice(0, 2).map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  data-treev2-interactive="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectProfile(sp.id);
                  }}
                  style={{ width: node.spouseW, height: node.spouseH }}
                  className="rounded-xl border border-amber-200 bg-amber-50/75 hover:border-amber-400 px-2 py-1.5 text-left flex items-center gap-2 transition-colors cursor-pointer"
                  title={`Xem hồ sơ phối ngẫu: ${sp.fullName}`}
                >
                  <MemberAvatar member={sp} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-amber-800 truncate">
                      {sp.gender === 'female' ? 'Vợ' : 'Chồng'}
                    </p>
                    <p className="text-[11px] font-semibold text-stone-900 truncate leading-tight">
                      {sp.fullName}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  /* ==================== MINIMAP GEOMETRY (V2) ==================== */
  const minimapW = 152;
  const minimapH = 98;
  const miniScale = Math.min(minimapW / v2Layout.width, minimapH / v2Layout.height);
  const vpRectX = (-pan.x / zoom) * miniScale;
  const vpRectY = (-pan.y / zoom) * miniScale;
  const vpRectW = (viewportSize.w / zoom) * miniScale;
  const vpRectH = (viewportSize.h / zoom) * miniScale;

  /* ==================== RENDER ==================== */
  return (
    <div className="w-full min-w-0 max-w-full overflow-x-clip space-y-2.5 sm:space-y-3">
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
              ? 'Gọn nhẹ 5 đời quanh người đang chọn • Tự động thu gọn nhánh đông như bản GAS'
              : `Phả đồ toàn họ (${v2Layout.totalNodes} nhánh) • Kéo thả, thu phóng, tự gọn trên di động`}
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
              {/* V2 Quick Orientation Toggle (visible sm+) */}
              <button
                type="button"
                onClick={() =>
                  setPrefs((p) => ({
                    ...p,
                    orientation: p.orientation === 'vertical' ? 'horizontal' : 'vertical',
                  }))
                }
                title={
                  prefs.orientation === 'vertical'
                    ? 'Đổi sang sơ đồ Ngang (dễ cuộn dọc trên điện thoại)'
                    : 'Đổi sang sơ đồ Dọc'
                }
                className="hidden sm:inline-flex shrink-0 min-h-[40px] px-2.5 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-stone-100 text-xs font-semibold text-stone-800 items-center gap-1.5 cursor-pointer"
              >
                {prefs.orientation === 'vertical' ? (
                  <Columns2 className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                ) : (
                  <Rows2 className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                )}
                <span>{prefs.orientation === 'vertical' ? 'Dọc' : 'Ngang'}</span>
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
                className="hidden lg:inline-flex shrink-0 min-h-[40px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold items-center gap-1.5 shadow-xs cursor-pointer"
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
            <span>Tùy chỉnh</span>
            {activeCustomCount > 0 && !controlsOpen && (
              <span className="w-4 h-4 rounded-full bg-emerald-900 text-white text-[10px] font-bold inline-flex items-center justify-center">
                {activeCustomCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ==================== PARTITIONED CONTROL SHEET (MOBILE DRAWER / DESKTOP PANEL) ==================== */}
      {controlsOpen && (
        <div
          className="fixed inset-0 z-50 sm:static sm:inset-auto sm:z-30 flex items-end sm:block bg-stone-950/40 sm:bg-transparent backdrop-blur-[1px] sm:backdrop-blur-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) setControlsOpen(false);
          }}
        >
          <div className="w-full max-h-[82dvh] overflow-y-auto sm:max-h-none bg-white rounded-t-3xl sm:rounded-2xl border border-[#E7E2D8] shadow-xl sm:shadow-sm p-4 sm:p-4 animate-in fade-in slide-in-from-bottom-4 sm:slide-in-from-top-2 duration-150">
            {/* Sheet Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFECE4]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <h3 className="text-sm font-bold text-stone-900">
                  {mode === 'v1'
                    ? 'Tùy chỉnh Cây 5 đời'
                    : 'Tùy chỉnh Phả đồ toàn họ (Nâng cao)'}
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
                        className={`min-h-[36px] px-2 rounded-lg font-semibold transition-colors cursor-pointer ${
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
                    Chế độ <strong>Tự động</strong> giữ thẻ tròn gọn trên điện thoại (không tràn
                    ngang) và mở thẻ đầy đủ trên máy tính.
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
                      className="min-h-[38px] px-3 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] disabled:opacity-40 font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
                      className="min-h-[38px] px-3 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] disabled:opacity-40 font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
                      className="min-h-[38px] px-3 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 font-semibold text-emerald-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mở hết nhánh</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetV1Standard}
                      className="min-h-[38px] px-3 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-stone-200/60 font-semibold text-stone-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Trục chuẩn</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* ---------- V2 PARTITIONED CONTROLS (3 CLEAR ZONES) ---------- */
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3.5 text-xs">
                {/* Zone 1: Display & Mobile Smart Auto-Collapse */}
                <div className="space-y-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                    1. Hiển thị &amp; Tự thu gọn di động
                  </p>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#FAF8F4] border border-[#E7E2D8]">
                    <button
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, orientation: 'vertical' }))}
                      className={`min-h-[36px] px-2.5 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        prefs.orientation === 'vertical'
                          ? 'bg-emerald-950 text-white shadow-xs'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sơ đồ Dọc</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, orientation: 'horizontal' }))}
                      className={`min-h-[36px] px-2.5 rounded-lg font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        prefs.orientation === 'horizontal'
                          ? 'bg-emerald-950 text-white shadow-xs'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      <Rows2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sơ đồ Ngang</span>
                    </button>
                  </div>

                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 cursor-pointer">
                    <div>
                      <span className="font-semibold text-amber-950 block">
                        Tự thu gọn nhánh phụ
                      </span>
                      <span className="text-[10.5px] text-amber-900/75">
                        Giữ mở trục huyết thống, gom nhánh rộng thành nút +
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={v2SmartAutoCollapse}
                      onChange={(e) => handleToggleV2SmartCollapse(e.target.checked)}
                      className="w-4 h-4 accent-amber-700 rounded shrink-0"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between gap-1.5 p-2 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                      <span className="font-semibold text-stone-800">Icon gọn</span>
                      <input
                        type="checkbox"
                        checked={effectiveV2Compact}
                        onChange={(e) => {
                          setV2MobileAutoCompact(e.target.checked);
                          setPrefs((p) => ({ ...p, compact: e.target.checked }));
                        }}
                        className="w-4 h-4 accent-emerald-900 rounded"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-1.5 p-2 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                      <span className="font-semibold text-stone-800">Vợ / chồng</span>
                      <input
                        type="checkbox"
                        checked={prefs.showSpouses}
                        onChange={(e) =>
                          setPrefs((p) => ({ ...p, showSpouses: e.target.checked }))
                        }
                        className="w-4 h-4 accent-emerald-900 rounded"
                      />
                    </label>
                  </div>

                  <label className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                    <span className="font-semibold text-stone-800">Chỉ phụ hệ (Nam ĐX)</span>
                    <input
                      type="checkbox"
                      checked={prefs.patrilinealOnly}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, patrilinealOnly: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-900 rounded"
                    />
                  </label>
                </div>

                {/* Zone 2: Root Origin & Depth Control */}
                <div className="space-y-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                    2. Gốc phả đồ &amp; Số đời hiển thị
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleRootFromFounder}
                      disabled={!clanFounderId || v2RootId === clanFounderId}
                      className="min-h-[38px] px-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100/80 disabled:opacity-45 font-semibold text-amber-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Từ cụ Thủy tổ</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRootBackToFocus}
                      className="min-h-[38px] px-2.5 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Về nhánh chọn</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleRootUpOneLevel();
                        setControlsOpen(false);
                      }}
                      disabled={!canRootGoUpV2}
                      className="min-h-[38px] px-2.5 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] disabled:opacity-40 font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lên 1 đời gốc</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExpandOneMore}
                      disabled={!v2Layout.hasExpandableNodes && v2MaxDepth >= 12}
                      className="min-h-[38px] px-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 font-semibold text-emerald-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mở +1 đời</span>
                    </button>
                  </div>

                  <div>
                    <span className="text-[11px] font-semibold text-stone-600 block mb-1.5">
                      Giới hạn độ sâu ({v2MaxDepth + 1} đời):
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {[
                        { val: 2, label: '3 đời' },
                        { val: 3, label: '4 đời' },
                        { val: 4, label: '5 đời' },
                        { val: 6, label: '7 đời' },
                        { val: 12, label: 'Tất cả' },
                      ].map((d) => (
                        <button
                          key={d.val}
                          type="button"
                          onClick={() => {
                            setV2MaxDepth(d.val);
                            if (v2SmartAutoCollapse) {
                              applySmartV2Collapse(v2RootId, d.val, highlightTargetId || focusId);
                            } else {
                              setExpandedMap({});
                            }
                          }}
                          className={`min-h-[34px] rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            v2MaxDepth === d.val
                              ? 'bg-emerald-950 text-white border-emerald-950'
                              : 'bg-white text-stone-700 border-[#E7E2D8] hover:bg-[#FAF8F4]'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Zone 3: Utilities & Print Studio */}
                <div className="space-y-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                    3. Tiện ích &amp; In khổ lớn
                  </p>

                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                    <span className="font-semibold text-stone-800 inline-flex items-center gap-1.5">
                      <MapIcon className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                      <span>Bản đồ thu nhỏ (Minimap)</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={showMinimap}
                      onChange={(e) => setShowMinimap(e.target.checked)}
                      className="w-4 h-4 accent-emerald-900 rounded"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      fitV2ToViewport();
                      setControlsOpen(false);
                    }}
                    className="w-full min-h-[38px] px-3 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] font-semibold text-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Căn vừa toàn khung</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setControlsOpen(false);
                      setShowPrintStudio(true);
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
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

      {/* ==================== MODE V2: PHẢ ĐỒ TOÀN HỌ (NÂNG CAO — TỰ THU GỌN TRÊN ĐIỆN THOẠI) ==================== */}
      {mode === 'v2' && (
        <div
          data-testid="pedigree-tree-canvas"
          className="bg-white rounded-2xl border border-[#E7E2D8] shadow-xs overflow-hidden"
        >
          {/* Slim Canvas Context Strip: Root Info + Mobile Auto-Collapse Banner + 1-Tap Actions */}
          <div className="px-3 py-2 bg-[#FAF8F4] border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-stone-500 shrink-0">Gốc:</span>
              <span className="font-bold text-emerald-950 truncate max-w-[140px] sm:max-w-[220px]">
                {rootMemberV2?.fullName ?? '—'}
              </span>
              <span className="px-1.5 py-0.2 rounded bg-stone-200/70 text-stone-700 font-semibold shrink-0">
                {v2Layout.totalNodes} nút · {v2Layout.maxRenderedDepth + 1} đời
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {v2SmartAutoCollapse && v2CollapsedCount > 0 ? (
                <button
                  type="button"
                  onClick={() => handleToggleV2SmartCollapse(false)}
                  className="px-2 py-0.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  title="Đang tự thu gọn nhánh phụ để tránh tràn màn hình — chạm để mở toàn bộ"
                >
                  <Minimize2 className="w-3 h-3" aria-hidden="true" />
                  <span>Tự thu gọn {v2CollapsedCount} nhánh · Mở hết</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleToggleV2SmartCollapse(true)}
                  className="px-2 py-0.5 rounded-full bg-white border border-[#E7E2D8] hover:bg-amber-50 text-stone-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Minimize2 className="w-3 h-3" aria-hidden="true" />
                  <span>Thu gọn thông minh</span>
                </button>
              )}

              {/* Quick orientation flip on mobile where horizontal scrolling is tricky */}
              {isMobile && (
                <button
                  type="button"
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      orientation: p.orientation === 'vertical' ? 'horizontal' : 'vertical',
                    }))
                  }
                  className="px-2 py-0.5 rounded-full bg-emerald-950/10 text-emerald-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  {prefs.orientation === 'vertical' ? (
                    <>
                      <Rows2 className="w-3 h-3" aria-hidden="true" />
                      <span>Xoay Ngang</span>
                    </>
                  ) : (
                    <>
                      <Columns2 className="w-3 h-3" aria-hidden="true" />
                      <span>Xoay Dọc</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Interactive Pan/Zoom Canvas Viewport — Maximized Mobile Viewport Height */}
          <div
            ref={viewportRef}
            data-testid="treev2-viewport"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheelZoom}
            className={`relative h-[calc(100dvh-245px)] min-h-[420px] max-h-[680px] overflow-hidden select-none touch-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              backgroundColor: '#FAF8F4',
              backgroundImage: 'radial-gradient(#DDD6C8 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            {/* Transformed Tree Layer */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: v2Layout.width,
                height: v2Layout.height,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
                willChange: 'transform',
              }}
            >
              {/* SVG Cubic Bezier Connectors */}
              <svg
                width={v2Layout.width}
                height={v2Layout.height}
                className="absolute inset-0 pointer-events-none"
                aria-hidden="true"
              >
                {v2Layout.edges.map((edge) => (
                  <path
                    key={edge.id}
                    d={edge.pathD}
                    fill="none"
                    stroke={edge.isHighlight ? '#D97706' : '#B8B0A0'}
                    strokeWidth={edge.isHighlight ? 3 : 1.75}
                    strokeLinecap="round"
                  />
                ))}
              </svg>

              {/* Tree Nodes */}
              {v2Layout.nodes.map((node) => renderV2NodeCard(node))}
            </div>

            {/* Truncation Notice */}
            {v2Layout.truncated && (
              <div className="absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-amber-100/95 border border-amber-300 text-[11px] font-medium text-amber-950 shadow-xs">
                Đang giới hạn {TREE_V2_CFG.MAX_RENDER_NODES} nút — bật Thu gọn nhánh phụ để mượt
                hơn.
              </div>
            )}

            {/* Floating Mini Zoom & Fit HUD (Bottom-Left inside Canvas — keeps top chrome clean!) */}
            <div
              data-treev2-interactive="true"
              className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-0.5 rounded-xl border border-[#E7E2D8] bg-white/95 backdrop-blur px-1.5 py-1 shadow-md"
            >
              <button
                type="button"
                onClick={() => adjustV2Zoom(-0.15)}
                aria-label="Thu nhỏ phả đồ"
                className="w-8 h-8 rounded-lg hover:bg-stone-100 inline-flex items-center justify-center text-stone-700 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={fitV2ToViewport}
                className="px-1.5 text-[11px] font-bold text-stone-700 hover:text-emerald-950 cursor-pointer"
                title="Thu vừa toàn bộ sơ đồ"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => adjustV2Zoom(0.15)}
                aria-label="Phóng to phả đồ"
                className="w-8 h-8 rounded-lg hover:bg-stone-100 inline-flex items-center justify-center text-stone-700 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className="w-px h-5 bg-[#E7E2D8] mx-0.5" />
              <button
                type="button"
                onClick={fitV2ToViewport}
                aria-label="Căn vừa khung hình"
                title="Căn vừa khung hình"
                className="w-8 h-8 rounded-lg hover:bg-emerald-50 inline-flex items-center justify-center text-emerald-900 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Interactive Minimap (Bottom-Right — OFF by default on mobile to maximize canvas) */}
            {showMinimap && (
              <div
                data-treev2-interactive="true"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const mx = e.clientX - rect.left;
                  const my = e.clientY - rect.top;
                  const worldX = mx / miniScale;
                  const worldY = my / miniScale;
                  setPan({
                    x: Math.round(viewportSize.w / 2 - worldX * zoom),
                    y: Math.round(viewportSize.h / 2 - worldY * zoom),
                  });
                }}
                style={{ width: minimapW, height: minimapH }}
                className="hidden sm:block absolute bottom-3 right-3 z-20 rounded-xl border border-[#E7E2D8] bg-white/95 backdrop-blur shadow-md overflow-hidden cursor-crosshair"
                title="Chạm lên bản đồ nhỏ để nhảy nhanh"
              >
                <svg width={minimapW} height={minimapH}>
                  {v2Layout.nodes.map((n) => (
                    <rect
                      key={n.id}
                      x={n.x * miniScale}
                      y={n.y * miniScale}
                      width={Math.max(3, n.boxW * miniScale)}
                      height={Math.max(2, n.boxH * miniScale)}
                      rx={1}
                      fill={
                        n.isHighlighted
                          ? '#D97706'
                          : n.id === focusId
                            ? '#064E3B'
                            : '#9CA3AF'
                      }
                    />
                  ))}
                  <rect
                    x={Math.max(0, vpRectX)}
                    y={Math.max(0, vpRectY)}
                    width={Math.min(minimapW, Math.max(12, vpRectW))}
                    height={Math.min(minimapH, Math.max(10, vpRectH))}
                    fill="rgba(6, 78, 59, 0.12)"
                    stroke="#064E3B"
                    strokeWidth={1.5}
                    rx={2}
                  />
                </svg>
              </div>
            )}

            {/* Selected Node Quick-Action Sheet (Bottom-Center above HUD) */}
            {selectedV2Node && (
              <div
                data-treev2-interactive="true"
                className="absolute bottom-14 sm:bottom-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-auto sm:max-w-lg z-30 rounded-2xl border border-[#E7E2D8] bg-white/98 backdrop-blur shadow-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MemberAvatar member={selectedV2Node.member} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                      {selectedV2Node.member.fullName}
                    </p>
                    <p className="text-[11px] text-stone-500 truncate">
                      {lineageMap[selectedV2Node.id]?.doi
                        ? `Đời ${lineageMap[selectedV2Node.id].doi}`
                        : selectedV2Node.member.gender === 'female'
                          ? 'Nữ'
                          : 'Nam'}
                      {selectedV2Node.member.birthYear
                        ? ` · SN ${selectedV2Node.member.birthYear}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onSelectProfile(selectedV2Node.id)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    Xem hồ sơ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setV2RootId(selectedV2Node.id);
                      const depth = isMobile ? 3 : TREE_V2_CFG.DEFAULT_DEPTH_NORMAL;
                      setV2MaxDepth(depth);
                      if (v2SmartAutoCollapse) {
                        applySmartV2Collapse(selectedV2Node.id, depth, selectedV2Node.id);
                      } else {
                        setExpandedMap({});
                        setCollapsedMap({});
                      }
                      setSelectedV2NodeId(null);
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-stone-200/70 text-xs font-semibold text-stone-800 cursor-pointer"
                  >
                    Đặt làm gốc
                  </button>
                  {onOpenKinshipWith && (
                    <button
                      type="button"
                      onClick={() => onOpenKinshipWith(selectedV2Node.id)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] text-xs font-semibold text-stone-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xưng hô</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedV2NodeId(null)}
                    aria-label="Đóng thẻ thao tác nhanh"
                    className="w-7 h-7 rounded-full hover:bg-stone-100 inline-flex items-center justify-center text-stone-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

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
