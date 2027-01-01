import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Plus, Search, X } from 'lucide-react';
import type { Gender, Marriage, Member } from '../types/genealogy';
import {
  buildMemberDisambiguationSummary,
  searchMembersForPicker,
} from '../utils/memberFormTools';
import {
  getRelationPickerCandidates,
  type RelationCandidateContext,
  type ScoredRelationCandidate,
} from '../utils/relationshipCandidates';
import { HighlightedText } from './HighlightedText';

interface SearchableMemberPickerProps {
  id: string;
  label: string;
  placeholder?: string;
  members: Member[];
  marriages?: Marriage[];
  selectedId: string;
  onSelect: (memberId: string) => void;
  gender?: Gender;
  excludeIds?: string[];
  /** When supplied, enforces smart graph-safe candidate filtering (hides cycles, age/blood conflicts, and distant noise by default). */
  relationContext?: RelationCandidateContext;
  quickCreateLabel?: string;
  onQuickCreateClick?: () => void;
  quickCreateActive?: boolean;
  emptyHint?: string;
  /** Optional inline quick-pick buttons for Tier 1 direct suggestions (e.g. Father's wife, co-parent). Defaults to true when relationContext is present. */
  showDirectQuickPicks?: boolean;
}

export const SearchableMemberPicker: React.FC<SearchableMemberPickerProps> = ({
  id,
  label,
  placeholder = 'Tìm tên, cha/mẹ, vợ/chồng, năm sinh...',
  members,
  marriages,
  selectedId,
  onSelect,
  gender,
  excludeIds,
  relationContext,
  quickCreateLabel,
  onQuickCreateClick,
  quickCreateActive = false,
  emptyHint = 'Không tìm thấy thành viên phù hợp.',
  showDirectQuickPicks = true,
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [scopeMode, setScopeMode] = useState<'smart' | 'extended'>('smart');
  const [activeIndex, setActiveIndex] = useState(0);
  const [openUpward, setOpenUpward] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputWrapRef = useRef<HTMLDivElement>(null);

  const activeById = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      if (!m.isDeleted) map.set(m.id, m);
    }
    return map;
  }, [members]);

  const selectedMember = useMemo(
    () => (selectedId ? activeById.get(selectedId) ?? null : null),
    [activeById, selectedId]
  );

  const selectedSummary = useMemo(
    () =>
      selectedMember
        ? buildMemberDisambiguationSummary(selectedMember, activeById, marriages)
        : null,
    [selectedMember, activeById, marriages]
  );

  const smartBundle = useMemo(() => {
    if (!relationContext) return null;
    return getRelationPickerCandidates(members, marriages ?? [], relationContext, query, {
      excludeIds,
      limit: 24,
    });
  }, [relationContext, members, marriages, query, excludeIds]);

  // Direct Tier-1 quick picks (computed on empty query so user can pick in 1 tap before even typing)
  const directTier1Picks = useMemo(() => {
    if (!relationContext || !showDirectQuickPicks || selectedMember) return [];
    const base = query.trim()
      ? getRelationPickerCandidates(members, marriages ?? [], relationContext, '', {
          excludeIds,
          limit: 6,
        })
      : smartBundle;
    if (!base) return [];
    return base.recommended.filter((c) => c.tier === 1).slice(0, 3);
  }, [relationContext, showDirectQuickPicks, selectedMember, query, members, marriages, excludeIds, smartBundle]);

  // Generic (non-relation) search fallback (e.g. Media photo tagging)
  const genericResults = useMemo(() => {
    if (relationContext) return [];
    return searchMembersForPicker(members, query, {
      gender,
      excludeIds,
      limit: 24,
      marriages,
    });
  }, [relationContext, members, query, gender, excludeIds, marriages]);

  // Resolve visible candidate list for smart mode vs extended mode
  const autoExpandedByQuery = Boolean(
    smartBundle &&
      scopeMode === 'smart' &&
      query.trim().length >= 2 &&
      smartBundle.recommended.length === 0 &&
      smartBundle.extended.length > 0
  );

  const visibleSmartCandidates: ScoredRelationCandidate[] = useMemo(() => {
    if (!smartBundle) return [];
    if (scopeMode === 'extended') {
      return [...smartBundle.recommended, ...smartBundle.extended];
    }
    if (autoExpandedByQuery) {
      return smartBundle.extended;
    }
    return smartBundle.recommended;
  }, [smartBundle, scopeMode, autoExpandedByQuery]);

  const totalVisibleCount = relationContext
    ? visibleSmartCandidates.length
    : genericResults.length;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open, scopeMode]);

  useEffect(() => {
    if (!open) return;
    const updateDirection = () => {
      const rect = inputWrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 290 && spaceAbove > spaceBelow);
    };
    updateDirection();
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', updateDirection);
    window.addEventListener('scroll', updateDirection, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', updateDirection);
      window.removeEventListener('scroll', updateDirection, true);
    };
  }, [open]);

  const handleSelectMember = (memberId: string) => {
    onSelect(memberId);
    setQuery('');
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
      return;
    }
    if (!open || totalVisibleCount === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((idx) => (idx + 1) % totalVisibleCount);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((idx) => (idx - 1 + totalVisibleCount) % totalVisibleCount);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = relationContext
        ? visibleSmartCandidates[activeIndex]?.member
        : genericResults[activeIndex];
      if (target) handleSelectMember(target.id);
    }
  };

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
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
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

      {selectedMember && selectedSummary ? (
        <div className="flex items-center justify-between gap-2 min-h-[42px] px-3 py-1.5 rounded-lg border border-emerald-900/30 bg-emerald-50/50 text-xs">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="font-semibold text-stone-900 truncate">{selectedMember.fullName}</p>
              <span className="text-[10px] font-mono text-stone-400 shrink-0 tabular-nums">
                {selectedMember.id}
              </span>
            </div>
            <p className="text-[11px] text-stone-600 truncate tabular-nums">
              {selectedSummary.primaryMeta}
            </p>
            {(selectedSummary.familyLine || selectedSummary.spouseLine) && (
              <p className="text-[10.5px] text-stone-500 truncate">
                {[selectedSummary.familyLine, selectedSummary.spouseLine]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect('');
              setQuery('');
              setScopeMode('smart');
            }}
            aria-label={`Bỏ chọn ${label}`}
            className="w-8 h-8 rounded-md text-stone-500 hover:text-rose-700 hover:bg-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          <div ref={inputWrapRef} className="relative">
            <Search
              className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id={id}
              type="text"
              value={query}
              onFocus={() => setOpen(true)}
              onKeyDown={handleKeyDown}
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
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 1-tap direct Tier-1 suggestions (e.g. Father's wife, co-parent, spouse's unlinked child) */}
          {directTier1Picks.length > 0 && !open && (
            <div className="space-y-1 pt-0.5">
              {directTier1Picks.map((cand) => (
                <button
                  key={cand.member.id}
                  type="button"
                  onClick={() => handleSelectMember(cand.member.id)}
                  className="w-full text-left flex items-center justify-between gap-2 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-emerald-900/20 bg-emerald-50/45 hover:bg-emerald-50 transition-colors cursor-pointer"
                >
                  <span className="min-w-0 truncate text-[11.5px] text-stone-800">
                    <span className="text-emerald-900 font-semibold">Gợi ý chọn nhanh:</span>{' '}
                    <strong className="text-stone-900">{cand.member.fullName}</strong>
                    <span className="text-stone-500"> · {cand.reasonLabel}</span>
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-900 whitespace-nowrap shrink-0">
                    Chọn
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {open && !selectedMember && (
        <div
          className={`absolute z-50 left-0 right-0 rounded-xl border border-[#D8D1C4] bg-white shadow-xl overflow-hidden ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1'
          }`}
        >
          {/* Smart Filter Header when relationContext is enabled */}
          {smartBundle && (
            <div className="px-3 py-2 bg-[#FAF8F4] border-b border-[#EAE4D7] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Phạm vi lọc hồ sơ"
                  className="inline-flex items-center p-0.5 rounded-lg bg-[#EAE4D7]/70"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={scopeMode === 'smart'}
                    onClick={() => setScopeMode('smart')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                      scopeMode === 'smart'
                        ? 'bg-white text-emerald-950 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Phù hợp ({smartBundle.recommendedTotal})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={scopeMode === 'extended'}
                    onClick={() => setScopeMode('extended')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                      scopeMode === 'extended'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Mở rộng ({smartBundle.recommendedTotal + smartBundle.extendedTotal})
                  </button>
                </div>
                {smartBundle.excludedInvalidCount > 0 && (
                  <span className="text-[10.5px] text-stone-500 tabular-nums">
                    Đã lọc bỏ {smartBundle.excludedInvalidCount} hồ sơ không hợp lệ
                  </span>
                )}
              </div>
              <p className="text-[10.5px] leading-snug text-stone-500">
                {autoExpandedByQuery
                  ? 'Không thấy trong nhóm Phù hợp — đang hiển thị kết quả Mở rộng (vui lòng kiểm tra kỹ trước khi gắn):'
                  : smartBundle.contextHint}
              </p>
            </div>
          )}

          <div className="max-h-72 overflow-y-auto divide-y divide-[#F2EFE8]">
            {totalVisibleCount === 0 ? (
              <div className="px-3 py-3.5 text-xs text-stone-600 space-y-2.5">
                <p>
                  {smartBundle && scopeMode === 'smart' && smartBundle.extendedTotal > 0
                    ? 'Không có hồ sơ mồ côi hoặc người thân nhánh gần nào phù hợp để gắn sẵn.'
                    : emptyHint}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {smartBundle && scopeMode === 'smart' && smartBundle.extendedTotal > 0 && (
                    <button
                      type="button"
                      onClick={() => setScopeMode('extended')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-stone-800 text-xs font-medium hover:bg-white cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                    >
                      Mở rộng tìm trong {smartBundle.extendedTotal} hồ sơ khác
                    </button>
                  )}
                  {quickCreateLabel && onQuickCreateClick && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onQuickCreateClick();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{quickCreateLabel} ngay</span>
                    </button>
                  )}
                </div>
              </div>
            ) : relationContext ? (
              visibleSmartCandidates.map((cand, idx) => {
                const m = cand.member;
                const info = buildMemberDisambiguationSummary(m, activeById, marriages);
                const relationContextText = [info.familyLine, info.spouseLine, info.extraLine]
                  .filter(Boolean)
                  .join(' · ');
                const isHighlighted = idx === activeIndex;
                const prevTier = idx > 0 ? visibleSmartCandidates[idx - 1].tier : null;
                const showSectionHeading =
                  (cand.tier === 1 && prevTier !== 1) ||
                  (cand.tier === 2 && prevTier === 1) ||
                  (cand.tier === 3 && prevTier !== 3 && scopeMode === 'extended');

                const sectionHeadingText =
                  cand.tier === 1
                    ? 'Gợi ý sát nhất (từ quan hệ nhánh gần)'
                    : cand.tier === 2
                      ? 'Hồ sơ mồ côi / nhánh rời phù hợp'
                      : 'Kết quả mở rộng (nhánh xa, Dâu/Rể, khác họ hoặc đã gắn)';

                return (
                  <React.Fragment key={m.id}>
                    {showSectionHeading && (
                      <div className="px-3 py-1 bg-[#FAF8F4]/90 text-[10.5px] font-semibold text-stone-500">
                        {sectionHeadingText}
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectMember(m.id)}
                      className={`w-full text-left px-3 py-2.5 min-h-[44px] transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                        isHighlighted ? 'bg-emerald-50/85' : 'hover:bg-emerald-50/55'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-stone-900 truncate">
                            <HighlightedText text={m.fullName} query={query} />
                          </p>
                          <span className="text-[10px] font-mono text-stone-400 shrink-0 tabular-nums">
                            {m.id}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 truncate tabular-nums">
                          <span>{info.primaryMeta}</span>
                          {cand.reasonLabel && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span
                                className={
                                  cand.tier === 1
                                    ? 'text-emerald-900 font-semibold'
                                    : cand.tier === 2
                                      ? 'text-emerald-800 font-medium'
                                      : 'text-stone-500'
                                }
                              >
                                {cand.reasonLabel}
                              </span>
                            </>
                          )}
                        </p>
                        {relationContextText && (
                          <p className="text-[10.5px] text-stone-500 truncate">
                            <HighlightedText text={relationContextText} query={query} />
                          </p>
                        )}
                        {cand.warningLabel && (
                          <p className="text-[10.5px] text-amber-800 font-medium flex items-center gap-1 pt-0.5">
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{cand.warningLabel}</span>
                          </p>
                        )}
                      </div>
                    </button>
                  </React.Fragment>
                );
              })
            ) : (
              genericResults.map((m, idx) => {
                const info = buildMemberDisambiguationSummary(m, activeById, marriages);
                const relationContextText = [info.familyLine, info.spouseLine, info.extraLine]
                  .filter(Boolean)
                  .join(' · ');
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelectMember(m.id)}
                    className={`w-full text-left px-3 py-2.5 min-h-[44px] transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                      isHighlighted ? 'bg-emerald-50/80' : 'hover:bg-emerald-50/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-stone-900 truncate">
                          <HighlightedText text={m.fullName} query={query} />
                        </p>
                        <span className="text-[10px] font-mono text-stone-400 shrink-0 tabular-nums">
                          {m.id}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 truncate tabular-nums">
                        {info.primaryMeta}
                      </p>
                      {relationContextText && (
                        <p className="text-[10.5px] text-stone-500 truncate">
                          <HighlightedText text={relationContextText} query={query} />
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
