import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Link as LinkIcon,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { MediaItem } from '../types/genealogy';
import {
  getMediaThumbnailUrl,
  isDocumentMedia,
  isVideoMedia,
} from '../utils/phase3Tools';
import {
  normalizeMediaLinkInput,
  processAndUploadMediaFile,
  sanitizeImageOrMediaUrl,
  type MediaStorageConfig,
} from '../utils/mediaTools';

type PickerTab = 'upload' | 'library' | 'url';

interface PhotoPickerModalProps {
  open: boolean;
  target: 'avatar' | 'cover';
  memberId?: string;
  memberName?: string;
  currentUrl?: string;
  allMedia: MediaItem[];
  storageConfig?: MediaStorageConfig;
  canSaveToGallery?: boolean;
  onSelectUrl: (url: string, alsoAddToGallery?: boolean) => Promise<void> | void;
  onClose: () => void;
}

export const PhotoPickerModal: React.FC<PhotoPickerModalProps> = ({
  open,
  target,
  memberId,
  memberName,
  currentUrl,
  allMedia,
  storageConfig,
  canSaveToGallery = true,
  onSelectUrl,
  onClose,
}) => {
  const [tab, setTab] = useState<PickerTab>('upload');
  const [selectedUrl, setSelectedUrl] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alsoAddToGallery, setAlsoAddToGallery] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  // Library tab filter
  const [libraryScope, setLibraryScope] = useState<'member' | 'all'>('all');
  const [librarySearch, setLibrarySearch] = useState('');

  // Link tab state
  const [rawLinkInput, setRawLinkInput] = useState('');
  const [previewBroken, setPreviewBroken] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab('upload');
    setSelectedUrl(currentUrl ?? '');
    setRawLinkInput(currentUrl && !currentUrl.startsWith('data:') ? currentUrl : '');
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
  }, [open, currentUrl, memberId, allMedia]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const libraryImages = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    return allMedia.filter((item) => {
      if (item.isDeleted || isVideoMedia(item) || isDocumentMedia(item)) return false;
      if (libraryScope === 'member' && memberId) {
        const belongs =
          item.memberId === memberId || (item.taggedMemberIds ?? []).includes(memberId);
        if (!belongs) return false;
      }
      if (q) {
        const haystack = `${item.title} ${item.caption ?? ''} ${item.photoType ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return Boolean(getMediaThumbnailUrl(item));
    });
  }, [allMedia, libraryScope, librarySearch, memberId]);

  if (!open) return null;

  const isAvatar = target === 'avatar';
  const heading = isAvatar ? 'Chọn hoặc Tải ảnh đại diện' : 'Chọn hoặc Tải ảnh bìa hồ sơ';
  const specHint = isAvatar
    ? 'Khuyến nghị ảnh chân dung vuông (tự động nén gọn ≤ 420×420px WebP)'
    : 'Khuyến nghị ảnh ngang tỷ lệ 16:9 (tự động nén gọn ≤ 1280×720px WebP)';

  const handleFilePicked = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusNote(null);
    setPreviewBroken(false);
    setUploading(true);
    try {
      const result = await processAndUploadMediaFile(file, target, storageConfig);
      setSelectedUrl(result.url);
      setStatusNote(result.note);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý tệp ảnh đã chọn.');
    } finally {
      setUploading(false);
    }
  };

  const handleApplyRawLink = () => {
    setErrorMsg(null);
    setPreviewBroken(false);
    const trimmed = rawLinkInput.trim();
    if (!trimmed) {
      setErrorMsg('Vui lòng dán đường dẫn ảnh (Google Drive, Cloudflare R2 hoặc https://...).');
      return;
    }
    const normalized = normalizeMediaLinkInput(
      trimmed,
      'image',
      storageConfig?.r2PublicBaseUrl ?? ''
    );
    const safe = sanitizeImageOrMediaUrl(normalized.url, {
      allowDataImage: true,
      allowR2: true,
      allowLocalAsset: true,
    });
    if (!safe) {
      setErrorMsg('Đường dẫn ảnh không hợp lệ. Chỉ chấp nhận https://, Google Drive hoặc /images/...');
      return;
    }
    setSelectedUrl(safe);
    setStatusNote(normalized.convertedNote || 'Đã nhận đường dẫn ảnh hợp lệ.');
  };

  const handleConfirmSave = async () => {
    const safe = sanitizeImageOrMediaUrl(selectedUrl, {
      allowDataImage: true,
      allowR2: true,
      allowLocalAsset: true,
    });
    if (!safe) {
      setErrorMsg('Vui lòng tải ảnh, chọn từ Kho ảnh hoặc dán link hợp lệ trước khi lưu.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const shouldCopyToGallery = tab === 'upload' && canSaveToGallery && alsoAddToGallery;
      await onSelectUrl(safe, shouldCopyToGallery);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể lưu ảnh vào hồ sơ lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-picker-title"
      data-testid="photo-picker-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 backdrop-blur-[2px] p-3 sm:p-5"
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

        {/* Source Tabs */}
        <div
          role="tablist"
          aria-label="Nguồn chọn ảnh"
          className="px-5 pt-3 bg-white border-b border-[#E6E1D6] flex items-center gap-1 overflow-x-auto"
        >
          {(
            [
              { id: 'upload' as PickerTab, label: 'Tải từ Máy / Điện thoại', icon: Upload },
              {
                id: 'library' as PickerTab,
                label: `Kho ảnh dòng họ (${allMedia.filter((m) => !m.isDeleted && !isVideoMedia(m) && !isDocumentMedia(m)).length})`,
                icon: ImageIcon,
              },
              { id: 'url' as PickerTab, label: 'Dán link (Drive / R2)', icon: LinkIcon },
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
                    : 'Chọn ảnh từ Máy tính, Thư viện điện thoại hoặc chụp mới'}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Hỗ trợ JPG, PNG, WebP (tối đa 15 MB).{' '}
                  {storageConfig?.uploadEndpointUrl
                    ? 'Sẽ tải trực tiếp lên máy chủ Cloudflare R2 / GAS.'
                    : 'Ảnh tự động tối ưu dung lượng siêu nhẹ để tải nhanh trên mọi thiết bị.'}
                </p>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer min-h-[40px]"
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
                  <span>Lưu kèm một bản vào Kho ảnh dòng họ (gắn thẻ hồ sơ này)</span>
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
                    placeholder="Tìm theo tên ảnh, album..."
                    className="w-full min-h-[36px] pl-8 pr-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
                  />
                </div>
              </div>

              {libraryImages.length === 0 ? (
                <div className="rounded-xl border border-[#E6E1D6] bg-white py-10 px-4 text-center space-y-2">
                  <ImageIcon className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
                  <p className="text-xs text-stone-500">
                    {libraryScope === 'member'
                      ? 'Hồ sơ này chưa có ảnh trong kho. Chuyển sang "Toàn dòng họ" hoặc tải ảnh mới từ máy.'
                      : 'Chưa tìm thấy ảnh phù hợp trong Kho ảnh dòng họ.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[280px] overflow-y-auto pr-1">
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
                          setPreviewBroken(false);
                          setStatusNote(`Đã chọn ảnh "${item.title}" từ Kho ảnh dòng họ.`);
                        }}
                        className={`group relative rounded-xl overflow-hidden border-2 text-left transition-all cursor-pointer bg-white ${
                          active
                            ? 'border-emerald-900 ring-2 ring-emerald-900/20'
                            : 'border-[#E6E1D6] hover:border-emerald-900/50'
                        }`}
                      >
                        <div className="aspect-[4/3] bg-stone-100 overflow-hidden">
                          <img
                            src={thumb || undefined}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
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

          {/* TAB 3: PASTE URL (GOOGLE DRIVE / R2 / HTTPS) */}
          {tab === 'url' && (
            <div className="space-y-3 bg-white border border-[#E6E1D6] rounded-xl p-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-stone-800">
                  Dán đường dẫn ảnh (Google Drive, Cloudflare R2 hoặc https://...)
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={rawLinkInput}
                    onChange={(e) => setRawLinkInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyRawLink();
                      }
                    }}
                    placeholder="https://drive.google.com/file/d/... hoặc https://..."
                    className="flex-1 min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
                  />
                  <button
                    type="button"
                    onClick={handleApplyRawLink}
                    className="px-3.5 min-h-[40px] rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
                  >
                    Kiểm tra &amp; Xem trước
                  </button>
                </div>
              </label>
              <p className="text-[11px] text-stone-500 leading-relaxed">
                Mẹo giống bản GAS: Khi dán link chia sẻ Google Drive (để chế độ "Bất kỳ ai có liên kết đều xem được"), hệ thống sẽ tự động chuyển sang đường dẫn ảnh hiển thị trực tiếp tốc độ cao.
              </p>
            </div>
          )}

          {/* Live Preview Strip */}
          {selectedUrl && (
            <div className="rounded-xl border border-[#E6E1D6] bg-white p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700">
                  Xem trước {isAvatar ? 'ảnh đại diện' : 'ảnh bìa'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUrl('');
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
                    Không tải được ảnh xem trước từ đường dẫn này. Hãy kiểm tra quyền chia sẻ hoặc chọn ảnh khác.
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
                    alt="Xem trước ảnh bìa"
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
              {saving ? 'Đang lưu...' : isAvatar ? 'Cập nhật Ảnh đại diện' : 'Cập nhật Ảnh bìa'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
