import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Lock,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { Album, MediaItem, Member, UserRoleTier } from '../types/genealogy';
import {
  getMediaThumbnailUrl,
  isDocumentMedia,
  isVideoMedia,
} from '../utils/phase3Tools';
import { canViewMediaItem } from '../utils/rbacTools';
import {
  isAvatarMediaItem,
  processAndUploadMediaFile,
  sanitizeImageOrMediaUrl,
  type MediaStorageConfig,
} from '../utils/mediaTools';

type PickerTab = 'upload' | 'library';

interface PhotoPickerModalProps {
  open: boolean;
  target: 'avatar' | 'cover' | 'illustration';
  initialTab?: PickerTab;
  memberId?: string;
  memberName?: string;
  currentUrl?: string;
  allMedia: MediaItem[];
  members?: Member[];
  albums?: Album[];
  storageConfig?: MediaStorageConfig;
  canSaveToGallery?: boolean;
  canManage?: boolean;
  roleTier?: UserRoleTier;
  isSignedIn?: boolean;
  verifiedMemberId?: string;
  fiveGenScopeIds?: ReadonlySet<string>;
  /** Optional callback providing the picked MediaItem ID when selected from Kho ảnh */
  onSelectUrl: (url: string, alsoAddToGallery?: boolean, pickedMediaId?: string) => Promise<void> | void;
  onClose: () => void;
}

export const PhotoPickerModal: React.FC<PhotoPickerModalProps> = ({
  open,
  target,
  initialTab = 'upload',
  memberId,
  memberName,
  currentUrl,
  allMedia,
  members = [],
  albums = [],
  storageConfig,
  canSaveToGallery = true,
  canManage = false,
  roleTier,
  isSignedIn = true,
  verifiedMemberId,
  fiveGenScopeIds,
  onSelectUrl,
  onClose,
}) => {
  const [tab, setTab] = useState<PickerTab>(initialTab);
  const [selectedUrl, setSelectedUrl] = useState('');
  const [selectedMediaId, setSelectedMediaId] = useState<string | undefined>(undefined);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alsoAddToGallery, setAlsoAddToGallery] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  // Library tab filter
  const [libraryScope, setLibraryScope] = useState<'member' | 'all'>('all');
  const [librarySearch, setLibrarySearch] = useState('');
  const [showPrivateInAll, setShowPrivateInAll] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setSelectedUrl(currentUrl ?? '');
    setSelectedMediaId(undefined);
    setStatusNote(null);
    setErrorMsg(null);
    setUploading(false);
    setSaving(false);
    setPreviewBroken(false);
    setLibrarySearch('');
    const hasMemberPhotos = Boolean(
      memberId &&
        allMedia.some(
          (m) =>
            !m.isDeleted &&
            !isVideoMedia(m) &&
            !isDocumentMedia(m) &&
            (m.memberId === memberId || (m.taggedMemberIds ?? []).includes(memberId))
        )
    );
    setLibraryScope(hasMemberPhotos ? 'member' : 'all');
  }, [open, initialTab, currentUrl, memberId, allMedia]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const effectiveRoleTier: UserRoleTier =
    roleTier ?? (canManage ? 'admin' : verifiedMemberId ? 'verified_member' : 'guest');

  const { libraryImages, hiddenPrivateCount } = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    const base = allMedia.filter((item) => {
      if (item.isDeleted || isVideoMedia(item) || isDocumentMedia(item)) return false;
      if (!getMediaThumbnailUrl(item)) return false;
      if (
        !canViewMediaItem({
          visibility: item.visibility,
          itemMemberId: item.memberId,
          itemTaggedMemberIds: item.taggedMemberIds,
          roleTier: effectiveRoleTier,
          isSignedIn,
          verifiedMemberId: verifiedMemberId ?? memberId,
          fiveGenScopeIds,
        })
      ) {
        return false;
      }
      if (libraryScope === 'member' && memberId) {
        const belongs =
          item.memberId === memberId || (item.taggedMemberIds ?? []).includes(memberId);
        if (!belongs) return false;
      }
      return true;
    });

    const isOtherPrivateOrAvatar = (item: MediaItem) => {
      if (libraryScope === 'member') return false;
      const belongsToCurrent = Boolean(
        memberId && (item.memberId === memberId || (item.taggedMemberIds ?? []).includes(memberId))
      );
      if (belongsToCurrent) return false;
      return item.visibility === 'private' || isAvatarMediaItem(item, members, albums);
    };

    const hiddenCount = base.filter(isOtherPrivateOrAvatar).length;
    const afterPrivacy =
      showPrivateInAll && canManage
        ? base
        : base.filter((item) => !isOtherPrivateOrAvatar(item));

    const filtered = afterPrivacy.filter((item) => {
      if (!q) return true;
      const haystack = `${item.title} ${item.caption ?? ''} ${item.photoType ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });

    return { libraryImages: filtered, hiddenPrivateCount: hiddenCount };
  }, [
    allMedia,
    libraryScope,
    librarySearch,
    memberId,
    effectiveRoleTier,
    isSignedIn,
    verifiedMemberId,
    fiveGenScopeIds,
    members,
    albums,
    showPrivateInAll,
    canManage,
  ]);

  if (!open) return null;

  const isAvatar = target === 'avatar';
  const heading =
    target === 'avatar'
      ? 'Chọn hoặc Tải ảnh đại diện'
      : target === 'cover'
        ? 'Chọn hoặc Tải ảnh bìa'
        : 'Chọn hoặc Tải ảnh minh họa';
  const specHint =
    target === 'avatar'
      ? 'Khuyến nghị ảnh chân dung vuông (tự động nén gọn ≤ 420×420px WebP)'
      : 'Khuyến nghị ảnh ngang rõ nét (tự động nén gọn ≤ 1280×720px WebP)';

  const handleFilePicked = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusNote(null);
    setPreviewBroken(false);
    setUploading(true);
    try {
      const uploadMode = target === 'avatar' ? 'avatar' : 'cover';
      const result = await processAndUploadMediaFile(file, uploadMode, storageConfig);
      setSelectedUrl(result.url);
      setSelectedMediaId(undefined);
      setStatusNote(result.note);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh đã chọn.');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmSave = async () => {
    const safe = sanitizeImageOrMediaUrl(selectedUrl, {
      allowDataImage: true,
      allowR2: true,
      allowLocalAsset: true,
    });
    if (!safe) {
      setErrorMsg('Vui lòng tải ảnh từ thiết bị hoặc chọn một ảnh từ Kho ảnh dòng họ trước khi lưu.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const shouldCopyToGallery = tab === 'upload' && canSaveToGallery && alsoAddToGallery;
      await onSelectUrl(safe, shouldCopyToGallery, selectedMediaId);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể lưu ảnh lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSaving(false);
    }
  };

  const totalLibraryCount = libraryImages.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-picker-title"
      data-testid="photo-picker-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-950/60 backdrop-blur-[2px] p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#FAF8F4] border border-[#DFD8CA] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E6E1D6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-emerald-950/[0.08] text-emerald-900 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="photo-picker-title"
                className="font-serif text-lg font-semibold text-stone-900 truncate"
              >
                {heading}
              </h2>
              <p className="text-xs text-stone-500 truncate">
                {memberName ? `Hồ sơ: ${memberName} · ` : ''}
                {specHint}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chọn ảnh"
            className="w-9 h-9 rounded-full flex items-center justify-center text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Source Tabs (Clean 2-tab: Upload from device OR Pick from Kho ảnh — NO raw URL clutter!) */}
        <div
          role="tablist"
          aria-label="Nguồn chọn ảnh"
          className="px-5 pt-3 bg-white border-b border-[#E6E1D6] flex items-center gap-1 overflow-x-auto"
        >
          {(
            [
              { id: 'upload' as PickerTab, label: 'Tải từ Máy tính / Điện thoại', icon: Upload },
              {
                id: 'library' as PickerTab,
                label: `Chọn từ Kho ảnh (${totalLibraryCount})`,
                icon: ImageIcon,
              },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`photo-picker-tab-${item.id}`}
                onClick={() => {
                  setTab(item.id);
                  setErrorMsg(null);
                }}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active ? 'text-emerald-950 font-semibold' : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-emerald-900" />
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
            >
              {errorMsg}
            </p>
          )}
          {statusNote && !errorMsg && (
            <p
              role="status"
              className="text-xs font-medium text-emerald-950 bg-emerald-50 border border-emerald-900/20 rounded-xl px-3.5 py-2.5 flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
              <span>{statusNote}</span>
            </p>
          )}

          {/* TAB 1: UPLOAD FROM COMPUTER / PHONE */}
          {tab === 'upload' && (
            <div className="space-y-3.5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  void handleFilePicked(f);
                }}
                className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-emerald-800 bg-emerald-950/[0.04]'
                    : 'border-[#D8D1C4] bg-white hover:border-emerald-900/50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  data-testid="photo-picker-file-input"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    void handleFilePicked(f);
                    e.currentTarget.value = '';
                  }}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-full bg-emerald-950/[0.07] text-emerald-900 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-stone-900">
                  {uploading
                    ? 'Đang nén và tối ưu hình ảnh...'
                    : 'Kéo thả hoặc chọn ảnh từ Máy tính, Thư viện điện thoại'}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Hỗ trợ JPG, PNG, WebP (tối đa 15 MB).{' '}
                  {storageConfig?.uploadEndpointUrl
                    ? 'Tự động tải lên máy chủ lưu trữ dòng họ.'
                    : 'Ảnh tự động tối ưu dung lượng siêu nhẹ để tải nhanh trên mọi thiết bị.'}
                </p>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer min-h-[42px]"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>{uploading ? 'Đang xử lý...' : 'Chọn tệp ảnh từ thiết bị'}</span>
                </button>
              </div>

              {canSaveToGallery && (
                <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={alsoAddToGallery}
                    onChange={(e) => setAlsoAddToGallery(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-900"
                  />
                  <span>
                    {target === 'avatar'
                      ? 'Lưu kèm vào Kho ảnh cá nhân (chế độ Riêng tư)'
                      : 'Lưu kèm một bản vào Kho ảnh dòng họ'}
                  </span>
                </label>
              )}
            </div>
          )}

          {/* TAB 2: PICK FROM CLAN MEDIA LIBRARY */}
          {tab === 'library' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {memberId && (
                  <div className="inline-flex rounded-lg border border-[#D8D1C4] bg-white p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setLibraryScope('member')}
                      className={`px-2.5 py-1.5 rounded-md font-medium cursor-pointer ${
                        libraryScope === 'member'
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Ảnh hồ sơ này
                    </button>
                    <button
                      type="button"
                      onClick={() => setLibraryScope('all')}
                      className={`px-2.5 py-1.5 rounded-md font-medium cursor-pointer ${
                        libraryScope === 'all'
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Toàn dòng họ
                    </button>
                  </div>
                )}

                <div className="relative flex-1 min-w-[180px]">
                  <Search
                    className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={librarySearch}
                    onChange={(e) => setLibrarySearch(e.target.value)}
                    placeholder="Tìm theo tên ảnh, chú thích..."
                    className="w-full min-h-[38px] pl-8 pr-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
                  />
                </div>
              </div>

              {canManage && libraryScope === 'all' && hiddenPrivateCount > 0 && (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showPrivateInAll}
                    onChange={(e) => setShowPrivateInAll(e.target.checked)}
                    className="accent-emerald-900 rounded"
                  />
                  <span>Hiện thêm ảnh đại diện / riêng tư của người khác ({hiddenPrivateCount})</span>
                </label>
              )}

              {libraryImages.length === 0 ? (
                <div className="rounded-xl border border-[#E6E1D6] bg-white py-10 px-4 text-center space-y-2">
                  <ImageIcon className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
                  <p className="text-xs text-stone-500">
                    {libraryScope === 'member'
                      ? 'Hồ sơ này chưa có ảnh trong kho. Chuyển sang "Toàn dòng họ" hoặc tải ảnh mới từ thiết bị.'
                      : 'Chưa tìm thấy ảnh phù hợp trong Kho ảnh dòng họ.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {libraryImages.map((item) => {
                    const thumb = getMediaThumbnailUrl(item) ?? '';
                    const fullUrl = sanitizeImageOrMediaUrl(item.url, {
                      allowDataImage: true,
                      allowR2: true,
                      allowLocalAsset: true,
                    });
                    const targetUrl = fullUrl || thumb;
                    const active = selectedUrl === targetUrl;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!targetUrl) return;
                          setSelectedUrl(targetUrl);
                          setSelectedMediaId(item.id);
                          setPreviewBroken(false);
                          setStatusNote(`Đã chọn ảnh "${item.title}" từ Kho ảnh.`);
                        }}
                        className={`group relative rounded-xl overflow-hidden border-2 text-left transition-all cursor-pointer bg-white ${
                          active
                            ? 'border-emerald-900 ring-2 ring-emerald-900/20'
                            : 'border-[#E6E1D6] hover:border-emerald-900/50'
                        }`}
                      >
                        <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden">
                          <img
                            src={thumb || undefined}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          {item.visibility === 'private' && (
                            <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-900/90 text-white text-[10px] font-medium">
                              <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                              <span>Riêng tư</span>
                            </span>
                          )}
                        </div>
                        <div className="px-2 py-1.5">
                          <p className="text-[11px] font-medium text-stone-800 truncate">
                            {item.title}
                          </p>
                        </div>
                        {active && (
                          <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-emerald-900 text-white flex items-center justify-center shadow-sm">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Live Preview Strip */}
          {selectedUrl && (
            <div className="rounded-xl border border-[#E6E1D6] bg-white p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700">
                  Xem trước {isAvatar ? 'ảnh đại diện' : target === 'cover' ? 'ảnh bìa' : 'ảnh minh họa'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUrl('');
                    setSelectedMediaId(undefined);
                    setStatusNote(null);
                  }}
                  className="text-stone-500 hover:text-rose-700 text-[11px] cursor-pointer"
                >
                  Xóa lựa chọn
                </button>
              </div>
              <div className="flex items-center justify-center bg-[#FAF8F4] rounded-xl p-3 border border-[#EFECE4]">
                {previewBroken ? (
                  <p className="text-xs text-rose-700 py-4">
                    Không tải được ảnh xem trước. Hãy chọn ảnh khác từ thiết bị hoặc Kho ảnh.
                  </p>
                ) : isAvatar ? (
                  <img
                    src={selectedUrl}
                    alt="Xem trước ảnh đại diện"
                    onError={() => setPreviewBroken(true)}
                    className="w-28 h-28 rounded-full object-cover ring-4 ring-white shadow-md"
                  />
                ) : (
                  <img
                    src={selectedUrl}
                    alt="Xem trước ảnh"
                    onError={() => setPreviewBroken(true)}
                    className="w-full h-40 rounded-lg object-cover shadow-xs"
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-[#E6E1D6] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#D8D1C4] bg-white text-xs sm:text-sm font-medium text-stone-700 hover:bg-stone-50 min-h-[40px] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!selectedUrl || uploading || saving || previewBroken}
            onClick={() => void handleConfirmSave()}
            data-testid="photo-picker-confirm"
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50 min-h-[40px] cursor-pointer"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>
              {saving
                ? 'Đang lưu...'
                : isAvatar
                  ? 'Cập nhật Ảnh đại diện'
                  : target === 'cover'
                    ? 'Áp dụng Ảnh này'
                    : 'Chèn ảnh này'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
