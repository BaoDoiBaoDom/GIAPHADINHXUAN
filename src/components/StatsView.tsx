import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Calendar,
  CheckCircle2,
  GitBranch,
  Heart,
  MapPin,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type {
  ChronicleChapter,
  ClanStats,
  ClanStatsSummary,
  ClanTag,
  LineageInfo,
  Marriage,
  Member,
} from '../types/genealogy';
import { getClanGenerationBucket } from '../utils/lineage';
import { computeTagStatsRows } from '../utils/x4Tools';
import { computePatrilinealBranches } from '../utils/phase4Tools';
import { buildClanTimeline, type TimelineEntryKind } from '../utils/phase5Tools';
import { computeDataCompletenessMetrics } from '../utils/syncEngine';
import { MemberAvatar } from './MemberAvatar';

interface StatsViewProps {
  stats: ClanStats;
  members?: Member[];
  marriages?: Marriage[];
  tags?: ClanTag[];
  chronicles?: ChronicleChapter[];
  lineageMap?: Record<string, LineageInfo>;
  clanStatsSummary?: ClanStatsSummary;
  onSelectProfile: (memberId: string) => void;
  onFilterHomeByTag?: (tagId: string) => void;
  onOpenBurialDirectory?: () => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  stats,
  members = [],
  marriages = [],
  tags = [],
  chronicles = [],
  lineageMap = {},
  clanStatsSummary,
  onSelectProfile,
  onFilterHomeByTag,
  onOpenBurialDirectory,
}) => {
  const [provinceLivingOnly, setProvinceLivingOnly] = useState(false);
  const [tagLivingOnly, setTagLivingOnly] = useState(false);
  const [timelineKind, setTimelineKind] = useState<'all' | TimelineEntryKind>('all');
  const [timelineBranch, setTimelineBranch] = useState<string>('all');
  const [timelineOrder, setTimelineOrder] = useState<'asc' | 'desc'>('asc');
  const [timelineShowAll, setTimelineShowAll] = useState(false);
  const [drilldown, setDrilldown] = useState<{ label: string; members: Member[] } | null>(null);

  const provinceRows = useMemo(() => {
    return stats.byProvince
      .map((row) => {
        const list = provinceLivingOnly
          ? row.members.filter((m) => m.isLiving)
          : row.members;
        return { province: row.province, count: list.length, members: list };
      })
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [stats.byProvince, provinceLivingOnly]);

  const tagStatsRows = useMemo(() => {
    if (tags.length === 0 || members.length === 0) return [];
    return computeTagStatsRows(members, tags, lineageMap, { onlyLiving: tagLivingOnly });
  }, [members, tags, lineageMap, tagLivingOnly]);

  const patrilinealReport = useMemo(
    () => computePatrilinealBranches(members, marriages, lineageMap),
    [members, marriages, lineageMap]
  );

  const completeness = useMemo(
    () => computeDataCompletenessMetrics(members),
    [members]
  );

  const timelineEntries = useMemo(
    () =>
      buildClanTimeline(members, marriages, chronicles, {
        kindFilter: timelineKind,
        branchFilter: timelineBranch,
        order: timelineOrder,
      }),
    [members, marriages, chronicles, timelineKind, timelineBranch, timelineOrder]
  );

  const visibleTimeline = timelineShowAll ? timelineEntries : timelineEntries.slice(0, 14);
  const timelineBranches = useMemo(
    () =>
      [...new Set(members.filter((m) => !m.isDeleted).map((m) => m.branch))].sort((a, b) =>
        a.localeCompare(b, 'vi')
      ),
    [members]
  );

  const activeMembers = useMemo(
    () => members.filter((m) => !m.isDeleted),
    [members]
  );

  const demographics = useMemo(() => {
    const year = new Date().getFullYear();
    const living = activeMembers.filter((m) => m.isLiving);
    const deceased = activeMembers.filter((m) => !m.isLiving);
    const maleAll = activeMembers.filter((m) => m.gender === 'male');
    const femaleAll = activeMembers.filter((m) => m.gender === 'female');
    const maleLiving = living.filter((m) => m.gender === 'male');
    const femaleLiving = living.filter((m) => m.gender === 'female');

    const ageBuckets: Array<{ id: string; label: string; min: number; max: number; members: Member[] }> = [
      { id: 'u18', label: 'Dưới 18 tuổi (Thiếu nhi / Thanh thiếu niên)', min: 0, max: 17, members: [] },
      { id: '18_35', label: '18 – 35 tuổi (Thanh niên)', min: 18, max: 35, members: [] },
      { id: '36_59', label: '36 – 59 tuổi (Trung niên)', min: 36, max: 59, members: [] },
      { id: '60_69', label: '60 – 69 tuổi (Thọ)', min: 60, max: 69, members: [] },
      { id: '70_79', label: '70 – 79 tuổi (Thượng thọ)', min: 70, max: 79, members: [] },
      { id: '80_89', label: '80 – 89 tuổi (Đại thọ)', min: 80, max: 89, members: [] },
      { id: '90_99', label: '90 – 99 tuổi (Thượng thượng thọ)', min: 90, max: 99, members: [] },
      { id: '100p', label: '100+ tuổi (Bách tuế)', min: 100, max: 200, members: [] },
    ];
    for (const m of living) {
      if (!m.birthYear) continue;
      const age = year - m.birthYear;
      if (age < 0) continue;
      const b = ageBuckets.find((bucket) => age >= bucket.min && age <= bucket.max);
      if (b) b.members.push(m);
    }

    const hasDinhXuanClan = activeMembers.some((m) => Boolean(lineageMap[m.id]?.isBloodDinhXuan));

    interface StatsGenRow {
      key: string;
      generation: number | null;
      label: string;
      isExternal: boolean;
      count: number;
      living: number;
      nam: number;
      nu: number;
      khuat: number;
      chinhToc: number;
      dauRe: number;
      members: Member[];
    }

    const genMap = new Map<string, StatsGenRow>();
    for (const m of activeMembers) {
      const lin = lineageMap[m.id];
      const bucket = getClanGenerationBucket(m, lin, hasDinhXuanClan);
      let row = genMap.get(bucket.key);
      if (!row) {
        row = {
          key: bucket.key,
          generation: bucket.num,
          label: bucket.label,
          isExternal: bucket.isExternal,
          count: 0,
          living: 0,
          nam: 0,
          nu: 0,
          khuat: 0,
          chinhToc: 0,
          dauRe: 0,
          members: [],
        };
        genMap.set(bucket.key, row);
      }
      row.count += 1;
      if (m.isLiving) row.living += 1;
      else row.khuat += 1;
      if (m.gender === 'male') row.nam += 1;
      else row.nu += 1;
      if (lin?.isBloodDinhXuan) row.chinhToc += 1;
      if (lin?.isInLawDinhXuan) row.dauRe += 1;
      row.members.push(m);
    }

    const genTable = [...genMap.values()].sort((a, b) => {
      if (a.generation === null) return 1;
      if (b.generation === null) return -1;
      return a.generation - b.generation;
    });

    const clanGenRows = genTable.filter((r) => !r.isExternal);
    const genTotals = genTable.reduce(
      (acc, r) => {
        acc.count += r.count;
        acc.nam += r.nam;
        acc.nu += r.nu;
        acc.living += r.living;
        acc.khuat += r.khuat;
        acc.chinhToc += r.chinhToc;
        acc.dauRe += r.dauRe;
        return acc;
      },
      { count: 0, nam: 0, nu: 0, living: 0, khuat: 0, chinhToc: 0, dauRe: 0 }
    );

    return {
      hasDinhXuanClan,
      total: activeMembers.length,
      livingCount: living.length,
      deceasedCount: deceased.length,
      maleCount: maleAll.length,
      femaleCount: femaleAll.length,
      maleLivingCount: maleLiving.length,
      femaleLivingCount: femaleLiving.length,
      ageBuckets,
      maxAgeCount: Math.max(1, ...ageBuckets.map((b) => b.members.length)),
      genTable,
      clanGenRows,
      genTotals,
    };
  }, [activeMembers, lineageMap]);

  const maxGenCount = Math.max(1, ...demographics.clanGenRows.map((g) => g.count));
  const maxProvCount = Math.max(1, ...provinceRows.map((p) => p.count));
  const maxTagCount = Math.max(1, ...tagStatsRows.map((t) => t.total));

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E6E1D6] pb-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900">
            Thống kê & Cơ cấu dòng họ
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Phân tách 3 tầng chính tộc — dâu/rể — ngoại và thống kê theo Thẻ 2 trục. Nhấn vào từng dòng để xem chi tiết.
          </p>
        </div>

        {onOpenBurialDirectory && (
          <button
            type="button"
            onClick={onOpenBurialDirectory}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto min-h-[40px] px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs sm:text-sm font-medium hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Mở Danh bạ Mộ phần & Maps</span>
          </button>
        )}
      </div>

      {/* 3-Tier Clan Summary Strip (Chính tộc ĐX / Dâu Rể / Ngoại & Khác / Cao niên) */}
      {clanStatsSummary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() =>
              setDrilldown({
                label: 'Chính tộc Đinh Xuân (Huyết thống phụ hệ)',
                members: clanStatsSummary.dxBloodAll,
              })
            }
            className="text-left bg-white border border-[#E6E1D6] hover:border-emerald-800 rounded-2xl p-4 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-stone-500">Chính tộc Đinh Xuân</p>
            <p className="font-serif text-2xl sm:text-3xl font-semibold text-emerald-950 tabular-nums mt-1">
              {clanStatsSummary.dxBloodAll.length}
            </p>
            <p className="text-xs text-stone-600 tabular-nums mt-1">
              {clanStatsSummary.dxBloodLiving.length} còn sống ·{' '}
              {clanStatsSummary.dxBloodDeceased.length} tiên tổ
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setDrilldown({
                label: 'Dâu / Rể dòng họ Đinh Xuân',
                members: [
                  ...clanStatsSummary.dxInLawLiving,
                  ...clanStatsSummary.dxInLawDeceased,
                ],
              })
            }
            className="text-left bg-white border border-[#E6E1D6] hover:border-amber-800 rounded-2xl p-4 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-stone-500">Dâu / Rể Đinh Xuân</p>
            <p className="font-serif text-2xl sm:text-3xl font-semibold text-amber-900 tabular-nums mt-1">
              {clanStatsSummary.dxInLawLiving.length + clanStatsSummary.dxInLawDeceased.length}
            </p>
            <p className="text-xs text-stone-600 tabular-nums mt-1">
              {clanStatsSummary.dxInLawLiving.length} còn sống ·{' '}
              {clanStatsSummary.dxInLawDeceased.length} đã khuất
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setDrilldown({
                label: 'Cháu ngoại & Hồ sơ liên kết khác',
                members: clanStatsSummary.otherProfiles,
              })
            }
            className="text-left bg-white border border-[#E6E1D6] hover:border-stone-500 rounded-2xl p-4 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-stone-500">Ngoại / Hồ sơ khác</p>
            <p className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 tabular-nums mt-1">
              {clanStatsSummary.otherProfiles.length}
            </p>
            <p className="text-xs text-stone-600 tabular-nums mt-1">
              Tổng cộng {clanStatsSummary.totalProfiles} hồ sơ toàn sổ
            </p>
          </button>

          <button
            type="button"
            disabled={clanStatsSummary.dxElderlyLiving.length === 0}
            onClick={() =>
              setDrilldown({
                label: 'Cao niên Chính tộc (70+ tuổi còn sống)',
                members: clanStatsSummary.dxElderlyLiving,
              })
            }
            className="text-left bg-white border border-[#E6E1D6] hover:border-amber-800 rounded-2xl p-4 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <p className="text-xs font-medium text-stone-500">Cao niên 70+ (Chính tộc)</p>
            <p className="font-serif text-2xl sm:text-3xl font-semibold text-amber-900 tabular-nums mt-1">
              {clanStatsSummary.dxElderlyLiving.length}
            </p>
            <p className="text-xs text-stone-600 tabular-nums mt-1">
              {clanStatsSummary.dxBloodLivingMale.length} nam ·{' '}
              {clanStatsSummary.dxBloodLivingFemale.length} nữ còn sống
            </p>
          </button>
        </div>
      )}

      {/* Interactive Drilldown Panel when active */}
      {drilldown && (
        <section
          aria-live="polite"
          data-testid="stats-drilldown-panel"
          className="bg-white border border-emerald-900/35 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-4 border-b border-[#EFECE4] pb-3">
            <div>
              <p className="text-xs text-emerald-900 font-medium">Danh sách chi tiết</p>
              <h2 className="font-serif text-xl font-semibold text-stone-900 tabular-nums">
                {drilldown.label} ({drilldown.members.length} thành viên)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setDrilldown(null)}
              aria-label="Đóng danh sách chi tiết"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {drilldown.members.map((m) => {
              const lin = lineageMap[m.id];
              const isExternal =
                demographics.hasDinhXuanClan && !lin?.isBloodDinhXuan && !lin?.isInLawDinhXuan;
              const doiLabel =
                lin?.doiLabel ??
                (demographics.hasDinhXuanClan ? 'Hệ bên ngoại / Thông gia' : `Đời ${m.generation}`);
              const showBranch = Boolean(m.branch) && (!isExternal || m.branch !== 'Đinh Xuân');
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectProfile(m.id)}
                  className="flex items-center gap-3 p-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] hover:bg-white hover:border-emerald-800 text-left transition-colors cursor-pointer"
                >
                  <MemberAvatar member={m} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-stone-900 truncate">{m.fullName}</p>
                    <p className="text-xs text-stone-500 tabular-nums truncate">
                      {doiLabel}
                      {showBranch ? ` · ${m.branch}` : ''}
                      {m.birthYear ? ` · ${m.birthYear}` : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2-Axis Tag Statistics Card (X4) */}
      {tagStatsRows.length > 0 && (
        <section
          data-testid="stats-tags-card"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <h2 className="font-serif text-xl font-semibold text-stone-900">
                  Thống kê theo Thẻ / Chi nhánh (Kế thừa 2 trục)
                </h2>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Bao gồm thẻ dòng họ gốc và các thẻ chi/nhánh tự động kế thừa huyết thống & hôn phối. Nhấn nút lọc để xem ngay tại Danh bạ.
              </p>
            </div>
            <div
              className="flex items-center p-0.5 rounded-lg bg-[#EFECE4] border border-[#E6E1D6]"
              role="group"
              aria-label="Lọc trạng thái thống kê theo thẻ"
            >
              <button
                type="button"
                onClick={() => setTagLivingOnly(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  !tagLivingOnly ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setTagLivingOnly(true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  tagLivingOnly ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                Còn sống
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#EFECE4]">
            {tagStatsRows.map((row) => (
              <div
                key={row.tag.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.tag.color || '#065f46' }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-stone-900 truncate">
                        {row.tag.name}
                      </span>
                      <span className="text-[11px] font-mono text-stone-400">
                        {row.tag.category}
                      </span>
                    </div>
                    <span className="text-xs text-stone-600 tabular-nums">
                      <strong className="text-stone-900">{row.total}</strong> người
                      {!tagLivingOnly && ` (${row.living} sống · ${row.deceased} khuất)`}
                      {row.viaSpouseCount > 0 ? ` · ${row.viaSpouseCount} qua hôn phối` : ''}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#EFECE4] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(row.total > 0 ? 5 : 0, (row.total / maxTagCount) * 100)}%`,
                        backgroundColor: row.tag.color || '#065f46',
                      }}
                    />
                  </div>
                </div>

                {onFilterHomeByTag && (
                  <button
                    type="button"
                    onClick={() => onFilterHomeByTag(row.tag.id)}
                    className="self-start sm:self-center inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] hover:bg-emerald-900 hover:text-white hover:border-emerald-900 text-xs font-medium text-stone-800 whitespace-nowrap transition-colors shrink-0 cursor-pointer"
                  >
                    <span>Lọc tại Danh bạ</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 2x2 Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Generation Distribution (Dòng tộc Đinh Xuân & Dâu/Rể ONLY — excludes external relatives) */}
        <section className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-serif text-xl font-semibold text-stone-900">
              Phân bổ theo Đời Dòng tộc
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Chính tộc Đinh Xuân &amp; Dâu/Rể tính theo thế hệ vợ/chồng (hệ bên ngoại không tính vào Đời Dòng tộc)
            </p>
          </div>
          <div className="space-y-3">
            {demographics.clanGenRows.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() =>
                  setDrilldown({ label: `Đời thứ ${row.generation}`, members: row.members })
                }
                className="w-full text-left group space-y-1.5 py-1 cursor-pointer"
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-stone-800 group-hover:text-emerald-900">
                    Đời thứ {row.generation}
                  </span>
                  <span className="text-xs text-stone-600 tabular-nums">
                    {row.count} người · {row.living} còn sống
                    {row.dauRe > 0 ? ` (${row.chinhToc} ĐX · ${row.dauRe} D/R)` : ''}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#EFECE4] overflow-hidden">
                  <div
                    className="h-full bg-emerald-900 rounded-full transition-all"
                    style={{ width: `${Math.max(6, (row.count / maxGenCount) * 100)}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Longevity & Elder Milestones (5 Traditional Vietnamese Tiers matching GAS) */}
        <section
          data-testid="stats-longevity-card"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5"
        >
          <div>
            <h2 className="font-serif text-xl font-semibold text-stone-900">
              Cơ cấu Mừng thọ truyền thống ({new Date().getFullYear()})
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Phân hạng đầy đủ theo tập quán dòng họ: Bách tuế (100+), Thượng thượng thọ (90–99), Đại thọ (80–89), Thượng thọ (70–79) và Thọ (60–69).
            </p>
          </div>
          <div className="divide-y divide-[#EFECE4]">
            {stats.longevityTiers.map((tier) => (
              <button
                key={tier.code ?? tier.label}
                type="button"
                disabled={tier.members.length === 0}
                onClick={() =>
                  setDrilldown({ label: `Mừng thọ: ${tier.label}`, members: tier.members })
                }
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-[#FAF8F4] px-2 -mx-2 rounded-lg transition-colors disabled:opacity-55 disabled:cursor-default cursor-pointer"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-900/10 text-amber-950 text-[11px] font-bold">
                      {tier.title ?? tier.label}
                    </span>
                    <span className="text-xs font-medium text-stone-600">{tier.label}</span>
                  </div>
                  <p className="text-xs text-stone-500 mt-1 truncate">
                    {tier.members.length > 0
                      ? tier.members.map((m) => m.fullName).slice(0, 3).join(', ') +
                        (tier.members.length > 3 ? ` và ${tier.members.length - 3} cụ khác` : '')
                      : 'Chưa có thành viên trong nhóm tuổi này'}
                  </p>
                </div>
                <span className="font-serif text-xl font-semibold text-amber-900 tabular-nums shrink-0 ml-3">
                  {tier.members.length}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Age Group Pyramid & Gender/Living Ratios (GAS Parity) */}
        <section
          data-testid="stats-demographics-card"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5 lg:col-span-2"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#EFECE4] pb-3.5">
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-900">
                Cơ cấu Độ tuổi, Giới tính &amp; Bảng Tổng hợp theo Đời
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Thống kê nhân khẩu đầy đủ theo tiêu chuẩn bảng báo cáo Gia phả bản GAS.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-900/20 text-emerald-950 font-medium">
                Còn sống: {demographics.livingCount} · Tiên tổ: {demographics.deceasedCount}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#FAF8F4] border border-[#E6E1D6] text-stone-800 font-medium">
                Nam: {demographics.maleCount} ({demographics.maleLivingCount} sống) · Nữ:{' '}
                {demographics.femaleCount} ({demographics.femaleLivingCount} sống)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Age Pyramid */}
            <div className="lg:col-span-5 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Phân bổ độ tuổi (Người còn sống có năm sinh)
              </h3>
              <div className="space-y-2">
                {demographics.ageBuckets.map((bucket) => (
                  <button
                    key={bucket.id}
                    type="button"
                    disabled={bucket.members.length === 0}
                    onClick={() =>
                      setDrilldown({ label: `Nhóm tuổi: ${bucket.label}`, members: bucket.members })
                    }
                    className="w-full text-left space-y-1 disabled:opacity-50 cursor-pointer disabled:cursor-default"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-700 font-medium truncate pr-2">
                        {bucket.label}
                      </span>
                      <span className="font-mono font-semibold text-stone-900 tabular-nums shrink-0">
                        {bucket.members.length}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#EFECE4] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          bucket.min >= 60 ? 'bg-amber-700' : 'bg-emerald-900'
                        }`}
                        style={{
                          width: `${
                            bucket.members.length > 0
                              ? Math.max(5, (bucket.members.length / demographics.maxAgeCount) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Full GAS-Parity Generation Table */}
            <div className="lg:col-span-7 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Bảng chi tiết từng Thế hệ (Nam / Nữ / Sống / Khuất / Chính tộc / Dâu-Rể)
              </h3>
              <div className="border border-[#E6E1D6] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="bg-[#FAF8F4] border-b border-[#E6E1D6] text-[11px] font-semibold text-stone-600">
                        <th className="py-2 px-3">Thế hệ</th>
                        <th className="py-2 px-2.5 text-right">Tổng</th>
                        <th className="py-2 px-2.5 text-right">Nam</th>
                        <th className="py-2 px-2.5 text-right">Nữ</th>
                        <th className="py-2 px-2.5 text-right">Sống</th>
                        <th className="py-2 px-2.5 text-right">Khuất</th>
                        <th className="py-2 px-2.5 text-right">Chính tộc</th>
                        <th className="py-2 px-2.5 text-right">Dâu/Rể</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
                      {demographics.genTable.map((row) => (
                        <tr
                          key={row.key}
                          onClick={() =>
                            setDrilldown({
                              label: row.isExternal
                                ? 'Hệ bên ngoại / Không tính Đời ĐX'
                                : `Đời thứ ${row.generation}`,
                              members: row.members,
                            })
                          }
                          className={`cursor-pointer ${
                            row.isExternal
                              ? 'bg-stone-50/90 hover:bg-stone-100/80 text-stone-600'
                              : 'hover:bg-[#FAF8F4]'
                          }`}
                        >
                          <td
                            className={`py-2 px-3 font-semibold ${
                              row.isExternal ? 'text-stone-600' : 'text-stone-900'
                            }`}
                          >
                            {row.isExternal ? 'Hệ bên ngoại' : `Đời ${row.generation}`}
                          </td>
                          <td className="py-2 px-2.5 text-right font-semibold text-emerald-950">
                            {row.count}
                          </td>
                          <td className="py-2 px-2.5 text-right text-stone-700">{row.nam}</td>
                          <td className="py-2 px-2.5 text-right text-stone-700">{row.nu}</td>
                          <td className="py-2 px-2.5 text-right text-emerald-900">{row.living}</td>
                          <td className="py-2 px-2.5 text-right text-stone-500">{row.khuat}</td>
                          <td className="py-2 px-2.5 text-right text-stone-800">{row.chinhToc}</td>
                          <td className="py-2 px-2.5 text-right text-amber-900">{row.dauRe}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-emerald-50/90 border-t-2 border-emerald-200 font-bold">
                      <tr>
                        <td className="py-2.5 px-3 text-emerald-950">
                          Tổng ({demographics.clanGenRows.length} đời)
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-emerald-950">
                          {demographics.genTotals.count}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-stone-800">
                          {demographics.genTotals.nam}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-stone-800">
                          {demographics.genTotals.nu}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-emerald-900">
                          {demographics.genTotals.living}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-stone-600">
                          {demographics.genTotals.khuat}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-emerald-950">
                          {demographics.genTotals.chinhToc}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-amber-900">
                          {demographics.genTotals.dauRe}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Branch Distribution */}
        <section className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-serif text-xl font-semibold text-stone-900">
              Phân bố theo Chi nhánh
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Cơ cấu thành viên các chi thuộc dòng họ Đinh Xuân
            </p>
          </div>
          <div className="divide-y divide-[#EFECE4]">
            {stats.byBranch.map((row) => (
              <button
                key={row.branch}
                type="button"
                onClick={() =>
                  setDrilldown({ label: `Chi nhánh: ${row.branch}`, members: row.members })
                }
                className="w-full py-3.5 flex items-center justify-between text-left hover:bg-[#FAF8F4] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-sm font-medium text-stone-900">{row.branch}</p>
                  <p className="text-xs text-stone-500 tabular-nums">
                    {row.living} còn sống · {row.count - row.living} tiên tổ
                  </p>
                </div>
                <span className="font-serif text-xl font-semibold text-emerald-900 tabular-nums">
                  {row.count}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Geographic Province Distribution */}
        <section className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-900">
                Tỉnh / Thành phố cư trú
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Phân bổ địa lý của các gia đình trong dòng họ
              </p>
            </div>
            <div
              className="flex items-center p-0.5 rounded-lg bg-[#EFECE4] border border-[#E6E1D6]"
              role="group"
              aria-label="Chế độ lọc tỉnh thành"
            >
              <button
                type="button"
                onClick={() => setProvinceLivingOnly(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  !provinceLivingOnly ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setProvinceLivingOnly(true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  provinceLivingOnly ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                Còn sống
              </button>
            </div>
          </div>
          <div className="space-y-3">
            {provinceRows.map((row) => (
              <button
                key={row.province}
                type="button"
                onClick={() =>
                  setDrilldown({
                    label: `Khu vực: ${row.province}${provinceLivingOnly ? ' (còn sống)' : ''}`,
                    members: row.members,
                  })
                }
                className="w-full text-left group space-y-1.5 py-1 cursor-pointer"
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-stone-800 group-hover:text-emerald-900">
                    {row.province}
                  </span>
                  <span className="text-xs text-stone-600 tabular-nums">{row.count} người</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#EFECE4] overflow-hidden">
                  <div
                    className="h-full bg-amber-800 rounded-full transition-all"
                    style={{ width: `${Math.max(8, (row.count / maxProvCount) * 100)}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Data Completeness Quality Metrics (v5.0) */}
      {completeness.totalActive > 0 && (
        <section
          data-testid="data-completeness-section"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#EFECE4] pb-3.5">
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-900">
                Mức độ hoàn thiện dữ liệu hồ sơ
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Đánh giá độ đầy đủ thông tin trên {completeness.totalActive} hồ sơ hoạt động để Ban Liên lạc ưu tiên bổ sung.
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <p className="text-[11px] uppercase tracking-wider text-stone-500 font-medium">
                Chỉ số hoàn thiện chung
              </p>
              <p className="font-serif text-2xl font-semibold text-emerald-950 tabular-nums">
                {completeness.overallScore}%
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {completeness.items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#EFECE4] bg-[#FAF8F4] p-3.5 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-stone-800">{item.label}</span>
                  <span className="font-mono font-semibold text-emerald-950 tabular-nums">
                    {item.percentComplete}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E6E1D6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-900 transition-all"
                    style={{
                      width: `${Math.max(item.percentComplete > 0 ? 4 : 0, item.percentComplete)}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-stone-500 tabular-nums">
                  {item.completeCount} / {item.eligibleCount} hồ sơ đã cập nhật
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Patrilineal Branch Partition (Bất biến #14 — AdminOps.gs parity) */}
      {patrilinealReport.buckets.length > 0 && (
        <section
          data-testid="patrilineal-branches-section"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFECE4] pb-3.5">
            <div>
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <h2 className="font-serif text-xl font-semibold text-stone-900">
                  Phân nhánh gia đình theo hệ Phụ hệ
                </h2>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Tách riêng Tổ tiên đời gốc, từng nhánh hậu duệ theo con Thủy tổ và hồ sơ chưa nối cây — không tính trùng bất kỳ ai.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-900/20 text-xs font-semibold text-emerald-950 tabular-nums shrink-0 self-start sm:self-auto">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
              <span>
                Khớp {patrilinealReport.accountedTotal} / {patrilinealReport.totalActive} hồ sơ hoạt động
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {patrilinealReport.buckets.map((bucket) => (
              <button
                key={bucket.id}
                type="button"
                onClick={() =>
                  setDrilldown({
                    label: `Phân nhánh: ${bucket.title}`,
                    members: bucket.members,
                  })
                }
                className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  bucket.kind === 'ancestor'
                    ? 'bg-amber-50/50 border-amber-900/25 hover:border-amber-800'
                    : bucket.kind === 'unconnected'
                      ? 'bg-stone-50 border-stone-300 hover:border-stone-500'
                      : 'bg-[#FAF8F4] border-[#E6E1D6] hover:bg-white hover:border-emerald-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-stone-900 truncate">
                      {bucket.title}
                    </p>
                    <p className="text-xs text-stone-600 mt-0.5 truncate">{bucket.subtitle}</p>
                  </div>
                  <span className="font-serif text-xl font-semibold text-emerald-950 tabular-nums shrink-0">
                    {bucket.members.length}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 mt-2.5 tabular-nums">
                  {bucket.livingCount} còn sống · {bucket.deceasedCount} đã khuất
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Clan Historical Timeline (Niên biểu Lịch sử & Dòng thời gian Dòng họ) */}
      {timelineEntries.length > 0 && (
        <section
          data-testid="clan-timeline-section"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-5 scroll-mt-24"
        >
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-[#EFECE4] pb-4">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-widest text-stone-500 font-medium">
                BIÊN NIÊN PHẢ HỆ · {timelineEntries.length} DẤU MỐC
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-stone-900 mt-0.5">
                Niên biểu Lịch sử & Dòng thời gian Dòng họ
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Tổng hợp theo trục thời gian từ thời Thủy tổ lập ấp, các mốc sinh hạ, hôn nhân đến ngày giỗ tiên tổ.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                role="group"
                aria-label="Lọc loại sự kiện niên biểu"
                className="inline-flex flex-wrap items-center p-0.5 rounded-lg bg-[#EFECE4] border border-[#E6E1D6]"
              >
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'chronicle', label: 'Sử tộc' },
                    { id: 'birth', label: 'Sinh hạ' },
                    { id: 'marriage', label: 'Hôn nhân' },
                    { id: 'memorial', label: 'Tưởng niệm' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTimelineKind(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                      timelineKind === tab.id
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Lọc chi nhánh trên niên biểu"
                value={timelineBranch}
                onChange={(e) => setTimelineBranch(e.target.value)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs text-stone-800"
              >
                <option value="all">Mọi chi nhánh</option>
                {timelineBranches.map((br) => (
                  <option key={br} value={br}>
                    {br}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setTimelineOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{timelineOrder === 'asc' ? 'Cũ → Mới' : 'Mới → Cũ'}</span>
              </button>
            </div>
          </div>

          <ol className="relative divide-y divide-[#EFECE4]">
            {visibleTimeline.map((entry) => {
              const kindBadge =
                entry.kind === 'chronicle'
                  ? { label: 'Sử tộc', icon: BookOpen, cls: 'text-stone-800' }
                  : entry.kind === 'marriage'
                    ? { label: 'Thành hôn', icon: Heart, cls: 'text-amber-900' }
                    : entry.kind === 'memorial'
                      ? { label: 'Tưởng niệm', icon: Calendar, cls: 'text-amber-950' }
                      : { label: 'Sinh hạ', icon: Sparkles, cls: 'text-emerald-900' };
              const Icon = kindBadge.icon;

              return (
                <li
                  key={entry.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-5"
                >
                  <div className="sm:w-24 shrink-0 flex items-center sm:block gap-2">
                    <span className="font-serif text-xl font-semibold text-emerald-950 tabular-nums">
                      {entry.year}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-medium sm:block mt-0.5 ${kindBadge.cls}`}>
                      <Icon className="w-3 h-3 inline mr-1 -mt-0.5" aria-hidden="true" />
                      {kindBadge.label}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {entry.memberId ? (
                        <button
                          type="button"
                          onClick={() => onSelectProfile(entry.memberId!)}
                          className="text-sm sm:text-base font-semibold text-stone-900 hover:text-emerald-900 hover:underline text-left cursor-pointer"
                        >
                          {entry.title}
                        </button>
                      ) : (
                        <p className="text-sm sm:text-base font-semibold text-stone-900">
                          {entry.title}
                        </p>
                      )}
                      {entry.memberId && (
                        <button
                          type="button"
                          onClick={() => onSelectProfile(entry.memberId!)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald-900 hover:underline shrink-0 cursor-pointer"
                        >
                          <span>Hồ sơ</span>
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-stone-500">{entry.subtitle}</p>
                    {entry.detail && (
                      <p className="text-xs sm:text-sm text-stone-700 leading-relaxed pt-0.5">
                        {entry.detail}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {timelineEntries.length > 14 && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setTimelineShowAll((s) => !s)}
                className="px-4 py-2 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 cursor-pointer"
              >
                {timelineShowAll
                  ? 'Thu gọn niên biểu (14 mốc đầu)'
                  : `Xem toàn bộ ${timelineEntries.length} dấu mốc lịch sử`}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
