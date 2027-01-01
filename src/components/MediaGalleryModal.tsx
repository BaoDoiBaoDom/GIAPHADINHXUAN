import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckSquare,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  MapPin,
  MoreVertical,
  Play,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserRound,
  Users,
  X,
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
  detectDocumentFormat,
  formatDocCategoryLabel,
  formatVideoDuration,
  getMediaThumbnailUrl,
  isDocumentMedia,
  isVideoMedia,
  parseFaceTags,
  parseVideoPlayback,
} from '../utils/phase3Tools';
import {
  isAvatarMediaItem,
  planAlbumDeduplication,
  planMediaDeduplication,
  planPrivatizeAvatarMedia,
  sortMediaItems,
  type MediaSortMode,
  type MediaStorageConfig,
} from '../utils/mediaTools';
import { canViewMediaItem } from '../utils/rbacTools';
import { formatRoleTierLabel } from '../utils/syncEngine';
import { MediaCardActionMenu } from './MediaCardActionMenu';
import { MediaLightbox } from './MediaLightbox';
import { MediaUploadModal } from './MediaUploadModal';
import { SearchableMemberPicker } from './SearchableMemberPicker';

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
  const [sortMode, setSortMode] = useState<MediaSortMode>('newest');
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [optimizingBusy, setOptimizingBusy] = useState<'dedup' | 'dedupMedia' | 'privatize' | null>(null);
  const [brokenThumbIds, setBrokenThumbIds] = useState<Record<string, boolean>>({});

  // Sync memberFilterId if caller opens gallery for another member without unmounting
  useEffect(() => {
    setMemberFilterId(initialMemberId ?? 'all');
  }, [initialMemberId]);

  // Lightbox state (delegated to shared MediaLightbox component)
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [lightboxStartSlideshow, setLightboxStartSlideshow] = useState(false);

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
  const r2Base = storageConfig?.r2PublicBaseUrl;

  const albumDedupPlan = useMemo(
    () => planAlbumDeduplication(albums, media),
    [albums, media]
  );

  const mediaDedupPlan = useMemo(
    () => planMediaDeduplication(media, members, albums, r2Base),
    [media, members, albums, r2Base]
  );

  const avatarPrivatizePlan = useMemo(
    () => planPrivatizeAvatarMedia(media, members, albums, r2Base),
    [media, members, albums, r2Base]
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

  const avatarIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeMediaList) {
      if (isAvatarMediaItem(item, members, albums, r2Base)) {
        set.add(item.id);
      }
    }
    return set;
  }, [activeMediaList, members, albums, r2Base]);

  const avatarVisibleCount = avatarIdSet.size;

  useEffect(() => {
    setVisibleLimit(24);
  }, [categoryFilter, memberFilterId, search, sortMode]);

  const visibleMedia = useMemo(() => {
    const q = normalizeVietnamese(search);
    const filtered = activeMediaList.filter((item) => {
      const video = isVideoMedia(item);
      const doc = isDocumentMedia(item);
      const isAvatar = avatarIdSet.has(item.id);

      // Isolate ALL avatar portraits from Global Gallery tabs (regardless of public/members/private),
      // showing them ONLY in the dedicated "Ảnh đại diện" tab, or when explicitly searching/filtering a member.
      if (categoryFilter === 'DaiDien') {
        if (!isAvatar) return false;
      } else if (isAvatar && memberFilterId === 'all' && !q) {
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
      const playback = parseVideoPlayback(item, r2Base);
      const docLabel = doc ? formatDocCategoryLabel(item.docCategory) : '';
      const hay = normalizeVietnamese(
        `${item.title} ${item.caption ?? ''} ${item.yearTaken ?? ''} ${ownerName} ${taggedNames} ${playback.badgeLabel} ${docLabel} ${item.fileFormat ?? ''}`
      );
      return hay.includes(q);
    });
    return sortMediaItems(filtered, sortMode);
  }, [activeMediaList, avatarIdSet, categoryFilter, memberFilterId, search, sortMode, members, r2Base]);

  const paginatedMedia = useMemo(
    () => visibleMedia.slice(0, visibleLimit),
    [visibleMedia, visibleLimit]
  );

  const canEditItem = (item: MediaItem) =>
    canManage || (Boolean(verifiedMemberId) && item.memberId === verifiedMemberId);

  // Accurate counts excluding avatars so tab numbers match the exact main gallery grid!
  const counts = useMemo(() => {
    let videos = 0;
    let documents = 0;
    let images = 0;
    for (const item of activeMediaList) {
      if (avatarIdSet.has(item.id)) continue;
      if (isDocumentMedia(item)) documents++;
      else if (isVideoMedia(item)) videos++;
      else images++;
    }
    return { total: images + videos + documents, images, videos, documents };
  }, [activeMediaList, avatarIdSet]);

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

  const handleToggleAvatarType = async (item: MediaItem, markAsAvatar: boolean) => {
    await onSaveMedia({
      ...item,
      photoType: markAsAvatar ? 'DaiDien' : 'GiaDinh',
      visibility: markAsAvatar ? 'private' : 'members',
    });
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
                  setLightboxStartSlideshow(true);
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
                            setLightboxStartSlideshow(true);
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
                <SearchableMemberPicker
                  id="gallery-mobile-member-filter"
                  label=""
                  placeholder="Lọc theo thành viên (gõ tên)..."
                  members={members}
                  selectedId={memberFilterId === 'all' ? '' : memberFilterId}
                  onSelect={(id) => setMemberFilterId(id || 'all')}
                />
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <ArrowUpDown
                      className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <select
                      aria-label="Sắp xếp tư liệu"
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as MediaSortMode)}
                      className="w-full min-h-[36px] pl-8 pr-2.5 rounded-lg bg-white border border-[#D8D1C4] text-xs text-stone-900"
                    >
                      <option value="newest">Mới đăng nhất</option>
                      <option value="year_desc">Năm chụp: Mới → Cũ</option>
                      <option value="year_asc">Năm chụp: Cũ → Mới</option>
                      <option value="people">Nhiều người nhất</option>
                      <option value="oldest">Thứ tự cũ nhất</option>
                    </select>
                  </div>
                  {(memberFilterId !== 'all' || categoryFilter !== 'all' || search.trim() || sortMode !== 'newest') && (
                    <button
                      type="button"
                      onClick={() => {
                        setMemberFilterId('all');
                        setCategoryFilter('all');
                        setSearch('');
                        setSortMode('newest');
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
                <SearchableMemberPicker
                  id="gallery-desktop-member-filter"
                  label=""
                  placeholder="Lọc theo thành viên (gõ tên)..."
                  members={members}
                  selectedId={memberFilterId === 'all' ? '' : memberFilterId}
                  onSelect={(id) => setMemberFilterId(id || 'all')}
                />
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
                <div className="relative">
                  <ArrowUpDown
                    className="w-3 h-3 text-stone-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <select
                    aria-label="Sắp xếp thư viện"
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as MediaSortMode)}
                    className="min-h-[28px] pl-6 pr-2 rounded border border-[#D8D1C4] bg-[#FAF8F4] text-[11px] font-medium text-stone-700 cursor-pointer"
                  >
                    <option value="newest">Mới đăng nhất</option>
                    <option value="year_desc">Năm chụp: Mới → Cũ</option>
                    <option value="year_asc">Năm chụp: Cũ → Mới</option>
                    <option value="people">Nhiều người nhất</option>
                    <option value="oldest">Thứ tự cũ nhất</option>
                  </select>
                </div>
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
                          setLightboxStartSlideshow(false);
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
                        ) : thumb && !brokenThumbIds[item.id] ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenThumbIds((prev) =>
                                prev[item.id] ? prev : { ...prev, [item.id]: true }
                              )
                            }
                            className={`w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ${
                              video ? 'opacity-85' : ''
                            }`}
                          />
                        ) : brokenThumbIds[item.id] ? (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-4 bg-stone-100 text-stone-600 text-center">
                            <AlertTriangle className="w-6 h-6 text-amber-600" aria-hidden="true" />
                            <span className="text-xs font-medium text-stone-700">
                              Không tải được ảnh
                            </span>
                            <span className="text-[11px] text-stone-500 line-clamp-1">
                              {item.title}
                            </span>
                          </div>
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
                              isAvatar={avatarIdSet.has(item.id)}
                              r2PublicBaseUrl={r2Base}
                              onEdit={(it) => {
                                setEditingMedia(it);
                                setUploadModalOpen(true);
                              }}
                              onDelete={onDeleteMedia}
                              onChangeVisibility={async (it, vis) => {
                                await onSaveMedia({ ...it, visibility: vis });
                              }}
                              onToggleAvatarType={handleToggleAvatarType}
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

      {/* Shared High-Resolution Zoomable Lightbox (Pinch, Wheel, Pan, Rotate, Focus-to-Face, Filmstrip) */}
      {lightboxId && (
        <MediaLightbox
          items={visibleMedia}
          activeId={lightboxId}
          members={members}
          r2PublicBaseUrl={r2Base}
          initialSlideshow={lightboxStartSlideshow}
          canEditItem={canEditItem}
          targetPhotoMemberId={memberFilterId !== 'all' ? memberFilterId : undefined}
          onChangeActiveId={(nextId) => setLightboxId(nextId)}
          onClose={() => {
            setLightboxId(null);
            setLightboxStartSlideshow(false);
          }}
          onSelectProfile={(mid) => {
            onSelectProfile(mid);
            if (!asPage) onClose();
          }}
          onSaveMedia={onSaveMedia}
          onEditItem={(it) => {
            setEditingMedia(it);
            setUploadModalOpen(true);
          }}
          onSetMemberPhoto={onSetMemberPhoto}
          onFeedback={(msg) => setFeedback(msg)}
        />
      )}
    </div>
  );
};
