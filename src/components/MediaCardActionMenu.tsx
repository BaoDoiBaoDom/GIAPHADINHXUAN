import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Lock,
  MoreVertical,
  Pencil,
  Trash2,
  UserCircle2,
  Users,
} from 'lucide-react';
import type { MediaItem, MediaVisibility } from '../types/genealogy';
import { canUseAsProfileImage } from '../utils/phase3Tools';
import { downloadMediaFile } from '../utils/mediaTools';

interface MediaCardActionMenuProps {
  item: MediaItem;
  canEdit: boolean;
  isAvatar?: boolean;
  r2PublicBaseUrl?: string;
  onEdit?: (item: MediaItem) => void;
  onDelete?: (mediaId: string) => Promise<void> | void;
  onChangeVisibility?: (item: MediaItem, visibility: MediaVisibility) => Promise<void> | void;
  onToggleAvatarType?: (item: MediaItem, markAsAvatar: boolean) => Promise<void> | void;
  onSetAsAvatar?: (item: MediaItem) => Promise<void> | void;
  onSetAsCover?: (item: MediaItem) => Promise<void> | void;
  onFeedback?: (msg: string) => void;
}

export const MediaCardActionMenu: React.FC<MediaCardActionMenuProps> = ({
  item,
  canEdit,
  isAvatar = false,
  r2PublicBaseUrl,
  onEdit,
  onDelete,
  onChangeVisibility,
  onToggleAvatarType,
  onSetAsAvatar,
  onSetAsCover,
  onFeedback,
}) => {
  const [open, setOpen] = useState(false);
  const [openDown, setOpenDown] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setConfirmDelete(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setConfirmDelete(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const usableAsProfileImage = canUseAsProfileImage(item);
  const currentVis: MediaVisibility = item.visibility ?? 'public';

  const handleDownload = async () => {
    setBusyAction('download');
    try {
      const res = await downloadMediaFile(item, r2PublicBaseUrl);
      onFeedback?.(res.message);
      setOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickVisibility = async (nextVis: MediaVisibility) => {
    if (!onChangeVisibility || nextVis === currentVis) return;
    setBusyAction(`vis-${nextVis}`);
    try {
      await onChangeVisibility(item, nextVis);
      const label =
        nextVis === 'public' ? 'Công khai' : nextVis === 'members' ? 'Gia đình (5 đời)' : 'Riêng tư';
      onFeedback?.(`Đã đổi quyền xem "${item.title}" sang ${label}.`);
      setOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSetAvatar = async () => {
    if (!onSetAsAvatar) return;
    setBusyAction('avatar');
    try {
      await onSetAsAvatar(item);
      setOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSetCover = async () => {
    if (!onSetAsCover) return;
    setBusyAction('cover');
    try {
      await onSetAsCover(item);
      setOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!onDelete) return;
    setBusyAction('delete');
    try {
      await onDelete(item.id);
      onFeedback?.(`Đã chuyển "${item.title}" vào thùng rác.`);
      setOpen(false);
      setConfirmDelete(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleAvatarType = async () => {
    if (!onToggleAvatarType) return;
    setBusyAction('avatar-type');
    try {
      await onToggleAvatarType(item, !isAvatar);
      onFeedback?.(
        !isAvatar
          ? `Đã chuyển "${item.title}" vào nhóm Ảnh đại diện (ẩn khỏi Thư viện chung).`
          : `Đã chuyển "${item.title}" về ảnh thường (Gia đình).`
      );
      setOpen(false);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div ref={rootRef} className="relative shrink-0 no-print">
      <button
        type="button"
        aria-label={`Tùy chọn cho ${item.title}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          if (!open && rootRef.current) {
            const rect = rootRef.current.getBoundingClientRect();
            const spaceAbove = rect.top;
            const spaceBelow = window.innerHeight - rect.bottom;
            setOpenDown(spaceAbove < 360 && spaceBelow > spaceAbove);
          }
          setOpen((prev) => !prev);
          setConfirmDelete(false);
        }}
        className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
          open
            ? 'bg-emerald-900 text-white'
            : 'text-stone-500 hover:text-stone-900 hover:bg-stone-100'
        }`}
      >
        <MoreVertical className="w-4 h-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute right-0 z-40 w-60 rounded-xl border border-[#D8D1C4] bg-white shadow-xl py-1.5 text-xs text-stone-800 ${
            openDown ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
          }`}
        >
          {/* 1. Download (available to all viewers) */}
          <button
            type="button"
            role="menuitem"
            disabled={busyAction !== null}
            onClick={() => void handleDownload()}
            className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] text-stone-800 font-medium cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
            <span>{busyAction === 'download' ? 'Đang tải xuống...' : 'Tải ảnh / tư liệu về máy'}</span>
          </button>

          {/* 2. Set as Avatar / Cover / Classify as Avatar */}
          {canEdit && usableAsProfileImage && (onSetAsAvatar || onSetAsCover || onToggleAvatarType) && (
            <div className="my-1 border-t border-[#EFECE4] pt-1">
              {onSetAsAvatar && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={busyAction !== null}
                  onClick={() => void handleSetAvatar()}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] text-stone-800 cursor-pointer disabled:opacity-50"
                >
                  <UserCircle2 className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span>{busyAction === 'avatar' ? 'Đang đặt...' : 'Đặt làm ảnh đại diện'}</span>
                </button>
              )}
              {onSetAsCover && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={busyAction !== null}
                  onClick={() => void handleSetCover()}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] text-stone-800 cursor-pointer disabled:opacity-50"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-amber-900 shrink-0" aria-hidden="true" />
                  <span>{busyAction === 'cover' ? 'Đang đặt...' : 'Đặt làm ảnh bìa hồ sơ'}</span>
                </button>
              )}
              {onToggleAvatarType && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={busyAction !== null}
                  onClick={() => void handleToggleAvatarType()}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] text-stone-800 cursor-pointer disabled:opacity-50"
                >
                  <EyeOff className="w-3.5 h-3.5 text-rose-700 shrink-0" aria-hidden="true" />
                  <span>
                    {busyAction === 'avatar-type'
                      ? 'Đang chuyển...'
                      : isAvatar
                        ? 'Đưa về ảnh thường (Gia đình)'
                        : 'Chuyển vào nhóm Ảnh đại diện'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* 3. Quick Visibility Switcher */}
          {canEdit && onChangeVisibility && (
            <div className="my-1 border-t border-[#EFECE4] px-3 py-2 space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                Quyền xem nhanh
              </p>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'public', label: 'Công khai', Icon: Globe },
                    { id: 'members', label: '5 đời', Icon: Users },
                    { id: 'private', label: 'Riêng tư', Icon: Lock },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = currentVis === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleQuickVisibility(id)}
                      className={`px-1.5 py-1 rounded-md border text-[10px] font-medium flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${
                        active
                          ? id === 'private'
                            ? 'bg-rose-50 border-rose-300 text-rose-900 font-semibold'
                            : id === 'members'
                              ? 'bg-sky-50 border-sky-300 text-sky-900 font-semibold'
                              : 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold'
                          : 'border-[#E6E1D6] bg-white text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <Icon className="w-3 h-3" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Edit & Delete */}
          {canEdit && (onEdit || onDelete) && (
            <div className="my-1 border-t border-[#EFECE4] pt-1">
              {onEdit && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onEdit(item);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[#FAF8F4] text-stone-800 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-stone-600 shrink-0" aria-hidden="true" />
                  <span>Sửa thông tin &amp; gắn người</span>
                </button>
              )}

              {onDelete &&
                (!confirmDelete ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-rose-50 text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Xóa vào thùng rác</span>
                  </button>
                ) : (
                  <div className="px-3 py-2 bg-rose-50/90 space-y-1.5">
                    <p className="text-[11px] font-medium text-rose-900">
                      Xác nhận xóa tư liệu này?
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleConfirmDelete()}
                        className="flex-1 py-1 rounded-md bg-rose-700 text-white text-[11px] font-semibold hover:bg-rose-800 cursor-pointer"
                      >
                        {busyAction === 'delete' ? 'Đang xóa...' : 'Xóa ngay'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-1 rounded-md border border-stone-300 bg-white text-stone-700 text-[11px] cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
