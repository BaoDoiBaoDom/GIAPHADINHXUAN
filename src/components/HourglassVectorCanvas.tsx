import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  CircleDot,
  Crosshair,
  Download,
  Expand,
  Eye,
  GitBranch,
  Home,
  LayoutGrid,
  Maximize2,
  Moon,
  Shrink,
  Sun,
  UserCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { LineageInfo, Member } from '../types/genealogy';
import type {
  HourglassChip,
  HourglassLayoutResult,
  HourglassNode,
} from '../utils/hourglassTree';
import { toCircledNumber } from '../utils/genealogy';
import { exportTree5ToPng } from '../utils/tree5ExportPng';
import {
  TREE_V2_CFG,
  type TreeV2SpouseBranch,
  type TreeV2Theme,
  UNKNOWN_SPOUSE_BRANCH_ID,
} from '../utils/treeV2';

export interface HourglassVectorCanvasHandle {
  fitToViewport: () => void;
  centerOnFocus: (targetZoom?: number) => void;
  exportPng: () => Promise<void>;
}

interface HourglassVectorCanvasProps {
  layout: HourglassLayoutResult;
  focusMember: Member;
  members: Member[];
  lineageMap: Record<string, LineageInfo>;
  theme: TreeV2Theme;
  compact: boolean;
  showSpouses: boolean;
  isMobile: boolean;
  selectedMemberId: string | null;
  onSelectMember: (memberId: string | null) => void;
  onToggleChip: (chip: HourglassChip) => void;
  onToggleAncestorUp: (ancestorId: string) => void;
  onToggleParentsUp?: () => void;
  onToggleDownNode: (node: HourglassNode) => void;
  onToggleSpouseBranch: (node: HourglassNode, branch: TreeV2SpouseBranch) => void;
  onOpenQuickProfile: (memberId: string) => void;
  onSetAsFocus: (memberId: string) => void;
  onJumpToV2WithMember: (memberId: string) => void;
  onToggleTheme: () => void;
  onToggleCompact: () => void;
  canGoUpParent?: boolean;
  onGoUpParent?: () => void;
  canGoBack?: boolean;
  onGoBack?: () => void;
  canGoHome?: boolean;
  onGoHome?: () => void;
  breadcrumb?: Array<{ id: string; shortName: string }>;
  focusDoi?: number | null;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.4;
const CURRENT_YEAR = new Date().getFullYear();

const HEART_UNIT_PATH =
  'M 0 0.72 C -0.45 0.36 -1.0 -0.02 -1.0 -0.48 C -1.0 -0.84 -0.7 -1.05 -0.38 -1.05 C -0.17 -1.05 -0.04 -0.94 0 -0.8 C 0.04 -0.94 0.17 -1.05 0.38 -1.05 C 0.7 -1.05 1.0 -0.84 1.0 -0.48 C 1.0 -0.02 0.45 0.36 0 0.72 Z';

function getShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName.trim();
  return parts.slice(-2).join(' ');
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ĐX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function truncateText(text: string, maxChars: number): string {
  const t = text.trim();
  if (t.length <= maxChars) return t;
  return `${t.slice(0, Math.max(1, maxChars - 1))}…`;
}

function formatLifeShort(m: Member): string {
  if (!m.birthYear && !m.deathYear) return m.isLiving ? '' : 'Tiên tổ';
  if (!m.isLiving) return `${m.birthYear ?? '?'}–${m.deathYear ?? '?'}`;
  return `SN ${m.birthYear}`;
}

function formatLifeRich(m: Member): string {
  if (!m.birthYear && !m.deathYear) return m.isLiving ? '' : 'Đã mất (Tiên tổ)';
  if (!m.isLiving) {
    const span = `${m.birthYear ?? '?'}–${m.deathYear ?? '?'}`;
    if (m.birthYear && m.deathYear && m.deathYear >= m.birthYear) {
      const age = m.deathYear - m.birthYear;
      if (age > 0 && age < 130) return `${span} · ${age}t`;
    }
    return span;
  }
  if (m.birthYear) {
    const age = CURRENT_YEAR - m.birthYear;
    if (age > 0 && age < 125) return `SN ${m.birthYear} (${age}t)`;
    return `SN ${m.birthYear}`;
  }
  return '';
}

interface Palette {
  bg: string;
  dot: string;
  cardBg: string;
  cardDeceasedBg: string;
  cardMaternalBg: string;
  cardFocusBg: string;
  cardBorder: string;
  cardMaternalBorder: string;
  cardFocusBorder: string;
  cardSelectedBorder: string;
  spouseBg: string;
  spouseBorder: string;
  textPrimary: string;
  textSecondary: string;
  textSpouse: string;
  textPaternalRole: string;
  textMaternalRole: string;
  avatarBg: string;
  edgePaternal: string;
  edgeMaternal: string;
  edgeHighlight: string;
  edgeMaternalHighlight: string;
  heartFill: string;
  heartRing: string;
  badgeExpandBg: string;
  badgeExpandText: string;
  badgeCollapseBg: string;
  badgeCollapseBorder: string;
  badgeCollapseText: string;
  hudSurface: string;
  hudButtonHover: string;
}

function getPalette(theme: TreeV2Theme): Palette {
  if (theme === 'classic-gold') {
    return {
      bg: '#110E0B',
      dot: 'rgba(218, 178, 99, 0.14)',
      cardBg: '#1D1813',
      cardDeceasedBg: '#17130F',
      cardMaternalBg: '#221712',
      cardFocusBg: '#2D2212',
      cardBorder: '#574631',
      cardMaternalBorder: '#8A5638',
      cardFocusBorder: '#F2C15A',
      cardSelectedBorder: '#FACC15',
      spouseBg: '#261F17',
      spouseBorder: '#7B613E',
      textPrimary: '#F7E7C6',
      textSecondary: '#BFA988',
      textSpouse: '#E7CFA1',
      textPaternalRole: '#86EFAC',
      textMaternalRole: '#FDBA74',
      avatarBg: '#2B2218',
      edgePaternal: '#5A4A35',
      edgeMaternal: '#8F5D3A',
      edgeHighlight: '#F5C76B',
      edgeMaternalHighlight: '#FB923C',
      heartFill: '#F472B6',
      heartRing: '#2A1E15',
      badgeExpandBg: '#C88D2B',
      badgeExpandText: '#14100B',
      badgeCollapseBg: '#251E16',
      badgeCollapseBorder: '#695339',
      badgeCollapseText: '#E5CFA6',
      hudSurface: 'bg-[#1D1711]/92 border-[#4B3C29] text-[#F5E6C8]',
      hudButtonHover: 'hover:bg-[#2C2319]',
    };
  }
  return {
    bg: '#FBF9F5',
    dot: 'rgba(148, 134, 114, 0.16)',
    cardBg: '#FFFFFF',
    cardDeceasedBg: '#FAF8F4',
    cardMaternalBg: '#FFFBF7',
    cardFocusBg: '#064E3B',
    cardBorder: '#DDD5C7',
    cardMaternalBorder: '#E9C6A8',
    cardFocusBorder: '#064E3B',
    cardSelectedBorder: '#D97706',
    spouseBg: '#FCF7EE',
    spouseBorder: '#D9B98A',
    textPrimary: '#1C1917',
    textSecondary: '#6B655D',
    textSpouse: '#7C4F1D',
    textPaternalRole: '#047857',
    textMaternalRole: '#B45309',
    avatarBg: '#F4F1EA',
    edgePaternal: '#C7BDAE',
    edgeMaternal: '#DDA476',
    edgeHighlight: '#047857',
    edgeMaternalHighlight: '#C2410C',
    heartFill: '#E11D48',
    heartRing: '#FFF1F2',
    badgeExpandBg: '#D97706',
    badgeExpandText: '#FFFFFF',
    badgeCollapseBg: '#FFFFFF',
    badgeCollapseBorder: '#CFC6B8',
    badgeCollapseText: '#57534E',
    hudSurface: 'bg-white/94 border-[#E3DDD1] text-stone-800',
    hudButtonHover: 'hover:bg-[#F5F1E9]',
  };
}

export const HourglassVectorCanvas = React.forwardRef<
  HourglassVectorCanvasHandle,
  HourglassVectorCanvasProps
>(function HourglassVectorCanvas(
  {
    layout,
    focusMember,
    members,
    lineageMap,
    theme,
    compact,
    showSpouses,
    isMobile,
    selectedMemberId,
    onSelectMember,
    onToggleChip,
    onToggleAncestorUp,
    onToggleParentsUp,
    onToggleDownNode,
    onToggleSpouseBranch,
    onOpenQuickProfile,
    onSetAsFocus,
    onJumpToV2WithMember,
    onToggleTheme,
    onToggleCompact,
    canGoUpParent = false,
    onGoUpParent,
    canGoBack = false,
    onGoBack,
    canGoHome = false,
    onGoHome,
    breadcrumb = [],
    focusDoi = null,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [viewport, setViewport] = useState({ width: 960, height: 640 });
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [calloutAnchor, setCalloutAnchor] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    captured: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
  }>({
    active: false,
    moved: false,
    captured: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
  });

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    worldMidX: number;
    worldMidY: number;
  }>({ active: false, startDist: 0, startZoom: 1, worldMidX: 0, worldMidY: 0 });

  // Anchor camera cleanly around clicked node when expanding/collapsing branches,
  // and smartly auto-frame if the updated tree overflows the viewport.
  const pendingAnchorRef = useRef<{
    nodeId: string;
    screenX: number;
    screenY: number;
    autoFrameIfOverflow?: boolean;
  } | null>(null);

  const isGold = theme === 'classic-gold';
  const palette = useMemo(() => getPalette(theme), [theme]);

  const memberLookup = useMemo(() => {
    const map: Record<string, Member> = {};
    for (const m of members) map[m.id] = m;
    return map;
  }, [members]);

  // Measure container dynamically
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  const fitToViewport = useCallback(() => {
    const { width, height } = viewport;
    const b = layout.bounds;
    if (!b.width || !b.height || !width || !height) return;
    const padX = isMobile ? 20 : 44;
    const padY = isMobile ? 54 : 58;
    const availW = Math.max(220, width - padX * 2);
    const availH = Math.max(200, height - padY * 2);
    const rawZoom = Math.min(availW / b.width, availH / b.height);
    const maxInitialZoom = compact ? 1.12 : 1.05;
    const zoom = Math.max(MIN_ZOOM, Math.min(maxInitialZoom, rawZoom));
    const cx = b.minX + b.width / 2;
    const cy = b.minY + b.height / 2;
    setCamera({
      zoom,
      x: width / 2 - cx * zoom,
      y: height / 2 - cy * zoom + (isMobile ? 8 : 6),
    });
  }, [viewport, layout.bounds, isMobile, compact]);

  const centerOnFocus = useCallback(
    (targetZoom?: number) => {
      const fn = layout.nodeMap[layout.focusId];
      if (!fn) {
        fitToViewport();
        return;
      }
      const zoom = targetZoom ?? Math.max(0.75, Math.min(1.05, cameraRef.current.zoom));
      const cx = fn.primaryX + fn.primaryW / 2;
      const cy = fn.primaryY + fn.primaryH / 2;
      setCamera({
        zoom,
        x: viewport.width / 2 - cx * zoom,
        y: viewport.height / 2 - cy * zoom,
      });
    },
    [layout, viewport, fitToViewport]
  );

  // Auto-fit when focusId or compact mode changes; smart auto-frame when big branches overflow viewport
  const prevFitKeyRef = useRef<string>('');
  useEffect(() => {
    if (viewport.width <= 0 || viewport.height <= 0) return;
    const fitKey = `${layout.focusId}|${compact ? 'c' : 'f'}`;
    if (pendingAnchorRef.current) {
      const anchor = pendingAnchorRef.current;
      pendingAnchorRef.current = null;
      const target = layout.nodeMap[anchor.nodeId];
      if (target) {
        const z = cameraRef.current.zoom;
        const wx = target.primaryX + target.primaryW / 2;
        const wy = target.primaryY + target.primaryH / 2;
        const nextCamX = anchor.screenX - wx * z;
        const nextCamY = anchor.screenY - wy * z;

        if (anchor.autoFrameIfOverflow) {
          const b = layout.bounds;
          const sLeft = b.minX * z + nextCamX;
          const sRight = b.maxX * z + nextCamX;
          const sTop = b.minY * z + nextCamY;
          const sBottom = b.maxY * z + nextCamY;
          const margin = 20;
          const overflows =
            sLeft < -margin ||
            sRight > viewport.width + margin ||
            sTop < -margin ||
            sBottom > viewport.height + margin;
          if (overflows) {
            fitToViewport();
            return;
          }
        }

        setCamera({
          zoom: z,
          x: nextCamX,
          y: nextCamY,
        });
        return;
      }
      if (anchor.autoFrameIfOverflow) {
        fitToViewport();
        return;
      }
    }
    if (prevFitKeyRef.current !== fitKey) {
      prevFitKeyRef.current = fitKey;
      fitToViewport();
    }
  }, [layout, compact, viewport.width, viewport.height, fitToViewport]);

  const handleExportPng = useCallback(async () => {
    if (!svgRef.current || exportingPng) return;
    setExportingPng(true);
    setExportToast(null);
    try {
      const res = await exportTree5ToPng({
        svgEl: svgRef.current,
        bounds: layout.bounds,
        focusMember,
        focusDoi,
        theme,
      });
      setExportToast(res.ok ? 'Đã lưu ảnh PNG thành công!' : 'Không thể xuất ảnh PNG.');
    } catch {
      setExportToast('Có lỗi khi tạo ảnh PNG.');
    } finally {
      setExportingPng(false);
      window.setTimeout(() => setExportToast(null), 2600);
    }
  }, [exportingPng, layout.bounds, focusMember, focusDoi, theme]);

  useImperativeHandle(
    ref,
    () => ({
      fitToViewport,
      centerOnFocus,
      exportPng: handleExportPng,
    }),
    [fitToViewport, centerOnFocus, handleExportPng]
  );

  // Anchor helper before any tree mutation so canvas stays steady under user's cursor
  const captureAnchorForNode = useCallback(
    (nodeId: string, autoFrameIfOverflow = false) => {
      const n = layout.nodeMap[nodeId];
      if (!n) {
        if (autoFrameIfOverflow) {
          pendingAnchorRef.current = {
            nodeId,
            screenX: viewport.width / 2,
            screenY: viewport.height / 2,
            autoFrameIfOverflow: true,
          };
        }
        return;
      }
      const cam = cameraRef.current;
      const wx = n.primaryX + n.primaryW / 2;
      const wy = n.primaryY + n.primaryH / 2;
      pendingAnchorRef.current = {
        nodeId,
        screenX: wx * cam.zoom + cam.x,
        screenY: wy * cam.zoom + cam.y,
        autoFrameIfOverflow,
      };
    },
    [layout.nodeMap, viewport.width, viewport.height]
  );

  // Native non-passive wheel listener so mouse wheel & trackpad zoom NEVER scrolls the page
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const intensity = e.ctrlKey ? 0.0045 : 0.0014;
      const factor = Math.exp(-e.deltaY * intensity);
      setCamera((prev) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
        const wx = (sx - prev.x) / prev.zoom;
        const wy = (sy - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: sx - wx * nextZoom,
          y: sy - wy * nextZoom,
        };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handleZoomStep = useCallback(
    (delta: number) => {
      const sx = viewport.width / 2;
      const sy = viewport.height / 2;
      setCamera((prev) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * delta));
        const wx = (sx - prev.x) / prev.zoom;
        const wy = (sy - prev.y) / prev.zoom;
        return { zoom: nextZoom, x: sx - wx * nextZoom, y: sy - wy * nextZoom };
      });
    },
    [viewport]
  );

  // Keyboard shortcuts (+, -, 0 fit, Escape clear/exit fullscreen) matching Phả đồ toàn họ
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomStep(1.18);
      } else if (e.key === '-') {
        e.preventDefault();
        handleZoomStep(0.84);
      } else if (e.key === '0') {
        e.preventDefault();
        fitToViewport();
      } else if (e.key === 'Escape') {
        if (selectedMemberId) {
          onSelectMember(null);
          setCalloutAnchor(null);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleZoomStep, fitToViewport, selectedMemberId, onSelectMember, isFullscreen]);

  // Pointer Pan (with delayed setPointerCapture after >5px drag) & Pinch-to-Zoom
  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-hud-control="true"]')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const cam = cameraRef.current;
      pinchRef.current = {
        active: true,
        startDist: Math.max(10, dist),
        startZoom: cam.zoom,
        worldMidX: (midX - cam.x) / cam.zoom,
        worldMidY: (midY - cam.y) / cam.zoom,
      };
      dragRef.current.active = false;
      return;
    }

    if (pointersRef.current.size === 1) {
      dragRef.current = {
        active: true,
        moved: false,
        captured: false,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        camStartX: cameraRef.current.x,
        camStartY: cameraRef.current.y,
      };
    }
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pinchRef.current.active && pointersRef.current.size === 2) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pinchRef.current.startZoom * (dist / pinchRef.current.startDist))
      );
      setCamera({
        zoom: nextZoom,
        x: midX - pinchRef.current.worldMidX * nextZoom,
        y: midY - pinchRef.current.worldMidY * nextZoom,
      });
      return;
    }

    if (dragRef.current.active && dragRef.current.pointerId === e.pointerId) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (!dragRef.current.moved && Math.hypot(dx, dy) > 5) {
        dragRef.current.moved = true;
        if (!dragRef.current.captured) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current.captured = true;
          } catch {
            // ignore synthetic events
          }
        }
      }
      if (dragRef.current.moved) {
        setCamera((prev) => ({
          ...prev,
          x: dragRef.current.camStartX + dx,
          y: dragRef.current.camStartY + dy,
        }));
      }
    }
  }, []);

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (dragRef.current.captured && dragRef.current.pointerId === e.pointerId) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
    if (pointersRef.current.size < 2) pinchRef.current.active = false;
    if (pointersRef.current.size === 0) {
      window.setTimeout(() => {
        dragRef.current.active = false;
        dragRef.current.moved = false;
        dragRef.current.captured = false;
        dragRef.current.pointerId = null;
      }, 0);
    }
  }, []);

  const handleBackgroundDoubleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-node-hit="true"]') || target.closest('[data-hud-control="true"]')) {
      return;
    }
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    setCamera((prev) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * 1.35));
      const wx = (sx - prev.x) / prev.zoom;
      const wy = (sy - prev.y) / prev.zoom;
      return {
        zoom: nextZoom,
        x: sx - wx * nextZoom,
        y: sy - wy * nextZoom,
      };
    });
  }, []);

  // Compute selection highlight (directly connected edges & nodes when tapping any person)
  const selectedUnitId = selectedMemberId
    ? layout.memberToNodeId[selectedMemberId] ?? null
    : null;

  const selectionHighlight = useMemo(() => {
    if (!selectedUnitId) {
      return { active: false, nodeIds: new Set<string>(), edgeIds: new Set<string>() };
    }
    const nodeIds = new Set<string>([selectedUnitId]);
    const edgeIds = new Set<string>();
    for (const e of layout.edges) {
      if (e.fromId === selectedUnitId || e.toId === selectedUnitId) {
        edgeIds.add(e.id);
        nodeIds.add(e.fromId);
        nodeIds.add(e.toId);
      }
    }
    for (const b of layout.bridges) {
      if (b.leftNodeId === selectedUnitId || b.rightNodeId === selectedUnitId) {
        nodeIds.add(b.leftNodeId);
        nodeIds.add(b.rightNodeId);
      }
    }
    return { active: true, nodeIds, edgeIds };
  }, [selectedUnitId, layout.edges, layout.bridges]);

  const handleTapMember = useCallback(
    (memberId: string, anchor: { x: number; y: number; w: number; h: number }) => {
      if (selectedMemberId === memberId) {
        onSelectMember(null);
        setCalloutAnchor(null);
        return;
      }
      onSelectMember(memberId);
      setCalloutAnchor(anchor);
    },
    [selectedMemberId, onSelectMember]
  );

  // Clear callout anchor when selectedMemberId clears
  useEffect(() => {
    if (!selectedMemberId) setCalloutAnchor(null);
  }, [selectedMemberId]);

  const selectedMember = selectedMemberId ? memberLookup[selectedMemberId] ?? null : null;
  const selectedNode = selectedUnitId ? layout.nodeMap[selectedUnitId] ?? null : null;

  const calloutScreenPos = useMemo(() => {
    if (!selectedMember || !calloutAnchor) return null;
    const cx = (calloutAnchor.x + calloutAnchor.w / 2) * camera.zoom + camera.x;
    const topY = calloutAnchor.y * camera.zoom + camera.y;
    const botY = (calloutAnchor.y + calloutAnchor.h) * camera.zoom + camera.y;
    const placeBelow = topY < 138;
    const left = Math.max(12, Math.min(viewport.width - 248, cx - 118));
    const top = placeBelow
      ? Math.min(viewport.height - 132, botY + 12)
      : Math.max(52, topY - 112);
    return { left, top };
  }, [selectedMember, calloutAnchor, camera, viewport]);

  const isFarZoom = camera.zoom < 0.46;

  // Helper: render independent (+N / −) toggle button for a spouse branch
  const renderSpouseBranchToggle = (
    node: HourglassNode,
    branch: TreeV2SpouseBranch,
    stemStartX: number,
    stemStartY: number
  ) => {
    if (branch.totalChildrenCount <= 0) return null;
    const brCollapsed = branch.hiddenChildrenCount > 0;
    const brCount =
      branch.totalDescendantCount > branch.hiddenChildrenCount
        ? branch.totalDescendantCount
        : branch.hiddenChildrenCount;
    const activeChildBranchesCount = node.spouseBranches.filter(
      (b) => b.totalChildrenCount > 0
    ).length;
    const showIdxPrefix =
      !compact && branch.displayIndex > 0 && activeChildBranchesCount >= 2;
    const prefix = showIdxPrefix ? `${toCircledNumber(branch.displayIndex)} ` : '';
    const label = brCollapsed ? `${prefix}+${brCount}` : `${prefix}−`;
    const pillW = showIdxPrefix
      ? brCollapsed
        ? brCount >= 100
          ? 46
          : 40
        : 28
      : brCollapsed
        ? brCount >= 100
          ? 36
          : 30
        : 18;
    const pillH = 18;
    const stemColor =
      node.side === 'maternal' ? palette.edgeMaternal : palette.edgePaternal;

    return (
      <g key={`hg-br-tog-${branch.branchKey}`}>
        <line
          x1={stemStartX}
          y1={stemStartY}
          x2={branch.toggleX}
          y2={branch.toggleY}
          stroke={stemColor}
          strokeWidth={1.4}
          strokeLinecap="round"
          pointerEvents="none"
        />
        <g
          data-node-hit="true"
          data-spouse-branch-toggle={branch.branchKey}
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            if (dragRef.current.moved) return;
            captureAnchorForNode(node.id);
            onToggleSpouseBranch(node, branch);
          }}
        >
          <title>
            {brCollapsed
              ? `Mở nhánh ${branch.spouse ? getShortName(branch.spouse.fullName) : 'con chung'} (${brCount} hậu duệ)`
              : `Thu gọn nhánh ${branch.spouse ? getShortName(branch.spouse.fullName) : 'con chung'}`}
          </title>
          <rect
            x={branch.toggleX - pillW / 2 - 4}
            y={branch.toggleY - pillH / 2 - 4}
            width={pillW + 8}
            height={pillH + 8}
            rx={(pillH + 8) / 2}
            fill="transparent"
          />
          <rect
            x={branch.toggleX - pillW / 2}
            y={branch.toggleY - pillH / 2}
            width={pillW}
            height={pillH}
            rx={pillH / 2}
            fill={brCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBg}
            stroke={brCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBorder}
            strokeWidth={1.15}
          />
          <text
            x={branch.toggleX}
            y={branch.toggleY + 3.2}
            textAnchor="middle"
            fontSize="8.8"
            fontWeight="700"
            fill={brCollapsed ? palette.badgeExpandText : palette.badgeCollapseText}
          >
            {label}
          </text>
        </g>
      </g>
    );
  };

  // Helper: render single downward (+N / −) toggle for non-cluster nodes
  const renderDownToggle = (node: HourglassNode) => {
    if (!node.canExpandDown) return null;
    const isCollapsed = node.isCollapsedDown;
    const count =
      node.totalDownCount > node.hiddenDownCount
        ? node.totalDownCount
        : node.hiddenDownCount;
    const tx = node.x + node.boxW / 2;
    const ty = node.y + node.boxH + (compact ? 13 : 11);
    const pillW = isCollapsed ? (count >= 100 ? 36 : 30) : 18;
    const pillH = 18;
    const stemColor =
      node.side === 'maternal' ? palette.edgeMaternal : palette.edgePaternal;

    return (
      <g key={`hg-dn-${node.id}`}>
        <line
          x1={tx}
          y1={node.y + node.boxH - (compact ? 2 : 0)}
          x2={tx}
          y2={ty}
          stroke={stemColor}
          strokeWidth={1.4}
          strokeLinecap="round"
          pointerEvents="none"
        />
        <g
          data-node-hit="true"
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            if (dragRef.current.moved) return;
            captureAnchorForNode(node.id);
            onToggleDownNode(node);
          }}
        >
          <title>
            {isCollapsed ? `Mở thêm ${count} hậu duệ` : 'Thu gọn nhánh con'}
          </title>
          <rect
            x={tx - pillW / 2 - 4}
            y={ty - pillH / 2 - 4}
            width={pillW + 8}
            height={pillH + 8}
            rx={(pillH + 8) / 2}
            fill="transparent"
          />
          <rect
            x={tx - pillW / 2}
            y={ty - pillH / 2}
            width={pillW}
            height={pillH}
            rx={pillH / 2}
            fill={isCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBg}
            stroke={isCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBorder}
            strokeWidth={1.15}
          />
          <text
            x={tx}
            y={ty + 3.2}
            textAnchor="middle"
            fontSize="8.8"
            fontWeight="700"
            fill={isCollapsed ? palette.badgeExpandText : palette.badgeCollapseText}
          >
            {isCollapsed ? `+${count}` : '−'}
          </text>
        </g>
      </g>
    );
  };

  // Helper: render semantic upward expand/collapse pills on Ancestors (↑ Nội / − Nội, ↑ Ngoại / − Ngoại, ↑ +1 đời / − Thu trên)
  // and Focus (− Đời trên)
  const renderAncestorUpToggle = (node: HourglassNode) => {
    const cx = node.primaryX + node.primaryW / 2;

    // 1. Focus node: show clean "− Đời trên" pill when parents are currently expanded
    if (node.role === 'focus') {
      if (!node.canExpandUp || !node.isExpandedUp || !onToggleParentsUp) return null;
      const pillW = 58;
      const pillH = 16;
      const btnX = cx + (compact ? 34 : 44);
      const btnY = node.y - 13;
      return (
        <g
          key={`hg-focus-up-col-${node.id}`}
          data-node-hit="true"
          data-focus-parents-collapse="true"
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            if (dragRef.current.moved) return;
            captureAnchorForNode(node.id, true);
            onToggleParentsUp();
          }}
        >
          <title>Thu gọn toàn bộ đời trên (Cha Mẹ, Ông Bà &amp; ACE)</title>
          <rect
            x={btnX - pillW / 2 - 4}
            y={btnY - pillH / 2 - 4}
            width={pillW + 8}
            height={pillH + 8}
            rx={(pillH + 8) / 2}
            fill="transparent"
          />
          <rect
            x={btnX - pillW / 2}
            y={btnY - pillH / 2}
            width={pillW}
            height={pillH}
            rx={pillH / 2}
            fill={palette.badgeCollapseBg}
            stroke={palette.badgeCollapseBorder}
            strokeWidth={1}
          />
          <text
            x={btnX}
            y={btnY + 2.8}
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={palette.badgeCollapseText}
          >
            − Đời trên
          </text>
        </g>
      );
    }

    if (node.role !== 'ancestor' || !node.canExpandUp) return null;
    // If Mẹ has Maternal Side collapsed, master +Bên ngoại chip already controls her
    if (node.tier === -1 && node.side === 'maternal' && !node.isExpandedUp) {
      const hasMasterChip = layout.chips.some((c) => c.kind === 'maternal_side');
      if (hasMasterChip) return null;
    }

    const isExpanded = node.isExpandedUp;
    const isMaternal = node.side === 'maternal';
    const isTierParents = node.tier === -1;

    if (isExpanded) {
      // Semantic collapse pill placed cleanly on the outer side of the incoming Bezier stem
      // so paired spouses (Cha/Mẹ or Ông/Bà) NEVER collide with each other or block the curve!
      const collapseLabel = isTierParents
        ? isMaternal
          ? '− Ngoại'
          : '− Nội'
        : '− Thu trên';
      const pillW = isTierParents ? (isMaternal ? 48 : 42) : 54;
      const pillH = 16;
      const placeRight = isTierParents ? isMaternal : node.member.gender === 'female';
      const offsetX = compact ? pillW / 2 + 6 : pillW / 2 + 12;
      const btnX = placeRight ? cx + offsetX : cx - offsetX;
      const btnY = node.y - 13;

      return (
        <g
          key={`hg-up-col-${node.id}`}
          data-node-hit="true"
          data-ancestor-collapse={node.id}
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            if (dragRef.current.moved) return;
            captureAnchorForNode(node.id, true);
            onToggleAncestorUp(node.id);
          }}
        >
          <title>Thu gọn đời trên của {node.member.fullName}</title>
          <rect
            x={btnX - pillW / 2 - 4}
            y={btnY - pillH / 2 - 4}
            width={pillW + 8}
            height={pillH + 8}
            rx={(pillH + 8) / 2}
            fill="transparent"
          />
          <rect
            x={btnX - pillW / 2}
            y={btnY - pillH / 2}
            width={pillW}
            height={pillH}
            rx={pillH / 2}
            fill={palette.badgeCollapseBg}
            stroke={palette.badgeCollapseBorder}
            strokeWidth={1}
          />
          <text
            x={btnX}
            y={btnY + 2.8}
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill={palette.badgeCollapseText}
          >
            {collapseLabel}
          </text>
        </g>
      );
    }

    // Collapsed ancestor with parents in DB -> clear semantic expand pill ("↑ Nội", "↑ Ngoại", or "↑ +1 đời")
    const expandLabel = isTierParents
      ? isMaternal
        ? '↑ Ngoại'
        : '↑ Nội'
      : '↑ +1 đời';
    const pillW = isTierParents ? (isMaternal ? 54 : 48) : 58;
    const pillH = 19;
    const pillY = node.y - 26;
    const fillBg = isMaternal
      ? isGold
        ? '#452614'
        : '#B45309'
      : isGold
        ? '#35291A'
        : '#064E3B';
    const strokeClr = isMaternal
      ? isGold
        ? '#FB923C'
        : '#B45309'
      : isGold
        ? '#F2C15A'
        : '#064E3B';
    const textClr = isMaternal
      ? isGold
        ? '#FDBA74'
        : '#FFFFFF'
      : isGold
        ? '#F5C76B'
        : '#FFFFFF';

    return (
      <g
        key={`hg-up-exp-${node.id}`}
        data-node-hit="true"
        data-ancestor-expand={node.id}
        className="cursor-pointer"
        onClick={(e) => {
          e.stopPropagation();
          if (dragRef.current.moved) return;
          captureAnchorForNode(node.id, true);
          onToggleAncestorUp(node.id);
        }}
      >
        <title>Mở thêm 1 đời phía trên ({node.member.fullName})</title>
        <line
          x1={cx}
          y1={pillY + pillH}
          x2={cx}
          y2={node.y + (compact ? 2 : 0)}
          stroke={isMaternal ? palette.edgeMaternal : palette.edgePaternal}
          strokeWidth={1.3}
          strokeDasharray="3 2"
          pointerEvents="none"
        />
        <rect
          x={cx - pillW / 2 - 4}
          y={pillY - 4}
          width={pillW + 8}
          height={pillH + 8}
          rx={(pillH + 8) / 2}
          fill="transparent"
        />
        <rect
          x={cx - pillW / 2}
          y={pillY}
          width={pillW}
          height={pillH}
          rx={pillH / 2}
          fill={fillBg}
          stroke={strokeClr}
          strokeWidth={1.1}
        />
        <text
          x={cx}
          y={pillY + 12.8}
          textAnchor="middle"
          fontSize="8.8"
          fontWeight="700"
          fill={textClr}
        >
          {expandLabel}
        </text>
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      data-testid="hourglass-canvas"
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-dvh select-none overflow-hidden touch-none overscroll-contain'
          : 'relative flex-1 w-full min-h-[calc(100dvh-172px)] sm:min-h-[calc(100dvh-158px)] rounded-xl sm:rounded-2xl border border-[#E3DDD1] shadow-xs overflow-hidden select-none touch-none overscroll-contain'
      }
      style={{
        backgroundColor: palette.bg,
        backgroundImage: `radial-gradient(${palette.dot} 1px, transparent 1px)`,
        backgroundSize: '20px 20px',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={handleBackgroundDoubleClick}
      onClick={(e) => {
        if (dragRef.current.moved) return;
        if (!(e.target as HTMLElement).closest('[data-node-hit="true"]')) {
          onSelectMember(null);
          setCalloutAnchor(null);
        }
      }}
    >
      {/* ==================== MAIN VECTOR SVG ==================== */}
      <svg
        ref={svgRef}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
        width={viewport.width}
        height={viewport.height}
      >
        <defs>
          <filter id="hg-gold-glow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {layout.nodes.map((node) => {
            const pCx = compact ? node.primaryX + node.primaryW / 2 : node.primaryX + 25;
            const pCy = compact ? node.primaryY + 23 : node.primaryY + node.primaryH / 2;
            const pR = compact ? 19 : 17;
            const isFusedFullCard = Boolean(
              !compact && showSpouses && node.spouse && node.compactCoupleStacked
            );
            const stripH = TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H;
            return (
              <React.Fragment key={`hg-clip-${node.id}`}>
                <clipPath id={`hg-av-${node.id}`}>
                  <circle cx={pCx} cy={pCy} r={pR} />
                </clipPath>
                {isFusedFullCard && (
                  <clipPath id={`hg-card-clip-${node.id}`}>
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.boxW}
                      height={node.boxH}
                      rx={11}
                    />
                  </clipPath>
                )}
                {compact && showSpouses && node.spouse && !node.isMultiSpouseCluster && (
                  <clipPath id={`hg-av-sp-${node.id}`}>
                    <circle cx={pCx + 15} cy={pCy + 13} r={11} />
                  </clipPath>
                )}
                {isFusedFullCard &&
                  node.spouseEntries.slice(0, 4).map((entry, spIdx) => (
                    <clipPath
                      key={`hg-sp-clip-${node.id}-${entry.spouse.id}`}
                      id={`hg-av-sp-${node.id}-${spIdx}`}
                    >
                      <circle
                        cx={node.spouseX + 18}
                        cy={node.spouseY + spIdx * stripH + stripH / 2}
                        r={9.5}
                      />
                    </clipPath>
                  ))}
                {compact &&
                  showSpouses &&
                  node.isMultiSpouseCluster &&
                  node.spouseBranches.map((br) => {
                    if (!br.spouse) return null;
                    const spCx = br.slotX + br.slotW / 2;
                    const spCy = node.y + 35;
                    return (
                      <clipPath
                        key={`hg-clsp-${node.id}-${br.spouseId}`}
                        id={`hg-av-clsp-${node.id}-${br.spouseId}`}
                      >
                        <circle cx={spCx} cy={spCy} r={11} />
                      </clipPath>
                    );
                  })}
              </React.Fragment>
            );
          })}
        </defs>

        <g transform={`translate(${camera.x.toFixed(1)}, ${camera.y.toFixed(1)}) scale(${camera.zoom.toFixed(4)})`}>
          {/* 1. SECTION LABELS ("Bên nội" / "Bên ngoại") */}
          {layout.sectionLabels.map((lbl) => (
            <text
              key={lbl.id}
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              letterSpacing="0.06em"
              fill={lbl.side === 'maternal' ? palette.textMaternalRole : palette.textPaternalRole}
              opacity={0.9}
              pointerEvents="none"
            >
              {lbl.text.toUpperCase()}
            </text>
          ))}

          {/* 2. SMOOTH CUBIC BEZIER EDGES */}
          {layout.edges.map((edge) => {
            const isHighlighted = selectionHighlight.active && selectionHighlight.edgeIds.has(edge.id);
            const isDimmed = selectionHighlight.active && !isHighlighted;
            const strokeColor =
              edge.side === 'maternal'
                ? isHighlighted
                  ? palette.edgeMaternalHighlight
                  : palette.edgeMaternal
                : isHighlighted
                  ? palette.edgeHighlight
                  : palette.edgePaternal;
            return (
              <path
                key={edge.id}
                d={edge.path}
                fill="none"
                stroke={strokeColor}
                strokeWidth={isHighlighted ? 2.6 : 1.55}
                strokeLinecap="round"
                strokeDasharray={
                  edge.kind === 'half_sibling'
                    ? '5 3.5'
                    : edge.kind === 'collateral'
                      ? undefined
                      : undefined
                }
                opacity={isDimmed ? 0.28 : 0.95}
                pointerEvents="none"
              />
            );
          })}

          {/* 3. COUPLE BRIDGES (Cha —♥— Mẹ, Ông —♥— Bà, Cụ —♥— Cụ; ⊘ if divorced) */}
          {layout.bridges.map((br) => {
            const isDimmed =
              selectionHighlight.active &&
              !selectionHighlight.nodeIds.has(br.leftNodeId) &&
              !selectionHighlight.nodeIds.has(br.rightNodeId);
            const lineClr = br.isDivorced
              ? isGold
                ? '#7A6C58'
                : '#94A3B8'
              : br.side === 'maternal'
                ? palette.edgeMaternal
                : palette.edgePaternal;
            return (
              <g key={br.id} opacity={isDimmed ? 0.3 : 1} pointerEvents="none">
                <line
                  x1={br.x1}
                  y1={br.y1}
                  x2={br.x2}
                  y2={br.y2}
                  stroke={lineClr}
                  strokeWidth={1.6}
                  strokeDasharray={br.isDivorced ? '4 3' : undefined}
                />
                <circle
                  cx={br.midX}
                  cy={br.midY}
                  r={8.5}
                  fill={br.isDivorced ? palette.cardBg : palette.heartRing}
                  stroke={br.isDivorced ? lineClr : palette.heartFill}
                  strokeWidth={1.1}
                />
                {br.isDivorced ? (
                  <g>
                    <circle
                      cx={br.midX}
                      cy={br.midY}
                      r={4}
                      fill="none"
                      stroke={lineClr}
                      strokeWidth={1.2}
                    />
                    <line
                      x1={br.midX - 2.8}
                      y1={br.midY + 2.8}
                      x2={br.midX + 2.8}
                      y2={br.midY - 2.8}
                      stroke={lineClr}
                      strokeWidth={1.2}
                    />
                  </g>
                ) : (
                  <path
                    d={HEART_UNIT_PATH}
                    transform={`translate(${br.midX}, ${br.midY + 0.5}) scale(4.2)`}
                    fill={palette.heartFill}
                  />
                )}
              </g>
            );
          })}

          {/* 4. INTERACTIVE BRANCH CHIPS (+N Cô/Bác, +N Cậu/Dì, +Bên ngoại, +N ACE, ↑ Đời trên) */}
          {layout.chips.map((chip) => {
            const isMaternal = chip.side === 'maternal';
            const isVerticalTopChip = chip.kind === 'parents_up';
            const chipBg = isVerticalTopChip
              ? isGold
                ? '#35291A'
                : '#064E3B'
              : chip.expanded
                ? palette.badgeCollapseBg
                : isMaternal
                  ? isGold
                    ? '#3A2314'
                    : '#FFF7ED'
                  : isGold
                    ? '#1A2B22'
                    : '#ECFDF5';
            const chipStroke = isVerticalTopChip
              ? isGold
                ? '#F2C15A'
                : '#064E3B'
              : chip.expanded
                ? palette.badgeCollapseBorder
                : isMaternal
                  ? isGold
                    ? '#D97706'
                    : '#EA580C'
                  : isGold
                    ? '#34D399'
                    : '#059669';
            const chipText = isVerticalTopChip
              ? isGold
                ? '#F5C76B'
                : '#FFFFFF'
              : chip.expanded
                ? palette.badgeCollapseText
                : isMaternal
                  ? isGold
                    ? '#FDBA74'
                    : '#C2410C'
                  : isGold
                    ? '#6EE7B7'
                    : '#065F46';
            const chipMidY = chip.y + chip.h / 2;
            const connectorX = isVerticalTopChip
              ? chip.x + chip.w / 2
              : chip.x < chip.anchorX
                ? chip.x + chip.w
                : chip.x;
            const connectorY = isVerticalTopChip ? chip.y + chip.h : chipMidY;

            return (
              <g
                key={chip.id}
                data-node-hit="true"
                data-hourglass-chip={chip.kind}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  if (dragRef.current.moved) return;
                  captureAnchorForNode(layout.focusId, true);
                  onToggleChip(chip);
                }}
              >
                <line
                  x1={chip.anchorX}
                  y1={chip.anchorY}
                  x2={connectorX}
                  y2={connectorY}
                  stroke={chipStroke}
                  strokeWidth={1.25}
                  strokeDasharray="3 2.5"
                  opacity={0.75}
                  pointerEvents="none"
                />
                <rect
                  x={chip.x}
                  y={chip.y}
                  width={chip.w}
                  height={chip.h}
                  rx={chip.h / 2}
                  fill={chipBg}
                  stroke={chipStroke}
                  strokeWidth={1.25}
                />
                <text
                  x={chip.x + chip.w / 2}
                  y={chipMidY + 3.4}
                  textAnchor="middle"
                  fontSize="9.4"
                  fontWeight="700"
                  fill={chipText}
                >
                  {chip.label}
                </text>
              </g>
            );
          })}

          {/* 5. NODES (COMPACT ICON TRÒN OR FULL ARCHIVAL CARDS + 1A MULTI-SPOUSE CLUSTERS) */}
          {layout.nodes.map((node) => {
            const m = node.member;
            const isFocus = node.role === 'focus';
            const isSelected = selectedMemberId === m.id;
            const isSpouseSelected = Boolean(
              selectedMemberId &&
                node.spouseEntries.some((s) => s.spouse.id === selectedMemberId)
            );
            const isDeceased = !m.isLiving;
            const isMaternal = node.side === 'maternal';
            const isDimmed =
              selectionHighlight.active && !selectionHighlight.nodeIds.has(node.id);
            const nodeOpacity = isDimmed ? 0.34 : 1;

            const roleColor = isFocus
              ? isGold
                ? '#F5C76B'
                : '#065F46'
              : isMaternal
                ? palette.textMaternalRole
                : palette.textPaternalRole;

            /* ==================== MODE A: COMPACT ICON TRÒN ==================== */
            if (compact) {
              const cx = node.primaryX + node.primaryW / 2;
              const cy = node.primaryY + 23;
              const ringColor =
                isFocus || isSelected
                  ? isGold
                    ? '#F5C76B'
                    : '#064E3B'
                  : isMaternal
                    ? isGold
                      ? '#E08E5A'
                      : '#D97706'
                    : m.gender === 'female'
                      ? isGold
                        ? '#D48C9A'
                        : '#E11D48'
                      : isGold
                        ? '#A6895B'
                        : '#047857';

              // A1: SLEEK BOTTOM-RIGHT COMPANION SPOUSE CHAIN (2+ WIVES/HUSBANDS) IN ICON TRÒN MODE
              if (showSpouses && node.isMultiSpouseCluster) {
                const unknownBranch = node.spouseBranches.find(
                  (b) => b.spouseId === UNKNOWN_SPOUSE_BRANCH_ID
                );
                const spouseBranchesOnly = node.spouseBranches.filter(
                  (b) => b.spouse !== null
                );
                const spR = 11.5;

                return (
                  <g key={node.id} opacity={nodeOpacity}>
                    {renderAncestorUpToggle(node)}

                    {/* Clean Subtle Label Backdrop Matching Single-Spouse Nodes */}
                    <rect
                      x={node.x + 2}
                      y={node.y + 45}
                      width={node.boxW - 4}
                      height={40}
                      rx={8}
                      fill={
                        isFocus
                          ? isGold
                            ? '#3A2C19'
                            : '#064E3B'
                          : isGold
                            ? '#1A150F'
                            : '#FFFFFF'
                      }
                      fillOpacity={isFocus ? 0.96 : 0.9}
                      stroke={
                        isSelected || isSpouseSelected
                          ? palette.cardSelectedBorder
                          : isFocus
                            ? isGold
                              ? '#8C6D38'
                              : '#064E3B'
                            : 'none'
                      }
                      strokeWidth={isSelected || isSpouseSelected ? 1 : 0.8}
                      pointerEvents="none"
                    />

                    {/* Primary Member Circle + Primary Name + Role */}
                    <g
                      data-node-hit="true"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current.moved) return;
                        handleTapMember(m.id, {
                          x: node.x,
                          y: node.y,
                          w: node.boxW,
                          h: node.boxH,
                        });
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        if (!isMobile && m.id !== focusMember.id) onSetAsFocus(m.id);
                      }}
                    >
                      {isFocus && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={24.5}
                          fill="none"
                          stroke={isGold ? '#F5C76B' : '#064E3B'}
                          strokeWidth={1.6}
                          strokeOpacity={0.62}
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={20}
                        fill={palette.avatarBg}
                        stroke={ringColor}
                        strokeWidth={isFocus || isSelected ? 2.3 : 1.8}
                      />
                      {m.photoUrl ? (
                        <image
                          href={m.photoUrl}
                          x={cx - 19}
                          y={cy - 19}
                          width={38}
                          height={38}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#hg-av-${node.id})`}
                          opacity={isDeceased ? 0.82 : 1}
                        />
                      ) : (
                        <text
                          x={cx}
                          y={cy + 3.8}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill={palette.textPrimary}
                        >
                          {getInitials(m.fullName)}
                        </text>
                      )}
                      {node.doi != null && (
                        <g pointerEvents="none">
                          <rect
                            x={cx + 9}
                            y={cy - 21}
                            width={22}
                            height={12.5}
                            rx={6.2}
                            fill={isGold ? '#2B2218' : '#FFFFFF'}
                            stroke={palette.cardBorder}
                            strokeWidth={0.95}
                          />
                          <text
                            x={cx + 20}
                            y={cy - 12}
                            textAnchor="middle"
                            fontSize="7.8"
                            fontWeight="700"
                            fill={isGold ? '#F2C15A' : '#44403C'}
                          >
                            Đ{node.doi}
                          </text>
                        </g>
                      )}
                      <text
                        x={node.x + node.boxW / 2}
                        y={node.y + 56.5}
                        textAnchor="middle"
                        fontSize="9.6"
                        fontWeight="700"
                        fill={isFocus && !isGold ? '#FFFFFF' : palette.textPrimary}
                      >
                        {truncateText(getShortName(m.fullName), 14)}
                      </text>
                      {spouseBranchesOnly.length > 0 && (
                        <text
                          x={node.x + node.boxW / 2}
                          y={node.y + 70}
                          textAnchor="middle"
                          fontSize="8.1"
                          fontWeight="600"
                          fill={
                            isSpouseSelected
                              ? palette.cardSelectedBorder
                              : isFocus && !isGold
                                ? '#D1FAE5'
                                : palette.textSpouse
                          }
                        >
                          {(() => {
                            const parts = spouseBranchesOnly.map(
                              (b) =>
                                `${b.isDivorced ? '⊘ ' : ''}${getShortName(b.spouse!.fullName)}`
                            );
                            const raw = `${
                              spouseBranchesOnly[0]?.isDivorced ? '' : '& '
                            }${parts.join(', ')}`;
                            const maxChars = Math.max(18, Math.floor((node.boxW - 8) / 4.8));
                            return truncateText(raw, maxChars);
                          })()}
                        </text>
                      )}
                      <text
                        x={node.x + node.boxW / 2}
                        y={node.y + 82}
                        textAnchor="middle"
                        fontSize="7.7"
                        fontWeight="600"
                        fill={isFocus && !isGold ? '#FDE68A' : roleColor}
                      >
                        {truncateText(
                          node.halfSiblingTag
                            ? `${node.roleLabel} · ${node.halfSiblingTag}`
                            : node.roleLabel,
                          18
                        )}
                      </text>
                    </g>

                    {unknownBranch &&
                      renderSpouseBranchToggle(
                        node,
                        unknownBranch,
                        unknownBranch.toggleX,
                        node.y + node.boxH - 2
                      )}

                    {/* Background cutout halos painted first so kissing spouse rims stay 100% unbroken */}
                    {spouseBranchesOnly.map((br) => (
                      <circle
                        key={`hg-clsp-halo-${br.branchKey}`}
                        cx={br.slotX + br.slotW / 2}
                        cy={node.y + 35}
                        r={spR + 1.8}
                        fill={palette.bg}
                        pointerEvents="none"
                      />
                    ))}

                    {/* Compact Bottom-Right Companion Spouses With Kissing Rims */}
                    {spouseBranchesOnly.map((br) => {
                      const sp = br.spouse!;
                      const brSelected = selectedMemberId === sp.id;
                      const spCx = br.slotX + br.slotW / 2;
                      const spCy = node.y + 35; // cy + 12: exact same bottom-right level as single-spouse!
                      const spRing = brSelected
                        ? palette.cardSelectedBorder
                        : br.isDivorced
                          ? isGold
                            ? '#8A7B66'
                            : '#94A3B8'
                          : sp.gender === 'female'
                            ? isGold
                              ? '#D48C9A'
                              : '#E11D48'
                            : isGold
                              ? '#D6A55C'
                              : '#D97706';

                      return (
                        <g key={`hg-clsp-${br.branchKey}`}>
                          <g
                            data-node-hit="true"
                            className="cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (dragRef.current.moved) return;
                              handleTapMember(sp.id, {
                                x: br.slotX,
                                y: br.slotY,
                                w: br.slotW,
                                h: br.slotH,
                              });
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              onOpenQuickProfile(sp.id);
                            }}
                          >
                            <title>{sp.fullName}</title>
                            <circle
                              cx={spCx}
                              cy={spCy}
                              r={spR}
                              fill={palette.spouseBg}
                              stroke={spRing}
                              strokeWidth={brSelected ? 2 : 1.5}
                              strokeDasharray={br.isDivorced ? '2.5 2' : undefined}
                              opacity={br.isDivorced ? 0.78 : 1}
                            />
                            {sp.photoUrl ? (
                              <image
                                href={sp.photoUrl}
                                x={spCx - 11}
                                y={spCy - 11}
                                width={22}
                                height={22}
                                preserveAspectRatio="xMidYMid slice"
                                clipPath={`url(#hg-av-clsp-${node.id}-${br.spouseId})`}
                                opacity={br.isDivorced ? 0.65 : !sp.isLiving ? 0.82 : 1}
                              />
                            ) : (
                              <text
                                x={spCx}
                                y={spCy + 3}
                                textAnchor="middle"
                                fontSize="7.4"
                                fontWeight="700"
                                fill={palette.textSpouse}
                                opacity={br.isDivorced ? 0.72 : 1}
                              >
                                {getInitials(sp.fullName)}
                              </text>
                            )}
                          </g>
                          {renderSpouseBranchToggle(
                            node,
                            br,
                            br.toggleX,
                            node.y + node.boxH - 2
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              }

              // A2: SINGLE PERSON OR SINGLE-SPOUSE OVERLAPPING BADGE IN ICON TRÒN MODE
              const hasSpouse = Boolean(showSpouses && node.spouse);
              const spCx = cx + 15;
              const spCy = cy + 13;

              return (
                <g key={node.id} opacity={nodeOpacity}>
                  {renderAncestorUpToggle(node)}

                  <g
                    data-node-hit="true"
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (dragRef.current.moved) return;
                      handleTapMember(m.id, {
                        x: node.x,
                        y: node.y,
                        w: node.boxW,
                        h: node.boxH,
                      });
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (!isMobile && m.id !== focusMember.id) onSetAsFocus(m.id);
                    }}
                  >
                    {isFocus && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={24.5}
                        fill="none"
                        stroke={isGold ? '#F5C76B' : '#064E3B'}
                        strokeWidth={1.6}
                        strokeOpacity={0.62}
                        pointerEvents="none"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={20}
                      fill={palette.avatarBg}
                      stroke={ringColor}
                      strokeWidth={isFocus || isSelected ? 2.3 : 1.8}
                    />
                    {m.photoUrl ? (
                      <image
                        href={m.photoUrl}
                        x={cx - 19}
                        y={cy - 19}
                        width={38}
                        height={38}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#hg-av-${node.id})`}
                        opacity={isDeceased ? 0.82 : 1}
                      />
                    ) : (
                      <text
                        x={cx}
                        y={cy + 3.8}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={palette.textPrimary}
                      >
                        {getInitials(m.fullName)}
                      </text>
                    )}

                    {/* Generation Badge Đ{n} */}
                    {node.doi != null && (
                      <g pointerEvents="none">
                        <rect
                          x={cx + 9}
                          y={cy - 21}
                          width={22}
                          height={12.5}
                          rx={6.2}
                          fill={isGold ? '#2B2218' : '#FFFFFF'}
                          stroke={palette.cardBorder}
                          strokeWidth={0.95}
                        />
                        <text
                          x={cx + 20}
                          y={cy - 12}
                          textAnchor="middle"
                          fontSize="7.8"
                          fontWeight="700"
                          fill={isGold ? '#F2C15A' : '#44403C'}
                        >
                          Đ{node.doi}
                        </text>
                      </g>
                    )}

                    {/* Name & Role */}
                    <rect
                      x={node.x + 2}
                      y={node.y + 45}
                      width={node.boxW - 4}
                      height={17}
                      rx={5.5}
                      fill={isFocus ? (isGold ? '#3A2C19' : '#064E3B') : 'transparent'}
                    />
                    <text
                      x={cx}
                      y={node.y + 56.5}
                      textAnchor="middle"
                      fontSize="9.8"
                      fontWeight="700"
                      fill={isFocus && !isGold ? '#FFFFFF' : palette.textPrimary}
                    >
                      {truncateText(getShortName(m.fullName), 13)}
                    </text>

                    {hasSpouse && node.spouse ? (
                      <text
                        x={cx}
                        y={node.y + 70}
                        textAnchor="middle"
                        fontSize="8.3"
                        fontWeight="600"
                        fill={palette.textSpouse}
                        opacity={node.spouseIsDivorced ? 0.72 : 1}
                      >
                        {truncateText(
                          `${node.spouseIsDivorced ? '⊘ ' : '& '}${getShortName(node.spouse.fullName)}`,
                          14
                        )}
                      </text>
                    ) : null}

                    <text
                      x={cx}
                      y={hasSpouse ? node.y + 82 : node.y + 68.5}
                      textAnchor="middle"
                      fontSize="7.9"
                      fontWeight="600"
                      fill={roleColor}
                    >
                      {truncateText(
                        node.halfSiblingTag
                          ? `${node.roleLabel} · ${node.halfSiblingTag}`
                          : node.roleLabel,
                        16
                      )}
                    </text>
                  </g>

                  {/* Overlapping companion spouse badge (bottom-right of primary circle) */}
                  {hasSpouse && node.spouse && (
                    <g
                      data-node-hit="true"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current.moved) return;
                        handleTapMember(node.spouse!.id, {
                          x: node.x,
                          y: node.y,
                          w: node.boxW,
                          h: node.boxH,
                        });
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onOpenQuickProfile(node.spouse!.id);
                      }}
                    >
                      <circle
                        cx={spCx}
                        cy={spCy}
                        r={13.5}
                        fill={palette.bg}
                        pointerEvents="none"
                      />
                      <circle
                        cx={spCx}
                        cy={spCy}
                        r={11.5}
                        fill={palette.spouseBg}
                        stroke={
                          isSpouseSelected
                            ? palette.cardSelectedBorder
                            : node.spouseIsDivorced
                              ? isGold
                                ? '#7A6C58'
                                : '#94A3B8'
                              : palette.spouseBorder
                        }
                        strokeWidth={isSpouseSelected ? 2 : 1.5}
                        strokeDasharray={node.spouseIsDivorced ? '2.5 2' : undefined}
                      />
                      {node.spouse.photoUrl ? (
                        <image
                          href={node.spouse.photoUrl}
                          x={spCx - 11.5}
                          y={spCy - 11.5}
                          width={23}
                          height={23}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#hg-av-sp-${node.id})`}
                          opacity={
                            node.spouseIsDivorced ? 0.65 : !node.spouse.isLiving ? 0.82 : 1
                          }
                        />
                      ) : (
                        <text
                          x={spCx}
                          y={spCy + 3}
                          textAnchor="middle"
                          fontSize="7.4"
                          fontWeight="700"
                          fill={palette.textSpouse}
                        >
                          {getInitials(node.spouse.fullName)}
                        </text>
                      )}
                    </g>
                  )}

                  {renderDownToggle(node)}
                </g>
              );
            }

            /* ==================== MODE B: CLASSIC UNIFIED FUSED ARCHIVAL CARDS ==================== */
            const isFusedCouple = Boolean(
              showSpouses && node.spouse && node.compactCoupleStacked
            );
            const cardFill = isFocus
              ? palette.cardFocusBg
              : isMaternal
                ? palette.cardMaternalBg
                : isDeceased
                  ? palette.cardDeceasedBg
                  : palette.cardBg;
            const cardStroke =
              isSelected || isSpouseSelected
                ? palette.cardSelectedBorder
                : isFocus
                  ? palette.cardFocusBorder
                  : isMaternal
                    ? palette.cardMaternalBorder
                    : palette.cardBorder;
            const isLightFocus = isFocus && !isGold;
            const titleColor = isLightFocus ? '#FFFFFF' : palette.textPrimary;
            const subColor = isLightFocus ? '#A7F3D0' : palette.textSecondary;
            const kickerColor = isLightFocus ? '#FDE68A' : roleColor;
            const avatarCx = node.primaryX + 25;
            const avatarCy = node.primaryY + node.primaryH / 2;
            const lifeStr = formatLifeShort(m);
            const kickerText = [
              node.roleLabel,
              node.doi != null ? `Đ${node.doi}` : '',
              node.halfSiblingTag ?? '',
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <g key={node.id} opacity={nodeOpacity}>
                {renderAncestorUpToggle(node)}

                {isFocus && (
                  <rect
                    x={node.x - 4.5}
                    y={node.y - 4.5}
                    width={node.boxW + 9}
                    height={node.boxH + 9}
                    rx={14.5}
                    fill="none"
                    stroke={isGold ? '#F5C76B' : '#065F46'}
                    strokeWidth={1.6}
                    strokeOpacity={0.55}
                    filter={isGold ? 'url(#hg-gold-glow)' : undefined}
                    pointerEvents="none"
                  />
                )}

                {/* Unified Background Fill */}
                <rect
                  x={isFusedCouple ? node.x : node.primaryX}
                  y={isFusedCouple ? node.y : node.primaryY}
                  width={isFusedCouple ? node.boxW : node.primaryW}
                  height={isFusedCouple ? node.boxH : node.primaryH}
                  rx={11}
                  fill={cardFill}
                  pointerEvents="none"
                />

                {/* Primary Top Half Hit Target */}
                <g
                  data-node-hit="true"
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragRef.current.moved) return;
                    handleTapMember(m.id, {
                      x: node.x,
                      y: node.y,
                      w: node.boxW,
                      h: node.boxH,
                    });
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (!isMobile && m.id !== focusMember.id) onSetAsFocus(m.id);
                  }}
                >
                  <rect
                    x={node.primaryX}
                    y={node.primaryY}
                    width={node.primaryW}
                    height={node.primaryH}
                    rx={11}
                    fill="transparent"
                  />
                  {isFarZoom ? (
                    <text
                      x={node.primaryX + node.primaryW / 2}
                      y={node.primaryY + node.primaryH / 2 + 4.5}
                      textAnchor="middle"
                      fontSize="12.5"
                      fontWeight="700"
                      fill={titleColor}
                    >
                      {truncateText(getShortName(m.fullName), 15)}
                    </text>
                  ) : (
                    <>
                      <circle
                        cx={avatarCx}
                        cy={avatarCy}
                        r={18}
                        fill={palette.avatarBg}
                        stroke={
                          isFocus
                            ? isGold
                              ? '#F5C76B'
                              : '#FCD34D'
                            : isMaternal
                              ? isGold
                                ? '#D97706'
                                : '#EA580C'
                              : m.gender === 'female'
                                ? isGold
                                  ? '#C57F8D'
                                  : '#FDA4AF'
                                : isGold
                                  ? '#8C7552'
                                  : '#6EE7B7'
                        }
                        strokeWidth={1.5}
                      />
                      {m.photoUrl ? (
                        <image
                          href={m.photoUrl}
                          x={avatarCx - 17}
                          y={avatarCy - 17}
                          width={34}
                          height={34}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#hg-av-${node.id})`}
                          opacity={isDeceased ? 0.82 : 1}
                        />
                      ) : (
                        <text
                          x={avatarCx}
                          y={avatarCy + 4}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="700"
                          fill={isGold ? '#F2D9A6' : '#334155'}
                        >
                          {getInitials(m.fullName)}
                        </text>
                      )}
                      <text
                        x={node.primaryX + 50}
                        y={node.primaryY + 17}
                        fontSize="8.8"
                        fontWeight="700"
                        fill={kickerColor}
                      >
                        {truncateText(kickerText, 22)}
                      </text>
                      <text
                        x={node.primaryX + 50}
                        y={node.primaryY + 33}
                        fontSize="11.5"
                        fontWeight="700"
                        fill={titleColor}
                      >
                        {truncateText(m.fullName, 18)}
                      </text>
                      <text
                        x={node.primaryX + 50}
                        y={node.primaryY + 47}
                        fontSize="8.8"
                        fontWeight="500"
                        fill={subColor}
                      >
                        {truncateText(lifeStr || m.id, 20)}
                      </text>
                    </>
                  )}
                </g>

                {/* Fused Stacked Spouse Footer Strips (1 spouse or N stacked strips inside 1 classic card!) */}
                {isFusedCouple &&
                  (() => {
                    const visibleStrips = node.spouseEntries.slice(0, 4);
                    const overflowCount = Math.max(
                      0,
                      node.spouseEntries.length - visibleStrips.length
                    );
                    const stripH = TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H;
                    const isMulti = visibleStrips.length >= 2;
                    return (
                      <g clipPath={`url(#hg-card-clip-${node.id})`}>
                        {visibleStrips.map((entry, spIdx) => {
                          const sp = entry.spouse;
                          const stripY = node.spouseY + spIdx * stripH;
                          const stripSelected = selectedMemberId === sp.id;
                          const isLastStrip = spIdx === visibleStrips.length - 1;
                          const labelText = isMulti
                            ? `${toCircledNumber(entry.displayIndex)} ${sp.fullName}${
                                entry.isDivorced ? ' (Ly hôn)' : ''
                              }${isLastStrip && overflowCount > 0 ? ` (+${overflowCount})` : ''}`
                            : `${entry.isDivorced ? '⊘ ' : `${sp.gender === 'female' ? 'Vợ' : 'Chồng'}: `}${sp.fullName}${
                                isLastStrip && overflowCount > 0 ? ` (+${overflowCount})` : ''
                              }`;

                          return (
                            <g
                              key={`hg-strip-${node.id}-${sp.id}`}
                              data-node-hit="true"
                              className="cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (dragRef.current.moved) return;
                                handleTapMember(sp.id, {
                                  x: node.x,
                                  y: node.y,
                                  w: node.boxW,
                                  h: node.boxH,
                                });
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                onOpenQuickProfile(sp.id);
                              }}
                            >
                              <rect
                                x={node.spouseX}
                                y={stripY}
                                width={node.spouseW}
                                height={stripH}
                                fill={
                                  stripSelected
                                    ? isGold
                                      ? '#352A1B'
                                      : '#ECFDF5'
                                    : palette.spouseBg
                                }
                              />
                              <line
                                x1={node.x + 8}
                                y1={stripY}
                                x2={node.x + node.boxW - 8}
                                y2={stripY}
                                stroke={
                                  entry.isDivorced
                                    ? isGold
                                      ? '#6A5B47'
                                      : '#CBD5E1'
                                    : palette.spouseBorder
                                }
                                strokeWidth={0.85}
                                strokeOpacity={0.58}
                                strokeDasharray={entry.isDivorced ? '3 2' : undefined}
                              />
                              {isFarZoom ? (
                                <text
                                  x={node.spouseX + node.spouseW / 2}
                                  y={stripY + stripH / 2 + 3.8}
                                  textAnchor="middle"
                                  fontSize="9.8"
                                  fontWeight="600"
                                  fill={palette.textSpouse}
                                  opacity={entry.isDivorced ? 0.72 : 1}
                                >
                                  {isMulti
                                    ? `${toCircledNumber(entry.displayIndex)} ${truncateText(getShortName(sp.fullName), 13)}`
                                    : `${entry.isDivorced ? '⊘ ' : '& '}${truncateText(getShortName(sp.fullName), 15)}`}
                                </text>
                              ) : (
                                <>
                                  <circle
                                    cx={node.spouseX + 18}
                                    cy={stripY + stripH / 2}
                                    r={9.5}
                                    fill={palette.avatarBg}
                                    stroke={
                                      stripSelected
                                        ? palette.cardSelectedBorder
                                        : entry.isDivorced
                                          ? isGold
                                            ? '#7C6D58'
                                            : '#94A3B8'
                                          : palette.spouseBorder
                                    }
                                    strokeWidth={stripSelected ? 1.5 : 1.05}
                                    strokeDasharray={entry.isDivorced ? '2 1.5' : undefined}
                                  />
                                  {sp.photoUrl ? (
                                    <image
                                      href={sp.photoUrl}
                                      x={node.spouseX + 8.5}
                                      y={stripY + stripH / 2 - 9.5}
                                      width={19}
                                      height={19}
                                      preserveAspectRatio="xMidYMid slice"
                                      clipPath={`url(#hg-av-sp-${node.id}-${spIdx})`}
                                      opacity={entry.isDivorced ? 0.65 : !sp.isLiving ? 0.82 : 1}
                                    />
                                  ) : (
                                    <text
                                      x={node.spouseX + 18}
                                      y={stripY + stripH / 2 + 3}
                                      textAnchor="middle"
                                      fontSize="7.4"
                                      fontWeight="700"
                                      fill={palette.textSpouse}
                                      opacity={entry.isDivorced ? 0.7 : 1}
                                    >
                                      {getInitials(sp.fullName)}
                                    </text>
                                  )}
                                  <text
                                    x={node.spouseX + 33}
                                    y={stripY + stripH / 2 + 3.5}
                                    fontSize="9.6"
                                    fontWeight="600"
                                    fill={
                                      stripSelected
                                        ? palette.cardSelectedBorder
                                        : entry.isDivorced
                                          ? palette.textSecondary
                                          : palette.textSpouse
                                    }
                                  >
                                    {truncateText(labelText, 22)}
                                  </text>
                                </>
                              )}
                            </g>
                          );
                        })}
                      </g>
                    );
                  })()}

                {/* Single Crisp Outer Border Over Seamless Card */}
                <rect
                  x={isFusedCouple ? node.x : node.primaryX}
                  y={isFusedCouple ? node.y : node.primaryY}
                  width={isFusedCouple ? node.boxW : node.primaryW}
                  height={isFusedCouple ? node.boxH : node.primaryH}
                  rx={11}
                  fill="none"
                  stroke={cardStroke}
                  strokeWidth={isFocus || isSelected || isSpouseSelected ? 2 : 1.2}
                  pointerEvents="none"
                />

                {/* Downstream Toggles (independent per-spouse branch splits for multi-spouse!) */}
                {showSpouses && node.isMultiSpouseCluster && node.spouseBranches.length > 0
                  ? node.spouseBranches.map((br) =>
                      renderSpouseBranchToggle(node, br, br.toggleX, node.y + node.boxH)
                    )
                  : renderDownToggle(node)}
              </g>
            );
          })}
        </g>
      </svg>

      {/* ==================== TOP-LEFT COMPACT NAV HUD (ICON-ONLY + BREADCRUMB) ==================== */}
      <div
        data-hud-control="true"
        className="absolute top-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-108px)]"
      >
        {/* Compact Icon-Only Nav Buttons: Quay lại / Lên Cha / Về gốc */}
        {(canGoBack || canGoUpParent || canGoHome) && (
          <div
            className={`inline-flex items-center p-0.5 rounded-xl border backdrop-blur-md shadow-xs ${palette.hudSurface}`}
          >
            {canGoBack && onGoBack && (
              <button
                type="button"
                onClick={onGoBack}
                title="Quay lại người vừa xem"
                aria-label="Quay lại"
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {canGoUpParent && onGoUpParent && (
              <button
                type="button"
                onClick={onGoUpParent}
                title="Lên đời Cha / Mẹ làm trung tâm"
                aria-label="Lên Cha"
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {canGoHome && onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                title="Về người gốc ban đầu"
                aria-label="Về gốc"
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Slim Breadcrumb on wider viewports */}
        {breadcrumb.length > 0 && (
          <div
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 h-8 rounded-xl border backdrop-blur-md text-[11px] shadow-xs max-w-[380px] overflow-hidden ${palette.hudSurface}`}
          >
            {breadcrumb.map((anc, idx) => (
              <React.Fragment key={anc.id}>
                {idx > 0 && <ChevronRight className="w-3 h-3 opacity-45 shrink-0" />}
                <button
                  type="button"
                  onClick={() => onSetAsFocus(anc.id)}
                  className="hover:underline truncate max-w-[92px] cursor-pointer opacity-80 hover:opacity-100"
                >
                  {anc.shortName}
                </button>
              </React.Fragment>
            ))}
            <ChevronRight className="w-3 h-3 opacity-45 shrink-0" />
            <span className="font-bold truncate max-w-[116px]">
              {getShortName(focusMember.fullName)}
            </span>
          </div>
        )}

        {/* Stats Pill */}
        <div
          className={`hidden md:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-xl border backdrop-blur-md text-[11px] font-medium shadow-xs ${palette.hudSurface}`}
        >
          <span className="tabular-nums opacity-80">
            {layout.stats.totalNodes} người · {layout.stats.ancestorTiers + layout.stats.descendantTiers + 1} đời
          </span>
        </div>
      </div>

      {/* ==================== TOP-RIGHT QUICK ICON STACK ==================== */}
      <div
        data-hud-control="true"
        className="absolute top-2.5 right-2.5 z-20 flex flex-col gap-1.5"
      >
        <div
          className={`flex flex-col p-1 rounded-xl border backdrop-blur-md shadow-xs gap-0.5 ${palette.hudSurface}`}
        >
          <button
            type="button"
            onClick={onToggleTheme}
            title={isGold ? 'Nền sáng Giấy dó' : 'Nền Cổ điển vàng đồng'}
            aria-label="Đổi giao diện nền"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
          >
            {isGold ? (
              <Sun className="w-4 h-4 text-[#F5C76B]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleCompact}
            title={compact ? 'Chuyển sang Thẻ đầy đủ' : 'Chuyển sang Icon tròn gọn'}
            aria-label="Đổi kiểu thẻ"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
          >
            {compact ? (
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            ) : (
              <CircleDot className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={exportingPng}
            title="Lưu ảnh PNG gửi Zalo"
            aria-label="Lưu ảnh PNG"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors disabled:opacity-45 ${palette.hudButtonHover}`}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className={`flex flex-col p-1 rounded-xl border backdrop-blur-md shadow-xs gap-0.5 ${palette.hudSurface}`}
        >
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? 'Thu nhỏ màn hình' : 'Mở toàn màn hình'}
            aria-label="Toàn màn hình"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
          >
            {isFullscreen ? (
              <Shrink className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Expand className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={fitToViewport}
            title="Vừa khung màn hình"
            aria-label="Vừa màn hình"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => centerOnFocus(1)}
            title="Căn giữa người trung tâm"
            aria-label="Về trung tâm"
            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
          >
            <Crosshair className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {!isMobile && (
          <div
            className={`flex flex-col p-1 rounded-xl border backdrop-blur-md shadow-xs gap-0.5 ${palette.hudSurface}`}
          >
            <button
              type="button"
              onClick={() => handleZoomStep(1.18)}
              title="Phóng to"
              aria-label="Phóng to"
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
            >
              <ZoomIn className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(0.84)}
              title="Thu nhỏ"
              aria-label="Thu nhỏ"
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
            >
              <ZoomOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* ==================== EXPORT TOAST ==================== */}
      {exportToast && (
        <div
          data-hud-control="true"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-xl bg-emerald-950 text-white text-xs font-semibold shadow-lg"
        >
          {exportToast}
        </div>
      )}

      {/* ==================== 1-TAP FLOATING MEMBER ACTION CALLOUT ==================== */}
      {selectedMember && calloutScreenPos && (
        <div
          data-hud-control="true"
          style={{ left: calloutScreenPos.left, top: calloutScreenPos.top }}
          className={`absolute z-30 w-[236px] rounded-2xl border p-2.5 shadow-xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-120 ${palette.hudSurface}`}
        >
          <div className="min-w-0 mb-2">
            <p className="text-xs font-bold truncate leading-snug">
              {selectedMember.fullName}
            </p>
            <p className="text-[11px] opacity-75 truncate leading-snug mt-0.5">
              {[
                selectedNode && selectedNode.member.id === selectedMember.id
                  ? selectedNode.roleLabel
                  : selectedMember.gender === 'female'
                    ? 'Vợ / Dâu'
                    : 'Chồng / Rể',
                lineageMap[selectedMember.id]?.doi
                  ? `Đời ${lineageMap[selectedMember.id].doi}`
                  : '',
                formatLifeRich(selectedMember),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {selectedNode &&
              selectedNode.member.id === selectedMember.id &&
              selectedNode.parentSpouseName && (
                <p className="text-[10.5px] font-medium text-amber-600 dark:text-amber-400 truncate mt-0.5">
                  Con bà/ông: {selectedNode.parentSpouseName}
                </p>
              )}
          </div>

          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => {
                const id = selectedMember.id;
                onSelectMember(null);
                onOpenQuickProfile(id);
              }}
              className={`h-7 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                isGold
                  ? 'bg-[#F2C15A] text-[#1A140C] hover:bg-[#F5CE7A]'
                  : 'bg-emerald-950 text-white hover:bg-emerald-900'
              }`}
            >
              <Eye className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Hồ sơ</span>
            </button>
            <button
              type="button"
              disabled={selectedMember.id === focusMember.id}
              onClick={() => {
                const id = selectedMember.id;
                onSelectMember(null);
                onSetAsFocus(id);
              }}
              className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors disabled:opacity-40 ${
                isGold
                  ? 'border-[#574631] hover:bg-[#2C2319]'
                  : 'border-[#E3DDD1] bg-white hover:bg-[#FAF8F4]'
              }`}
            >
              <UserCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Gốc</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const id = selectedMember.id;
                onSelectMember(null);
                onJumpToV2WithMember(id);
              }}
              className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                isGold
                  ? 'border-[#574631] hover:bg-[#2C2319]'
                  : 'border-[#E3DDD1] bg-white hover:bg-[#FAF8F4]'
              }`}
            >
              <GitBranch className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Phả đồ</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
