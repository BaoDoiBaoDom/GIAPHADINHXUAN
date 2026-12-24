import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  CircleDot,
  Columns2,
  Crosshair,
  GitBranch,
  Map as MapIcon,
  Maximize2,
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
  computeTreeV2Layout,
  expandOneMoreLevelMap,
  findBloodPathFromRoot,
  findClanFounderId,
  loadTreeV2Prefs,
  saveTreeV2Prefs,
  TREE_V2_CFG,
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
  initialMode = 'v2',
  onChangeFocus,
  onSelectProfile,
  onOpenKinshipWith,
}) => {
  const [mode, setMode] = useState<TreeEngineMode>(initialMode);

  // V1 (Cây 5 đời) state
  const [v1Zoom, setV1Zoom] = useState(100);
  const [v1Compact, setV1Compact] = useState(false);
  const [v1ShowParentSiblings, setV1ShowParentSiblings] = useState(true);
  const [v1ShowSpouses, setV1ShowSpouses] = useState(true);

  // V2 (Phả đồ toàn họ) state
  const [prefs, setPrefs] = useState<TreeV2Prefs>(() => loadTreeV2Prefs());
  const [v2RootId, setV2RootId] = useState<string>(() =>
    computeDefaultTreeV2RootId(focusId, members, marriages, 2)
  );
  const [v2MaxDepth, setV2MaxDepth] = useState<number>(TREE_V2_CFG.DEFAULT_DEPTH_NORMAL);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [highlightTargetId, setHighlightTargetId] = useState<string | null>(null);
  const [v2Search, setV2Search] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [showMobileTools, setShowMobileTools] = useState(false);
  const [showPrintStudio, setShowPrintStudio] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Viewport transform for V2 (pan + zoom)
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [v2Zoom, setV2Zoom] = useState(0.92);
  const [pan, setPan] = useState({ x: 24, y: 18 });
  const [isDragging, setIsDragging] = useState(false);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  // Shared preview card
  const [previewMember, setPreviewMember] = useState<Member | null>(null);

  // Persist V2 prefs
  useEffect(() => {
    saveTreeV2Prefs(prefs);
  }, [prefs]);

  // Keep V2 root synced when focusId changes from outside
  useEffect(() => {
    const nextRoot = computeDefaultTreeV2RootId(focusId, members, marriages, 2);
    if (nextRoot) {
      setV2RootId(nextRoot);
      setV2MaxDepth(TREE_V2_CFG.DEFAULT_DEPTH_NORMAL);
      setExpandedMap({});
      setCollapsedMap({});
      setHighlightTargetId(focusId);
    }
  }, [focusId, members, marriages]);

  const founderId = useMemo(
    () => findClanFounderId(members, lineageMap),
    [members, lineageMap]
  );

  // V1 Tree5 model
  const tree5 = useMemo(
    () => buildTree5(focusId, members, marriages),
    [focusId, members, marriages]
  );

  // Highlight path for V2
  const highlightPathIds = useMemo(() => {
    if (!highlightTargetId || !v2RootId) return [];
    return findBloodPathFromRoot(v2RootId, highlightTargetId, members, marriages);
  }, [highlightTargetId, v2RootId, members, marriages]);

  // V2 Tidy Tree layout
  const v2Layout = useMemo(
    () =>
      computeTreeV2Layout({
        members,
        marriages,
        lineageMap,
        rootId: v2RootId || founderId,
        orientation: prefs.orientation,
        maxDepth: v2MaxDepth,
        showSpouses: prefs.showSpouses,
        patrilinealOnly: prefs.patrilinealOnly,
        compact: prefs.compact,
        expandedMap,
        collapsedMap,
        highlightPathIds,
      }),
    [
      members,
      marriages,
      lineageMap,
      v2RootId,
      founderId,
      prefs,
      v2MaxDepth,
      expandedMap,
      collapsedMap,
      highlightPathIds,
    ]
  );

  const fitV2ToViewport = useCallback(
    (allowMinZoom = true) => {
      const el = viewportRef.current;
      if (!el || v2Layout.totalNodes === 0) return;
      const vw = el.clientWidth || 900;
      const vh = el.clientHeight || 540;
      const scaleX = (vw - 32) / v2Layout.width;
      const scaleY = (vh - 32) / v2Layout.height;
      const minScale = allowMinZoom ? TREE_V2_CFG.MIN_ZOOM : 0.62;
      const fitScale = Math.max(minScale, Math.min(1.0, Math.min(scaleX, scaleY)));
      const scaledW = v2Layout.width * fitScale;
      const nextX = scaledW < vw ? Math.round((vw - scaledW) / 2) : 16;
      const nextY = 16;
      setV2Zoom(Number(fitScale.toFixed(2)));
      setPan({ x: nextX, y: nextY });
    },
    [v2Layout.width, v2Layout.height, v2Layout.totalNodes]
  );

  // Fit automatically when switching to V2, changing root, toggling orientation or compact mode
  useEffect(() => {
    if (mode !== 'v2') return;
    const id = window.requestAnimationFrame(() => fitV2ToViewport(false));
    return () => window.cancelAnimationFrame(id);
  }, [mode, v2RootId, prefs.orientation, prefs.compact, fitV2ToViewport]);

  const centerOnV2Node = useCallback(
    (nodeId: string) => {
      const el = viewportRef.current;
      const node = v2Layout.nodeById[nodeId];
      if (!el || !node) return;
      const vw = el.clientWidth || 900;
      const vh = el.clientHeight || 540;
      const targetZoom = Math.max(0.8, Math.min(1.05, v2Zoom));
      const cx = node.x + node.boxW / 2;
      const cy = node.y + node.boxH / 2;
      setV2Zoom(targetZoom);
      setPan({
        x: Math.round(vw / 2 - cx * targetZoom),
        y: Math.round(vh / 2 - cy * targetZoom),
      });
    },
    [v2Layout.nodeById, v2Zoom]
  );

  // Instant search candidates for V2
  const v2SearchResults = useMemo(() => {
    const q = normalizeTextVi(v2Search);
    if (!q) return [];
    return members
      .filter((m) => {
        const hay = normalizeTextVi(
          `${m.fullName} ${m.otherName ?? ''} ${m.id} ${m.birthYear ?? ''} ${lineageMap[m.id]?.doiLabel ?? ''}`
        );
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [v2Search, members, lineageMap]);

  const handleHighlightSearchPick = (target: Member) => {
    setShowSearchDropdown(false);
    setV2Search(target.fullName);
    setHighlightTargetId(target.id);

    const existingPath = findBloodPathFromRoot(v2RootId, target.id, members, marriages);
    if (existingPath.length === 0) {
      const pathFromFounder = findBloodPathFromRoot(founderId, target.id, members, marriages);
      if (pathFromFounder.length > 0) {
        setV2RootId(founderId);
        setV2MaxDepth(TREE_V2_CFG.DEFAULT_DEPTH_CLAN);
      } else {
        setV2RootId(computeDefaultTreeV2RootId(target.id, members, marriages, 2));
        setV2MaxDepth(TREE_V2_CFG.DEFAULT_DEPTH_NORMAL);
      }
      setExpandedMap({});
      setCollapsedMap({});
    } else {
      window.setTimeout(() => centerOnV2Node(target.id), 60);
    }
  };

  // V2 Pointer pan + 2-finger pinch zoom handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      setIsDragging(true);
      dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      pinchStartRef.current = null;
    } else if (activePointersRef.current.size === 2) {
      const pts = [...activePointersRef.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist, zoom: v2Zoom };
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = [...activePointersRef.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStartRef.current.dist > 10) {
        const nextZoom = Math.max(
          TREE_V2_CFG.MIN_ZOOM,
          Math.min(TREE_V2_CFG.MAX_ZOOM, pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist))
        );
        setV2Zoom(Number(nextZoom.toFixed(2)));
      }
      return;
    }

    if (dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setPan({
        x: Math.round(dragStartRef.current.panX + dx),
        y: Math.round(dragStartRef.current.panY + dy),
      });
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size === 0) {
      dragStartRef.current = null;
      pinchStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setV2Zoom((prev) =>
      Number(
        Math.max(TREE_V2_CFG.MIN_ZOOM, Math.min(TREE_V2_CFG.MAX_ZOOM, prev + delta)).toFixed(2)
      )
    );
  };

  // V2 tree root actions
  const v2RootMember = getMemberById(members, v2RootId) ?? members[0];
  const v2RootParentId =
    v2RootMember?.fatherId && getMemberById(members, v2RootMember.fatherId)
      ? v2RootMember.fatherId
      : v2RootMember?.motherId && getMemberById(members, v2RootMember.motherId)
        ? v2RootMember.motherId
        : null;

  const handleStepRootUp = () => {
    if (!v2RootParentId) return;
    setV2RootId(v2RootParentId);
    setExpandedMap({});
    setCollapsedMap({});
  };

  const handleRootFounder = () => {
    if (!founderId) return;
    setV2RootId(founderId);
    setV2MaxDepth(TREE_V2_CFG.DEFAULT_DEPTH_CLAN);
    setExpandedMap({});
    setCollapsedMap({});
    setHighlightTargetId(null);
    setV2Search('');
  };

  const handleResetToFocusBranch = () => {
    const nextRoot = computeDefaultTreeV2RootId(focusId, members, marriages, 2);
    setV2RootId(nextRoot);
    setV2MaxDepth(TREE_V2_CFG.DEFAULT_DEPTH_NORMAL);
    setExpandedMap({});
    setCollapsedMap({});
    setHighlightTargetId(focusId);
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
    }
  };

  const handleCollapseDefault = () => {
    setExpandedMap({});
    setCollapsedMap({});
    setV2MaxDepth(
      v2RootId === founderId
        ? TREE_V2_CFG.DEFAULT_DEPTH_CLAN
        : TREE_V2_CFG.DEFAULT_DEPTH_NORMAL
    );
  };

  const toggleNodeExpand = (node: TreeV2LayoutNode) => {
    if (node.isExpanded) {
      setCollapsedMap((prev) => ({ ...prev, [node.id]: true }));
      setExpandedMap((prev) => {
        const next = { ...prev };
        delete next[node.id];
        return next;
      });
    } else {
      setExpandedMap((prev) => ({ ...prev, [node.id]: true }));
      setCollapsedMap((prev) => {
        const next = { ...prev };
        delete next[node.id];
        return next;
      });
    }
  };

  if (!tree5) {
    return (
      <div className="bg-white border border-[#E6E1D6] rounded-2xl p-10 text-center">
        <p className="text-stone-600 text-sm">
          Chưa có dữ liệu thành viên để hiển thị sơ đồ phả hệ.
        </p>
      </div>
    );
  }

  const getDoiLabel = (m: Member) => lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;

  const renderV1NodeCard = (
    m: Member,
    roleTag: string,
    emphasis: 'focus' | 'spouse' | 'normal' = 'normal'
  ) => {
    const isFocus = emphasis === 'focus';
    const isSpouse = emphasis === 'spouse';

    // True circular compact medallion mode (like classic v4)
    if (v1Compact) {
      const circleRing = isFocus
        ? 'bg-emerald-900 text-white border-emerald-950 ring-2 ring-emerald-900/25 shadow-sm'
        : isSpouse
          ? 'bg-[#FAF6EE] text-amber-950 border-amber-800/50 hover:border-amber-800'
          : m.gender === 'male'
            ? 'bg-white text-emerald-950 border-emerald-900/45 hover:border-emerald-900'
            : 'bg-white text-amber-950 border-rose-800/40 hover:border-rose-800';

      return (
        <button
          key={`${roleTag}-${m.id}`}
          type="button"
          data-compact-circle="true"
          title={`${m.fullName} · ${roleTag} (${getDoiLabel(m)})${m.birthYear ? ` · ${m.birthYear}` : ''}`}
          onClick={() => setPreviewMember(m)}
          className="group flex flex-col items-center w-[78px] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 rounded-xl py-1"
        >
          <span
            className={`relative w-12 h-12 rounded-full border-2 flex items-center justify-center overflow-hidden transition-transform group-hover:scale-105 ${circleRing}`}
          >
            {m.photoUrl ? (
              <img
                src={m.photoUrl}
                alt={m.fullName}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-serif text-xs font-bold tracking-tight">
                {getCompactInitials(m.fullName)}
              </span>
            )}
          </span>
          <span
            className={`mt-1 text-[11px] font-serif font-semibold leading-tight text-center max-w-[76px] truncate ${
              isFocus ? 'text-emerald-950' : 'text-stone-900'
            }`}
          >
            {getCompactShortName(m.fullName)}
          </span>
          <span className="text-[9.5px] text-stone-500 leading-tight truncate max-w-[76px]">
            {roleTag}
            {m.birthYear ? ` · ${m.birthYear}` : ''}
          </span>
        </button>
      );
    }

    return (
      <button
        key={`${roleTag}-${m.id}`}
        type="button"
        onClick={() => setPreviewMember(m)}
        className={`group text-left rounded-xl border transition-all cursor-pointer shrink-0 w-52 sm:w-56 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 ${
          isFocus
            ? 'bg-emerald-900 text-white border-emerald-950 shadow-sm'
            : isSpouse
              ? 'bg-[#FAF6EE] text-stone-900 border-amber-800/35 hover:border-amber-800'
              : 'bg-white text-stone-900 border-[#DFD8CA] hover:border-emerald-800'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <MemberAvatar member={m} size="sm" inverted={isFocus} />
          <div className="min-w-0 flex-1">
            <p
              className={`text-[11px] leading-tight truncate ${
                isFocus ? 'text-emerald-200' : 'text-stone-500'
              }`}
            >
              {roleTag} · {getDoiLabel(m)}
            </p>
            <p
              className={`font-serif font-semibold leading-snug mt-0.5 truncate text-[14.5px] ${
                isFocus ? 'text-white' : 'text-stone-900'
              }`}
            >
              {m.fullName}
            </p>
            <p
              className={`text-[11px] tabular-nums mt-0.5 ${
                isFocus ? 'text-emerald-100/90' : 'text-stone-500'
              }`}
            >
              {m.birthYear
                ? m.isLiving
                  ? `Sinh ${m.birthYear}`
                  : `${m.birthYear}–${m.deathYear ?? '?'}`
                : m.isLiving
                  ? 'Còn sống'
                  : 'Đã khuất'}
            </p>
          </div>
        </div>
      </button>
    );
  };

  const hasTier1 = tree5.paternalGrandparents.length > 0 || tree5.maternalGrandparents.length > 0;
  const hasTier2 = Boolean(tree5.father || tree5.mother || tree5.parentSiblings.length > 0);
  const hasTier5 = tree5.children.some((c) => c.grandchildren.length > 0);
  const totalV1Count =
    1 +
    tree5.paternalGrandparents.length +
    tree5.maternalGrandparents.length +
    (tree5.father ? 1 : 0) +
    (tree5.mother ? 1 : 0) +
    (v1ShowParentSiblings ? tree5.parentSiblings.length : 0) +
    tree5.olderSiblings.length +
    tree5.youngerSiblings.length +
    (v1ShowSpouses ? tree5.spouses.length : 0) +
    tree5.children.reduce(
      (sum, c) => sum + 1 + (v1ShowSpouses ? c.spouses.length : 0) + c.grandchildren.length,
      0
    );

  const highlightTargetMember = highlightTargetId
    ? getMemberById(members, highlightTargetId)
    : undefined;

  return (
    <div className="space-y-5">
      {/* Compact Full-Canvas Workspace Header + View Mode Switch */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-[#E7E2D8] rounded-2xl px-4 sm:px-5 py-3.5">
        <div className="min-w-0">
          <h1 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900">
            {mode === 'v1' ? 'Cây gia phả 5 đời đồng trục' : 'Sơ đồ Phả đồ toàn họ'}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-stone-500">
            {mode === 'v1' ? (
              <>
                Trung tâm:{' '}
                <strong className="text-emerald-900">{tree5.focus.fullName}</strong> (
                {getDoiLabel(tree5.focus)} · {tree5.focus.branch}) ·{' '}
                <span className="font-mono font-semibold text-stone-800">{totalV1Count}</span>{' '}
                thành viên trong khung 5 đời.
              </>
            ) : (
              <>
                Gốc hiện tại:{' '}
                <strong className="text-emerald-900">{v2RootMember?.fullName}</strong> (
                {v2RootMember ? getDoiLabel(v2RootMember) : ''}) ·{' '}
                <span className="font-mono font-semibold text-stone-800">{v2Layout.totalNodes}</span>{' '}
                nhánh ({v2Layout.maxRenderedDepth + 1} tầng) · kéo để di chuyển, nhấn{' '}
                <span className="font-mono">+/−</span> để thu mở.
              </>
            )}
          </p>
        </div>

        {/* Clean Segmented Switch */}
        <div
          role="tablist"
          aria-label="Chọn chế độ hiển thị cây gia phả"
          className="inline-flex items-center rounded-xl border border-[#DCD6CA] bg-[#F5F2EB] p-1 self-start lg:self-auto shrink-0"
        >
          <button
            type="button"
            role="tab"
            data-testid="tree-mode-v1-btn"
            aria-selected={mode === 'v1'}
            onClick={() => setMode('v1')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'v1'
                ? 'bg-emerald-900 text-white shadow-xs'
                : 'text-stone-700 hover:text-stone-950'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Cây 5 đời</span>
          </button>
          <button
            type="button"
            role="tab"
            data-testid="tree-mode-v2-btn"
            aria-selected={mode === 'v2'}
            onClick={() => setMode('v2')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'v2'
                ? 'bg-emerald-900 text-white shadow-xs'
                : 'text-stone-700 hover:text-stone-950'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Phả đồ toàn họ</span>
          </button>
        </div>
      </div>

      {/* ==================== MODE V1: CÂY 5 ĐỜI HOÀN CHỈNH ==================== */}
      {mode === 'v1' && (
        <>
          <div className="bg-white border border-[#E6E1D6] rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
              <label htmlFor="tree-focus-select" className="sr-only">
                Chọn nhân vật trung tâm cây 5 đời
              </label>
              <select
                id="tree-focus-select"
                value={tree5.focus.id}
                onChange={(e) => onChangeFocus(e.target.value)}
                className="w-full sm:w-64 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-sm text-stone-900 focus:outline-none focus:border-emerald-800"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {getDoiLabel(m)} — {m.fullName}
                  </option>
                ))}
              </select>

              {tree5.father && (
                <button
                  type="button"
                  onClick={() => onChangeFocus(tree5.father!.id)}
                  className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lên bậc Cha</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setV1ShowSpouses((v) => !v)}
                aria-pressed={v1ShowSpouses}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                  v1ShowSpouses
                    ? 'bg-emerald-50 border-emerald-800/40 text-emerald-950'
                    : 'bg-white border-[#D8D1C4] text-stone-600'
                }`}
              >
                Vợ / chồng
              </button>

              <button
                type="button"
                onClick={() => setV1ShowParentSiblings((v) => !v)}
                aria-pressed={v1ShowParentSiblings}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                  v1ShowParentSiblings
                    ? 'bg-emerald-50 border-emerald-800/40 text-emerald-950'
                    : 'bg-white border-[#D8D1C4] text-stone-600'
                }`}
              >
                Cô / Chú / Bác
              </button>

              <button
                type="button"
                data-testid="v1-compact-toggle"
                onClick={() => setV1Compact((c) => !c)}
                aria-pressed={v1Compact}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  v1Compact
                    ? 'bg-emerald-900 border-emerald-900 text-white'
                    : 'border-[#D8D1C4] bg-white text-stone-800 hover:bg-stone-50'
                }`}
              >
                {v1Compact ? (
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <CircleDot className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                )}
                <span>{v1Compact ? 'Hiện thẻ đầy đủ' : 'Rút gọn tròn'}</span>
              </button>

              <div
                className="inline-flex items-center rounded-lg border border-[#D8D1C4] bg-white divide-x divide-[#E6E1D6]"
                role="group"
                aria-label="Điều chỉnh thu phóng cây 5 đời"
              >
                <button
                  type="button"
                  onClick={() => setV1Zoom((z) => Math.max(70, z - 10))}
                  aria-label="Thu nhỏ sơ đồ"
                  className="min-h-[36px] min-w-[34px] flex items-center justify-center text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs font-mono text-stone-700 tabular-nums">
                  {v1Zoom}%
                </span>
                <button
                  type="button"
                  onClick={() => setV1Zoom((z) => Math.min(120, z + 10))}
                  aria-label="Phóng to sơ đồ"
                  className="min-h-[36px] min-w-[34px] flex items-center justify-center text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => onChangeFocus('DX-03-001')}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg bg-[#EFECE4] text-xs font-medium text-stone-800 hover:bg-stone-200 whitespace-nowrap cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Trục chuẩn</span>
              </button>
            </div>
          </div>

          <div
            data-testid="pedigree-tree-canvas"
            className="bg-white border border-[#E6E1D6] rounded-2xl p-5 sm:p-8 overflow-x-auto"
          >
            <div
              style={{
                transform: `scale(${v1Zoom / 100})`,
                transformOrigin: 'top center',
              }}
              className={`${
                v1Compact ? 'min-w-[540px]' : 'min-w-[680px]'
              } flex flex-col items-center transition-transform duration-150`}
            >
              {/* TIER 1: ÔNG BÀ NỘI & NGOẠI */}
              {hasTier1 && (
                <>
                  <div className="w-full flex flex-col items-center gap-2.5">
                    <span className="px-3 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E1D6] text-[11px] font-semibold text-stone-600">
                      Tầng 1 · Bậc Ông Bà (Đời {Math.max(1, tree5.focus.generation - 2)})
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-6">
                      {tree5.paternalGrandparents.length > 0 && (
                        <div className="flex items-center gap-1.5 p-2 rounded-2xl bg-[#FCFBF8] border border-[#EFECE4]">
                          {tree5.paternalGrandparents.map((gp, idx) => (
                            <React.Fragment key={gp.id}>
                              {idx > 0 && (
                                <span
                                  className="w-4 border-t-2 border-dashed border-amber-800/40 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              {renderV1NodeCard(gp, gp.gender === 'male' ? 'Ông nội' : 'Bà nội')}
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                      {tree5.maternalGrandparents.length > 0 && (
                        <div className="flex items-center gap-1.5 p-2 rounded-2xl bg-[#FCFBF8] border border-[#EFECE4]">
                          {tree5.maternalGrandparents.map((gp, idx) => (
                            <React.Fragment key={gp.id}>
                              {idx > 0 && (
                                <span
                                  className="w-4 border-t-2 border-dashed border-amber-800/40 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              {renderV1NodeCard(
                                gp,
                                gp.gender === 'male' ? 'Ông ngoại' : 'Bà ngoại',
                                'spouse'
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="w-0.5 h-7 bg-[#C5BBA8]" aria-hidden="true" />
                </>
              )}

              {/* TIER 2: CHA MẸ & TOÀN BỘ CÔ CHÚ BÁC */}
              {hasTier2 && (
                <>
                  <div className="w-full flex flex-col items-center gap-2.5">
                    <span className="px-3 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E1D6] text-[11px] font-semibold text-stone-600">
                      Tầng 2 · Bậc Cha Mẹ &amp; Cô Chú Bác (Đời{' '}
                      {Math.max(1, tree5.focus.generation - 1)})
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      {(tree5.father || tree5.mother) && (
                        <div className="flex items-center gap-1.5 p-2 rounded-2xl bg-[#F9F7F2] border border-emerald-900/20">
                          {tree5.father && renderV1NodeCard(tree5.father, 'Cha')}
                          {tree5.father && tree5.mother && (
                            <span
                              className="w-4 border-t-2 border-dashed border-amber-800/50 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          {tree5.mother && renderV1NodeCard(tree5.mother, 'Mẹ', 'spouse')}
                        </div>
                      )}
                      {v1ShowParentSiblings && tree5.parentSiblings.length > 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-2 pl-3 border-l-2 border-dashed border-[#DCD6CA]">
                          {tree5.parentSiblings.map((ps) =>
                            renderV1NodeCard(
                              ps,
                              ps.gender === 'male' ? 'Bác / Chú' : 'Cô / Bác gái'
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="w-0.5 h-7 bg-[#C5BBA8]" aria-hidden="true" />
                </>
              )}

              {/* TIER 3: TRỤC TRUNG TÂM (ANH CHỊ — NHÂN VẬT CHÍNH + HÔN PHỐI — EM) */}
              <div className="w-full flex flex-col items-center gap-2.5 py-3.5 px-4 rounded-2xl bg-[#F7F4ED] border border-emerald-900/20">
                <span className="px-3 py-0.5 rounded-full bg-emerald-900 text-white text-[11px] font-semibold">
                  Tầng 3 · Trục trung tâm ({getDoiLabel(tree5.focus)})
                </span>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {tree5.olderSiblings.map((s) =>
                    renderV1NodeCard(s, s.gender === 'male' ? 'Anh ruột' : 'Chị ruột')
                  )}

                  {/* Focus + Spouses paired with dashed marriage connector */}
                  <div className="flex items-center gap-1.5 p-2 rounded-2xl bg-white/80 border border-emerald-900/25 shadow-2xs">
                    {renderV1NodeCard(tree5.focus, 'Trung tâm', 'focus')}
                    {v1ShowSpouses &&
                      tree5.spouses.map((sp) => (
                        <React.Fragment key={sp.id}>
                          <span
                            className="w-4 border-t-2 border-dashed border-amber-800/50 shrink-0"
                            aria-hidden="true"
                          />
                          {renderV1NodeCard(
                            sp,
                            sp.gender === 'male' ? 'Chồng' : 'Vợ',
                            'spouse'
                          )}
                        </React.Fragment>
                      ))}
                  </div>

                  {tree5.youngerSiblings.map((s) =>
                    renderV1NodeCard(s, s.gender === 'male' ? 'Em trai' : 'Em gái')
                  )}
                </div>
              </div>

              {/* TIER 4 & TIER 5: BẬC CON & BẬC CHÁU WITH ORTHOGONAL BRANCH RAIL */}
              {tree5.children.length > 0 && (
                <>
                  <div className="w-0.5 h-7 bg-[#C5BBA8]" aria-hidden="true" />
                  <div className="w-full flex flex-col items-center gap-3">
                    <span className="px-3 py-0.5 rounded-full bg-[#F5F2EB] border border-[#E6E1D6] text-[11px] font-semibold text-stone-600">
                      Tầng 4{hasTier5 ? ' & Tầng 5' : ''} · Bậc Con (Đời{' '}
                      {tree5.focus.generation + 1} · {tree5.children.length} người)
                    </span>

                    <div className="relative flex flex-wrap items-start justify-center gap-5 pt-2">
                      {tree5.children.length > 1 && (
                        <div
                          aria-hidden="true"
                          className="hidden sm:block absolute top-0 left-12 right-12 h-0.5 bg-[#C5BBA8]"
                        />
                      )}

                      {tree5.children.map((ch) => (
                        <div key={ch.member.id} className="flex flex-col items-center">
                          <div
                            className="hidden sm:block w-0.5 h-3.5 bg-[#C5BBA8] -mt-2 mb-1"
                            aria-hidden="true"
                          />
                          <div className="flex items-center justify-center gap-1.5">
                            {renderV1NodeCard(
                              ch.member,
                              ch.member.gender === 'male' ? 'Con trai' : 'Con gái'
                            )}
                            {v1ShowSpouses &&
                              ch.spouses.map((sp) => (
                                <React.Fragment key={sp.id}>
                                  <span
                                    className="w-3 border-t-2 border-dashed border-amber-800/40 shrink-0"
                                    aria-hidden="true"
                                  />
                                  {renderV1NodeCard(
                                    sp,
                                    sp.gender === 'female' ? 'Con dâu' : 'Con rể',
                                    'spouse'
                                  )}
                                </React.Fragment>
                              ))}
                          </div>

                          {ch.grandchildren.length > 0 && (
                            <div className="flex flex-col items-center mt-1">
                              <div className="w-0.5 h-5 bg-[#C5BBA8]" aria-hidden="true" />
                              <div className="relative flex flex-wrap items-center justify-center gap-2 pt-2 px-2">
                                {ch.grandchildren.length > 1 && (
                                  <div
                                    aria-hidden="true"
                                    className="hidden sm:block absolute top-0 left-8 right-8 h-0.5 bg-[#D4CCBD]"
                                  />
                                )}
                                {ch.grandchildren.map((gc) =>
                                  renderV1NodeCard(
                                    gc,
                                    ch.member.gender === 'male' ? 'Cháu nội' : 'Cháu ngoại'
                                  )
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {hasTier5 && (
                      <p className="text-xs text-stone-400 pt-1">
                        Hiển thị trọn vẹn 5 thế hệ tới bậc Cháu (Đời {tree5.focus.generation + 2})
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* ==================== MODE V2: CÂY ĐA THẾ HỆ TIDY TREE ==================== */}
      {mode === 'v2' && (
        <div className="space-y-3">
          {/* Row 1: Search-and-Highlight + Orientation + Display Toggles */}
          <div className="bg-white border border-[#E6E1D6] rounded-2xl p-3 sm:p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              {/* Instant Search & Bloodline Highlight */}
              <div className="relative flex-1 max-w-md">
                <label htmlFor="treev2-search" className="sr-only">
                  Tìm và chiếu sáng tuyến huyết thống trên cây đa thế hệ
                </label>
                <Search
                  className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="treev2-search"
                  type="text"
                  value={v2Search}
                  onFocus={() => setShowSearchDropdown(true)}
                  onBlur={() => window.setTimeout(() => setShowSearchDropdown(false), 180)}
                  onChange={(e) => {
                    setV2Search(e.target.value);
                    setShowSearchDropdown(true);
                  }}
                  placeholder="Tìm thành viên để chiếu sáng huyết thống..."
                  className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FBF9F5] text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-none focus:border-emerald-800"
                />
                {v2Search && (
                  <button
                    type="button"
                    onClick={() => {
                      setV2Search('');
                      setHighlightTargetId(null);
                    }}
                    aria-label="Xóa tìm kiếm chiếu sáng"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {showSearchDropdown && v2SearchResults.length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Kết quả tìm kiếm trên cây"
                    className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#D8D1C4] rounded-xl shadow-lg divide-y divide-[#F0ECE3] max-h-64 overflow-y-auto"
                  >
                    {v2SearchResults.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleHighlightSearchPick(m)}
                        className="w-full px-3 py-2 text-left hover:bg-[#F9F7F2] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-stone-900 truncate">
                            {m.fullName}
                          </p>
                          <p className="text-xs text-stone-500 truncate">
                            {getDoiLabel(m)} · {m.branch}
                            {m.birthYear ? ` · ${m.birthYear}` : ''}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-stone-400 shrink-0">
                          {m.id}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Orientation + Display Options */}
              <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2">
                <div
                  role="group"
                  aria-label="Hướng sơ đồ cây V2"
                  className="inline-flex items-center rounded-lg border border-[#D8D1C4] bg-[#F9F7F2] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, orientation: 'vertical' }))}
                    aria-pressed={prefs.orientation === 'vertical'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      prefs.orientation === 'vertical'
                        ? 'bg-emerald-900 text-white'
                        : 'text-stone-700 hover:text-stone-950'
                    }`}
                  >
                    <Rows2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Dọc</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, orientation: 'horizontal' }))}
                    aria-pressed={prefs.orientation === 'horizontal'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      prefs.orientation === 'horizontal'
                        ? 'bg-emerald-900 text-white'
                        : 'text-stone-700 hover:text-stone-950'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ngang</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMobileTools((s) => !s)}
                  aria-expanded={showMobileTools}
                  className="sm:hidden inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showMobileTools ? 'Ẩn công cụ' : 'Tùy chọn cây'}</span>
                </button>

                <div
                  className={`${showMobileTools ? 'flex' : 'hidden'} sm:flex flex-wrap items-center gap-2`}
                >
                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, showSpouses: !p.showSpouses }))}
                    aria-pressed={prefs.showSpouses}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      prefs.showSpouses
                        ? 'bg-emerald-50 border-emerald-800/40 text-emerald-950'
                        : 'bg-white border-[#D8D1C4] text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    Vợ / chồng
                  </button>

                  <button
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, patrilinealOnly: !p.patrilinealOnly }))}
                    aria-pressed={prefs.patrilinealOnly}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      prefs.patrilinealOnly
                        ? 'bg-amber-50 border-amber-800/40 text-amber-950'
                        : 'bg-white border-[#D8D1C4] text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    Chỉ phụ hệ
                  </button>

                  <button
                    type="button"
                    data-testid="v2-compact-toggle"
                    onClick={() => setPrefs((p) => ({ ...p, compact: !p.compact }))}
                    aria-pressed={prefs.compact}
                    className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      prefs.compact
                        ? 'bg-emerald-900 border-emerald-900 text-white'
                        : 'bg-white border-[#D8D1C4] text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{prefs.compact ? 'Hiện thẻ đầy đủ' : 'Rút gọn tròn'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Row 2: Root Navigation + Expand/Collapse + Zoom */}
            <div
              className={`${
                showMobileTools ? 'flex' : 'hidden'
              } sm:flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0ECE3]`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!v2RootParentId}
                  onClick={handleStepRootUp}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lên 1 đời gốc</span>
                </button>

                <button
                  type="button"
                  onClick={handleRootFounder}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-800" aria-hidden="true" />
                  <span>Từ cụ Thủy tổ</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetToFocusBranch}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                  <span>Về nhánh đang chọn</span>
                </button>

                <button
                  type="button"
                  disabled={!v2Layout.hasExpandableNodes}
                  onClick={handleExpandOneMore}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mở +1 đời</span>
                </button>

                <button
                  type="button"
                  onClick={handleCollapseDefault}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EFECE4] text-xs font-medium text-stone-800 hover:bg-stone-200 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thu mặc định</span>
                </button>

                {/* Generation Depth Selector */}
                <label className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-700 whitespace-nowrap">
                  <span className="text-stone-500">Độ sâu:</span>
                  <select
                    aria-label="Chọn số thế hệ hiển thị trên cây"
                    value={v2MaxDepth}
                    onChange={(e) => {
                      setV2MaxDepth(Number(e.target.value));
                      setExpandedMap({});
                      setCollapsedMap({});
                    }}
                    className="bg-transparent font-semibold text-stone-900 focus:outline-none cursor-pointer tabular-nums"
                  >
                    <option value={2}>3 đời</option>
                    <option value={4}>5 đời</option>
                    <option value={6}>7 đời</option>
                    <option value={9}>10 đời</option>
                    <option value={20}>Toàn bộ</option>
                  </select>
                </label>
              </div>

              {/* Zoom, Minimap & Large-Format Print Studio Controls */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <div
                  className="inline-flex items-center rounded-lg border border-[#D8D1C4] bg-white divide-x divide-[#E6E1D6]"
                  role="group"
                  aria-label="Điều chỉnh thu phóng cây V2"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setV2Zoom((z) =>
                        Number(Math.max(TREE_V2_CFG.MIN_ZOOM, z - 0.12).toFixed(2))
                      )
                    }
                    aria-label="Thu nhỏ cây V2"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-xs font-mono text-stone-700 tabular-nums">
                    {Math.round(v2Zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setV2Zoom((z) =>
                        Number(Math.min(TREE_V2_CFG.MAX_ZOOM, z + 0.12).toFixed(2))
                      )
                    }
                    aria-label="Phóng to cây V2"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => fitV2ToViewport(true)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                >
                  Vừa khung
                </button>

                <button
                  type="button"
                  onClick={() => setShowMinimap((v) => !v)}
                  aria-pressed={showMinimap}
                  className={`hidden sm:inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                    showMinimap
                      ? 'border-emerald-900/30 bg-emerald-50 text-emerald-950'
                      : 'border-[#D8D1C4] bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bản đồ nhỏ</span>
                </button>

                <button
                  type="button"
                  data-testid="treev2-print-studio-btn"
                  onClick={() => setShowPrintStudio(true)}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg bg-emerald-900 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>In &amp; Xuất khổ lớn</span>
                </button>
              </div>
            </div>

            {exportNotice && (
              <div
                role="status"
                className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-900/20 text-xs font-medium text-emerald-950"
              >
                {exportNotice}
              </div>
            )}

            {/* Active Highlight Status Strip */}
            {highlightTargetMember && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FDF7E7] border border-amber-800/25 text-xs text-amber-950">
                <span>
                  Đang chiếu sáng tuyến huyết thống:{' '}
                  <strong>{highlightTargetMember.fullName}</strong> (
                  {getDoiLabel(highlightTargetMember)})
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => centerOnV2Node(highlightTargetMember.id)}
                    className="font-semibold text-emerald-900 hover:underline cursor-pointer"
                  >
                    Căn giữa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHighlightTargetId(null);
                      setV2Search('');
                    }}
                    className="font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Bỏ chiếu sáng
                  </button>
                </div>
              </div>
            )}

            {v2Layout.truncated && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-800/25 rounded-lg px-3 py-2">
                Cây vượt quá giới hạn hiển thị {TREE_V2_CFG.MAX_RENDER_NODES} nhánh cùng lúc. Hãy chọn
                gốc gần hơn hoặc bật <strong>Chỉ phụ hệ</strong> để xem chi tiết.
              </p>
            )}
          </div>

          {/* Interactive Pan & Zoom Tidy Tree Canvas */}
          <div
            ref={viewportRef}
            data-testid="treev2-viewport"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onWheel={handleWheelZoom}
            className={`relative h-[520px] sm:h-[600px] w-full overflow-hidden rounded-2xl border border-[#E6E1D6] bg-[#FCFBF8] select-none touch-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {/* Subtle paper grid background */}
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-40 pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(#D8D1C4 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
            />

            {/* Transformed Stage */}
            <div
              style={{
                width: `${v2Layout.width}px`,
                height: `${v2Layout.height}px`,
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${v2Zoom})`,
                transformOrigin: '0 0',
              }}
              className="relative will-change-transform"
            >
              {/* Layer 1: Cubic Bezier SVG Edges */}
              <svg
                width={v2Layout.width}
                height={v2Layout.height}
                className="absolute inset-0 pointer-events-none overflow-visible"
                aria-hidden="true"
              >
                {v2Layout.edges.map((edge) => (
                  <path
                    key={edge.id}
                    d={edge.pathD}
                    fill="none"
                    stroke={edge.isHighlight ? '#D97706' : '#BDB5A6'}
                    strokeWidth={edge.isHighlight ? 2.6 : 1.5}
                    strokeLinecap="round"
                  />
                ))}
                {/* Couple connector bars */}
                {v2Layout.nodes.map((node) => {
                  if (!node.spouse) return null;
                  if (v2Layout.orientation === 'vertical') {
                    const x1 = prefs.compact
                      ? node.primaryX + node.primaryW / 2 + 24
                      : node.primaryX + node.primaryW;
                    const x2 = prefs.compact
                      ? node.spouseX + node.spouseW / 2 - 21
                      : node.spouseX;
                    const y = prefs.compact
                      ? node.primaryY + 26
                      : node.primaryY + node.primaryH / 2;
                    return (
                      <line
                        key={`cp-${node.id}`}
                        x1={x1}
                        y1={y}
                        x2={x2}
                        y2={y}
                        stroke={node.isHighlighted ? '#D97706' : '#C9C0B1'}
                        strokeWidth={1.5}
                        strokeDasharray="3 2"
                      />
                    );
                  }
                  const x = prefs.compact
                    ? node.primaryX + node.primaryW / 2
                    : node.primaryX + 20;
                  const y1 = node.primaryY + node.primaryH;
                  const y2 = node.spouseY;
                  return (
                    <line
                      key={`cp-${node.id}`}
                      x1={x}
                      y1={y1}
                      x2={x}
                      y2={y2}
                      stroke={node.isHighlighted ? '#D97706' : '#C9C0B1'}
                      strokeWidth={1.5}
                      strokeDasharray="3 2"
                    />
                  );
                })}
              </svg>

              {/* Layer 2: Positioned Couple Cards OR Circular Compact Medallions */}
              {v2Layout.nodes.map((node) => {
                const isRoot = node.id === v2Layout.rootId;
                const isTarget = node.id === highlightTargetId;
                const isCompactCard = prefs.compact;
                const lifeStr = node.member.birthYear
                  ? node.member.isLiving
                    ? `${node.member.birthYear}`
                    : `${node.member.birthYear}–${node.member.deathYear ?? '?'}`
                  : node.member.isLiving
                    ? 'Còn sống'
                    : 'Đã mất';

                return (
                  <React.Fragment key={node.id}>
                    {/* Primary Bloodline Node */}
                    {isCompactCard ? (
                      <button
                        type="button"
                        data-compact-circle="true"
                        title={`${node.member.fullName} · ${node.lineage?.doiLabel ?? `Đời ${node.member.generation}`} · ${lifeStr}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewMember(node.member);
                        }}
                        style={{
                          left: `${node.primaryX}px`,
                          top: `${node.primaryY}px`,
                          width: `${node.primaryW}px`,
                          height: `${node.primaryH}px`,
                        }}
                        className="group absolute flex flex-col items-center justify-start pt-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 rounded-xl"
                      >
                        <span
                          className={`w-12 h-12 rounded-full border-2 flex items-center justify-center overflow-hidden transition-transform group-hover:scale-105 ${
                            isTarget
                              ? 'bg-[#FFFBEB] border-amber-600 text-amber-950 ring-2 ring-amber-500/40 shadow-md'
                              : isRoot
                                ? 'bg-emerald-900 border-emerald-950 text-white shadow-sm'
                                : node.isHighlighted
                                  ? 'bg-[#FDF8EC] border-amber-700 text-stone-900'
                                  : node.member.gender === 'male'
                                    ? 'bg-white border-emerald-900/55 text-emerald-950'
                                    : 'bg-white border-rose-800/45 text-rose-950'
                          }`}
                        >
                          {node.member.photoUrl ? (
                            <img
                              src={node.member.photoUrl}
                              alt={node.member.fullName}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="font-serif text-xs font-bold">
                              {getCompactInitials(node.member.fullName)}
                            </span>
                          )}
                        </span>
                        <span className="mt-1 font-serif text-[11px] font-semibold text-stone-900 truncate max-w-[84px] leading-tight">
                          {getCompactShortName(node.member.fullName)}
                        </span>
                        <span className="text-[9.5px] font-mono text-stone-500 tabular-nums leading-tight">
                          Đ{node.lineage?.effectiveDoi ?? node.member.generation}
                          {node.member.birthYear ? ` · ${node.member.birthYear}` : ''}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewMember(node.member);
                        }}
                        style={{
                          left: `${node.primaryX}px`,
                          top: `${node.primaryY}px`,
                          width: `${node.primaryW}px`,
                          height: `${node.primaryH}px`,
                        }}
                        className={`absolute text-left rounded-xl border px-2.5 py-1.5 flex flex-col justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 ${
                          isTarget
                            ? 'bg-[#FFFBEB] border-amber-600 shadow-md ring-2 ring-amber-500/40'
                            : isRoot
                              ? 'bg-emerald-900 text-white border-emerald-950 shadow-sm'
                              : node.isHighlighted
                                ? 'bg-[#FDF8EC] border-amber-700/70 text-stone-900'
                                : node.member.isLiving
                                  ? 'bg-white border-[#D9D2C5] text-stone-900 hover:border-emerald-800'
                                  : 'bg-[#F6F3EC] border-[#D8D1C4] text-stone-800 hover:border-stone-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-[10px] font-medium truncate ${
                              isRoot && !isTarget ? 'text-emerald-200' : 'text-stone-500'
                            }`}
                          >
                            {node.lineage?.doiLabel ?? `Đời ${node.member.generation}`}
                          </span>
                          <span
                            className={`text-[10px] font-mono tabular-nums shrink-0 ${
                              isRoot && !isTarget ? 'text-emerald-200' : 'text-stone-400'
                            }`}
                          >
                            {lifeStr}
                          </span>
                        </div>
                        <p
                          className={`font-serif font-semibold truncate leading-snug text-[13.5px] ${
                            isRoot && !isTarget ? 'text-white' : 'text-stone-900'
                          }`}
                        >
                          {node.member.fullName}
                        </p>
                        <p
                          className={`text-[10px] truncate ${
                            isRoot && !isTarget ? 'text-emerald-100/80' : 'text-stone-500'
                          }`}
                        >
                          {node.member.branch}
                          {!node.member.isLiving && node.member.lunarMemorialDate
                            ? ` · Giỗ ${node.member.lunarMemorialDate}`
                            : ''}
                        </p>
                      </button>
                    )}

                    {/* Primary Spouse Node */}
                    {node.spouse &&
                      (isCompactCard ? (
                        <button
                          type="button"
                          data-compact-circle="true"
                          title={`${node.spouse.fullName} (${node.spouse.gender === 'female' ? 'Vợ' : 'Chồng'})`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewMember(node.spouse);
                          }}
                          style={{
                            left: `${node.spouseX}px`,
                            top: `${node.spouseY}px`,
                            width: `${node.spouseW}px`,
                            height: `${node.spouseH}px`,
                          }}
                          className="group absolute flex flex-col items-center justify-start pt-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 rounded-xl"
                        >
                          <span
                            className={`w-[42px] h-[42px] rounded-full border-2 flex items-center justify-center overflow-hidden transition-transform group-hover:scale-105 ${
                              node.spouse.id === highlightTargetId
                                ? 'bg-[#FFFBEB] border-amber-600 text-amber-950 ring-2 ring-amber-500/40'
                                : 'bg-[#FAF6EE] border-amber-800/45 text-amber-950'
                            }`}
                          >
                            {node.spouse.photoUrl ? (
                              <img
                                src={node.spouse.photoUrl}
                                alt={node.spouse.fullName}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-serif text-[11px] font-semibold">
                                {getCompactInitials(node.spouse.fullName)}
                              </span>
                            )}
                          </span>
                          <span className="mt-1 font-serif text-[10.5px] font-medium text-stone-800 truncate max-w-[74px] leading-tight">
                            {getCompactShortName(node.spouse.fullName)}
                          </span>
                          <span className="text-[9px] text-amber-900/80 leading-tight">
                            {node.spouse.gender === 'female' ? 'Vợ' : 'Chồng'}
                            {node.extraSpousesCount > 0 ? `+${node.extraSpousesCount}` : ''}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewMember(node.spouse);
                          }}
                          style={{
                            left: `${node.spouseX}px`,
                            top: `${node.spouseY}px`,
                            width: `${node.spouseW}px`,
                            height: `${node.spouseH}px`,
                          }}
                          className={`absolute text-left rounded-xl border px-2.5 py-1 flex flex-col justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-800 ${
                            node.spouse.id === highlightTargetId
                              ? 'bg-[#FFFBEB] border-amber-600 ring-2 ring-amber-500/40'
                              : 'bg-[#FAF6EE] border-amber-900/25 text-stone-900 hover:border-amber-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] text-amber-900/80 truncate">
                              {node.spouse.gender === 'female' ? 'Vợ' : 'Chồng'}
                              {node.extraSpousesCount > 0 ? ` (+${node.extraSpousesCount})` : ''}
                            </span>
                            {node.spouse.birthYear && (
                              <span className="text-[10px] font-mono text-stone-400 tabular-nums shrink-0">
                                {node.spouse.birthYear}
                              </span>
                            )}
                          </div>
                          <p className="font-serif font-medium truncate leading-tight text-[12.5px] text-stone-900">
                            {node.spouse.fullName}
                          </p>
                        </button>
                      ))}

                    {/* Per-node Expand / Collapse Control */}
                    {node.totalChildrenCount > 0 && !node.hiddenByPatrilineal && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleNodeExpand(node);
                        }}
                        aria-label={
                          node.isExpanded
                            ? `Thu gọn nhánh con của ${node.member.fullName}`
                            : `Mở rộng ${node.hiddenChildrenCount} người con của ${node.member.fullName}`
                        }
                        style={
                          v2Layout.orientation === 'vertical'
                            ? {
                                left: `${
                                  (node.spouse
                                    ? node.x + node.primaryW + node.coupleGap / 2
                                    : node.x + node.primaryW / 2) - 18
                                }px`,
                                top: `${node.y + node.boxH - 6}px`,
                              }
                            : {
                                left: `${node.x + node.boxW - 8}px`,
                                top: `${node.y + node.primaryH / 2 - 11}px`,
                              }
                        }
                        className={`absolute z-10 h-[20px] min-w-[34px] px-1.5 rounded-full border text-[10px] font-mono font-semibold inline-flex items-center justify-center gap-0.5 shadow-xs transition-colors cursor-pointer ${
                          node.isExpanded
                            ? 'bg-white border-[#CFC7B8] text-stone-600 hover:bg-stone-100'
                            : 'bg-emerald-900 border-emerald-950 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {node.isExpanded ? (
                          <Minus className="w-2.5 h-2.5" aria-hidden="true" />
                        ) : (
                          <>
                            <Plus className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>{node.hiddenChildrenCount}</span>
                          </>
                        )}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Quiet Canvas Legend Overlay (Bottom-Left) */}
            <div className="pointer-events-none absolute bottom-3 left-3 hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-white/90 border border-[#E6E1D6] text-[11px] text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-900 inline-block" />
                Gốc hiện tại
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FAF6EE] border border-amber-800/50 inline-block" />
                Hôn phối
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-600 inline-block" />
                Tuyến chiếu sáng
              </span>
              <span className="text-stone-400">Giữ Ctrl + Cuộn để thu phóng</span>
            </div>

            {/* Interactive Multi-Generation Minimap (Bottom-Right) */}
            {showMinimap && v2Layout.totalNodes > 1 && (
              <div
                aria-label="Bản đồ thu nhỏ điều hướng cây phả hệ"
                className="hidden sm:block absolute bottom-3 right-3 w-[196px] rounded-xl bg-white/95 border border-[#D8D1C4] p-2 shadow-sm"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between text-[10px] text-stone-500 mb-1 px-0.5 tabular-nums">
                  <span className="font-medium text-stone-700">Toàn cảnh nhánh</span>
                  <span>
                    {v2Layout.totalNodes} nút · {v2Layout.maxRenderedDepth + 1} đời
                  </span>
                </div>
                {(() => {
                  const mmW = 180;
                  const mmH = 92;
                  const scale = Math.min(
                    mmW / Math.max(1, v2Layout.width),
                    mmH / Math.max(1, v2Layout.height)
                  );
                  const vw = viewportRef.current?.clientWidth || 900;
                  const vh = viewportRef.current?.clientHeight || 540;
                  const viewX = (-pan.x / v2Zoom) * scale;
                  const viewY = (-pan.y / v2Zoom) * scale;
                  const viewW = (vw / v2Zoom) * scale;
                  const viewH = (vh / v2Zoom) * scale;

                  const jumpFromClick = (e: React.MouseEvent<SVGSVGElement>) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const clickX = (e.clientX - rect.left) / scale;
                    const clickY = (e.clientY - rect.top) / scale;
                    setPan({
                      x: Math.round(vw / 2 - clickX * v2Zoom),
                      y: Math.round(vh / 2 - clickY * v2Zoom),
                    });
                  };

                  return (
                    <svg
                      width={mmW}
                      height={mmH}
                      viewBox={`0 0 ${mmW} ${mmH}`}
                      onClick={jumpFromClick}
                      className="rounded-lg bg-[#FAF8F4] border border-[#E7E2D7] cursor-crosshair block"
                    >
                      {v2Layout.nodes.map((n) => (
                        <rect
                          key={`mm-${n.id}`}
                          x={n.x * scale}
                          y={n.y * scale}
                          width={Math.max(3, n.boxW * scale)}
                          height={Math.max(2.5, n.boxH * scale)}
                          rx={prefs.compact ? 4 : 1}
                          fill={
                            n.isHighlighted
                              ? '#D97706'
                              : n.id === v2RootId
                                ? '#064E3B'
                                : '#78716C'
                          }
                          opacity={n.isHighlighted || n.id === v2RootId ? 0.95 : 0.55}
                        />
                      ))}
                      <rect
                        x={Math.max(0, Math.min(mmW - 12, viewX))}
                        y={Math.max(0, Math.min(mmH - 12, viewY))}
                        width={Math.max(12, Math.min(mmW, viewW))}
                        height={Math.max(12, Math.min(mmH, viewH))}
                        fill="#064E3B"
                        fillOpacity={0.1}
                        stroke="#064E3B"
                        strokeWidth={1.2}
                        rx={2}
                      />
                    </svg>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {showPrintStudio && (
        <TreePrintStudioModal
          layout={v2Layout}
          rootName={v2RootMember?.fullName ?? 'Đinh Xuân'}
          onClose={() => setShowPrintStudio(false)}
          onExported={(msg) => {
            setExportNotice(msg);
            window.setTimeout(() => setExportNotice(null), 4500);
          }}
        />
      )}

      {/* Selected Node Quick Preview Dialog */}
      {previewMember && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={`Xem nhanh ${previewMember.fullName}`}
          className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:w-[420px] z-40 bg-white border border-[#D8D1C4] rounded-2xl p-5 shadow-xl space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <MemberAvatar member={previewMember} size="md" />
              <div className="min-w-0">
                <p className="text-xs text-stone-500 tabular-nums">
                  {getDoiLabel(previewMember)} · {previewMember.branch}
                </p>
                <h3 className="font-serif text-lg font-semibold text-stone-900 truncate">
                  {previewMember.fullName}
                </h3>
                <p className="text-xs text-stone-600 truncate">
                  {previewMember.occupation || previewMember.province || previewMember.id}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPreviewMember(null)}
              aria-label="Đóng khung xem nhanh"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (mode === 'v2') {
                  setV2RootId(previewMember.id);
                  setExpandedMap({});
                  setCollapsedMap({});
                  setHighlightTargetId(previewMember.id);
                } else {
                  onChangeFocus(previewMember.id);
                }
                setPreviewMember(null);
              }}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 transition-colors cursor-pointer"
            >
              {mode === 'v2' ? 'Làm gốc Cây V2' : 'Đặt làm trung tâm'}
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectProfile(previewMember.id);
                setPreviewMember(null);
              }}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-stone-800 text-xs font-medium hover:bg-stone-50 transition-colors cursor-pointer"
            >
              Mở hồ sơ đầy đủ
            </button>
            {mode === 'v2' && (
              <button
                type="button"
                onClick={() => {
                  onChangeFocus(previewMember.id);
                  setMode('v1');
                  setPreviewMember(null);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F5F2EB] text-stone-800 text-xs font-medium hover:bg-[#EAE5D9] transition-colors cursor-pointer"
              >
                Xem Cây 5 đời
              </button>
            )}
            {onOpenKinshipWith && (
              <button
                type="button"
                onClick={() => {
                  onOpenKinshipWith(previewMember.id);
                  setPreviewMember(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F5F2EB] text-stone-800 text-xs font-medium hover:bg-[#EAE5D9] transition-colors cursor-pointer ${
                  mode === 'v1' ? 'col-span-2' : ''
                }`}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tra xưng hô</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
