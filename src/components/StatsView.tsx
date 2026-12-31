import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Heart,
  Link2,
  MapPin,
  Scale,
  Sparkles,
  Tag,
  Unlink,
  Users,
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
import { getClanGenerationBucket, getDisplayBranchLabel } from '../utils/lineage';
import { computeTagStatsRows } from '../utils/x4Tools';
import {
  computePatrilinealBranches,
  type PatrilinealBucketKind,
  type PatrilinealDiagnosisCategory,
  type PatrilinealMemberDiagnosis,
} from '../utils/phase4Tools';
import { buildClanTimeline, type TimelineEntryKind } from '../utils/phase5Tools';
import {
  classifyAllMembersKinship,
  computeDualLongevityReport,
  computeExternalKinshipAnalytics,
  filterMembersByStatsScope,
  type LongevityMemberMeta,
  type MemberKinshipRole,
  type StatsScope,
  type TimelineKinshipScope,
} from '../utils/statsAnalytics';
import { computeDataCompletenessMetrics } from '../utils/syncEngine';
import type { AdminDivisionStandard } from '../utils/clanMapGeo';
import { aggregateTwoTierProvinceStats } from '../utils/vnAdmin2025';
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
  const currentYear = new Date().getFullYear();
  const isPreTetSeason = new Date().getMonth() >= 9; // Tháng 10–12 dương lịch (chuẩn bị trước Tết)

  const [statsScope, setStatsScope] = useState<StatsScope>('clan_family');
  const [longevityMode, setLongevityMode] = useState<'traditional' | 'statutory'>('traditional');
  const [longevityYear, setLongevityYear] = useState<number>(currentYear);
  const [extLongevityMode, setExtLongevityMode] = useState<'traditional' | 'statutory'>('statutory');
  const [extGroupMode, setExtGroupMode] = useState<'clusters' | 'surnames'>('clusters');
  const [provinceLivingOnly, setProvinceLivingOnly] = useState(false);
  const [provinceStandard, setProvinceStandard] = useState<AdminDivisionStandard>('vn_2025');
  const [expandedProvinceKey, setExpandedProvinceKey] = useState<string | null>(null);
  const [tagLivingOnly, setTagLivingOnly] = useState(false);
  const [timelineKind, setTimelineKind] = useState<'all' | TimelineEntryKind>('all');
  const [timelineKinshipScope, setTimelineKinshipScope] =
    useState<TimelineKinshipScope>('clan_family');
  const [timelineBranch, setTimelineBranch] = useState<string>('all');
  const [timelineOrder, setTimelineOrder] = useState<'asc' | 'desc'>('desc');
  const [timelineShowAll, setTimelineShowAll] = useState(false);
  const [drilldown, setDrilldown] = useState<{
    label: string;
    subtitle?: string;
    kind?: PatrilinealBucketKind;
    members: Member[];
    memberDiagnosis?: Record<string, PatrilinealMemberDiagnosis>;
    longevityMeta?: Record<string, LongevityMemberMeta>;
  } | null>(null);
  const [drilldownFilter, setDrilldownFilter] = useState<'all' | PatrilinealDiagnosisCategory>('all');
  const drilldownRef = useRef<HTMLElement | null>(null);

  const openDrilldown = (next: {
    label: string;
    subtitle?: string;
    kind?: PatrilinealBucketKind;
    members: Member[];
    memberDiagnosis?: Record<string, PatrilinealMemberDiagnosis>;
    longevityMeta?: Record<string, LongevityMemberMeta>;
  }) => {
    setDrilldown(next);
    setDrilldownFilter('all');
    requestAnimationFrame(() => {
      drilldownRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const activeMembers = useMemo(
    () => members.filter((m) => !m.isDeleted),
    [members]
  );

  const hasDinhXuanClan = useMemo(
    () => activeMembers.some((m) => Boolean(lineageMap[m.id]?.isBloodDinhXuan)),
    [activeMembers, lineageMap]
  );

  const scopedMembers = useMemo(
    () => filterMembersByStatsScope(activeMembers, lineageMap, statsScope),
    [activeMembers, lineageMap, statsScope]
  );

  const scopeBadgeLabel = !hasDinhXuanClan
    ? `Toàn bộ (${scopedMembers.length} hồ sơ)`
    : statsScope === 'clan_family'
      ? `Nội tộc Đinh Xuân · Chính tộc & Dâu/Rể (${scopedMembers.length})`
      : statsScope === 'clan_blood'
        ? `Chỉ Chính tộc huyết thống (${scopedMembers.length})`
        : statsScope === 'clan_plus_maternal'
          ? `Nội tộc, Dâu/Rể & Cháu ngoại (${scopedMembers.length})`
          : `Toàn sổ gồm Ngoại & Thông gia (${scopedMembers.length})`;

  const twoTierProvinceStats = useMemo(() => {
    const baseSource =
      activeMembers.length > 0
        ? scopedMembers
        : stats.byProvince.flatMap((row) => row.members);
    const filtered = provinceLivingOnly
      ? baseSource.filter((m) => m.isLiving)
      : baseSource;
    return aggregateTwoTierProvinceStats(filtered, provinceStandard);
  }, [activeMembers.length, scopedMembers, stats.byProvince, provinceLivingOnly, provinceStandard]);

  const provinceRows = twoTierProvinceStats.rows;

  const tagStatsRows = useMemo(() => {
    if (tags.length === 0 || members.length === 0) return [];
    return computeTagStatsRows(members, tags, lineageMap, { onlyLiving: tagLivingOnly });
  }, [members, tags, lineageMap, tagLivingOnly]);

  const patrilinealReport = useMemo(
    () => computePatrilinealBranches(members, marriages, lineageMap),
    [members, marriages, lineageMap]
  );

  const dualLongevity = useMemo(
    () => computeDualLongevityReport(scopedMembers, longevityYear),
    [scopedMembers, longevityYear]
  );

  const externalAnalytics = useMemo(
    () =>
      computeExternalKinshipAnalytics({
        members,
        marriages,
        lineageMap,
        patrilinealReport,
        referenceYear: longevityYear,
      }),
    [members, marriages, lineageMap, patrilinealReport, longevityYear]
  );

  const completeness = useMemo(
    () => computeDataCompletenessMetrics(scopedMembers),
    [scopedMembers]
  );

  const timelineUnfilteredByBranch = useMemo(
    () =>
      buildClanTimeline(members, marriages, chronicles, {
        kindFilter: timelineKind,
        branchFilter: 'all',
        order: timelineOrder,
        lineageMap,
        kinshipScope: timelineKinshipScope,
      }),
    [members, marriages, chronicles, timelineKind, timelineOrder, lineageMap, timelineKinshipScope]
  );

  const timelineBranches = useMemo(
    () =>
      [...new Set(timelineUnfilteredByBranch.map((e) => e.branch).filter(Boolean))].sort((a, b) =>
        (a ?? '').localeCompare(b ?? '', 'vi')
      ) as string[],
    [timelineUnfilteredByBranch]
  );

  const timelineEntries = useMemo(
    () =>
      timelineBranch === 'all'
        ? timelineUnfilteredByBranch
        : timelineUnfilteredByBranch.filter(
            (e) => e.kind === 'chronicle' || e.branch === timelineBranch
          ),
    [timelineUnfilteredByBranch, timelineBranch]
  );

  const visibleTimeline = timelineShowAll ? timelineEntries : timelineEntries.slice(0, 14);

  const kinshipMap = useMemo(
    () => classifyAllMembersKinship(activeMembers, marriages, lineageMap),
    [activeMembers, marriages, lineageMap]
  );

  /** Gộp bản đồ chẩn đoán từ mọi nhóm (kể cả Dâu/Rể) để danh sách Dòng họ liên kết hiển thị đầy đủ quan hệ */
  const allMemberDiagnosis = useMemo(() => {
    const merged: Record<string, PatrilinealMemberDiagnosis> = {};
    for (const bucket of patrilinealReport.buckets) {
      if (!bucket.memberDiagnosis) continue;
      for (const [id, diag] of Object.entries(bucket.memberDiagnosis)) {
        merged[id] = diag;
      }
    }
    for (const m of activeMembers) {
      const k = kinshipMap[m.id];
      if (!k) continue;
      if (k.role === 'in_law') {
        merged[m.id] = {
          memberId: m.id,
          category: 'in_law',
          label: k.relationNote || merged[m.id]?.label || 'Dâu / Rể trực tiếp Đinh Xuân',
        };
      } else if (!merged[m.id] && k.relationNote) {
        merged[m.id] = {
          memberId: m.id,
          category:
            k.role === 'maternal'
              ? 'maternal_descendant'
              : k.role === 'blood'
                ? 'blood_patrilineal'
                : 'external_in_law_family',
          label: k.relationNote,
        };
      }
    }
    return merged;
  }, [patrilinealReport.buckets, activeMembers, kinshipMap]);

  const normalizedBranchRows = useMemo(() => {
    if (!hasDinhXuanClan || activeMembers.length === 0) return stats.byBranch;
    const map = new Map<string, Member[]>();
    for (const m of scopedMembers) {
      const lin = lineageMap[m.id];
      const isInLaw = Boolean(lin?.isInLawDinhXuan);
      const isExternal = !lin?.isBloodDinhXuan && !isInLaw;
      const resolved = getDisplayBranchLabel(m, lin, hasDinhXuanClan);
      const label = isInLaw
        ? 'Dâu / Rể (Qua hôn phối)'
        : isExternal
          ? 'Hệ bên ngoại / Thông gia'
          : resolved || 'Chưa phân chi';
      const list = map.get(label) ?? [];
      list.push(m);
      map.set(label, list);
    }
    return [...map.entries()]
      .map(([branch, list]) => ({
        branch,
        count: list.length,
        living: list.filter((m) => m.isLiving).length,
        members: list,
      }))
      .sort((a, b) => {
        if (a.branch === 'Hệ bên ngoại / Thông gia') return 1;
        if (b.branch === 'Hệ bên ngoại / Thông gia') return -1;
        if (a.branch === 'Dâu / Rể (Qua hôn phối)') return 1;
        if (b.branch === 'Dâu / Rể (Qua hôn phối)') return -1;
        return b.count - a.count;
      });
  }, [activeMembers.length, scopedMembers, lineageMap, stats.byBranch, hasDinhXuanClan]);

  const demographics = useMemo(() => {
    const year = currentYear;
    const living = scopedMembers.filter((m) => m.isLiving);
    const deceased = scopedMembers.filter((m) => !m.isLiving);
    const maleAll = scopedMembers.filter((m) => m.gender === 'male');
    const femaleAll = scopedMembers.filter((m) => m.gender === 'female');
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
    for (const m of scopedMembers) {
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
    const sumRows = (rows: StatsGenRow[]) =>
      rows.reduce(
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

    const clanGenTotals = sumRows(clanGenRows);
    const genTotals = sumRows(genTable);

    return {
      hasDinhXuanClan,
      total: scopedMembers.length,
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
      clanGenTotals,
      genTotals,
    };
  }, [scopedMembers, lineageMap, hasDinhXuanClan, currentYear]);

  const maxGenCount = Math.max(1, ...demographics.clanGenRows.map((g) => g.count));
  const maxProvCount = Math.max(1, ...provinceRows.map((p) => p.count));
  const maxTagCount = Math.max(1, ...tagStatsRows.map((t) => t.total));
  const maxExtSurnameCount = Math.max(1, ...externalAnalytics.bySurname.map((s) => s.total));
  const maxExtClusterCount = Math.max(1, ...externalAnalytics.familyClusters.map((c) => c.total));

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
              openDrilldown({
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
              openDrilldown({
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
              openDrilldown({
                label: 'Cháu ngoại, Thông gia & Hồ sơ liên kết khác',
                subtitle: `${patrilinealReport.connectedExternalCount} hệ ngoại đã nối cây · ${patrilinealReport.trulyUnconnectedCount} hồ sơ chưa nối cây`,
                members: clanStatsSummary.otherProfiles,
              })
            }
            className="text-left bg-white border border-[#E6E1D6] hover:border-sky-800 rounded-2xl p-4 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-stone-500">Hệ Ngoại &amp; Hồ sơ khác</p>
            <p className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 tabular-nums mt-1">
              {clanStatsSummary.otherProfiles.length}
            </p>
            <p className="text-xs text-stone-600 tabular-nums mt-1">
              {patrilinealReport.connectedExternalCount} nối cây ·{' '}
              {patrilinealReport.trulyUnconnectedCount} đứt gãy
            </p>
          </button>

          <button
            type="button"
            disabled={clanStatsSummary.dxElderlyLiving.length === 0}
            onClick={() =>
              openDrilldown({
                label: 'Cao niên Chính tộc (70+ tuổi còn sống)',
                members: clanStatsSummary.dxElderlyLiving,
                longevityMeta: dualLongevity.metaByMemberId,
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

      {/* Global Statistics Scope Filter — Prevents Thông gia / Ngoại tộc from distorting Nội tộc numbers */}
      {hasDinhXuanClan && (
        <div
          data-testid="stats-scope-bar"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-stone-900">
              Phạm vi thống kê dòng họ (tách bạch Nội tộc &amp; Thông gia / Ngoại tộc)
            </p>
            <p className="text-xs text-stone-500 mt-0.5">
              Mặc định chỉ tính <strong>Nội tộc Đinh Xuân (Chính tộc &amp; Dâu/Rể)</strong> cho Mừng thọ, Độ tuổi, Chi nhánh, Tỉnh/TP &amp; Hoàn thiện hồ sơ — Hệ Ngoại &amp; Thông gia có phân hệ riêng bên dưới.
            </p>
          </div>
          <div
            role="group"
            aria-label="Chọn phạm vi thống kê dòng họ"
            className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[#EFECE4] border border-[#E6E1D6] gap-1 shrink-0 self-start md:self-auto"
          >
            {(
              [
                { id: 'clan_family', label: 'Nội tộc & Dâu/Rể' },
                { id: 'clan_blood', label: 'Chỉ Chính tộc' },
                { id: 'clan_plus_maternal', label: '+ Cháu ngoại' },
                { id: 'all_records', label: 'Toàn sổ' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatsScope(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  statsScope === opt.id
                    ? 'bg-emerald-900 text-white shadow-xs'
                    : 'text-stone-700 hover:text-stone-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Drilldown Panel when active */}
      {drilldown && (() => {
        const diagMap = drilldown.memberDiagnosis;
        const filterOptions: Array<{
          id: 'all' | PatrilinealDiagnosisCategory;
          label: string;
          count: number;
        }> = [];

        if (diagMap && drilldown.kind === 'external') {
          const inLawCount = drilldown.members.filter(
            (m) => diagMap[m.id]?.category === 'in_law'
          ).length;
          const matCount = drilldown.members.filter(
            (m) => diagMap[m.id]?.category === 'maternal_descendant'
          ).length;
          const famCount = drilldown.members.filter(
            (m) => diagMap[m.id]?.category === 'external_in_law_family'
          ).length;
          const activeBuckets = [inLawCount > 0, matCount > 0, famCount > 0].filter(Boolean).length;
          if (activeBuckets >= 2) {
            filterOptions.push({ id: 'all', label: 'Tất cả', count: drilldown.members.length });
            if (inLawCount > 0) {
              filterOptions.push({ id: 'in_law', label: 'Dâu / Rể Đinh Xuân', count: inLawCount });
            }
            if (matCount > 0) {
              filterOptions.push({
                id: 'maternal_descendant',
                label: 'Cháu ngoại (Đời Ngoại)',
                count: matCount,
              });
            }
            if (famCount > 0) {
              filterOptions.push({
                id: 'external_in_law_family',
                label: 'Thông gia / Bên ngoại',
                count: famCount,
              });
            }
          }
        } else if (diagMap && drilldown.kind === 'unconnected') {
          const clusterCount = drilldown.members.filter(
            (m) => diagMap[m.id]?.category === 'disconnected_cluster'
          ).length;
          const orphanCount = drilldown.members.filter(
            (m) => diagMap[m.id]?.category === 'isolated_orphan'
          ).length;
          if (clusterCount > 0 && orphanCount > 0) {
            filterOptions.push(
              { id: 'all', label: 'Tất cả', count: drilldown.members.length },
              { id: 'disconnected_cluster', label: 'Cụm rời chưa nối gốc', count: clusterCount },
              { id: 'isolated_orphan', label: 'Đơn lẻ (0 liên kết)', count: orphanCount }
            );
          }
        } else if (diagMap && drilldown.kind === 'branch') {
          const bloodCnt = drilldown.members.filter(
            (m) => diagMap[m.id]?.category === 'blood_patrilineal'
          ).length;
          const inLawCnt = drilldown.members.filter(
            (m) => diagMap[m.id]?.category === 'in_law'
          ).length;
          if (bloodCnt > 0 && inLawCnt > 0) {
            filterOptions.push(
              { id: 'all', label: 'Tất cả', count: drilldown.members.length },
              { id: 'blood_patrilineal', label: 'Chính tộc', count: bloodCnt },
              { id: 'in_law', label: 'Dâu / Rể', count: inLawCnt }
            );
          }
        }

        const filteredMembers =
          drilldownFilter === 'all' || !diagMap
            ? drilldown.members
            : drilldown.members.filter((m) => diagMap[m.id]?.category === drilldownFilter);

        return (
          <section
            ref={drilldownRef}
            aria-live="polite"
            data-testid="stats-drilldown-panel"
            className="bg-white border border-emerald-900/35 rounded-2xl p-5 sm:p-6 space-y-4 scroll-mt-24"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#EFECE4] pb-3">
              <div className="min-w-0">
                <p className="text-xs text-emerald-900 font-medium">Danh sách chi tiết</p>
                <h2 className="font-serif text-xl font-semibold text-stone-900 tabular-nums">
                  {drilldown.label} ({filteredMembers.length}
                  {filteredMembers.length !== drilldown.members.length
                    ? ` / ${drilldown.members.length}`
                    : ''}{' '}
                  thành viên)
                </h2>
                {drilldown.subtitle && (
                  <p className="text-xs text-stone-600 mt-0.5">{drilldown.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                aria-label="Đóng danh sách chi tiết"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {drilldown.kind === 'unconnected' && (
              <div className="rounded-xl bg-amber-50 border border-amber-900/20 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">
                  <strong>Cách xử lý nhanh:</strong> Với <strong>Cụm gia đình rời</strong>, chỉ cần nhấn vào hồ sơ{' '}
                  <strong>Đầu cụm rời</strong> rồi gắn Cha / Mẹ hoặc Vợ / Chồng vào cây chính — cả cụm sẽ tự động nối về gia phả. Với{' '}
                  <strong>Hồ sơ đơn lẻ</strong>, mở hồ sơ để gắn quan hệ hoặc kiểm tra xem có bị nhập trùng hay không.
                </p>
              </div>
            )}

            {drilldown.kind === 'external' && (
              <div className="rounded-xl bg-sky-50/80 border border-sky-900/15 px-3.5 py-2.5 text-xs text-sky-950 flex items-start gap-2">
                <Link2 className="w-4 h-4 text-sky-800 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">
                  Các hồ sơ này <strong>đã liên kết hợp lệ vào cây gia phả</strong> (Cháu ngoại qua con gái họ Đinh Xuân hoặc Ông bà Thông gia / Gia đình bên Dâu, Rể) — không phải hồ sơ bị đứt gãy.
                </p>
              </div>
            )}

            {filterOptions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc phân loại chi tiết">
                {filterOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDrilldownFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer tabular-nums ${
                      drilldownFilter === opt.id
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-[#FAF8F4] text-stone-700 border-[#E6E1D6] hover:border-stone-400'
                    }`}
                  >
                    {opt.label} ({opt.count})
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredMembers.map((m) => {
                const lin = lineageMap[m.id];
                const kInfo = kinshipMap[m.id];
                const doiLabel =
                  kInfo?.safeDoiLabel ??
                  lin?.doiLabel ??
                  (demographics.hasDinhXuanClan ? 'Hệ bên ngoại / Thông gia' : `Đời ${m.generation}`);
                const branchLabel =
                  kInfo?.safeBranchLabel || getDisplayBranchLabel(m, lin, demographics.hasDinhXuanClan);
                const diag = diagMap?.[m.id];
                const longMeta = drilldown.longevityMeta?.[m.id];
                const isClusterHead =
                  diag?.category === 'disconnected_cluster' && diag.clusterHeadId === m.id;

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectProfile(m.id)}
                    className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isClusterHead
                        ? 'border-amber-700/40 bg-amber-50/50 hover:bg-white hover:border-amber-800'
                        : 'border-[#E6E1D6] bg-[#FAF8F4] hover:bg-white hover:border-emerald-800'
                    }`}
                  >
                    <MemberAvatar member={m} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-stone-900 truncate">{m.fullName}</p>
                        {kInfo?.isMarriedOutDaughter && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/[0.06] text-emerald-900 shrink-0">
                            Xuất giá
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-500 tabular-nums truncate">
                        {doiLabel}
                        {branchLabel ? ` · ${branchLabel}` : ''}
                        {m.birthYear ? ` · ${m.birthYear}` : ''}
                      </p>
                      {longMeta && (
                        <div className="mt-1 space-y-0.5">
                          <p className="text-[11px] font-medium text-amber-950 tabular-nums">
                            {longMeta.age} tuổi · Truyền thống: {longMeta.traditional?.title ?? 'Cao niên'}
                          </p>
                          {longMeta.statutory && (
                            <p className="text-[11px] font-medium text-emerald-900 leading-snug">
                              Điều 21 Luật NCT: {longMeta.statutory.authorityLabel}
                            </p>
                          )}
                        </div>
                      )}
                      {diag && (
                        <p
                          className={`text-[11px] mt-1 leading-snug line-clamp-2 ${
                            diag.category === 'isolated_orphan' || isClusterHead
                              ? 'text-amber-900 font-medium'
                              : diag.category === 'in_law'
                                ? 'text-amber-900 font-medium'
                                : diag.category === 'disconnected_cluster'
                                  ? 'text-stone-600'
                                  : diag.category === 'maternal_descendant' ||
                                      diag.category === 'external_in_law_family'
                                    ? 'text-sky-900'
                                    : 'text-stone-500'
                          }`}
                        >
                          {diag.label}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })()}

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
                  openDrilldown({ label: `Đời thứ ${row.generation}`, members: row.members })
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

        {/* Dual-Layer Longevity Card: (1) Traditional Honorifics & (2) Law on the Elderly Art. 21 */}
        <section
          data-testid="stats-longevity-card"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-900">
                Cơ cấu Mừng thọ ({longevityYear})
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Phạm vi: <strong className="text-stone-700">{scopeBadgeLabel}</strong> — tách riêng 2 hệ: Danh xưng truyền thống &amp; Mốc Pháp luật Điều 21 Luật NCT.
              </p>
            </div>
            <div
              className="inline-flex items-center p-0.5 rounded-lg bg-[#EFECE4] border border-[#E6E1D6] shrink-0 self-start"
              role="group"
              aria-label="Chọn năm tra cứu mừng thọ"
            >
              <button
                type="button"
                onClick={() => setLongevityYear(currentYear)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer tabular-nums ${
                  longevityYear === currentYear
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Năm {currentYear}
              </button>
              <button
                type="button"
                onClick={() => setLongevityYear(currentYear + 1)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer tabular-nums ${
                  longevityYear === currentYear + 1
                    ? 'bg-amber-900 text-white shadow-xs'
                    : isPreTetSeason
                      ? 'text-amber-900 font-semibold hover:text-amber-950'
                      : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Tết {currentYear + 1}
              </button>
            </div>
          </div>

          {/* 2-Field Mode Switcher */}
          <div
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6]"
            role="tablist"
            aria-label="Chọn hệ thống phân loại mừng thọ"
          >
            <button
              type="button"
              role="tab"
              aria-selected={longevityMode === 'traditional'}
              onClick={() => setLongevityMode('traditional')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                longevityMode === 'traditional'
                  ? 'bg-amber-900 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-white'
              }`}
            >
              <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Truyền thống ({dualLongevity.totalTraditionalCount})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={longevityMode === 'statutory'}
              onClick={() => setLongevityMode('statutory')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                longevityMode === 'statutory'
                  ? 'bg-emerald-900 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-white'
              }`}
            >
              <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Điều 21 Luật NCT ({dualLongevity.totalStatutoryCount})
              </span>
            </button>
          </div>

          {longevityMode === 'traditional' ? (
            <div className="divide-y divide-[#EFECE4]">
              {dualLongevity.traditionalTiers.map((tier) => (
                <button
                  key={tier.code}
                  type="button"
                  disabled={tier.members.length === 0}
                  onClick={() =>
                    openDrilldown({
                      label: `Mừng thọ truyền thống (${longevityYear}): ${tier.label}`,
                      subtitle: `${scopeBadgeLabel} · Nhấn từng cụ để đối chiếu cả danh xưng truyền thống & mốc Điều 21 Luật NCT`,
                      members: tier.members,
                      longevityMeta: dualLongevity.metaByMemberId,
                    })
                  }
                  className="w-full py-3 flex items-center justify-between text-left hover:bg-[#FAF8F4] px-2 -mx-2 rounded-lg transition-colors disabled:opacity-55 disabled:cursor-default cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-amber-900/10 text-amber-950 text-[11px] font-bold">
                        {tier.title}
                      </span>
                      <span className="text-xs font-medium text-stone-600">{tier.label}</span>
                      {tier.statutoryHitCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-900/20 text-[10px] font-semibold text-emerald-900 tabular-nums">
                          {tier.statutoryHitCount} đúng mốc Đ21
                        </span>
                      )}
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
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-emerald-50/75 border border-emerald-900/20 px-3.5 py-2.5 text-xs text-emerald-950 leading-relaxed">
                <strong>Điều 21 Luật Người cao tuổi:</strong> Tròn <strong>100 tuổi</strong> do{' '}
                <strong>Chủ tịch nước</strong> chúc thọ &amp; tặng quà; tròn <strong>90 tuổi</strong> do{' '}
                <strong>Chủ tịch UBND tỉnh/TP</strong> chúc thọ; các mốc <strong>70, 75, 80, 85, 95 và trên 100 tuổi</strong> do UBND xã/phường &amp; Hội NCT tổ chức. Chủ động kiểm tra danh sách trước dịp Tết Nguyên Đán.
              </div>

              <div className="divide-y divide-[#EFECE4]">
                {dualLongevity.statutoryMilestones.map((row) => (
                  <button
                    key={row.code}
                    type="button"
                    disabled={row.members.length === 0}
                    onClick={() =>
                      openDrilldown({
                        label: `Mốc Pháp luật ${longevityYear}: ${row.label} (Điều 21 Luật NCT)`,
                        subtitle: `${row.authorityLabel} · ${row.legalNote}`,
                        members: row.members,
                        longevityMeta: dualLongevity.metaByMemberId,
                      })
                    }
                    className="w-full py-2.5 flex items-center justify-between text-left hover:bg-[#FAF8F4] px-2 -mx-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-default cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            row.authorityLevel === 'president'
                              ? 'bg-rose-900 text-white'
                              : row.authorityLevel === 'provincial'
                                ? 'bg-amber-900 text-white'
                                : 'bg-emerald-900/10 text-emerald-950'
                          }`}
                        >
                          {row.label}
                        </span>
                        <span className="text-[11px] text-stone-600 truncate">
                          {row.authorityLabel}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 mt-1 truncate">
                        {row.members.length > 0
                          ? row.members
                              .map((m) => `${m.fullName} (${m.birthYear})`)
                              .slice(0, 3)
                              .join(', ') +
                            (row.members.length > 3 ? ` và ${row.members.length - 3} cụ khác` : '')
                          : `Không có cụ tròn mốc này trong năm ${longevityYear}`}
                      </p>
                    </div>
                    <span
                      className={`font-serif text-xl font-semibold tabular-nums shrink-0 ml-3 ${
                        row.members.length > 0 && row.authorityLevel !== 'local'
                          ? 'text-rose-900'
                          : 'text-emerald-950'
                      }`}
                    >
                      {row.members.length}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Age Group Pyramid & Gender/Living Ratios (Scoped cleanly — no Thông gia mix) */}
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
                Phạm vi đang hiển thị: <strong className="text-stone-700">{scopeBadgeLabel}</strong>.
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
                      openDrilldown({ label: `Nhóm tuổi: ${bucket.label}`, members: bucket.members })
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
                            openDrilldown({
                              label: row.isExternal
                                ? 'Hệ bên ngoại / Không tính Đời ĐX'
                                : `Đời thứ ${row.generation}`,
                              members: row.members,
                            })
                          }
                          className={`cursor-pointer ${
                            row.isExternal
                              ? 'bg-sky-50/50 hover:bg-sky-50 text-sky-900'
                              : 'hover:bg-[#FAF8F4]'
                          }`}
                        >
                          <td
                            className={`py-2 px-3 font-semibold ${
                              row.isExternal ? 'text-sky-900' : 'text-stone-900'
                            }`}
                          >
                            {row.isExternal ? 'Hệ bên ngoại & Khác' : `Đời ${row.generation}`}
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
                          Tổng Nội tộc ({demographics.clanGenRows.length} đời)
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-emerald-950">
                          {demographics.clanGenTotals.count}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-stone-800">
                          {demographics.clanGenTotals.nam}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-stone-800">
                          {demographics.clanGenTotals.nu}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-emerald-900">
                          {demographics.clanGenTotals.living}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-stone-600">
                          {demographics.clanGenTotals.khuat}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-emerald-950">
                          {demographics.clanGenTotals.chinhToc}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-amber-900">
                          {demographics.clanGenTotals.dauRe}
                        </td>
                      </tr>
                      {demographics.genTotals.count > demographics.clanGenTotals.count && (
                        <tr className="bg-stone-100/80 border-t border-stone-200 text-stone-700 font-semibold">
                          <td className="py-2 px-3">Tổng toàn sổ (gồm Ngoại)</td>
                          <td className="py-2 px-2.5 text-right">{demographics.genTotals.count}</td>
                          <td className="py-2 px-2.5 text-right">{demographics.genTotals.nam}</td>
                          <td className="py-2 px-2.5 text-right">{demographics.genTotals.nu}</td>
                          <td className="py-2 px-2.5 text-right">{demographics.genTotals.living}</td>
                          <td className="py-2 px-2.5 text-right">{demographics.genTotals.khuat}</td>
                          <td className="py-2 px-2.5 text-right">{demographics.genTotals.chinhToc}</td>
                          <td className="py-2 px-2.5 text-right">{demographics.genTotals.dauRe}</td>
                        </tr>
                      )}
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
              Phạm vi: <strong className="text-stone-700">{scopeBadgeLabel}</strong>
            </p>
          </div>
          <div className="divide-y divide-[#EFECE4]">
            {normalizedBranchRows.map((row) => (
              <button
                key={row.branch}
                type="button"
                onClick={() =>
                  openDrilldown({ label: `Chi nhánh: ${row.branch}`, members: row.members })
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

        {/* Geographic Province Distribution (2-Tier: 34 Provinces 2025 -> Expandable Wards/Communes) */}
        <section className="bg-white border border-[#E6E1D6] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-900">
                Tỉnh / Thành phố &amp; Phường/Xã cư trú
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Phạm vi: <strong className="text-stone-700">{scopeBadgeLabel}</strong>
              </p>
              <p className="text-[11.5px] text-stone-500 mt-1 tabular-nums">
                Chuẩn 2 cấp: <strong className="text-emerald-900">{twoTierProvinceStats.standard2TierCount}</strong>
                {' · '}Cấp Tỉnh: <strong className="text-stone-700">{twoTierProvinceStats.provinceOnlyCount}</strong>
                {twoTierProvinceStats.overseasCount > 0 && (
                  <>
                    {' · '}Hải ngoại: <strong className="text-stone-700">{twoTierProvinceStats.overseasCount}</strong>
                  </>
                )}
                {twoTierProvinceStats.emptyCount > 0 && (
                  <>
                    {' · '}Chưa ghi: <strong className="text-amber-800">{twoTierProvinceStats.emptyCount}</strong>
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <div
                className="flex items-center p-0.5 rounded-lg bg-[#EFECE4] border border-[#E6E1D6]"
                role="group"
                aria-label="Chuẩn địa giới thống kê"
              >
                <button
                  type="button"
                  onClick={() => setProvinceStandard('vn_2025')}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    provinceStandard === 'vn_2025' ? 'bg-emerald-900 text-white' : 'text-stone-600'
                  }`}
                >
                  34 tỉnh 2025
                </button>
                <button
                  type="button"
                  onClick={() => setProvinceStandard('legacy_63')}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    provinceStandard === 'legacy_63' ? 'bg-emerald-900 text-white' : 'text-stone-600'
                  }`}
                >
                  63 tỉnh cũ
                </button>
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
          </div>

          <div className="space-y-2.5">
            {provinceRows.map((row) => {
              const canExpandWards = !row.isUnmapped && row.wards.length > 0;
              const isExpanded = expandedProvinceKey === row.key;
              return (
                <div key={row.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {canExpandWards ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProvinceKey((cur) => (cur === row.key ? null : row.key))
                          }
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 font-medium text-stone-800 hover:text-emerald-900 text-left truncate cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate">{row.provinceLabel}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openDrilldown({
                              label: `Khu vực: ${row.provinceLabel}${provinceLivingOnly ? ' (còn sống)' : ''}`,
                              members: row.members,
                            })
                          }
                          className="font-medium text-stone-700 hover:text-emerald-900 text-left truncate cursor-pointer"
                        >
                          {row.provinceLabel}
                        </button>
                      )}
                      {row.specifiedWardCount > 0 && (
                        <span className="text-[11px] text-emerald-900/80 whitespace-nowrap shrink-0">
                          · {row.wards.filter((w) => !w.isUnspecified).length} phường/xã
                        </span>
                      )}
                      {provinceStandard === 'vn_2025' && row.legacySubLabels.length > 0 && (
                        <span className="hidden sm:inline text-[11px] text-stone-400 truncate">
                          ({row.legacySubLabels.join(', ')})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openDrilldown({
                          label: `Khu vực: ${row.provinceLabel}${provinceLivingOnly ? ' (còn sống)' : ''}`,
                          members: row.members,
                        })
                      }
                      className="text-xs font-medium text-stone-600 hover:text-emerald-900 hover:underline tabular-nums shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      {row.count} người
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      canExpandWards
                        ? setExpandedProvinceKey((cur) => (cur === row.key ? null : row.key))
                        : openDrilldown({
                            label: `Khu vực: ${row.provinceLabel}${provinceLivingOnly ? ' (còn sống)' : ''}`,
                            members: row.members,
                          })
                    }
                    aria-label={`Chi tiết ${row.provinceLabel}`}
                    className="w-full h-2 rounded-full bg-[#EFECE4] overflow-hidden block cursor-pointer"
                  >
                    <div
                      className={`h-full rounded-full transition-all ${
                        row.isUnmapped ? 'bg-stone-400' : row.isOverseas ? 'bg-sky-700' : 'bg-amber-800'
                      }`}
                      style={{ width: `${Math.max(8, (row.count / maxProvCount) * 100)}%` }}
                    />
                  </button>

                  {/* Expanded Tier-2 Ward / Commune Sub-Breakdown */}
                  {isExpanded && canExpandWards && (
                    <div className="ml-4 pl-3 border-l-2 border-emerald-900/20 pt-1 pb-1.5 space-y-1.5">
                      {row.wards.map((w) => (
                        <button
                          key={w.wardLabel}
                          type="button"
                          onClick={() =>
                            openDrilldown({
                              label: `${w.wardLabel}, ${row.provinceLabel}${provinceLivingOnly ? ' (còn sống)' : ''}`,
                              members: w.members,
                            })
                          }
                          className="w-full flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg hover:bg-[#FAF8F4] cursor-pointer text-left"
                        >
                          <span
                            className={`truncate ${
                              w.isUnspecified ? 'text-stone-400 italic' : 'text-stone-700 font-medium'
                            }`}
                          >
                            {w.wardLabel}
                            {w.isOfficial && (
                              <span className="ml-1.5 text-[10px] text-emerald-800 font-normal">
                                chuẩn 2025
                              </span>
                            )}
                          </span>
                          <span className="text-stone-600 tabular-nums shrink-0">
                            {w.count} người →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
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
                Phạm vi: <strong className="text-stone-700">{scopeBadgeLabel}</strong> — không tính lẫn Thông gia / Ngoại tộc khi đang xem Nội tộc.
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

      {/* Patrilineal Branch & External / Disconnected Partition (Bất biến #14) */}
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
                  Phân nhánh gia đình theo hệ Phụ hệ &amp; Hệ Ngoại
                </h2>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Tách bạch Tổ tiên đời gốc, từng nhánh phụ hệ (Chính tộc &amp; Dâu/Rể), Hệ Ngoại &amp; Thông gia đã nối cây, và hồ sơ đứt gãy thật sự — không tính trùng bất kỳ ai.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-900/20 text-xs font-semibold text-emerald-950 tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
                <span>
                  Khớp {patrilinealReport.accountedTotal} / {patrilinealReport.totalActive} hồ sơ hoạt động
                </span>
              </div>
              {patrilinealReport.trulyUnconnectedCount === 0 && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-900/15 text-xs font-medium text-emerald-900">
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>0 hồ sơ đứt gãy</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {patrilinealReport.buckets.map((bucket) => {
              const cardStyle =
                bucket.kind === 'ancestor'
                  ? 'bg-amber-50/50 border-amber-900/25 hover:border-amber-800'
                  : bucket.kind === 'external'
                    ? 'bg-sky-50/50 border-sky-900/20 hover:bg-sky-50/80 hover:border-sky-800'
                    : bucket.kind === 'unconnected'
                      ? 'bg-amber-50/35 border-amber-700/35 hover:bg-amber-50/60 hover:border-amber-800'
                      : 'bg-[#FAF8F4] border-[#E6E1D6] hover:bg-white hover:border-emerald-800';

              const countColor =
                bucket.kind === 'external'
                  ? 'text-sky-950'
                  : bucket.kind === 'unconnected'
                    ? 'text-amber-950'
                    : 'text-emerald-950';

              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() =>
                    openDrilldown({
                      label: bucket.title,
                      subtitle: bucket.subtitle,
                      kind: bucket.kind,
                      members: bucket.members,
                      memberDiagnosis: bucket.memberDiagnosis,
                    })
                  }
                  className={`text-left rounded-xl border p-4 transition-colors cursor-pointer flex flex-col justify-between ${cardStyle}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {bucket.kind === 'external' && (
                            <Link2 className="w-3.5 h-3.5 text-sky-800 shrink-0" aria-hidden="true" />
                          )}
                          {bucket.kind === 'unconnected' && (
                            <Unlink className="w-3.5 h-3.5 text-amber-800 shrink-0" aria-hidden="true" />
                          )}
                          <p className="text-sm font-semibold text-stone-900 truncate">
                            {bucket.title}
                          </p>
                        </div>
                        <p className="text-xs text-stone-600 mt-0.5 line-clamp-2">{bucket.subtitle}</p>
                      </div>
                      <span className={`font-serif text-xl font-semibold tabular-nums shrink-0 ${countColor}`}>
                        {bucket.members.length}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-black/5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-stone-600 tabular-nums">
                    <span>
                      {bucket.livingCount} còn sống · {bucket.deceasedCount} đã khuất
                    </span>
                    {bucket.kind === 'branch' &&
                      bucket.bloodCount !== undefined &&
                      bucket.inLawCount !== undefined && (
                        <span className="text-emerald-900 font-medium">
                          {bucket.bloodCount} chính tộc · {bucket.inLawCount} dâu/rể
                        </span>
                      )}
                    {bucket.kind === 'unconnected' && (
                      <span className="text-amber-900 font-medium">Nhấn để rà soát &amp; nối cây →</span>
                    )}
                    {bucket.kind === 'external' && (
                      <span className="text-sky-900 font-medium">Xem danh sách →</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Dedicated Analytics Module: Hệ Ngoại & Thông gia (Đã nối cây — Hoàn toàn tách biệt Nội tộc) */}
      {(externalAnalytics.totalConnected > 0 || externalAnalytics.bySurname.length > 0) && (
        <section
          data-testid="external-kinship-stats-section"
          className="bg-white border border-sky-900/20 rounded-2xl p-6 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sky-900/15 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-900" aria-hidden="true" />
                <h2 className="font-serif text-xl font-semibold text-stone-900">
                  Phân hệ Thống kê Hệ Ngoại &amp; Thông gia
                </h2>
              </div>
              <p className="text-xs text-stone-600 mt-0.5">
                Tổng hợp riêng biệt cho <strong>{externalAnalytics.totalConnected} hồ sơ Hệ Ngoại &amp; Thông gia đã nối cây</strong> ({externalAnalytics.livingCount} còn sống · {externalAnalytics.deceasedCount} đã khuất) — tuyệt đối không cộng lẫn vào số liệu Nội tộc Đinh Xuân.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const extBucket = patrilinealReport.buckets.find((b) => b.kind === 'external');
                openDrilldown({
                  label: 'Toàn bộ Hệ Ngoại & Thông gia (Đã nối cây)',
                  subtitle: extBucket?.subtitle,
                  kind: 'external',
                  members: externalAnalytics.allConnectedMembers,
                  memberDiagnosis: extBucket?.memberDiagnosis,
                });
              }}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-900/20 text-xs font-semibold text-sky-950 hover:bg-sky-100 cursor-pointer shrink-0"
            >
              <span>Xem tất cả ({externalAnalytics.totalConnected})</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* 4 External Structure Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                id: 'maternal',
                title: 'Cháu ngoại (Mẫu hệ)',
                desc: 'Con, cháu qua con gái Đinh Xuân',
                list: externalAnalytics.maternalDescendants,
              },
              {
                id: 'inlaw_parents',
                title: 'Ông bà Thông gia',
                desc: 'Cha, Mẹ của Dâu / Rể Đinh Xuân',
                list: externalAnalytics.inLawParents,
              },
              {
                id: 'maternal_inlaws',
                title: 'Dâu / Rể nhánh ngoại',
                desc: 'Vợ / Chồng của cháu ngoại',
                list: externalAnalytics.maternalInLaws,
              },
              {
                id: 'other_ext',
                title: 'Thân nhân bên ngoại khác',
                desc: 'Anh chị em, họ hàng bên dâu/rể',
                list: externalAnalytics.otherExternalRelatives,
              },
              ...(externalAnalytics.formerInLaws.length > 0
                ? [
                    {
                      id: 'former_inlaws',
                      title: 'Cựu Dâu / Cựu Rể (Đã ly hôn)',
                      desc: 'Vẫn giữ liên kết với con chung trên cây, tách khỏi thống kê nội tộc',
                      list: externalAnalytics.formerInLaws,
                    },
                  ]
                : []),
            ].map((card) => {
              const extBucket = patrilinealReport.buckets.find((b) => b.kind === 'external');
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={card.list.length === 0}
                  onClick={() =>
                    openDrilldown({
                      label: `Hệ Ngoại: ${card.title}`,
                      subtitle: card.desc,
                      kind: 'external',
                      members: card.list,
                      memberDiagnosis: extBucket?.memberDiagnosis,
                    })
                  }
                  className="text-left rounded-xl border border-sky-900/15 bg-sky-50/40 hover:bg-sky-50 hover:border-sky-800 p-3.5 transition-colors disabled:opacity-55 disabled:cursor-default cursor-pointer"
                >
                  <p className="text-xs font-semibold text-sky-950">{card.title}</p>
                  <p className="font-serif text-2xl font-semibold text-stone-900 tabular-nums mt-1">
                    {card.list.length}
                  </p>
                  <p className="text-[11px] text-stone-600 mt-0.5 line-clamp-1">{card.desc}</p>
                </button>
              );
            })}
          </div>

          {/* 2-Column Deep Analytics: Surnames + Maternal Generations & External Longevity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Column 1: Graph-Clustered External Families (default) & A-Z Surname Lookup */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-stone-900">
                    {extGroupMode === 'clusters'
                      ? `Cụm Gia đình Thông gia & Chi Ngoại (${externalAnalytics.familyClusters.length} cụm)`
                      : `Tổng hợp theo Họ gốc (${externalAnalytics.bySurname.length} họ)`}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {extGroupMode === 'clusters'
                      ? 'Gom theo mạch gia đình thực trên cây (tự tách các nhà trùng họ như Họ Nguyễn, tự tách nhánh họ mới ≥ 3 người / ≥ 2 thế hệ và gom gọn Dâu/Rể đơn lẻ).'
                      : 'Tra cứu tổng hợp theo tên họ (A–Z), hiển thị kèm số gia đình độc lập cùng mang họ đó.'}
                  </p>
                </div>
                <div
                  className="inline-flex p-0.5 rounded-lg bg-[#EFECE4] border border-[#E6E1D6] shrink-0"
                  role="tablist"
                  aria-label="Chế độ gom nhóm dòng họ liên kết"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={extGroupMode === 'clusters'}
                    onClick={() => setExtGroupMode('clusters')}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      extGroupMode === 'clusters'
                        ? 'bg-sky-900 text-white'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Theo Cụm ({externalAnalytics.familyClusters.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={extGroupMode === 'surnames'}
                    onClick={() => setExtGroupMode('surnames')}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      extGroupMode === 'surnames'
                        ? 'bg-sky-900 text-white'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Theo Họ ({externalAnalytics.bySurname.length})
                  </button>
                </div>
              </div>

              {extGroupMode === 'clusters' ? (
                <div className="space-y-3">
                  {externalAnalytics.familyClusters.length > 0 ? (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {externalAnalytics.familyClusters.map((cluster) => {
                        const parts: string[] = [];
                        if (cluster.inLawCount > 0) parts.push(`${cluster.inLawCount} dâu/rể ĐX`);
                        if (cluster.maternalCount > 0)
                          parts.push(`${cluster.maternalCount} cháu ngoại`);
                        if (cluster.inLawParentCount > 0)
                          parts.push(`${cluster.inLawParentCount} thông gia`);
                        if (cluster.maternalInLawCount > 0)
                          parts.push(`${cluster.maternalInLawCount} dâu/rể ngoại`);
                        if (cluster.otherExternalCount > 0)
                          parts.push(`${cluster.otherExternalCount} bên ngoại khác`);
                        if (cluster.formerInLawCount > 0)
                          parts.push(`${cluster.formerInLawCount} cựu D/R`);

                        return (
                          <button
                            key={cluster.id}
                            type="button"
                            onClick={() =>
                              openDrilldown({
                                label: cluster.title,
                                subtitle: `${cluster.bridgeNote}${parts.length > 0 ? ` · ${parts.join(' · ')}` : ''}`,
                                kind: 'external',
                                members: cluster.members,
                                memberDiagnosis: allMemberDiagnosis,
                              })
                            }
                            className="w-full text-left group space-y-1 py-1.5 px-2.5 -mx-2.5 rounded-xl hover:bg-sky-50/70 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-stone-900 group-hover:text-sky-950 truncate">
                                  {cluster.title}
                                </span>
                                {cluster.isSplitSubBranch && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-900/20 text-[10px] font-semibold text-indigo-950 shrink-0">
                                    Nhánh tách
                                  </span>
                                )}
                              </div>
                              <span className="text-stone-700 tabular-nums shrink-0">
                                <strong className="text-stone-950">{cluster.total}</strong> người ({cluster.living} sống)
                              </span>
                            </div>
                            <p className="text-[11px] text-stone-500 truncate">
                              {cluster.bridgeNote}
                              {parts.length > 0 ? ` · ${parts.join(' · ')}` : ''}
                            </p>
                            <div className="w-full h-1.5 rounded-full bg-sky-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  cluster.isSplitSubBranch ? 'bg-indigo-700' : 'bg-sky-800'
                                }`}
                                style={{
                                  width: `${Math.max(8, (cluster.total / maxExtClusterCount) * 100)}%`,
                                }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-500 py-1">
                      Chưa có cụm gia đình thông gia / chi ngoại nào có từ 2 thành viên trở lên.
                    </p>
                  )}

                  {/* Compact Singleton Summary Block (Triệt tiêu hoàn toàn hiện tượng họ đơn côi 1 người) */}
                  {externalAnalytics.singletonSummary.total > 0 && (
                    <button
                      type="button"
                      data-testid="external-singletons-summary"
                      onClick={() =>
                        openDrilldown({
                          label: 'Dâu / Rể & Cháu ngoại đơn lẻ (chưa nhập đủ gia đình gốc)',
                          subtitle: `${externalAnalytics.singletonSummary.total} hồ sơ thuộc ${externalAnalytics.singletonSummary.distinctSurnameCount} họ khác nhau (${externalAnalytics.singletonSummary.living} còn sống · ${externalAnalytics.singletonSummary.deceased} đã khuất)`,
                          kind: 'external',
                          members: externalAnalytics.singletonSummary.members,
                          memberDiagnosis: allMemberDiagnosis,
                        })
                      }
                      className="w-full text-left rounded-xl border border-dashed border-stone-300 bg-[#FAF8F4] hover:bg-white hover:border-sky-800 px-3.5 py-2.5 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-stone-800">
                          Dâu / Rể &amp; Cháu ngoại đơn lẻ (chưa nhập gia đình gốc)
                        </span>
                        <span className="font-semibold text-sky-950 tabular-nums shrink-0">
                          {externalAnalytics.singletonSummary.total} người ·{' '}
                          {externalAnalytics.singletonSummary.distinctSurnameCount} họ →
                        </span>
                      </div>
                      {externalAnalytics.singletonSummary.topSurnames.length > 0 && (
                        <p className="text-[11px] text-stone-500 mt-0.5 truncate">
                          Gồm:{' '}
                          {externalAnalytics.singletonSummary.topSurnames
                            .slice(0, 6)
                            .map((s) => `${s.surname} (${s.count})`)
                            .join(', ')}
                          {externalAnalytics.singletonSummary.topSurnames.length > 6
                            ? ` và ${externalAnalytics.singletonSummary.topSurnames.length - 6} họ khác`
                            : ''}
                        </p>
                      )}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {externalAnalytics.bySurname.map((row) => {
                    const subtitleParts: string[] = [];
                    if (row.clusterCount > 1) subtitleParts.push(`${row.clusterCount} gia đình độc lập`);
                    if (row.inLawCount > 0) subtitleParts.push(`${row.inLawCount} dâu/rể Đinh Xuân`);
                    if (row.maternalCount > 0) subtitleParts.push(`${row.maternalCount} cháu ngoại`);
                    if (row.inLawFamilyCount > 0)
                      subtitleParts.push(`${row.inLawFamilyCount} thông gia / bên ngoại`);
                    if (row.formerInLawCount > 0)
                      subtitleParts.push(`${row.formerInLawCount} cựu dâu/rể`);
                    return (
                      <button
                        key={row.surname}
                        type="button"
                        onClick={() =>
                          openDrilldown({
                            label: `Tổng hợp theo họ: ${row.surname}`,
                            subtitle: subtitleParts.join(' · '),
                            kind: 'external',
                            members: row.members,
                            memberDiagnosis: allMemberDiagnosis,
                          })
                        }
                        className="w-full text-left group space-y-1 py-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-stone-800 group-hover:text-sky-900 truncate">
                            {row.surname}
                            {row.clusterCount > 1 && (
                              <span className="ml-1.5 font-normal text-stone-500">
                                ({row.clusterCount} nhà)
                              </span>
                            )}
                          </span>
                          <span className="text-stone-600 tabular-nums shrink-0">
                            <strong className="text-stone-900">{row.total}</strong> người ({row.living} sống
                            {row.inLawCount > 0 ? ` · ${row.inLawCount} dâu/rể` : ''}
                            {row.maternalCount > 0 ? ` · ${row.maternalCount} cháu ngoại` : ''}
                            {row.inLawFamilyCount > 0 ? ` · ${row.inLawFamilyCount} thông gia` : ''}
                            {row.formerInLawCount > 0 ? ` · ${row.formerInLawCount} cựu D/R` : ''})
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-sky-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-sky-800 transition-all"
                            style={{
                              width: `${Math.max(8, (row.total / maxExtSurnameCount) * 100)}%`,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Maternal Generation Breakdown */}
              {externalAnalytics.byMaternalGeneration.length > 0 && (
                <div className="pt-3 border-t border-[#EFECE4] space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Cháu ngoại theo thế hệ (Đời Ngoại)
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {externalAnalytics.byMaternalGeneration.map((g) => (
                      <button
                        key={g.maternalDoi}
                        type="button"
                        onClick={() =>
                          openDrilldown({
                            label: `Cháu ngoại: ${g.label}`,
                            subtitle: `${g.living} còn sống · ${g.male} nam · ${g.female} nữ`,
                            kind: 'external',
                            members: g.members,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-sky-900/20 bg-sky-50/60 hover:bg-sky-100 text-xs font-medium text-sky-950 tabular-nums cursor-pointer"
                      >
                        {g.label}: <strong>{g.total}</strong>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Column 2: External Longevity (Thông gia & Cao niên bên ngoại) + External Provinces */}
            <div className="space-y-4">
              <div className="rounded-xl border border-sky-900/15 bg-[#FAF8F4] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-stone-900">
                      Mừng thọ Ông bà Thông gia &amp; Cao niên bên ngoại ({longevityYear})
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Tách riêng để con cháu chủ động đi chúc thọ bên ngoại dịp Tết mà không trộn vào Nội tộc.
                    </p>
                  </div>
                  <div className="inline-flex p-0.5 rounded-lg bg-[#EFECE4] border border-[#E6E1D6]">
                    <button
                      type="button"
                      onClick={() => setExtLongevityMode('statutory')}
                      className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                        extLongevityMode === 'statutory'
                          ? 'bg-sky-900 text-white'
                          : 'text-stone-600'
                      }`}
                    >
                      Điều 21 ({externalAnalytics.longevity.totalStatutoryCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtLongevityMode('traditional')}
                      className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                        extLongevityMode === 'traditional'
                          ? 'bg-amber-900 text-white'
                          : 'text-stone-600'
                      }`}
                    >
                      Truyền thống ({externalAnalytics.longevity.totalTraditionalCount})
                    </button>
                  </div>
                </div>

                {extLongevityMode === 'statutory' ? (
                  externalAnalytics.longevity.totalStatutoryCount > 0 ? (
                    <div className="divide-y divide-[#EFECE4]">
                      {externalAnalytics.longevity.statutoryMilestones
                        .filter((r) => r.members.length > 0)
                        .map((row) => (
                          <button
                            key={row.code}
                            type="button"
                            onClick={() =>
                              openDrilldown({
                                label: `Mừng thọ Thông gia / Bên ngoại (${longevityYear}): ${row.label}`,
                                subtitle: row.authorityLabel,
                                kind: 'external',
                                members: row.members,
                                longevityMeta: externalAnalytics.longevity.metaByMemberId,
                              })
                            }
                            className="w-full py-2 flex items-center justify-between text-left hover:bg-white px-2 -mx-2 rounded-lg cursor-pointer"
                          >
                            <div className="min-w-0 pr-2">
                              <span className="text-xs font-semibold text-sky-950">{row.label}</span>
                              <p className="text-[11px] text-stone-500 truncate">
                                {row.members.map((m) => m.fullName).join(', ')}
                              </p>
                            </div>
                            <span className="font-serif text-lg font-semibold text-sky-950 tabular-nums">
                              {row.members.length}
                            </span>
                          </button>
                        ))}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-500 py-2">
                      Chưa có cụ Thông gia / Hệ ngoại nào rơi đúng mốc Điều 21 (70, 75, 80, 85, 90, 95, 100+) trong năm {longevityYear}.
                    </p>
                  )
                ) : externalAnalytics.longevity.totalTraditionalCount > 0 ? (
                  <div className="divide-y divide-[#EFECE4]">
                    {externalAnalytics.longevity.traditionalTiers
                      .filter((t) => t.members.length > 0)
                      .map((tier) => (
                        <button
                          key={tier.code}
                          type="button"
                          onClick={() =>
                            openDrilldown({
                              label: `Cao niên Thông gia / Bên ngoại (${longevityYear}): ${tier.label}`,
                              kind: 'external',
                              members: tier.members,
                              longevityMeta: externalAnalytics.longevity.metaByMemberId,
                            })
                          }
                          className="w-full py-2 flex items-center justify-between text-left hover:bg-white px-2 -mx-2 rounded-lg cursor-pointer"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="text-xs font-semibold text-amber-950">{tier.label}</span>
                            <p className="text-[11px] text-stone-500 truncate">
                              {tier.members.map((m) => m.fullName).join(', ')}
                            </p>
                          </div>
                          <span className="font-serif text-lg font-semibold text-amber-900 tabular-nums">
                            {tier.members.length}
                          </span>
                        </button>
                      ))}
                  </div>
                ) : (
                  <p className="text-xs text-stone-500 py-2">
                    Chưa có hồ sơ Hệ Ngoại / Thông gia còn sống từ 60 tuổi trở lên có năm sinh.
                  </p>
                )}
              </div>

              {/* External Provinces */}
              {externalAnalytics.byProvince.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Địa bàn cư trú Hệ Ngoại &amp; Thông gia
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {externalAnalytics.byProvince.slice(0, 10).map((p) => (
                      <button
                        key={p.province}
                        type="button"
                        onClick={() =>
                          openDrilldown({
                            label: `Hệ Ngoại & Thông gia tại ${p.province}`,
                            kind: 'external',
                            members: p.members,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] hover:border-sky-800 text-xs text-stone-800 tabular-nums cursor-pointer"
                      >
                        {p.province}: <strong className="text-sky-950">{p.total}</strong>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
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

            <div className="flex flex-col items-start xl:items-end gap-2 shrink-0">
              <div
                role="group"
                aria-label="Phạm vi huyết thống niên biểu"
                className="inline-flex flex-wrap items-center gap-1"
              >
                {(
                  [
                    { id: 'clan_family', label: 'Nội tộc & Dâu/Rể' },
                    { id: 'clan_plus_maternal', label: '+ Cháu ngoại' },
                    { id: 'clan_plus_close_ext', label: '+ Thông gia' },
                    { id: 'all_records', label: 'Toàn sổ' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTimelineKinshipScope(opt.id);
                      setTimelineBranch('all');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                      timelineKinshipScope === opt.id
                        ? 'bg-emerald-900 text-white'
                        : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:border-emerald-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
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

                {timelineBranches.length > 1 && (
                  <select
                    aria-label="Lọc chi nhánh trên niên biểu"
                    value={timelineBranch}
                    onChange={(e) => setTimelineBranch(e.target.value)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs text-stone-800"
                  >
                    <option value="all">Mọi chi / họ</option>
                    {timelineBranches.map((br) => (
                      <option key={br} value={br}>
                        {br}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setTimelineOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{timelineOrder === 'asc' ? 'Xưa → Nay' : 'Nay → Xưa'}</span>
                </button>
              </div>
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
              const roleBadgeCls = (role?: MemberKinshipRole) => {
                switch (role) {
                  case 'blood':
                    return 'bg-emerald-950/[0.08] text-emerald-950 border-emerald-900/20';
                  case 'in_law':
                    return 'bg-amber-50 text-amber-950 border-amber-900/25';
                  case 'maternal':
                    return 'bg-sky-50 text-sky-950 border-sky-900/25';
                  case 'in_law_parent':
                    return 'bg-indigo-50 text-indigo-950 border-indigo-900/25';
                  case 'unlinked':
                    return 'bg-rose-50 text-rose-900 border-rose-900/25';
                  default:
                    return 'bg-stone-100 text-stone-700 border-stone-300';
                }
              };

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
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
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
                        {entry.kinshipBadge && (
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10.5px] font-semibold leading-none ${roleBadgeCls(entry.kinshipRole)}`}
                          >
                            {entry.kinshipBadge}
                          </span>
                        )}
                      </div>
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
