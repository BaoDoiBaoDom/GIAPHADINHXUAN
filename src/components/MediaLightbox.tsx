import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Images,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  UserCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaItem, MediaVisibility, Member } from '../types/genealogy';
import { getMemberById, normalizeVietnamese } from '../utils/genealogy';
import {
  canUseAsProfileImage,
  detectDocumentFormat,
  formatDocCategoryLabel,
  getDocumentPreviewUrl,
  getMediaHighResUrl,
  getMediaThumbnailUrl,
  isDocumentMedia,
  isVideoMedia,
  parseFaceTags,
  parseVideoPlayback,
  serializeFaceTags,
  type FaceTagPin,
} from '../utils/phase3Tools';
import {
  LIGHTBOX_MAX_SCALE,
  LIGHTBOX_MIN_SCALE,
  clampLightboxPan,
  clampLightboxScale,
  computeFocusFacePan,
  downloadMediaFile,
} from '../utils/mediaTools';
import { sanitizeExternalUrl } from '../utils/validation';

const VISIBILITY_LABELS: Record<MediaVisibility, string> = {
  public: 'Công khai',
  members: 'Gia đình (5 đời)',
  private: 'Riêng tư',
};

export interface MediaLightboxProps {
  items: MediaItem[];
  activeId: string;
  members: Member[];
  r2PublicBaseUrl?: string;
  initialSlideshow?: boolean;
  canEditItem: (item: MediaItem) => boolean;
  /** Default member ID used when clicking "Đặt ảnh đại diện / bìa" (if omitted, uses item.memberId) */
  targetPhotoMemberId?: string;
  onChangeActiveId: (id: string) => void;
  onClose: () => void;
  onSelectProfile: (memberId: string) => void;
  onSaveMedia: (item: MediaItem) => Promise<void>;
  onEditItem?: (item: MediaItem) => void;
  onSetMemberPhoto?: (
    memberId: string,
    target: 'avatar' | 'familyCover',
    photoUrl: string
  ) => Promise<void>;
  onFeedback?: (msg: string) => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  items,
  activeId,
  members,
  r2PublicBaseUrl,
  initialSlideshow = false,
  canEditItem,
  targetPhotoMemberId,
  onChangeActiveId,
  onClose,
  onSelectProfile,
  onSaveMedia,
  onEditItem,
  onSetMemberPhoto,
  onFeedback,
}) => {
  const lightboxIndex = useMemo(
    () => items.findIndex((x) => x.id === activeId),
    [items, activeId]
  );
  const lightboxItem = lightboxIndex >= 0 ? items[lightboxIndex] : null;

  const lightboxPlayback = useMemo(
    () => (lightboxItem ? parseVideoPlayback(lightboxItem, r2PublicBaseUrl) : null),
    [lightboxItem, r2PublicBaseUrl]
  );
  const lightboxPins = useMemo(
    () => (lightboxItem ? parseFaceTags(lightboxItem.faceTagsJson) : []),
    [lightboxItem]
  );

  const isDoc = lightboxItem ? isDocumentMedia(lightboxItem) : false;
  const isVid = Boolean(lightboxPlayback?.isVideo);
  const isImage = Boolean(lightboxItem && !isDoc && !isVid);
  const canEdit = lightboxItem ? canEditItem(lightboxItem) : false;

  // Viewport transform state (smooth 1x..5x zoom, free pan, 90deg rotation)
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [isAnimatingTransform, setIsAnimatingTransform] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);
  const [focusedPinId, setFocusedPinId] = useState<string | null>(null);

  // Liveshow, Fullscreen, Filmstrip & Face-tagging state
  const [slideshowPlaying, setSlideshowPlaying] = useState(initialSlideshow);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFilmstrip, setShowFilmstrip] = useState(true);
  const [showFaceTags, setShowFaceTags] = useState(true);
  const [pinEditMode, setPinEditMode] = useState(false);
  const [pendingPinCoord, setPendingPinCoord] = useState<{ x: number; y: number } | null>(null);
  const [pinMode, setPinMode] = useState<'member' | 'custom'>('member');
  const [pinMemberSearch, setPinMemberSearch] = useState('');
  const [pinMemberPickId, setPinMemberPickId] = useState('');
  const [pinCustomName, setPinCustomName] = useState('');

  // DOM & Gesture Refs
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const filmstripRef = useRef<HTMLDivElement | null>(null);

  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const panRef = useRef(pan);
  panRef.current = pan;
  const rotationRef = useRef(rotation);
  rotationRef.current = rotation;

  // Multi-pointer tracking (pinch zoom + 1-finger pan + 1-finger swipe + double-tap)
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    distance: number;
    scale: number;
    panX: number;
    panY: number;
    midX: number;
    midY: number;
  } | null>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const swipeOffsetRef = useRef(0);
  const [swipeDragX, setSwipeDragX] = useState(0);

  const getStageAndImageSize = useCallback(() => {
    const stageRect = stageRef.current?.getBoundingClientRect();
    const imgEl = imgRef.current;
    const vw = stageRect?.width || window.innerWidth;
    const vh = stageRect?.height || window.innerHeight;
    // Unscaled rendered dimensions (offsetWidth/offsetHeight are unaffected by CSS transform!)
    const iw = imgEl?.offsetWidth || vw * 0.8;
    const ih = imgEl?.offsetHeight || vh * 0.8;
    const isQuarter = Math.abs(((rotationRef.current % 180) + 180) % 180) === 90;
    return {
      vw,
      vh,
      iw,
      ih,
      effW: isQuarter ? ih : iw,
      effH: isQuarter ? iw : ih,
      stageRect,
    };
  }, []);

  const resetViewport = useCallback((animate = true) => {
    setIsAnimatingTransform(animate);
    setScale(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
    setFocusedPinId(null);
  }, []);

  const applyZoomAtPoint = useCallback(
    (nextScaleRaw: number, clientX?: number, clientY?: number, animate = false) => {
      const nextScale = clampLightboxScale(nextScaleRaw);
      const prevScale = scaleRef.current;
      const { vw, vh, effW, effH, stageRect } = getStageAndImageSize();

      if (nextScale <= 1.01) {
        setIsAnimatingTransform(animate);
        setScale(1);
        setPan({ x: 0, y: 0 });
        setFocusedPinId(null);
        return;
      }

      let nextX = panRef.current.x;
      let nextY = panRef.current.y;

      if (
        stageRect &&
        typeof clientX === 'number' &&
        typeof clientY === 'number' &&
        prevScale > 0
      ) {
        const cx = clientX - (stageRect.left + stageRect.width / 2);
        const cy = clientY - (stageRect.top + stageRect.height / 2);
        const ratio = nextScale / prevScale;
        nextX = cx - (cx - panRef.current.x) * ratio;
        nextY = cy - (cy - panRef.current.y) * ratio;
      } else if (prevScale > 0) {
        const ratio = nextScale / prevScale;
        nextX = panRef.current.x * ratio;
        nextY = panRef.current.y * ratio;
      }

      const clamped = clampLightboxPan(nextX, nextY, nextScale, effW, effH, vw, vh);
      setIsAnimatingTransform(animate);
      setScale(nextScale);
      setPan(clamped);
    },
    [getStageAndImageSize]
  );

  const focusOnFacePin = useCallback(
    (pin: FaceTagPin) => {
      const { vw, vh, iw, ih } = getStageAndImageSize();
      const target = computeFocusFacePan(
        pin.x,
        pin.y,
        Math.max(2.6, scaleRef.current),
        iw,
        ih,
        vw,
        vh,
        rotationRef.current
      );
      setSlideshowPlaying(false);
      setShowFaceTags(true);
      setIsAnimatingTransform(true);
      setScale(target.scale);
      setPan({ x: target.x, y: target.y });
      setFocusedPinId(pin.id);
    },
    [getStageAndImageSize]
  );

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (items.length === 0) return;
      const wrapped = ((nextIdx % items.length) + items.length) % items.length;
      onChangeActiveId(items[wrapped].id);
      setPendingPinCoord(null);
      setFocusedPinId(null);
    },
    [items, onChangeActiveId]
  );

  // Reset transform & broken status whenever switching photos
  useEffect(() => {
    setIsAnimatingTransform(false);
    setScale(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
    setImageBroken(false);
    setFocusedPinId(null);
    setSwipeDragX(0);
    activePointersRef.current.clear();
    pinchStartRef.current = null;
    dragStartRef.current = null;

    if (!lightboxItem || items.length <= 1) return;
    // Preload next & previous images cleanly with no-referrer
    const neighbors = [
      items[(lightboxIndex + 1) % items.length],
      items[(lightboxIndex - 1 + items.length) % items.length],
    ];
    for (const nextItem of neighbors) {
      if (nextItem && !isVideoMedia(nextItem) && !isDocumentMedia(nextItem)) {
        const preload = new Image();
        preload.referrerPolicy = 'no-referrer';
        preload.src = getMediaHighResUrl(nextItem, 2400, r2PublicBaseUrl);
      }
    }
  }, [lightboxItem?.id, lightboxIndex, items, r2PublicBaseUrl]);

  // Keep active thumbnail centered in filmstrip
  useEffect(() => {
    if (!showFilmstrip || !filmstripRef.current || lightboxIndex < 0) return;
    const activeBtn = filmstripRef.current.querySelector<HTMLButtonElement>(
      `[data-film-idx="${lightboxIndex}"]`
    );
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [lightboxIndex, showFilmstrip]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  }, []);

  // Liveshow auto-advance every 4.5s (pauses if zoomed or editing pins)
  useEffect(() => {
    if (!slideshowPlaying || !lightboxItem || items.length <= 1) return;
    if (pinEditMode || scale > 1.05) {
      setSlideshowPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      goToIndex(lightboxIndex + 1);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [slideshowPlaying, lightboxItem, lightboxIndex, items.length, pinEditMode, scale, goToIndex]);

  // Non-passive wheel listener for smooth zoom-to-cursor on PC
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !isImage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setSlideshowPlaying(false);
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      applyZoomAtPoint(scaleRef.current * factor, e.clientX, e.clientY, false);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [isImage, applyZoomAtPoint]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
          return;
        }
        if (pendingPinCoord) {
          setPendingPinCoord(null);
          return;
        }
        if (scaleRef.current > 1.05) {
          resetViewport(true);
          return;
        }
        onClose();
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        goToIndex(lightboxIndex + 1);
      } else if (e.key === 'ArrowLeft' && items.length > 1) {
        goToIndex(lightboxIndex - 1);
      } else if (e.key === ' ' && items.length > 1 && !pinEditMode) {
        e.preventDefault();
        setSlideshowPlaying((p) => !p);
      } else if ((e.key === 'f' || e.key === 'F') && !pinEditMode) {
        e.preventDefault();
        toggleFullscreen();
      } else if ((e.key === '+' || e.key === '=') && isImage) {
        e.preventDefault();
        setSlideshowPlaying(false);
        applyZoomAtPoint(scaleRef.current * 1.35, undefined, undefined, true);
      } else if ((e.key === '-' || e.key === '_') && isImage) {
        e.preventDefault();
        applyZoomAtPoint(scaleRef.current / 1.35, undefined, undefined, true);
      } else if (e.key === '0' && isImage) {
        e.preventDefault();
        resetViewport(true);
      } else if ((e.key === 'r' || e.key === 'R') && isImage && !pinEditMode) {
        e.preventDefault();
        setIsAnimatingTransform(true);
        setRotation((r) => (r + 90) % 360);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    lightboxItem,
    lightboxIndex,
    items.length,
    pinEditMode,
    pendingPinCoord,
    isImage,
    goToIndex,
    onClose,
    toggleFullscreen,
    applyZoomAtPoint,
    resetViewport,
  ]);

  // Accurate screen-to-image percentage mapper (works at any zoom scale and 90° rotation!)
  const mapClientPointToImagePercent = useCallback((clientX: number, clientY: number) => {
    const imgEl = imgRef.current;
    if (!imgEl) return null;
    const rect = imgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    // Normalized offset from bounding-box center (-0.5..+0.5)
    const nx = (clientX - (rect.left + rect.width / 2)) / rect.width;
    const ny = (clientY - (rect.top + rect.height / 2)) / rect.height;
    if (Math.abs(nx) > 0.5 || Math.abs(ny) > 0.5) return null;

    const normRot = ((rotationRef.current % 360) + 360) % 360;
    let origXFrac = nx + 0.5;
    let origYFrac = ny + 0.5;
    if (normRot === 90) {
      origXFrac = ny + 0.5;
      origYFrac = 0.5 - nx;
    } else if (normRot === 180) {
      origXFrac = 0.5 - nx;
      origYFrac = 0.5 - ny;
    } else if (normRot === 270) {
      origXFrac = 0.5 - ny;
      origYFrac = nx + 0.5;
    }
    return {
      x: Math.min(97, Math.max(3, Math.round(origXFrac * 1000) / 10)),
      y: Math.min(97, Math.max(3, Math.round(origYFrac * 1000) / 10)),
    };
  }, []);

  // Unified Pointer Events for Pinch-Zoom, Drag-Pan, Swipe, Double-Tap & Face-Pinning
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isImage) return;
    // Don't hijack clicks on buttons inside pins
    if ((e.target as HTMLElement).closest('button')) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      // Begin 2-finger pinch zoom
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchStartRef.current = {
        distance: Math.max(10, dist),
        scale: scaleRef.current,
        panX: panRef.current.x,
        panY: panRef.current.y,
        midX,
        midY,
      };
      dragStartRef.current = null;
      setSlideshowPlaying(false);
      setIsAnimatingTransform(false);
      setIsDragging(true);
      setSwipeDragX(0);
      return;
    }

    if (activePointersRef.current.size === 1) {
      dragStartRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origPanX: panRef.current.x,
        origPanY: panRef.current.y,
        moved: false,
      };
      swipeOffsetRef.current = 0;
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2-finger Pinch-to-Zoom + Pan
    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const curMidX = (pts[0].x + pts[1].x) / 2;
      const curMidY = (pts[0].y + pts[1].y) / 2;
      const start = pinchStartRef.current;
      const nextScale = clampLightboxScale(start.scale * (curDist / start.distance));

      const { vw, vh, effW, effH, stageRect } = getStageAndImageSize();
      if (nextScale <= 1.01) {
        setScale(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const centerX = stageRect ? stageRect.left + stageRect.width / 2 : vw / 2;
      const centerY = stageRect ? stageRect.top + stageRect.height / 2 : vh / 2;
      const relStartX = start.midX - centerX;
      const relStartY = start.midY - centerY;
      const ratio = nextScale / start.scale;
      const rawX = relStartX - (relStartX - start.panX) * ratio + (curMidX - start.midX);
      const rawY = relStartY - (relStartY - start.panY) * ratio + (curMidY - start.midY);
      const clamped = clampLightboxPan(rawX, rawY, nextScale, effW, effH, vw, vh);
      setScale(nextScale);
      setPan(clamped);
      return;
    }

    // 1-finger Drag-to-Pan (when zoomed) OR Horizontal Swipe (when 1x on touch)
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      setIsAnimatingTransform(false);
      setIsDragging(true);
    }
    if (!drag.moved) return;

    if (scaleRef.current > 1.02) {
      const { vw, vh, effW, effH } = getStageAndImageSize();
      const clamped = clampLightboxPan(
        drag.origPanX + dx,
        drag.origPanY + dy,
        scaleRef.current,
        effW,
        effH,
        vw,
        vh
      );
      setPan(clamped);
    } else if (!pinEditMode && items.length > 1 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      swipeOffsetRef.current = dx;
      setSwipeDragX(Math.max(-140, Math.min(140, dx * 0.65)));
    }
  };

  const handleStagePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasTwoFinger = activePointersRef.current.size >= 2;
    activePointersRef.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    }

    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    const drag = dragStartRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      dragStartRef.current = null;
      setIsDragging(false);

      // Handle horizontal swipe navigation at 1x
      if (Math.abs(swipeOffsetRef.current) >= 64 && scaleRef.current <= 1.02 && !pinEditMode) {
        const dir = swipeOffsetRef.current < 0 ? 1 : -1;
        swipeOffsetRef.current = 0;
        setSwipeDragX(0);
        setSlideshowPlaying(false);
        goToIndex(lightboxIndex + dir);
        return;
      }
      swipeOffsetRef.current = 0;
      setSwipeDragX(0);

      // Clean click/tap (not dragged, not pinch)
      if (!drag.moved && !wasTwoFinger && e.type === 'pointerup') {
        if (pinEditMode && lightboxItem && !isVid && !isDoc) {
          const coord = mapClientPointToImagePercent(e.clientX, e.clientY);
          if (coord) {
            setPendingPinCoord(coord);
            setPinMemberSearch('');
            setPinCustomName('');
            if (!pinMemberPickId && members[0]) setPinMemberPickId(members[0].id);
          }
          return;
        }

        // Double-tap / double-click zoom-at-point (2.6x <-> 1x)
        const now = Date.now();
        const prev = lastTapRef.current;
        if (
          prev &&
          now - prev.time < 320 &&
          Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 36
        ) {
          lastTapRef.current = null;
          setSlideshowPlaying(false);
          if (scaleRef.current > 1.2) {
            resetViewport(true);
          } else {
            applyZoomAtPoint(2.6, e.clientX, e.clientY, true);
          }
        } else {
          lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        }
      }
    } else if (activePointersRef.current.size === 0) {
      setIsDragging(false);
    }
  };

  const pinMemberSuggestions = useMemo(() => {
    const q = normalizeVietnamese(pinMemberSearch.trim());
    const active = members.filter((m) => !m.isDeleted);
    const list = q
      ? active.filter((m) =>
          normalizeVietnamese(`${m.fullName} ${m.id} doi ${m.generation}`).includes(q)
        )
      : active;
    return list.slice(0, 24);
  }, [members, pinMemberSearch]);

  const handleConfirmAddPin = async () => {
    if (!lightboxItem || !pendingPinCoord) return;
    if (pinMode === 'custom') {
      const cleanName = pinCustomName.trim();
      if (!cleanName) return;
      const customId = `NAME_${Date.now().toString(36)}`;
      const nextPins: FaceTagPin[] = [
        ...parseFaceTags(lightboxItem.faceTagsJson),
        { id: customId, name: cleanName, x: pendingPinCoord.x, y: pendingPinCoord.y },
      ];
      await onSaveMedia({
        ...lightboxItem,
        faceTagsJson: serializeFaceTags(nextPins),
      });
      setPendingPinCoord(null);
      setPinCustomName('');
      onFeedback?.(`Đã gắn tên "${cleanName}" lên ảnh.`);
      return;
    }

    const picked = getMemberById(members, pinMemberPickId);
    if (!picked) return;
    const existing = parseFaceTags(lightboxItem.faceTagsJson).filter((p) => p.id !== picked.id);
    const nextPins: FaceTagPin[] = [
      ...existing,
      { id: picked.id, name: picked.fullName, x: pendingPinCoord.x, y: pendingPinCoord.y },
    ];
    const nextTagged = lightboxItem.taggedMemberIds.includes(picked.id)
      ? lightboxItem.taggedMemberIds
      : [...lightboxItem.taggedMemberIds, picked.id];
    await onSaveMedia({
      ...lightboxItem,
      taggedMemberIds: nextTagged,
      faceTagsJson: serializeFaceTags(nextPins),
    });
    setPendingPinCoord(null);
    onFeedback?.(`Đã ghim nhãn "${picked.fullName}" lên ảnh.`);
  };

  const handleRemovePin = async (pinId: string) => {
    if (!lightboxItem) return;
    const nextPins = parseFaceTags(lightboxItem.faceTagsJson).filter((p) => p.id !== pinId);
    // Sync taggedMemberIds: if the removed pin was a member ID (not custom NAME_...), also untag
    const isCustomPin = pinId.startsWith('NAME_');
    const nextTagged = isCustomPin
      ? lightboxItem.taggedMemberIds
      : lightboxItem.taggedMemberIds.filter((mid) => mid !== pinId);
    await onSaveMedia({
      ...lightboxItem,
      taggedMemberIds: nextTagged,
      faceTagsJson: serializeFaceTags(nextPins),
    });
    if (focusedPinId === pinId) setFocusedPinId(null);
    onFeedback?.('Đã gỡ ghim nhãn trên ảnh.');
  };

  if (!lightboxItem || !lightboxPlayback) return null;

  // Automatically boost Google Drive image resolution to 3200px when zooming deep (>1.5x)
  const imageSrc = getMediaHighResUrl(
    lightboxItem,
    scale > 1.5 ? 3200 : 2400,
    r2PublicBaseUrl
  );
  const photoTargetId = targetPhotoMemberId || lightboxItem.memberId;
  const pinByMemberId = new Map(lightboxPins.map((p) => [p.id, p]));

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={lightboxItem.title}
      className="fixed inset-0 z-70 bg-stone-950/97 flex flex-col overflow-hidden select-none"
    >
      {/* Top Toolbar */}
      <div className="pt-safe px-3 sm:px-5 py-2.5 bg-black/80 backdrop-blur-md border-b border-white/10 text-white flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-stone-300 tabular-nums truncate">
            {lightboxIndex + 1} / {items.length}
            {isDoc
              ? ` · ${formatDocCategoryLabel(lightboxItem.docCategory)}`
              : isVid
                ? ` · Video (${lightboxPlayback.badgeLabel})`
                : ' · Ảnh tư liệu HD'}
            {lightboxItem.yearTaken ? ` · Năm ${lightboxItem.yearTaken}` : ''}
            {slideshowPlaying ? ' · Đang trình chiếu Liveshow' : ''}
          </p>
          <h3 className="font-serif text-sm sm:text-base font-semibold text-white truncate">
            {lightboxItem.title}
          </h3>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setPinEditMode(false);
                resetViewport(false);
                setSlideshowPlaying((p) => !p);
              }}
              title={slideshowPlaying ? 'Dừng Liveshow (Phím Space)' : 'Trình chiếu Liveshow (Phím Space)'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                slideshowPlaying
                  ? 'bg-emerald-700 text-white hover:bg-emerald-600'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              {slideshowPlaying ? (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {slideshowPlaying ? 'Dừng' : 'Liveshow'}
              </span>
            </button>
          )}

          {isImage && lightboxPins.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFaceTags((prev) => !prev)}
              title={showFaceTags ? 'Ẩn tên trên ảnh' : 'Hiện tên trên ảnh'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
            >
              {showFaceTags ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden md:inline">
                {showFaceTags ? `Ẩn tên (${lightboxPins.length})` : `Hiện tên (${lightboxPins.length})`}
              </span>
            </button>
          )}

          {canEdit && isImage && (
            <button
              type="button"
              onClick={() => {
                setSlideshowPlaying(false);
                setPinEditMode((prev) => !prev);
                setPendingPinCoord(null);
              }}
              title="Bật chế độ chạm khuôn mặt để gắn tên (vẫn phóng to/kéo được)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                pinEditMode
                  ? 'bg-amber-600 text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{pinEditMode ? 'Xong gắn người' : 'Gắn người'}</span>
            </button>
          )}

          {items.length > 1 && !slideshowPlaying && (
            <button
              type="button"
              onClick={() => setShowFilmstrip((p) => !p)}
              title={showFilmstrip ? 'Ẩn dải ảnh thu nhỏ' : 'Hiện dải ảnh thu nhỏ'}
              aria-label={showFilmstrip ? 'Ẩn dải ảnh thu nhỏ' : 'Hiện dải ảnh thu nhỏ'}
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                showFilmstrip ? 'bg-white/20 text-white' : 'bg-white/10 hover:bg-white/20 text-stone-300'
              }`}
            >
              <Images className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Thoát toàn màn hình (F)' : 'Xem toàn màn hình (F)'}
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              void downloadMediaFile(lightboxItem, r2PublicBaseUrl).then((res) =>
                onFeedback?.(res.message)
              );
            }}
            aria-label="Tải tư liệu về máy"
            title="Tải ảnh gốc về máy"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Tải về</span>
          </button>

          {canEdit && onEditItem && (
            <button
              type="button"
              onClick={() => {
                setSlideshowPlaying(false);
                onEditItem(lightboxItem);
              }}
              aria-label="Sửa tư liệu này"
              title="Sửa thông tin tư liệu"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Sửa</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement) {
                void document.exitFullscreen().catch(() => {});
              }
              onClose();
            }}
            aria-label="Đóng xem phóng to"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Theater Stage */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUpOrCancel}
        onPointerCancel={handleStagePointerUpOrCancel}
        className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-black ${
          isImage ? 'touch-none' : ''
        }`}
      >
        {/* Previous / Next Navigation Arrows */}
        {items.length > 1 && scale <= 1.05 && (
          <>
            <button
              type="button"
              aria-label="Tư liệu trước"
              onClick={(e) => {
                e.stopPropagation();
                goToIndex(lightboxIndex - 1);
              }}
              className="absolute left-2 sm:left-4 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
            <button
              type="button"
              aria-label="Tư liệu tiếp theo"
              onClick={(e) => {
                e.stopPropagation();
                goToIndex(lightboxIndex + 1);
              }}
              className="absolute right-2 sm:right-4 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </>
        )}

        {/* Interactive Floating Zoom & Rotation Controls (Images Only) */}
        {isImage && !slideshowPlaying && !imageBroken && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1 rounded-xl bg-black/75 backdrop-blur-md border border-white/15 text-white shadow-xl"
          >
            <button
              type="button"
              disabled={scale <= LIGHTBOX_MIN_SCALE + 0.01}
              onClick={() => applyZoomAtPoint(scale / 1.35, undefined, undefined, true)}
              title="Thu nhỏ (-)"
              aria-label="Thu nhỏ ảnh"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (scale > 1.05 || rotation !== 0) {
                  resetViewport(true);
                } else {
                  applyZoomAtPoint(2.2, undefined, undefined, true);
                }
              }}
              title="Chạm để phóng 2.2× hoặc đặt lại 100% (Phím 0)"
              className="min-w-[54px] h-8 px-2 rounded-lg hover:bg-white/15 text-xs font-mono font-semibold tabular-nums cursor-pointer"
            >
              {Math.round(scale * 100)}%
            </button>

            <button
              type="button"
              disabled={scale >= LIGHTBOX_MAX_SCALE - 0.01}
              onClick={() => {
                setSlideshowPlaying(false);
                applyZoomAtPoint(scale * 1.35, undefined, undefined, true);
              }}
              title="Phóng to (+)"
              aria-label="Phóng to ảnh"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <span className="w-px h-4 bg-white/15 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={() => {
                setIsAnimatingTransform(true);
                setRotation((r) => (r + 90) % 360);
              }}
              title="Xoay ảnh 90° (Phím R)"
              aria-label="Xoay ảnh 90 độ"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            {(scale > 1.05 || rotation !== 0) && (
              <button
                type="button"
                onClick={() => resetViewport(true)}
                title="Đặt lại vừa khung (Phím 0)"
                aria-label="Đặt lại góc nhìn"
                className="inline-flex items-center gap-1 h-8 px-2 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-[11px] font-medium cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span className="hidden sm:inline">Vừa khung</span>
              </button>
            )}
          </div>
        )}

        {/* Stage Content */}
        {isDoc ? (
          (() => {
            const previewEmbed = getDocumentPreviewUrl(lightboxItem.url);
            const safeDocUrl = sanitizeExternalUrl(lightboxItem.url);
            if (previewEmbed) {
              return (
                <iframe
                  src={previewEmbed}
                  title={lightboxItem.title}
                  className="w-full h-full max-w-5xl border-0 bg-white"
                />
              );
            }
            return (
              <div className="p-8 text-center text-white space-y-3 max-w-md">
                <FileText className="w-10 h-10 text-amber-300 mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium">
                  {formatDocCategoryLabel(lightboxItem.docCategory)} ·{' '}
                  {lightboxItem.fileFormat || detectDocumentFormat(lightboxItem.url)}
                </p>
                {safeDocUrl && (
                  <a
                    href={safeDocUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mở tài liệu gốc</span>
                  </a>
                )}
              </div>
            );
          })()
        ) : isVid ? (
          lightboxPlayback.kind === 'youtube' || lightboxPlayback.kind === 'drive' ? (
            <iframe
              src={lightboxPlayback.embedUrl}
              title={lightboxItem.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              className="w-full h-full max-w-6xl max-h-[82vh] aspect-video border-0"
            />
          ) : lightboxPlayback.kind === 'html5' && lightboxPlayback.directUrl ? (
            <video
              src={lightboxPlayback.directUrl}
              poster={lightboxItem.thumbUrl}
              controls
              className="max-h-full max-w-full"
            />
          ) : (
            <div className="p-8 text-center text-white space-y-3 max-w-md">
              <Film className="w-10 h-10 text-amber-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium">Mở video tại nguồn gốc bên ngoài.</p>
              {lightboxPlayback.watchUrl.startsWith('http') && (
                <a
                  href={lightboxPlayback.watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-800 hover:bg-amber-700 text-white text-xs font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mở nguồn Video</span>
                </a>
              )}
            </div>
          )
        ) : imageBroken ? (
          <div className="p-8 text-center text-stone-200 space-y-3 max-w-md">
            <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-white">Không thể tải hình ảnh này</p>
            <p className="text-xs text-stone-400 leading-relaxed">
              Liên kết ảnh gốc có thể đã thay đổi quyền truy cập hoặc tên miền lưu trữ R2 chưa mở công khai.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {canEdit && onEditItem && (
                <button
                  type="button"
                  onClick={() => onEditItem(lightboxItem)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Sửa / Thay ảnh
                </button>
              )}
              {sanitizeExternalUrl(imageSrc) && (
                <a
                  href={sanitizeExternalUrl(imageSrc)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mở link gốc</span>
                </a>
              )}
            </div>
          </div>
        ) : (
          <div
            style={{
              transform: `translate3d(${pan.x + swipeDragX}px, ${pan.y}px, 0) scale(${scale}) rotate(${rotation}deg)`,
              transition: isAnimatingTransform
                ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'none',
            }}
            className={`relative inline-flex items-center justify-center will-change-transform ${
              pinEditMode
                ? 'cursor-crosshair'
                : scale > 1.02
                  ? isDragging
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : 'cursor-zoom-in'
            }`}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt={lightboxItem.title}
              draggable={false}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImageBroken(true)}
              className="max-w-[96vw] sm:max-w-[92vw] max-h-[calc(100dvh-13rem)] sm:max-h-[calc(100dvh-12rem)] w-auto h-auto object-contain pointer-events-none select-none"
              style={
                slideshowPlaying
                  ? { maxHeight: 'calc(100dvh - 6.5rem)' }
                  : undefined
              }
            />

            {/* Face-Tag Pin Overlays (counter-scaled & counter-rotated so text stays crisp at 4x!) */}
            {showFaceTags &&
              lightboxPins.map((pin) => {
                const matchedMember = getMemberById(members, pin.id);
                const resolvedName = matchedMember?.fullName ?? pin.name;
                const isFocused = focusedPinId === pin.id;
                const counterScale = Math.min(1, Math.max(0.22, 1 / scale));
                return (
                  <div
                    key={pin.id}
                    style={{
                      left: `${pin.x}%`,
                      top: `${pin.y}%`,
                      transform: `translate(-50%, -50%) rotate(${-rotation}deg) scale(${counterScale})`,
                    }}
                    className="absolute z-10 pointer-events-auto"
                  >
                    {isFocused && (
                      <span
                        aria-hidden="true"
                        className="absolute -inset-4 rounded-full border-2 border-amber-300/90 bg-amber-300/10 pointer-events-none"
                      />
                    )}
                    <div
                      className={`flex items-center gap-1 px-2 py-0.5 rounded border text-white text-[11px] font-medium whitespace-nowrap shadow-lg ${
                        isFocused
                          ? 'bg-emerald-950/95 border-amber-300 ring-2 ring-amber-300/40'
                          : 'bg-stone-950/85 border-amber-300/70'
                      }`}
                    >
                      {matchedMember ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (document.fullscreenElement) {
                              void document.exitFullscreen().catch(() => {});
                            }
                            onClose();
                            onSelectProfile(matchedMember.id);
                          }}
                          className="hover:underline cursor-pointer"
                        >
                          {resolvedName}
                        </button>
                      ) : (
                        <span>{resolvedName}</span>
                      )}
                      {pinEditMode && (
                        <button
                          type="button"
                          aria-label={`Gỡ nhãn ${resolvedName}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRemovePin(pin.id);
                          }}
                          className="text-red-300 hover:text-red-200 ml-0.5 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

            {pendingPinCoord && (
              <div
                style={{
                  left: `${pendingPinCoord.x}%`,
                  top: `${pendingPinCoord.y}%`,
                  transform: `translate(-50%, -50%) scale(${Math.min(1, 1 / scale)})`,
                }}
                className="absolute z-20 w-4 h-4 rounded-full bg-amber-400 border-2 border-white shadow-lg pointer-events-none"
              />
            )}
          </div>
        )}

        {/* Minimal floating caption during Liveshow */}
        {slideshowPlaying && (lightboxItem.caption || lightboxItem.taggedMemberIds.length > 0) && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[90vw] sm:max-w-2xl px-4 py-2 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-center text-xs text-stone-100">
            <p className="truncate">
              {lightboxItem.caption ||
                lightboxItem.taggedMemberIds
                  .map((mid) => getMemberById(members, mid)?.fullName)
                  .filter(Boolean)
                  .join(' · ')}
            </p>
          </div>
        )}
      </div>

      {/* Face-Tag Picker Bar (usable even while zoomed in!) */}
      {canEdit && pinEditMode && isImage && (
        <div className="px-4 sm:px-5 py-2.5 bg-amber-50 border-t border-amber-200 space-y-2 text-xs shrink-0 select-text">
          {pendingPinCoord ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-amber-950">
                  Vị trí ({pendingPinCoord.x}%, {pendingPinCoord.y}%) — Gắn nhãn:
                </span>
                <div className="inline-flex rounded-lg border border-amber-300 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setPinMode('member')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                      pinMode === 'member' ? 'bg-emerald-900 text-white' : 'text-stone-700'
                    }`}
                  >
                    Người trong gia phả
                  </button>
                  <button
                    type="button"
                    onClick={() => setPinMode('custom')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                      pinMode === 'custom' ? 'bg-emerald-900 text-white' : 'text-stone-700'
                    }`}
                  >
                    Gắn tên tự do
                  </button>
                </div>
              </div>

              {pinMode === 'member' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={pinMemberSearch}
                    onChange={(e) => {
                      setPinMemberSearch(e.target.value);
                      const q = normalizeVietnamese(e.target.value.trim());
                      const first = members.find(
                        (m) =>
                          !m.isDeleted &&
                          normalizeVietnamese(`${m.fullName} ${m.id}`).includes(q)
                      );
                      if (first) setPinMemberPickId(first.id);
                    }}
                    placeholder="Gõ tên để lọc nhanh..."
                    className="min-h-[34px] w-44 px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  />
                  <select
                    aria-label="Chọn thành viên cần ghim nhãn"
                    value={pinMemberPickId}
                    onChange={(e) => setPinMemberPickId(e.target.value)}
                    className="min-h-[34px] flex-1 min-w-[180px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  >
                    {pinMemberSuggestions.map((m) => (
                      <option key={m.id} value={m.id}>
                        Đời {m.generation} · {m.fullName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleConfirmAddPin()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Lưu ghim</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={pinCustomName}
                    onChange={(e) => setPinCustomName(e.target.value)}
                    placeholder="Nhập tên người (VD: Bác Hai hàng xóm, Bạn đồng niên...)"
                    className="min-h-[34px] flex-1 min-w-[220px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => void handleConfirmAddPin()}
                    disabled={!pinCustomName.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Gắn tên</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <span className="text-amber-950">
              Bạn có thể phóng to &amp; kéo ảnh rồi chạm trực tiếp vào khuôn mặt để gắn người trong gia phả hoặc gắn tên tự do.
            </span>
          )}
        </div>
      )}

      {/* Filmstrip Thumbnail Strip */}
      {!slideshowPlaying && !pinEditMode && showFilmstrip && items.length > 1 && (
        <div
          ref={filmstripRef}
          className="px-3 sm:px-5 py-1.5 bg-black/85 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
        >
          {items.map((it, idx) => {
            const active = idx === lightboxIndex;
            const thumb = getMediaThumbnailUrl(it, r2PublicBaseUrl);
            const itDoc = isDocumentMedia(it);
            const itVid = isVideoMedia(it);
            return (
              <button
                key={it.id}
                type="button"
                data-film-idx={idx}
                onClick={() => goToIndex(idx)}
                title={it.title}
                aria-label={`Xem ${it.title}`}
                className={`relative w-12 h-9 sm:w-14 sm:h-10 rounded-md overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                  active
                    ? 'border-amber-400 opacity-100 scale-105'
                    : 'border-transparent opacity-55 hover:opacity-90'
                }`}
              >
                {itDoc ? (
                  <div className="w-full h-full bg-[#FAF6ED] text-amber-900 flex items-center justify-center">
                    <FileText className="w-4 h-4" aria-hidden="true" />
                  </div>
                ) : thumb ? (
                  <img
                    src={thumb}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-stone-800 text-amber-300 flex items-center justify-center">
                    <Film className="w-4 h-4" aria-hidden="true" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Footer Metadata, Focus-to-Face Chips & Profile Photo Actions */}
      {!slideshowPlaying && (
        <div className="px-4 sm:px-6 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] bg-black/85 backdrop-blur-md border-t border-white/10 text-stone-200 space-y-2 max-h-[24vh] overflow-y-auto shrink-0 select-text">
          {lightboxItem.caption && (
            <p className="text-xs sm:text-sm text-stone-100 leading-relaxed">
              {lightboxItem.caption}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-300">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Quyền xem:{' '}
                <strong className="text-white">
                  {VISIBILITY_LABELS[lightboxItem.visibility ?? 'public']}
                </strong>
              </span>
              {lightboxItem.memberId && getMemberById(members, lightboxItem.memberId) && (
                <span>
                  Của:{' '}
                  <button
                    type="button"
                    onClick={() => {
                      if (document.fullscreenElement) {
                        void document.exitFullscreen().catch(() => {});
                      }
                      onClose();
                      onSelectProfile(lightboxItem.memberId!);
                    }}
                    className="font-semibold text-emerald-300 hover:underline cursor-pointer"
                  >
                    {getMemberById(members, lightboxItem.memberId)?.fullName}
                  </button>
                </span>
              )}
              {(isVid || isDoc) && sanitizeExternalUrl(lightboxItem.url) && (
                <a
                  href={sanitizeExternalUrl(lightboxItem.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-300 font-medium hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isDoc ? 'Mở tài liệu gốc' : 'Mở liên kết gốc'}</span>
                </a>
              )}
            </div>

            {canEdit && onSetMemberPhoto && canUseAsProfileImage(lightboxItem) && photoTargetId && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await onSetMemberPhoto(photoTargetId, 'avatar', lightboxItem.url);
                    onFeedback?.('Đã đặt ảnh này làm Ảnh đại diện hồ sơ.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                  <span>Đặt ảnh đại diện</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onSetMemberPhoto(photoTargetId, 'familyCover', lightboxItem.url);
                    onFeedback?.('Đã ghim ảnh này làm Ảnh bìa gia đình.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>Đặt ảnh bìa gia đình</span>
                </button>
              </div>
            )}
          </div>

          {/* Tagged Members + Focus-to-Face Controls */}
          {(lightboxItem.taggedMemberIds.length > 0 || lightboxPins.length > 0) && (
            <div className="pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-stone-400">Người trong ảnh:</span>
              {lightboxItem.taggedMemberIds.map((mid) => {
                const m = getMemberById(members, mid);
                if (!m) return null;
                const pin = pinByMemberId.get(mid);
                const isFocused = Boolean(pin && focusedPinId === pin.id);
                return (
                  <span
                    key={mid}
                    className={`inline-flex items-center rounded overflow-hidden border ${
                      isFocused
                        ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                        : 'border-emerald-400/25 bg-emerald-400/15 text-emerald-100'
                    }`}
                  >
                    {isImage && pin && (
                      <button
                        type="button"
                        onClick={() => focusOnFacePin(pin)}
                        title={`Phóng to tới khuôn mặt ${m.fullName}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 hover:bg-white/15 font-medium cursor-pointer"
                      >
                        <Crosshair className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                        <span>{m.fullName}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (document.fullscreenElement) {
                          void document.exitFullscreen().catch(() => {});
                        }
                        onClose();
                        onSelectProfile(m.id);
                      }}
                      title={`Mở hồ sơ ${m.fullName}`}
                      className={`px-1.5 py-0.5 hover:bg-white/15 cursor-pointer ${
                        isImage && pin
                          ? 'border-l border-white/15 text-[10px] text-emerald-200'
                          : 'px-2 font-medium'
                      }`}
                    >
                      {isImage && pin ? 'Hồ sơ' : m.fullName}
                    </button>
                  </span>
                );
              })}

              {/* Custom (non-member) face pins also support Focus-to-Face */}
              {lightboxPins
                .filter((p) => !lightboxItem.taggedMemberIds.includes(p.id))
                .map((pin) => {
                  const isFocused = focusedPinId === pin.id;
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={() => isImage && focusOnFacePin(pin)}
                      title={`Phóng to tới khuôn mặt ${pin.name}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs cursor-pointer ${
                        isFocused
                          ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                          : 'border-white/15 bg-white/10 text-stone-200 hover:bg-white/20'
                      }`}
                    >
                      <Crosshair className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                      <span>{pin.name}</span>
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
