import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  GitBranch,
  History,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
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
import {
  evaluateDirectoryFilters,
  getClanGenerationBucket,
  getDisplayBranchLabel,
} from '../utils/lineage';
import { classifyAllMembersKinship } from '../utils/statsAnalytics';
import { formatCleanLocationLabel } from '../utils/clanMapGeo';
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
  const [showFiltersSheet, setShowFiltersSheet] = useState(false);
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

  // Default to living Dòng tộc Đinh Xuân + Dâu/Rể
  const hasDinhXuanClan = useMemo(
    () => activeMembers.some((m) => Boolean(lineageMap[m.id]?.isBloodDinhXuan)),
    [activeMembers, lineageMap]
  );
  const subTab: DirectorySubTab = filter.subTab ?? 'dinhxuan';
  const includeInLaws = Boolean(filter.includeInLaws);
  const drillGen = filter.drillGenerationKey ?? null;
  const drillStatus = filter.drillStatus ?? 'all';
  const drillGender = filter.drillGender ?? 'all';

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
    drillGender,
  ]);

  const generations = useMemo(() => {
    const set = new Set<number>();
    for (const m of activeMembers) {
      const num = getClanGenerationBucket(m, lineageMap[m.id], hasDinhXuanClan).num;
      if (num !== null && num > 0) set.add(num);
    }
    return [...set].sort((a, b) => a - b);
  }, [activeMembers, lineageMap, hasDinhXuanClan]);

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
            .map((m) => formatCleanLocationLabel(m.province))
            .filter((p): p is string => Boolean(p))
        ),
      ].sort((a, b) => a.localeCompare(b, 'vi')),
    [activeMembers]
  );

  const deferredSearch = useDeferredValue(filter.search);
  const deferredFilter = useMemo(
    () =>
      deferredSearch === filter.search
        ? { ...filter, subTab }
        : { ...filter, subTab, search: deferredSearch },
    [filter, subTab, deferredSearch]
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

  const kinshipMap = useMemo(
    () => classifyAllMembersKinship(activeMembers, marriages ?? [], lineageMap),
    [activeMembers, marriages, lineageMap]
  );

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
          (getClanGenerationBucket(a.member, lineageMap[a.member.id], hasDinhXuanClan).num ?? 999) -
            (getClanGenerationBucket(b.member, lineageMap[b.member.id], hasDinhXuanClan).num ??
              999) ||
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

  // Count active filters inside the Bộ lọc drawer (status is visible on the header bar)
  const drawerActiveCount =
    (filter.generation !== 'all' ? 1 : 0) +
    (filter.branch !== 'all' ? 1 : 0) +
    (filter.tagId !== 'all' ? 1 : 0) +
    (filter.gender !== 'all' ? 1 : 0) +
    (filter.province !== 'all' ? 1 : 0) +
    (filter.onlyClanMemorial ? 1 : 0) +
    (subTab === 'dinhxuan' && !includeInLaws ? 1 : 0);

  const hasDrill = Boolean(drillGen || drillStatus !== 'all' || drillGender !== 'all');

  const hasAnyActiveFilter =
    filter.search.trim().length > 0 || drawerActiveCount > 0 || hasDrill;

  const handleChangeSubTab = (nextSubTab: DirectorySubTab) => {
    onFilterChange({
      ...filter,
      subTab: nextSubTab,
      // When switching to "dinhxuan", default includeInLaws to true unless explicitly toggled off while already on dinhxuan
      includeInLaws: nextSubTab === 'dinhxuan' && subTab !== 'dinhxuan' ? true : filter.includeInLaws,
      status: nextSubTab === 'living' && filter.status === 'deceased' ? 'all' : filter.status,
      drillGenerationKey: null,
      drillStatus: 'all',
      drillGender: 'all',
    });
  };

  /**
   * GAS-parity cell drill-down supporting both row cells (generationKey !== null)
   * and footer "Tổng cộng" cells (generationKey === null).
   */
  const handleSelectDoiCell = (
    generationKey: string | null,
    mode: 'all' | 'status' | 'gender',
    value: 'all' | 'living' | 'deceased' | Gender
  ) => {
    const nextStatus: 'all' | 'living' | 'deceased' =
      mode === 'status' ? (value as 'living' | 'deceased') : 'all';
    const nextGender: Gender | 'all' = mode === 'gender' ? (value as Gender) : 'all';

    // Clicking "Tổng cộng" label/total clears table drill-down cleanly
    if (generationKey === null && mode === 'all') {
      onFilterChange({
        ...filter,
        drillGenerationKey: null,
        drillStatus: 'all',
        drillGender: 'all',
      });
      return;
    }

    const isSame =
      drillGen === generationKey && drillStatus === nextStatus && drillGender === nextGender;

    onFilterChange({
      ...filter,
      drillGenerationKey: isSame ? null : generationKey,
      drillStatus: isSame ? 'all' : nextStatus,
      drillGender: isSame ? 'all' : nextGender,
    });
  };

  const isDoiCellActive = (
    generationKey: string | null,
    mode: 'all' | 'status' | 'gender',
    value: 'all' | 'living' | 'deceased' | Gender
  ): boolean => {
    const targetStatus = mode === 'status' ? value : 'all';
    const targetGender = mode === 'gender' ? value : 'all';
    if (generationKey === null && mode === 'all') {
      return !hasDrill;
    }
    return drillGen === generationKey && drillStatus === targetStatus && drillGender === targetGender;
  };

  const clearDrill = () => {
    onFilterChange({
      ...filter,
      drillGenerationKey: null,
      drillStatus: 'all',
      drillGender: 'all',
    });
  };

  const resetFilters = (resetToDefault = false) => {
    onFilterChange({
      search: '',
      subTab: resetToDefault ? 'dinhxuan' : subTab,
      includeInLaws: resetToDefault ? true : subTab === 'dinhxuan' ? true : includeInLaws,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: resetToDefault ? 'living' : filter.status,
      province: 'all',
      onlyClanMemorial: false,
      drillGenerationKey: null,
      drillStatus: 'all',
      drillGender: 'all',
    });
  };

  // Default group order: Dòng tộc Đinh Xuân & Dâu/Rể first (status-scoped counts for clarity)
  const scopedCounts = outcome.statusScopedCounts;
  const primaryTabs: Array<{ id: DirectorySubTab; label: string; shortLabel: string; count: number }> = [
    {
      id: 'dinhxuan',
      label: includeInLaws ? 'Đinh Xuân & Dâu/Rể' : 'Chính tộc Đinh Xuân',
      shortLabel: includeInLaws ? 'ĐX & Dâu/Rể' : 'Chính tộc',
      count: includeInLaws ? scopedCounts.dinhxuanWithInLaws : scopedCounts.dinhxuan,
    },
    { id: 'inlaws', label: 'Chỉ Dâu / Rể', shortLabel: 'Dâu / Rể', count: scopedCounts.inlaws },
    { id: 'all', label: 'Tất cả (gồm ngoại)', shortLabel: 'Tất cả', count: scopedCounts.all },
  ];
  if (scopedCounts.isolated > 0 || subTab === 'isolated') {
    primaryTabs.push({
      id: 'isolated',
      label: 'Chưa gắn nhánh',
      shortLabel: 'Chưa nối',
      count: scopedCounts.isolated,
    });
  }

  const selectedTagName =
    filter.tagId !== 'all' ? tags.find((t) => t.id === filter.tagId)?.name : null;

  const { generationTotals } = outcome;
  const clanGenerationCount = useMemo(
    () => outcome.generationTable.filter((r) => !r.isExternal).length,
    [outcome.generationTable]
  );
  const hasExternalGenRow = useMemo(
    () => outcome.generationTable.some((r) => r.isExternal),
    [outcome.generationTable]
  );
  const maxRowTotal = useMemo(
    () => Math.max(1, ...outcome.generationTable.map((r) => r.total)),
    [outcome.generationTable]
  );

  return (
    <section aria-labelledby="directory-heading" className="w-full min-w-0 space-y-3.5 sm:space-y-4">
      {/* ==================== ZONE 1: COMPACT ORGANIZED CONTROL HEADER ==================== */}
      <div className="bg-white rounded-2xl border border-[#E7E2D8] shadow-xs p-2.5 sm:p-3.5 space-y-2.5">
        {/* Row 1: Title + Status Switcher (Default: Còn sống) + Clan Group Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-center justify-between lg:justify-start gap-2.5 min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <h1
                id="directory-heading"
                className="font-serif text-lg sm:text-xl font-semibold text-stone-900 tracking-tight truncate"
              >
                Danh bạ toàn họ
              </h1>
              <span className="text-xs text-stone-500 tabular-nums shrink-0">
                <strong className="font-semibold text-emerald-950">
                  {outcome.finalMembers.length}
                </strong>
                {' / '}
                {activeMembers.length}
              </span>
            </div>

            {/* Compact 3-way Living / All / Deceased Switcher */}
            <div
              role="group"
              aria-label="Trạng thái còn sống hoặc đã mất"
              className="inline-flex items-center p-0.5 rounded-lg bg-[#FAF8F4] border border-[#EFECE4] shrink-0"
            >
              {(
                [
                  { id: 'living', label: 'Sống', title: 'Chỉ người còn sống (mặc định)' },
                  { id: 'all', label: 'Tất cả', title: 'Cả còn sống và tiên tổ đã mất' },
                  { id: 'deceased', label: 'Mất', title: 'Chỉ tiên tổ đã khuất' },
                ] as const
              ).map((st) => {
                const active = filter.status === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    title={st.title}
                    data-testid={`status-pill-${st.id}`}
                    onClick={() =>
                      onFilterChange({
                        ...filter,
                        subTab: st.id === 'deceased' && subTab === 'living' ? 'dinhxuan' : subTab,
                        status: st.id,
                        drillGenerationKey: null,
                        drillStatus: 'all',
                        drillGender: 'all',
                      })
                    }
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer min-h-[28px] ${
                      active
                        ? 'bg-emerald-900 text-white shadow-xs'
                        : 'text-stone-600 hover:bg-white hover:text-stone-900'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Phân nhóm danh bạ dòng họ"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full p-0.5 rounded-xl bg-[#FAF8F4] border border-[#EFECE4]"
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
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[34px] ${
                    active
                      ? 'bg-emerald-950 text-white shadow-xs'
                      : 'text-stone-600 hover:bg-white hover:text-stone-950'
                  }`}
                >
                  <span className="sm:hidden">{t.shortLabel}</span>
                  <span className="hidden sm:inline">{t.label}</span>
                  <span
                    className={`font-mono text-[10.5px] tabular-nums ${
                      active ? 'text-emerald-200' : 'text-stone-400'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Strictly 1 Slim Primary Bar (Smart Search + Bảng theo Đời + Bộ lọc Drawer Trigger) */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="member-search" className="sr-only">
              Tìm kiếm thông minh trong danh bạ
            </label>
            <Search
              className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
              placeholder='Tìm tên, "đời 14", "vợ...", SĐT, Gmail...'
              className="w-full min-h-[40px] pl-9 pr-8 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#E7E2D8] text-xs sm:text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:outline-none focus:border-emerald-900 transition-colors"
            />
            {filter.search && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, search: '' })}
                aria-label="Xóa từ khóa lọc"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-200/70 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            {/* Empty Focus: Recent searches & smart quick chips */}
            {searchFocused && !filter.search.trim() && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-[#DCD6CA] rounded-xl shadow-lg p-3 space-y-2.5">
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
                className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-[#DCD6CA] rounded-xl shadow-lg overflow-hidden divide-y divide-[#EFECE4] max-h-80 overflow-y-auto"
              >
                {searchSuggestions.map(({ member, matchReason, highlightTerms }, idx) => {
                  const doiLabel =
                    lineageMap[member.id]?.doiLabel ??
                    (hasDinhXuanClan ? 'Hệ bên ngoại / Thông gia' : `Đời ${member.generation}`);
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
                                query={
                                  highlightTerms.length > 0
                                    ? highlightTerms
                                    : parsedSearchQuery.textTokens
                                }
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
                            {member.birthYear
                              ? `SN ${member.birthYear}`
                              : kinshipMap[member.id]?.safeBranchLabel ||
                                getDisplayBranchLabel(member, lineageMap[member.id], hasDinhXuanClan)}
                            {member.province ? ` · ${formatCleanLocationLabel(member.province)}` : ''}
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
          </div>

          {/* Primary Action 1: Bảng theo Đời */}
          <button
            type="button"
            data-testid="toggle-gen-table-btn"
            onClick={() => setShowGenTable((v) => !v)}
            aria-expanded={showGenTable}
            className={`shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              showGenTable || hasDrill
                ? 'border-emerald-950 bg-emerald-950 text-white shadow-xs'
                : 'border-[#E7E2D8] bg-white text-stone-800 hover:bg-[#FAF8F4]'
            }`}
          >
            <Table2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Bảng Đời</span>
            <span className="hidden sm:inline">
              Bảng theo Đời ({clanGenerationCount}
              {hasExternalGenRow ? '+1' : ''})
            </span>
            {showGenTable ? (
              <ChevronUp className="w-3.5 h-3.5 hidden sm:inline" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 hidden sm:inline" aria-hidden="true" />
            )}
          </button>

          {/* Primary Action 2: Unified Partitioned Bộ lọc Drawer */}
          <button
            type="button"
            data-testid="directory-filters-toggle"
            onClick={() => setShowFiltersSheet((v) => !v)}
            aria-expanded={showFiltersSheet}
            className={`shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              showFiltersSheet || drawerActiveCount > 0
                ? 'border-emerald-900 bg-emerald-950/[0.07] text-emerald-950'
                : 'border-[#E7E2D8] bg-white text-stone-800 hover:bg-[#FAF8F4]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
            <span>Bộ lọc</span>
            {drawerActiveCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-emerald-900 text-white text-[10px] font-bold inline-flex items-center justify-center">
                {drawerActiveCount}
              </span>
            )}
          </button>
        </div>

        {/* Quiet Active Filter Summary Chips (Only renders when extra filters or smart search chips exist) */}
        {(drawerActiveCount > 0 ||
          (filter.search.trim().length > 0 && parsedSearchQuery.chips.length > 0 && !searchFocused)) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
            {filter.search.trim() &&
              !searchFocused &&
              parsedSearchQuery.chips.map((chip, idx) => (
                <span
                  key={`${chip.kind}-${idx}`}
                  className="px-2 py-0.5 rounded-full bg-emerald-950/[0.07] text-emerald-950 font-medium"
                >
                  {chip.label}
                </span>
              ))}

            {filter.generation !== 'all' && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, generation: 'all' })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF8F4] border border-[#E7E2D8] text-stone-700 font-medium hover:border-stone-400 cursor-pointer"
              >
                <span>Đời {filter.generation}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}

            {filter.branch !== 'all' && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, branch: 'all' })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF8F4] border border-[#E7E2D8] text-stone-700 font-medium hover:border-stone-400 cursor-pointer"
              >
                <span>{filter.branch}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}

            {filter.gender !== 'all' && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, gender: 'all' })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 font-medium cursor-pointer"
              >
                <span>{filter.gender === 'male' ? 'Nam' : 'Nữ'}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}

            {selectedTagName && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, tagId: 'all' })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-950 font-medium cursor-pointer"
              >
                <span>Thẻ: {selectedTagName}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}

            {filter.province !== 'all' && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, province: 'all' })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF8F4] border border-[#E7E2D8] text-stone-700 font-medium cursor-pointer"
              >
                <span>{filter.province}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}

            {filter.onlyClanMemorial && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, onlyClanMemorial: false })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-950 font-medium cursor-pointer"
              >
                <span>Giỗ dòng họ</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}

            {subTab === 'dinhxuan' && !includeInLaws && (
              <button
                type="button"
                onClick={() => onFilterChange({ ...filter, includeInLaws: true })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-950 font-medium cursor-pointer"
              >
                <span>Chỉ Chính tộc (ẩn Dâu/Rể)</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}

            {hasAnyActiveFilter && (
              <button
                type="button"
                onClick={() => resetFilters(false)}
                className="px-2 py-0.5 font-semibold text-amber-900 hover:underline cursor-pointer"
              >
                Xóa lọc
              </button>
            )}
          </div>
        )}
      </div>

      {/* ==================== ZONE 2: PARTITIONED FILTER SHEET (MOBILE BOTTOM SHEET / DESKTOP PANEL) ==================== */}
      {showFiltersSheet && (
        <div
          className="fixed inset-0 z-50 sm:static sm:inset-auto sm:z-20 flex items-end sm:block bg-stone-950/40 sm:bg-transparent backdrop-blur-[1px] sm:backdrop-blur-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowFiltersSheet(false);
          }}
        >
          <div className="w-full max-h-[82dvh] overflow-y-auto sm:max-h-none bg-white rounded-t-3xl sm:rounded-2xl border border-[#E7E2D8] shadow-xl sm:shadow-xs p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EFECE4]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <h2 className="text-sm font-bold text-stone-900">Bộ lọc &amp; Tùy chỉnh Danh bạ</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowFiltersSheet(false)}
                aria-label="Đóng bộ lọc"
                className="w-8 h-8 rounded-full hover:bg-stone-100 inline-flex items-center justify-center text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {/* Group 1: Thế hệ, Chi nhánh & Thẻ */}
              <div className="space-y-2.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                  1. Thế hệ &amp; Chi nhánh
                </p>

                <div className="space-y-1">
                  <label htmlFor="filter-generation" className="block font-medium text-stone-700">
                    Lọc theo Đời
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
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-xs sm:text-sm text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                  >
                    <option value="all">Tất cả các đời</option>
                    {generations.map((g) => (
                      <option key={g} value={g}>
                        Đời thứ {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="filter-branch" className="block font-medium text-stone-700">
                    Chi nhánh
                  </label>
                  <select
                    id="filter-branch"
                    value={filter.branch}
                    onChange={(e) => onFilterChange({ ...filter, branch: e.target.value })}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-xs sm:text-sm text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                  >
                    <option value="all">Tất cả chi nhánh</option>
                    {branches.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="filter-tag" className="block font-medium text-stone-700">
                    Thẻ phân loại
                  </label>
                  <select
                    id="filter-tag"
                    value={filter.tagId}
                    onChange={(e) => onFilterChange({ ...filter, tagId: e.target.value })}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-xs sm:text-sm text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                  >
                    <option value="all">Tất cả thẻ ({tags.length})</option>
                    {tags.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Group 2: Trạng thái & Giới tính */}
              <div className="space-y-2.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                  2. Trạng thái &amp; Giới tính
                </p>

                <div className="space-y-1">
                  <span className="block font-medium text-stone-700">Trạng thái hồ sơ</span>
                  <div
                    className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#FAF8F4] border border-[#E7E2D8]"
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
                        onClick={() =>
                          onFilterChange({
                            ...filter,
                            subTab:
                              item.id === 'deceased' && subTab === 'living' ? 'all' : subTab,
                            status: item.id,
                          })
                        }
                        className={`min-h-[34px] px-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                          filter.status === item.id
                            ? 'bg-emerald-950 text-white shadow-xs'
                            : 'text-stone-600 hover:bg-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="block font-medium text-stone-700">Giới tính</span>
                  <div
                    className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#FAF8F4] border border-[#E7E2D8]"
                    role="group"
                    aria-label="Lọc giới tính"
                  >
                    {(
                      [
                        { id: 'all', label: 'Nam & Nữ' },
                        { id: 'male', label: 'Nam' },
                        { id: 'female', label: 'Nữ' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          onFilterChange({ ...filter, gender: item.id as Gender | 'all' })
                        }
                        className={`min-h-[34px] px-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                          filter.gender === item.id
                            ? 'bg-emerald-950 text-white shadow-xs'
                            : 'text-stone-600 hover:bg-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {subTab === 'dinhxuan' && outcome.tabCounts.inlaws > 0 && (
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                    <span className="font-semibold text-stone-800">
                      Gồm dâu / rể (+{outcome.tabCounts.inlaws})
                    </span>
                    <input
                      type="checkbox"
                      checked={includeInLaws}
                      onChange={(e) =>
                        onFilterChange({ ...filter, includeInLaws: e.target.checked })
                      }
                      className="w-4 h-4 accent-emerald-900 rounded"
                    />
                  </label>
                )}
              </div>

              {/* Group 3: Địa bàn, Sự kiện & Đặt lại */}
              <div className="space-y-2.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                  3. Địa bàn &amp; Thao tác
                </p>

                <div className="space-y-1">
                  <label htmlFor="filter-province" className="block font-medium text-stone-700">
                    Tỉnh / Thành phố
                  </label>
                  <select
                    id="filter-province"
                    value={filter.province}
                    onChange={(e) => onFilterChange({ ...filter, province: e.target.value })}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#DCD6CA] text-xs sm:text-sm text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                  >
                    <option value="all">Tất cả tỉnh thành</option>
                    {provinces.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#EFECE4] cursor-pointer">
                  <span className="font-semibold text-stone-800">Chỉ hiện hồ sơ Giỗ dòng họ</span>
                  <input
                    type="checkbox"
                    checked={filter.onlyClanMemorial}
                    onChange={(e) =>
                      onFilterChange({ ...filter, onlyClanMemorial: e.target.checked })
                    }
                    className="w-4 h-4 accent-amber-700 rounded"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      resetFilters(true);
                      setShowFiltersSheet(false);
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-stone-200/60 font-semibold text-stone-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mặc định</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFiltersSheet(false)}
                    className="min-h-[38px] px-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 text-white font-semibold cursor-pointer"
                  >
                    Áp dụng ({outcome.finalMembers.length})
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ZONE 3: DETAILED GAS-PARITY BẢNG THEO ĐỜI WITH INTERACTIVE TFOOT ==================== */}
      {showGenTable && outcome.generationTable.length > 0 && (
        <div
          data-testid="generation-table-panel"
          className="bg-white border border-[#E7E2D8] rounded-2xl shadow-xs overflow-hidden"
        >
          {/* Rich Summary Header */}
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-[#EFECE4] bg-[#FAF8F4] flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-semibold text-emerald-950 flex flex-wrap items-center gap-1.5">
                <Table2 className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                <span>
                  Bảng thống kê theo Đời Dòng tộc ({clanGenerationCount} đời ·{' '}
                  {generationTotals.total} hồ sơ)
                </span>
                {generationTotals.bloodCount > 0 && generationTotals.inLawCount > 0 && (
                  <span className="text-[11px] font-medium text-stone-600 tabular-nums">
                    ({generationTotals.bloodCount} chính tộc · {generationTotals.inLawCount} dâu/rể theo thế hệ)
                  </span>
                )}
              </p>
              <p className="text-[11px] text-stone-500">
                Dâu/Rể tính theo thế hệ vợ/chồng Đinh Xuân; hệ bên ngoại tách riêng, không tính vào Đời Dòng tộc. Bấm ô số để lọc nhanh.
              </p>
            </div>
            {hasDrill && (
              <button
                type="button"
                onClick={clearDrill}
                className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200/80 text-xs font-semibold text-amber-950 cursor-pointer"
              >
                Bỏ chọn ô đang lọc ×
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-emerald-50/85 text-emerald-950 text-[11px] sm:text-xs uppercase tracking-wide border-b border-emerald-200/70">
                <tr>
                  <th className="py-2.5 px-2.5 sm:px-4 font-bold">Đời / Thế hệ</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-center font-bold">Tổng</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-center font-bold text-sky-900">Nam</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-center font-bold text-rose-900">Nữ</th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-center font-bold text-emerald-900">
                    Sống
                  </th>
                  <th className="py-2.5 px-1.5 sm:px-3 text-center font-bold text-stone-600">
                    Mất
                  </th>
                  <th className="hidden lg:table-cell py-2.5 px-2.5 text-center font-bold text-amber-950">
                    ĐX / D-R
                  </th>
                  <th className="hidden md:table-cell py-2.5 px-3 text-right font-bold text-stone-600">
                    Cơ cấu Nam / Nữ
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#EFECE4] tabular-nums">
                {outcome.generationTable.map((row) => {
                  const rowIsActive = drillGen === row.generationKey;
                  const maleWidthPct = Math.round((row.male / maxRowTotal) * 100);
                  const femaleWidthPct = Math.round((row.female / maxRowTotal) * 100);

                  return (
                    <tr
                      key={row.generationKey}
                      className={`transition-colors ${
                        rowIsActive
                          ? 'bg-amber-50/75'
                          : row.isExternal
                            ? 'bg-stone-50/90 hover:bg-stone-100/70'
                            : row.hasMe
                              ? 'bg-emerald-50/45 hover:bg-emerald-50/80'
                              : 'hover:bg-[#FAF8F4]'
                      }`}
                    >
                      {/* Đời */}
                      <td
                        className={`py-2 px-2.5 sm:px-4 font-bold ${
                          row.isExternal ? 'text-stone-600' : 'text-emerald-950'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectDoiCell(row.generationKey, 'all', 'all')}
                          className="inline-flex flex-wrap items-center gap-1.5 text-left hover:underline cursor-pointer"
                        >
                          <span className={row.isExternal ? 'text-xs font-semibold' : 'whitespace-nowrap'}>
                            {row.label}
                          </span>
                          {row.hasMe && (
                            <span
                              title="Hồ sơ của bạn thuộc thế hệ này"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-800 text-white text-[10px] font-bold leading-none whitespace-nowrap"
                            >
                              <Star
                                className="w-2.5 h-2.5 text-amber-300 fill-amber-300"
                                aria-hidden="true"
                              />
                              <span>Tôi ở đây</span>
                            </span>
                          )}
                          {rowIsActive && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[9.5px] font-bold leading-none whitespace-nowrap">
                              Đang lọc
                            </span>
                          )}
                        </button>
                      </td>

                      {/* Tổng */}
                      <td className="py-1.5 px-1.5 sm:px-3 text-center">
                        <button
                          type="button"
                          data-testid={`gen-cell-${row.generationKey}-all`}
                          onClick={() => handleSelectDoiCell(row.generationKey, 'all', 'all')}
                          className={`min-w-[30px] px-2 py-1 rounded-lg font-mono text-xs font-extrabold transition-colors cursor-pointer ${
                            isDoiCellActive(row.generationKey, 'all', 'all')
                              ? 'bg-emerald-900 text-white ring-2 ring-emerald-400/70'
                              : 'bg-stone-100 hover:bg-emerald-100 text-stone-900'
                          }`}
                        >
                          {row.total}
                        </button>
                      </td>

                      {/* Nam */}
                      <td className="py-1.5 px-1.5 sm:px-3 text-center">
                        <button
                          type="button"
                          disabled={row.male === 0}
                          data-testid={`gen-cell-${row.generationKey}-male`}
                          onClick={() => handleSelectDoiCell(row.generationKey, 'gender', 'male')}
                          className={`min-w-[28px] px-2 py-1 rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer disabled:bg-transparent disabled:text-stone-300 disabled:cursor-default ${
                            isDoiCellActive(row.generationKey, 'gender', 'male')
                              ? 'bg-sky-700 text-white ring-2 ring-sky-300'
                              : 'bg-sky-50 hover:bg-sky-100 text-sky-800'
                          }`}
                        >
                          {row.male}
                        </button>
                      </td>

                      {/* Nữ */}
                      <td className="py-1.5 px-1.5 sm:px-3 text-center">
                        <button
                          type="button"
                          disabled={row.female === 0}
                          data-testid={`gen-cell-${row.generationKey}-female`}
                          onClick={() => handleSelectDoiCell(row.generationKey, 'gender', 'female')}
                          className={`min-w-[28px] px-2 py-1 rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer disabled:bg-transparent disabled:text-stone-300 disabled:cursor-default ${
                            isDoiCellActive(row.generationKey, 'gender', 'female')
                              ? 'bg-rose-700 text-white ring-2 ring-rose-300'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-800'
                          }`}
                        >
                          {row.female}
                        </button>
                      </td>

                      {/* Còn sống */}
                      <td className="py-1.5 px-1.5 sm:px-3 text-center">
                        <button
                          type="button"
                          disabled={row.living === 0}
                          data-testid={`gen-cell-${row.generationKey}-living`}
                          onClick={() => handleSelectDoiCell(row.generationKey, 'status', 'living')}
                          className={`min-w-[28px] px-2 py-1 rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer disabled:bg-transparent disabled:text-stone-300 disabled:cursor-default ${
                            isDoiCellActive(row.generationKey, 'status', 'living')
                              ? 'bg-emerald-700 text-white ring-2 ring-emerald-300'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {row.living}
                        </button>
                      </td>

                      {/* Đã mất */}
                      <td className="py-1.5 px-1.5 sm:px-3 text-center">
                        <button
                          type="button"
                          disabled={row.deceased === 0}
                          data-testid={`gen-cell-${row.generationKey}-deceased`}
                          onClick={() =>
                            handleSelectDoiCell(row.generationKey, 'status', 'deceased')
                          }
                          className={`min-w-[28px] px-2 py-1 rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer disabled:bg-transparent disabled:text-stone-300 disabled:cursor-default ${
                            isDoiCellActive(row.generationKey, 'status', 'deceased')
                              ? 'bg-stone-800 text-white ring-2 ring-stone-400'
                              : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                          }`}
                        >
                          {row.deceased}
                        </button>
                      </td>

                      {/* ĐX / Dâu-Rể breakdown (desktop lg+) */}
                      <td className="hidden lg:table-cell py-2 px-2.5 text-center text-[11px] font-mono text-stone-600 whitespace-nowrap">
                        {row.isExternal ? (
                          <span className="text-stone-400">Bên ngoại</span>
                        ) : (
                          <span>
                            <strong className="text-emerald-950">{row.bloodCount}</strong>
                            <span className="text-stone-400 mx-0.5">/</span>
                            <span className="text-amber-900 font-semibold">{row.inLawCount}</span>
                          </span>
                        )}
                      </td>

                      {/* Visual Proportion Bar (GAS style, desktop md+) */}
                      <td className="hidden md:table-cell py-2 px-3">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-24 h-2 rounded-full bg-stone-100 overflow-hidden flex">
                            {row.male > 0 && (
                              <div
                                className="h-full bg-sky-500/85"
                                style={{ width: `${maleWidthPct}%` }}
                                title={`Nam: ${row.male}`}
                              />
                            )}
                            {row.female > 0 && (
                              <div
                                className="h-full bg-rose-400/85"
                                style={{ width: `${femaleWidthPct}%` }}
                                title={`Nữ: ${row.female}`}
                              />
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-stone-500 w-9 text-right">
                            {row.sharePercent}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* GAS-Parity Interactive Footer Total Row (<tfoot>) */}
              <tfoot
                data-testid="gen-total-row"
                className="bg-emerald-50/95 border-t-2 border-emerald-200 tabular-nums"
              >
                <tr>
                  <td className="py-2.5 px-2.5 sm:px-4 font-extrabold text-emerald-950 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSelectDoiCell(null, 'all', 'all')}
                      title="Bấm để bỏ lọc Đời và xem toàn bộ danh sách hiện tại"
                      className="hover:underline text-left cursor-pointer"
                    >
                      Tổng cộng ({clanGenerationCount} đời{hasExternalGenRow ? ' + ngoại' : ''})
                    </button>
                  </td>
                  <td className="py-2 px-1.5 sm:px-3 text-center">
                    <button
                      type="button"
                      data-testid="gen-total-all"
                      onClick={() => handleSelectDoiCell(null, 'all', 'all')}
                      className={`min-w-[30px] px-2 py-1 rounded-lg font-mono text-xs font-extrabold transition-colors cursor-pointer ${
                        isDoiCellActive(null, 'all', 'all')
                          ? 'bg-emerald-950 text-white'
                          : 'bg-emerald-200/80 hover:bg-emerald-300 text-emerald-950'
                      }`}
                    >
                      {generationTotals.total}
                    </button>
                  </td>
                  <td className="py-2 px-1.5 sm:px-3 text-center">
                    <button
                      type="button"
                      data-testid="gen-total-male"
                      disabled={generationTotals.male === 0}
                      onClick={() => handleSelectDoiCell(null, 'gender', 'male')}
                      className={`min-w-[28px] px-2 py-1 rounded-lg font-mono text-xs font-extrabold transition-colors cursor-pointer disabled:bg-transparent disabled:text-stone-300 disabled:cursor-default ${
                        isDoiCellActive(null, 'gender', 'male')
                          ? 'bg-sky-700 text-white ring-2 ring-sky-300'
                          : 'bg-sky-100 hover:bg-sky-200 text-sky-950'
                      }`}
                    >
                      {generationTotals.male}
                    </button>
                  </td>
                  <td className="py-2 px-1.5 sm:px-3 text-center">
                    <button
                      type="button"
                      data-testid="gen-total-female"
                      disabled={generationTotals.female === 0}
                      onClick={() => handleSelectDoiCell(null, 'gender', 'female')}
                      className={`min-w-[28px] px-2 py-1 rounded-lg font-mono text-xs font-extrabold transition-colors cursor-pointer disabled:bg-transparent disabled:text-stone-300 disabled:cursor-default ${
                        isDoiCellActive(null, 'gender', 'female')
                          ? 'bg-rose-700 text-white ring-2 ring-rose-300'
                          : 'bg-rose-100 hover:bg-rose-200 text-rose-950'
                      }`}
                    >
                      {generationTotals.female}
                    </button>
                  </td>
                  <td className="py-2 px-1.5 sm:px-3 text-center">
                    <button
                      type="button"
                      data-testid="gen-total-living"
                      disabled={generationTotals.living === 0}
                      onClick={() => handleSelectDoiCell(null, 'status', 'living')}
                      className={`min-w-[28px] px-2 py-1 rounded-lg font-mono text-xs font-extrabold transition-colors cursor-pointer disabled:bg-transparent disabled:text-stone-300 disabled:cursor-default ${
                        isDoiCellActive(null, 'status', 'living')
                          ? 'bg-emerald-700 text-white ring-2 ring-emerald-300'
                          : 'bg-emerald-200/75 hover:bg-emerald-300 text-emerald-950'
                      }`}
                    >
                      {generationTotals.living}
                    </button>
                  </td>
                  <td className="py-2 px-1.5 sm:px-3 text-center">
                    <button
                      type="button"
                      data-testid="gen-total-deceased"
                      disabled={generationTotals.deceased === 0}
                      onClick={() => handleSelectDoiCell(null, 'status', 'deceased')}
                      className={`min-w-[28px] px-2 py-1 rounded-lg font-mono text-xs font-extrabold transition-colors cursor-pointer disabled:bg-transparent disabled:text-stone-300 disabled:cursor-default ${
                        isDoiCellActive(null, 'status', 'deceased')
                          ? 'bg-stone-800 text-white ring-2 ring-stone-400'
                          : 'bg-stone-200 hover:bg-stone-300 text-stone-800'
                      }`}
                    >
                      {generationTotals.deceased}
                    </button>
                  </td>
                  <td className="hidden lg:table-cell py-2 px-2.5 text-center text-[11px] font-mono font-bold whitespace-nowrap">
                    <span className="text-emerald-950">{generationTotals.bloodCount}</span>
                    <span className="text-stone-400 mx-0.5">/</span>
                    <span className="text-amber-900">{generationTotals.inLawCount}</span>
                  </td>
                  <td className="hidden md:table-cell py-2 px-3 text-right text-[11px] font-semibold text-emerald-950">
                    {generationTotals.livingRate}% còn sống
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Active Drill Notice */}
      {hasDrill && (
        <div
          data-testid="active-drill-bar"
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-950/[0.05] border border-emerald-900/15 text-xs sm:text-sm text-emerald-950"
        >
          <span>
            Đang lọc từ Bảng Đời:{' '}
            <strong>
              {drillGen === 'external'
                ? 'Hệ bên ngoại / Không tính Đời ĐX'
                : drillGen === 'unknown'
                  ? 'Chưa rõ đời'
                  : drillGen
                    ? `Đời ${drillGen}`
                    : 'Mọi đời'}
              {drillGender === 'male' ? ' · Nam' : drillGender === 'female' ? ' · Nữ' : ''}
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
            className="font-semibold text-emerald-900 hover:underline cursor-pointer"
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
              <strong>Tất cả</strong> (gồm cả tiên tổ đã mất).
            </span>
            <button
              type="button"
              onClick={() => handleChangeSubTab('all')}
              className="font-semibold text-emerald-900 hover:underline cursor-pointer"
            >
              Chuyển sang Tất cả →
            </button>
          </div>
        )}

      {/* Member Cards Grid */}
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
              onClick={() => resetFilters(true)}
              className="px-4 py-2 rounded-full bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            data-testid="member-directory-grid"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
          >
            {visibleMembers.map((member) => {
              const lin = lineageMap[member.id];
              const kInfo = kinshipMap[member.id];
              const isExternalMember =
                hasDinhXuanClan && !lin?.isBloodDinhXuan && !lin?.isInLawDinhXuan;
              const doiLabel =
                kInfo?.safeDoiLabel ??
                lin?.doiLabel ??
                (hasDinhXuanClan ? 'Hệ bên ngoại / Thông gia' : `Đời ${member.generation}`);
              const displayBranch =
                kInfo?.safeBranchLabel || getDisplayBranchLabel(member, lin, hasDinhXuanClan);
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
                formatCleanLocationLabel(member.province),
                member.occupation,
              ]
                .filter(Boolean)
                .slice(0, 2)
                .join(' · ');

              return (
                <article
                  key={member.id}
                  className="bg-white border border-[#E7E2D8] hover:border-emerald-900/45 rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectProfile(member.id)}
                    className="flex items-center gap-3 text-left min-w-0 flex-1 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-900 rounded-lg"
                  >
                    <MemberAvatar member={member} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-serif text-[16px] sm:text-[17px] font-semibold text-stone-900 group-hover:text-emerald-900 transition-colors truncate">
                          {member.fullName}
                        </h3>
                        {member.id === myMemberId && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-950/[0.08] text-emerald-900 shrink-0">
                            Tôi
                          </span>
                        )}
                        {kInfo?.isMarriedOutDaughter && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/[0.06] text-emerald-900 shrink-0">
                            Xuất giá
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-stone-600 tabular-nums truncate">
                        <span
                          className={`font-medium ${
                            kInfo?.role === 'former_in_law'
                              ? 'text-stone-500'
                              : isExternalMember
                                ? 'text-stone-600'
                                : lin?.isInLawDinhXuan
                                  ? 'text-amber-900'
                                  : 'text-emerald-950'
                          }`}
                        >
                          {doiLabel}
                        </span>
                        {displayBranch ? ` · ${displayBranch}` : ''}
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
