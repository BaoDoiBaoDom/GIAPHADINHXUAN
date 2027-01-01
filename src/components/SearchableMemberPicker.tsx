import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { Gender, Member } from '../types/genealogy';
import { searchMembersForPicker } from '../utils/memberFormTools';

interface SearchableMemberPickerProps {
  id: string;
  label: string;
  placeholder?: string;
  members: Member[];
  selectedId: string;
  onSelect: (memberId: string) => void;
  gender?: Gender;
  excludeIds?: string[];
  quickCreateLabel?: string;
  onQuickCreateClick?: () => void;
  quickCreateActive?: boolean;
  emptyHint?: string;
}

export const SearchableMemberPicker: React.FC<SearchableMemberPickerProps> = ({
  id,
  label,
  placeholder = 'Gõ tên, năm sinh hoặc mã hồ sơ...',
  members,
  selectedId,
  onSelect,
  gender,
  excludeIds,
  quickCreateLabel,
  onQuickCreateClick,
  quickCreateActive = false,
  emptyHint = 'Không tìm thấy thành viên phù hợp.',
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedMember = useMemo(
    () => (selectedId ? members.find((m) => m.id === selectedId && !m.isDeleted) ?? null : null),
    [members, selectedId]
  );

  const results = useMemo(
    () =>
      searchMembersForPicker(members, query, {
        gender,
        excludeIds,
        limit: 24,
      }),
    [members, query, gender, excludeIds]
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="space-y-1.5 relative">
      {(label || (quickCreateLabel && onQuickCreateClick)) && (
        <div className="flex items-center justify-between gap-2">
          {label ? (
            <label htmlFor={id} className="block text-xs font-medium text-stone-700">
              {label}
            </label>
          ) : (
            <span />
          )}
          {quickCreateLabel && onQuickCreateClick && (
            <button
              type="button"
              onClick={onQuickCreateClick}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                quickCreateActive
                  ? 'bg-emerald-900 text-white'
                  : 'text-emerald-900 bg-emerald-50 border border-emerald-900/20 hover:bg-emerald-100'
              }`}
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              <span>{quickCreateLabel}</span>
            </button>
          )}
        </div>
      )}

      {selectedMember ? (
        <div className="flex items-center justify-between gap-2 min-h-[40px] px-3 py-1.5 rounded-lg border border-emerald-900/30 bg-emerald-50/50 text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-stone-900 truncate">{selectedMember.fullName}</p>
            <p className="text-[11px] text-stone-600 truncate">
              Đời {selectedMember.generation}
              {selectedMember.branch ? ` · ${selectedMember.branch}` : ''}
              {selectedMember.birthYear ? ` · Sinh ${selectedMember.birthYear}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect('');
              setQuery('');
            }}
            aria-label={`Bỏ chọn ${label}`}
            className="w-7 h-7 rounded-md text-stone-500 hover:text-rose-700 hover:bg-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id={id}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={placeholder}
            autoComplete="off"
            className="w-full min-h-[40px] pl-8 pr-8 rounded-lg border border-[#D8D1C4] bg-white text-sm text-stone-900 focus:outline-none focus:border-emerald-900"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {open && !selectedMember && (
        <div className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl border border-[#D8D1C4] bg-white shadow-xl divide-y divide-[#F2EFE8]">
          {results.length === 0 ? (
            <div className="px-3 py-3 text-xs text-stone-500 space-y-2">
              <p>{emptyHint}</p>
              {quickCreateLabel && onQuickCreateClick && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onQuickCreateClick();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{quickCreateLabel} ngay</span>
                </button>
              )}
            </div>
          ) : (
            results.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelect(m.id);
                  setQuery('');
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-emerald-50/70 transition-colors flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 truncate">{m.fullName}</p>
                  <p className="text-[11px] text-stone-500 truncate">
                    Đời {m.generation}
                    {m.branch ? ` · ${m.branch}` : ''}
                    {m.birthYear ? ` · Sinh ${m.birthYear}` : ''}
                    {!m.isLiving ? ' · Đã khuất' : ''}
                  </p>
                </div>
                <span className="text-[10px] font-mono text-stone-400 shrink-0">{m.id}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
