import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  Plus,
  Search,
  Upload,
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
import { normalizeVietnamese } from '../utils/genealogy';
import {
  inspectLocalImageFile,
  isAvatarMediaItem,
  normalizeMediaLinkInput,
  processAndUploadMediaFile,
  sanitizeImageOrMediaUrl,
  sortMediaItems,
  type MediaStorageConfig,
} from '../utils/mediaTools';
import {
  DOC_CATEGORY_LABELS,
  detectDocumentFormat,
  detectMediaSource,
  formatVideoDuration,
  getMediaThumbnailUrl,
  isDocumentMedia,
  isVideoMedia,
  parseVideoPlayback,
  resolveR2MediaUrl,
} from '../utils/phase3Tools';
import { canViewMediaItem } from '../utils/rbacTools';
import { sanitizeId } from '../utils/validation';

export interface MediaUploadModalProps {
  /** Existing item if editing; null/undefined when adding new */
  editingItem?: MediaItem | null;
  /** Optional owner member ID (set when opened from ProfileView Kho ảnh) */
  ownerMemberId?: string;
  /** Show Album dropdown ONLY in personal Kho ảnh, NOT in Global Gallery */
  showAlbumField?: boolean;
  albums?: Album[];
  defaultAlbumId?: string;
  allMedia: MediaItem[];
  members: Member[];
  storageConfig?: MediaStorageConfig;
  canManage: boolean;
  roleTier?: UserRoleTier;
  isSignedIn?: boolean;
  verifiedMemberId?: string;
  fiveGenScopeIds?: ReadonlySet<string>;
  onOpenStorageConfig?: () => void;
  onSaveMedia: (item: MediaItem) => Promise<void>;
  onClose: () => void;
  onSavedFeedback?: (message: string) => void;
}

type Step1Tab = 'upload' | 'library' | 'video_doc';

export const MediaUploadModal: React.FC<MediaUploadModalProps> = ({
  editingItem = null,
  ownerMemberId,
  showAlbumField = false,
  albums = [],
  defaultAlbumId = '',
  allMedia,
  members,
  storageConfig,
  canManage,
  roleTier,
  isSignedIn = true,
  verifiedMemberId,
  fiveGenScopeIds,
  onSaveMedia,
  onClose,
  onSavedFeedback,
}) => {
  const isEditing = Boolean(editingItem);

  // Step 1 -> Step 2 progression (Edit jumps directly to Step 2)
  const [step, setStep] = useState<1 | 2>(isEditing ? 2 : 1);
  const [step1Tab, setStep1Tab] = useState<Step1Tab>('upload');

  // Uploaded / chosen media payload
  const [mediaUrl, setMediaUrl] = useState(editingItem?.url ?? '');
  const [mediaThumbUrl, setMediaThumbUrl] = useState(editingItem?.thumbUrl ?? '');
  const [mediaType, setMediaType] = useState<MediaType>(
    editingItem
      ? isDocumentMedia(editingItem)
        ? 'document'
        : isVideoMedia(editingItem)
          ? 'video'
          : 'image'
      : 'image'
  );
  const [mediaSource, setMediaSource] = useState(editingItem?.source ?? 'url');
  const [videoOrDocLink, setVideoOrDocLink] = useState('');

  // Step 2 metadata fields (hidden during Step 1 to keep UI clean!)
  const [title, setTitle] = useState(editingItem?.title ?? '');
  const [caption, setCaption] = useState(editingItem?.caption ?? '');
  const [yearTaken, setYearTaken] = useState(
    editingItem?.yearTaken ? String(editingItem.yearTaken) : String(new Date().getFullYear())
  );
  const [visibility, setVisibility] = useState<MediaVisibility>(
    editingItem?.visibility ?? (ownerMemberId ? 'members' : 'public')
  );
  const [photoType, setPhotoType] = useState(editingItem?.photoType ?? 'GiaDinh');
  const [docCategory, setDocCategory] = useState<DocumentCategory>(
    editingItem?.docCategory ?? 'GIA_PHA_CO'
  );
  const [duration, setDuration] = useState(editingItem?.duration ?? '');
  const [albumId, setAlbumId] = useState(editingItem?.albumId ?? defaultAlbumId);
  const [taggedIds, setTaggedIds] = useState<string[]>(() => {
    if (editingItem?.taggedMemberIds) return editingItem.taggedMemberIds;
    if (ownerMemberId) return [ownerMemberId];
    if (!canManage && verifiedMemberId) return [verifiedMemberId];
    return [];
  });

  // Helper search/status states
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingObjectUrl, setPendingObjectUrl] = useState<string | null>(null);
  const [step2PreviewBroken, setStep2PreviewBroken] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryLimit, setLibraryLimit] = useState(60);
  const [showPrivateOrAvatars, setShowPrivateOrAvatars] = useState(false);
  const [tagSearch, setTagSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pendingObjectUrlRef = useRef<string | null>(null);
  pendingObjectUrlRef.current = pendingObjectUrl;

  const revokePendingFile = () => {
    if (pendingObjectUrlRef.current) {
      URL.revokeObjectURL(pendingObjectUrlRef.current);
      pendingObjectUrlRef.current = null;
    }
    setPendingObjectUrl(null);
    setPendingFile(null);
  };

  useEffect(() => {
    return () => {
      if (pendingObjectUrlRef.current) {
        URL.revokeObjectURL(pendingObjectUrlRef.current);
        pendingObjectUrlRef.current = null;
      }
    };
  }, []);

  const r2PublicBaseUrl = storageConfig?.r2PublicBaseUrl;

  const effectiveRoleTier: UserRoleTier =
    roleTier ?? (canManage ? 'admin' : verifiedMemberId ? 'verified_member' : 'guest');

  const canInspectPrivateLibrary =
    canManage ||
    effectiveRoleTier === 'admin' ||
    effectiveRoleTier === 'manager' ||
    Boolean(ownerMemberId && verifiedMemberId && ownerMemberId === verifiedMemberId);

  const { libraryImages, totalLibraryCount, hiddenPrivateCount } = useMemo(() => {
    const q = normalizeVietnamese(librarySearch.trim());
    const permitted = allMedia.filter((item) => {
      if (item.isDeleted || isVideoMedia(item) || isDocumentMedia(item)) return false;
      if (
        !canViewMediaItem({
          visibility: item.visibility,
          itemMemberId: item.memberId,
          itemTaggedMemberIds: item.taggedMemberIds,
          roleTier: effectiveRoleTier,
          isSignedIn,
          verifiedMemberId,
          fiveGenScopeIds,
        })
      ) {
        return false;
      }
      return true;
    });

    const isPrivateOrAvatar = (item: MediaItem) =>
      item.visibility === 'private' ||
      isAvatarMediaItem(item, members, albums, r2PublicBaseUrl);

    const hiddenCount = permitted.filter(isPrivateOrAvatar).length;
    const filteredByPrivacy =
      showPrivateOrAvatars && canInspectPrivateLibrary
        ? permitted
        : permitted.filter((item) => !isPrivateOrAvatar(item));

    const filteredByQuery = filteredByPrivacy.filter((item) => {
      if (!q) return true;
      return normalizeVietnamese(
        `${item.title} ${item.caption ?? ''} ${item.yearTaken ?? ''}`
      ).includes(q);
    });

    const sorted = sortMediaItems(filteredByQuery, 'newest');

    return {
      libraryImages: sorted.slice(0, libraryLimit),
      totalLibraryCount: sorted.length,
      hiddenPrivateCount: hiddenCount,
    };
  }, [
    allMedia,
    librarySearch,
    libraryLimit,
    effectiveRoleTier,
    isSignedIn,
    verifiedMemberId,
    fiveGenScopeIds,
    members,
    albums,
    r2PublicBaseUrl,
    showPrivateOrAvatars,
    canInspectPrivateLibrary,
  ]);

  const taggedMembersList = useMemo(() => {
    const byId = new Map(members.map((m) => [m.id, m]));
    return taggedIds
      .map((id) => byId.get(id))
      .filter((m): m is Member => Boolean(m && !m.isDeleted));
  }, [members, taggedIds]);

  const tagSearchSuggestions = useMemo(() => {
    const q = normalizeVietnamese(tagSearch.trim());
    if (!q) return [];
    const taggedSet = new Set(taggedIds);
    return members
      .filter(
        (m) =>
          !m.isDeleted &&
          !taggedSet.has(m.id) &&
          normalizeVietnamese(`${m.fullName} ${m.id}`).includes(q)
      )
      .slice(0, 10);
  }, [members, tagSearch, taggedIds]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setErrorMsg(null);
    setStatusNote(null);
    setBusy(true);

    try {
      // Single file -> inspect locally first & move cleanly to Step 2 (zero orphan R2 uploads on Cancel!)
      if (files.length === 1) {
        const file = files[0];
        const info = await inspectLocalImageFile(file, Boolean(storageConfig?.uploadEndpointUrl));
        revokePendingFile();
        setPendingFile(file);
        setPendingObjectUrl(info.objectUrl);
        setMediaUrl(info.objectUrl);
        setMediaThumbUrl(info.objectUrl);
        setMediaType('image');
        setMediaSource(storageConfig?.uploadEndpointUrl ? 'r2' : 'url');
        setStep2PreviewBroken(false);
        if (!title.trim()) {
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          setTitle(cleanName || 'Ảnh kỷ niệm dòng họ');
        }
        setStatusNote(
          `Ảnh đã sẵn sàng (${info.width}×${info.height}px · ${info.sizeKB} KB). Sẽ tự động nén WebP sắc nét khi bạn nhấn Lưu vào Kho ảnh.`
        );
        setStep(2);
        return;
      }

      // Batch upload (2+ photos) -> compress & save directly with default settings
      let okCount = 0;
      const errs: string[] = [];
      const resolvedOwner =
        ownerMemberId || (!canManage && verifiedMemberId ? verifiedMemberId : undefined);
      const resolvedTags = resolvedOwner
        ? [...new Set([resolvedOwner, ...taggedIds])]
        : taggedIds;

      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        setStatusNote(`Đang nén và lưu ảnh ${idx + 1}/${files.length}: ${file.name}...`);
        try {
          const res = await processAndUploadMediaFile(file, 'gallery', storageConfig);
          const cleanName =
            file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() ||
            `Ảnh kỷ niệm ${idx + 1}`;
          await onSaveMedia({
            id: sanitizeId(`ANH_${Date.now().toString(36)}_${idx}`),
            albumId: showAlbumField ? albumId || undefined : undefined,
            memberId: resolvedOwner,
            url: res.url,
            thumbUrl:
              res.thumbUrl ||
              (res.mediaType === 'image' && !res.url.startsWith('data:image/') ? res.url : undefined),
            title: cleanName,
            photoType: 'GiaDinh',
            mediaType: res.mediaType,
            source: res.source,
            yearTaken: yearTaken ? Number(yearTaken) : undefined,
            order: allMedia.length + idx + 1,
            taggedMemberIds: resolvedTags,
            visibility,
          });
          okCount++;
        } catch (err) {
          errs.push(`${file.name}: ${err instanceof Error ? err.message : 'Lỗi tải lên'}`);
        }
      }

      if (errs.length > 0) {
        setErrorMsg(`Đã lưu ${okCount}/${files.length} ảnh. Lỗi: ${errs.slice(0, 2).join(' · ')}`);
      } else {
        onSavedFeedback?.(`Đã tải lên và lưu ${okCount} tư liệu thành công.`);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý tệp tải lên.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickFromLibrary = (picked: MediaItem) => {
    revokePendingFile();
    setMediaUrl(picked.url);
    setMediaThumbUrl(picked.thumbUrl || picked.url);
    setMediaType('image');
    setMediaSource(picked.source || 'url');
    setStep2PreviewBroken(false);
    if (!title.trim()) setTitle(picked.title);
    if (!caption.trim() && picked.caption) setCaption(picked.caption);
    if (picked.yearTaken) setYearTaken(String(picked.yearTaken));
    setStatusNote(`Đã chọn ảnh từ Kho: "${picked.title}"`);
    setErrorMsg(null);
    setStep(2);
  };

  const handleProceedVideoOrDoc = () => {
    const raw = videoOrDocLink.trim();
    if (!raw) {
      setErrorMsg('Hãy dán đường dẫn Video (YouTube / Google Drive) hoặc Tài liệu PDF.');
      return;
    }
    const desiredType: MediaType = mediaType === 'document' ? 'document' : 'video';
    const normalized = normalizeMediaLinkInput(
      raw,
      desiredType,
      storageConfig?.r2PublicBaseUrl ?? ''
    );
    const clean = sanitizeImageOrMediaUrl(normalized.url, {
      allowDataImage: false,
      allowR2: true,
      allowLocalAsset: true,
    });
    if (!clean) {
      setErrorMsg('Đường dẫn không hợp lệ. Chỉ hỗ trợ link https:// (YouTube, Google Drive, PDF).');
      return;
    }
    const finalType: MediaType =
      desiredType === 'document' || normalized.mediaType === 'document' ? 'document' : 'video';
    const finalSource = normalized.source || detectMediaSource(clean, finalType, r2PublicBaseUrl);
    const playback = parseVideoPlayback(
      {
        url: clean,
        mediaType: finalType,
        source: finalSource,
        thumbUrl: normalized.thumbUrl,
      },
      r2PublicBaseUrl
    );
    revokePendingFile();
    setMediaUrl(clean);
    setMediaThumbUrl(normalized.thumbUrl || playback.autoThumbUrl || '');
    setMediaType(finalType);
    setMediaSource(finalSource);
    setStep2PreviewBroken(false);
    setErrorMsg(null);
    setStatusNote(
      finalType === 'document'
        ? `Nhận diện tài liệu ${detectDocumentFormat(clean)}`
        : `Nhận diện Video: ${playback.badgeLabel}`
    );
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFile && !mediaUrl.trim()) {
      setErrorMsg('Chưa có ảnh hoặc tư liệu nào được chọn.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề ngắn cho tư liệu.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      let finalUrl = mediaUrl.trim();
      let finalThumb = mediaThumbUrl.trim();
      let finalType = mediaType;
      let finalSource = mediaSource;
      let savedNoteSuffix = '';

      if (pendingFile) {
        setStatusNote('Đang nén HD WebP & tải lên máy chủ lưu trữ...');
        const uploaded = await processAndUploadMediaFile(pendingFile, 'gallery', storageConfig);
        finalUrl = uploaded.url;
        finalThumb =
          uploaded.thumbUrl ||
          (uploaded.mediaType === 'image' && !uploaded.url.startsWith('data:image/')
            ? uploaded.url
            : '');
        finalType = uploaded.mediaType;
        finalSource = uploaded.source;
        if (uploaded.fallbackUsed) {
          savedNoteSuffix = ' (tự chuyển WebP gọn vì link công khai R2 chưa sẵn sàng)';
        }
      }

      const resolvedOwner =
        ownerMemberId ||
        editingItem?.memberId ||
        (!canManage && verifiedMemberId ? verifiedMemberId : taggedIds[0] || undefined);
      const resolvedTags =
        resolvedOwner && !taggedIds.includes(resolvedOwner)
          ? [resolvedOwner, ...taggedIds]
          : taggedIds;

      const next: MediaItem = {
        id: editingItem
          ? editingItem.id
          : sanitizeId(`${finalType === 'document' ? 'DOC' : 'ANH'}_${Date.now().toString(36)}`),
        albumId: showAlbumField ? albumId || undefined : editingItem?.albumId,
        memberId: resolvedOwner,
        url: finalUrl,
        thumbUrl:
          finalThumb ||
          (finalType === 'image' && !finalUrl.startsWith('data:image/') ? finalUrl : undefined),
        title: title.trim(),
        caption: caption.trim() || undefined,
        photoType: finalType === 'document' ? 'TuLieu' : photoType || 'GiaDinh',
        mediaType: finalType,
        docCategory: finalType === 'document' ? docCategory : undefined,
        fileFormat: finalType === 'document' ? detectDocumentFormat(finalUrl) : undefined,
        source: finalSource,
        duration: finalType === 'video' ? formatVideoDuration(duration) || undefined : undefined,
        yearTaken: yearTaken ? Number(yearTaken) : undefined,
        order: editingItem ? editingItem.order : allMedia.length + 1,
        taggedMemberIds: resolvedTags,
        faceTagsJson: editingItem?.faceTagsJson,
        visibility,
      };
      await onSaveMedia(next);
      revokePendingFile();
      onSavedFeedback?.(
        isEditing
          ? `Đã cập nhật tư liệu "${next.title}".`
          : `Đã lưu "${next.title}" vào kho ảnh thành công${savedNoteSuffix}.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu tư liệu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Chỉnh sửa tư liệu' : 'Thêm ảnh / video / tư liệu'}
      className="fixed inset-0 z-70 bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div className="bg-white border border-[#DFD8CA] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header with clear 2-step indicator */}
        <div className="px-5 py-4 border-b border-[#EFECE4] bg-[#FAF8F4] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-serif text-lg sm:text-xl font-semibold text-stone-900 truncate">
              {isEditing
                ? 'Chỉnh sửa thông tin tư liệu'
                : step === 1
                  ? 'Bước 1/2 · Chọn hoặc tải ảnh, video'
                  : 'Bước 2/2 · Thêm tiêu đề, chú thích & phân quyền'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {step === 1
                ? 'Tải ảnh từ máy tính / điện thoại, chọn từ Kho ảnh có sẵn, hoặc gắn Video / Tài liệu.'
                : 'Điền thông tin ngắn gọn để mọi người trong dòng họ dễ tra cứu.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-stone-600 hover:bg-stone-200/70 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900">
              {errorMsg}
            </div>
          )}

          {statusNote && (
            <div className="rounded-xl border border-emerald-900/20 bg-emerald-50/80 px-3.5 py-2 text-xs font-medium text-emerald-950">
              {statusNote}
            </div>
          )}

          {/* ==================== STEP 1: SELECT OR UPLOAD MEDIA ==================== */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-1.5 border-b border-[#EFECE4] pb-3">
                <button
                  type="button"
                  onClick={() => {
                    setStep1Tab('upload');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 rounded-lg text-xs font-semibold min-w-0 cursor-pointer ${
                    step1Tab === 'upload'
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    <span className="sm:hidden">Tải ảnh</span>
                    <span className="hidden sm:inline">Tải từ máy</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep1Tab('library');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 rounded-lg text-xs font-semibold min-w-0 cursor-pointer ${
                    step1Tab === 'library'
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Kho ảnh ({libraryImages.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep1Tab('video_doc');
                    setMediaType('video');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 rounded-lg text-xs font-semibold min-w-0 cursor-pointer ${
                    step1Tab === 'video_doc'
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Video / PDF</span>
                </button>
              </div>

              {step1Tab === 'upload' && (
                <div className="space-y-4">
                  <label className="block border-2 border-dashed border-emerald-900/35 rounded-2xl bg-[#FAF8F4] hover:bg-emerald-50/40 transition-colors p-6 sm:p-8 text-center cursor-pointer">
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={busy}
                      onChange={(e) => {
                        void handleFilesSelected(e.target.files);
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                    <div className="w-12 h-12 rounded-2xl bg-emerald-900/10 text-emerald-900 flex items-center justify-center mx-auto mb-3">
                      <Upload className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-stone-900">
                      {busy
                        ? 'Đang tối ưu ảnh độ phân giải cao...'
                        : 'Chạm để chọn ảnh từ Điện thoại hoặc Máy tính'}
                    </p>
                    <p className="text-xs text-stone-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                      Chọn <strong>1 ảnh</strong> để nhập tiêu đề &amp; gắn người, hoặc chọn{' '}
                      <strong>nhiều ảnh</strong> để tải hàng loạt ở độ phân giải sắc nét (tới 2400px).{' '}
                      <em>Video dài vui lòng chọn thẻ &ldquo;Video / PDF&rdquo; để dán link YouTube hoặc Google Drive.</em>
                    </p>
                  </label>

                  {/* Default visibility selector for quick batch uploads */}
                  <div className="rounded-xl border border-[#EFECE4] bg-[#FAF8F4] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-stone-600 font-medium">
                      Chế độ mặc định khi tải hàng loạt:
                    </span>
                    <select
                      aria-label="Chế độ hiển thị mặc định"
                      value={visibility}
                      onChange={(e) => setVisibility(e.target.value as MediaVisibility)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                    >
                      <option value="public">Công khai (vào Thư viện ảnh chung)</option>
                      <option value="members">Gia đình (5 đời quanh chủ hồ sơ)</option>
                      <option value="private">Riêng tư (chủ hồ sơ &amp; Quản lý)</option>
                    </select>
                  </div>
                </div>
              )}

              {step1Tab === 'library' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={librarySearch}
                        onChange={(e) => setLibrarySearch(e.target.value)}
                        placeholder="Tìm ảnh trong kho theo tiêu đề, chú thích, năm..."
                        className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs text-stone-900 focus:outline-none focus:border-emerald-900"
                      />
                    </div>
                    {canInspectPrivateLibrary && hiddenPrivateCount > 0 && (
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] text-[11px] font-medium text-stone-700 cursor-pointer shrink-0 select-none">
                        <input
                          type="checkbox"
                          checked={showPrivateOrAvatars}
                          onChange={(e) => setShowPrivateOrAvatars(e.target.checked)}
                          className="accent-emerald-900 rounded"
                        />
                        <span>Hiện ảnh đại diện / riêng tư ({hiddenPrivateCount})</span>
                      </label>
                    )}
                  </div>

                  {libraryImages.length === 0 ? (
                    <div className="rounded-xl border border-[#EFECE4] bg-[#FAF8F4] p-8 text-center space-y-2 text-xs text-stone-500">
                      <p>Chưa có ảnh công khai nào trong kho khớp từ khóa.</p>
                      {canInspectPrivateLibrary && hiddenPrivateCount > 0 && !showPrivateOrAvatars && (
                        <button
                          type="button"
                          onClick={() => setShowPrivateOrAvatars(true)}
                          className="text-emerald-900 font-semibold hover:underline cursor-pointer"
                        >
                          Bật xem {hiddenPrivateCount} ảnh đại diện / riêng tư
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[360px] overflow-y-auto pr-1">
                        {libraryImages.map((item) => {
                          const thumb =
                            getMediaThumbnailUrl(item, r2PublicBaseUrl) ||
                            resolveR2MediaUrl(item.url, r2PublicBaseUrl);
                          const isPriv = item.visibility === 'private';
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handlePickFromLibrary(item)}
                              className="group text-left rounded-xl border border-[#E6E1D6] overflow-hidden bg-white hover:border-emerald-900 transition-colors cursor-pointer"
                            >
                              <div className="relative aspect-4/3 bg-stone-100 overflow-hidden">
                                <img
                                  src={thumb}
                                  alt={item.title}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                />
                                {isPriv && (
                                  <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-900/90 text-white text-[10px] font-medium">
                                    <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                                    <span>Riêng tư</span>
                                  </span>
                                )}
                              </div>
                              <p className="px-2.5 py-1.5 text-[11px] font-medium text-stone-800 truncate">
                                {item.title}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                      {totalLibraryCount > libraryImages.length && (
                        <div className="flex justify-center">
                          <button
                            type="button"
                            onClick={() => setLibraryLimit((n) => n + 60)}
                            className="px-3.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] hover:bg-white text-xs font-medium text-stone-700 cursor-pointer"
                          >
                            Xem thêm ({totalLibraryCount - libraryImages.length} ảnh)
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {step1Tab === 'video_doc' && (
                <div className="space-y-3.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMediaType('video')}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium min-w-0 cursor-pointer ${
                        mediaType === 'video'
                          ? 'bg-amber-900 text-white'
                          : 'bg-white border border-[#D8D1C4] text-stone-700'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Video (YouTube / Drive)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaType('document')}
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium min-w-0 cursor-pointer ${
                        mediaType === 'document'
                          ? 'bg-emerald-900 text-white'
                          : 'bg-white border border-[#D8D1C4] text-stone-700'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Tài liệu PDF / Docs</span>
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="video-doc-url" className="block text-xs font-medium text-stone-700">
                      {mediaType === 'document'
                        ? 'Đường dẫn tài liệu PDF / Google Drive *'
                        : 'Đường dẫn Video YouTube hoặc Google Drive *'}
                    </label>
                    <input
                      id="video-doc-url"
                      type="url"
                      value={videoOrDocLink}
                      onChange={(e) => setVideoOrDocLink(e.target.value)}
                      placeholder={
                        mediaType === 'document'
                          ? 'https://drive.google.com/file/d/.../view'
                          : 'https://www.youtube.com/watch?v=... hoặc https://drive.google.com/...'
                      }
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm text-stone-900"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleProceedVideoOrDoc}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      <span>Tiếp tục nhập thông tin</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== STEP 2: METADATA, VISIBILITY & TAGS ==================== */}
          {step === 2 && (
            <form id="media-upload-step2-form" onSubmit={handleSubmit} className="space-y-4">
              {/* Compact preview bar with Change Media button */}
              <div className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {mediaType === 'document' ? (
                    <div className="w-16 h-12 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-900 shrink-0">
                      <FileText className="w-6 h-6" aria-hidden="true" />
                    </div>
                  ) : (mediaThumbUrl || (mediaType === 'image' && mediaUrl)) && !step2PreviewBroken ? (
                    <img
                      src={resolveR2MediaUrl(mediaThumbUrl || mediaUrl, r2PublicBaseUrl)}
                      alt="Xem trước tư liệu"
                      referrerPolicy="no-referrer"
                      onError={() => setStep2PreviewBroken(true)}
                      className="w-16 h-12 rounded-lg object-cover border border-[#D8D1C4] bg-stone-100 shrink-0"
                    />
                  ) : mediaType === 'image' ? (
                    <div className="w-16 h-12 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                      <ImageIcon className="w-5 h-5" aria-hidden="true" />
                    </div>
                  ) : (
                    <div className="w-16 h-12 rounded-lg bg-stone-900 text-amber-300 flex items-center justify-center shrink-0">
                      <Film className="w-5 h-5" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900 truncate">
                      {mediaType === 'document'
                        ? 'Tài liệu lưu trữ'
                        : mediaType === 'video'
                          ? 'Video dòng họ'
                          : step2PreviewBroken
                            ? 'Ảnh xem trước chưa tải được'
                            : 'Ảnh đã sẵn sàng'}
                    </p>
                    <p className="text-[11px] text-stone-500 truncate">
                      {isEditing
                        ? `Mã: ${editingItem?.id}`
                        : step2PreviewBroken
                          ? 'Hãy bấm "Đổi tệp khác" nếu ảnh bị lỗi hiển thị'
                          : 'Hoàn tất tiêu đề & quyền xem bên dưới'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    revokePendingFile();
                    setStep2PreviewBroken(false);
                    setStep(1);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đổi tệp khác</span>
                </button>
              </div>

              {/* Title + Year */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="m-title" className="block text-xs font-medium text-stone-700">
                    Tiêu đề tư liệu *
                  </label>
                  <input
                    id="m-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Lễ Giỗ Tổ Xuân Bính Ngọ 2026"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm text-stone-900"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="m-year" className="block text-xs font-medium text-stone-700">
                    Năm chụp / ghi nhận
                  </label>
                  <input
                    id="m-year"
                    type="number"
                    min={1800}
                    max={2100}
                    value={yearTaken}
                    onChange={(e) => setYearTaken(e.target.value)}
                    placeholder="2026"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Caption */}
              <div className="space-y-1">
                <label htmlFor="m-caption" className="block text-xs font-medium text-stone-700">
                  Chú thích / Bối cảnh bức ảnh
                </label>
                <textarea
                  id="m-caption"
                  rows={2}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Ghi chú địa điểm, sự kiện hoặc kỷ niệm gắn với bức ảnh..."
                  className="w-full p-2.5 rounded-lg border border-[#D8D1C4] text-sm"
                />
              </div>

              {/* 3-Tier Visibility Picker */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-stone-700">
                  Phạm vi hiển thị (Quyền xem) *
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'public',
                        label: 'Công khai',
                        desc: 'Hiển thị tại Thư viện ảnh chung',
                        icon: Globe,
                      },
                      {
                        id: 'members',
                        label: 'Gia đình (5 đời)',
                        desc: 'Ông bà, cha mẹ, con cháu xem',
                        icon: Users,
                      },
                      {
                        id: 'private',
                        label: 'Riêng tư',
                        desc: 'Chỉ chủ hồ sơ & Quản lý',
                        icon: Lock,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = visibility === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVisibility(opt.id)}
                        className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-900 bg-emerald-50/70 text-emerald-950'
                            : 'border-[#E6E1D6] bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{opt.label}</span>
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category / Album (Album ONLY in personal Kho ảnh!) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {mediaType === 'document' ? (
                  <div className="space-y-1">
                    <label htmlFor="m-doc-cat" className="block text-xs font-medium text-stone-700">
                      Loại tài liệu
                    </label>
                    <select
                      id="m-doc-cat"
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                    >
                      {Object.entries(DOC_CATEGORY_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : mediaType === 'video' ? (
                  <div className="space-y-1">
                    <label htmlFor="m-dur" className="block text-xs font-medium text-stone-700">
                      Thời lượng Video (tùy chọn)
                    </label>
                    <input
                      id="m-dur"
                      type="text"
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      placeholder="VD: 04:30"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm font-mono"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label htmlFor="m-photo-type" className="block text-xs font-medium text-stone-700">
                      Chủ đề ảnh
                    </label>
                    <select
                      id="m-photo-type"
                      value={photoType}
                      onChange={(e) => setPhotoType(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                    >
                      <option value="GiaDinh">Ảnh Gia đình</option>
                      <option value="CaNhan">Ảnh Cá nhân</option>
                      <option value="SuKien">Ảnh Sự kiện / Lễ giỗ</option>
                      <option value="TuLieu">Tư liệu lịch sử</option>
                    </select>
                  </div>
                )}

                {showAlbumField && (
                  <div className="space-y-1">
                    <label htmlFor="m-album" className="block text-xs font-medium text-stone-700">
                      Album trong Kho ảnh cá nhân
                    </label>
                    <select
                      id="m-album"
                      value={albumId}
                      onChange={(e) => setAlbumId(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
                    >
                      <option value="">Chưa xếp Album</option>
                      {albums.map((alb) => (
                        <option key={alb.id} value={alb.id}>
                          {alb.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Member Tagging — Shows ONLY tagged people; search on-demand to add */}
              <div className="space-y-2.5 rounded-xl border border-[#EFECE4] bg-[#FAF8F4] p-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-medium text-stone-800 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                    <span>Người đã gắn trên ảnh ({taggedMembersList.length})</span>
                  </span>
                  <div className="relative w-full sm:w-56">
                    <Search
                      className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={tagSearch}
                      onChange={(e) => setTagSearch(e.target.value)}
                      placeholder="Gõ tên để gắn thêm..."
                      className="w-full min-h-[34px] pl-8 pr-2.5 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900 focus:outline-none focus:border-emerald-900"
                    />
                  </div>
                </div>

                {taggedMembersList.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {taggedMembersList.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-md text-xs font-medium bg-emerald-900 text-white"
                      >
                        <span className="truncate max-w-[200px]">{m.fullName}</span>
                        <button
                          type="button"
                          aria-label={`Gỡ ${m.fullName} khỏi ảnh`}
                          onClick={() =>
                            setTaggedIds((prev) => prev.filter((x) => x !== m.id))
                          }
                          className="w-4 h-4 rounded-sm hover:bg-white/20 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11.5px] text-stone-500">
                    Chưa gắn ai trên ảnh. Gõ tên vào ô tìm kiếm bên trên để gắn thành viên.
                  </p>
                )}

                {tagSearch.trim() && (
                  <div className="pt-2 border-t border-[#E6E1D6] space-y-1.5">
                    <p className="text-[11px] font-medium text-stone-500">
                      Kết quả tìm kiếm — chạm để gắn vào ảnh:
                    </p>
                    {tagSearchSuggestions.length === 0 ? (
                      <p className="text-[11.5px] text-stone-500 italic">
                        Không tìm thấy thành viên chưa gắn khớp &ldquo;{tagSearch.trim()}&rdquo;.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {tagSearchSuggestions.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setTaggedIds((prev) =>
                                prev.includes(m.id) ? prev : [...prev, m.id]
                              );
                              setTagSearch('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-white border border-[#D8D1C4] text-stone-800 hover:border-emerald-900 hover:bg-emerald-50 cursor-pointer"
                          >
                            <Plus className="w-3 h-3 text-emerald-900 shrink-0" aria-hidden="true" />
                            <span>{m.fullName}</span>
                            <span className="text-[10px] text-stone-400">Đời {m.generation}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#EFECE4] bg-[#FAF8F4] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Hủy
          </button>
          {step === 2 && (
            <button
              type="submit"
              form="media-upload-step2-form"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{busy ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Lưu vào Kho ảnh'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
