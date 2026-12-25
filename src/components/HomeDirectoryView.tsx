import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  GitBranch,
  History,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import type {
  ClanTag,
  DirectorySubTab,
  Gender,
  LineageInfo,
  Marriage,
  Member,
  MemberFilter,
  MemberPrivatePii,
} from '../types/genealogy';
import { formatLunarShort } from '../utils/alerts';
import { getActiveMembers } from '../utils/genealogy';
import { evaluateDirectoryFilters } from '../utils/lineage';
import {
  buildFamilyRelationIndex,
  buildSmartQuickChips,
  evaluateMemberSmartMatch,
  formatParentSummaryLine,
  getRecentSearches,
  parseSmartSearchQuery,
  saveRecentSearch,
} from '../utils/smartSearch';
import { HighlightedText } from './HighlightedText';
import { MemberAvatar } from './MemberAvatar';

interface HomeDirectoryViewProps {
  members: Member[];
  marriages?: Marriage[];
  tags: ClanTag[];
  effectiveTagMap: Map<string, ClanTag[]>;
  lineageMap: Record<string, LineageInfo>;
  isolatedIds: Set<string>;
  myMemberId?: string;
  privatePiiMap?: Record<string, MemberPrivatePii>;
  memberEmailsMap?: Record<string, string[]>;
  filter: MemberFilter;
  onFilterChange: (next: MemberFilter) => void;
  onSelectProfile: (memberId: string) => void;
  onOpenTree: (memberId: string) => void;
}

const PAGE_SIZE = 36;

export const HomeDirectoryView: React.FC<HomeDirectoryViewProps> = ({
  members,
  marriages,
  tags,
  effectiveTagMap,
  lineageMap,
  isolatedIds,
  myMemberId,
  privatePiiMap,
  memberEmailsMap,
  filter,
  onFilterChange,
  onSelectProfile,
  onOpenTree,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showGenTable, setShowGenTable] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeSuggestIdx, setActiveSuggestIdx] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => getRecentSearches());
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const activeMembers = useMemo(() => getActiveMembers(members), [members]);
  const memberById = useMemo(() => new Map(activeMembers.map((m) => [m.id, m])), [activeMembers]);
  const familyRelations = useMemo(
    () => buildFamilyRelationIndex(activeMembers, marriages),
    [activeMembers, marriages]
  );
  const quickChips = useMemo(() => buildSmartQuickChips(activeMembers), [activeMembers]);

  const subTab: DirectorySubTab = filter.subTab ?? 'dinhxuan';
  const includeInLaws = Boolean(filter.includeInLaws);
  const drillGen = filter.drillGenerationKey ?? null;
  const drillStatus = filter.drillStatus ?? 'all';

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [
    filter.search,
    subTab,
    includeInLaws,
    filter.generation,
    filter.branch,
    filter.tagId,
    filter.gender,
    filter.status,
    filter.province,
    filter.onlyClanMemorial,
    drillGen,
    drillStatus,
  ]);

  const generations = useMemo(() => {
    const set = new Set<number>();
    for (const m of activeMembers) {
      const g = lineageMap[m.id]?.effectiveDoi ?? m.generation;
      if (g > 0) set.add(g);
    }
    return [...set].sort((a, b) => a - b);
  }, [activeMembers, lineageMap]);

  const branches = useMemo(
    () =>
      [...new Set(activeMembers.map((m) => m.branch))].sort((a, b) =>
        a.localeCompare(b, 'vi')
      ),
    [activeMembers]
  );

  const provinces = useMemo(
    () =>
      [
        ...new Set(
          activeMembers
            .map((m) => m.province?.trim())
            .filter((p): p is string => Boolean(p))
        ),
      ].sort((a, b) => a.localeCompare(b, 'vi')),
    [activeMembers]
  );

  const deferredSearch = useDeferredValue(filter.search);
  const deferredFilter = useMemo(
    () => (deferredSearch === filter.search ? filter : { ...filter, search: deferredSearch }),
    [filter, deferredSearch]
  );

  const outcome = useMemo(
    () =>
      evaluateDirectoryFilters(
        activeMembers,
        deferredFilter,
        lineageMap,
        isolatedIds,
        tags,
        effectiveTagMap,
        myMemberId,
        privatePiiMap,
        memberEmailsMap,
        marriages
      ),
    [
      activeMembers,
      deferredFilter,
      lineageMap,
      isolatedIds,
      tags,
      effectiveTagMap,
      myMemberId,
      privatePiiMap,
      memberEmailsMap,
      marriages,
    ]
  );

  const visibleMembers = useMemo(
    () => outcome.finalMembers.slice(0, visibleCount),
    [outcome.finalMembers, visibleCount]
  );
  const remainingCount = Math.max(0, outcome.finalMembers.length - visibleMembers.length);

  const parsedSearchQuery = useMemo(
    () => parseSmartSearchQuery(filter.search),
    [filter.search]
  );

  useEffect(() => {
    setActiveSuggestIdx(-1);
  }, [filter.search]);

  const searchSuggestions = useMemo(() => {
    const q = filter.search.trim();
    if (!q || !searchFocused) return [];
    const hits: Array<{
      member: Member;
      matchReason: string;
      highlightTerms: string[];
      score: number;
    }> = [];
    for (const m of activeMembers) {
      const res = evaluateMemberSmartMatch(
        m,
        parsedSearchQuery,
        memberById,
        lineageMap,
        privatePiiMap?.[m.id] ?? null,
        memberEmailsMap?.[m.id],
        familyRelations
      );
      if (res.matched) {
        hits.push({
          member: m,
          matchReason: res.matchReason,
          highlightTerms: res.highlightTerms,
          score: res.score,
        });
      }
    }
    return hits
      .sort(
        (a, b) =>
          b.score - a.score ||
          (lineageMap[a.member.id]?.effectiveDoi ?? a.member.generation) -
            (lineageMap[b.member.id]?.effectiveDoi ?? b.member.generation) ||
          a.member.fullName.localeCompare(b.member.fullName, 'vi')
      )
      .slice(0, 8);
  }, [
    filter.search,
    searchFocused,
    activeMembers,
    memberById,
    lineageMap,
    privatePiiMap,
    memberEmailsMap,
    familyRelations,
    parsedSearchQuery,
  ]);

  const handleSelectSuggestion = (memberId: string) => {
    if (filter.search.trim()) {
      setRecentSearches(saveRecentSearch(filter.search));
    }
    setSearchFocused(false);
    onSelectProfile(memberId);
  };

  const handleDirSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setSearchFocused(false);
      e.currentTarget.blur();
      return;
    }
    if (searchSuggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestIdx((idx) => (idx + 1) % searchSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestIdx((idx) => (idx <= 0 ? searchSuggestions.length - 1 : idx - 1));
    } else if (e.key === 'Enter' && activeSuggestIdx >= 0) {
      e.preventDefault();
      const chosen = searchSuggestions[activeSuggestIdx];
      if (chosen) handleSelectSuggestion(chosen.member.id);
    }
  };

  const advancedActiveCount =
    (filter.tagId !== 'all' ? 1 : 0) +
    (filter.gender !== 'all' ? 1 : 0) +
    (filter.province !== 'all' ? 1 : 0) +
    (filter.onlyClanMemorial ? 1 : 0);

  const hasDrill = Boolean(drillGen || drillStatus !== 'all');

  const hasActiveFilter =
    filter.search.trim().length > 0 ||
    filter.generation !== 'all' ||
    filter.branch !== 'all' ||
    filter.status !== 'all' ||
    advancedActiveCount > 0 ||
    hasDrill;

  const handleChangeSubTab = (nextSubTab: DirectorySubTab) => {
    onFilterChange({
      ...filter,
      subTab: nextSubTab,
      drillGenerationKey: null,
      drillStatus: 'all',
    });
  };

  const handleDrillCell = (generationKey: string, nextStatus: 'all' | 'living' | 'deceased') => {
    const isSame = drillGen === generationKey && drillStatus === nextStatus;
    onFilterChange({
      ...filter,
      drillGenerationKey: isSame ? null : generationKey,
      drillStatus: isSame ? 'all' : nextStatus,
    });
  };

  const clearDrill = () => {
    onFilterChange({
      ...filter,
      drillGenerationKey: null,
      drillStatus: 'all',
    });
  };

  const resetFilters = () => {
    onFilterChange({
      search: '',
      subTab,
      includeInLaws: false,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
      drillGenerationKey: null,
      drillStatus: 'all',
    });
  };

  const primaryTabs: Array<{ id: DirectorySubTab; label: string; count: number }> = [
    { id: 'dinhxuan', label: 'Chính tộc Đinh Xuân', count: outcome.tabCounts.dinhxuan },
    { id: 'inlaws', label: 'Dâu / Rể', count: outcome.tabCounts.inlaws },
    { id: 'living', label: 'Còn sống', count: outcome.tabCounts.living },
    { id: 'all', label: 'Tất cả', count: outcome.tabCounts.all },
  ];
  if (outcome.tabCounts.isolated > 0) {
    primaryTabs.push({
      id: 'isolated',
      label: 'Chưa gắn nhánh',
      count: outcome.tabCounts.isolated,
    });
  }

  return (
    <section aria-labelledby="directory-heading" className="space-y-5">
      {/* Compact Workspace Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1
            id="directory-heading"
            className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 tracking-tight"
          >
            Danh bạ toàn họ
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5 tabular-nums">
            Hiển thị <strong className="font-semibold text-stone-800">{outcome.finalMembers.length}</strong> /{' '}
            {activeMembers.length} hồ sơ · Nhấn vào thành viên để xem nhanh
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="toggle-gen-table-btn"
            onClick={() => setShowGenTable((v) => !v)}
            aria-expanded={showGenTable}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              showGenTable || hasDrill
                ? 'border-emerald-900 bg-emerald-900 text-white'
                : 'border-[#DCD6CA] bg-white text-stone-700 hover:border-emerald-900/40'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bảng theo Đời ({outcome.generationTable.length})</span>
            {showGenTable ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
              showAdvanced || advancedActiveCount > 0
                ? 'border-emerald-900/40 bg-emerald-950/[0.06] text-emerald-950'
                : 'border-[#DCD6CA] bg-white text-stone-700 hover:border-emerald-900/40'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
            <span>
              Lọc nâng cao{advancedActiveCount > 0 ? ` (${advancedActiveCount})` : ''}
            </span>
          </button>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 min-h-[38px] px-2 text-xs font-medium text-amber-900 hover:underline whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xóa lọc</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs Strip + Include In-Laws Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Phân nhóm danh bạ dòng họ"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full"
        >
          {primaryTabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`subtab-${t.id}`}
                onClick={() => handleChangeSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[38px] ${
                  active
                    ? 'bg-emerald-900 text-white'
                    : 'bg-white border border-[#E7E2D8] text-stone-700 hover:border-emerald-900/40 hover:text-stone-950'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-emerald-100' : 'text-stone-400'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {subTab === 'dinhxuan' && outcome.tabCounts.inlaws > 0 && (
          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-stone-600 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={includeInLaws}
              onChange={(e) =>
                onFilterChange({
                  ...filter,
                  includeInLaws: e.target.checked,
                })
              }
              className="w-4 h-4 rounded border-stone-300 accent-emerald-900"
            />
            <span>Gồm dâu/rể (+{outcome.tabCounts.inlaws})</span>
          </label>
        )}
      </div>

      {/* Unified Primary Filter Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-5 relative">
          <label htmlFor="member-search" className="sr-only">
            Tìm kiếm thông minh trong danh bạ
          </label>
          <Search
            className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="member-search"
            type="text"
            enterKeyHint="search"
            autoComplete="off"
            value={filter.search}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            onKeyDown={handleDirSearchKeyDown}
            onChange={(e) => {
              onFilterChange({ ...filter, search: e.target.value });
              setSearchFocused(true);
            }}
            placeholder='Tìm tên, viết tắt, "đời 5", "vợ...", SĐT, Gmail...'
            className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-xl bg-white border border-[#DCD6CA] text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-emerald-900"
          />
          {filter.search && (
            <button
              type="button"
              onClick={() => onFilterChange({ ...filter, search: '' })}
              aria-label="Xóa từ khóa lọc"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          {/* Empty Focus: Recent searches & smart quick chips */}
          {searchFocused && !filter.search.trim() && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-20 bg-white border border-[#DCD6CA] rounded-xl shadow-lg p-3 space-y-2.5">
              {recentSearches.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-stone-500 inline-flex items-center gap-1">
                    <History className="w-3 h-3" aria-hidden="true" />
                    <span>Gần đây</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onFilterChange({ ...filter, search: item });
                          setSearchFocused(false);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E6E1D6] bg-[#FAF8F4] text-xs text-stone-700 hover:border-emerald-900/40 cursor-pointer"
                      >
                        <Clock className="w-3 h-3 text-stone-400" aria-hidden="true" />
                        <span>{item}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-stone-500 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-emerald-900" aria-hidden="true" />
                  <span>Gợi ý lọc nhanh</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {quickChips.slice(0, 5).map((chip) => (
                    <button
                      key={chip.query}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onFilterChange({ ...filter, search: chip.query });
                        setRecentSearches(saveRecentSearch(chip.query));
                        setSearchFocused(false);
                      }}
                      className="px-2 py-1 rounded-md border border-[#E6E1D6] bg-white text-xs text-stone-700 hover:bg-emerald-950/[0.04] hover:border-emerald-900/40 cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Relevance-Ranked Smart Suggestions Dropdown */}
          {searchSuggestions.length > 0 && (
            <div
              role="listbox"
              aria-label="Gợi ý nhanh"
              className="absolute left-0 right-0 top-full mt-1.5 z-20 bg-white border border-[#DCD6CA] rounded-xl shadow-lg overflow-hidden divide-y divide-[#EFECE4] max-h-80 overflow-y-auto"
            >
              {searchSuggestions.map(({ member, matchReason, highlightTerms }, idx) => {
                const doiLabel = lineageMap[member.id]?.doiLabel ?? `Đời ${member.generation}`;
                const parentLine = formatParentSummaryLine(member, memberById);
                const isActive = idx === activeSuggestIdx;
                return (
                  <div
                    key={member.id}
                    onMouseEnter={() => setActiveSuggestIdx(idx)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors ${
                      isActive ? 'bg-emerald-50/75' : 'hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectSuggestion(member.id);
                      }}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <MemberAvatar member={member} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold text-stone-900 truncate">
                            <HighlightedText
                              text={member.fullName}
                              query={highlightTerms.length > 0 ? highlightTerms : parsedSearchQuery.textTokens}
                            />
                          </span>
                          {member.id === myMemberId && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-900 text-white shrink-0">
                              Tôi
                            </span>
                          )}
                          <span className="text-[10.5px] font-medium text-amber-900 shrink-0">
                            {doiLabel}
                          </span>
                        </div>
                        {matchReason && (
                          <p className="text-[11px] font-medium text-sky-900 truncate">
                            {matchReason}
                          </p>
                        )}
                        <p className="text-[11.5px] text-stone-500 truncate tabular-nums">
                          {parentLine ? `${parentLine} · ` : ''}
                          {member.birthYear ? `SN ${member.birthYear}` : member.branch}
                          {member.province ? ` · ${member.province}` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onOpenTree(member.id);
                      }}
                      className="text-xs font-medium text-emerald-900 hover:underline whitespace-nowrap shrink-0 px-2 py-1 cursor-pointer"
                    >
                      Xem cây
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {filter.search.trim() && parsedSearchQuery.chips.length > 0 && !searchFocused && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px]">
              {parsedSearchQuery.chips.map((chip, idx) => (
                <span
                  key={`${chip.kind}-${idx}`}
                  className="px-1.5 py-0.5 rounded bg-emerald-950/[0.06] text-emerald-950 font-medium"
                >
                  {chip.label}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-generation" className="sr-only">
            Lọc theo đời
          </label>
          <select
            id="filter-generation"
            value={filter.generation === 'all' ? 'all' : String(filter.generation)}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                generation: e.target.value === 'all' ? 'all' : Number(e.target.value),
                drillGenerationKey: null,
              })
            }
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#DCD6CA] text-sm text-stone-800 focus:outline-none focus:border-emerald-900"
          >
            <option value="all">Tất cả các đời</option>
            {generations.map((g) => (
              <option key={g} value={g}>
                Đời thứ {g}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="filter-branch" className="sr-only">
            Lọc theo chi nhánh
          </label>
          <select
            id="filter-branch"
            value={filter.branch}
            onChange={(e) => onFilterChange({ ...filter, branch: e.target.value })}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#DCD6CA] text-sm text-stone-800 focus:outline-none focus:border-emerald-900"
          >
            <option value="all">Tất cả chi nhánh</option>
            {branches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div
          className="md:col-span-3 flex items-center p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8]"
          role="group"
          aria-label="Lọc trạng thái"
        >
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'living', label: 'Còn sống' },
              { id: 'deceased', label: 'Đã mất' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onFilterChange({ ...filter, status: item.id })}
              className={`flex-1 min-h-[34px] px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                filter.status === item.id
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Collapsible Advanced Filter Drawer */}
      {showAdvanced && (
        <div className="bg-white border border-[#E7E2D8] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
          <div className="space-y-1">
            <label htmlFor="filter-tag" className="block text-xs font-medium text-stone-600">
              Thẻ phân loại
            </label>
            <select
              id="filter-tag"
              value={filter.tagId}
              onChange={(e) => onFilterChange({ ...filter, tagId: e.target.value })}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900"
            >
              <option value="all">Tất cả thẻ ({tags.length})</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="filter-province" className="block text-xs font-medium text-stone-600">
              Tỉnh / Thành phố
            </label>
            <select
              id="filter-province"
              value={filter.province}
              onChange={(e) => onFilterChange({ ...filter, province: e.target.value })}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900"
            >
              <option value="all">Tất cả tỉnh thành</option>
              {provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="filter-gender" className="block text-xs font-medium text-stone-600">
              Giới tính
            </label>
            <select
              id="filter-gender"
              value={filter.gender}
              onChange={(e) =>
                onFilterChange({ ...filter, gender: e.target.value as Gender | 'all' })
              }
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-sm text-stone-900"
            >
              <option value="all">Nam & Nữ</option>
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 pt-4 sm:pt-5 text-xs font-medium text-stone-800 cursor-pointer">
            <input
              type="checkbox"
              checked={filter.onlyClanMemorial}
              onChange={(e) =>
                onFilterChange({ ...filter, onlyClanMemorial: e.target.checked })
              }
              className="w-4 h-4 rounded border-stone-300 accent-emerald-900"
            />
            <span>Chỉ hiện hồ sơ Giỗ dòng họ</span>
          </label>
        </div>
      )}

      {/* Collapsible Live Bảng theo Đời */}
      {showGenTable && outcome.generationTable.length > 0 && (
        <div
          data-testid="generation-table-panel"
          className="bg-white border border-[#E7E2D8] rounded-2xl overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#EFECE4] bg-[#FAF8F4] flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-stone-600">
              Bảng theo Đời ({outcome.layer1Base.length} hồ sơ) — bấm vào ô số để lọc nhanh danh sách bên dưới.
            </p>
            {hasDrill && (
              <button
                type="button"
                onClick={clearDrill}
                className="text-xs font-medium text-amber-900 hover:underline cursor-pointer"
              >
                Bỏ chọn ô đang lọc
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#EFECE4] text-xs font-medium text-stone-500">
                  <th className="py-2.5 px-4">Thế hệ</th>
                  <th className="py-2.5 px-4 text-right">Tổng</th>
                  <th className="py-2.5 px-4 text-right">Còn sống</th>
                  <th className="py-2.5 px-4 text-right">Đã mất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] tabular-nums">
                {outcome.generationTable.map((row) => {
                  const isTotalActive = drillGen === row.generationKey && drillStatus === 'all';
                  const isLivingActive =
                    drillGen === row.generationKey && drillStatus === 'living';
                  const isDeceasedActive =
                    drillGen === row.generationKey && drillStatus === 'deceased';
                  return (
                    <tr key={row.generationKey} className="hover:bg-[#FAF8F4]/80">
                      <td className="py-2.5 px-4 font-medium text-stone-900 whitespace-nowrap">
                        <span>{row.label}</span>
                        {row.hasMe && (
                          <span className="ml-2 text-xs font-medium text-amber-900">
                            ★ Tôi ở đây
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-4 text-right">
                        <button
                          type="button"
                          data-testid={`gen-cell-${row.generationKey}-all`}
                          onClick={() => handleDrillCell(row.generationKey, 'all')}
                          className={`px-2.5 py-1 rounded-md font-mono text-xs font-semibold transition-colors cursor-pointer ${
                            isTotalActive
                              ? 'bg-emerald-900 text-white'
                              : 'text-stone-800 hover:bg-stone-200/70'
                          }`}
                        >
                          {row.total}
                        </button>
                      </td>
                      <td className="py-1.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={row.living === 0}
                          data-testid={`gen-cell-${row.generationKey}-living`}
                          onClick={() => handleDrillCell(row.generationKey, 'living')}
                          className={`px-2.5 py-1 rounded-md font-mono text-xs font-semibold transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default ${
                            isLivingActive
                              ? 'bg-emerald-900 text-white'
                              : 'text-emerald-900 hover:bg-emerald-50'
                          }`}
                        >
                          {row.living}
                        </button>
                      </td>
                      <td className="py-1.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={row.deceased === 0}
                          data-testid={`gen-cell-${row.generationKey}-deceased`}
                          onClick={() => handleDrillCell(row.generationKey, 'deceased')}
                          className={`px-2.5 py-1 rounded-md font-mono text-xs font-semibold transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default ${
                            isDeceasedActive
                              ? 'bg-amber-900 text-white'
                              : 'text-stone-600 hover:bg-stone-200/70'
                          }`}
                        >
                          {row.deceased}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Active Drill Notice */}
      {hasDrill && (
        <div
          data-testid="active-drill-bar"
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-950/[0.05] border border-emerald-900/15 text-xs sm:text-sm text-emerald-950"
        >
          <span>
            Đang xem theo Bảng Đời:{' '}
            <strong>
              {drillGen === 'unknown' ? 'Chưa rõ đời' : drillGen ? `Đời ${drillGen}` : 'Mọi đời'}
              {drillStatus === 'living'
                ? ' · Còn sống'
                : drillStatus === 'deceased'
                  ? ' · Đã mất'
                  : ''}
            </strong>{' '}
            ({outcome.finalMembers.length} hồ sơ)
          </span>
          <button
            type="button"
            onClick={clearDrill}
            className="font-medium text-emerald-900 hover:underline cursor-pointer"
          >
            Bỏ lọc bảng ×
          </button>
        </div>
      )}

      {/* Hidden Tag Hint */}
      {outcome.hiddenTagHint && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-950/[0.04] border border-amber-900/15 text-xs sm:text-sm text-stone-800">
          <span>{outcome.hiddenTagHint.summaryText}</span>
          <div className="flex flex-wrap items-center gap-2">
            {outcome.hiddenTagHint.hiddenInLaws > 0 && !includeInLaws && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, includeInLaws: true })}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-900/25 text-xs font-medium text-amber-950 hover:bg-amber-50 cursor-pointer"
              >
                + Bật Gồm dâu/rể
              </button>
            )}
            <button
              type="button"
              onClick={() => handleChangeSubTab('all')}
              className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
            >
              Xem đủ {outcome.hiddenTagHint.totalAll} →
            </button>
          </div>
        </div>
      )}

      {/* Search Escape Hatch */}
      {filter.search.trim().length > 0 &&
        subTab !== 'all' &&
        outcome.allTabSearchMatchCount > outcome.finalMembers.length && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#DCD6CA] text-xs sm:text-sm text-stone-700">
            <span>
              Có <strong>{outcome.allTabSearchMatchCount}</strong> hồ sơ khớp từ khóa trong mục{' '}
              <strong>Tất cả</strong>.
            </span>
            <button
              type="button"
              onClick={() => handleChangeSubTab('all')}
              className="font-medium text-emerald-900 hover:underline cursor-pointer"
            >
              Chuyển sang Tất cả →
            </button>
          </div>
        )}

      {/* Member Cards Grid (Streamlined 3-tier hierarchy, 1 primary tap -> Quick Drawer, 1 quiet Tree icon) */}
      {outcome.finalMembers.length === 0 ? (
        <div className="bg-white border border-[#E7E2D8] rounded-2xl p-10 text-center space-y-3">
          <SlidersHorizontal className="w-7 h-7 text-stone-300 mx-auto" aria-hidden="true" />
          <h2 className="font-serif text-xl font-medium text-stone-900">
            Không tìm thấy thành viên phù hợp
          </h2>
          <p className="text-sm text-stone-500">
            Thử nhập từ khóa ngắn gọn hơn, chuyển sang mục Tất cả hoặc xóa bộ lọc hiện tại.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            {subTab !== 'all' && (
              <button
                type="button"
                onClick={() => handleChangeSubTab('all')}
                className="px-4 py-2 rounded-full border border-[#DCD6CA] bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 cursor-pointer"
              >
                Xem Tất cả ({outcome.tabCounts.all})
              </button>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-full bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div
            data-testid="member-directory-grid"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
          >
            {visibleMembers.map((member) => {
              const lin = lineageMap[member.id];
              const doiLabel = lin?.doiLabel ?? `Đời ${member.generation}`;
              const years = member.birthYear
                ? member.isLiving
                  ? `Sinh ${member.birthYear}`
                  : `${member.birthYear} – ${member.deathYear ?? '?'}`
                : member.isLiving
                  ? 'Còn sống'
                  : 'Tiên tổ';
              const subDetail = [
                !member.isLiving && member.lunarMemorialDate
                  ? `Giỗ ${formatLunarShort(member.lunarMemorialDate, member.isLunarLeapDeath)}`
                  : null,
                member.province,
                member.occupation,
              ]
                .filter(Boolean)
                .slice(0, 2)
                .join(' · ');

              return (
                <article
                  key={member.id}
                  className="bg-white border border-[#E7E2D8] hover:border-emerald-900/45 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProfile(member.id)}
                    className="flex items-center gap-3.5 text-left min-w-0 flex-1 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-900 rounded-lg"
                  >
                    <MemberAvatar member={member} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-serif text-[17px] font-semibold text-stone-900 group-hover:text-emerald-900 transition-colors truncate">
                          {member.fullName}
                        </h3>
                        {member.id === myMemberId && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-950/[0.08] text-emerald-900 shrink-0">
                            Tôi
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-stone-600 tabular-nums truncate">
                        <span className="font-medium text-emerald-950">{doiLabel}</span>
                        {member.branch ? ` · ${member.branch}` : ''}
                        {years ? ` · ${years}` : ''}
                      </p>
                      {subDetail && (
                        <p className="mt-1 text-xs text-stone-400 truncate">{subDetail}</p>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenTree(member.id)}
                    aria-label={`Xem cây gia phả của ${member.fullName}`}
                    title="Xem trên Cây gia phả"
                    className="min-h-[38px] min-w-[38px] rounded-xl border border-transparent hover:border-[#E7E2D8] hover:bg-[#FAF8F4] flex items-center justify-center text-stone-400 hover:text-emerald-900 transition-colors shrink-0 cursor-pointer"
                  >
                    <GitBranch className="w-4 h-4" />
                  </button>
                </article>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="px-5 py-2.5 rounded-full border border-[#DCD6CA] bg-white text-xs sm:text-sm font-medium text-stone-800 hover:border-emerald-900 hover:text-emerald-900 transition-colors cursor-pointer"
              >
                Xem thêm {Math.min(PAGE_SIZE, remainingCount)} hồ sơ (còn {remainingCount})
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
