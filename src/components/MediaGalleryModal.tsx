import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCheck,
  UserRound,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  Album,
  MediaItem,
  MediaVisibility,
  Member,
  UserRoleTier,
} from '../types/genealogy';
import { getMemberById, normalizeVietnamese } from '../utils/genealogy';
import {
  canUseAsProfileImage,
  detectDocumentFormat,
  formatDocCategoryLabel,
  formatVideoDuration,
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
  downloadMediaFile,
  isAvatarMediaItem,
  planAlbumDeduplication,
  planMediaDeduplication,
  planPrivatizeAvatarMedia,
  type MediaStorageConfig,
} from '../utils/mediaTools';
import { canViewMediaItem } from '../utils/rbacTools';
import { formatRoleTierLabel } from '../utils/syncEngine';
import { sanitizeExternalUrl } from '../utils/validation';
import { MediaCardActionMenu } from './MediaCardActionMenu';
import { MediaUploadModal } from './MediaUploadModal';

interface MediaGalleryModalProps {
  albums: Album[];
  media: MediaItem[];
  members: Member[];
  initialMemberId?: string;
  canManage: boolean;
  roleTier?: UserRoleTier;
  isSignedIn?: boolean;
  verifiedMemberId?: string;
  fiveGenScopeIds?: ReadonlySet<string>;
  storageConfig?: MediaStorageConfig;
  asPage?: boolean;
  onClose?: () => void;
  onSelectProfile: (memberId: string) => void;
  onSaveAlbum?: (album: Album) => Promise<void>;
  onDeleteAlbum?: (albumId: string) => Promise<void>;
  onSaveMedia: (item: MediaItem) => Promise<void>;
  onBatchUpdateMedia?: (items: MediaItem[]) => Promise<void>;
  onBatchDeleteMedia?: (mediaIds: string[]) => Promise<void>;
  onDeleteMedia?: (mediaId: string) => Promise<void>;
  onSaveSetting?: (key: string, value: string, description?: string) => Promise<void>;
  onSetMemberPhoto?: (
    memberId: string,
    target: 'avatar' | 'familyCover',
    photoUrl: string
  ) => Promise<void>;
  onDeduplicateAlbums?: () => Promise<{ removedAlbums: number; remappedMedia: number }>;
  onDeduplicateMedia?: () => Promise<{ removedDuplicates: number; mergedGroups: number }>;
  onPrivatizeAvatars?: () => Promise<{ privatizedMedia: number; privatizedAlbums: number }>;
}

type MediaCategoryFilter =
  | 'all'
  | 'image'
  | 'video'
  | 'document'
  | 'GiaDinh'
  | 'CaNhan'
  | 'SuKien'
  | 'DaiDien';

const VISIBILITY_LABELS: Record<MediaVisibility, string> = {
  public: 'Công khai',
  members: 'Gia đình (5 đời)',
  private: 'Riêng tư',
};

export const MediaGalleryModal: React.FC<MediaGalleryModalProps> = ({
  albums,
  media,
  members,
  initialMemberId,
  canManage,
  roleTier,
  isSignedIn,
  verifiedMemberId,
  fiveGenScopeIds,
  storageConfig,
  asPage = false,
  onClose = () => {},
  onSelectProfile,
  onSaveMedia,
  onBatchUpdateMedia,
  onBatchDeleteMedia,
  onDeleteMedia,
  onSaveSetting,
  onSetMemberPhoto,
  onDeduplicateAlbums,
  onDeduplicateMedia,
  onPrivatizeAvatars,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<MediaCategoryFilter>('all');
  const [memberFilterId, setMemberFilterId] = useState<string>(initialMemberId ?? 'all');
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [optimizingBusy, setOptimizingBusy] = useState<'dedup' | 'dedupMedia' | 'privatize' | null>(null);

  // Lightbox, Slideshow (Liveshow) & Face-Tagging state
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [slideshowPlaying, setSlideshowPlaying] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  const [showFaceTags, setShowFaceTags] = useState(true);
  const [pinEditMode, setPinEditMode] = useState(false);
  const [pendingPinCoord, setPendingPinCoord] = useState<{ x: number; y: number } | null>(null);
  const [pinMode, setPinMode] = useState<'member' | 'custom'>('member');
  const [pinMemberSearch, setPinMemberSearch] = useState('');
  const [pinMemberPickId, setPinMemberPickId] = useState<string>('');
  const [pinCustomName, setPinCustomName] = useState('');

  // Add/Edit 2-step Modal & compact mobile controls
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editingMedia, setEditingMedia] = useState<MediaItem | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  // Bulk Selection Mode (Manager / Admin)
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTargetVisibility, setBulkTargetVisibility] = useState<MediaVisibility>('public');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  const effectiveRoleTier: UserRoleTier = roleTier ?? (canManage ? 'admin' : 'guest');
  const effectiveSignedIn = isSignedIn ?? canManage;
  const canUploadOwnMedia =
    canManage || (effectiveRoleTier === 'verified_member' && Boolean(verifiedMemberId));

  const albumDedupPlan = useMemo(
    () => planAlbumDeduplication(albums, media),
    [albums, media]
  );

  const mediaDedupPlan = useMemo(
    () => planMediaDeduplication(media, members, albums, storageConfig?.r2PublicBaseUrl),
    [media, members, albums, storageConfig?.r2PublicBaseUrl]
  );

  const avatarPrivatizePlan = useMemo(
    () => planPrivatizeAvatarMedia(media, members, albums),
    [media, members, albums]
  );

  const activeMediaList = useMemo(
    () =>
      media.filter((item) => {
        if (item.isDeleted) return false;
        return canViewMediaItem({
          visibility: item.visibility,
          itemMemberId: item.memberId,
          itemTaggedMemberIds: item.taggedMemberIds,
          roleTier: effectiveRoleTier,
          isSignedIn: effectiveSignedIn,
          verifiedMemberId,
          fiveGenScopeIds,
        });
      }),
    [media, effectiveRoleTier, effectiveSignedIn, verifiedMemberId, fiveGenScopeIds]
  );

  const avatarVisibleCount = useMemo(
    () => activeMediaList.filter((item) => isAvatarMediaItem(item, members, albums)).length,
    [activeMediaList, members, albums]
  );

  useEffect(() => {
    setVisibleLimit(24);
  }, [categoryFilter, memberFilterId, search]);

  const visibleMedia = useMemo(() => {
    const q = normalizeVietnamese(search);
    return activeMediaList
      .filter((item) => {
        const video = isVideoMedia(item);
        const doc = isDocumentMedia(item);
        const isAvatar = isAvatarMediaItem(item, members, albums);

        if (categoryFilter === 'DaiDien') {
          if (!isAvatar) return false;
        } else if (
          isAvatar &&
          item.visibility === 'private' &&
          memberFilterId === 'all' &&
          !q
        ) {
          return false;
        }

        if (categoryFilter === 'image' && (video || doc)) return false;
        if (categoryFilter === 'video' && !video) return false;
        if (categoryFilter === 'document' && !doc) return false;
        if (
          (categoryFilter === 'GiaDinh' ||
            categoryFilter === 'CaNhan' ||
            categoryFilter === 'SuKien') &&
          (video || doc || item.photoType !== categoryFilter)
        ) {
          return false;
        }
        if (
          memberFilterId !== 'all' &&
          item.memberId !== memberFilterId &&
          !item.taggedMemberIds.includes(memberFilterId)
        ) {
          return false;
        }
        if (!q) return true;
        const ownerName = item.memberId ? getMemberById(members, item.memberId)?.fullName ?? '' : '';
        const taggedNames = item.taggedMemberIds
          .map((id) => getMemberById(members, id)?.fullName ?? '')
          .join(' ');
        const playback = parseVideoPlayback(item);
        const docLabel = doc ? formatDocCategoryLabel(item.docCategory) : '';
        const hay = normalizeVietnamese(
          `${item.title} ${item.caption ?? ''} ${item.yearTaken ?? ''} ${ownerName} ${taggedNames} ${playback.badgeLabel} ${docLabel} ${item.fileFormat ?? ''}`
        );
        return hay.includes(q);
      })
      .sort((a, b) => (a.order ?? 1) - (b.order ?? 1));
  }, [activeMediaList, categoryFilter, memberFilterId, search, members, albums]);

  const paginatedMedia = useMemo(
    () => visibleMedia.slice(0, visibleLimit),
    [visibleMedia, visibleLimit]
  );

  const lightboxIndex = useMemo(
    () => (lightboxId ? visibleMedia.findIndex((x) => x.id === lightboxId) : -1),
    [lightboxId, visibleMedia]
  );

  const lightboxItem = lightboxIndex >= 0 ? visibleMedia[lightboxIndex] : null;
  const lightboxPlayback = useMemo(
    () => (lightboxItem ? parseVideoPlayback(lightboxItem) : null),
    [lightboxItem]
  );
  const lightboxPins = useMemo(
    () => (lightboxItem ? parseFaceTags(lightboxItem.faceTagsJson) : []),
    [lightboxItem]
  );

  const canEditItem = (item: MediaItem) =>
    canManage || (Boolean(verifiedMemberId) && item.memberId === verifiedMemberId);

  const canEditLightbox = lightboxItem ? canEditItem(lightboxItem) : false;

  const toggleLightboxFullscreen = () => {
    const el = lightboxRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    setLightboxZoomed(false);
    if (!lightboxItem || visibleMedia.length <= 1) return;
    // Preload next image at full high-res for instant crisp Liveshow transitions
    const nextItem = visibleMedia[(lightboxIndex + 1) % visibleMedia.length];
    if (nextItem && !isVideoMedia(nextItem) && !isDocumentMedia(nextItem)) {
      const preload = new Image();
      preload.src = getMediaHighResUrl(nextItem, 2400, storageConfig?.r2PublicBaseUrl);
    }
  }, [lightboxItem, lightboxIndex, visibleMedia, storageConfig?.r2PublicBaseUrl]);

  // Slideshow (Liveshow) auto-advance every 4.5s
  useEffect(() => {
    if (!slideshowPlaying || !lightboxItem || visibleMedia.length <= 1) return;
    if (pinEditMode) {
      setSlideshowPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      const nextIdx = (lightboxIndex + 1) % visibleMedia.length;
      setLightboxId(visibleMedia[nextIdx].id);
      setPendingPinCoord(null);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [slideshowPlaying, lightboxItem, lightboxIndex, visibleMedia, pinEditMode]);

  // Keyboard navigation in Lightbox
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
        setLightboxId(null);
        setSlideshowPlaying(false);
        setLightboxZoomed(false);
        setPinEditMode(false);
        setPendingPinCoord(null);
      } else if (e.key === 'ArrowRight' && visibleMedia.length > 1) {
        const nextIdx = (lightboxIndex + 1) % visibleMedia.length;
        setLightboxId(visibleMedia[nextIdx].id);
        setPendingPinCoord(null);
      } else if (e.key === 'ArrowLeft' && visibleMedia.length > 1) {
        const prevIdx = (lightboxIndex - 1 + visibleMedia.length) % visibleMedia.length;
        setLightboxId(visibleMedia[prevIdx].id);
        setPendingPinCoord(null);
      } else if (e.key === ' ' && visibleMedia.length > 1 && !pinEditMode) {
        e.preventDefault();
        setSlideshowPlaying((p) => !p);
      } else if ((e.key === 'f' || e.key === 'F') && !pinEditMode) {
        e.preventDefault();
        toggleLightboxFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem, lightboxIndex, visibleMedia, pinEditMode]);

  const counts = useMemo(() => {
    let videos = 0;
    let documents = 0;
    let images = 0;
    for (const item of activeMediaList) {
      if (isDocumentMedia(item)) documents++;
      else if (isVideoMedia(item)) videos++;
      else images++;
    }
    return { total: activeMediaList.length, images, videos, documents };
  }, [activeMediaList]);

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

  const toggleBulkSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkApplyVisibility = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const targets = activeMediaList
        .filter((m) => selectedIds.includes(m.id))
        .map((m) => ({ ...m, visibility: bulkTargetVisibility }));
      if (onBatchUpdateMedia) {
        await onBatchUpdateMedia(targets);
      } else {
        for (const item of targets) await onSaveMedia(item);
      }
      setFeedback(
        `Đã đổi quyền xem của ${targets.length} tư liệu thành "${VISIBILITY_LABELS[bulkTargetVisibility]}".`
      );
      setSelectedIds([]);
      setBulkMode(false);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkSoftDelete = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      if (onBatchDeleteMedia) {
        await onBatchDeleteMedia(selectedIds);
      } else if (onDeleteMedia) {
        for (const id of selectedIds) await onDeleteMedia(id);
      }
      setFeedback(`Đã xóa mềm ${selectedIds.length} tư liệu đã chọn.`);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      setBulkMode(false);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRunDeduplicateAlbums = async () => {
    if (!onDeduplicateAlbums) return;
    setOptimizingBusy('dedup');
    try {
      const res = await onDeduplicateAlbums();
      setFeedback(
        res.removedAlbums > 0
          ? `Đã gộp ${res.removedAlbums} Album trùng lặp và chuyển ${res.remappedMedia} tư liệu về Album chuẩn.`
          : 'Không phát hiện Album nào bị trùng lặp.'
      );
    } finally {
      setOptimizingBusy(null);
    }
  };

  const handleRunDeduplicateMedia = async () => {
    if (!onDeduplicateMedia) return;
    setOptimizingBusy('dedupMedia');
    try {
      const res = await onDeduplicateMedia();
      setFeedback(
        res.removedDuplicates > 0
          ? `Đã gộp ${res.removedDuplicates} ảnh trùng lặp (${res.mergedGroups} nhóm) và giữ lại đầy đủ nhãn gắn người.`
          : 'Không phát hiện ảnh nào bị trùng lặp.'
      );
    } finally {
      setOptimizingBusy(null);
    }
  };

  const handleRunPrivatizeAvatars = async () => {
    if (!onPrivatizeAvatars) return;
    setOptimizingBusy('privatize');
    try {
      const res = await onPrivatizeAvatars();
      setFeedback(
        res.privatizedMedia > 0 || res.privatizedAlbums > 0
          ? `Đã chuyển ${res.privatizedMedia} ảnh đại diện và ${res.privatizedAlbums} Album đại diện sang chế độ Riêng tư.`
          : 'Tất cả ảnh đại diện đã ở chế độ Riêng tư.'
      );
    } finally {
      setOptimizingBusy(null);
    }
  };

  const handleImageClickForPin = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinEditMode || !lightboxItem || isVideoMedia(lightboxItem)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPendingPinCoord({
      x: Math.min(96, Math.max(4, Math.round(x * 10) / 10)),
      y: Math.min(96, Math.max(4, Math.round(y * 10) / 10)),
    });
    setPinMemberSearch('');
    setPinCustomName('');
    if (!pinMemberPickId && members[0]) setPinMemberPickId(members[0].id);
  };

  const handleConfirmAddPin = async () => {
    if (!lightboxItem || !pendingPinCoord) return;
    if (pinMode === 'custom') {
      const cleanName = pinCustomName.trim();
      if (!cleanName) return;
      const customId = `NAME_${Date.now().toString(36)}`;
      const existing = parseFaceTags(lightboxItem.faceTagsJson);
      const nextPins: FaceTagPin[] = [
        ...existing,
        { id: customId, name: cleanName, x: pendingPinCoord.x, y: pendingPinCoord.y },
      ];
      await onSaveMedia({
        ...lightboxItem,
        faceTagsJson: serializeFaceTags(nextPins),
      });
      setPendingPinCoord(null);
      setPinCustomName('');
      setFeedback(`Đã gắn tên "${cleanName}" lên ảnh.`);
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
    setFeedback(`Đã ghim nhãn "${picked.fullName}" lên ảnh.`);
  };

  const handleRemovePin = async (pinId: string) => {
    if (!lightboxItem) return;
    const nextPins = parseFaceTags(lightboxItem.faceTagsJson).filter((p) => p.id !== pinId);
    await onSaveMedia({
      ...lightboxItem,
      faceTagsJson: serializeFaceTags(nextPins),
    });
    setFeedback('Đã gỡ ghim nhãn trên ảnh.');
  };

  return (
    <div
      role={asPage ? undefined : 'dialog'}
      aria-modal={asPage ? undefined : true}
      aria-label="Thư viện Ảnh và Video dòng họ Đinh Xuân"
      className={
        asPage
          ? 'w-full'
          : 'fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-6'
      }
    >
      <div
        className={
          asPage
            ? 'bg-white border border-[#E7E2D8] rounded-2xl w-full flex flex-col overflow-hidden'
            : 'bg-[#FAF8F4] border border-[#DFD8CA] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden'
        }
      >
        {/* Header (Compact 1-row on mobile, full toolbar on desktop) */}
        <div className="bg-white border-b border-[#EFECE4] px-3 sm:px-6 py-2.5 sm:py-4 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-base sm:text-2xl font-semibold text-stone-900 truncate">
              <span className="sm:hidden">Thư viện Dòng họ</span>
              <span className="hidden sm:inline">Thư viện Ảnh, Video &amp; Tư liệu Dòng họ</span>
            </h2>
            <p className="text-[11.5px] sm:text-xs text-stone-500 mt-0.5 tabular-nums truncate">
              {counts.images} ảnh
              {counts.videos > 0 ? ` · ${counts.videos} video` : ''}
              {counts.documents > 0 ? ` · ${counts.documents} tài liệu` : ''}
              <span className="hidden sm:inline">
                {counts.videos === 0 ? ` · 0 video` : ''}
                {counts.documents === 0 ? ` · 0 tài liệu` : ''}
                {' · Quyền xem: '}
                <span className="font-medium text-emerald-900">
                  {formatRoleTierLabel(effectiveRoleTier)}
                </span>
              </span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop inline secondary actions */}
            {visibleMedia.length > 1 && (
              <button
                type="button"
                title="Trình chiếu Liveshow"
                onClick={() => {
                  setLightboxId(visibleMedia[0].id);
                  setSlideshowPlaying(true);
                  setPinEditMode(false);
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-white cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                <span>Liveshow</span>
              </button>
            )}
            {canUploadOwnMedia && (
              <button
                type="button"
                data-testid="media-add-btn"
                onClick={() => {
                  setEditingMedia(null);
                  setUploadModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="sm:hidden">Thêm</span>
                <span className="hidden sm:inline">
                  {canManage ? 'Thêm ảnh / Video' : 'Đăng ảnh dòng họ'}
                </span>
              </button>
            )}

            {/* Mobile 3-dot tools menu (Liveshow, Bulk Manage) */}
            {(visibleMedia.length > 1 || (canManage && visibleMedia.length > 0)) && (
              <div className="relative sm:hidden">
                <button
                  type="button"
                  aria-label="Tùy chọn thư viện ảnh"
                  aria-expanded={showMobileMenu}
                  onClick={() => setShowMobileMenu((p) => !p)}
                  className={`min-h-[34px] min-w-[34px] rounded-lg border flex items-center justify-center cursor-pointer ${
                    showMobileMenu || bulkMode
                      ? 'border-emerald-900 bg-emerald-50 text-emerald-950'
                      : 'border-[#D8D1C4] bg-[#FAF8F4] text-stone-700'
                  }`}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {showMobileMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setShowMobileMenu(false)}
                    />
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-xl border border-[#DFD8CA] bg-white shadow-xl py-1.5 text-xs">
                      {visibleMedia.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowMobileMenu(false);
                            setLightboxId(visibleMedia[0].id);
                            setSlideshowPlaying(true);
                            setPinEditMode(false);
                          }}
                          className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 text-stone-800 hover:bg-[#FAF8F4] cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 text-emerald-900 shrink-0" />
                          <span>Trình chiếu Liveshow</span>
                        </button>
                      )}
                      {canManage && visibleMedia.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowMobileMenu(false);
                            setBulkMode((prev) => {
                              if (prev) {
                                setSelectedIds([]);
                                setConfirmBulkDelete(false);
                              }
                              return !prev;
                            });
                          }}
                          className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 text-stone-800 hover:bg-[#FAF8F4] cursor-pointer"
                        >
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-900 shrink-0" />
                          <span>{bulkMode ? 'Thoát chọn nhiều' : 'Quản lý hàng loạt'}</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {!asPage && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng thư viện ảnh"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-3 sm:space-y-5">
          {feedback && (
            <div
              role="status"
              className="rounded-xl border border-emerald-900/25 bg-emerald-50/80 px-4 py-2.5 text-xs sm:text-sm text-emerald-950 font-medium flex items-center justify-between gap-2"
            >
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Ẩn thông báo"
                className="text-emerald-900 hover:underline text-xs cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {/* Manager/Admin Optimization Banner */}
          {canManage &&
            (albumDedupPlan.removedAlbumIds.length > 0 ||
              mediaDedupPlan.duplicateMediaIds.length > 0 ||
              avatarPrivatizePlan.changedItems.length > 0 ||
              avatarPrivatizePlan.avatarAlbumsToPrivatize.length > 0) && (
              <div className="rounded-xl border border-amber-900/25 bg-amber-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs text-amber-950">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                    <span>Gợi ý tối ưu Kho ảnh (chuẩn GAS)</span>
                  </p>
                  <p className="text-amber-900/90">
                    {mediaDedupPlan.duplicateMediaIds.length > 0 && (
                      <span>
                        Phát hiện <strong>{mediaDedupPlan.duplicateMediaIds.length}</strong> ảnh trùng lặp ({mediaDedupPlan.duplicateGroupCount} nhóm).{' '}
                      </span>
                    )}
                    {albumDedupPlan.removedAlbumIds.length > 0 && (
                      <span>
                        Phát hiện <strong>{albumDedupPlan.removedAlbumIds.length}</strong> Album trùng tên.{' '}
                      </span>
                    )}
                    {(avatarPrivatizePlan.changedItems.length > 0 ||
                      avatarPrivatizePlan.avatarAlbumsToPrivatize.length > 0) && (
                      <span>
                        Có <strong>{avatarPrivatizePlan.changedItems.length}</strong> ảnh đại diện chưa đặt Riêng tư.
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {mediaDedupPlan.duplicateMediaIds.length > 0 && onDeduplicateMedia && (
                    <button
                      type="button"
                      disabled={optimizingBusy !== null}
                      onClick={() => void handleRunDeduplicateMedia()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {optimizingBusy === 'dedupMedia'
                          ? 'Đang gộp ảnh...'
                          : `Gộp ${mediaDedupPlan.duplicateMediaIds.length} ảnh trùng`}
                      </span>
                    </button>
                  )}
                  {albumDedupPlan.removedAlbumIds.length > 0 && onDeduplicateAlbums && (
                    <button
                      type="button"
                      disabled={optimizingBusy !== null}
                      onClick={() => void handleRunDeduplicateAlbums()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-900/35 bg-white text-amber-950 text-xs font-semibold hover:bg-amber-100/60 disabled:opacity-60 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {optimizingBusy === 'dedup'
                          ? 'Đang gộp...'
                          : `Gộp ${albumDedupPlan.removedAlbumIds.length} Album trùng`}
                      </span>
                    </button>
                  )}
                  {(avatarPrivatizePlan.changedItems.length > 0 ||
                    avatarPrivatizePlan.avatarAlbumsToPrivatize.length > 0) &&
                    onPrivatizeAvatars && (
                      <button
                        type="button"
                        disabled={optimizingBusy !== null}
                        onClick={() => void handleRunPrivatizeAvatars()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {optimizingBusy === 'privatize'
                            ? 'Đang cập nhật...'
                            : `Ẩn ${avatarPrivatizePlan.changedItems.length} ảnh đại diện`}
                        </span>
                      </button>
                    )}
                </div>
              </div>
            )}

          {/* Compact Mobile Filter Strip (flat, 2 slim lines so photos show immediately) */}
          <div className="sm:hidden space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Tìm tư liệu ảnh và video"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm ảnh, người trong ảnh..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-stone-900 focus:outline-none focus:border-emerald-800"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowMobileFilters((p) => !p)}
                aria-expanded={showMobileFilters}
                className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  showMobileFilters || memberFilterId !== 'all'
                    ? 'border-emerald-900 bg-emerald-50 text-emerald-950'
                    : 'border-[#D8D1C4] bg-[#FAF8F4] text-stone-700'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lọc{memberFilterId !== 'all' ? ' (1)' : ''}</span>
              </button>
            </div>

            {/* Single horizontal scrollable filter rail */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'all', label: `Tất cả (${counts.total})` },
                  { id: 'image', label: `Ảnh (${counts.images})` },
                  ...(counts.videos > 0 || categoryFilter === 'video'
                    ? [{ id: 'video' as const, label: `Video (${counts.videos})` }]
                    : []),
                  ...(counts.documents > 0 || categoryFilter === 'document'
                    ? [{ id: 'document' as const, label: `Tài liệu (${counts.documents})` }]
                    : []),
                  { id: 'GiaDinh', label: 'Gia đình' },
                  { id: 'CaNhan', label: 'Cá nhân' },
                  { id: 'SuKien', label: 'Sự kiện' },
                ] as const
              ).map((chip) => {
                const active = categoryFilter === chip.id;
                const isSubCat =
                  chip.id === 'GiaDinh' || chip.id === 'CaNhan' || chip.id === 'SuKien';
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() =>
                      setCategoryFilter((prev) =>
                        isSubCat && prev === chip.id ? 'all' : chip.id
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                      active
                        ? isSubCat
                          ? 'border-amber-900 bg-amber-900 text-white'
                          : 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-[#DFD8CA] bg-white text-stone-700'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}

              {avatarVisibleCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setCategoryFilter((prev) => (prev === 'DaiDien' ? 'all' : 'DaiDien'))
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                    categoryFilter === 'DaiDien'
                      ? 'border-rose-800 bg-rose-800 text-white'
                      : 'border-rose-200 bg-rose-50/70 text-rose-900'
                  }`}
                >
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  <span>Đại diện ({avatarVisibleCount})</span>
                </button>
              )}
            </div>

            {showMobileFilters && (
              <div className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-2.5 space-y-2">
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Lọc theo thành viên"
                    value={memberFilterId}
                    onChange={(e) => setMemberFilterId(e.target.value)}
                    className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg bg-white border border-[#D8D1C4] text-xs text-stone-900"
                  >
                    <option value="all">Tất cả thành viên</option>
                    {members
                      .filter((m) => !m.isDeleted)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          Đời {m.generation} · {m.fullName}
                        </option>
                      ))}
                  </select>
                  {(memberFilterId !== 'all' || categoryFilter !== 'all' || search.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMemberFilterId('all');
                        setCategoryFilter('all');
                        setSearch('');
                      }}
                      className="px-2.5 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 shrink-0 cursor-pointer"
                    >
                      Đặt lại
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Desktop Global Gallery Filter Bar (No Albums here — Albums live inside each member's Kho ảnh) */}
          <div className="hidden sm:block bg-white border border-[#E6E1D6] rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-4 relative">
                <Search
                  className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Tìm tư liệu ảnh và video"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tiêu đề, chú thích, người đăng, người trong ảnh..."
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-sm text-stone-900 focus:outline-none focus:border-emerald-800"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Lọc theo thành viên"
                  value={memberFilterId}
                  onChange={(e) => setMemberFilterId(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-sm text-stone-900"
                >
                  <option value="all">Tất cả thành viên</option>
                  {members
                    .filter((m) => !m.isDeleted)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        Đời {m.generation} · {m.fullName}
                      </option>
                    ))}
                </select>
              </div>

              <div className="lg:col-span-5 grid grid-cols-4 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] p-0.5 text-xs font-medium">
                {(
                  [
                    { id: 'all', label: `Tất cả (${counts.total})` },
                    { id: 'image', label: `Ảnh (${counts.images})` },
                    { id: 'video', label: `Video (${counts.videos})` },
                    { id: 'document', label: `Tài liệu (${counts.documents})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCategoryFilter(t.id)}
                    className={`min-h-[34px] px-2 rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                      categoryFilter === t.id
                        ? 'bg-emerald-900 text-white'
                        : 'text-stone-700 hover:text-stone-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    { id: 'GiaDinh', label: 'Gia đình' },
                    { id: 'CaNhan', label: 'Cá nhân' },
                    { id: 'SuKien', label: 'Sự kiện / Lễ giỗ' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setCategoryFilter((prev) => (prev === cat.id ? 'all' : cat.id))
                    }
                    className={`px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                      categoryFilter === cat.id
                        ? 'border-amber-900 bg-amber-900 text-white'
                        : 'border-[#DFD8CA] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}

                {avatarVisibleCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCategoryFilter((prev) => (prev === 'DaiDien' ? 'all' : 'DaiDien'))
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                      categoryFilter === 'DaiDien'
                        ? 'border-rose-800 bg-rose-800 text-white'
                        : 'border-rose-200 bg-rose-50/70 text-rose-900 hover:bg-rose-100'
                    }`}
                  >
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    <span>Ảnh đại diện ({avatarVisibleCount})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <p className="hidden md:block text-[11px] text-stone-500">
                  Mỗi thành viên có Album riêng trong mục <strong>Kho ảnh</strong> ở trang Hồ sơ.
                </p>
                {canManage && visibleMedia.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkMode((prev) => {
                        if (prev) {
                          setSelectedIds([]);
                          setConfirmBulkDelete(false);
                        }
                        return !prev;
                      });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                      bulkMode
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-[#D8D1C4] bg-[#FAF8F4] text-stone-700 hover:bg-white'
                    }`}
                  >
                    <CheckSquare className="w-3 h-3" aria-hidden="true" />
                    <span>{bulkMode ? 'Thoát chọn nhiều' : 'Quản lý hàng loạt'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Bulk Management Action Bar (visible on both Mobile & Desktop when active) */}
          {canManage && bulkMode && (
            <div className="rounded-xl border border-emerald-900/25 bg-[#FAF8F4] p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.length === visibleMedia.length
                          ? []
                          : visibleMedia.map((m) => m.id)
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] font-medium text-stone-800 hover:bg-white cursor-pointer"
                  >
                    {selectedIds.length === visibleMedia.length
                      ? 'Bỏ chọn tất cả'
                      : `Chọn tất cả (${visibleMedia.length})`}
                  </button>
                  <span className="font-semibold text-emerald-950">
                    Đã chọn {selectedIds.length} tư liệu
                  </span>
                </div>

                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1">
                      <select
                        aria-label="Đổi quyền xem hàng loạt"
                        value={bulkTargetVisibility}
                        onChange={(e) =>
                          setBulkTargetVisibility(e.target.value as MediaVisibility)
                        }
                        className="min-h-[32px] px-2 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                      >
                        <option value="public">Công khai</option>
                        <option value="members">Gia đình (5 đời)</option>
                        <option value="private">Riêng tư</option>
                      </select>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => void handleBulkApplyVisibility()}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-900/30 bg-emerald-50 text-emerald-950 font-semibold hover:bg-emerald-100 cursor-pointer"
                      >
                        Đổi quyền
                      </button>
                    </div>

                    {!confirmBulkDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmBulkDelete(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 font-semibold hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Xóa ({selectedIds.length})</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1">
                        <span className="text-rose-900 font-medium">Xóa {selectedIds.length} mục?</span>
                        <button
                          type="button"
                          disabled={bulkBusy}
                          onClick={() => void handleBulkSoftDelete()}
                          className="px-2 py-0.5 rounded bg-rose-700 text-white font-semibold hover:bg-rose-800 cursor-pointer"
                        >
                          Xác nhận
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBulkDelete(false)}
                          className="text-stone-600 hover:underline cursor-pointer"
                        >
                          Hủy
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

          {/* Media Grid */}
          {visibleMedia.length === 0 ? (
            <div className="bg-white border border-[#E6E1D6] rounded-xl p-10 text-center space-y-2">
              <ImageIcon className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-stone-700">
                Chưa có tư liệu phù hợp với bộ lọc hiện tại.
              </p>
              {(categoryFilter !== 'all' || memberFilterId !== 'all' || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('all');
                    setMemberFilterId('all');
                    setSearch('');
                  }}
                  className="text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
                >
                  Đặt lại bộ lọc thư viện
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {paginatedMedia.map((item) => {
                  const ownerMember = item.memberId
                    ? getMemberById(members, item.memberId)
                    : undefined;
                  const doc = isDocumentMedia(item);
                  const video = isVideoMedia(item);
                  const playback = parseVideoPlayback(item, storageConfig?.r2PublicBaseUrl);
                  const thumb = getMediaThumbnailUrl(item, storageConfig?.r2PublicBaseUrl);
                  const pinCount = parseFaceTags(item.faceTagsJson).length;
                  const durationLabel = formatVideoDuration(item.duration);
                  const docFormat = item.fileFormat || detectDocumentFormat(item.url);
                  const isBulkSelected = selectedIds.includes(item.id);
                  const editable = canEditItem(item);

                  return (
                    <article
                      key={item.id}
                      className={`bg-white border rounded-xl overflow-visible flex flex-col transition-colors ${
                        isBulkSelected
                          ? 'border-emerald-900 ring-2 ring-emerald-900/20'
                          : doc
                            ? 'border-[#C9BFA9] hover:border-emerald-900/70'
                            : video
                              ? 'border-amber-900/35 hover:border-amber-900/70'
                              : 'border-[#E6E1D6] hover:border-emerald-800/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (bulkMode && canManage) {
                            toggleBulkSelect(item.id);
                            return;
                          }
                          setLightboxId(item.id);
                          setSlideshowPlaying(false);
                          setPinEditMode(false);
                          setPendingPinCoord(null);
                        }}
                        className={`relative aspect-4/3 rounded-t-xl overflow-hidden text-left group cursor-pointer ${
                          doc ? 'bg-[#FAF6ED]' : 'bg-stone-900'
                        }`}
                      >
                        {bulkMode && canManage && (
                          <span
                            className={`absolute top-2 right-2 z-20 w-6 h-6 rounded-md flex items-center justify-center shadow-sm ${
                              isBulkSelected
                                ? 'bg-emerald-900 text-white'
                                : 'bg-white/90 text-stone-600 border border-stone-300'
                            }`}
                          >
                            {isBulkSelected ? (
                              <Check className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Square className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </span>
                        )}
                        {doc ? (
                          <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center border-b border-[#E6DFD0] bg-linear-to-b from-[#FAF6ED] to-[#F2EADA]">
                            <div className="w-12 h-12 rounded-xl border border-amber-900/20 bg-white flex items-center justify-center text-amber-900 mb-2.5 group-hover:scale-105 transition-transform">
                              <FileText className="w-6 h-6" aria-hidden="true" />
                            </div>
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">
                              {formatDocCategoryLabel(item.docCategory)}
                            </span>
                            <span className="mt-1 text-xs font-mono text-stone-600">
                              Định dạng: {docFormat}
                            </span>
                          </div>
                        ) : thumb ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            loading="lazy"
                            className={`w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ${
                              video ? 'opacity-85' : ''
                            }`}
                          />
                        ) : (
                          <div
                            className={`w-full h-full flex flex-col items-center justify-center gap-2 p-4 ${
                              video ? 'bg-stone-900 text-white' : 'bg-[#F4F0E8] text-stone-700'
                            }`}
                          >
                            {video ? (
                              <Film className="w-8 h-8 text-amber-400" aria-hidden="true" />
                            ) : (
                              <ImageIcon className="w-8 h-8 text-stone-400" aria-hidden="true" />
                            )}
                            <span className="text-xs font-medium text-center line-clamp-2">
                              {item.title}
                            </span>
                          </div>
                        )}

                        {video && (
                          <>
                            <span className="absolute inset-0 flex items-center justify-center bg-stone-950/25 group-hover:bg-stone-950/35 transition-colors">
                              <span className="w-12 h-12 rounded-full bg-amber-900/95 text-white flex items-center justify-center shadow-lg">
                                <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                              </span>
                            </span>
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-amber-900 text-white text-[11px] font-medium inline-flex items-center gap-1">
                              <Film className="w-3 h-3" aria-hidden="true" />
                              <span>{playback.badgeLabel}</span>
                            </span>
                          </>
                        )}

                        {!video && !doc && pinCount > 0 && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-stone-950/75 text-white text-[11px] font-medium inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-amber-300" aria-hidden="true" />
                            <span>{pinCount} người</span>
                          </span>
                        )}

                        <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                          {video && durationLabel && (
                            <span className="px-2 py-0.5 rounded bg-stone-950/80 text-white text-[11px] font-mono tabular-nums">
                              {durationLabel}
                            </span>
                          )}
                          {item.yearTaken && (
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-mono tabular-nums ${
                                doc
                                  ? 'bg-white/90 border border-[#D8D1C4] text-stone-700'
                                  : 'bg-stone-950/75 text-white'
                              }`}
                            >
                              {item.yearTaken}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                                  item.visibility === 'private'
                                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                    : item.visibility === 'members'
                                      ? 'bg-sky-50 text-sky-900 border border-sky-200'
                                      : 'bg-stone-100 text-stone-600'
                                }`}
                              >
                                {item.visibility === 'private' ? (
                                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                                ) : item.visibility === 'members' ? (
                                  <Users className="w-2.5 h-2.5" aria-hidden="true" />
                                ) : (
                                  <Globe className="w-2.5 h-2.5" aria-hidden="true" />
                                )}
                                <span>{VISIBILITY_LABELS[item.visibility ?? 'public']}</span>
                              </span>

                              {ownerMember && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectProfile(ownerMember.id);
                                    if (!asPage) onClose();
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-900 hover:underline truncate cursor-pointer"
                                  title={`Kho ảnh của ${ownerMember.fullName}`}
                                >
                                  <UserRound className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{ownerMember.fullName}</span>
                                </button>
                              )}
                            </div>

                            <MediaCardActionMenu
                              item={item}
                              canEdit={editable}
                              r2PublicBaseUrl={storageConfig?.r2PublicBaseUrl}
                              onEdit={(it) => {
                                setEditingMedia(it);
                                setUploadModalOpen(true);
                              }}
                              onDelete={onDeleteMedia}
                              onChangeVisibility={async (it, vis) => {
                                await onSaveMedia({ ...it, visibility: vis });
                              }}
                              onSetAsAvatar={
                                ownerMember && onSetMemberPhoto
                                  ? async (it) => {
                                      await onSetMemberPhoto(ownerMember.id, 'avatar', it.url);
                                      setFeedback(`Đã đặt ảnh đại diện cho ${ownerMember.fullName}.`);
                                    }
                                  : undefined
                              }
                              onSetAsCover={
                                ownerMember && onSetMemberPhoto
                                  ? async (it) => {
                                      await onSetMemberPhoto(ownerMember.id, 'familyCover', it.url);
                                      setFeedback(`Đã đặt ảnh bìa gia đình cho ${ownerMember.fullName}.`);
                                    }
                                  : undefined
                              }
                              onFeedback={(msg) => setFeedback(msg)}
                            />
                          </div>

                          <h3 className="font-serif text-base font-semibold text-stone-900 leading-snug">
                            {item.title}
                          </h3>
                          {item.caption && (
                            <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                              {item.caption}
                            </p>
                          )}
                        </div>

                        {item.taggedMemberIds.length > 0 && (
                          <div className="pt-2 border-t border-[#EFECE4] flex items-center gap-1.5 flex-wrap">
                            <Users className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                            {item.taggedMemberIds.slice(0, 3).map((mid) => {
                              const m = getMemberById(members, mid);
                              if (!m) return null;
                              return (
                                <button
                                  key={mid}
                                  type="button"
                                  onClick={() => {
                                    onSelectProfile(m.id);
                                    if (!asPage) onClose();
                                  }}
                                  className="text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
                                >
                                  {m.fullName}
                                </button>
                              );
                            })}
                            {item.taggedMemberIds.length > 3 && (
                              <span className="text-xs text-stone-500">
                                +{item.taggedMemberIds.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {visibleMedia.length > visibleLimit && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 24)}
                    className="min-h-[40px] px-5 rounded-xl border border-[#D8D1C4] bg-white text-xs sm:text-sm font-semibold text-emerald-950 hover:bg-[#FAF8F4] cursor-pointer"
                  >
                    Xem thêm tư liệu ({visibleMedia.length - visibleLimit} mục còn lại)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2-Step Clean Add/Edit Modal */}
      {uploadModalOpen && (
        <MediaUploadModal
          editingItem={editingMedia}
          showAlbumField={false}
          albums={albums}
          allMedia={activeMediaList}
          members={members}
          storageConfig={storageConfig}
          canManage={canManage}
          roleTier={effectiveRoleTier}
          isSignedIn={effectiveSignedIn}
          verifiedMemberId={verifiedMemberId}
          fiveGenScopeIds={fiveGenScopeIds}
          onSaveMedia={onSaveMedia}
          onClose={() => {
            setUploadModalOpen(false);
            setEditingMedia(null);
          }}
          onSavedFeedback={(msg) => setFeedback(msg)}
        />
      )}

      {/* Full-Viewport High-Resolution Lightbox, Liveshow Theater & Interactive Face-Tagging */}
      {lightboxItem && lightboxPlayback && (
        <div
          ref={lightboxRef}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
          className="fixed inset-0 z-70 bg-stone-950/96 flex flex-col overflow-hidden"
        >
          {/* Sleek Dark Translucent Top Toolbar */}
          <div className="pt-safe px-3 sm:px-5 py-2.5 bg-black/75 backdrop-blur-md border-b border-white/10 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-stone-300 tabular-nums truncate">
                {lightboxIndex + 1} / {visibleMedia.length}
                {isDocumentMedia(lightboxItem)
                  ? ` · ${formatDocCategoryLabel(lightboxItem.docCategory)}`
                  : lightboxPlayback.isVideo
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
              {visibleMedia.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setPinEditMode(false);
                    setLightboxZoomed(false);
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
                    {slideshowPlaying ? 'Dừng Liveshow' : 'Liveshow'}
                  </span>
                </button>
              )}

              {!lightboxPlayback.isVideo && !isDocumentMedia(lightboxItem) && (
                <button
                  type="button"
                  onClick={() => {
                    setSlideshowPlaying(false);
                    setPinEditMode(false);
                    setLightboxZoomed((z) => !z);
                  }}
                  title={lightboxZoomed ? 'Thu vừa màn hình' : 'Phóng to sắc nét 1:1'}
                  aria-label={lightboxZoomed ? 'Thu vừa màn hình' : 'Phóng to sắc nét'}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    lightboxZoomed
                      ? 'bg-amber-600 text-white'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  {lightboxZoomed ? (
                    <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden md:inline">{lightboxZoomed ? 'Vừa khung' : 'Phóng to'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleLightboxFullscreen}
                title={isFullscreen ? 'Thoát toàn màn hình (F)' : 'Xem toàn màn hình (F)'}
                aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span className="hidden lg:inline">{isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}</span>
              </button>

              {!lightboxPlayback.isVideo && !isDocumentMedia(lightboxItem) && lightboxPins.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowFaceTags((prev) => !prev)}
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

              {canEditLightbox && !lightboxPlayback.isVideo && !isDocumentMedia(lightboxItem) && (
                <button
                  type="button"
                  onClick={() => {
                    setSlideshowPlaying(false);
                    setLightboxZoomed(false);
                    setPinEditMode((prev) => !prev);
                    setPendingPinCoord(null);
                  }}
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

              <button
                type="button"
                onClick={() => {
                  void downloadMediaFile(lightboxItem, storageConfig?.r2PublicBaseUrl).then((res) =>
                    setFeedback(res.message)
                  );
                }}
                aria-label="Tải tư liệu về máy"
                title="Tải ảnh gốc về máy"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">Tải về</span>
              </button>

              {canEditLightbox && (
                <button
                  type="button"
                  onClick={() => {
                    setSlideshowPlaying(false);
                    setEditingMedia(lightboxItem);
                    setUploadModalOpen(true);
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
                  setLightboxId(null);
                  setSlideshowPlaying(false);
                  setLightboxZoomed(false);
                  setPinEditMode(false);
                  setPendingPinCoord(null);
                }}
                aria-label="Đóng xem phóng to"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/25 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Full-Height Theater Stage (uses ~85–90% of screen height!) */}
          <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-black">
            {visibleMedia.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Tư liệu trước"
                  onClick={() => {
                    const prevIdx =
                      (lightboxIndex - 1 + visibleMedia.length) % visibleMedia.length;
                    setLightboxId(visibleMedia[prevIdx].id);
                    setPendingPinCoord(null);
                  }}
                  className="absolute left-2 sm:left-4 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
                <button
                  type="button"
                  aria-label="Tư liệu tiếp theo"
                  onClick={() => {
                    const nextIdx = (lightboxIndex + 1) % visibleMedia.length;
                    setLightboxId(visibleMedia[nextIdx].id);
                    setPendingPinCoord(null);
                  }}
                  className="absolute right-2 sm:right-4 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
                </button>
              </>
            )}

            {isDocumentMedia(lightboxItem) ? (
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
            ) : lightboxPlayback.isVideo ? (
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
            ) : (
              <div
                className={`w-full h-full flex items-center justify-center p-2 sm:p-4 ${
                  lightboxZoomed ? 'overflow-auto items-start justify-start sm:items-center sm:justify-center' : 'overflow-hidden'
                }`}
              >
                <div
                  onClick={handleImageClickForPin}
                  onDoubleClick={() => {
                    if (!pinEditMode) {
                      setSlideshowPlaying(false);
                      setLightboxZoomed((z) => !z);
                    }
                  }}
                  className={`relative inline-flex items-center justify-center ${
                    lightboxZoomed ? '' : 'max-w-full max-h-full'
                  } ${
                    pinEditMode
                      ? 'cursor-crosshair'
                      : lightboxZoomed
                        ? 'cursor-zoom-out'
                        : 'cursor-zoom-in'
                  }`}
                >
                  <img
                    src={getMediaHighResUrl(lightboxItem, 2400, storageConfig?.r2PublicBaseUrl)}
                    alt={lightboxItem.title}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={
                      lightboxZoomed
                        ? 'max-w-none max-h-none w-auto h-auto select-none'
                        : 'max-w-full max-h-[calc(100dvh-11rem)] sm:max-h-[calc(100dvh-9.5rem)] w-auto h-auto object-contain select-none'
                    }
                    style={
                      slideshowPlaying && !lightboxZoomed
                        ? { maxHeight: 'calc(100dvh - 6.5rem)' }
                        : undefined
                    }
                  />

                  {/* Face-Tag Pin Overlays */}
                  {showFaceTags &&
                    lightboxPins.map((pin) => {
                      const matchedMember = getMemberById(members, pin.id);
                      const resolvedName = matchedMember?.fullName ?? pin.name;
                      return (
                        <div
                          key={pin.id}
                          style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                        >
                          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-stone-950/85 border border-amber-300/70 text-white text-[11px] font-medium whitespace-nowrap shadow-md">
                            {matchedMember ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (document.fullscreenElement) {
                                    void document.exitFullscreen().catch(() => {});
                                  }
                                  setLightboxId(null);
                                  onSelectProfile(matchedMember.id);
                                  if (!asPage) onClose();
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
                      style={{ left: `${pendingPinCoord.x}%`, top: `${pendingPinCoord.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-4 h-4 rounded-full bg-amber-400 border-2 border-white shadow-lg"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Floating minimal caption pill during Liveshow */}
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

          {/* Enhanced Face-Tag Picker (Searchable Member OR Free-Text Custom Name) */}
          {canEditLightbox && pinEditMode && !lightboxPlayback.isVideo && (
            <div className="px-4 sm:px-5 py-3 bg-amber-50 border-t border-amber-200 space-y-2 text-xs shrink-0">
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
                        className="min-h-[34px] w-44 px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs"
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
                        className="min-h-[34px] flex-1 min-w-[220px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs"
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
                  Chạm trực tiếp vào khuôn mặt trên ảnh để gắn người trong gia phả hoặc gắn tên tự do.
                </span>
              )}
            </div>
          )}

          {/* Compact Dark Footer Metadata & Actions (hidden during Liveshow to maximize photo area) */}
          {!slideshowPlaying && (
            <div className="px-4 sm:px-6 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] bg-black/80 backdrop-blur-md border-t border-white/10 text-stone-200 space-y-2 max-h-[26vh] overflow-y-auto shrink-0">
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
                          setLightboxId(null);
                          onSelectProfile(lightboxItem.memberId!);
                          if (!asPage) onClose();
                        }}
                        className="font-semibold text-emerald-300 hover:underline cursor-pointer"
                      >
                        {getMemberById(members, lightboxItem.memberId)?.fullName}
                      </button>
                    </span>
                  )}
                  {(lightboxPlayback.isVideo || isDocumentMedia(lightboxItem)) &&
                    sanitizeExternalUrl(lightboxItem.url) && (
                      <a
                        href={sanitizeExternalUrl(lightboxItem.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-300 font-medium hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isDocumentMedia(lightboxItem) ? 'Mở tài liệu gốc' : 'Mở liên kết gốc'}
                        </span>
                      </a>
                    )}
                </div>

                {canEditLightbox &&
                  onSetMemberPhoto &&
                  canUseAsProfileImage(lightboxItem) &&
                  (memberFilterId !== 'all' || lightboxItem.memberId) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const targetMid =
                            memberFilterId !== 'all'
                              ? memberFilterId
                              : lightboxItem.memberId!;
                          await onSetMemberPhoto(targetMid, 'avatar', lightboxItem.url);
                          setFeedback('Đã đặt ảnh này làm Ảnh đại diện hồ sơ.');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                        <span>Đặt ảnh đại diện</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const targetMid =
                            memberFilterId !== 'all'
                              ? memberFilterId
                              : lightboxItem.memberId!;
                          await onSetMemberPhoto(targetMid, 'familyCover', lightboxItem.url);
                          setFeedback('Đã ghim ảnh này làm Ảnh bìa gia đình.');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        <span>Đặt ảnh bìa gia đình</span>
                      </button>
                    </div>
                  )}
              </div>

              {lightboxItem.taggedMemberIds.length > 0 && (
                <div className="pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-stone-400">Người trong ảnh:</span>
                  {lightboxItem.taggedMemberIds.map((mid) => {
                    const m = getMemberById(members, mid);
                    if (!m) return null;
                    return (
                      <button
                        key={mid}
                        type="button"
                        onClick={() => {
                          if (document.fullscreenElement) {
                            void document.exitFullscreen().catch(() => {});
                          }
                          setLightboxId(null);
                          onSelectProfile(m.id);
                          if (!asPage) onClose();
                        }}
                        className="px-2 py-0.5 rounded bg-emerald-400/20 font-medium text-emerald-200 hover:bg-emerald-400/30 cursor-pointer"
                      >
                        {m.fullName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
