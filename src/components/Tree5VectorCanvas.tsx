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
import { exportTree5ToPng } from '../utils/tree5ExportPng';
import type { TreeV2Theme } from '../utils/treeV2';
import type {
  Tree5BranchChip,
  Tree5Edge,
  Tree5LayoutResult,
  Tree5MarriageBridge,
  Tree5PersonSlot,
  Tree5UnitNode,
} from '../utils/tree5Layout';

export interface Tree5VectorCanvasHandle {
  fitToViewport: () => void;
  centerOnFocus: (targetZoom?: number) => void;
  exportPng: () => Promise<void>;
}

interface Tree5VectorCanvasProps {
  layout: Tree5LayoutResult;
  focusMember: Member;
  lineageMap: Record<string, LineageInfo>;
  theme: TreeV2Theme;
  compact: boolean;
  isMobile: boolean;
  selectedMemberId: string | null;
  onSelectMember: (memberId: string | null) => void;
  onToggleChip: (chip: Tree5BranchChip) => void;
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

const MIN_ZOOM = 0.34;
const MAX_ZOOM = 2.25;
const CURRENT_YEAR = new Date().getFullYear();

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

function formatLifeRich(m: Member): string {
  if (!m.birthYear && !m.deathYear) {
    return m.isLiving ? '' : 'Đã mất (Tiên tổ)';
  }
  if (!m.isLiving) {
    const span = `${m.birthYear ?? '?'}–${m.deathYear ?? '?'}`;
    if (m.birthYear && m.deathYear && m.deathYear >= m.birthYear) {
      const age = m.deathYear - m.birthYear;
      if (age > 0 && age < 130) {
        return `${span} · ${age} tuổi`;
      }
    }
    return span;
  }
  if (m.birthYear) {
    const age = CURRENT_YEAR - m.birthYear;
    if (age > 0 && age < 125) {
      return `SN ${m.birthYear} (${age} tuổi)`;
    }
    return `SN ${m.birthYear}`;
  }
  return '';
}

function formatLifeShort(m: Member): string {
  if (!m.birthYear && !m.deathYear) return m.isLiving ? '' : 'Tiên tổ';
  if (!m.isLiving) return `${m.birthYear ?? '?'}–${m.deathYear ?? '?'}`;
  return `SN ${m.birthYear}`;
}

function cleanLocationLabel(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw.replace(/\[[^\]]+\]/g, '').trim();
  if (!cleaned) return '';
  const segments = cleaned
    .split(/[,/|-]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length >= 2) {
    return segments[segments.length - 1];
  }
  return cleaned;
}

function formatContextLine(m: Member): string {
  const loc = cleanLocationLabel(m.province || m.hometown);
  const job = m.occupation?.trim() || '';
  if (loc && job) {
    return `${loc} · ${job}`;
  }
  return loc || job || '';
}

/**
 * Formats genealogically accurate Đời / Dâu Đời label:
 * - Bloodline Đinh Xuân -> "Đời 13"
 * - Maternal descendant of Đinh Xuân (e.g. Cháu ngoại) -> "Đời 15"
 * - In-law married into Đinh Xuân (Mẹ, Vợ, Bà nội, Con dâu, Con rể) -> "Dâu Đời 13" / "Rể Đời 14"
 * - External maternal relatives (Ông Bà ngoại, Cậu, Dì) -> omit external generation numbers
 *   so we NEVER show misleading "Bà ngoại · Đời 1" or "Vợ · Đời 2" next to "Đời 13"!
 */
function formatGenerationTag(
  m: Member,
  lin: LineageInfo | undefined,
  slot: Tree5PersonSlot
): string {
  if (lin?.isBloodDinhXuan && lin.doi) {
    return `Đời ${lin.doi}`;
  }
  if (lin?.isMaternalDinhXuan && lin.maternalDoi) {
    return `Đời ${lin.maternalDoi}`;
  }
  if (lin?.isInLawDinhXuan) {
    if (lin.inLawLabel) return lin.inLawLabel;
    if (lin.inLawDoi) {
      return `${m.gender === 'male' ? 'Rể' : 'Dâu'} Đời ${lin.inLawDoi}`;
    }
    return '';
  }
  if (slot.side === 'maternal' || slot.isSpouse) {
    return '';
  }
  if (lin?.doi) return `Đời ${lin.doi}`;
  return '';
}

/** Returns numeric Đời ONLY for true Đinh Xuân blood / maternal-blood descendants (for circle badge). */
function getCircleDoiNumber(lin: LineageInfo | undefined): number | null {
  if (lin?.isBloodDinhXuan && lin.doi) return lin.doi;
  if (lin?.isMaternalDinhXuan && lin.maternalDoi) return lin.maternalDoi;
  return null;
}

/** Symmetrical SVG heart path centered at (0, 0) within roughly [-1..1]. */
const HEART_UNIT_PATH =
  'M 0 0.86 C -0.15 0.72 -0.96 0.22 -0.96 -0.32 C -0.96 -0.72 -0.64 -0.96 -0.32 -0.96 C -0.12 -0.96 0 -0.82 0 -0.66 C 0 -0.82 0.12 -0.96 0.32 -0.96 C 0.64 -0.96 0.96 -0.72 0.96 -0.32 C 0.96 0.22 0.15 0.72 0 0.86 Z';

export const Tree5VectorCanvas = React.forwardRef<
  Tree5VectorCanvasHandle,
  Tree5VectorCanvasProps
>(
  (
    {
      layout,
      focusMember,
      lineageMap,
      theme,
      compact,
      isMobile,
      selectedMemberId,
      onSelectMember,
      onToggleChip,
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
      focusDoi,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const svgRef = useRef<SVGSVGElement | null>(null);

    const [viewportSize, setViewportSize] = useState({ w: 960, h: 560 });
    const [camera, setCamera] = useState({ cx: 0, cy: 140, zoom: 0.95 });
    const [isDragging, setIsDragging] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [exportingPng, setExportingPng] = useState(false);
    const [exportToast, setExportToast] = useState<string | null>(null);

    const cameraRef = useRef(camera);
    cameraRef.current = camera;

    const viewportSizeRef = useRef(viewportSize);
    viewportSizeRef.current = viewportSize;

    const dragRef = useRef({
      active: false,
      captured: false,
      pointerId: -1,
      startX: 0,
      startY: 0,
      origCx: 0,
      origCy: 0,
      moved: false,
      startedOnNode: false,
    });

    const pinchRef = useRef({
      active: false,
      startDist: 1,
      startZoom: 1,
      worldMidX: 0,
      worldMidY: 0,
    });

    const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
    const lastAutoFitKeyRef = useRef<string>('');

    const isGold = theme === 'classic-gold';

    useEffect(() => {
      const el = viewportRef.current;
      if (!el) return;
      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setViewportSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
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
    }, []);

    useEffect(() => {
      const onFsChange = () => {
        if (document.fullscreenElement) {
          setIsFullscreen(true);
        } else {
          setIsFullscreen(false);
        }
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsFullscreen(false);
        }
      };
      document.addEventListener('fullscreenchange', onFsChange);
      window.addEventListener('keydown', onKeyDown);
      return () => {
        document.removeEventListener('fullscreenchange', onFsChange);
        window.removeEventListener('keydown', onKeyDown);
      };
    }, []);

    const clampZoom = useCallback(
      (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(z.toFixed(3)))),
      []
    );

    const fitToViewport = useCallback(
      (preferReadableMobile = false) => {
        const { w, h } = viewportSizeRef.current;
        const { bounds, focusCenter } = layout;
        if (w <= 0 || h <= 0 || bounds.width <= 0 || bounds.height <= 0) return;

        const padW = isMobile ? 16 : 30;
        const padH = isMobile ? 18 : 28;
        const scaleX = (w - padW) / bounds.width;
        const scaleY = (h - padH) / bounds.height;
        const fitZoom = clampZoom(Math.min(scaleX, scaleY, isMobile ? 1.12 : 1.14));

        if (preferReadableMobile && isMobile && fitZoom < 0.58) {
          setCamera({
            cx: focusCenter.x,
            cy: focusCenter.y,
            zoom: 0.72,
          });
          return;
        }

        setCamera({
          cx: bounds.minX + bounds.width / 2,
          cy: bounds.minY + bounds.height / 2,
          zoom: fitZoom,
        });
      },
      [clampZoom, isMobile, layout]
    );

    const centerOnFocus = useCallback(
      (targetZoom?: number) => {
        setCamera((prev) => ({
          cx: layout.focusCenter.x,
          cy: layout.focusCenter.y,
          zoom: clampZoom(targetZoom ?? Math.max(prev.zoom, isMobile ? 0.92 : 1.02)),
        }));
      },
      [clampZoom, isMobile, layout.focusCenter.x, layout.focusCenter.y]
    );

    const handleExportPng = useCallback(async () => {
      const svgEl = svgRef.current;
      if (!svgEl || exportingPng) return;
      setExportingPng(true);
      setExportToast('Đang tạo ảnh Cây 5 đời...');
      try {
        if (selectedMemberId) {
          onSelectMember(null);
          await new Promise<void>((resolve) =>
            window.requestAnimationFrame(() =>
              window.requestAnimationFrame(() => resolve())
            )
          );
        }
        const lin = lineageMap[focusMember.id];
        const focusDoi = lin?.isBloodDinhXuan
          ? lin.doi
          : lin?.isMaternalDinhXuan
            ? lin.maternalDoi
            : lin?.doi ?? null;
        const result = await exportTree5ToPng({
          svgEl,
          bounds: layout.bounds,
          focusMember,
          focusDoi,
          theme,
        });
        setExportToast(
          result.ok ? 'Đã lưu ảnh Cây 5 đời (PNG)' : 'Không thể xuất ảnh trên trình duyệt này'
        );
      } catch {
        setExportToast('Không thể xuất ảnh lúc này');
      } finally {
        setExportingPng(false);
        window.setTimeout(() => setExportToast(null), 2600);
      }
    }, [
      exportingPng,
      focusMember,
      layout.bounds,
      lineageMap,
      onSelectMember,
      selectedMemberId,
      theme,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        fitToViewport: () => fitToViewport(false),
        centerOnFocus,
        exportPng: handleExportPng,
      }),
      [fitToViewport, centerOnFocus, handleExportPng]
    );

    useEffect(() => {
      if (viewportSize.w <= 0 || viewportSize.h <= 0) return;
      const key = `${focusMember.id}|${compact}|${layout.units.length}|${layout.chips.length}|${isMobile}`;
      if (lastAutoFitKeyRef.current !== key) {
        lastAutoFitKeyRef.current = key;
        fitToViewport(true);
      }
    }, [
      compact,
      fitToViewport,
      focusMember.id,
      isMobile,
      layout.chips.length,
      layout.units.length,
      viewportSize.h,
      viewportSize.w,
    ]);

    const zoomBy = useCallback(
      (factor: number, clientX?: number, clientY?: number) => {
        const el = viewportRef.current;
        const { w, h } = viewportSizeRef.current;
        setCamera((prev) => {
          const nextZoom = clampZoom(prev.zoom * factor);
          if (Math.abs(nextZoom - prev.zoom) < 0.001) return prev;
          if (el && clientX !== undefined && clientY !== undefined) {
            const rect = el.getBoundingClientRect();
            const sx = clientX - rect.left;
            const sy = clientY - rect.top;
            const worldX = prev.cx + (sx - w / 2) / prev.zoom;
            const worldY = prev.cy + (sy - h / 2) / prev.zoom;
            return {
              cx: worldX - (sx - w / 2) / nextZoom,
              cy: worldY - (sy - h / 2) / nextZoom,
              zoom: nextZoom,
            };
          }
          return { ...prev, zoom: nextZoom };
        });
      },
      [clampZoom]
    );

    useEffect(() => {
      const el = viewportRef.current;
      if (!el) return;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        zoomBy(factor, e.clientX, e.clientY);
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
    }, [zoomBy]);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-hud-control="true"]')) return;

      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const rect = viewportRef.current?.getBoundingClientRect();
        const { w, h } = viewportSizeRef.current;
        const cur = cameraRef.current;
        const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
        const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
        pinchRef.current = {
          active: true,
          startDist: dist,
          startZoom: cur.zoom,
          worldMidX: cur.cx + (midX - w / 2) / cur.zoom,
          worldMidY: cur.cy + (midY - h / 2) / cur.zoom,
        };
        dragRef.current.active = false;
        setIsDragging(false);
        return;
      }

      const startedOnNode = Boolean(target?.closest('[data-node-hit="true"]'));
      dragRef.current = {
        active: true,
        captured: false,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origCx: cameraRef.current.cx,
        origCy: cameraRef.current.cy,
        moved: false,
        startedOnNode,
      };
      if (!startedOnNode) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current.captured = true;
        } catch {
          // ignore
        }
        setIsDragging(true);
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (pinchRef.current.active && activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const ratio = dist / pinchRef.current.startDist;
        const nextZoom = clampZoom(pinchRef.current.startZoom * ratio);
        const rect = viewportRef.current?.getBoundingClientRect();
        const { w, h } = viewportSizeRef.current;
        const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
        const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
        setCamera({
          cx: pinchRef.current.worldMidX - (midX - w / 2) / nextZoom,
          cy: pinchRef.current.worldMidY - (midY - h / 2) / nextZoom,
          zoom: nextZoom,
        });
        return;
      }

      if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const threshold = dragRef.current.startedOnNode ? 8 : 4;
      if (!dragRef.current.moved && Math.hypot(dx, dy) > threshold) {
        dragRef.current.moved = true;
        if (!dragRef.current.captured) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current.captured = true;
          } catch {
            // ignore
          }
        }
        setIsDragging(true);
      }
      if (!dragRef.current.moved) return;

      const z = cameraRef.current.zoom;
      setCamera((prev) => ({
        ...prev,
        cx: dragRef.current.origCx - dx / z,
        cy: dragRef.current.origCy - dy / z,
      }));
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) {
        pinchRef.current.active = false;
      }
      if (dragRef.current.pointerId === e.pointerId) {
        if (!dragRef.current.moved && !dragRef.current.startedOnNode) {
          onSelectMember(null);
        }
        if (dragRef.current.captured) {
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
        dragRef.current.active = false;
        dragRef.current.captured = false;
        setIsDragging(false);
      }
    };

    const toggleFullscreen = async () => {
      const el = containerRef.current;
      if (!el) return;
      if (isFullscreen) {
        if (document.fullscreenElement) {
          try {
            await document.exitFullscreen();
          } catch {
            // fallback to CSS exit
          }
        }
        setIsFullscreen(false);
        return;
      }
      try {
        if (typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
          setIsFullscreen(true);
        } else {
          // iOS Safari & mobile browsers without Fullscreen API -> CSS full-viewport overlay
          setIsFullscreen(true);
        }
      } catch {
        // Fallback smoothly when blocked by iframe policy
        setIsFullscreen(true);
      }
    };

    const palette = useMemo(
      () =>
        isGold
          ? {
              bgBase: '#110E0B',
              gridStroke: '#261E14',
              edgePaternal: '#C89E4C',
              edgeMaternal: '#D9864B',
              edgeFocusSpine: '#F5C76B',
              edgeDescendant: '#C89E4C',
              heartFill: '#FB7185',
              heartMedallionBg: '#32191C',
              heartMedallionBorder: '#E11D48',
              bridgeStroke: '#F2C15A',
              bridgeMuted: '#A88C5B',
              cardBg: '#1D1812',
              cardBorder: '#4F3F29',
              cardMaternalBg: '#221811',
              cardMaternalBorder: '#7D532E',
              cardDeceasedBg: '#17130F',
              cardFocusBg: '#2F2313',
              cardFocusBorder: '#F2C15A',
              cardSelectedBorder: '#F5C76B',
              spouseBg: '#271E13',
              spouseBorder: '#8D6E3B',
              stackedSpouseBg: '#281F13',
              stackedSpouseDivider: '#524027',
              coupleFrameBg: '#271E11',
              coupleFrameBorder: '#F2C15A',
              coupleFrameInner: '#70552C',
              softCapsuleBg: '#1C160F',
              softCapsuleBorder: '#574327',
              textPrimary: '#F7F0E3',
              textSecondary: '#C6B497',
              textMuted: '#9E8B70',
              textRolePaternal: '#E7C271',
              textRoleMaternal: '#EC9D63',
              textSpouseRole: '#F2C15A',
              avatarBg: '#2E251A',
              paternalTag: '#E7C271',
              maternalTag: '#EC9D63',
              chipCollapsedBg: '#2C2113',
              chipCollapsedBorder: '#C89E4C',
              chipCollapsedText: '#F5C76B',
              chipMaternalBg: '#2D1D12',
              chipMaternalBorder: '#D9864B',
              chipMaternalText: '#F3B07A',
              chipExpandedBg: '#1D1812',
              chipExpandedBorder: '#57462E',
              chipExpandedText: '#C2B094',
              hudSurface: 'bg-[#1C1711]/94 border-[#4A3B26] text-[#F5EDE0]',
              hudButtonHover: 'hover:bg-[#2C2318]',
            }
          : {
              bgBase: '#FBF9F5',
              gridStroke: '#EEE8DC',
              edgePaternal: '#0F5132',
              edgeMaternal: '#B45309',
              edgeFocusSpine: '#064E3B',
              edgeDescendant: '#0F5132',
              heartFill: '#E11D48',
              heartMedallionBg: '#FFF1F2',
              heartMedallionBorder: '#FDA4AF',
              bridgeStroke: '#C58B2A',
              bridgeMuted: '#B89B6A',
              cardBg: '#FFFFFF',
              cardBorder: '#D6CEBE',
              cardMaternalBg: '#FFFBF5',
              cardMaternalBorder: '#E2C095',
              cardDeceasedBg: '#F6F2EA',
              cardFocusBg: '#064E3B',
              cardFocusBorder: '#064E3B',
              cardSelectedBorder: '#047857',
              spouseBg: '#FFFDF8',
              spouseBorder: '#C99A49',
              stackedSpouseBg: '#FAF4E6',
              stackedSpouseDivider: '#E5D5B6',
              coupleFrameBg: '#FBF1DB',
              coupleFrameBorder: '#B97E1F',
              coupleFrameInner: '#E7C888',
              softCapsuleBg: '#FCF7EC',
              softCapsuleBorder: '#DFCCA8',
              textPrimary: '#1C1917',
              textSecondary: '#57534E',
              textMuted: '#78716C',
              textRolePaternal: '#065F46',
              textRoleMaternal: '#B45309',
              textSpouseRole: '#9A3412',
              avatarBg: '#EFEAE0',
              paternalTag: '#065F46',
              maternalTag: '#B45309',
              chipCollapsedBg: '#ECFDF5',
              chipCollapsedBorder: '#059669',
              chipCollapsedText: '#065F46',
              chipMaternalBg: '#FFFBEB',
              chipMaternalBorder: '#D97706',
              chipMaternalText: '#92400E',
              chipExpandedBg: '#FFFFFF',
              chipExpandedBorder: '#D6CFC0',
              chipExpandedText: '#57534E',
              hudSurface: 'bg-white/95 border-[#E3DDD1] text-stone-800',
              hudButtonHover: 'hover:bg-stone-100',
            },
      [isGold]
    );

    const viewW = viewportSize.w / camera.zoom;
    const viewH = viewportSize.h / camera.zoom;
    const viewMinX = camera.cx - viewW / 2;
    const viewMinY = camera.cy - viewH / 2;

    const selectedEntry = selectedMemberId
      ? layout.memberToSlot[selectedMemberId]
      : undefined;

    // Live lineage highlight paths when a member is tapped
    const activeSelectionPaths = useMemo(() => {
      if (!selectedEntry) return [];
      return layout.selectionPaths[selectedEntry.unit.id] ?? [];
    }, [layout.selectionPaths, selectedEntry]);

    const activeSelectionUnitSet = useMemo(() => {
      if (!selectedEntry) return null;
      const list = layout.selectionUnitIds[selectedEntry.unit.id];
      if (!list || list.length === 0) return new Set([selectedEntry.unit.id]);
      return new Set(list);
    }, [layout.selectionUnitIds, selectedEntry]);

    // Gently ensure tapped member + slim 42px action pill fit cleanly inside viewport
    const handleTapMember = useCallback(
      (memberId: string) => {
        if (selectedMemberId === memberId) {
          onSelectMember(null);
          return;
        }
        onSelectMember(memberId);
        const entry = layout.memberToSlot[memberId];
        if (!entry) return;
        const { w, h } = viewportSizeRef.current;
        const cur = cameraRef.current;
        const slot = entry.slot;
        const slotScreenTop = h / 2 + (slot.y - cur.cy) * cur.zoom;
        const slotScreenBottom = h / 2 + (slot.y + slot.h - cur.cy) * cur.zoom;
        const slotScreenCx = w / 2 + (slot.x + slot.w / 2 - cur.cx) * cur.zoom;
        const neededH = 74;

        let nextCx = cur.cx;
        let nextCy = cur.cy;
        if (slotScreenTop < 38) {
          nextCy -= (neededH - slotScreenTop) / cur.zoom;
        } else if (slotScreenBottom > h - 30) {
          nextCy += (slotScreenBottom - (h - neededH)) / cur.zoom;
        }
        if (slotScreenCx < 56) {
          nextCx -= (84 - slotScreenCx) / cur.zoom;
        } else if (slotScreenCx > w - 56) {
          nextCx += (slotScreenCx - (w - 84)) / cur.zoom;
        }
        if (Math.abs(nextCx - cur.cx) > 1 || Math.abs(nextCy - cur.cy) > 1) {
          setCamera({ cx: nextCx, cy: nextCy, zoom: cur.zoom });
        }
      },
      [layout.memberToSlot, onSelectMember, selectedMemberId]
    );

    // Ultra-slim anchored floating action pill right above/below the tapped member (Choice 1A!)
    const calloutBox = useMemo(() => {
      if (!selectedEntry) return null;
      const slot = selectedEntry.slot;
      const isFocusPick = slot.member.id === focusMember.id;
      const w = viewportSize.w;
      const h = viewportSize.h;
      const boxW = Math.min(isFocusPick ? 196 : 232, w - 16);
      const boxH = 44;
      const gap = 10;

      const slotCx = w / 2 + (slot.x + slot.w / 2 - camera.cx) * camera.zoom;
      const slotTop = h / 2 + (slot.y - camera.cy) * camera.zoom;
      const slotBottom = h / 2 + (slot.y + slot.h - camera.cy) * camera.zoom;

      const topSafe = breadcrumb.length > 0 ? 44 : 10;
      const canPlaceAbove = slotTop >= boxH + gap + topSafe;
      const canPlaceBelow = slotBottom + gap + boxH + 10 <= h;

      let placement: 'above' | 'below' = 'above';
      let top = slotTop - boxH - gap;

      if (canPlaceAbove) {
        placement = 'above';
        top = slotTop - boxH - gap;
      } else if (canPlaceBelow) {
        placement = 'below';
        top = slotBottom + gap;
      } else if (slotTop > h - slotBottom) {
        placement = 'above';
        top = Math.max(topSafe, slotTop - boxH - gap);
      } else {
        placement = 'below';
        top = Math.min(h - boxH - 10, slotBottom + gap);
      }

      const left = Math.max(8, Math.min(w - boxW - 8, slotCx - boxW / 2));
      const arrowX = Math.max(18, Math.min(boxW - 18, slotCx - left));

      return { left, top, width: boxW, placement, arrowX };
    }, [
      breadcrumb.length,
      camera.cx,
      camera.cy,
      camera.zoom,
      focusMember.id,
      selectedEntry,
      viewportSize.h,
      viewportSize.w,
    ]);

    const getEdgeColor = (edge: Tree5Edge): string => {
      if (edge.isHighlight || edge.kind === 'focus_spine') return palette.edgeFocusSpine;
      if (edge.kind === 'maternal') return palette.edgeMaternal;
      if (edge.kind === 'descendant') return palette.edgeDescendant;
      return palette.edgePaternal;
    };

    const getAvatarGeometry = (slot: Tree5PersonSlot, isFocusUnit = false) => {
      if (slot.isStackedGrandchild) {
        const r = compact ? 12.5 : 14.5;
        const cx = slot.x + (compact ? 19 : 21);
        const cy = slot.y + slot.h / 2;
        return { cx, cy, r };
      }
      if (compact) {
        const r = slot.isFocus ? 22 : slot.isSecondaryCircle ? 16 : 19;
        const cx = slot.x + slot.w / 2;
        const cy = slot.y + (isFocusUnit || slot.isFocus ? 27 : 23);
        return { cx, cy, r };
      }
      if (slot.isStackedSpouse) {
        const r = 10.5;
        const cx = slot.x + 18;
        const cy = slot.y + slot.h / 2;
        return { cx, cy, r };
      }
      const r = slot.isFocus ? 19 : 16;
      const cx = slot.x + (slot.isFocus ? 26 : 23);
      const cy = slot.y + slot.h / 2;
      return { cx, cy, r };
    };

    /* ==================== COMPACT STACKED GRANDCHILD CARD (├ / └ BRANCH) ==================== */
    const renderStackedGrandchildSlot = (unit: Tree5UnitNode, slot: Tree5PersonSlot) => {
      const m = slot.member;
      const lin = lineageMap[m.id];
      const isSelected = selectedMemberId === m.id;
      const isDeceased = !m.isLiving;
      const { cx: avatarCx, cy: avatarCy, r: avatarR } = getAvatarGeometry(slot);
      const clipId = `t5-av-${unit.id}-${m.id}`;
      const textX = avatarCx + avatarR + 8;

      const doiTag = formatGenerationTag(m, lin, slot);
      const badgeDoi = getCircleDoiNumber(lin);
      const kicker = [slot.roleLabel, doiTag].filter(Boolean).join(' · ');
      // In Icon tròn mode, display compact year without ever truncating digits (e.g. "Cháu nội · 2009")
      const compactYear = m.birthYear
        ? m.isLiving
          ? String(m.birthYear)
          : `${m.birthYear}–${m.deathYear ?? '?'}`
        : m.isLiving
          ? ''
          : 'Tiên tổ';
      const lifeLine = compact ? compactYear : formatLifeRich(m);

      const lines: Array<{ text: string; size: number; weight: string; fill: string; gapAfter: number }> = compact
        ? [
            {
              text: truncateText(getShortName(m.fullName), 13),
              size: 10.4,
              weight: '700',
              fill: palette.textPrimary,
              gapAfter: 13.5,
            },
            {
              text: [slot.roleLabel, compactYear].filter(Boolean).join(' · '),
              size: 8.7,
              weight: '600',
              fill: slot.side === 'maternal' ? palette.textRoleMaternal : palette.textRolePaternal,
              gapAfter: 0,
            },
          ]
        : [
            {
              text: truncateText(kicker, 21),
              size: 9,
              weight: '700',
              fill: slot.side === 'maternal' ? palette.textRoleMaternal : palette.textRolePaternal,
              gapAfter: 14,
            },
            {
              text: truncateText(m.fullName, 19),
              size: 11.4,
              weight: '700',
              fill: palette.textPrimary,
              gapAfter: lifeLine ? 13.5 : 0,
            },
            ...(lifeLine
              ? [
                  {
                    text: truncateText(lifeLine, 21),
                    size: 9.2,
                    weight: '500',
                    fill: palette.textSecondary,
                    gapAfter: 0,
                  },
                ]
              : []),
          ];

      const totalH = lines.reduce((acc, l) => acc + l.gapAfter, 0);
      let cursorY = slot.y + slot.h / 2 - totalH / 2 + 3.5;
      // Harmonize Icon-mode stacked grandchildren with a smooth capsule silhouette
      const cardRx = compact ? slot.h / 2 : 10;

      const cardFill =
        slot.side === 'maternal'
          ? palette.cardMaternalBg
          : isDeceased
            ? palette.cardDeceasedBg
            : palette.cardBg;
      const cardStroke = isSelected
        ? palette.cardSelectedBorder
        : slot.side === 'maternal'
          ? palette.cardMaternalBorder
          : palette.cardBorder;

      return (
        <g
          key={`${unit.id}-${m.id}`}
          data-node-hit="true"
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            if (dragRef.current.moved) return;
            handleTapMember(m.id);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!isMobile && m.id !== focusMember.id) {
              onSelectMember(null);
              onSetAsFocus(m.id);
            }
          }}
        >
          <title>
            {m.fullName} — {kicker}
            {lifeLine ? ` (${lifeLine})` : ''}
          </title>

          <rect
            x={slot.x}
            y={slot.y}
            width={slot.w}
            height={slot.h}
            rx={cardRx}
            fill={cardFill}
            stroke={cardStroke}
            strokeWidth={isSelected ? 2.2 : 1.15}
          />

          {isSelected && (
            <rect
              x={slot.x - 2.5}
              y={slot.y - 2.5}
              width={slot.w + 5}
              height={slot.h + 5}
              rx={cardRx + 2}
              fill="none"
              stroke={palette.cardSelectedBorder}
              strokeWidth={1.6}
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          )}

          <circle
            cx={avatarCx}
            cy={avatarCy}
            r={avatarR}
            fill={palette.avatarBg}
            stroke={slot.side === 'maternal' ? palette.edgeMaternal : palette.edgePaternal}
            strokeWidth={1.35}
          />
          {m.photoUrl ? (
            <image
              href={m.photoUrl}
              x={avatarCx - avatarR}
              y={avatarCy - avatarR}
              width={avatarR * 2}
              height={avatarR * 2}
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid slice"
            />
          ) : (
            <text
              x={avatarCx}
              y={avatarCy + 3.5}
              textAnchor="middle"
              fontSize={compact ? '9' : '9.8'}
              fontWeight="700"
              fill={palette.textPrimary}
              style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
            >
              {getInitials(m.fullName)}
            </text>
          )}

          {/* Harmonized Đời micro-badge in Icon tròn mode matching single grandchild circle */}
          {compact && badgeDoi && (
            <g pointerEvents="none">
              <rect
                x={slot.x + slot.w - 28}
                y={slot.y - 5}
                width={22}
                height={12}
                rx={6}
                fill={isGold ? '#2B2218' : '#FFFFFF'}
                stroke={slot.side === 'maternal' ? palette.edgeMaternal : palette.edgePaternal}
                strokeWidth={0.9}
              />
              <text
                x={slot.x + slot.w - 17}
                y={slot.y + 3.8}
                textAnchor="middle"
                fontSize="7.6"
                fontWeight="700"
                fill={isGold ? '#F2C15A' : '#44403C'}
                style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
              >
                Đ{badgeDoi}
              </text>
            </g>
          )}

          {lines.map((line, i) => {
            const y = cursorY;
            cursorY += line.gapAfter;
            return (
              <text
                key={i}
                x={textX}
                y={y}
                fontSize={String(line.size)}
                fontWeight={line.weight}
                fill={line.fill}
                style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
              >
                {line.text}
              </text>
            );
          })}
        </g>
      );
    };

    /* ==================== MODE A: CIRCULAR EMBLEM (ICON TRÒN) ==================== */
    const renderCircleSlot = (unit: Tree5UnitNode, slot: Tree5PersonSlot) => {
      if (slot.isStackedGrandchild) {
        return renderStackedGrandchildSlot(unit, slot);
      }

      const m = slot.member;
      const lin = lineageMap[m.id];
      const isFocus = slot.isFocus;
      const isFocusUnit = unit.kind === 'focus';
      const isSelected = selectedMemberId === m.id;
      const isDeceased = !m.isLiving;
      const { cx, cy, r } = getAvatarGeometry(slot, isFocusUnit);
      const clipId = `t5-av-${unit.id}-${m.id}`;
      const badgeDoi = getCircleDoiNumber(lin);

      const isDivorcedSlot = Boolean(slot.isDivorced);
      const divorcedStroke = isGold ? '#8B7B65' : '#94A3B8';
      const ringColor = isSelected
        ? palette.cardSelectedBorder
        : isDivorcedSlot
          ? divorcedStroke
          : isFocus
            ? isGold
              ? '#F5C76B'
              : '#064E3B'
            : slot.side === 'maternal'
              ? palette.edgeMaternal
              : slot.isSpouse
                ? palette.bridgeStroke
                : m.gender === 'female'
                  ? isGold
                    ? '#D48C9A'
                    : '#D97706'
                  : palette.edgePaternal;

      // Keep Focus & Focus-spouse labels aligned on the exact same horizontal baseline!
      const labelPillY = slot.y + (isFocusUnit ? 53 : 45);
      const shortName = truncateText(
        getShortName(m.fullName),
        slot.isSecondaryCircle ? 9 : 10
      );
      const shortRole = truncateText(
        slot.roleLabel,
        slot.isSecondaryCircle ? 11 : 15
      );

      return (
        <g
          key={`${unit.id}-${m.id}`}
          data-node-hit="true"
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            if (dragRef.current.moved) return;
            handleTapMember(m.id);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!isMobile && m.id !== focusMember.id) {
              onSelectMember(null);
              onSetAsFocus(m.id);
            }
          }}
        >
          <title>
            {m.fullName} — {slot.roleLabel}
            {formatLifeShort(m) ? ` (${formatLifeShort(m)})` : ''}
          </title>

          <rect
            x={slot.x}
            y={slot.y}
            width={slot.w}
            height={slot.h}
            rx={10}
            fill="transparent"
          />

          {(isFocus || isSelected) && (
            <circle
              cx={cx}
              cy={cy}
              r={r + 4.5}
              fill="none"
              stroke={isSelected ? palette.cardSelectedBorder : ringColor}
              strokeWidth={isSelected ? 1.8 : 1.5}
              strokeDasharray={isSelected && !isFocus ? '4 2.5' : undefined}
              opacity={0.8}
              pointerEvents="none"
            />
          )}

          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill={
              isFocus && !isGold
                ? '#064E3B'
                : isDeceased
                  ? palette.cardDeceasedBg
                  : palette.avatarBg
            }
            stroke={ringColor}
            strokeWidth={isFocus || isSelected ? 2.5 : 1.8}
            strokeDasharray={isDivorcedSlot && !isSelected ? '3.5 2.5' : undefined}
          />

          {m.photoUrl ? (
            <image
              href={m.photoUrl}
              x={cx - r}
              y={cy - r}
              width={r * 2}
              height={r * 2}
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid slice"
              opacity={isDeceased ? 0.84 : 1}
            />
          ) : (
            <text
              x={cx}
              y={cy + (slot.isSecondaryCircle ? 3.5 : 4)}
              textAnchor="middle"
              fontSize={isFocus ? '11.5' : slot.isSecondaryCircle ? '9.2' : '10.2'}
              fontWeight="700"
              fill={isFocus && !isGold ? '#FFFFFF' : palette.textPrimary}
              style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
            >
              {getInitials(m.fullName)}
            </text>
          )}

          {/* Only show Đời badge for genuine Đinh Xuân descendants (never misleading Đ1/Đ2!) */}
          {badgeDoi && !slot.isSecondaryCircle && (
            <g pointerEvents="none">
              <rect
                x={cx + r - 10}
                y={cy - r - 3}
                width={23}
                height={13}
                rx={6.5}
                fill={isGold ? '#2B2218' : '#FFFFFF'}
                stroke={ringColor}
                strokeWidth={0.95}
              />
              <text
                x={cx + r + 1.5}
                y={cy - r + 6.5}
                textAnchor="middle"
                fontSize="8"
                fontWeight="700"
                fill={isGold ? '#F2C15A' : '#44403C'}
                style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
              >
                Đ{badgeDoi}
              </text>
            </g>
          )}

          <rect
            x={slot.x + 2}
            y={labelPillY}
            width={slot.w - 4}
            height={16.5}
            rx={5.5}
            fill={
              isFocus
                ? isGold
                  ? '#3A2C19'
                  : '#064E3B'
                : isGold
                  ? '#1A1510'
                  : '#FFFFFF'
            }
            fillOpacity={0.92}
          />
          <text
            x={cx}
            y={labelPillY + 11.4}
            textAnchor="middle"
            fontSize={isFocus ? '10.2' : slot.isSecondaryCircle ? '8.8' : '9.6'}
            fontWeight="700"
            fill={isFocus && !isGold ? '#FFFFFF' : palette.textPrimary}
            style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
          >
            {shortName}
          </text>

          <text
            x={cx}
            y={labelPillY + 27.5}
            textAnchor="middle"
            fontSize={slot.isSecondaryCircle ? '8' : '8.6'}
            fontWeight="600"
            fill={
              isDivorcedSlot
                ? palette.textMuted
                : slot.isSpouse
                  ? palette.textSpouseRole
                  : slot.side === 'maternal'
                    ? palette.textRoleMaternal
                    : palette.textRolePaternal
            }
            style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
          >
            {shortRole}
          </text>
        </g>
      );
    };

    /* ==================== MODE B: RICH FULL PROFILE CARD (SMART VERTICAL CENTERING) ==================== */
    const renderFullSlot = (unit: Tree5UnitNode, slot: Tree5PersonSlot) => {
      if (slot.isStackedGrandchild) {
        return renderStackedGrandchildSlot(unit, slot);
      }

      const m = slot.member;
      const lin = lineageMap[m.id];
      const isFocus = slot.isFocus;
      const isSelected = selectedMemberId === m.id;
      const isDeceased = !m.isLiving;
      const { cx: avatarCx, cy: avatarCy, r: avatarR } = getAvatarGeometry(slot);
      const clipId = `t5-av-${unit.id}-${m.id}`;

      // Lightweight stacked Con Dâu / Con Rể footer strip with mini Heart ♥ (or neutral ⊘ when divorced)
      if (slot.isStackedSpouse) {
        const textX = avatarCx + avatarR + 8;
        const lifeShort = formatLifeShort(m);
        const isDivorcedSp = Boolean(slot.isDivorced);
        const divNeutral = isGold ? '#8B7B65' : '#94A3B8';
        return (
          <g
            key={`${unit.id}-${m.id}`}
            data-node-hit="true"
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              if (dragRef.current.moved) return;
              handleTapMember(m.id);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (!isMobile && m.id !== focusMember.id) {
                onSelectMember(null);
                onSetAsFocus(m.id);
              }
            }}
          >
            <title>
              {m.fullName} — {slot.roleLabel}
              {lifeShort ? ` (${lifeShort})` : ''}
            </title>

            <g clipPath={`url(#t5-unit-clip-${unit.id})`}>
              <rect
                x={slot.x}
                y={slot.y}
                width={slot.w}
                height={slot.h}
                fill={palette.stackedSpouseBg}
                opacity={isDivorcedSp ? 0.78 : 1}
              />
              <line
                x1={slot.x}
                y1={slot.y}
                x2={slot.x + slot.w}
                y2={slot.y}
                stroke={isDivorcedSp ? divNeutral : palette.stackedSpouseDivider}
                strokeWidth={1.1}
                strokeDasharray={isDivorcedSp ? '3.5 2.5' : undefined}
              />
            </g>

            {isSelected && (
              <rect
                x={slot.x - 2}
                y={slot.y - 1}
                width={slot.w + 4}
                height={slot.h + 2}
                rx={7}
                fill="none"
                stroke={palette.cardSelectedBorder}
                strokeWidth={1.8}
                pointerEvents="none"
              />
            )}

            <circle
              cx={avatarCx}
              cy={avatarCy}
              r={avatarR}
              fill={palette.avatarBg}
              stroke={isDivorcedSp ? divNeutral : palette.bridgeStroke}
              strokeWidth={1.2}
              strokeDasharray={isDivorcedSp ? '2.5 2' : undefined}
            />
            {m.photoUrl ? (
              <image
                href={m.photoUrl}
                x={avatarCx - avatarR}
                y={avatarCy - avatarR}
                width={avatarR * 2}
                height={avatarR * 2}
                clipPath={`url(#${clipId})`}
                preserveAspectRatio="xMidYMid slice"
              />
            ) : (
              <text
                x={avatarCx}
                y={avatarCy + 3.1}
                textAnchor="middle"
                fontSize="8.2"
                fontWeight="700"
                fill={palette.textPrimary}
                style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
              >
                {getInitials(m.fullName)}
              </text>
            )}

            {/* Mini crisp rose heart ♥ for active marriage, or calm neutral ⊘ for divorced */}
            {isDivorcedSp ? (
              <g pointerEvents="none">
                <circle
                  cx={textX + 3.5}
                  cy={slot.y + 10.2}
                  r={3.3}
                  fill="none"
                  stroke={divNeutral}
                  strokeWidth={1.1}
                />
                <line
                  x1={textX + 1.3}
                  y1={slot.y + 12.4}
                  x2={textX + 5.7}
                  y2={slot.y + 8.0}
                  stroke={divNeutral}
                  strokeWidth={1.1}
                />
              </g>
            ) : (
              <path
                d={HEART_UNIT_PATH}
                transform={`translate(${textX + 3.5}, ${slot.y + 10.5}) scale(3.5)`}
                fill={palette.heartFill}
                pointerEvents="none"
              />
            )}
            <text
              x={textX + 10}
              y={slot.y + 13}
              fontSize="8.8"
              fontWeight="700"
              fill={isDivorcedSp ? palette.textMuted : palette.textSpouseRole}
              style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
            >
              {truncateText(
                `${slot.roleLabel}${lifeShort ? ` · ${lifeShort}` : ''}`,
                22
              )}
            </text>
            <text
              x={textX}
              y={slot.y + 25}
              fontSize="10.4"
              fontWeight="700"
              fill={isDivorcedSp ? palette.textSecondary : palette.textPrimary}
              style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
            >
              {truncateText(m.fullName, 20)}
            </text>
          </g>
        );
      }

      // Rich 2-to-4-Line Profile Card with dynamic vertical centering (zero bottom void!)
      const textX = avatarCx + avatarR + 9;
      const doiStr = formatGenerationTag(m, lin, slot);
      const orderStr =
        unit.kind === 'child' && m.birthOrder ? `Thứ ${m.birthOrder}` : '';
      const kickerLine = [slot.roleLabel, doiStr, orderStr].filter(Boolean).join(' · ');
      const lifeLine = formatLifeRich(m);
      const contextLine = formatContextLine(m);

      const cardFill = isFocus
        ? palette.cardFocusBg
        : slot.isSpouse && unit.kind === 'focus'
          ? palette.spouseBg
          : slot.side === 'maternal'
            ? palette.cardMaternalBg
            : isDeceased
              ? palette.cardDeceasedBg
              : palette.cardBg;

      const cardStroke = isSelected
        ? palette.cardSelectedBorder
        : isFocus
          ? palette.cardFocusBorder
          : slot.isSpouse && unit.kind === 'focus'
            ? palette.spouseBorder
            : slot.side === 'maternal'
              ? palette.cardMaternalBorder
              : palette.cardBorder;

      const nameColor = isFocus && !isGold ? '#FFFFFF' : palette.textPrimary;
      const subColor =
        isFocus && !isGold
          ? '#D1FAE5'
          : isFocus && isGold
            ? '#DFC99B'
            : palette.textSecondary;
      const mutedColor =
        isFocus && !isGold
          ? '#A7F3D0'
          : isFocus && isGold
            ? '#BFA67A'
            : palette.textMuted;
      const roleColor =
        isFocus && !isGold
          ? '#FDE68A'
          : slot.isSpouse && unit.kind !== 'parents'
            ? palette.textSpouseRole
            : slot.side === 'maternal'
              ? palette.textRoleMaternal
              : palette.textRolePaternal;

      // Assemble active text lines and center them mathematically around slot vertical midpoint!
      const textLines: Array<{
        text: string;
        size: number;
        weight: string;
        fill: string;
        stepAfter: number;
      }> = [
        {
          text: truncateText(kickerLine, isFocus ? 24 : 21),
          size: 9.4,
          weight: '700',
          fill: roleColor,
          stepAfter: isFocus ? 16.5 : 15.5,
        },
        {
          text: truncateText(m.fullName, isFocus ? 21 : 19),
          size: isFocus ? 13 : 12,
          weight: '700',
          fill: nameColor,
          stepAfter: lifeLine || contextLine ? (isFocus ? 15.5 : 14.5) : 0,
        },
      ];
      if (lifeLine) {
        textLines.push({
          text: truncateText(lifeLine, isFocus ? 24 : 22),
          size: 9.6,
          weight: '500',
          fill: subColor,
          stepAfter: contextLine ? (isFocus ? 14 : 13.5) : 0,
        });
      }
      if (contextLine) {
        textLines.push({
          text: truncateText(contextLine, isFocus ? 25 : 22),
          size: 9.1,
          weight: '500',
          fill: mutedColor,
          stepAfter: 0,
        });
      }

      const blockSpan = textLines.reduce((sum, l) => sum + l.stepAfter, 0);
      let lineY = slot.y + slot.h / 2 - blockSpan / 2 + 3.5;

      return (
        <g
          key={`${unit.id}-${m.id}`}
          data-node-hit="true"
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            if (dragRef.current.moved) return;
            handleTapMember(m.id);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!isMobile && m.id !== focusMember.id) {
              onSelectMember(null);
              onSetAsFocus(m.id);
            }
          }}
        >
          <title>
            {m.fullName} — {kickerLine}
            {lifeLine ? ` (${lifeLine})` : ''}
            {contextLine ? ` · ${contextLine}` : ''}
          </title>

          {!unit.stackedSpouses ? (
            <rect
              x={slot.x}
              y={slot.y}
              width={slot.w}
              height={slot.h}
              rx={11}
              fill={cardFill}
              stroke={cardStroke}
              strokeWidth={
                isSelected
                  ? 2.4
                  : isFocus
                    ? 2.1
                    : slot.isSpouse && unit.kind === 'focus'
                      ? 1.5
                      : 1.25
              }
            />
          ) : (
            <g clipPath={`url(#t5-unit-clip-${unit.id})`}>
              <rect
                x={slot.x}
                y={slot.y}
                width={slot.w}
                height={slot.h}
                fill={cardFill}
              />
            </g>
          )}

          {isSelected && (
            <rect
              x={slot.x - 3}
              y={slot.y - 3}
              width={slot.w + 6}
              height={slot.h + 6}
              rx={13}
              fill="none"
              stroke={palette.cardSelectedBorder}
              strokeWidth={1.7}
              strokeDasharray="4 3"
              opacity={0.9}
              pointerEvents="none"
            />
          )}

          <circle
            cx={avatarCx}
            cy={avatarCy}
            r={avatarR}
            fill={isFocus && !isGold ? '#047857' : palette.avatarBg}
            stroke={
              isFocus
                ? isGold
                  ? '#F2C15A'
                  : '#6EE7B7'
                : slot.side === 'maternal'
                  ? palette.edgeMaternal
                  : slot.isSpouse
                    ? palette.bridgeStroke
                    : m.gender === 'female'
                      ? '#D97706'
                      : '#0F5132'
            }
            strokeWidth={1.5}
          />

          {m.photoUrl ? (
            <image
              href={m.photoUrl}
              x={avatarCx - avatarR}
              y={avatarCy - avatarR}
              width={avatarR * 2}
              height={avatarR * 2}
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid slice"
              opacity={isDeceased ? 0.85 : 1}
            />
          ) : (
            <text
              x={avatarCx}
              y={avatarCy + 4}
              textAnchor="middle"
              fontSize={isFocus ? '11.5' : '10.5'}
              fontWeight="700"
              fill={isFocus && !isGold ? '#FFFFFF' : palette.textPrimary}
              style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
            >
              {getInitials(m.fullName)}
            </text>
          )}

          {textLines.map((line, i) => {
            const y = lineY;
            lineY += line.stepAfter;
            return (
              <text
                key={i}
                x={textX}
                y={y}
                fontSize={String(line.size)}
                fontWeight={line.weight}
                fill={line.fill}
                style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
              >
                {line.text}
              </text>
            );
          })}
        </g>
      );
    };

    /* ==================== HEART & DIVORCED MARRIAGE BRIDGES ==================== */
    const renderHeartMedallion = (cx: number, cy: number, radius: number, heartScale: number) => (
      <g pointerEvents="none">
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill={palette.heartMedallionBg}
          stroke={palette.heartMedallionBorder}
          strokeWidth={1.35}
        />
        <path
          d={HEART_UNIT_PATH}
          transform={`translate(${cx}, ${cy + 0.5}) scale(${heartScale})`}
          fill={palette.heartFill}
        />
      </g>
    );

    const renderDivorcedMedallion = (cx: number, cy: number, radius: number) => {
      const neutralStroke = isGold ? '#9A8870' : '#94A3B8';
      const innerR = Math.max(2.6, radius * 0.44);
      return (
        <g pointerEvents="none">
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill={isGold ? '#1B1611' : '#F8FAFC'}
            stroke={neutralStroke}
            strokeWidth={1.2}
          />
          <circle
            cx={cx}
            cy={cy}
            r={innerR}
            fill="none"
            stroke={neutralStroke}
            strokeWidth={1.2}
          />
          <line
            x1={cx - innerR * 0.78}
            y1={cy + innerR * 0.78}
            x2={cx + innerR * 0.78}
            y2={cy - innerR * 0.78}
            stroke={neutralStroke}
            strokeWidth={1.2}
          />
        </g>
      );
    };

    const renderBridge = (unit: Tree5UnitNode, b: Tree5MarriageBridge, idx: number) => {
      if (b.isSeparatorOnly) {
        // Subtle separator between 3+ adjacent spouses (never a heart between two wives!)
        return (
          <g key={`${unit.id}-br-${idx}`} pointerEvents="none">
            <line
              x1={b.x1 + 3}
              y1={b.y1}
              x2={b.x2 - 3}
              y2={b.y2}
              stroke={isGold ? '#5D4C37' : '#CBD5E1'}
              strokeWidth={1.2}
              strokeDasharray="2.5 3"
              strokeOpacity={0.7}
            />
          </g>
        );
      }

      if (b.isDivorced) {
        // Divorced marriage bridge: calm neutral dashed line + hollow ⊘ medallion (NO red heart!)
        const neutralStroke = isGold ? '#9A8870' : '#94A3B8';
        return (
          <g key={`${unit.id}-br-${idx}`} pointerEvents="none" data-divorced-bridge="true">
            <line
              x1={b.x1}
              y1={b.y1}
              x2={b.x2}
              y2={b.y2}
              stroke={neutralStroke}
              strokeWidth={1.7}
              strokeDasharray="4 3"
              strokeOpacity={0.85}
            />
            {renderDivorcedMedallion(
              b.midX,
              b.midY,
              unit.kind === 'child' ? 5.8 : compact ? 6.8 : 8.2
            )}
          </g>
        );
      }

      if (b.style === 'ceremonial') {
        // Focus Couple: rich double warm gold bar + prominent Rose Heart ♥ medallion
        return (
          <g key={`${unit.id}-br-${idx}`} pointerEvents="none">
            <line
              x1={b.x1 - 1}
              y1={b.y1 - 2.3}
              x2={b.x2 + 1}
              y2={b.y2 - 2.3}
              stroke={palette.bridgeStroke}
              strokeWidth={1.85}
            />
            <line
              x1={b.x1 - 1}
              y1={b.y1 + 2.3}
              x2={b.x2 + 1}
              y2={b.y2 + 2.3}
              stroke={palette.bridgeStroke}
              strokeWidth={1.85}
            />
            {renderHeartMedallion(
              b.midX,
              b.midY,
              compact ? 8 : 9.8,
              compact ? 4.3 : 5.4
            )}
          </g>
        );
      }

      if (b.style === 'parents_split') {
        // Separated Cha – Mẹ: crisp two-tone Paternal/Maternal marriage bar + Rose Heart ♥
        return (
          <g key={`${unit.id}-br-${idx}`} pointerEvents="none">
            <line
              x1={b.x1}
              y1={b.y1}
              x2={b.midX}
              y2={b.midY}
              stroke={palette.edgePaternal}
              strokeWidth={2.2}
              strokeOpacity={0.9}
            />
            <line
              x1={b.midX}
              y1={b.midY}
              x2={b.x2}
              y2={b.y2}
              stroke={palette.edgeMaternal}
              strokeWidth={2.2}
              strokeOpacity={0.9}
            />
            {renderHeartMedallion(
              b.midX,
              b.midY,
              compact ? 7.5 : 8.8,
              compact ? 4.0 : 4.8
            )}
          </g>
        );
      }

      // Lightweight secondary couples (Ông Bà + Heart ♥; Circle-mode Con – Dâu/Rể solid rim-to-rim bridge + Heart ♥)
      const isChildCompanion = unit.kind === 'child';
      return (
        <g key={`${unit.id}-br-${idx}`} pointerEvents="none">
          <line
            x1={b.x1}
            y1={b.y1}
            x2={b.x2}
            y2={b.y2}
            stroke={
              isChildCompanion
                ? palette.bridgeStroke
                : unit.side === 'maternal'
                  ? palette.edgeMaternal
                  : palette.edgePaternal
            }
            strokeWidth={isChildCompanion ? 1.85 : 1.95}
            strokeOpacity={0.92}
          />
          {renderHeartMedallion(
            b.midX,
            b.midY,
            isChildCompanion ? 6.2 : compact ? 6.8 : 7.8,
            isChildCompanion ? 3.4 : compact ? 3.7 : 4.3
          )}
        </g>
      );
    };

    const renderBranchChip = (chip: Tree5BranchChip) => {
      const isMaternal = chip.side === 'maternal';
      const isCollapsed = !chip.expanded;
      const bg = isCollapsed
        ? isMaternal
          ? palette.chipMaternalBg
          : palette.chipCollapsedBg
        : palette.chipExpandedBg;
      const border = isCollapsed
        ? isMaternal
          ? palette.chipMaternalBorder
          : palette.chipCollapsedBorder
        : palette.chipExpandedBorder;
      const textFill = isCollapsed
        ? isMaternal
          ? palette.chipMaternalText
          : palette.chipCollapsedText
        : palette.chipExpandedText;

      return (
        <g key={chip.id}>
          {chip.connectorPathD && (
            <path
              d={chip.connectorPathD}
              fill="none"
              stroke={isMaternal ? palette.edgeMaternal : palette.edgePaternal}
              strokeWidth={1.45}
              strokeDasharray={
                chip.kind === 'child_grandchildren' ? undefined : '3 2.5'
              }
              strokeOpacity={0.78}
              pointerEvents="none"
            />
          )}
          <g
            data-node-hit="true"
            data-chip-kind={chip.kind}
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              if (dragRef.current.moved) return;
              onToggleChip(chip);
            }}
          >
            <rect
              x={chip.x - 6}
              y={chip.y - 6}
              width={chip.w + 12}
              height={chip.h + 12}
              rx={chip.h / 2 + 6}
              fill="transparent"
            />
            <rect
              x={chip.x}
              y={chip.y}
              width={chip.w}
              height={chip.h}
              rx={chip.h / 2}
              fill={bg}
              stroke={border}
              strokeWidth={isCollapsed ? 1.45 : 1.15}
            />
            <text
              x={chip.x + chip.w / 2}
              y={chip.y + chip.h / 2 + 3.6}
              textAnchor="middle"
              fontSize={chip.w <= 28 ? '12' : '9.8'}
              fontWeight="700"
              fill={textFill}
              style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
            >
              {chip.label}
            </text>
          </g>
        </g>
      );
    };

    return (
      <div
        ref={containerRef}
        data-testid="tree5-vector-canvas"
        className={`relative flex-1 flex flex-col overflow-hidden border transition-colors ${
          isFullscreen
            ? 'fixed inset-0 z-50 w-screen h-[100dvh] rounded-none border-none'
            : 'rounded-xl sm:rounded-2xl shadow-xs'
        } ${
          isGold ? 'bg-[#110E0B] border-[#3F3323]' : 'bg-[#FBF9F5] border-[#E5DFD3]'
        }`}
      >
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={(e) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('[data-hud-control="true"]')) return;
            zoomBy(1.22, e.clientX, e.clientY);
          }}
          className={`relative w-full flex-1 select-none touch-none ${
            isFullscreen
              ? 'h-[100dvh]'
              : isMobile
                ? 'h-[calc(100dvh-204px)] min-h-[440px]'
                : 'h-[calc(100dvh-134px)] min-h-[540px]'
          } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        >
          <svg
            ref={svgRef}
            width="100%"
            height="100%"
            viewBox={`${viewMinX} ${viewMinY} ${viewW} ${viewH}`}
            className="block w-full h-full"
            role="img"
            aria-label={`Sơ đồ Cây 5 đời Nội – Ngoại của ${focusMember.fullName}`}
          >
            <defs>
              {/* Elevated soft shadow for the ceremonial Focus Couple frame */}
              <filter id="t5-couple-shadow" x="-12%" y="-18%" width="124%" height="145%">
                <feDropShadow
                  dx="0"
                  dy="3"
                  stdDeviation="5"
                  floodColor={isGold ? '#000000' : '#78501A'}
                  floodOpacity={isGold ? '0.45' : '0.16'}
                />
              </filter>

              {isGold && (
                <pattern
                  id="t5-gold-grid"
                  width="36"
                  height="36"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 36 0 L 0 0 0 36"
                    fill="none"
                    stroke={palette.gridStroke}
                    strokeWidth="0.6"
                  />
                </pattern>
              )}

              {layout.units.map((u) => {
                const slots = [u.primary, ...u.spouses];
                return (
                  <React.Fragment key={`defs-${u.id}`}>
                    {u.stackedSpouses && (
                      <clipPath id={`t5-unit-clip-${u.id}`}>
                        <rect x={u.x} y={u.y} width={u.w} height={u.h} rx={11} />
                      </clipPath>
                    )}
                    {slots.map((slot) => {
                      if (!slot.member.photoUrl) return null;
                      const { cx, cy, r } = getAvatarGeometry(slot, u.kind === 'focus');
                      return (
                        <clipPath
                          key={`clip-${u.id}-${slot.member.id}`}
                          id={`t5-av-${u.id}-${slot.member.id}`}
                        >
                          <circle cx={cx} cy={cy} r={r} />
                        </clipPath>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </defs>

            {isGold && (
              <rect
                x={viewMinX - 40}
                y={viewMinY - 40}
                width={viewW + 80}
                height={viewH + 80}
                fill="url(#t5-gold-grid)"
                pointerEvents="none"
              />
            )}

            {/* LAYER 1: BASE BLOODLINE CONNECTORS (dimmed cleanly when tracing a selected lineage path) */}
            <g
              pointerEvents="none"
              opacity={activeSelectionPaths.length > 0 ? 0.24 : 1}
              style={{ transition: 'opacity 180ms ease' }}
            >
              {layout.edges
                .filter((e) => !e.isHighlight)
                .map((edge) => (
                  <path
                    key={edge.id}
                    d={edge.pathD}
                    fill="none"
                    stroke={getEdgeColor(edge)}
                    strokeWidth={compact ? 1.9 : 2.15}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity={0.86}
                  />
                ))}
            </g>

            {/* LAYER 2: DIRECT FOCUS BLOODLINE SPINE */}
            <g
              pointerEvents="none"
              opacity={activeSelectionPaths.length > 0 ? 0.26 : 1}
              style={{ transition: 'opacity 180ms ease' }}
            >
              {layout.edges
                .filter((e) => e.isHighlight)
                .map((edge) => (
                  <path
                    key={`hl-${edge.id}`}
                    d={edge.pathD}
                    fill="none"
                    stroke={getEdgeColor(edge)}
                    strokeWidth={compact ? 2.4 : 2.85}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
            </g>

            {/* LAYER 2B: LIVE SELECTED LINEAGE PATH HIGHLIGHT */}
            {activeSelectionPaths.length > 0 && (
              <g pointerEvents="none">
                {activeSelectionPaths.map((d, i) => (
                  <React.Fragment key={`sel-path-${i}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={isGold ? '#F5C76B' : '#10B981'}
                      strokeWidth={compact ? 5.6 : 6.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={isGold ? 0.25 : 0.22}
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke={
                        selectedEntry?.slot.side === 'maternal'
                          ? isGold
                            ? '#F5B06B'
                            : '#B45309'
                          : isGold
                            ? '#F5C76B'
                            : '#047857'
                      }
                      strokeWidth={compact ? 2.8 : 3.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </React.Fragment>
                ))}
              </g>
            )}

            {/* LAYER 3: UNITS */}
            <g>
              {layout.units.map((unit) => {
                const isDimmedByPath =
                  Boolean(activeSelectionUnitSet) &&
                  activeSelectionPaths.length > 0 &&
                  !activeSelectionUnitSet!.has(unit.id);
                return (
                <g
                  key={unit.id}
                  opacity={isDimmedByPath ? 0.56 : 1}
                  style={{ transition: 'opacity 180ms ease' }}
                >
                  {unit.groupTag && (
                    <text
                      x={unit.x + unit.w / 2}
                      y={unit.y - 9}
                      textAnchor="middle"
                      fontSize={compact ? '9.8' : '10.8'}
                      fontWeight="700"
                      fill={
                        unit.side === 'maternal'
                          ? palette.maternalTag
                          : palette.paternalTag
                      }
                      style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}
                    >
                      {unit.groupTag}
                    </text>
                  )}

                  {/* Prominent Ceremonial Focus Couple Frame (Choice 2A — rich warm tint + crisp double border + soft shadow) */}
                  {unit.showCeremonialFrame && (
                    <g pointerEvents="none">
                      <rect
                        x={unit.x - 7}
                        y={unit.y - 7}
                        width={unit.w + 14}
                        height={unit.h + 14}
                        rx={17}
                        fill={palette.coupleFrameBg}
                        stroke={palette.coupleFrameBorder}
                        strokeWidth={2.2}
                        filter="url(#t5-couple-shadow)"
                      />
                      <rect
                        x={unit.x - 4}
                        y={unit.y - 4}
                        width={unit.w + 8}
                        height={unit.h + 8}
                        rx={14}
                        fill="none"
                        stroke={palette.coupleFrameInner}
                        strokeWidth={1}
                        opacity={0.75}
                      />
                    </g>
                  )}

                  {/* Delicate Soft Couple Capsule for Circle-mode Child Couples (distinguishes couples from standalone siblings) */}
                  {unit.showCoupleCapsule && !unit.showCeremonialFrame && (
                    <rect
                      x={unit.x}
                      y={unit.y}
                      width={unit.w}
                      height={unit.h}
                      rx={16}
                      fill={palette.softCapsuleBg}
                      fillOpacity={isGold ? 0.82 : 0.88}
                      stroke={palette.softCapsuleBorder}
                      strokeWidth={1.15}
                      pointerEvents="none"
                    />
                  )}

                  {/* Heart Marriage Bridges */}
                  {unit.bridges.map((b, idx) => renderBridge(unit, b, idx))}

                  {/* Primary person */}
                  {compact
                    ? renderCircleSlot(unit, unit.primary)
                    : renderFullSlot(unit, unit.primary)}

                  {/* Spouses */}
                  {unit.spouses.map((sp) =>
                    compact ? renderCircleSlot(unit, sp) : renderFullSlot(unit, sp)
                  )}

                  {/* Unified outer border for Full-mode Child card with stacked Con Dâu/Rể footer */}
                  {unit.stackedSpouses && (
                    <rect
                      x={unit.x}
                      y={unit.y}
                      width={unit.w}
                      height={unit.h}
                      rx={11}
                      fill="none"
                      stroke={palette.cardBorder}
                      strokeWidth={1.3}
                      pointerEvents="none"
                    />
                  )}
                </g>
                );
              })}
            </g>

            {/* LAYER 4: INTERACTIVE BRANCH EXPAND / COLLAPSE CHIPS (+N) */}
            <g>{layout.chips.map((chip) => renderBranchChip(chip))}</g>
          </svg>

          {/* TOP-LEFT FLOATING ANCESTOR TRAIL (ZERO EXTRA BOX HEIGHT!) */}
          <div
            data-hud-control="true"
            className={`absolute left-2.5 sm:left-3 top-2.5 sm:top-3 z-20 max-w-[calc(100%-56px)] flex items-center gap-1 px-2.5 py-1 rounded-xl border backdrop-blur-md shadow-xs overflow-x-auto no-scrollbar text-[11px] ${palette.hudSurface}`}
          >
            {breadcrumb.map((anc) => (
              <React.Fragment key={anc.id}>
                <button
                  type="button"
                  onClick={() => onSetAsFocus(anc.id)}
                  className={`font-medium hover:underline truncate max-w-[82px] sm:max-w-[130px] cursor-pointer shrink-0 ${
                    isGold ? 'text-[#CBB897] hover:text-[#F5C76B]' : 'text-stone-500 hover:text-emerald-900'
                  }`}
                >
                  {anc.shortName}
                </button>
                <ChevronRight
                  className="w-3 h-3 opacity-45 shrink-0"
                  aria-hidden="true"
                />
              </React.Fragment>
            ))}
            <span
              className={`font-bold truncate shrink-0 ${
                isGold ? 'text-[#F5C76B]' : 'text-emerald-950'
              }`}
            >
              {isMobile ? getShortName(focusMember.fullName) : focusMember.fullName}
            </span>
            {focusDoi && (
              <span className="opacity-65 font-medium shrink-0 tabular-nums">
                · Đ{focusDoi}
              </span>
            )}
          </div>

          {/* RIGHT-EDGE ICON-ONLY FLOATING HUD (NAVIGATION + VIEW STYLE + UTILITY) */}
          <div
            data-hud-control="true"
            className="absolute right-2.5 sm:right-3 top-2.5 sm:top-3 z-20 flex flex-col gap-1.5"
          >
            {/* Stack 1: Icon-only Navigation & Card Style (↑ Lên Cha · ← Quay lại · ⌂ Về gốc · ◎/▭ Kiểu thẻ) */}
            <div
              className={`flex flex-col rounded-xl border backdrop-blur-md shadow-sm overflow-hidden ${palette.hudSurface}`}
            >
              <button
                type="button"
                data-testid="v1-hud-compact-toggle"
                onClick={onToggleCompact}
                title={
                  compact
                    ? 'Đang ở chế độ Icon tròn — bấm để xem Thẻ đầy đủ'
                    : 'Đang ở chế độ Thẻ đầy đủ — bấm để xem Icon tròn'
                }
                aria-label={compact ? 'Chuyển sang Thẻ đầy đủ' : 'Chuyển sang Icon tròn'}
                className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                {compact ? (
                  <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <CircleDot className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              {canGoUpParent && onGoUpParent && (
                <>
                  <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
                  <button
                    type="button"
                    onClick={onGoUpParent}
                    title="Lên đời Cha / Mẹ"
                    aria-label="Lên đời Cha / Mẹ"
                    className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${
                      isGold ? 'text-[#F5C76B]' : 'text-emerald-900'
                    } ${palette.hudButtonHover}`}
                  >
                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              )}

              {canGoBack && onGoBack && (
                <>
                  <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
                  <button
                    type="button"
                    onClick={onGoBack}
                    title="Quay lại thành viên trước"
                    aria-label="Quay lại thành viên trước"
                    className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              )}

              {canGoHome && onGoHome && (
                <>
                  <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
                  <button
                    type="button"
                    onClick={onGoHome}
                    title="Về người trung tâm gốc"
                    aria-label="Về người trung tâm gốc"
                    className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${
                      isGold ? 'text-[#F5C76B]' : 'text-emerald-900'
                    } ${palette.hudButtonHover}`}
                  >
                    <Home className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {/* Stack 2: Theme, Export PNG & Viewport Camera */}
            <div
              className={`flex flex-col rounded-xl border backdrop-blur-md shadow-sm overflow-hidden ${palette.hudSurface}`}
            >
              <button
                type="button"
                onClick={onToggleTheme}
                title={
                  isGold
                    ? 'Chuyển sang giao diện Sáng'
                    : 'Chuyển sang giao diện Cổ điển vàng đồng'
                }
                aria-label="Đổi chủ đề Sáng / Cổ điển"
                className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                {isGold ? (
                  <Sun className="w-4 h-4 text-[#F5C76B]" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4 text-stone-700" aria-hidden="true" />
                )}
              </button>
              <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
              <button
                type="button"
                disabled={exportingPng}
                onClick={() => void handleExportPng()}
                title="Lưu ảnh Cây 5 đời (PNG sắc nét để gửi Zalo)"
                aria-label="Lưu ảnh Cây 5 đời (PNG)"
                className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50 ${palette.hudButtonHover}`}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
              </button>

              {!isMobile && (
                <>
                  <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
                  <button
                    type="button"
                    onClick={() => zoomBy(1.18)}
                    title="Phóng to"
                    aria-label="Phóng to"
                    className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
                  >
                    <ZoomIn className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
                  <button
                    type="button"
                    onClick={() => zoomBy(1 / 1.18)}
                    title="Thu nhỏ"
                    aria-label="Thu nhỏ"
                    className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
                  >
                    <ZoomOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              )}

              <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
              <button
                type="button"
                onClick={() => fitToViewport(false)}
                title="Thu gọn vừa khung hình"
                aria-label="Thu gọn vừa khung hình"
                className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
              <button
                type="button"
                onClick={() => centerOnFocus()}
                title="Căn giữa người trung tâm"
                aria-label="Căn giữa người trung tâm"
                className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                <Crosshair className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className={`h-px ${isGold ? 'bg-[#3C2F1F]' : 'bg-[#EAE4D8]'}`} />
              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                className={`w-[36px] h-[36px] flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                {isFullscreen ? (
                  <Shrink className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Expand className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* NON-BLOCKING PNG EXPORT STATUS TOAST */}
          {exportToast && (
            <div
              data-hud-control="true"
              role="status"
              className={`absolute left-1/2 -translate-x-1/2 top-12 z-40 px-3.5 py-1.5 rounded-full border shadow-md backdrop-blur-md text-xs font-semibold whitespace-nowrap ${
                isGold
                  ? 'bg-[#261E14]/95 border-[#6E552E] text-[#F5C76B]'
                  : 'bg-emerald-950/95 border-emerald-800 text-white'
              }`}
            >
              {exportToast}
            </div>
          )}

          {/* BOTTOM-LEFT QUIET ARCHIVAL LEGEND (SYNCED WITH HEART MARRIAGE ICON ♥) */}
          <div
            data-hud-control="true"
            className={`absolute left-2.5 sm:left-3 bottom-2.5 z-20 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2.5 py-1 rounded-lg border backdrop-blur-md text-[10.5px] sm:text-[11px] ${palette.hudSurface}`}
          >
            <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
              <span
                className="inline-block w-2.5 h-0.5 rounded-full"
                style={{ backgroundColor: palette.edgePaternal }}
                aria-hidden="true"
              />
              <span>Bên nội</span>
            </span>
            <span className="opacity-35" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
              <span
                className="inline-block w-2.5 h-0.5 rounded-full"
                style={{ backgroundColor: palette.edgeMaternal }}
                aria-hidden="true"
              />
              <span>Bên ngoại</span>
            </span>
            <span className="opacity-35" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
              <svg width="10" height="10" viewBox="-1.2 -1.1 2.4 2.2" aria-hidden="true">
                <path d={HEART_UNIT_PATH} fill={palette.heartFill} />
              </svg>
              <span>Vợ chồng</span>
            </span>
            {!isMobile && (
              <>
                <span className="opacity-35" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToV2WithMember(focusMember.id)}
                  className={`font-semibold underline-offset-2 hover:underline cursor-pointer whitespace-nowrap ${
                    isGold ? 'text-[#F5C76B]' : 'text-emerald-900'
                  }`}
                >
                  Mở Phả đồ toàn họ →
                </button>
              </>
            )}
          </div>

          {/* CHOICE 1A: ULTRA-SLIM ANCHORED FLOATING ACTION PILL (ZERO REPEATED INFO, ZERO OVERFLOW!) */}
          {selectedEntry && calloutBox && (
            <div
              data-hud-control="true"
              data-testid="tree5-anchored-callout"
              style={{
                left: `${Math.round(calloutBox.left)}px`,
                top: `${Math.round(calloutBox.top)}px`,
                width: `${Math.round(calloutBox.width)}px`,
              }}
              className={`absolute z-30 rounded-full border p-1 shadow-xl backdrop-blur-md transition-[left,top] duration-150 ${
                isGold
                  ? 'bg-[#1D1711]/97 border-[#634C2C] text-[#F7F0E3]'
                  : 'bg-white/98 border-[#D7CFC0] text-stone-900'
              }`}
            >
              {/* Directional Caret Arrow pointing directly to the tapped member */}
              <div
                aria-hidden="true"
                style={{ left: `${Math.round(calloutBox.arrowX - 5)}px` }}
                className={`absolute w-2.5 h-2.5 rotate-45 ${
                  calloutBox.placement === 'above'
                    ? '-bottom-[5.5px] border-r border-b'
                    : '-top-[5.5px] border-l border-t'
                } ${
                  isGold
                    ? 'bg-[#1D1711] border-[#634C2C]'
                    : 'bg-white border-[#D7CFC0]'
                }`}
              />

              {/* Single Ultra-Clean Action Row — Fits comfortably inside pill with ZERO overflow! */}
              <div className="relative flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedEntry.slot.member.id;
                    onSelectMember(null);
                    onOpenQuickProfile(id);
                  }}
                  className={`flex-1 h-[34px] px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    isGold
                      ? 'bg-[#F2C15A] text-[#1A130B] hover:bg-[#F7CE76]'
                      : 'bg-emerald-950 text-white hover:bg-emerald-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Hồ sơ</span>
                </button>

                {selectedEntry.slot.member.id !== focusMember.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const id = selectedEntry.slot.member.id;
                        onSelectMember(null);
                        onSetAsFocus(id);
                      }}
                      className={`flex-1 h-[34px] px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 border cursor-pointer transition-colors whitespace-nowrap ${
                        isGold
                          ? 'bg-[#2A2116] border-[#5E4A2D] text-[#F5EDE0] hover:bg-[#382C1D]'
                          : 'bg-[#FAF8F4] border-[#DCD4C5] text-stone-800 hover:bg-stone-100'
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Trung tâm</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const id = selectedEntry.slot.member.id;
                        onSelectMember(null);
                        onJumpToV2WithMember(id);
                      }}
                      title="Mở vị trí này trên Phả đồ toàn họ"
                      aria-label="Mở trên Phả đồ toàn họ"
                      className={`w-[34px] h-[34px] rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        isGold
                          ? 'bg-[#221B12] border-[#4A3B26] text-[#E7C271] hover:bg-[#2F2519]'
                          : 'bg-white border-[#E2DCD0] text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedEntry.slot.member.id;
                      onSelectMember(null);
                      onJumpToV2WithMember(id);
                    }}
                    className={`flex-1 h-[34px] px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 border cursor-pointer transition-colors whitespace-nowrap ${
                      isGold
                        ? 'bg-[#2A2116] border-[#5E4A2D] text-[#F5C76B] hover:bg-[#382C1D]'
                        : 'bg-[#FAF8F4] border-[#DCD4C5] text-emerald-950 hover:bg-stone-100'
                    }`}
                  >
                    <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Phả đồ họ</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);

Tree5VectorCanvas.displayName = 'Tree5VectorCanvas';
