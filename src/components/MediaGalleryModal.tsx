import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CloudCog,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Layers,
  Link as LinkIcon,
  Lock,
  MapPin,
  Pencil,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  Album,
  DocumentCategory,
  MediaItem,
  MediaType,
  MediaVisibility,
  Member,
  UserRoleTier,
} from '../types/genealogy';
import { getMemberById, normalizeVietnamese } from '../utils/genealogy';
import {
  DOC_CATEGORY_LABELS,
  canUseAsProfileImage,
  detectDocumentFormat,
  detectMediaSource,
  formatDocCategoryLabel,
  formatVideoDuration,
  getDocumentPreviewUrl,
  getMediaThumbnailUrl,
  isDocumentMedia,
  isVideoMedia,
  parseFaceTags,
  parseVideoPlayback,
  serializeFaceTags,
  type FaceTagPin,
} from '../utils/phase3Tools';
import {
  MEDIA_UPLOAD_ENDPOINT_SETTING_KEY,
  R2_PUBLIC_BASE_SETTING_KEY,
  buildAlbumDedupKey,
  isAvatarMediaItem,
  normalizeMediaLinkInput,
  planAlbumDeduplication,
  planPrivatizeAvatarMedia,
  processAndUploadMediaFile,
  sanitizeImageOrMediaUrl,
  type MediaStorageConfig,
} from '../utils/mediaTools';
import { canViewMediaItem } from '../utils/rbacTools';
import { formatRoleTierLabel } from '../utils/syncEngine';
import { sanitizeExternalUrl, sanitizeId } from '../utils/validation';

interface MediaGalleryModalProps {
  albums: Album[];
  media: MediaItem[];
  members: Member[];
  initialMemberId?: string;
  canManage: boolean;
  roleTier?: UserRoleTier;
  isSignedIn?: boolean;
  verifiedMemberId?: string;
  storageConfig?: MediaStorageConfig;
  asPage?: boolean;
  onClose?: () => void;
  onSelectProfile: (memberId: string) => void;
  onSaveAlbum: (album: Album) => Promise<void>;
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
  members: 'Nội bộ dòng họ',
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
  storageConfig,
  asPage = false,
  onClose = () => {},
  onSelectProfile,
  onSaveAlbum,
  onDeleteAlbum,
  onSaveMedia,
  onBatchUpdateMedia,
  onBatchDeleteMedia,
  onDeleteMedia,
  onSaveSetting,
  onSetMemberPhoto,
  onDeduplicateAlbums,
  onPrivatizeAvatars,
}) => {
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<MediaCategoryFilter>('all');
  const [memberFilterId, setMemberFilterId] = useState<string>(initialMemberId ?? 'all');
  const [search, setSearch] = useState('');
  const [hideEmptyAlbums, setHideEmptyAlbums] = useState(true);
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [optimizingBusy, setOptimizingBusy] = useState<'dedup' | 'privatize' | null>(null);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [showFaceTags, setShowFaceTags] = useState(true);
  const [pinEditMode, setPinEditMode] = useState(false);
  const [pendingPinCoord, setPendingPinCoord] = useState<{ x: number; y: number } | null>(null);
  const [pinMemberPickId, setPinMemberPickId] = useState<string>(members[0]?.id ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteMediaId, setConfirmDeleteMediaId] = useState<string | null>(null);
  const [confirmDeleteAlbumId, setConfirmDeleteAlbumId] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState<'none' | 'album' | 'media' | 'storage'>('none');
  const [editingMedia, setEditingMedia] = useState<MediaItem | null>(null);
  const [uploadMode, setUploadMode] = useState<'device' | 'link'>('device');
  const [deviceUploadStatus, setDeviceUploadStatus] = useState<string | null>(null);
  const [deviceUploadError, setDeviceUploadError] = useState<string | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  // Storage Bridge Settings (GAS Parity: HienThiR2Url + MediaUploadEndpoint)
  const [draftR2Base, setDraftR2Base] = useState(storageConfig?.r2PublicBaseUrl ?? '');
  const [draftUploadEp, setDraftUploadEp] = useState(storageConfig?.uploadEndpointUrl ?? '');

  // Bulk Selection Mode (Manager / Admin)
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTargetAlbumId, setBulkTargetAlbumId] = useState('');
  const [bulkTargetVisibility, setBulkTargetVisibility] = useState<MediaVisibility>('public');
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Add Album state
  const [albumTitle, setAlbumTitle] = useState('');
  const [albumDesc, setAlbumDesc] = useState('');
  const [albumVisibility, setAlbumVisibility] = useState<MediaVisibility>('public');

  // Add/Edit Media state
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaThumbUrl, setMediaThumbUrl] = useState('');
  const [mediaCaption, setMediaCaption] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('image');
  const [mediaDocCategory, setMediaDocCategory] = useState<DocumentCategory>('GIA_PHA_CO');
  const [mediaPhotoType, setMediaPhotoType] = useState<string>('GiaDinh');
  const [mediaVisibility, setMediaVisibility] = useState<MediaVisibility>('public');
  const [mediaDuration, setMediaDuration] = useState<string>('');
  const [mediaAlbumId, setMediaAlbumId] = useState<string>(albums[0]?.id ?? '');
  const [mediaYear, setMediaYear] = useState<string>(String(new Date().getFullYear()));
  const [mediaTaggedIds, setMediaTaggedIds] = useState<string[]>(
    initialMemberId ? [initialMemberId] : []
  );
  const [tagSearch, setTagSearch] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraftR2Base(storageConfig?.r2PublicBaseUrl ?? '');
    setDraftUploadEp(storageConfig?.uploadEndpointUrl ?? '');
  }, [storageConfig?.r2PublicBaseUrl, storageConfig?.uploadEndpointUrl]);

  const effectiveRoleTier: UserRoleTier = roleTier ?? (canManage ? 'admin' : 'guest');
  const effectiveSignedIn = isSignedIn ?? canManage;
  const canUploadOwnMedia =
    canManage || (effectiveRoleTier === 'verified_member' && Boolean(verifiedMemberId));

  const accessibleAlbums = useMemo(
    () =>
      albums.filter((alb) =>
        canViewMediaItem({
          visibility: alb.visibility,
          itemMemberId: alb.memberId,
          roleTier: effectiveRoleTier,
          isSignedIn: effectiveSignedIn,
          verifiedMemberId,
        })
      ),
    [albums, effectiveRoleTier, effectiveSignedIn, verifiedMemberId]
  );

  const albumDedupPlan = useMemo(
    () => planAlbumDeduplication(albums, media),
    [albums, media]
  );

  const avatarPrivatizePlan = useMemo(
    () => planPrivatizeAvatarMedia(media, members, albums),
    [media, members, albums]
  );

  const activeMediaList = useMemo(
    () =>
      media.filter(
        (item) =>
          !item.isDeleted &&
          canViewMediaItem({
            visibility: item.visibility,
            itemMemberId: item.memberId,
            roleTier: effectiveRoleTier,
            isSignedIn: effectiveSignedIn,
            verifiedMemberId,
          })
      ),
    [media, effectiveRoleTier, effectiveSignedIn, verifiedMemberId]
  );

  const albumMediaCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of activeMediaList) {
      if (!item.albumId) continue;
      map.set(item.albumId, (map.get(item.albumId) ?? 0) + 1);
    }
    return map;
  }, [activeMediaList]);

  const emptyAlbumsCount = useMemo(
    () => accessibleAlbums.filter((alb) => (albumMediaCountMap.get(alb.id) ?? 0) === 0).length,
    [accessibleAlbums, albumMediaCountMap]
  );

  const displayedAlbums = useMemo(() => {
    if (!hideEmptyAlbums) return accessibleAlbums;
    return accessibleAlbums.filter(
      (alb) => alb.id === selectedAlbumId || (albumMediaCountMap.get(alb.id) ?? 0) > 0
    );
  }, [accessibleAlbums, hideEmptyAlbums, selectedAlbumId, albumMediaCountMap]);

  const avatarVisibleCount = useMemo(
    () =>
      activeMediaList.filter((item) => isAvatarMediaItem(item, members, albums)).length,
    [activeMediaList, members, albums]
  );

  useEffect(() => {
    setVisibleLimit(24);
  }, [selectedAlbumId, categoryFilter, memberFilterId, search]);

  const visibleMedia = useMemo(() => {
    const q = normalizeVietnamese(search);
    return activeMediaList
      .filter((item) => {
        if (selectedAlbumId !== 'all' && item.albumId !== selectedAlbumId) return false;
        const video = isVideoMedia(item);
        const doc = isDocumentMedia(item);
        const isAvatar = isAvatarMediaItem(item, members, albums);

        if (categoryFilter === 'DaiDien') {
          if (!isAvatar) return false;
        } else if (
          isAvatar &&
          item.visibility === 'private' &&
          selectedAlbumId === 'all' &&
          memberFilterId === 'all' &&
          !q
        ) {
          // Giữ Kho ảnh chung gọn gàng: ẩn ảnh đại diện riêng tư khỏi chế độ xem chung (vẫn xem được khi chọn chip "Ảnh đại diện (Riêng tư)" hoặc lọc theo thành viên)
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
        const taggedNames = item.taggedMemberIds
          .map((id) => getMemberById(members, id)?.fullName ?? '')
          .join(' ');
        const playback = parseVideoPlayback(item);
        const docLabel = doc ? formatDocCategoryLabel(item.docCategory) : '';
        const hay = normalizeVietnamese(
          `${item.title} ${item.caption ?? ''} ${item.yearTaken ?? ''} ${taggedNames} ${playback.badgeLabel} ${docLabel} ${item.fileFormat ?? ''}`
        );
        return hay.includes(q);
      })
      .sort((a, b) => (a.order ?? 1) - (b.order ?? 1));
  }, [
    activeMediaList,
    selectedAlbumId,
    categoryFilter,
    memberFilterId,
    search,
    members,
    albums,
  ]);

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

  // Keyboard slideshow navigation in Lightbox
  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxId(null);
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem, lightboxIndex, visibleMedia]);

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

  const normalizedPreview = useMemo(() => {
    if (!mediaUrl.trim()) return null;
    return normalizeMediaLinkInput(
      mediaUrl.trim(),
      mediaType,
      storageConfig?.r2PublicBaseUrl ?? ''
    );
  }, [mediaUrl, mediaType, storageConfig?.r2PublicBaseUrl]);

  const previewDetectedPlayback = useMemo(() => {
    if (!mediaUrl.trim()) return null;
    const effectiveUrl = normalizedPreview?.url || mediaUrl.trim();
    if (mediaType === 'document' || normalizedPreview?.mediaType === 'document') {
      return {
        isVideo: false,
        kind: 'external' as const,
        source: normalizedPreview?.source ?? detectMediaSource(effectiveUrl, 'document'),
        badgeLabel: `Tài liệu ${detectDocumentFormat(effectiveUrl)}`,
        watchUrl: sanitizeExternalUrl(effectiveUrl),
      };
    }
    const autoType: MediaType = isVideoMedia({
      url: effectiveUrl,
      mediaType: normalizedPreview?.mediaType ?? mediaType,
    })
      ? 'video'
      : mediaType;
    const src = normalizedPreview?.source ?? detectMediaSource(effectiveUrl, autoType);
    return parseVideoPlayback({
      url: effectiveUrl,
      mediaType: autoType,
      source: src,
      thumbUrl: mediaThumbUrl || normalizedPreview?.thumbUrl || undefined,
    });
  }, [mediaUrl, mediaType, mediaThumbUrl, normalizedPreview]);

  const filteredTagMembers = useMemo(() => {
    const q = normalizeVietnamese(tagSearch);
    const list = q
      ? members.filter((m) => normalizeVietnamese(`${m.fullName} ${m.id}`).includes(q))
      : members;
    return list.slice(0, 36);
  }, [members, tagSearch]);

  const openAddMediaForm = (itemToEdit?: MediaItem) => {
    setDeviceUploadStatus(null);
    setDeviceUploadError(null);
    if (itemToEdit) {
      setEditingMedia(itemToEdit);
      setUploadMode('link');
      setMediaTitle(itemToEdit.title);
      setMediaUrl(itemToEdit.url);
      setMediaThumbUrl(itemToEdit.thumbUrl ?? '');
      setMediaCaption(itemToEdit.caption ?? '');
      setMediaType(
        isDocumentMedia(itemToEdit)
          ? 'document'
          : isVideoMedia(itemToEdit)
            ? 'video'
            : 'image'
      );
      setMediaDocCategory(itemToEdit.docCategory ?? 'GIA_PHA_CO');
      setMediaPhotoType(itemToEdit.photoType ?? 'GiaDinh');
      setMediaVisibility(itemToEdit.visibility ?? 'public');
      setMediaDuration(itemToEdit.duration ?? '');
      setMediaAlbumId(itemToEdit.albumId ?? '');
      setMediaYear(itemToEdit.yearTaken ? String(itemToEdit.yearTaken) : '');
      setMediaTaggedIds(itemToEdit.taggedMemberIds ?? []);
    } else {
      setEditingMedia(null);
      setUploadMode(categoryFilter === 'document' ? 'link' : 'device');
      setMediaTitle('');
      setMediaUrl('');
      setMediaThumbUrl('');
      setMediaCaption('');
      setMediaType(categoryFilter === 'document' ? 'document' : 'image');
      setMediaDocCategory('GIA_PHA_CO');
      setMediaPhotoType('GiaDinh');
      setMediaVisibility('public');
      setMediaDuration('');
      setMediaAlbumId(selectedAlbumId !== 'all' ? selectedAlbumId : accessibleAlbums[0]?.id ?? '');
      setMediaYear(String(new Date().getFullYear()));
      setMediaTaggedIds(
        !canManage && verifiedMemberId
          ? [verifiedMemberId]
          : memberFilterId !== 'all'
            ? [memberFilterId]
            : []
      );
    }
    setShowAddForm('media');
    setFeedback(null);
  };

  const handleDeviceFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setDeviceUploadError(null);
    setDeviceUploadStatus(null);
    setUploadingFiles(true);

    try {
      // Single file: populate form so user can customize title, caption & tags
      if (files.length === 1) {
        const file = files[0];
        const res = await processAndUploadMediaFile(file, 'gallery', storageConfig);
        setMediaUrl(res.url);
        if (res.thumbUrl) setMediaThumbUrl(res.thumbUrl);
        setMediaType(res.mediaType);
        if (!mediaTitle.trim()) {
          const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          setMediaTitle(baseName || 'Ảnh dòng họ');
        }
        setDeviceUploadStatus(res.note);
        return;
      }

      // Batch upload (2+ files): compress & save each photo directly into current Album/Visibility
      let okCount = 0;
      const errors: string[] = [];
      const resolvedOwnerMemberId =
        !canManage && verifiedMemberId ? verifiedMemberId : mediaTaggedIds[0] || undefined;
      const resolvedTaggedIds =
        !canManage && verifiedMemberId
          ? [...new Set([verifiedMemberId, ...mediaTaggedIds])]
          : mediaTaggedIds;

      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        setDeviceUploadStatus(`Đang tối ưu và lưu ${idx + 1}/${files.length}: ${file.name}...`);
        try {
          const res = await processAndUploadMediaFile(file, 'gallery', storageConfig);
          const cleanName =
            file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() ||
            `Ảnh dòng họ ${idx + 1}`;
          const item: MediaItem = {
            id: sanitizeId(`ANH_${Date.now().toString(36)}_${idx}`),
            albumId: mediaAlbumId || undefined,
            memberId: resolvedOwnerMemberId,
            url: res.url,
            thumbUrl: res.thumbUrl || (res.mediaType === 'image' ? res.url : undefined),
            title: cleanName,
            caption: mediaCaption.trim() || undefined,
            photoType: mediaPhotoType || 'GiaDinh',
            mediaType: res.mediaType,
            source: res.source,
            yearTaken: mediaYear ? Number(mediaYear) : undefined,
            order: media.length + idx + 1,
            taggedMemberIds: resolvedTaggedIds,
            visibility: mediaVisibility,
          };
          await onSaveMedia(item);
          okCount++;
        } catch (err) {
          errors.push(
            `${file.name}: ${err instanceof Error ? err.message : 'Lỗi nén/tải lên'}`
          );
        }
      }

      setDeviceUploadStatus(null);
      if (errors.length > 0) {
        setDeviceUploadError(
          `Đã lưu ${okCount}/${files.length} tệp. Lỗi: ${errors.slice(0, 2).join(' · ')}`
        );
      } else {
        setShowAddForm('none');
        setFeedback(`Đã tải lên và tối ưu thành công ${okCount} tư liệu vào Kho ảnh dòng họ.`);
      }
    } catch (err) {
      setDeviceUploadError(
        err instanceof Error ? err.message : 'Không thể xử lý tệp tải lên.'
      );
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleSaveStorageConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveSetting) return;
    setSaving(true);
    try {
      await onSaveSetting(
        R2_PUBLIC_BASE_SETTING_KEY,
        draftR2Base.trim(),
        'Tên miền public Cloudflare R2 (tương thích bản GAS HienThiR2Url)'
      );
      await onSaveSetting(
        MEDIA_UPLOAD_ENDPOINT_SETTING_KEY,
        draftUploadEp.trim(),
        'Điểm tải lên Cloudflare R2 Worker / GAS Bridge (tùy chọn cho ảnh/video dung lượng lớn)'
      );
      setShowAddForm('none');
      setFeedback('Đã lưu cấu hình kho lưu trữ Cloudflare R2 / GAS Bridge.');
    } finally {
      setSaving(false);
    }
  };

  const toggleBulkSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkApplyAlbum = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const targets = activeMediaList
        .filter((m) => selectedIds.includes(m.id))
        .map((m) => ({ ...m, albumId: bulkTargetAlbumId || undefined }));
      if (onBatchUpdateMedia) {
        await onBatchUpdateMedia(targets);
      } else {
        for (const item of targets) await onSaveMedia(item);
      }
      setFeedback(`Đã chuyển ${targets.length} tư liệu sang Album đã chọn.`);
      setSelectedIds([]);
      setBulkMode(false);
    } finally {
      setBulkBusy(false);
    }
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

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = albumTitle.trim();
    if (!cleanTitle) return;
    const candidateKey = buildAlbumDedupKey({
      title: cleanTitle,
    });
    const duplicate = albums.find(
      (existing) => buildAlbumDedupKey(existing) === candidateKey
    );
    if (duplicate) {
      setSelectedAlbumId(duplicate.id);
      setShowAddForm('none');
      setFeedback(
        `Album "${duplicate.title}" đã tồn tại — đã chuyển tới Album hiện có để tránh tạo trùng lặp.`
      );
      return;
    }
    setSaving(true);
    try {
      const next: Album = {
        id: sanitizeId(`ALB_${Date.now().toString(36)}`),
        title: cleanTitle,
        description: albumDesc.trim() || undefined,
        visibility: albumVisibility,
      };
      await onSaveAlbum(next);
      setAlbumTitle('');
      setAlbumDesc('');
      setAlbumVisibility('public');
      setShowAddForm('none');
      setFeedback(`Đã tạo Album "${next.title}" (${VISIBILITY_LABELS[next.visibility]}).`);
    } finally {
      setSaving(false);
    }
  };

  const handleRunDeduplicateAlbums = async () => {
    if (!onDeduplicateAlbums) return;
    setOptimizingBusy('dedup');
    try {
      const res = await onDeduplicateAlbums();
      setSelectedAlbumId('all');
      setFeedback(
        res.removedAlbums > 0
          ? `Đã gộp ${res.removedAlbums} Album trùng lặp và chuyển ${res.remappedMedia} tư liệu về Album chuẩn.`
          : 'Không phát hiện Album nào bị trùng lặp.'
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

  const handleSaveMediaForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaTitle.trim() || !mediaUrl.trim()) return;
    const normalized = normalizeMediaLinkInput(
      mediaUrl.trim(),
      mediaType,
      storageConfig?.r2PublicBaseUrl ?? ''
    );
    const cleanUrl = sanitizeImageOrMediaUrl(normalized.url, {
      allowDataImage: true,
      allowR2: true,
      allowLocalAsset: true,
    });
    if (!cleanUrl) {
      setDeviceUploadError(
        'Đường dẫn không hợp lệ. Hãy tải ảnh từ máy hoặc dán link https:// / Google Drive / YouTube / R2.'
      );
      return;
    }
    setSaving(true);
    setDeviceUploadError(null);
    try {
      const detectedVideo =
        mediaType !== 'document' &&
        isVideoMedia({ url: cleanUrl, mediaType: normalized.mediaType });
      const finalType: MediaType =
        mediaType === 'document' || normalized.mediaType === 'document'
          ? 'document'
          : detectedVideo
            ? 'video'
            : 'image';
      const finalSource = normalized.source || detectMediaSource(cleanUrl, finalType);
      const playback = parseVideoPlayback({
        url: cleanUrl,
        mediaType: finalType,
        source: finalSource,
        thumbUrl: mediaThumbUrl.trim() || normalized.thumbUrl || undefined,
      });

      const resolvedOwnerMemberId =
        !canManage && verifiedMemberId
          ? verifiedMemberId
          : mediaTaggedIds[0] || editingMedia?.memberId || undefined;
      const resolvedTaggedIds =
        !canManage && verifiedMemberId
          ? [...new Set([verifiedMemberId, ...mediaTaggedIds])]
          : mediaTaggedIds;

      const next: MediaItem = {
        id: editingMedia
          ? editingMedia.id
          : sanitizeId(`${finalType === 'document' ? 'DOC' : 'ANH'}_${Date.now().toString(36)}`),
        albumId: mediaAlbumId || undefined,
        memberId: resolvedOwnerMemberId,
        url: cleanUrl,
        thumbUrl:
          mediaThumbUrl.trim() ||
          normalized.thumbUrl ||
          (finalType === 'image'
            ? cleanUrl
            : finalType === 'video'
              ? playback.autoThumbUrl
              : undefined),
        title: mediaTitle.trim(),
        caption: mediaCaption.trim() || undefined,
        photoType: finalType === 'document' ? 'TuLieu' : mediaPhotoType || 'GiaDinh',
        mediaType: finalType,
        docCategory: finalType === 'document' ? mediaDocCategory : undefined,
        fileFormat: finalType === 'document' ? detectDocumentFormat(cleanUrl) : undefined,
        source: finalSource,
        duration: finalType === 'video' ? formatVideoDuration(mediaDuration) || undefined : undefined,
        yearTaken: mediaYear ? Number(mediaYear) : undefined,
        order: editingMedia ? editingMedia.order : media.length + 1,
        taggedMemberIds: resolvedTaggedIds,
        faceTagsJson: editingMedia?.faceTagsJson,
        visibility: mediaVisibility,
      };
      await onSaveMedia(next);
      setShowAddForm('none');
      setEditingMedia(null);
      setFeedback(
        editingMedia
          ? `Đã cập nhật tư liệu "${next.title}".`
          : `Đã lưu "${next.title}" (${VISIBILITY_LABELS[next.visibility]}) vào Kho Tư liệu.`
      );
    } finally {
      setSaving(false);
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
  };

  const handleConfirmAddPin = async () => {
    if (!lightboxItem || !pendingPinCoord || !pinMemberPickId) return;
    const picked = getMemberById(members, pinMemberPickId);
    if (!picked) return;
    const existing = parseFaceTags(lightboxItem.faceTagsJson).filter(
      (p) => p.id !== picked.id
    );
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

  const handleRemovePin = async (memberId: string) => {
    if (!lightboxItem) return;
    const nextPins = parseFaceTags(lightboxItem.faceTagsJson).filter((p) => p.id !== memberId);
    await onSaveMedia({
      ...lightboxItem,
      faceTagsJson: serializeFaceTags(nextPins),
    });
    setFeedback('Đã gỡ ghim nhãn khuôn mặt.');
  };

  const toggleTagMember = (id: string) => {
    setMediaTaggedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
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
        {/* Header */}
        <div className="bg-white border-b border-[#EFECE4] px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 truncate">
              Kho Tư liệu Ảnh, Video & Tài liệu
            </h2>
            <p className="text-xs text-stone-500 mt-0.5 tabular-nums truncate">
              {counts.images} ảnh · {counts.videos} video · {counts.documents} tài liệu · {accessibleAlbums.length} album · Quyền xem:{' '}
              <span className="font-medium text-emerald-900">
                {formatRoleTierLabel(effectiveRoleTier)}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canManage && onSaveSetting && (
              <button
                type="button"
                title="Cấu hình kho lưu trữ Cloudflare R2 / GAS Bridge"
                aria-label="Cấu hình lưu trữ ảnh & video"
                onClick={() =>
                  setShowAddForm((prev) => (prev === 'storage' ? 'none' : 'storage'))
                }
                className={`min-h-[36px] min-w-[36px] px-2.5 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  showAddForm === 'storage'
                    ? 'bg-emerald-950 border-emerald-950 text-white'
                    : 'border-[#D8D1C4] bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <CloudCog className="w-4 h-4" aria-hidden="true" />
                <span className="hidden md:inline">Kho R2</span>
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() =>
                  setShowAddForm((prev) => (prev === 'album' ? 'none' : 'album'))
                }
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm Album</span>
              </button>
            )}
            {canUploadOwnMedia && (
              <button
                type="button"
                data-testid="media-add-btn"
                onClick={() =>
                  showAddForm === 'media' && !editingMedia
                    ? setShowAddForm('none')
                    : openAddMediaForm()
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{canManage ? 'Tải ảnh / Thêm tư liệu' : 'Đăng ảnh hồ sơ'}</span>
              </button>
            )}
            {!asPage && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng thư viện ảnh"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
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

          {/* Manager/Admin Optimization Banner: Deduplicate Albums & Privatize Avatars */}
          {canManage &&
            (albumDedupPlan.removedAlbumIds.length > 0 ||
              avatarPrivatizePlan.changedItems.length > 0 ||
              avatarPrivatizePlan.avatarAlbumsToPrivatize.length > 0) && (
              <div className="rounded-xl border border-amber-900/25 bg-amber-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs text-amber-950">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                    <span>Gợi ý tối ưu Kho ảnh (đồng bộ chuẩn GAS)</span>
                  </p>
                  <p className="text-amber-900/90">
                    {albumDedupPlan.removedAlbumIds.length > 0 && (
                      <span>
                        Phát hiện <strong>{albumDedupPlan.removedAlbumIds.length}</strong> Album trùng tên.{' '}
                      </span>
                    )}
                    {(avatarPrivatizePlan.changedItems.length > 0 ||
                      avatarPrivatizePlan.avatarAlbumsToPrivatize.length > 0) && (
                      <span>
                        Có <strong>{avatarPrivatizePlan.changedItems.length}</strong> ảnh đại diện đang hiển thị công khai/nội bộ.
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {albumDedupPlan.removedAlbumIds.length > 0 && onDeduplicateAlbums && (
                    <button
                      type="button"
                      disabled={optimizingBusy !== null}
                      onClick={() => void handleRunDeduplicateAlbums()}
                      data-testid="media-dedup-albums-btn"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {optimizingBusy === 'dedup'
                          ? 'Đang gộp Album...'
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
                        data-testid="media-privatize-avatars-btn"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {optimizingBusy === 'privatize'
                            ? 'Đang cập nhật...'
                            : `Chuyển ${avatarPrivatizePlan.changedItems.length} ảnh đại diện sang Riêng tư`}
                        </span>
                      </button>
                    )}
                </div>
              </div>
            )}

          {/* Admin/Manager Create Album Form */}
          {canManage && showAddForm === 'album' && (
            <form
              onSubmit={handleCreateAlbum}
              className="bg-white border border-emerald-900/25 rounded-xl p-4 sm:p-5 space-y-3"
            >
              <h3 className="font-serif text-base font-semibold text-stone-900">
                Tạo Album tư liệu mới
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={albumTitle}
                  onChange={(e) => setAlbumTitle(e.target.value)}
                  placeholder="Tên Album (vd: Lễ Giỗ Tổ 2026)"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900"
                />
                <input
                  type="text"
                  value={albumDesc}
                  onChange={(e) => setAlbumDesc(e.target.value)}
                  placeholder="Mô tả ngắn gọn về Album"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900"
                />
                <select
                  aria-label="Phạm vi hiển thị Album"
                  value={albumVisibility}
                  onChange={(e) => setAlbumVisibility(e.target.value as MediaVisibility)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900 bg-white"
                >
                  <option value="public">Công khai (Khách &amp; toàn họ)</option>
                  <option value="members">Nội bộ (Tài khoản đã đăng nhập)</option>
                  <option value="private">Riêng tư (Chỉ Quản lý / Admin)</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu Album'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm('none')}
                  className="px-3 py-2 rounded-lg border border-[#D8D1C4] text-xs font-medium text-stone-700 cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          {/* Storage Configuration Drawer (Cloudflare R2 / GAS Upload Bridge) */}
          {canManage && showAddForm === 'storage' && onSaveSetting && (
            <form
              onSubmit={handleSaveStorageConfig}
              className="bg-white border border-emerald-900/25 rounded-xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-base font-semibold text-stone-900">
                    Cấu hình Lưu trữ Ảnh &amp; Video (Cloudflare R2 / GAS Bridge)
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Đồng bộ thông số <code className="font-mono">HienThiR2Url</code> từ bản GAS. Khi chưa cấu hình máy chủ tải lên, ảnh tải từ máy tính/điện thoại vẫn tự động nén WebP tối ưu.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-stone-700">
                    Tên miền public Cloudflare R2 (HienThiR2Url)
                  </span>
                  <input
                    type="url"
                    value={draftR2Base}
                    onChange={(e) => setDraftR2Base(e.target.value)}
                    placeholder="https://pub-xxxx.r2.dev"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-xs text-stone-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-stone-700">
                    Endpoint tải ảnh/video trực tiếp (Worker / GAS Bridge)
                  </span>
                  <input
                    type="url"
                    value={draftUploadEp}
                    onChange={(e) => setDraftUploadEp(e.target.value)}
                    placeholder="https://upload.domain.com/upload (tùy chọn)"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-xs text-stone-900"
                  />
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu cấu hình lưu trữ'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm('none')}
                  className="px-3 py-2 rounded-lg border border-[#D8D1C4] text-xs font-medium text-stone-700 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </form>
          )}

          {/* Create / Edit Media Form (Device Upload + Smart Link Normalizer) */}
          {canUploadOwnMedia && showAddForm === 'media' && (
            <form
              onSubmit={handleSaveMediaForm}
              data-testid="media-upload-studio"
              className="bg-white border border-emerald-900/25 rounded-xl p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif text-base font-semibold text-stone-900">
                  {editingMedia
                    ? `Chỉnh sửa tư liệu (${editingMedia.id})`
                    : 'Tải ảnh từ Máy tính / Điện thoại hoặc Dán link (Drive / YouTube / R2)'}
                </h3>
                {!editingMedia && (
                  <div className="inline-flex rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] p-0.5 text-xs font-medium">
                    <button
                      type="button"
                      data-testid="media-mode-device"
                      onClick={() => {
                        setUploadMode('device');
                        setDeviceUploadError(null);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer ${
                        uploadMode === 'device'
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-700 hover:text-stone-900'
                      }`}
                    >
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      <span>Từ Máy / Điện thoại</span>
                    </button>
                    <button
                      type="button"
                      data-testid="media-mode-link"
                      onClick={() => {
                        setUploadMode('link');
                        setDeviceUploadError(null);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer ${
                        uploadMode === 'link'
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-700 hover:text-stone-900'
                      }`}
                    >
                      <LinkIcon className="w-3 h-3" aria-hidden="true" />
                      <span>Dán link Drive / YouTube</span>
                    </button>
                  </div>
                )}
              </div>

              {deviceUploadError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
                >
                  {deviceUploadError}
                </p>
              )}
              {deviceUploadStatus && (
                <p
                  role="status"
                  className="text-xs font-medium text-emerald-950 bg-emerald-50 border border-emerald-900/20 rounded-lg px-3 py-2 flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
                  <span>{deviceUploadStatus}</span>
                </p>
              )}

              {/* Device / Mobile Single or Batch Upload Dropzone */}
              {uploadMode === 'device' && !editingMedia && (
                <div className="rounded-xl border-2 border-dashed border-[#D8D1C4] bg-[#FAF8F4] p-4 space-y-2.5 text-center">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 cursor-pointer min-h-[40px]">
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {uploadingFiles
                        ? 'Đang nén & tối ưu...'
                        : 'Chọn 1 hoặc nhiều ảnh từ Máy tính / Điện thoại'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept={storageConfig?.uploadEndpointUrl ? 'image/*,video/*' : 'image/*'}
                      disabled={uploadingFiles}
                      data-testid="media-batch-file-input"
                      onChange={(e) => {
                        void handleDeviceFilesSelected(e.target.files);
                        e.currentTarget.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-stone-600 leading-relaxed max-w-xl mx-auto">
                    Chọn <strong>1 ảnh</strong> để đặt tiêu đề &amp; gắn thẻ chi tiết, hoặc chọn{' '}
                    <strong>nhiều ảnh cùng lúc</strong> để tự động nén WebP siêu nhẹ và tải hàng loạt vào Album đang chọn. Đối với Video dung lượng lớn, hãy chuyển sang tab{' '}
                    <strong>Dán link Drive / YouTube</strong> hoặc cấu hình Kho R2.
                  </p>
                  {mediaUrl && mediaType === 'image' && (
                    <div className="pt-2 flex items-center justify-center">
                      <img
                        src={mediaUrl}
                        alt="Ảnh vừa chọn"
                        className="max-h-36 rounded-lg border border-[#D8D1C4] shadow-xs object-contain"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Smart Link Auto-Conversion Badge */}
              {normalizedPreview?.convertedNote && uploadMode === 'link' && (
                <p className="text-[11px] font-medium text-emerald-900 bg-emerald-950/[0.04] border border-emerald-900/15 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
                  <span>{normalizedPreview.convertedNote}</span>
                  {previewDetectedPlayback && (
                    <span className="font-semibold text-amber-900">
                      {previewDetectedPlayback.badgeLabel}
                    </span>
                  )}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={mediaTitle}
                  onChange={(e) => setMediaTitle(e.target.value)}
                  placeholder="Tiêu đề ảnh / video / tài liệu *"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900"
                />
                <input
                  type="text"
                  required
                  value={mediaUrl.startsWith('data:') ? '(Ảnh đã nén tối ưu sẵn sàng lưu)' : mediaUrl}
                  readOnly={mediaUrl.startsWith('data:') && uploadMode === 'device'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMediaUrl(val);
                    if (isDocumentMedia({ url: val })) setMediaType('document');
                    else if (isVideoMedia({ url: val })) setMediaType('video');
                  }}
                  placeholder={
                    uploadMode === 'device'
                      ? 'Hoặc dán trực tiếp link Google Drive / YouTube...'
                      : 'Dán link Google Drive, YouTube, Cloudflare R2, PDF...'
                  }
                  className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Chọn Album"
                    value={mediaAlbumId}
                    onChange={(e) => setMediaAlbumId(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-xs text-stone-900 bg-white"
                  >
                    <option value="">Không thuộc Album cụ thể</option>
                    {accessibleAlbums.map((alb) => (
                      <option key={alb.id} value={alb.id}>
                        {alb.title}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Phạm vi hiển thị tư liệu"
                    value={mediaVisibility}
                    onChange={(e) => setMediaVisibility(e.target.value as MediaVisibility)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-xs text-stone-900 bg-white"
                  >
                    <option value="public">Công khai (Khách &amp; toàn họ)</option>
                    <option value="members">Nội bộ (Đã đăng nhập)</option>
                    <option value="private">Riêng tư (Chính chủ / Quản lý)</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    aria-label="Loại tư liệu"
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value as MediaType)}
                    className="min-h-[40px] px-2.5 rounded-lg border border-[#D8D1C4] text-xs text-stone-900 bg-white"
                  >
                    <option value="image">Hình ảnh</option>
                    <option value="video">Video</option>
                    <option value="document">Tài liệu lưu trữ</option>
                  </select>
                  {mediaType === 'document' ? (
                    <select
                      aria-label="Phân loại tài liệu"
                      value={mediaDocCategory}
                      onChange={(e) =>
                        setMediaDocCategory(e.target.value as DocumentCategory)
                      }
                      className="min-h-[40px] px-2.5 rounded-lg border border-[#D8D1C4] text-xs text-stone-900 bg-white"
                    >
                      {(Object.keys(DOC_CATEGORY_LABELS) as DocumentCategory[]).map((key) => (
                        <option key={key} value={key}>
                          {DOC_CATEGORY_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      aria-label="Phân loại ảnh"
                      value={mediaPhotoType}
                      onChange={(e) => setMediaPhotoType(e.target.value)}
                      className="min-h-[40px] px-2.5 rounded-lg border border-[#D8D1C4] text-xs text-stone-900 bg-white"
                    >
                      <option value="GiaDinh">Gia đình</option>
                      <option value="CaNhan">Cá nhân</option>
                      <option value="SuKien">Sự kiện</option>
                      <option value="TuLieu">Tư liệu cổ</option>
                    </select>
                  )}
                  <input
                    type="number"
                    value={mediaYear}
                    onChange={(e) => setMediaYear(e.target.value)}
                    placeholder="Năm"
                    className="min-h-[40px] px-2.5 rounded-lg border border-[#D8D1C4] text-xs text-stone-900 tabular-nums"
                  />
                </div>
                {mediaType === 'video' && (
                  <>
                    <input
                      type="url"
                      value={mediaThumbUrl}
                      onChange={(e) => setMediaThumbUrl(e.target.value)}
                      placeholder="Ảnh bìa Video (tự lấy nếu là YouTube)"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900"
                    />
                    <input
                      type="text"
                      value={mediaDuration}
                      onChange={(e) => setMediaDuration(e.target.value)}
                      placeholder="Thời lượng (vd: 05:18 hoặc 318 giây)"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900 font-mono"
                    />
                  </>
                )}
              </div>

              <textarea
                rows={2}
                value={mediaCaption}
                onChange={(e) => setMediaCaption(e.target.value)}
                placeholder="Chú thích bối cảnh, địa điểm, sự kiện..."
                className="w-full p-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900"
              />

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-stone-600">
                    Gắn thẻ thành viên trong ảnh/video ({mediaTaggedIds.length} người):
                  </p>
                  <input
                    type="search"
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    placeholder="Lọc tên thành viên..."
                    className="min-h-[32px] px-2.5 rounded-lg border border-[#D8D1C4] text-xs bg-[#FAF8F4]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4]">
                  {filteredTagMembers.map((m) => {
                    const checked = mediaTaggedIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleTagMember(m.id)}
                        className={`px-2.5 py-1 rounded text-xs transition-colors cursor-pointer ${
                          checked
                            ? 'bg-emerald-900 text-white'
                            : 'bg-white border border-[#D8D1C4] text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {m.fullName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : editingMedia ? 'Cập nhật tư liệu' : 'Lưu vào Kho tư liệu'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm('none');
                    setEditingMedia(null);
                  }}
                  className="px-3 py-2 rounded-lg border border-[#D8D1C4] text-xs font-medium text-stone-700 cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          {/* Filters Row */}
          <div className="bg-white border border-[#E6E1D6] rounded-xl p-4 space-y-3">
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
                  placeholder="Tìm theo tiêu đề, chú thích, người trong ảnh..."
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-sm text-stone-900 focus:outline-none focus:border-emerald-800"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Lọc theo thành viên trong ảnh"
                  value={memberFilterId}
                  onChange={(e) => setMemberFilterId(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-sm text-stone-900"
                >
                  <option value="all">Tất cả thành viên</option>
                  {members.map((m) => (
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

            {/* Album Selector Tabs + Sub-category quick toggles */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedAlbumId('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    selectedAlbumId === 'all'
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  Tất cả Album ({counts.total})
                </button>
                {displayedAlbums.map((alb) => {
                  const count = albumMediaCountMap.get(alb.id) ?? 0;
                  const active = selectedAlbumId === alb.id;
                  return (
                    <div key={alb.id} className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedAlbumId(alb.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-900 text-white'
                            : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        {alb.visibility === 'private' && <Lock className="w-3 h-3 opacity-80" />}
                        {alb.visibility === 'members' && <Users className="w-3 h-3 opacity-80" />}
                        <span>
                          {alb.title} ({count})
                        </span>
                      </button>
                      {canManage && onDeleteAlbum && active && (
                        confirmDeleteAlbumId === alb.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteAlbum(alb.id);
                              setSelectedAlbumId('all');
                              setConfirmDeleteAlbumId(null);
                              setFeedback(`Đã xóa Album "${alb.title}".`);
                            }}
                            className="px-2 py-1.5 rounded-lg bg-red-700 text-white text-[11px] font-medium cursor-pointer"
                          >
                            Xác nhận xóa
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Xóa album ${alb.title}`}
                            onClick={() => setConfirmDeleteAlbumId(alb.id)}
                            className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>
                  );
                })}
                {emptyAlbumsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setHideEmptyAlbums((prev) => !prev)}
                    className="px-2.5 py-1.5 rounded-lg border border-dashed border-[#D8D1C4] text-[11px] font-medium text-stone-500 hover:text-stone-800 whitespace-nowrap cursor-pointer"
                  >
                    {hideEmptyAlbums
                      ? `+ Hiện ${emptyAlbumsCount} album trống`
                      : 'Ẩn album trống'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    { id: 'GiaDinh', label: 'Gia đình' },
                    { id: 'CaNhan', label: 'Cá nhân' },
                    { id: 'SuKien', label: 'Sự kiện' },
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

            {/* Bulk Management Action Bar */}
            {canManage && bulkMode && (
              <div className="pt-3 border-t border-[#EFECE4] flex flex-wrap items-center justify-between gap-2.5 text-xs">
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
                        aria-label="Chuyển tới Album"
                        value={bulkTargetAlbumId}
                        onChange={(e) => setBulkTargetAlbumId(e.target.value)}
                        className="min-h-[32px] px-2 rounded-lg border border-[#D8D1C4] bg-white text-xs"
                      >
                        <option value="">Bỏ khỏi Album</option>
                        {accessibleAlbums.map((alb) => (
                          <option key={alb.id} value={alb.id}>
                            {alb.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => void handleBulkApplyAlbum()}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-800 cursor-pointer"
                      >
                        Chuyển Album
                      </button>
                    </div>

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
                        <option value="members">Nội bộ</option>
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
          </div>

          {/* Media Grid */}
          {visibleMedia.length === 0 ? (
            <div className="bg-white border border-[#E6E1D6] rounded-xl p-10 text-center space-y-2">
              <ImageIcon className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-stone-700">
                Chưa có tư liệu phù hợp với bộ lọc hiện tại.
              </p>
              {(selectedAlbumId !== 'all' || categoryFilter !== 'all' || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAlbumId('all');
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
                const album = albums.find((a) => a.id === item.albumId);
                const doc = isDocumentMedia(item);
                const video = isVideoMedia(item);
                const playback = parseVideoPlayback(item);
                const thumb = getMediaThumbnailUrl(item);
                const pinCount = parseFaceTags(item.faceTagsJson).length;
                const durationLabel = formatVideoDuration(item.duration);
                const docFormat = item.fileFormat || detectDocumentFormat(item.url);

                const isBulkSelected = selectedIds.includes(item.id);
                return (
                  <article
                    key={item.id}
                    className={`bg-white border rounded-xl overflow-hidden flex flex-col transition-colors ${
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
                        setPinEditMode(false);
                        setPendingPinCoord(null);
                      }}
                      className={`relative aspect-4/3 overflow-hidden text-left group cursor-pointer ${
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

                      {/* Video Play Overlay */}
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

                      {/* Face-tag pin indicator on photos */}
                      {!video && !doc && pinCount > 0 && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-stone-950/75 text-white text-[11px] font-medium inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-amber-300" aria-hidden="true" />
                          <span>{pinCount} nhãn mặt</span>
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
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {album && (
                              <p className="text-[11px] font-medium text-amber-900 truncate">
                                {album.title}
                              </p>
                            )}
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
                          </div>
                          {(canManage ||
                            (Boolean(verifiedMemberId) && item.memberId === verifiedMemberId)) && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                aria-label={`Sửa ${item.title}`}
                                onClick={() => openAddMediaForm(item)}
                                className="p-1 rounded text-stone-500 hover:text-emerald-900 hover:bg-stone-100 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {onDeleteMedia && (
                                confirmDeleteMediaId === item.id ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteMedia(item.id);
                                      setConfirmDeleteMediaId(null);
                                      setFeedback(`Đã xóa tư liệu "${item.title}".`);
                                    }}
                                    className="px-2 py-0.5 rounded bg-red-700 text-white text-[10px] font-medium cursor-pointer"
                                  >
                                    Xóa
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    aria-label={`Xóa ${item.title}`}
                                    onClick={() => setConfirmDeleteMediaId(item.id)}
                                    className="p-1 rounded text-stone-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )
                              )}
                            </div>
                          )}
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
                                  onClose();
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

      {/* Lightbox & Video V4 Player + Interactive Face-Tag Slideshow */}
      {lightboxItem && lightboxPlayback && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
          className="fixed inset-0 z-60 bg-stone-950/90 flex items-center justify-center p-2.5 sm:p-5"
        >
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Lightbox Header */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#E6E1D6]">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-stone-500 tabular-nums">
                  {lightboxIndex + 1} / {visibleMedia.length}
                  {isDocumentMedia(lightboxItem)
                    ? ` · ${formatDocCategoryLabel(lightboxItem.docCategory)}`
                    : lightboxPlayback.isVideo
                      ? ` · Video (${lightboxPlayback.badgeLabel})`
                      : ' · Ảnh tư liệu'}
                  {lightboxItem.yearTaken ? ` · Năm ${lightboxItem.yearTaken}` : ''}
                </p>
                <h3 className="font-serif text-base sm:text-lg font-semibold text-stone-900 truncate">
                  {lightboxItem.title}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!lightboxPlayback.isVideo && !isDocumentMedia(lightboxItem) && lightboxPins.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowFaceTags((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 cursor-pointer"
                  >
                    {showFaceTags ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">
                      {showFaceTags ? `Ẩn nhãn (${lightboxPins.length})` : `Hiện nhãn (${lightboxPins.length})`}
                    </span>
                  </button>
                )}
                {canManage && !lightboxPlayback.isVideo && !isDocumentMedia(lightboxItem) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPinEditMode((prev) => !prev);
                      setPendingPinCoord(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      pinEditMode
                        ? 'bg-amber-900 text-white'
                        : 'border border-[#D8D1C4] bg-white text-stone-800 hover:bg-stone-50'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{pinEditMode ? 'Xong ghim' : 'Ghim mặt'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLightboxId(null);
                    setPinEditMode(false);
                    setPendingPinCoord(null);
                  }}
                  aria-label="Đóng xem phóng to"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Viewport */}
            <div className="relative bg-stone-950 flex items-center justify-center min-h-[260px] max-h-[58vh] overflow-hidden">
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
                    className="absolute left-2 sm:left-3 z-20 w-10 h-10 rounded-full bg-stone-950/70 hover:bg-stone-900 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Tư liệu tiếp theo"
                    onClick={() => {
                      const nextIdx = (lightboxIndex + 1) % visibleMedia.length;
                      setLightboxId(visibleMedia[nextIdx].id);
                      setPendingPinCoord(null);
                    }}
                    className="absolute right-2 sm:right-3 z-20 w-10 h-10 rounded-full bg-stone-950/70 hover:bg-stone-900 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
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
                        className="w-full h-[54vh] border-0 bg-white"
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
                      <p className="text-xs text-stone-300">
                        Nhấn nút bên dưới để mở xem hoặc tải bản gốc tài liệu lưu trữ.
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
                    className="w-full aspect-video max-h-[58vh] border-0"
                  />
                ) : lightboxPlayback.kind === 'html5' && lightboxPlayback.directUrl ? (
                  <video
                    src={lightboxPlayback.directUrl}
                    poster={lightboxItem.thumbUrl}
                    controls
                    className="max-h-[58vh] w-full"
                  />
                ) : (
                  <div className="p-8 text-center text-white space-y-3 max-w-md">
                    <Film className="w-10 h-10 text-amber-400 mx-auto" aria-hidden="true" />
                    <p className="text-sm font-medium">
                      {lightboxPlayback.kind === 'r2_relay'
                        ? 'Video lưu trên Cloudflare R2 riêng tư (r2://). Khi gắn tên miền public R2 hoặc Worker relay, clip sẽ phát trực tiếp tại đây.'
                        : 'Mở video tại nguồn gốc bên ngoài.'}
                    </p>
                    <p className="text-xs font-mono text-stone-300 break-all">
                      {lightboxPlayback.watchUrl}
                    </p>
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
                  onClick={handleImageClickForPin}
                  className={`relative inline-block max-h-[58vh] ${
                    pinEditMode ? 'cursor-crosshair' : ''
                  }`}
                >
                  <img
                    src={lightboxItem.url}
                    alt={lightboxItem.title}
                    className="max-h-[58vh] w-auto object-contain select-none"
                  />

                  {/* Face-Tag Pin Overlays */}
                  {showFaceTags &&
                    lightboxPins.map((pin) => {
                      const resolvedName = getMemberById(members, pin.id)?.fullName ?? pin.name;
                      return (
                        <div
                          key={pin.id}
                          style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 z-10 group"
                        >
                          <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-stone-950/85 border border-amber-300/70 text-white text-[11px] font-medium whitespace-nowrap shadow-md">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxId(null);
                                onSelectProfile(pin.id);
                                onClose();
                              }}
                              className="hover:underline cursor-pointer"
                            >
                              {resolvedName}
                            </button>
                            {pinEditMode && (
                              <button
                                type="button"
                                aria-label={`Gỡ nhãn ${resolvedName}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemovePin(pin.id);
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
              )}
            </div>

            {/* Inline Face-Tag Pin Picker when Admin clicked image */}
            {canManage && pinEditMode && !lightboxPlayback.isVideo && (
              <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                {pendingPinCoord ? (
                  <>
                    <span className="font-medium text-amber-950">
                      Vị trí ({pendingPinCoord.x}%, {pendingPinCoord.y}%) — Chọn người trong ảnh:
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Chọn thành viên cần ghim nhãn"
                        value={pinMemberPickId}
                        onChange={(e) => setPinMemberPickId(e.target.value)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            Đời {m.generation} · {m.fullName}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleConfirmAddPin}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 text-white font-medium cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Lưu ghim</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <span className="text-amber-950">
                    Chạm trực tiếp vào khuôn mặt trên ảnh để đặt ghim nhãn thành viên (ToaDoGanThe).
                  </span>
                )}
              </div>
            )}

            {/* Lightbox Footer Metadata & Actions */}
            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
              {lightboxItem.caption && (
                <p className="text-sm text-stone-700 leading-relaxed">{lightboxItem.caption}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Mã: <span className="font-mono text-stone-700">{lightboxItem.id}</span>
                  </span>
                  {(lightboxPlayback.isVideo || isDocumentMedia(lightboxItem)) &&
                    sanitizeExternalUrl(lightboxItem.url) && (
                      <a
                        href={sanitizeExternalUrl(lightboxItem.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-900 font-medium hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isDocumentMedia(lightboxItem) ? 'Mở tài liệu gốc' : 'Mở liên kết gốc'}
                        </span>
                      </a>
                    )}
                </div>

                {/* Admin Quick Set Avatar / Family Cover (strictly blocked for Videos!) */}
                {canManage &&
                  onSetMemberPhoto &&
                  canUseAsProfileImage(lightboxItem) &&
                  (memberFilterId !== 'all' || lightboxItem.memberId) && (
                    <div className="flex flex-wrap items-center gap-2">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-stone-800 font-medium hover:bg-stone-100 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-stone-800 font-medium hover:bg-stone-100 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-900" aria-hidden="true" />
                        <span>Đặt ảnh bìa gia đình</span>
                      </button>
                    </div>
                  )}
              </div>

              {lightboxItem.taggedMemberIds.length > 0 && (
                <div className="pt-2 border-t border-[#EFECE4] flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-stone-500">Người trong tư liệu:</span>
                  {lightboxItem.taggedMemberIds.map((mid) => {
                    const m = getMemberById(members, mid);
                    if (!m) return null;
                    return (
                      <button
                        key={mid}
                        type="button"
                        onClick={() => {
                          setLightboxId(null);
                          onSelectProfile(m.id);
                          onClose();
                        }}
                        className="px-2 py-0.5 rounded bg-emerald-900/10 font-semibold text-emerald-950 hover:underline cursor-pointer"
                      >
                        {m.fullName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
