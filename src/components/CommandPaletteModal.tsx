import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CornerDownLeft,
  GitBranch,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import type {
  ChronicleChapter,
  ClanEvent,
  LineageInfo,
  Member,
} from '../types/genealogy';
import {
  searchGlobalCommandPalette,
  type CommandPaletteItem,
} from '../utils/phase5Tools';

interface CommandPaletteModalProps {
  members: Member[];
  events: ClanEvent[];
  chronicles: ChronicleChapter[];
  lineageMap: Record<string, LineageInfo>;
  memberEmailsMap?: Record<string, string[]>;
  onSelectMember: (memberId: string) => void;
  onOpenMemberTree: (memberId: string) => void;
  onOpenEvents: () => void;
  onOpenChronicle: () => void;
  onClose: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  members,
  events,
  chronicles,
  lineageMap,
  memberEmailsMap,
  onSelectMember,
  onOpenMemberTree,
  onOpenEvents,
  onOpenChronicle,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo(
    () =>
      searchGlobalCommandPalette(
        query,
        members,
        events,
        chronicles,
        lineageMap,
        14,
        memberEmailsMap
      ),
    [query, members, events, chronicles, lineageMap, memberEmailsMap]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const triggerItem = (item: CommandPaletteItem) => {
    if (item.category === 'member') {
      onSelectMember(item.targetId);
    } else if (item.category === 'event') {
      onOpenEvents();
    } else {
      onOpenChronicle();
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((idx) => (idx + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((idx) => (idx - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = items[activeIndex];
      if (chosen) triggerItem(chosen);
    }
  };

  const categoryLabel = (cat: CommandPaletteItem['category']) => {
    if (cat === 'member') return 'Thành viên';
    if (cat === 'event') return 'Lịch giỗ';
    return 'Sử tộc';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tra cứu nhanh toàn phả hệ"
      data-testid="command-palette-modal"
      className="fixed inset-0 z-50 flex items-start justify-center bg-stone-950/50 backdrop-blur-xs px-4 pt-14 sm:pt-20 pb-8 no-print"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        className="w-full max-w-2xl bg-[#FBF9F5] border border-[#D8D1C4] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 bg-white border-b border-[#E6E1D6]">
          <Search className="w-5 h-5 text-emerald-900 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm nhanh thành viên, Gmail, mã hồ sơ, ngày giỗ hoặc chương sử tộc..."
            aria-label="Ô tìm nhanh toàn phả hệ"
            className="flex-1 bg-transparent text-sm sm:text-base text-stone-900 placeholder:text-stone-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xóa từ khóa tìm nhanh"
              className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng tìm nhanh"
            className="px-2 py-1 rounded-md border border-[#E6E1D6] bg-[#F9F7F2] text-[11px] font-mono text-stone-600 hover:text-stone-900 cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Result List */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#EFECE4]">
          {items.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-1.5">
              <p className="font-serif text-lg font-medium text-stone-800">
                Không tìm thấy mục phù hợp với “{query}”
              </p>
              <p className="text-xs text-stone-500">
                Thử gõ không dấu (ví dụ: “Dinh Xuan Minh”, “DX-03”, “Gio To”, “Nam Dan”).
              </p>
            </div>
          ) : (
            items.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-3 transition-colors ${
                    isSelected ? 'bg-emerald-50/70' : 'bg-white hover:bg-[#FAF8F4]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => triggerItem(item)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        item.category === 'member'
                          ? 'bg-emerald-900/10 text-emerald-900'
                          : item.category === 'event'
                            ? 'bg-amber-900/10 text-amber-900'
                            : 'bg-stone-200 text-stone-800'
                      }`}
                    >
                      {item.category === 'member' ? (
                        <UserIcon className="w-4 h-4" aria-hidden="true" />
                      ) : item.category === 'event' ? (
                        <Calendar className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <BookOpen className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-900 truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-stone-500 truncate">{item.subtitle}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.category === 'member' && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenMemberTree(item.targetId);
                          onClose();
                        }}
                        title="Mở ngay trên Cây gia phả"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D8D1C4] bg-white text-[11px] font-medium text-stone-700 hover:border-emerald-800 hover:text-emerald-900 cursor-pointer"
                      >
                        <GitBranch className="w-3 h-3" aria-hidden="true" />
                        <span className="hidden sm:inline">Cây</span>
                      </button>
                    )}
                    <span className="text-[11px] font-mono text-stone-500 hidden sm:inline">
                      {item.badge ?? categoryLabel(item.category)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Shortcut Legend */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#F3EFE6] border-t border-[#E6E1D6] flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
          <span>
            {query
              ? `Hiển thị ${items.length} kết quả khớp nhất`
              : 'Gợi ý nhanh · Gõ tên, Gmail, mã hồ sơ, năm sinh, quê quán hoặc ngày giỗ'}
          </span>
          <span className="hidden sm:inline-flex items-center gap-2 font-mono text-stone-500">
            <span>↑↓ Di chuyển</span>
            <span>·</span>
            <span className="inline-flex items-center gap-0.5">
              <CornerDownLeft className="w-3 h-3" aria-hidden="true" /> Mở
            </span>
          </span>
        </div>
      </div>
    </div>
  );
};
