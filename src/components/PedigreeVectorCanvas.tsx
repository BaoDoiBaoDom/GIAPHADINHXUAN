import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CircleDot,
  Columns2,
  Crosshair,
  Expand,
  Eye,
  GitBranch,
  Heart,
  LayoutGrid,
  Map as MapIcon,
  Maximize2,
  Moon,
  Rows2,
  Shrink,
  SlidersHorizontal,
  Sun,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { LineageInfo, Member } from '../types/genealogy';
import { toCircledNumber } from '../utils/genealogy';
import {
  TREE_V2_CFG,
  UNKNOWN_SPOUSE_BRANCH_ID,
  type RelationSubtreePlan,
  type TreeV2LayoutNode,
  type TreeV2LayoutResult,
  type TreeV2Orientation,
  type TreeV2SpouseBranch,
  type TreeV2Theme,
} from '../utils/treeV2';

export interface PedigreeVectorCanvasHandle {
  fitToViewport: () => void;
  centerOnNode: (memberId: string, targetZoom?: number) => void;
  fitHighlightPath: () => void;
  anchorNextLayoutOn: (memberId: string) => void;
}

interface PedigreeVectorCanvasProps {
  layout: TreeV2LayoutResult;
  members: Member[];
  lineageMap: Record<string, LineageInfo>;
  focusId: string;
  rootMember?: Member;
  theme: TreeV2Theme;
  orientation: TreeV2Orientation;
  compact: boolean;
  showSpouses: boolean;
  showMinimap: boolean;
  isMobile: boolean;
  canRootGoUp: boolean;
  canRootStepDown: boolean;
  collapsedCount: number;
  smartAutoCollapse: boolean;
  relationPlan: RelationSubtreePlan | null;
  selectedNodeId: string | null;
  onSelectNode: (memberId: string | null) => void;
  onToggleCollapseNode: (node: TreeV2LayoutNode) => void;
  onToggleSpouseBranch?: (node: TreeV2LayoutNode, branch: TreeV2SpouseBranch) => void;
  onOpenQuickProfile: (memberId: string) => void;
  onSetAsFocus: (memberId: string) => void;
  onSetAsRoot: (memberId: string) => void;
  onCompareWithMember: (memberId: string) => void;
  onToggleTheme: () => void;
  onToggleOrientation: () => void;
  onToggleCompact?: () => void;
  onRootUpOneLevel: () => void;
  onRootDownOneLevel: () => void;
  onToggleSmartCollapse: (next: boolean) => void;
  onOpenControls: () => void;
  onExitRelationMode: () => void;
  onFocusCommonAncestor?: (ancestorId: string) => void;
  onSwitchToMobileDrilldown?: () => void;
}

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

function truncateSvgText(text: string, maxChars: number): string {
  const t = text.trim();
  if (t.length <= maxChars) return t;
  return `${t.slice(0, Math.max(1, maxChars - 1))}…`;
}

function formatLifeShort(m: Member): string {
  if (!m.birthYear && !m.deathYear) return m.isLiving ? '' : 'Tiên tổ';
  if (!m.isLiving) return `${m.birthYear ?? '?'}–${m.deathYear ?? '?'}`;
  return `SN ${m.birthYear}`;
}

function formatLifeWithAge(m: Member): string {
  if (!m.birthYear && !m.deathYear) return m.isLiving ? '' : 'Tiên tổ';
  if (!m.isLiving) {
    if (m.birthYear && m.deathYear) return `${m.birthYear}–${m.deathYear}`;
    return m.birthYear ? `SN ${m.birthYear}` : `Mất ${m.deathYear}`;
  }
  if (m.birthYear) {
    const age = new Date().getFullYear() - m.birthYear;
    return age > 0 && age < 130 ? `SN ${m.birthYear} (${age}t)` : `SN ${m.birthYear}`;
  }
  return '';
}

export const PedigreeVectorCanvas = React.forwardRef<
  PedigreeVectorCanvasHandle,
  PedigreeVectorCanvasProps
>(
  (
    {
      layout,
      members,
      lineageMap,
      focusId,
      rootMember,
      theme,
      orientation,
      compact,
      showSpouses,
      showMinimap,
      isMobile,
      canRootGoUp,
      canRootStepDown,
      collapsedCount,
      smartAutoCollapse,
      relationPlan,
      selectedNodeId,
      onSelectNode,
      onToggleCollapseNode,
      onToggleSpouseBranch,
      onOpenQuickProfile,
      onSetAsFocus,
      onSetAsRoot,
      onCompareWithMember,
      onToggleTheme,
      onToggleOrientation,
      onToggleCompact,
      onRootUpOneLevel,
      onRootDownOneLevel,
      onToggleSmartCollapse,
      onOpenControls,
      onExitRelationMode,
      onFocusCommonAncestor,
      onSwitchToMobileDrilldown,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewportRef = useRef<HTMLDivElement | null>(null);

    const [viewportSize, setViewportSize] = useState({ w: 960, h: 580 });
    const [camera, setCamera] = useState({ cx: 480, cy: 290, zoom: 0.95 });
    const [isDragging, setIsDragging] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const cameraRef = useRef(camera);
    cameraRef.current = camera;

    const viewportSizeRef = useRef(viewportSize);
    viewportSizeRef.current = viewportSize;

    // Camera anchor ref: keeps the exact node the user clicked pinned on screen across layout recomputes!
    const pendingAnchorRef = useRef<{
      memberId: string;
      prevCx: number;
      prevCy: number;
    } | null>(null);

    const dragRef = useRef<{
      active: boolean;
      captured: boolean;
      pointerId: number;
      startX: number;
      startY: number;
      origCx: number;
      origCy: number;
      moved: boolean;
      startedOnNode: boolean;
    }>({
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

    const pinchRef = useRef<{
      active: boolean;
      startDist: number;
      startZoom: number;
      worldMidX: number;
      worldMidY: number;
    }>({
      active: false,
      startDist: 1,
      startZoom: 1,
      worldMidX: 0,
      worldMidY: 0,
    });

    const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());

    const isGold = theme === 'classic-gold';

    // Track viewport container dimensions cleanly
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

    // Sync fullscreen state (with graceful CSS full-viewport fallback on iOS/iframes)
    useEffect(() => {
      const onFsChange = () => {
        if (document.fullscreenElement) {
          setIsFullscreen(true);
        } else {
          setIsFullscreen(false);
        }
      };
      document.addEventListener('fullscreenchange', onFsChange);
      return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    // Apply camera anchor compensation right after layout changes from expand/collapse/root-up/root-down
    useEffect(() => {
      const anchor = pendingAnchorRef.current;
      if (!anchor) return;
      pendingAnchorRef.current = null;
      const nextNode = layout.nodeById[anchor.memberId];
      if (!nextNode) return;
      const nextCx = nextNode.x + nextNode.boxW / 2;
      const nextCy = nextNode.y + nextNode.boxH / 2;
      const dx = nextCx - anchor.prevCx;
      const dy = nextCy - anchor.prevCy;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        setCamera((prev) => ({
          ...prev,
          cx: prev.cx + dx,
          cy: prev.cy + dy,
        }));
      }
    }, [layout]);

    const toggleFullscreen = useCallback(async () => {
      const el = containerRef.current;
      if (!el) return;
      if (isFullscreen) {
        if (document.fullscreenElement) {
          try {
            await document.exitFullscreen?.();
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
          setIsFullscreen(true);
        }
      } catch {
        setIsFullscreen(true);
      }
    }, [isFullscreen]);

    const clampZoom = useCallback(
      (z: number) =>
        Math.max(TREE_V2_CFG.MIN_ZOOM, Math.min(TREE_V2_CFG.MAX_ZOOM, Number(z.toFixed(3)))),
      []
    );

    const anchorNextLayoutOn = useCallback(
      (memberId: string) => {
        const node = layout.nodeById[memberId];
        if (!node) return;
        pendingAnchorRef.current = {
          memberId,
          prevCx: node.x + node.boxW / 2,
          prevCy: node.y + node.boxH / 2,
        };
      },
      [layout.nodeById]
    );

    const fitToViewport = useCallback(() => {
      if (!layout.width || !layout.height) return;
      const { w, h } = viewportSizeRef.current;
      const padX = isMobile ? 32 : 76;
      const padY = isMobile ? 64 : 96;
      const fitW = Math.max(0.1, (w - padX) / layout.width);
      const fitH = Math.max(0.1, (h - padY) / layout.height);
      const nextZoom = clampZoom(Math.min(1.08, Math.min(fitW, fitH)));
      setCamera({
        cx: layout.width / 2,
        cy: layout.height / 2,
        zoom: nextZoom,
      });
    }, [layout.width, layout.height, isMobile, clampZoom]);

    const centerOnNode = useCallback(
      (memberId: string, targetZoom?: number) => {
        const node = layout.nodeById[memberId];
        if (!node) return;
        const nextZoom = clampZoom(
          targetZoom ?? Math.max(cameraRef.current.zoom, isMobile ? 0.85 : 0.95)
        );
        setCamera({
          cx: node.x + node.boxW / 2,
          cy: node.y + node.boxH / 2,
          zoom: nextZoom,
        });
      },
      [layout.nodeById, clampZoom, isMobile]
    );

    const fitHighlightPath = useCallback(() => {
      const highlighted = layout.nodes.filter((n) => n.isHighlighted);
      if (highlighted.length === 0) {
        fitToViewport();
        return;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const n of highlighted) {
        if (n.x < minX) minX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.x + n.boxW > maxX) maxX = n.x + n.boxW;
        if (n.y + n.boxH > maxY) maxY = n.y + n.boxH;
      }
      const spanW = Math.max(240, maxX - minX + 120);
      const spanH = Math.max(200, maxY - minY + 140);
      const { w, h } = viewportSizeRef.current;
      const nextZoom = clampZoom(Math.min(1.15, Math.min((w - 48) / spanW, (h - 96) / spanH)));
      setCamera({
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
        zoom: nextZoom,
      });
    }, [layout.nodes, fitToViewport, clampZoom]);

    useImperativeHandle(
      ref,
      () => ({
        fitToViewport,
        centerOnNode,
        fitHighlightPath,
        anchorNextLayoutOn,
      }),
      [fitToViewport, centerOnNode, fitHighlightPath, anchorNextLayoutOn]
    );

    // Zoom smoothly toward a specific screen coordinate
    const zoomAtScreenPoint = useCallback(
      (screenX: number, screenY: number, factor: number) => {
        const { w, h } = viewportSizeRef.current;
        setCamera((prev) => {
          const nextZoom = clampZoom(prev.zoom * factor);
          if (nextZoom === prev.zoom) return prev;
          const worldX = prev.cx + (screenX - w / 2) / prev.zoom;
          const worldY = prev.cy + (screenY - h / 2) / prev.zoom;
          return {
            zoom: nextZoom,
            cx: worldX - (screenX - w / 2) / nextZoom,
            cy: worldY - (screenY - h / 2) / nextZoom,
          };
        });
      },
      [clampZoom]
    );

    // Native non-passive wheel zoom directly toward cursor
    useEffect(() => {
      const el = viewportRef.current;
      if (!el) return;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
        zoomAtScreenPoint(sx, sy, factor);
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
    }, [zoomAtScreenPoint]);

    // Keyboard shortcuts (`+`, `-`, `0`, `Escape`)
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.key === '+' || e.key === '=') {
          const { w, h } = viewportSizeRef.current;
          zoomAtScreenPoint(w / 2, h / 2, 1.18);
        } else if (e.key === '-') {
          const { w, h } = viewportSizeRef.current;
          zoomAtScreenPoint(w / 2, h / 2, 1 / 1.18);
        } else if (e.key === '0') {
          fitToViewport();
        } else if (e.key === 'Escape') {
          onSelectNode(null);
          setIsFullscreen(false);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [zoomAtScreenPoint, fitToViewport, onSelectNode]);

    // CRITICAL FIX: Do NOT call setPointerCapture on pointerDown!
    // Only capture pointer once movement exceeds 5px drag threshold so child SVG node clicks & +N/− clicks ALWAYS fire!
    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      const target = e.target as Element | null;
      if (target?.closest('[data-hud-control="true"], button, input, select, a')) {
        return;
      }

      const startedOnNode = Boolean(target?.closest('[data-node-hit="true"]'));
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = e.currentTarget.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const cur = cameraRef.current;
        const { w, h } = viewportSizeRef.current;
        pinchRef.current = {
          active: true,
          startDist: Math.max(1, dist),
          startZoom: cur.zoom,
          worldMidX: cur.cx + (midX - w / 2) / cur.zoom,
          worldMidY: cur.cy + (midY - h / 2) / cur.zoom,
        };
        dragRef.current.active = false;
        setIsDragging(false);
        return;
      }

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
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (pinchRef.current.active && activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = e.currentTarget.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const { w, h } = viewportSizeRef.current;
        const nextZoom = clampZoom(
          pinchRef.current.startZoom * (dist / pinchRef.current.startDist)
        );
        setCamera({
          zoom: nextZoom,
          cx: pinchRef.current.worldMidX - (midX - w / 2) / nextZoom,
          cy: pinchRef.current.worldMidY - (midY - h / 2) / nextZoom,
        });
        return;
      }

      if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (!dragRef.current.moved) {
        if (Math.hypot(dx, dy) <= 5) return;
        dragRef.current.moved = true;
        setIsDragging(true);
        // Only capture pointer AFTER drag is confirmed, keeping taps 100% intact
        if (!dragRef.current.captured) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current.captured = true;
          } catch {
            // Ignore synthetic/unsupported capture errors
          }
        }
      }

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
        const wasMoved = dragRef.current.moved;
        const wasOnNode = dragRef.current.startedOnNode;
        if (dragRef.current.captured) {
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // Ignore
          }
        }
        dragRef.current.active = false;
        dragRef.current.captured = false;
        setIsDragging(false);

        // Tap on empty canvas background dismisses Quick Info popover cleanly
        if (!wasMoved && !wasOnNode && selectedNodeId) {
          onSelectNode(null);
        }
      }
    };

    // Computed SVG viewBox (world units mapped crisply to native pixels)
    const viewW = Math.max(100, viewportSize.w / camera.zoom);
    const viewH = Math.max(100, viewportSize.h / camera.zoom);
    const viewMinX = camera.cx - viewW / 2;
    const viewMinY = camera.cy - viewH / 2;

    // FIX: Never morph rectangle cards into mismatched circles when zooming out!
    // Use true Level-of-Detail (LOD): `isFarZoom` enlarges name font & hides subtitle inside the SAME rectangle geometry.
    const isCircleMode = compact;
    const isFarZoom = !compact && camera.zoom < 0.56;
    const isDetailMode = !compact && camera.zoom >= 1.15;

    // Viewport Culling (60fps on 600+ nodes)
    const visibleNodes = useMemo(() => {
      const margin = 280;
      const x0 = viewMinX - margin;
      const y0 = viewMinY - margin;
      const x1 = viewMinX + viewW + margin;
      const y1 = viewMinY + viewH + margin;
      return layout.nodes.filter(
        (n) => n.x + n.boxW >= x0 && n.x <= x1 && n.y + n.boxH >= y0 && n.y <= y1
      );
    }, [layout.nodes, viewMinX, viewMinY, viewW, viewH]);

    // Relation endpoint IDs
    const relationEndpointA = relationPlan?.personA.id ?? null;
    const relationEndpointB = relationPlan?.personB.id ?? null;
    const relationLcaId = relationPlan?.commonAncestorId ?? null;

    // Live bloodline highlight from Root -> tapped member (whenever user taps a node outside 2-person compare mode)
    const tapBloodline = useMemo(() => {
      const nodeIds = new Set<string>();
      const edgeIds = new Set<string>();
      if (!selectedNodeId || relationPlan) {
        return { active: false, nodeIds, edgeIds };
      }
      const hostNode =
        layout.nodeById[selectedNodeId] ??
        layout.nodes.find((n) => n.allSpouses.some((s) => s.id === selectedNodeId)) ??
        null;
      if (!hostNode) {
        return { active: false, nodeIds, edgeIds };
      }
      let cur: TreeV2LayoutNode | undefined = hostNode;
      const guard = new Set<string>();
      while (cur && !guard.has(cur.id)) {
        guard.add(cur.id);
        nodeIds.add(cur.id);
        if (cur.parentId) {
          edgeIds.add(`${cur.parentId}->${cur.id}`);
          cur = layout.nodeById[cur.parentId];
        } else {
          break;
        }
      }
      return { active: nodeIds.size > 0, nodeIds, edgeIds };
    }, [selectedNodeId, relationPlan, layout.nodeById, layout.nodes]);

    // Selected node info + unified couple bounding rect so floating callout NEVER covers husband/wife names
    const selectedMemberInfo = useMemo(() => {
      if (!selectedNodeId) return null;
      const directNode = layout.nodeById[selectedNodeId];
      if (directNode) {
        const useUnifiedBox = isCircleMode || directNode.compactCoupleStacked;
        const switchTargets = showSpouses
          ? directNode.spouseEntries.map((entry) => ({
              member: entry.spouse,
              index: directNode.spouseEntries.length > 1 ? entry.displayIndex : undefined,
              isDivorced: entry.isDivorced,
            }))
          : [];
        return {
          member: directNode.member,
          node: directNode,
          isSpousePick: false,
          selectedSpouseEntry: null,
          partner: switchTargets[0]?.member ?? null,
          switchTargets,
          anchorRect: useUnifiedBox
            ? {
                x: directNode.x,
                y: directNode.y,
                w: directNode.boxW,
                h: directNode.boxH,
              }
            : {
                x: directNode.primaryX,
                y: directNode.primaryY,
                w: directNode.primaryW,
                h: directNode.primaryH,
              },
        };
      }
      const member = members.find((m) => m.id === selectedNodeId);
      if (!member) return null;
      const hostCoupleNode =
        layout.nodes.find((n) => n.allSpouses.some((s) => s.id === selectedNodeId)) ?? null;
      if (!hostCoupleNode) return null;
      const selectedSpouseEntry =
        hostCoupleNode.spouseEntries.find((e) => e.spouse.id === selectedNodeId) ?? null;
      const useUnifiedBox = isCircleMode || hostCoupleNode.compactCoupleStacked;
      const switchTargets = [
        {
          member: hostCoupleNode.member,
          index: undefined as number | undefined,
          isDivorced: Boolean(selectedSpouseEntry?.isDivorced),
        },
        ...hostCoupleNode.spouseEntries
          .filter((e) => e.spouse.id !== selectedNodeId)
          .map((e) => ({
            member: e.spouse,
            index: hostCoupleNode.spouseEntries.length > 1 ? e.displayIndex : undefined,
            isDivorced: e.isDivorced,
          })),
      ];
      return {
        member,
        node: hostCoupleNode,
        isSpousePick: true,
        selectedSpouseEntry,
        partner: hostCoupleNode.member,
        switchTargets,
        anchorRect: useUnifiedBox
          ? {
              x: hostCoupleNode.x,
              y: hostCoupleNode.y,
              w: hostCoupleNode.boxW,
              h: hostCoupleNode.boxH,
            }
          : {
              x: hostCoupleNode.spouseX,
              y: hostCoupleNode.spouseY,
              w: hostCoupleNode.spouseW,
              h: hostCoupleNode.spouseH,
            },
      };
    }, [selectedNodeId, layout.nodeById, layout.nodes, members, isCircleMode, showSpouses]);

    // Tap handler: toggle selection & gently keep tapped node + floating callout inside viewport
    const handleTapMember = useCallback(
      (memberId: string, anchorRect: { x: number; y: number; w: number; h: number }) => {
        if (selectedNodeId === memberId) {
          onSelectNode(null);
          return;
        }
        onSelectNode(memberId);
        const { w, h } = viewportSizeRef.current;
        const cur = cameraRef.current;
        const slotScreenTop = h / 2 + (anchorRect.y - cur.cy) * cur.zoom;
        const slotScreenBottom = h / 2 + (anchorRect.y + anchorRect.h - cur.cy) * cur.zoom;
        const slotScreenCx = w / 2 + (anchorRect.x + anchorRect.w / 2 - cur.cx) * cur.zoom;
        const neededH = isCircleMode ? 114 : 78;

        let nextCx = cur.cx;
        let nextCy = cur.cy;
        if (slotScreenTop < 48) {
          nextCy -= (neededH - slotScreenTop) / cur.zoom;
        } else if (slotScreenBottom > h - 32) {
          nextCy += (slotScreenBottom - (h - neededH)) / cur.zoom;
        }
        if (slotScreenCx < 72) {
          nextCx -= (110 - slotScreenCx) / cur.zoom;
        } else if (slotScreenCx > w - 72) {
          nextCx += (slotScreenCx - (w - 110)) / cur.zoom;
        }
        if (Math.abs(nextCx - cur.cx) > 1 || Math.abs(nextCy - cur.cy) > 1) {
          setCamera({ cx: nextCx, cy: nextCy, zoom: cur.zoom });
        }
      },
      [isCircleMode, onSelectNode, selectedNodeId]
    );

    // Mode-adaptive anchored floating callout:
    // - Full Card mode: ultra-slim 44px action pill (card already prints full metadata)
    // - Icon tròn mode: compact 2-tier card (1-line basic info + spouse quick-switch + action row)
    const calloutBox = useMemo(() => {
      if (!selectedMemberInfo) return null;
      const { anchorRect, member, node, partner } = selectedMemberInfo;
      const isFocusPick = member.id === focusId;
      const canSetRoot = Boolean(node && node.id !== layout.rootId);
      const w = viewportSize.w;
      const h = viewportSize.h;
      const hasMultiSwitch = isCircleMode && selectedMemberInfo.switchTargets.length > 1;
      const targetW = isCircleMode
        ? partner
          ? 294
          : 266
        : isFocusPick
          ? canSetRoot
            ? 196
            : 132
          : canSetRoot
            ? 268
            : 232;
      const boxW = Math.min(targetW, w - 16);
      const boxH = isCircleMode ? (hasMultiSwitch ? 112 : 84) : 44;
      const gap = 10;

      const slotCx = w / 2 + (anchorRect.x + anchorRect.w / 2 - camera.cx) * camera.zoom;
      const slotTop = h / 2 + (anchorRect.y - camera.cy) * camera.zoom;
      const slotBottom = h / 2 + (anchorRect.y + anchorRect.h - camera.cy) * camera.zoom;

      const topSafe = 48;
      const canPlaceAbove = slotTop >= boxH + gap + topSafe;
      const canPlaceBelow = slotBottom + gap + boxH + 12 <= h;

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
        top = Math.min(h - boxH - 12, slotBottom + gap);
      }

      const left = Math.max(8, Math.min(w - boxW - 8, slotCx - boxW / 2));
      const arrowX = Math.max(18, Math.min(boxW - 18, slotCx - left));

      return { left, top, width: boxW, placement, arrowX };
    }, [
      camera.cx,
      camera.cy,
      camera.zoom,
      focusId,
      isCircleMode,
      layout.rootId,
      selectedMemberInfo,
      viewportSize.h,
      viewportSize.w,
    ]);

    // Minimap geometry
    const minimapW = 160;
    const minimapH = 98;
    const miniScale = Math.min(
      minimapW / Math.max(1, layout.width),
      minimapH / Math.max(1, layout.height)
    );
    const miniOffsetX = (minimapW - layout.width * miniScale) / 2;
    const miniOffsetY = (minimapH - layout.height * miniScale) / 2;

    // Palette tokens per theme
    const palette = isGold
      ? {
          bgBase: '#110E0B',
          edgeDefault: '#5C4B34',
          edgeHighlight: '#F2C15A',
          cardBg: '#1C1712',
          cardBorder: '#57452C',
          cardDeceasedBg: '#16120E',
          cardFocusBg: '#271E13',
          cardFocusBorder: '#F2C15A',
          cardHighlightBg: '#241B11',
          cardHighlightBorder: '#EAB308',
          cardSelectedBorder: '#34D399',
          spouseBg: '#241D14',
          spouseDivider: '#4A3B27',
          spouseBorder: '#7A603C',
          textPrimary: '#F6EFE2',
          textSecondary: '#C2AD88',
          textSpouse: '#DFC592',
          avatarBg: '#2B2218',
          badgeExpandBg: '#D99B26',
          badgeExpandText: '#140F0A',
          badgeCollapseBg: '#241D16',
          badgeCollapseBorder: '#6C5638',
          badgeCollapseText: '#E2CCA0',
          hudSurface: 'bg-[#19140F]/92 border-[#4E3E28] text-[#F5EDE0]',
          hudButtonHover: 'hover:bg-[#2B2218]',
        }
      : {
          bgBase: '#FBF9F5',
          edgeDefault: '#C2B9A9',
          edgeHighlight: '#D97706',
          cardBg: '#FFFFFF',
          cardBorder: '#DFD8CA',
          cardDeceasedBg: '#F6F2EA',
          cardFocusBg: '#064E3B',
          cardFocusBorder: '#064E3B',
          cardHighlightBg: '#FFFBEB',
          cardHighlightBorder: '#D97706',
          cardSelectedBorder: '#047857',
          spouseBg: '#FAF5E8',
          spouseDivider: '#EAE0CC',
          spouseBorder: '#DFC99B',
          textPrimary: '#1C1917',
          textSecondary: '#6B6359',
          textSpouse: '#78480C',
          avatarBg: '#EFEAE0',
          badgeExpandBg: '#D97706',
          badgeExpandText: '#FFFFFF',
          badgeCollapseBg: '#FFFFFF',
          badgeCollapseBorder: '#CFC7B8',
          badgeCollapseText: '#57534E',
          hudSurface: 'bg-white/94 border-[#E3DDD1] text-stone-800',
          hudButtonHover: 'hover:bg-stone-100',
        };

    // Anchored interaction wrappers
    const handleToggleNodeAnchored = (node: TreeV2LayoutNode) => {
      anchorNextLayoutOn(node.id);
      onToggleCollapseNode(node);
    };

    const handleToggleSpouseBranchAnchored = (
      node: TreeV2LayoutNode,
      branch: TreeV2SpouseBranch
    ) => {
      anchorNextLayoutOn(node.id);
      if (onToggleSpouseBranch) {
        onToggleSpouseBranch(node, branch);
      } else {
        onToggleCollapseNode(node);
      }
    };

    const handleRootUpAnchored = () => {
      if (layout.rootId) anchorNextLayoutOn(layout.rootId);
      onRootUpOneLevel();
    };

    const handleRootDownAnchored = () => {
      const rootNode = layout.nodeById[layout.rootId];
      if (rootNode) {
        // Anchor on focusId if visible, else rootId
        if (layout.nodeById[focusId]) {
          anchorNextLayoutOn(focusId);
        } else {
          anchorNextLayoutOn(layout.rootId);
        }
      }
      onRootDownOneLevel();
    };

    return (
      <div
        ref={containerRef}
        data-testid="pedigree-tree-canvas"
        className={`relative flex-1 flex flex-col overflow-hidden border transition-colors ${
          isFullscreen
            ? 'fixed inset-0 z-50 w-screen h-[100dvh] rounded-none border-none'
            : 'rounded-xl sm:rounded-2xl shadow-xs'
        } ${
          isGold ? 'bg-[#110E0B] border-[#3F3323]' : 'bg-[#FBF9F5] border-[#E5DFD3]'
        }`}
      >
        {/* RELATION 2-PERSON ANALYSIS BANNER */}
        {relationPlan && (
          <div
            data-hud-control="true"
            className={`relative z-30 px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${
              isGold
                ? 'bg-[#211A11]/95 border-[#59462B] text-[#F7F0E3]'
                : 'bg-amber-50/95 border-amber-200/90 text-amber-950'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span className={`font-bold ${isGold ? 'text-[#F5C76B]' : 'text-amber-800'}`}>
                Cây Quan Hệ:
              </span>
              <span className="font-semibold">
                {relationPlan.personA.fullName} gọi {relationPlan.personB.fullName} là{' '}
                <strong className={isGold ? 'text-[#F5C76B]' : 'text-emerald-900'}>
                  {relationPlan.kinship.aCallsB}
                </strong>
              </span>
              <span className="opacity-50" aria-hidden="true">
                ·
              </span>
              <span className="font-medium opacity-90">
                Ngược lại:{' '}
                <strong className={isGold ? 'text-[#F5C76B]' : 'text-emerald-900'}>
                  {relationPlan.kinship.bCallsA}
                </strong>
              </span>
              {relationPlan.kinship.commonAncestor && (
                <>
                  <span className="opacity-50" aria-hidden="true">
                    ·
                  </span>
                  <span className="opacity-85">
                    Tổ chung:{' '}
                    <strong>{relationPlan.kinship.commonAncestor.fullName}</strong>
                    {lineageMap[relationPlan.kinship.commonAncestor.id]?.doi
                      ? ` (Đời ${lineageMap[relationPlan.kinship.commonAncestor.id].doi})`
                      : ''}
                  </span>
                </>
              )}
              {relationPlan.isMarriageBridge && relationPlan.bridgeLabel && (
                <>
                  <span className="opacity-50" aria-hidden="true">
                    ·
                  </span>
                  <span className="opacity-85">{relationPlan.bridgeLabel}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {relationPlan.commonAncestorId && onFocusCommonAncestor && (
                <button
                  type="button"
                  onClick={() => onFocusCommonAncestor(relationPlan.commonAncestorId!)}
                  className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                    isGold
                      ? 'bg-[#35291A] hover:bg-[#473723] text-[#F5C76B] border border-[#6C5433]'
                      : 'bg-white hover:bg-amber-100 text-amber-950 border border-amber-300'
                  }`}
                >
                  Đặt Tổ chung làm gốc
                </button>
              )}
              <button
                type="button"
                onClick={fitHighlightPath}
                className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                  isGold
                    ? 'bg-[#2B2218] hover:bg-[#3A2E20] text-[#F5EDE0] border border-[#56442B]'
                    : 'bg-white hover:bg-stone-100 text-stone-800 border border-[#DFD8CA]'
                }`}
              >
                Căn đường nối
              </button>
              <button
                type="button"
                onClick={onExitRelationMode}
                className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  isGold
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 text-[#F5C76B]'
                    : 'bg-amber-200/70 hover:bg-amber-300/80 text-amber-950'
                }`}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thoát</span>
              </button>
            </div>
          </div>
        )}

        {/* INTERACTIVE TRUE VECTOR SVG VIEWPORT */}
        <div
          ref={viewportRef}
          data-testid="treev2-viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={(e) => {
            if ((e.target as Element).closest('[data-node-hit="true"], [data-hud-control="true"]')) {
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            zoomAtScreenPoint(e.clientX - rect.left, e.clientY - rect.top, 1.35);
          }}
          className={`relative w-full flex-1 overflow-hidden select-none touch-none ${
            isFullscreen
              ? relationPlan
                ? 'h-[calc(100dvh-46px)]'
                : 'h-[100dvh]'
              : isMobile
                ? 'h-[calc(100dvh-204px)] min-h-[440px]'
                : 'h-[calc(100dvh-160px)] min-h-[540px]'
          } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          style={{
            backgroundColor: palette.bgBase,
            backgroundImage: isGold
              ? 'radial-gradient(circle at 38% 45%, #231C14 0%, #14100C 58%, #0C0907 100%)'
              : 'radial-gradient(#E3DCD0 1px, transparent 1px)',
            backgroundSize: isGold ? '100% 100%' : '22px 22px',
          }}
        >
          {/* TRUE VECTOR SVG — RAZOR-SHARP AT ANY ZOOM LEVEL (25% -> 250%) */}
          <svg
            width={viewportSize.w}
            height={viewportSize.h}
            viewBox={`${viewMinX.toFixed(2)} ${viewMinY.toFixed(2)} ${viewW.toFixed(2)} ${viewH.toFixed(2)}`}
            className="block w-full h-full"
            role="img"
            aria-label="Phả đồ tương tác dòng họ Đinh Xuân"
          >
            <defs>
              <filter id="tree-gold-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="3.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {isGold && (
                <pattern
                  id="gold-archival-grid"
                  width="36"
                  height="36"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="18" cy="18" r="0.85" fill="#4A3B27" fillOpacity="0.45" />
                </pattern>
              )}

              {/* ClipPaths for visible avatar circles & unified fused card footer */}
              {visibleNodes.map((node) => {
                const avatarR = isCircleMode ? 20 : 17;
                const avatarCx = isCircleMode
                  ? node.primaryX + node.primaryW / 2
                  : node.primaryX + 25;
                const avatarCy = isCircleMode
                  ? node.primaryY + 23
                  : node.primaryY + node.primaryH / 2;

                // Spouse mini-badge overlaps bottom-right rim of primary circle in compact mode
                const spCx = isCircleMode
                  ? avatarCx + 16.5
                  : node.compactCoupleStacked
                    ? node.spouseX + 18
                    : node.spouseX + 22;
                const spCy = isCircleMode
                  ? avatarCy + 12
                  : node.spouseY + node.spouseH / 2;
                const spR = isCircleMode
                  ? 10.5
                  : node.compactCoupleStacked
                    ? 9.5
                    : 14;

                return (
                  <React.Fragment key={`clip-${node.id}`}>
                    <clipPath id={`av-${node.id}`}>
                      <circle cx={avatarCx} cy={avatarCy} r={avatarR} />
                    </clipPath>
                    {!isCircleMode && showSpouses && node.spouse && node.compactCoupleStacked && (
                      <>
                        <clipPath id={`card-clip-${node.id}`}>
                          <rect
                            x={node.x}
                            y={node.y}
                            width={node.boxW}
                            height={node.boxH}
                            rx={11}
                          />
                        </clipPath>
                        {node.spouseEntries.slice(0, 4).map((entry, spIdx) => (
                          <clipPath
                            key={`clip-sp-${node.id}-${entry.spouse.id}`}
                            id={`av-sp-${node.id}-${spIdx}`}
                          >
                            <circle
                              cx={node.spouseX + 18}
                              cy={node.spouseY + spIdx * TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H + TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H / 2}
                              r={9.5}
                            />
                          </clipPath>
                        ))}
                      </>
                    )}
                    {showSpouses && node.isMultiSpouseCluster && isCircleMode && (
                      <>
                        {node.spouseBranches
                          .filter((br) => br.spouse !== null)
                          .map((br) => {
                            const brAvCx =
                              orientation === 'vertical'
                                ? br.slotX + br.slotW / 2
                                : br.slotX + 14;
                            const brAvCy =
                              orientation === 'vertical'
                                ? node.y + 35
                                : br.slotY + br.slotH / 2;
                            return (
                              <clipPath
                                key={`clip-clsp-${node.id}-${br.spouseId}`}
                                id={`av-clsp-${node.id}-${br.spouseId}`}
                              >
                                <circle cx={brAvCx} cy={brAvCy} r={11} />
                              </clipPath>
                            );
                          })}
                      </>
                    )}
                    {showSpouses && node.spouse && (
                      <clipPath id={`av-sp-${node.id}`}>
                        <circle cx={spCx} cy={spCy} r={spR} />
                      </clipPath>
                    )}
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
                fill="url(#gold-archival-grid)"
                pointerEvents="none"
              />
            )}

            {/* LAYER 1: BASE CONNECTOR EDGES */}
            <g pointerEvents="none">
              {layout.edges
                .filter((e) => !e.isHighlight && !tapBloodline.edgeIds.has(e.id))
                .map((edge) => (
                  <path
                    key={edge.id}
                    d={edge.pathD}
                    fill="none"
                    stroke={palette.edgeDefault}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeOpacity={relationPlan ? 0.32 : tapBloodline.active ? 0.28 : 0.85}
                  />
                ))}
            </g>

            {/* LAYER 2: HIGHLIGHTED BLOODLINE / RELATION / TAPPED ANCESTOR-PATH EDGES */}
            <g pointerEvents="none">
              {layout.edges
                .filter((e) => e.isHighlight || tapBloodline.edgeIds.has(e.id))
                .map((edge) => {
                  const isTapEdge = tapBloodline.edgeIds.has(edge.id);
                  const dimSearchEdge = tapBloodline.active && !isTapEdge;
                  return (
                    <path
                      key={`hl-${edge.id}`}
                      d={edge.pathD}
                      fill="none"
                      stroke={
                        isTapEdge
                          ? isGold
                            ? '#F5C76B'
                            : '#047857'
                          : palette.edgeHighlight
                      }
                      strokeWidth={isTapEdge ? 2.9 : 3}
                      strokeLinecap="round"
                      strokeOpacity={dimSearchEdge ? 0.35 : 1}
                      filter={isGold && !dimSearchEdge ? 'url(#tree-gold-glow)' : undefined}
                    />
                  );
                })}
            </g>

            {/* LAYER 3: VISIBLE TREE NODES */}
            <g>
              {visibleNodes.map((node) => {
                const m = node.member;
                const lin = lineageMap[m.id];
                const isRoot = node.id === layout.rootId;
                const isFocus = m.id === focusId;
                const isSelected = selectedNodeId === m.id;
                const isSpouseSelected = Boolean(
                  selectedNodeId && node.allSpouses.some((s) => s.id === selectedNodeId)
                );
                const isOnTapPath = tapBloodline.nodeIds.has(node.id);
                const isRelEndpoint = m.id === relationEndpointA || m.id === relationEndpointB;
                const isRelLca = m.id === relationLcaId;
                const isDeceased = !m.isLiving;
                const lifeStr = formatLifeShort(m);
                const doiLabel = lin?.doi ? `Đời ${lin.doi}` : m.gender === 'female' ? 'Nữ' : 'Nam';
                const canToggle = node.totalChildrenCount > 0 && !node.hiddenByPatrilineal;
                const isCollapsed = node.hiddenChildrenCount > 0 && !node.hiddenByPatrilineal;
                const hiddenDisplayCount =
                  node.totalDescendantCount > node.hiddenChildrenCount
                    ? node.totalDescendantCount
                    : node.hiddenChildrenCount;

                const nodeOpacity = relationPlan
                  ? !node.isHighlighted && !isSelected && !isSpouseSelected
                    ? 0.5
                    : 1
                  : tapBloodline.active
                    ? isOnTapPath || isSelected || isSpouseSelected
                      ? 1
                      : 0.44
                    : 1;

                // Downstream branch expand/collapse toggle coordinates
                const toggleX =
                  orientation === 'vertical'
                    ? node.x + node.boxW / 2
                    : isCircleMode
                      ? node.x + node.boxW + 2
                      : node.x + node.boxW + 10;
                const toggleY =
                  orientation === 'vertical'
                    ? isCircleMode
                      ? node.y + node.boxH + 14
                      : node.y + node.boxH + 10
                    : isCircleMode
                      ? node.y + 23
                      : node.y + node.boxH / 2;

                // Upstream root controls (Open +1 ancestor tier / Fold 1 ancestor tier from top!)
                const renderUpstreamRootControls = () => {
                  if (!isRoot || (!canRootGoUp && !canRootStepDown)) return null;
                  const circleLeftRim = node.primaryX + node.primaryW / 2 - 21;
                  const baseX =
                    orientation === 'horizontal'
                      ? isCircleMode
                        ? circleLeftRim - 12
                        : node.x - 12
                      : node.isMultiSpouseCluster && showSpouses
                        ? node.primaryX + node.primaryW / 2
                        : node.x + node.boxW / 2;
                  const baseY =
                    orientation === 'horizontal'
                      ? isCircleMode
                        ? node.primaryY + 23
                        : node.primaryY + node.primaryH / 2
                      : isCircleMode
                        ? node.y - 14
                        : node.y - 16;

                  if (orientation === 'horizontal') {
                    // Place compact pill(s) cleanly to the LEFT of the root node
                    const stackBoth = canRootGoUp && canRootStepDown;
                    const upY = stackBoth ? baseY - 13 : baseY;
                    const downY = stackBoth ? baseY + 13 : baseY;
                    return (
                      <g>
                        <line
                          x1={baseX - 10}
                          y1={baseY}
                          x2={isCircleMode ? circleLeftRim : node.x}
                          y2={baseY}
                          stroke={palette.edgeDefault}
                          strokeWidth={1.4}
                          strokeDasharray="3 2"
                          pointerEvents="none"
                        />
                        {canRootGoUp && (
                          <g
                            data-node-hit="true"
                            className="cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (dragRef.current.moved) return;
                              handleRootUpAnchored();
                            }}
                          >
                            <title>Mở ngược thêm 1 đời tổ tiên (giữ nguyên nhánh đang xem)</title>
                            <rect
                              x={baseX - 66}
                              y={upY - 11}
                              width={58}
                              height={22}
                              rx={11}
                              fill={isGold ? '#35291A' : '#064E3B'}
                              stroke={isGold ? '#F2C15A' : '#064E3B'}
                              strokeWidth={1.1}
                            />
                            <text
                              x={baseX - 37}
                              y={upY + 3.5}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={isGold ? '#F5C76B' : '#FFFFFF'}
                            >
                              ← +1 đời
                            </text>
                          </g>
                        )}
                        {canRootStepDown && (
                          <g
                            data-node-hit="true"
                            className="cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (dragRef.current.moved) return;
                              handleRootDownAnchored();
                            }}
                          >
                            <title>Thu gọn bớt 1 đời phía trên</title>
                            <rect
                              x={baseX - 62}
                              y={downY - 10}
                              width={54}
                              height={20}
                              rx={10}
                              fill={palette.badgeCollapseBg}
                              stroke={palette.badgeCollapseBorder}
                              strokeWidth={1.1}
                            />
                            <text
                              x={baseX - 35}
                              y={downY + 3.5}
                              textAnchor="middle"
                              fontSize="9"
                              fontWeight="600"
                              fill={palette.badgeCollapseText}
                            >
                              − Đời trên
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  }

                  // Vertical orientation: place cleanly ABOVE root node
                  const showBoth = canRootGoUp && canRootStepDown;
                  const upX = showBoth ? baseX - 36 : baseX;
                  const downX = showBoth ? baseX + 36 : baseX;
                  return (
                    <g>
                      <line
                        x1={baseX}
                        y1={baseY + 4}
                        x2={baseX}
                        y2={isCircleMode ? node.y + 2 : node.y}
                        stroke={palette.edgeDefault}
                        strokeWidth={1.4}
                        strokeDasharray="3 2"
                        pointerEvents="none"
                      />
                      {canRootGoUp && (
                        <g
                          data-node-hit="true"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dragRef.current.moved) return;
                            handleRootUpAnchored();
                          }}
                        >
                          <title>Mở ngược thêm 1 đời tổ tiên (giữ nguyên nhánh đang xem)</title>
                          <rect
                            x={upX - 32}
                            y={baseY - 18}
                            width={64}
                            height={22}
                            rx={11}
                            fill={isGold ? '#35291A' : '#064E3B'}
                            stroke={isGold ? '#F2C15A' : '#064E3B'}
                            strokeWidth={1.1}
                          />
                          <text
                            x={upX}
                            y={baseY - 3.5}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="700"
                            fill={isGold ? '#F5C76B' : '#FFFFFF'}
                          >
                            ↑ +1 đời
                          </text>
                        </g>
                      )}
                      {canRootStepDown && (
                        <g
                          data-node-hit="true"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dragRef.current.moved) return;
                            handleRootDownAnchored();
                          }}
                        >
                          <title>Thu gọn bớt 1 đời phía trên</title>
                          <rect
                            x={downX - 30}
                            y={baseY - 17}
                            width={60}
                            height={20}
                            rx={10}
                            fill={palette.badgeCollapseBg}
                            stroke={palette.badgeCollapseBorder}
                            strokeWidth={1.1}
                          />
                          <text
                            x={downX}
                            y={baseY - 3.5}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="600"
                            fill={palette.badgeCollapseText}
                          >
                            ↓ Thu trên
                          </text>
                        </g>
                      )}
                    </g>
                  );
                };

                // Helper: renders ONE independent (+N / −) toggle button for a spouse branch
                const renderSpouseBranchToggle = (
                  branch: TreeV2SpouseBranch,
                  stemStartX: number,
                  stemStartY: number
                ) => {
                  if (branch.totalChildrenCount <= 0 || node.hiddenByPatrilineal) return null;
                  const brCollapsed = branch.hiddenChildrenCount > 0;
                  const brCount =
                    branch.totalDescendantCount > branch.hiddenChildrenCount
                      ? branch.totalDescendantCount
                      : branch.hiddenChildrenCount;
                  const hasTapHl =
                    tapBloodline.active && isOnTapPath && !brCollapsed && !isSelected;
                  const brStemColor = hasTapHl
                    ? isGold
                      ? '#F5C76B'
                      : '#047857'
                    : palette.edgeDefault;
                  const showCircledPrefix =
                    !isCircleMode &&
                    orientation === 'vertical' &&
                    branch.displayIndex > 0 &&
                    node.spouseBranches.filter((b) => b.totalChildrenCount > 0).length >= 2;
                  const baseLabel = brCollapsed ? `+${brCount}` : '−';
                  const label = showCircledPrefix
                    ? `${toCircledNumber(branch.displayIndex)} ${baseLabel}`
                    : baseLabel;
                  const pillW = showCircledPrefix
                    ? brCollapsed
                      ? brCount >= 100
                        ? 48
                        : 42
                      : 32
                    : brCollapsed
                      ? brCount >= 100
                        ? 36
                        : 30
                      : 18;
                  const pillH = 18;

                  return (
                    <g key={`br-tog-${branch.branchKey}`}>
                      <line
                        x1={stemStartX}
                        y1={stemStartY}
                        x2={branch.toggleX}
                        y2={branch.toggleY}
                        stroke={brStemColor}
                        strokeWidth={hasTapHl ? 2.4 : 1.4}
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
                          handleToggleSpouseBranchAnchored(node, branch);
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
                          stroke={
                            brCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBorder
                          }
                          strokeWidth={1.15}
                        />
                        <text
                          x={branch.toggleX}
                          y={branch.toggleY + 3.2}
                          textAnchor="middle"
                          fontSize="8.8"
                          fontWeight="700"
                          fill={
                            brCollapsed ? palette.badgeExpandText : palette.badgeCollapseText
                          }
                        >
                          {label}
                        </text>
                      </g>
                    </g>
                  );
                };

                /* ==================== MODE A: COMPACT CIRCULAR EMBLEM (1A MULTI-SPOUSE CLUSTER + SINGLE BADGE) ==================== */
                if (isCircleMode) {
                  const cx = node.primaryX + node.primaryW / 2;
                  const cy = node.primaryY + 23;
                  const hasVisibleSpouse = Boolean(showSpouses && node.spouse);
                  const isAnyOnPath = isOnTapPath || node.isHighlighted;
                  const ringColor =
                    isFocus || isRelEndpoint || (tapBloodline.active && isSelected)
                      ? isGold
                        ? '#F5C76B'
                        : '#064E3B'
                      : isOnTapPath
                        ? isGold
                          ? '#F5C76B'
                          : '#047857'
                        : node.isHighlighted
                          ? palette.edgeHighlight
                          : isSelected
                            ? palette.cardSelectedBorder
                            : m.gender === 'female'
                              ? isGold
                                ? '#D48C9A'
                                : '#E11D48'
                              : isGold
                                ? '#8B7351'
                                : '#047857';

                  const coupleAnchor = {
                    x: node.x,
                    y: node.y,
                    w: node.boxW,
                    h: node.boxH,
                  };

                  // ---------- LIGHTWEIGHT BOTTOM-RIGHT COMPANION SPOUSE CHAIN (2+ VISIBLE SPOUSES, NO HEAVY CAPSULE) ----------
                  if (showSpouses && node.isMultiSpouseCluster) {
                    const spouseBranchesOnly = node.spouseBranches.filter(
                      (b) => b.spouse !== null
                    );
                    const unknownBranch = node.spouseBranches.find(
                      (b) => b.spouseId === UNKNOWN_SPOUSE_BRANCH_ID
                    );
                    const spR = 11.5;

                    return (
                      <g key={node.id} opacity={nodeOpacity} data-multi-spouse-cluster="true">
                        {renderUpstreamRootControls()}

                        {/* Primary Member Circle + Generation Badge + Name (identical style to single-spouse nodes) */}
                        <g
                          data-node-hit="true"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dragRef.current.moved) return;
                            handleTapMember(m.id, coupleAnchor);
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            onOpenQuickProfile(m.id);
                          }}
                        >
                          {(isFocus || isRelEndpoint || isRelLca || (tapBloodline.active && isSelected)) && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={24.5}
                              fill="none"
                              stroke={isGold ? '#F5C76B' : '#064E3B'}
                              strokeWidth={1.5}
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
                            strokeWidth={isFocus || isSelected || isOnTapPath ? 2.3 : 1.8}
                          />
                          {m.photoUrl ? (
                            <image
                              href={m.photoUrl}
                              x={cx - 19}
                              y={cy - 19}
                              width={38}
                              height={38}
                              preserveAspectRatio="xMidYMid slice"
                              clipPath={`url(#av-${node.id})`}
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
                          {lin?.doi && (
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
                                Đ{lin.doi}
                              </text>
                            </g>
                          )}

                          {/* Clean Subtle Label Backdrop Matching Single-Spouse Nodes */}
                          <rect
                            x={node.x + 2}
                            y={node.y + 45}
                            width={orientation === 'vertical' ? node.boxW - 4 : node.primaryW - 4}
                            height={orientation === 'vertical' ? 38 : 19}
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
                          />
                          <text
                            x={orientation === 'vertical' ? node.x + node.boxW / 2 : cx}
                            y={node.y + 58}
                            textAnchor="middle"
                            fontSize="9.8"
                            fontWeight="700"
                            fill={isFocus && !isGold ? '#FFFFFF' : palette.textPrimary}
                          >
                            {truncateSvgText(getShortName(m.fullName), 14)}
                          </text>
                          {orientation === 'vertical' && spouseBranchesOnly.length > 0 && (
                            <text
                              x={node.x + node.boxW / 2}
                              y={node.y + 74}
                              textAnchor="middle"
                              fontSize="8.2"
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
                                return truncateSvgText(raw, maxChars);
                              })()}
                            </text>
                          )}
                        </g>

                        {/* Optional unknown-mother/father branch toggle */}
                        {unknownBranch &&
                          renderSpouseBranchToggle(
                            unknownBranch,
                            orientation === 'vertical' ? unknownBranch.toggleX : node.x + node.boxW,
                            orientation === 'vertical' ? node.y + node.boxH - 2 : cy
                          )}

                        {/* Background cutout halos painted first so kissing spouse rims stay 100% unbroken */}
                        {orientation === 'vertical' &&
                          spouseBranchesOnly.map((br) => (
                            <circle
                              key={`clsp-halo-${br.branchKey}`}
                              cx={br.slotX + br.slotW / 2}
                              cy={node.y + 35}
                              r={spR + 1.8}
                              fill={palette.bgBase}
                              pointerEvents="none"
                            />
                          ))}

                        {/* Compact Bottom-Right Companion Spouses (Kissing Rims in Vertical, Stacked in Horizontal) */}
                        {spouseBranchesOnly.map((br) => {
                          const sp = br.spouse!;
                          const brSelected = selectedNodeId === sp.id;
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

                          if (orientation === 'vertical') {
                            const spCx = br.slotX + br.slotW / 2;
                            const spCy = node.y + 35; // cy + 12: exact same bottom-right level as single-spouse!
                            return (
                              <g key={`clsp-v-${br.branchKey}`}>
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
                                      clipPath={`url(#av-clsp-${node.id}-${br.spouseId})`}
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
                                    >
                                      {getInitials(sp.fullName)}
                                    </text>
                                  )}
                                </g>

                                {/* Independent (+N / −) Toggle Straight Below Bottom Edge */}
                                {renderSpouseBranchToggle(br, br.toggleX, node.y + node.boxH - 2)}
                              </g>
                            );
                          }

                          // Horizontal Compact: compact companion badges stacked cleanly at bottom-right
                          const rowAvCx = br.slotX + 14;
                          const rowAvCy = br.slotY + br.slotH / 2;
                          return (
                            <g key={`clsp-h-${br.branchKey}`}>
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
                                <circle
                                  cx={rowAvCx}
                                  cy={rowAvCy}
                                  r={spR + 1.5}
                                  fill={palette.bgBase}
                                  pointerEvents="none"
                                />
                                <circle
                                  cx={rowAvCx}
                                  cy={rowAvCy}
                                  r={spR}
                                  fill={palette.spouseBg}
                                  stroke={spRing}
                                  strokeWidth={brSelected ? 2 : 1.4}
                                  strokeDasharray={br.isDivorced ? '2.5 2' : undefined}
                                />
                                {sp.photoUrl ? (
                                  <image
                                    href={sp.photoUrl}
                                    x={rowAvCx - 11}
                                    y={rowAvCy - 11}
                                    width={22}
                                    height={22}
                                    preserveAspectRatio="xMidYMid slice"
                                    clipPath={`url(#av-clsp-${node.id}-${br.spouseId})`}
                                  />
                                ) : (
                                  <text
                                    x={rowAvCx}
                                    y={rowAvCy + 3}
                                    textAnchor="middle"
                                    fontSize="7.4"
                                    fontWeight="700"
                                    fill={palette.textSpouse}
                                  >
                                    {getInitials(sp.fullName)}
                                  </text>
                                )}
                                <text
                                  x={rowAvCx + 15}
                                  y={rowAvCy + 3}
                                  fontSize="8.6"
                                  fontWeight="600"
                                  fill={
                                    brSelected ? palette.cardSelectedBorder : palette.textSpouse
                                  }
                                >
                                  {truncateSvgText(
                                    `${br.isDivorced ? '⊘ ' : ''}${getShortName(sp.fullName)}`,
                                    9
                                  )}
                                </text>
                              </g>
                              {renderSpouseBranchToggle(br, node.x + node.boxW, rowAvCy)}
                            </g>
                          );
                        })}
                      </g>
                    );
                  }

                  // Spouse mini-circle overlaps bottom-right rim of primary circle with crisp cutout ring
                  const primarySpouseEntry = node.spouseEntries[0] ?? null;
                  const isPrimarySpouseDivorced = Boolean(primarySpouseEntry?.isDivorced);
                  const spCx = cx + 16.5;
                  const spCy = cy + 12;
                  const spR = 11.5;
                  const spRingColor = isSpouseSelected
                    ? palette.cardSelectedBorder
                    : isPrimarySpouseDivorced
                      ? isGold
                        ? '#8A7B66'
                        : '#94A3B8'
                      : node.spouse?.gender === 'female'
                        ? isGold
                          ? '#D48C9A'
                          : '#E11D48'
                        : isGold
                          ? '#D6A55C'
                          : '#D97706';

                  // Stem connects circle/name cleanly into the +N / − badge (highlighted along active bloodline!)
                  const hasHighlightedChildOnTap =
                    tapBloodline.active &&
                    isOnTapPath &&
                    !isSelected &&
                    !isSpouseSelected &&
                    !isCollapsed;
                  const stemStroke = hasHighlightedChildOnTap
                    ? isGold
                      ? '#F5C76B'
                      : '#047857'
                    : palette.edgeDefault;
                  const stemWidth = hasHighlightedChildOnTap ? 2.6 : 1.5;

                  const extraSuffix =
                    node.extraSpousesCount > 0 ? ` (+${node.extraSpousesCount})` : '';
                  const divorcedSuffix =
                    isPrimarySpouseDivorced && node.extraSpousesCount === 0 ? ' (lh)' : '';
                  const spouseShort = node.spouse ? getShortName(node.spouse.fullName) : '';
                  const maxSpouseChars =
                    node.extraSpousesCount > 0 || isPrimarySpouseDivorced ? 10 : 13;
                  const spouseLineText = node.spouse
                    ? `${isPrimarySpouseDivorced ? '⊘ ' : '& '}${truncateSvgText(spouseShort, maxSpouseChars)}${extraSuffix}${divorcedSuffix}`
                    : '';

                  return (
                    <g key={node.id} opacity={nodeOpacity}>
                      {renderUpstreamRootControls()}

                      {/* Flush stem from node to downstream +N / − toggle badge */}
                      {canToggle &&
                        (orientation === 'vertical' ? (
                          <line
                            x1={cx}
                            y1={node.y + node.boxH - 2}
                            x2={toggleX}
                            y2={toggleY}
                            stroke={stemStroke}
                            strokeWidth={stemWidth}
                            strokeLinecap="round"
                            pointerEvents="none"
                          />
                        ) : (
                          <line
                            x1={cx + 21}
                            y1={cy}
                            x2={toggleX}
                            y2={toggleY}
                            stroke={stemStroke}
                            strokeWidth={stemWidth}
                            strokeLinecap="round"
                            pointerEvents="none"
                          />
                        ))}

                      {/* Unified clean 1-line or 2-line name plate backdrop */}
                      <rect
                        x={node.x + 1}
                        y={node.y + 46}
                        width={node.boxW - 2}
                        height={hasVisibleSpouse ? 37 : 21}
                        rx={7}
                        fill={
                          isFocus
                            ? isGold
                              ? '#3A2C19'
                              : '#064E3B'
                            : isAnyOnPath
                              ? isGold
                                ? '#292014'
                                : '#ECFDF5'
                              : isGold
                                ? '#1A1510'
                                : '#FFFFFF'
                        }
                        fillOpacity={0.94}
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

                      {/* Primary Circle + Line 1 Primary Name Hit Area */}
                      <g
                        data-node-hit="true"
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (dragRef.current.moved) return;
                          handleTapMember(m.id, coupleAnchor);
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onOpenQuickProfile(m.id);
                        }}
                      >
                        {(isFocus || isRelEndpoint || isRelLca || (tapBloodline.active && isSelected)) && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={25.5}
                            fill="none"
                            stroke={isGold ? '#F5C76B' : '#064E3B'}
                            strokeWidth={1.6}
                            strokeOpacity={0.62}
                            strokeDasharray={isRelLca ? '3 2' : undefined}
                            filter={isGold ? 'url(#tree-gold-glow)' : undefined}
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={21}
                          fill={palette.avatarBg}
                          stroke={ringColor}
                          strokeWidth={isFocus || isSelected || isRelEndpoint || isOnTapPath ? 2.4 : 1.8}
                        />
                        {m.photoUrl ? (
                          <image
                            href={m.photoUrl}
                            x={cx - 20}
                            y={cy - 20}
                            width={40}
                            height={40}
                            preserveAspectRatio="xMidYMid slice"
                            clipPath={`url(#av-${node.id})`}
                            opacity={isDeceased ? 0.82 : 1}
                          />
                        ) : (
                          <text
                            x={cx}
                            y={cy + 4}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight="700"
                            fill={palette.textPrimary}
                          >
                            {getInitials(m.fullName)}
                          </text>
                        )}
                        {/* Only show circled mother/father badge if parent did NOT render separate spouse cluster ports */}
                        {node.parentSpouseIndex && !node.parentUsesSpouseCluster && (
                          <g pointerEvents="none">
                            <title>
                              {node.parentSpouseFullName
                                ? `Con của ${node.parentSpouseFullName}`
                                : `Nhánh vợ/chồng thứ ${node.parentSpouseIndex}`}
                            </title>
                            <circle
                              cx={cx - 18}
                              cy={cy - 16}
                              r={7}
                              fill={isGold ? '#332616' : '#FEF3C7'}
                              stroke={isGold ? '#D6A55C' : '#D97706'}
                              strokeWidth={0.95}
                            />
                            <text
                              x={cx - 18}
                              y={cy - 13.2}
                              textAnchor="middle"
                              fontSize="8.2"
                              fontWeight="700"
                              fill={isGold ? '#F5C76B' : '#92400E'}
                            >
                              {node.parentSpouseIndex}
                            </text>
                          </g>
                        )}
                        {lin?.doi && (
                          <g pointerEvents="none">
                            <rect
                              x={cx + 10}
                              y={cy - 22}
                              width={23}
                              height={13}
                              rx={6.5}
                              fill={isGold ? '#2B2218' : '#FFFFFF'}
                              stroke={palette.cardBorder}
                              strokeWidth={1}
                            />
                            <text
                              x={cx + 21.5}
                              y={cy - 12.5}
                              textAnchor="middle"
                              fontSize="8"
                              fontWeight="700"
                              fill={isGold ? '#F2C15A' : '#44403C'}
                            >
                              Đ{lin.doi}
                            </text>
                          </g>
                        )}
                        {/* Invisible comfortable hit zone over Line 1 name */}
                        <rect
                          x={node.x + 1}
                          y={node.y + 46}
                          width={node.boxW - 2}
                          height={18}
                          fill="transparent"
                        />
                        <text
                          x={cx}
                          y={node.y + 59.5}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill={isFocus && !isGold ? '#FFFFFF' : palette.textPrimary}
                        >
                          {truncateSvgText(getShortName(m.fullName), 13)}
                        </text>
                      </g>

                      {/* Overlapping Bottom-Right Spouse Companion Badge + Line 2 ("& Tên vợ/chồng") */}
                      {hasVisibleSpouse && node.spouse && (
                        <g
                          data-node-hit="true"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dragRef.current.moved) return;
                            handleTapMember(node.spouse!.id, coupleAnchor);
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            onOpenQuickProfile(node.spouse!.id);
                          }}
                        >
                          {/* Crisp background cutout ring separating spouse badge from primary circle */}
                          <circle cx={spCx} cy={spCy} r={spR + 2.2} fill={palette.bgBase} />
                          <circle
                            cx={spCx}
                            cy={spCy}
                            r={spR}
                            fill={palette.spouseBg}
                            stroke={spRingColor}
                            strokeWidth={isSpouseSelected ? 2.2 : 1.5}
                            strokeDasharray={isPrimarySpouseDivorced ? '2.5 2' : undefined}
                            opacity={isPrimarySpouseDivorced ? 0.78 : 1}
                          />
                          {node.spouse.photoUrl ? (
                            <image
                              href={node.spouse.photoUrl}
                              x={spCx - 10.5}
                              y={spCy - 10.5}
                              width={21}
                              height={21}
                              preserveAspectRatio="xMidYMid slice"
                              clipPath={`url(#av-sp-${node.id})`}
                              opacity={!node.spouse.isLiving ? 0.82 : 1}
                            />
                          ) : (
                            <text
                              x={spCx}
                              y={spCy + 3}
                              textAnchor="middle"
                              fontSize="7.6"
                              fontWeight="700"
                              fill={palette.textSpouse}
                            >
                              {getInitials(node.spouse.fullName)}
                            </text>
                          )}
                          {/* Forgiving invisible touch target over mini-avatar */}
                          <circle cx={spCx} cy={spCy} r={15.5} fill="transparent" />
                          {/* Forgiving invisible touch target over Line 2 ("& Vợ/Chồng") */}
                          <rect
                            x={node.x + 1}
                            y={node.y + 64}
                            width={node.boxW - 2}
                            height={19}
                            fill="transparent"
                          />
                          <text
                            x={cx}
                            y={node.y + 75.5}
                            textAnchor="middle"
                            fontSize="8.8"
                            fontWeight="600"
                            fill={
                              isSpouseSelected
                                ? palette.cardSelectedBorder
                                : isFocus && !isGold
                                  ? '#D1FAE5'
                                  : palette.textSpouse
                            }
                          >
                            {spouseLineText}
                          </text>
                        </g>
                      )}

                      {/* Downstream Expand (+N) / Collapse (−) Badge */}
                      {canToggle && (
                        <g
                          data-node-hit="true"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dragRef.current.moved) return;
                            handleToggleNodeAnchored(node);
                          }}
                        >
                          <title>
                            {isCollapsed
                              ? `Mở nhánh (${hiddenDisplayCount} hậu duệ)`
                              : 'Thu gọn nhánh con'}
                          </title>
                          <rect
                            x={toggleX - (isCollapsed ? 16 : 9.5)}
                            y={toggleY - 9.5}
                            width={isCollapsed ? 32 : 19}
                            height={19}
                            rx={9.5}
                            fill={isCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBg}
                            stroke={
                              isCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBorder
                            }
                            strokeWidth={1.2}
                          />
                          <text
                            x={toggleX}
                            y={toggleY + 3.2}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="700"
                            fill={
                              isCollapsed ? palette.badgeExpandText : palette.badgeCollapseText
                            }
                          >
                            {isCollapsed ? `+${hiddenDisplayCount}` : '−'}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                }

                /* ==================== MODE B: UNIFIED FUSED COUPLE CARD (OR SINGLE ARCHIVAL CARD) ==================== */
                const isUnifiedFusedCouple = Boolean(
                  showSpouses && node.spouse && node.compactCoupleStacked
                );
                const cardFill = isFocus
                  ? palette.cardFocusBg
                  : node.isHighlighted
                    ? palette.cardHighlightBg
                    : isDeceased
                      ? palette.cardDeceasedBg
                      : palette.cardBg;
                const cardStroke =
                  isSelected || isSpouseSelected
                    ? palette.cardSelectedBorder
                    : isFocus || isRelEndpoint
                      ? palette.cardFocusBorder
                      : isOnTapPath
                        ? isGold
                          ? '#F5C76B'
                          : '#047857'
                        : node.isHighlighted
                          ? palette.cardHighlightBorder
                          : palette.cardBorder;
                const isLightFocus = isFocus && !isGold;
                const titleColor = isLightFocus ? '#FFFFFF' : palette.textPrimary;
                const subColor = isLightFocus ? '#A7F3D0' : palette.textSecondary;

                const avatarCx = node.primaryX + 25;
                const avatarCy = node.primaryY + node.primaryH / 2;

                return (
                  <g key={node.id} opacity={nodeOpacity}>
                    {renderUpstreamRootControls()}

                    {/* Concentric Luminous Halo behind Focus / Relation Endpoints */}
                    {(isFocus || isRelEndpoint || isRelLca) && (
                      <rect
                        x={node.x - 4.5}
                        y={node.y - 4.5}
                        width={
                          (isUnifiedFusedCouple || (showSpouses && node.isMultiSpouseCluster)
                            ? node.boxW
                            : node.primaryW) + 9
                        }
                        height={
                          (isUnifiedFusedCouple || (showSpouses && node.isMultiSpouseCluster)
                            ? node.boxH
                            : node.primaryH) + 9
                        }
                        rx={14.5}
                        fill="none"
                        stroke={
                          isRelLca ? '#F59E0B' : isGold ? '#F5C76B' : '#065F46'
                        }
                        strokeWidth={1.6}
                        strokeOpacity={0.55}
                        strokeDasharray={isRelLca ? '5 3' : undefined}
                        filter={isGold ? 'url(#tree-gold-glow)' : undefined}
                        pointerEvents="none"
                      />
                    )}

                    {/* UNIFIED FUSED COUPLE OUTER SHELL (1 single seamless frame -> 50% fewer borders!) */}
                    {isUnifiedFusedCouple ? (
                      <g>
                        {/* Unified Background & Clipped Footer Strip */}
                        <rect
                          x={node.x}
                          y={node.y}
                          width={node.boxW}
                          height={node.boxH}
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
                            onOpenQuickProfile(m.id);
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
                            /* Far-Zoom LOD: clean oversized name inside same card geometry (no connector detach!) */
                            <text
                              x={node.primaryX + node.primaryW / 2}
                              y={node.primaryY + node.primaryH / 2 + 5}
                              textAnchor="middle"
                              fontSize="13.5"
                              fontWeight="700"
                              fill={titleColor}
                            >
                              {truncateSvgText(getShortName(m.fullName), 15)}
                            </text>
                          ) : (
                            <>
                              <circle
                                cx={avatarCx}
                                cy={avatarCy}
                                r={18}
                                fill={palette.avatarBg}
                                stroke={
                                  isFocus || isRelEndpoint
                                    ? isGold
                                      ? '#F5C76B'
                                      : '#FCD34D'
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
                                  clipPath={`url(#av-${node.id})`}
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
                                fontSize="9"
                                fontWeight="600"
                                fill={
                                  isRelLca
                                    ? '#F59E0B'
                                    : isFocus
                                      ? isGold
                                        ? '#F5C76B'
                                        : '#FDE68A'
                                      : subColor
                                }
                              >
                                {truncateSvgText(
                                  isRelLca
                                    ? `★ Tổ chung · ${doiLabel}`
                                    : isFocus
                                      ? `● Trung tâm · ${doiLabel}`
                                      : node.parentSpouseIndex &&
                                          node.parentSpouseName &&
                                          !node.parentUsesSpouseCluster
                                        ? `${doiLabel} · ${toCircledNumber(node.parentSpouseIndex)} ${node.parentSpouseName}`
                                        : doiLabel,
                                  22
                                )}
                              </text>

                              <text
                                x={node.primaryX + 50}
                                y={node.primaryY + 33}
                                fontSize={isDetailMode ? '12' : '11.5'}
                                fontWeight="700"
                                fill={titleColor}
                              >
                                {truncateSvgText(m.fullName, isDetailMode ? 19 : 17)}
                              </text>

                              <text
                                x={node.primaryX + 50}
                                y={node.primaryY + 47}
                                fontSize="9"
                                fontWeight="500"
                                fill={subColor}
                              >
                                {truncateSvgText(
                                  isDetailMode && m.branch
                                    ? `${lifeStr || m.id} · ${m.branch}`
                                    : lifeStr || m.id,
                                  20
                                )}
                              </text>
                            </>
                          )}
                        </g>

                        {/* Fused Multi-Spouse Footer Strips (ALL visible spouses individually clickable inside 1 seamless card!) */}
                        {(() => {
                          const visibleStrips = node.spouseEntries.slice(0, 4);
                          const overflowCount = Math.max(0, node.spouseEntries.length - visibleStrips.length);
                          const stripH = TREE_V2_CFG.NORMAL.STACKED_SPOUSE_H;
                          const isMulti = visibleStrips.length >= 2;
                          return (
                            <g clipPath={`url(#card-clip-${node.id})`}>
                              {visibleStrips.map((entry, spIdx) => {
                                const sp = entry.spouse;
                                const stripY = node.spouseY + spIdx * stripH;
                                const stripSelected = selectedNodeId === sp.id;
                                const isLastStrip = spIdx === visibleStrips.length - 1;
                                const labelText = isMulti
                                  ? `${toCircledNumber(entry.displayIndex)} ${sp.fullName}${
                                      entry.isDivorced ? ' (Ly hôn)' : ''
                                    }${isLastStrip && overflowCount > 0 ? ` (+${overflowCount})` : ''}`
                                  : `${entry.roleShortLabel}: ${sp.fullName}${
                                      isLastStrip && overflowCount > 0 ? ` (+${overflowCount})` : ''
                                    }`;

                                return (
                                  <g
                                    key={`strip-${node.id}-${sp.id}`}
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
                                          : isFocus && !isGold
                                            ? 'rgba(255,255,255,0.2)'
                                            : palette.spouseDivider
                                      }
                                      strokeWidth={1}
                                      strokeDasharray={entry.isDivorced ? '3 2.5' : undefined}
                                    />

                                    {isFarZoom ? (
                                      <text
                                        x={node.spouseX + node.spouseW / 2}
                                        y={stripY + stripH / 2 + 4}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fontWeight="600"
                                        fill={palette.textSpouse}
                                        opacity={entry.isDivorced ? 0.72 : 1}
                                      >
                                        {isMulti
                                          ? `${toCircledNumber(entry.displayIndex)} ${truncateSvgText(getShortName(sp.fullName), 13)}`
                                          : `${entry.isDivorced ? '⊘ ' : '& '}${truncateSvgText(getShortName(sp.fullName), 15)}`}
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
                                          strokeWidth={stripSelected ? 1.5 : 1}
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
                                            clipPath={`url(#av-sp-${node.id}-${spIdx})`}
                                            opacity={entry.isDivorced ? 0.65 : !sp.isLiving ? 0.82 : 1}
                                          />
                                        ) : (
                                          <text
                                            x={node.spouseX + 18}
                                            y={stripY + stripH / 2 + 3}
                                            textAnchor="middle"
                                            fontSize="7.5"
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
                                          fontSize="9.8"
                                          fontWeight="600"
                                          fill={
                                            stripSelected
                                              ? palette.cardSelectedBorder
                                              : entry.isDivorced
                                                ? palette.textSecondary
                                                : palette.textSpouse
                                          }
                                        >
                                          {truncateSvgText(labelText, 22)}
                                        </text>
                                      </>
                                    )}
                                  </g>
                                );
                              })}
                            </g>
                          );
                        })()}

                        {/* Single Crisp Outer Border */}
                        <rect
                          x={node.x}
                          y={node.y}
                          width={node.boxW}
                          height={node.boxH}
                          rx={11}
                          fill="none"
                          stroke={cardStroke}
                          strokeWidth={
                            isFocus || isSelected || isSpouseSelected || isRelEndpoint ? 2.2 : 1.2
                          }
                          pointerEvents="none"
                        />
                      </g>
                    ) : (
                      /* SINGLE MEMBER CARD OR 1A VERTICAL MULTI-SPOUSE CLUSTER */
                      <>
                        {showSpouses && node.isMultiSpouseCluster && orientation === 'vertical' && (
                          <rect
                            x={node.x}
                            y={node.y}
                            width={node.boxW}
                            height={node.boxH}
                            rx={14}
                            fill={isGold ? '#1B1610' : '#FAF6EE'}
                            fillOpacity={0.85}
                            stroke={
                              isFocus || isSelected || isSpouseSelected
                                ? cardStroke
                                : isGold
                                  ? 'rgba(214, 165, 92, 0.45)'
                                  : 'rgba(180, 145, 96, 0.48)'
                            }
                            strokeWidth={1.15}
                            pointerEvents="none"
                          />
                        )}
                        <g
                          data-node-hit="true"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dragRef.current.moved) return;
                            handleTapMember(m.id, {
                              x: node.primaryX,
                              y: node.primaryY,
                              w: node.primaryW,
                              h: node.primaryH,
                            });
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            onOpenQuickProfile(m.id);
                          }}
                        >
                          <rect
                            x={node.primaryX}
                            y={node.primaryY}
                            width={node.primaryW}
                            height={node.primaryH}
                            rx={11}
                            fill={cardFill}
                            stroke={cardStroke}
                            strokeWidth={isFocus || isSelected || isRelEndpoint ? 2.2 : 1.2}
                          />

                          {isFarZoom ? (
                            <text
                              x={node.primaryX + node.primaryW / 2}
                              y={node.primaryY + node.primaryH / 2 + 5}
                              textAnchor="middle"
                              fontSize="13.5"
                              fontWeight="700"
                              fill={titleColor}
                            >
                              {truncateSvgText(getShortName(m.fullName), 15)}
                            </text>
                          ) : (
                            <>
                              <circle
                                cx={avatarCx}
                                cy={avatarCy}
                                r={18}
                                fill={palette.avatarBg}
                                stroke={
                                  isFocus || isRelEndpoint
                                    ? isGold
                                      ? '#F5C76B'
                                      : '#FCD34D'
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
                                  clipPath={`url(#av-${node.id})`}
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
                                fontSize="9"
                                fontWeight="600"
                                fill={
                                  isRelLca
                                    ? '#F59E0B'
                                    : isFocus
                                      ? isGold
                                        ? '#F5C76B'
                                        : '#FDE68A'
                                      : subColor
                                }
                              >
                                {truncateSvgText(
                                  isRelLca
                                    ? `★ Tổ chung · ${doiLabel}`
                                    : isFocus
                                      ? `● Trung tâm · ${doiLabel}`
                                      : !node.parentUsesSpouseCluster &&
                                          node.parentSpouseIndex &&
                                          node.parentSpouseName
                                        ? `${doiLabel} · ${toCircledNumber(node.parentSpouseIndex)} ${node.parentSpouseName}`
                                        : doiLabel,
                                  22
                                )}
                              </text>
                              <text
                                x={node.primaryX + 50}
                                y={node.primaryY + 33}
                                fontSize={isDetailMode ? '12' : '11.5'}
                                fontWeight="700"
                                fill={titleColor}
                              >
                                {truncateSvgText(m.fullName, isDetailMode ? 19 : 17)}
                              </text>
                              <text
                                x={node.primaryX + 50}
                                y={node.primaryY + 47}
                                fontSize="9"
                                fontWeight="500"
                                fill={subColor}
                              >
                                {truncateSvgText(
                                  isDetailMode && m.branch
                                    ? `${lifeStr || m.id} · ${m.branch}`
                                    : lifeStr || m.id,
                                  20
                                )}
                              </text>
                            </>
                          )}
                        </g>

                        {/* 1A Multi-Spouse Cluster Mini-Cards in Vertical Full Card Mode */}
                        {showSpouses && node.isMultiSpouseCluster && orientation === 'vertical' ? (
                          <>
                            {node.spouseBranches
                              .filter((br) => br.spouse !== null)
                              .map((br, idx) => {
                                const sp = br.spouse!;
                                const brSelected = selectedNodeId === sp.id;
                                const linkX1 =
                                  idx === 0
                                    ? node.primaryX + node.primaryW
                                    : node.spouseBranches
                                        .filter((b) => b.spouse !== null)[idx - 1].slotX +
                                      node.spouseBranches
                                        .filter((b) => b.spouse !== null)[idx - 1].slotW;
                                const linkY = br.slotY + br.slotH / 2;
                                const spAvatarCx = br.slotX + 20;
                                const spAvatarCy = br.slotY + br.slotH / 2;
                                const roleStr =
                                  br.isDivorced
                                    ? sp.gender === 'female'
                                      ? 'Vợ cũ'
                                      : 'Chồng cũ'
                                    : sp.gender === 'female'
                                      ? `Vợ ${br.displayIndex}`
                                      : `Chồng ${br.displayIndex}`;
                                return (
                                  <g
                                    key={`full-clsp-${br.branchKey}`}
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
                                    <line
                                      x1={linkX1}
                                      y1={linkY}
                                      x2={br.slotX}
                                      y2={linkY}
                                      stroke={
                                        br.isDivorced
                                          ? isGold
                                            ? '#7C6D58'
                                            : '#94A3B8'
                                          : palette.spouseBorder
                                      }
                                      strokeWidth={1.3}
                                      strokeDasharray={
                                        br.isDivorced || idx > 0 ? '3 2' : undefined
                                      }
                                      pointerEvents="none"
                                    />
                                    <rect
                                      x={br.slotX}
                                      y={br.slotY}
                                      width={br.slotW}
                                      height={br.slotH}
                                      rx={10}
                                      fill={palette.spouseBg}
                                      stroke={
                                        brSelected
                                          ? palette.cardSelectedBorder
                                          : br.isDivorced
                                            ? isGold
                                              ? '#7C6D58'
                                              : '#94A3B8'
                                            : palette.spouseBorder
                                      }
                                      strokeWidth={brSelected ? 2 : 1.15}
                                      strokeDasharray={br.isDivorced ? '4 2.5' : undefined}
                                    />
                                    {isFarZoom ? (
                                      <text
                                        x={br.slotX + br.slotW / 2}
                                        y={br.slotY + br.slotH / 2 + 4}
                                        textAnchor="middle"
                                        fontSize="11"
                                        fontWeight="700"
                                        fill={palette.textSpouse}
                                      >
                                        {truncateSvgText(getShortName(sp.fullName), 13)}
                                      </text>
                                    ) : (
                                      <>
                                        <circle
                                          cx={spAvatarCx}
                                          cy={spAvatarCy}
                                          r={14}
                                          fill={palette.avatarBg}
                                          stroke={
                                            brSelected
                                              ? palette.cardSelectedBorder
                                              : br.isDivorced
                                                ? isGold
                                                  ? '#7C6D58'
                                                  : '#94A3B8'
                                                : palette.spouseBorder
                                          }
                                          strokeWidth={1.25}
                                          strokeDasharray={br.isDivorced ? '2.5 2' : undefined}
                                        />
                                        {sp.photoUrl ? (
                                          <image
                                            href={sp.photoUrl}
                                            x={spAvatarCx - 13}
                                            y={spAvatarCy - 13}
                                            width={26}
                                            height={26}
                                            preserveAspectRatio="xMidYMid slice"
                                            clipPath={`url(#av-clsp-${node.id}-${br.spouseId})`}
                                            opacity={
                                              br.isDivorced ? 0.65 : !sp.isLiving ? 0.82 : 1
                                            }
                                          />
                                        ) : (
                                          <text
                                            x={spAvatarCx}
                                            y={spAvatarCy + 3.5}
                                            textAnchor="middle"
                                            fontSize="9"
                                            fontWeight="700"
                                            fill={palette.textSpouse}
                                            opacity={br.isDivorced ? 0.72 : 1}
                                          >
                                            {getInitials(sp.fullName)}
                                          </text>
                                        )}
                                        <text
                                          x={br.slotX + 39}
                                          y={br.slotY + 18}
                                          fontSize="8.5"
                                          fontWeight="600"
                                          fill={
                                            br.isDivorced
                                              ? palette.textSecondary
                                              : isGold
                                                ? '#D6A55C'
                                                : '#B45309'
                                          }
                                        >
                                          {roleStr}
                                          {br.totalChildrenCount > 0
                                            ? ` · ${br.totalChildrenCount} con`
                                            : ''}
                                        </text>
                                        <text
                                          x={br.slotX + 39}
                                          y={br.slotY + 34}
                                          fontSize="10.5"
                                          fontWeight="700"
                                          fill={
                                            brSelected
                                              ? palette.cardSelectedBorder
                                              : palette.textSpouse
                                          }
                                        >
                                          {truncateSvgText(getShortName(sp.fullName), 13)}
                                        </text>
                                        {sp.birthYear && (
                                          <text
                                            x={br.slotX + 39}
                                            y={br.slotY + 47}
                                            fontSize="8.5"
                                            fontWeight="500"
                                            fill={palette.textSecondary}
                                          >
                                            {formatLifeShort(sp)}
                                          </text>
                                        )}
                                      </>
                                    )}
                                  </g>
                                );
                              })}
                          </>
                        ) : (
                          /* Side-by-side single spouse card (only if compactCouple=false in vertical mode) */
                          showSpouses &&
                          node.spouse && (
                            <g
                              data-node-hit="true"
                              className="cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (dragRef.current.moved) return;
                                handleTapMember(node.spouse!.id, {
                                  x: node.spouseX,
                                  y: node.spouseY,
                                  w: node.spouseW,
                                  h: node.spouseH,
                                });
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                onOpenQuickProfile(node.spouse!.id);
                              }}
                            >
                              <line
                                x1={node.primaryX + node.primaryW}
                                y1={node.primaryY + node.primaryH / 2}
                                x2={node.spouseX}
                                y2={node.spouseY + node.spouseH / 2}
                                stroke={palette.spouseBorder}
                                strokeWidth={1.4}
                                strokeDasharray="3 2"
                              />
                              <rect
                                x={node.spouseX}
                                y={node.spouseY}
                                width={node.spouseW}
                                height={node.spouseH}
                                rx={9}
                                fill={palette.spouseBg}
                                stroke={
                                  isSpouseSelected
                                    ? palette.cardSelectedBorder
                                    : palette.spouseBorder
                                }
                                strokeWidth={isSpouseSelected ? 2 : 1.1}
                              />
                              <circle
                                cx={node.spouseX + 22}
                                cy={node.spouseY + node.spouseH / 2}
                                r={14}
                                fill={palette.avatarBg}
                                stroke={palette.spouseBorder}
                                strokeWidth={1.2}
                              />
                              {node.spouse.photoUrl ? (
                                <image
                                  href={node.spouse.photoUrl}
                                  x={node.spouseX + 8}
                                  y={node.spouseY + node.spouseH / 2 - 14}
                                  width={28}
                                  height={28}
                                  preserveAspectRatio="xMidYMid slice"
                                  clipPath={`url(#av-sp-${node.id})`}
                                />
                              ) : (
                                <text
                                  x={node.spouseX + 22}
                                  y={node.spouseY + node.spouseH / 2 + 3.5}
                                  textAnchor="middle"
                                  fontSize="9.5"
                                  fontWeight="700"
                                  fill={palette.textSpouse}
                                >
                                  {getInitials(node.spouse.fullName)}
                                </text>
                              )}
                              <text
                                x={node.spouseX + 42}
                                y={node.spouseY + 17}
                                fontSize="8.5"
                                fontWeight="600"
                                fill={palette.textSecondary}
                              >
                                {node.spouse.gender === 'female' ? 'Vợ' : 'Chồng'}
                                {node.extraSpousesCount > 0 ? ` (+${node.extraSpousesCount})` : ''}
                              </text>
                              <text
                                x={node.spouseX + 42}
                                y={node.spouseY + 32}
                                fontSize="10.5"
                                fontWeight="600"
                                fill={palette.textSpouse}
                              >
                                {truncateSvgText(node.spouse.fullName, 15)}
                              </text>
                            </g>
                          )
                        )}
                      </>
                    )}

                    {/* Downstream Branch Expand (+N) / Collapse (−) Pill(s) */}
                    {showSpouses &&
                    node.isMultiSpouseCluster &&
                    node.spouseBranches.length > 0 ? (
                      <>
                        {node.spouseBranches.map((br) =>
                          renderSpouseBranchToggle(
                            br,
                            orientation === 'vertical' ? br.toggleX : node.x + node.boxW,
                            orientation === 'vertical' ? node.y + node.boxH : br.toggleY
                          )
                        )}
                      </>
                    ) : (
                      canToggle && (
                        <g
                          data-node-hit="true"
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (dragRef.current.moved) return;
                            handleToggleNodeAnchored(node);
                          }}
                        >
                          <title>
                            {isCollapsed
                              ? `Mở nhánh (${hiddenDisplayCount} hậu duệ)`
                              : 'Thu gọn nhánh con'}
                          </title>
                          <rect
                            x={toggleX - (isCollapsed ? 18 : 10)}
                            y={toggleY - 10}
                            width={isCollapsed ? 36 : 20}
                            height={20}
                            rx={10}
                            fill={isCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBg}
                            stroke={
                              isCollapsed ? palette.badgeExpandBg : palette.badgeCollapseBorder
                            }
                            strokeWidth={1.2}
                          />
                          <text
                            x={toggleX}
                            y={toggleY + 3.5}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="700"
                            fill={
                              isCollapsed ? palette.badgeExpandText : palette.badgeCollapseText
                            }
                          >
                            {isCollapsed ? `+${hiddenDisplayCount}` : '−'}
                          </text>
                        </g>
                      )
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* ==================== STREAMLINED FLOATING HUD — TOP-LEFT ==================== */}
          <div
            data-hud-control="true"
            className="absolute top-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-108px)]"
          >
            <div
              className={`hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border backdrop-blur-md text-xs shadow-xs ${palette.hudSurface}`}
            >
              <span className="font-semibold truncate max-w-[150px]">
                {rootMember?.fullName ?? 'Phả đồ'}
              </span>
              <span className="opacity-40" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums opacity-75 whitespace-nowrap">
                {layout.totalNodes} người / {layout.maxRenderedDepth + 1} đời
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              title={
                isGold
                  ? 'Chuyển sang giao diện Giấy dó Sáng'
                  : 'Chuyển sang giao diện Cổ điển Ánh kim'
              }
              className={`h-8 px-2.5 rounded-xl border backdrop-blur-md text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors ${palette.hudSurface} ${palette.hudButtonHover}`}
            >
              {isGold ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#F5C76B]" aria-hidden="true" />
                  <span className="hidden md:inline whitespace-nowrap">Giấy dó</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                  <span className="hidden md:inline whitespace-nowrap">Ánh kim</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleOrientation}
              title={
                orientation === 'horizontal'
                  ? 'Đổi sang Sơ đồ Dọc (Trên xuống)'
                  : 'Đổi sang Sơ đồ Ngang (Trái sang phải)'
              }
              className={`h-8 px-2.5 rounded-xl border backdrop-blur-md text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors ${palette.hudSurface} ${palette.hudButtonHover}`}
            >
              {orientation === 'horizontal' ? (
                <>
                  <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden md:inline whitespace-nowrap">Dọc</span>
                </>
              ) : (
                <>
                  <Rows2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden md:inline whitespace-nowrap">Ngang</span>
                </>
              )}
            </button>

            {onToggleCompact && (
              <button
                type="button"
                data-testid="v2-hud-toggle-compact"
                onClick={onToggleCompact}
                title={compact ? 'Chuyển sang Thẻ đầy đủ' : 'Chuyển sang Icon tròn gọn'}
                aria-label={compact ? 'Chuyển sang Thẻ đầy đủ' : 'Chuyển sang Icon tròn gọn'}
                className={`h-8 px-2.5 rounded-xl border backdrop-blur-md text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors ${palette.hudSurface} ${palette.hudButtonHover}`}
              >
                {compact ? (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden md:inline whitespace-nowrap">Thẻ đủ</span>
                  </>
                ) : (
                  <>
                    <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden md:inline whitespace-nowrap">Icon tròn</span>
                  </>
                )}
              </button>
            )}

            {isMobile && onSwitchToMobileDrilldown && (
              <button
                type="button"
                onClick={onSwitchToMobileDrilldown}
                className={`h-8 px-2.5 rounded-xl border backdrop-blur-md text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer ${palette.hudSurface}`}
              >
                <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Duyệt tầng</span>
              </button>
            )}
          </div>

          {/* ==================== STREAMLINED FLOATING HUD — TOP-RIGHT ==================== */}
          <div
            data-hud-control="true"
            className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1"
          >
            <div
              className={`inline-flex items-center rounded-xl border backdrop-blur-md p-0.5 shadow-xs ${palette.hudSurface}`}
            >
              {canRootGoUp && (
                <button
                  type="button"
                  onClick={handleRootUpAnchored}
                  title="Mở ngược lên 1 đời tổ tiên"
                  aria-label="Mở ngược lên 1 đời tổ tiên"
                  className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {canRootStepDown && (
                <button
                  type="button"
                  onClick={handleRootDownAnchored}
                  title="Thu gọn bớt 1 đời phía trên"
                  aria-label="Thu gọn bớt 1 đời phía trên"
                  className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
                >
                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                {isFullscreen ? (
                  <Shrink className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Expand className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={onOpenControls}
                title="Tùy chỉnh hiển thị & In khổ lớn"
                aria-label="Tùy chỉnh hiển thị"
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${palette.hudButtonHover}`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* ==================== FLOATING HUD — BOTTOM-LEFT: ZOOM & CENTER ==================== */}
          <div
            data-hud-control="true"
            className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5"
          >
            <div
              className={`inline-flex items-center gap-0.5 rounded-xl border backdrop-blur-md px-1 py-1 shadow-md ${palette.hudSurface}`}
            >
              <button
                type="button"
                onClick={() => zoomAtScreenPoint(viewportSize.w / 2, viewportSize.h / 2, 1 / 1.2)}
                aria-label="Thu nhỏ phả đồ"
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer ${palette.hudButtonHover}`}
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={fitToViewport}
                className="px-1 text-[11px] font-bold tabular-nums cursor-pointer min-w-[40px] text-center"
                title="Thu vừa toàn bộ sơ đồ"
              >
                {Math.round(camera.zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => zoomAtScreenPoint(viewportSize.w / 2, viewportSize.h / 2, 1.2)}
                aria-label="Phóng to phả đồ"
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer ${palette.hudButtonHover}`}
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <div
                className={`w-px h-4 mx-0.5 ${isGold ? 'bg-[#4E3E28]' : 'bg-[#E3DDD1]'}`}
              />
              <button
                type="button"
                onClick={fitToViewport}
                aria-label="Căn vừa khung hình"
                title="Căn vừa khung hình"
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer ${palette.hudButtonHover}`}
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => centerOnNode(focusId, 1)}
                aria-label="Về người trung tâm"
                title="Về người trung tâm"
                className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer ${palette.hudButtonHover}`}
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {!relationPlan && collapsedCount > 0 && (
              <button
                type="button"
                onClick={() => onToggleSmartCollapse(!smartAutoCollapse)}
                className={`hidden md:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border backdrop-blur-md text-[11px] font-semibold shadow-xs cursor-pointer transition-colors ${palette.hudSurface} ${palette.hudButtonHover}`}
                title="Mở toàn bộ các nhánh đang thu gọn"
              >
                <span>Gập {collapsedCount} nhánh</span>
                <span className={isGold ? 'text-[#F5C76B]' : 'text-emerald-900'}>· Mở hết</span>
              </button>
            )}
          </div>

          {/* ==================== FLOATING HUD — BOTTOM-RIGHT: INTERACTIVE MINIMAP ==================== */}
          {showMinimap && !isMobile && (
            <div
              data-hud-control="true"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const mx = e.clientX - rect.left - miniOffsetX;
                const my = e.clientY - rect.top - miniOffsetY;
                setCamera((prev) => ({
                  ...prev,
                  cx: mx / miniScale,
                  cy: my / miniScale,
                }));
              }}
              style={{ width: minimapW, height: minimapH }}
              className={`hidden sm:block absolute bottom-3 right-3 z-20 rounded-xl border backdrop-blur-md shadow-md overflow-hidden cursor-crosshair ${palette.hudSurface}`}
              title="Chạm bản đồ thu nhỏ để di chuyển nhanh"
            >
              <svg width={minimapW} height={minimapH}>
                {layout.nodes.map((n) => (
                  <rect
                    key={`mm-${n.id}`}
                    x={miniOffsetX + n.x * miniScale}
                    y={miniOffsetY + n.y * miniScale}
                    width={Math.max(3, n.boxW * miniScale)}
                    height={Math.max(2, n.boxH * miniScale)}
                    rx={1}
                    fill={
                      n.id === focusId
                        ? isGold
                          ? '#F5C76B'
                          : '#064E3B'
                        : n.isHighlighted
                          ? '#D97706'
                          : isGold
                            ? '#6B583B'
                            : '#9CA3AF'
                    }
                  />
                ))}
                <rect
                  x={miniOffsetX + viewMinX * miniScale}
                  y={miniOffsetY + viewMinY * miniScale}
                  width={Math.max(12, viewW * miniScale)}
                  height={Math.max(10, viewH * miniScale)}
                  fill={isGold ? 'rgba(245, 199, 107, 0.14)' : 'rgba(6, 78, 59, 0.12)'}
                  stroke={isGold ? '#F5C76B' : '#064E3B'}
                  strokeWidth={1.4}
                  rx={2}
                />
              </svg>
            </div>
          )}

          {/* ==================== TRUNCATION NOTICE ==================== */}
          {layout.truncated && (
            <div
              data-hud-control="true"
              className="absolute top-12 left-3 z-20 px-3 py-1.5 rounded-xl bg-amber-100/95 border border-amber-300 text-[11px] font-medium text-amber-950 shadow-sm"
            >
              Đang giới hạn {TREE_V2_CFG.MAX_RENDER_NODES} nút — thu gọn bớt nhánh phụ để xem mượt
              hơn.
            </div>
          )}

          {/* ==================== MODE-ADAPTIVE ANCHORED FLOATING CALLOUT RIGHT BESIDE TAPPED NODE ==================== */}
          {selectedMemberInfo && calloutBox && (() => {
            const selMember = selectedMemberInfo.member;
            const selNode = selectedMemberInfo.node;
            const selLin = lineageMap[selMember.id];
            const selLife = formatLifeWithAge(selMember);
            const selSpouseEntry = selectedMemberInfo.selectedSpouseEntry;
            const selDoiText = selLin?.doi
              ? `Đời ${selLin.doi}`
              : selectedMemberInfo.isSpousePick
                ? selSpouseEntry?.roleShortLabel ??
                  (selMember.gender === 'female' ? 'Vợ' : 'Chồng')
                : '';
            const parentNote =
              !selectedMemberInfo.isSpousePick && selNode.parentSpouseName
                ? `Con bà ${selNode.parentSpouseName}`
                : '';
            const metaLine = [selDoiText, selLife, parentNote].filter(Boolean).join(' · ');
            const switchTargets = selectedMemberInfo.switchTargets;
            const hasMultiSwitch = switchTargets.length > 1;

            return (
              <div
                data-hud-control="true"
                data-testid="treev2-anchored-callout"
                style={{
                  left: `${Math.round(calloutBox.left)}px`,
                  top: `${Math.round(calloutBox.top)}px`,
                  width: `${Math.round(calloutBox.width)}px`,
                }}
                className={`absolute z-30 border shadow-xl backdrop-blur-md transition-[left,top] duration-150 ${
                  isCircleMode ? 'rounded-2xl p-1.5' : 'rounded-full p-1'
                } ${
                  isGold
                    ? 'bg-[#1D1711]/97 border-[#634C2C] text-[#F7F0E3]'
                    : 'bg-white/98 border-[#D7CFC0] text-stone-900'
                }`}
              >
                {/* Directional Caret Arrow pointing directly at the tapped node */}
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

                {/* Tier 1 (Icon tròn mode only): Compact basic info + 1-tap switcher for EVERY spouse */}
                {isCircleMode && (
                  <div
                    className={`relative px-2 pb-1.5 mb-1.5 border-b ${
                      isGold ? 'border-[#3A2E1F]' : 'border-[#EDE7DC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-bold leading-tight truncate">
                          {selMember.fullName}
                        </p>
                        {metaLine && (
                          <p
                            className={`text-[10.5px] leading-tight truncate mt-0.5 tabular-nums ${
                              isGold ? 'text-[#C8B594]' : 'text-stone-500'
                            }`}
                          >
                            {metaLine}
                          </p>
                        )}
                      </div>

                      {!hasMultiSwitch && switchTargets.length === 1 && (
                        <button
                          type="button"
                          data-testid="treev2-callout-switch-partner"
                          onClick={() => onSelectNode(switchTargets[0].member.id)}
                          title={`Chuyển nhanh sang ${switchTargets[0].member.fullName}`}
                          className={`shrink-0 h-6 px-2 rounded-full border text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap max-w-[112px] ${
                            isGold
                              ? 'bg-[#2B2217] border-[#5D492C] text-[#F2C15A] hover:bg-[#382C1E]'
                              : 'bg-[#FAF7F2] border-[#DED6C8] text-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          {switchTargets[0].isDivorced ? (
                            <span className="text-[10px] opacity-70" aria-hidden="true">⊘</span>
                          ) : (
                            <Heart className="w-2.5 h-2.5 shrink-0 text-rose-500 fill-rose-500" aria-hidden="true" />
                          )}
                          <span className="truncate">
                            {getShortName(switchTargets[0].member.fullName)}
                          </span>
                        </button>
                      )}
                    </div>

                    {hasMultiSwitch && (
                      <div className="flex items-center gap-1 mt-1.5 overflow-x-auto no-scrollbar">
                        {switchTargets.map((target) => (
                          <button
                            key={`sw-${target.member.id}`}
                            type="button"
                            data-testid="treev2-callout-switch-partner"
                            onClick={() => onSelectNode(target.member.id)}
                            title={`Chuyển nhanh sang ${target.member.fullName}${target.isDivorced ? ' (Đã ly hôn)' : ''}`}
                            className={`shrink-0 h-6 px-2 rounded-full border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                              isGold
                                ? 'bg-[#2B2217] border-[#5D492C] text-[#F2C15A] hover:bg-[#382C1E]'
                                : 'bg-[#FAF7F2] border-[#DED6C8] text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            {target.isDivorced ? (
                              <span className="opacity-70" aria-hidden="true">⊘</span>
                            ) : (
                              <Heart className="w-2.5 h-2.5 shrink-0 text-rose-500 fill-rose-500" aria-hidden="true" />
                            )}
                            <span>
                              {target.index ? `${toCircledNumber(target.index)} ` : ''}
                              {getShortName(target.member.fullName)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Action Row */}
                <div className="relative flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const id = selMember.id;
                      onSelectNode(null);
                      onOpenQuickProfile(id);
                    }}
                    className={`flex-1 h-[34px] px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                      isGold
                        ? 'bg-[#F2C15A] hover:bg-[#F7CE76] text-[#1A130B]'
                        : 'bg-emerald-950 hover:bg-emerald-900 text-white'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Hồ sơ</span>
                  </button>

                  {selMember.id !== focusId && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = selMember.id;
                        onSelectNode(null);
                        onSetAsFocus(id);
                      }}
                      className={`flex-1 h-[34px] px-2.5 rounded-full border text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                        isGold
                          ? 'bg-[#2A2116] border-[#5E4A2D] text-[#F5EDE0] hover:bg-[#382C1D]'
                          : 'bg-[#FAF8F4] border-[#DCD4C5] text-stone-800 hover:bg-stone-100'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Trung tâm</span>
                    </button>
                  )}

                  {selMember.id !== focusId && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = selMember.id;
                        onSelectNode(null);
                        onCompareWithMember(id);
                      }}
                      title="Mở Cây Quan Hệ giữa 2 người"
                      aria-label="Mở Cây Quan Hệ giữa 2 người"
                      className={`w-[34px] h-[34px] rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        isGold
                          ? 'bg-[#2C2215] border-[#6D5533] text-[#F5C76B] hover:bg-[#3B2E1C]'
                          : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {selectedMemberInfo.node && selectedMemberInfo.node.id !== layout.rootId && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = selectedMemberInfo.node!.id;
                        onSelectNode(null);
                        onSetAsRoot(id);
                      }}
                      title="Đặt làm gốc nhánh phả đồ"
                      aria-label="Đặt làm gốc nhánh phả đồ"
                      className={`w-[34px] h-[34px] rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        isGold
                          ? 'bg-[#221B12] border-[#4A3B26] text-[#E7C271] hover:bg-[#2F2519]'
                          : 'bg-white border-[#E2DCD0] text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* QUIET BOTTOM HELPER LINE (DESKTOP) */}
        {!isFullscreen && (
          <div
            className={`hidden sm:flex items-center justify-between gap-2 px-3.5 py-1.5 border-t text-[11px] ${
              isGold
                ? 'bg-[#16120E] border-[#382D1F] text-[#A99573]'
                : 'bg-[#FAF8F4] border-[#ECE6DA] text-stone-500'
            }`}
          >
            <span>
              Chạm vào thành viên để xem nhanh / đổi trung tâm · Bấm <strong>+N / −</strong> để mở
              hoặc thu nhánh · Lăn chuột phóng to sắc nét
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <MapIcon className="w-3 h-3" aria-hidden="true" />
              <span>Vector SVG 25%–250%</span>
            </span>
          </div>
        )}
      </div>
    );
  }
);

PedigreeVectorCanvas.displayName = 'PedigreeVectorCanvas';
