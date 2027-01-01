import type {
  Album,
  ChronicleChapter,
  ClanEvent,
  ClanTag,
  LineageInfo,
  Marriage,
  MediaItem,
  Member,
  MemberPrivatePii,
  TagAssignment,
} from '../types/genealogy';
import { buildEffectiveTagMap, normalizeVietnamese } from './genealogy';
import {
  computeLineageAndTagsMap,
  evaluateDirectoryFilters,
  getDisplayBranchLabel,
  getMemberBirthYear,
  getMemberDeathYear,
  hasIdentifiedDinhXuanClan,
} from './lineage';
import {
  classifyAllMembersKinship,
  matchesKinshipScope,
  type MemberKinshipRole,
  type TimelineKinshipScope,
} from './statsAnalytics';
import {
  buildFamilyRelationIndex,
  evaluateMemberSmartMatch,
  parseSmartSearchQuery,
} from './smartSearch';
import { buildMemberDisambiguationSummary } from './memberFormTools';
import { computeTreeV2Layout, type TreeV2LayoutResult } from './treeV2';
import { analyzeKinshipV6 } from './kinship';
import { runGenealogyHealthCheck } from './phase3Tools';
import {
  computePatrilinealBranches,
  exportGenealogyToGedcom,
  parseGedcomToBundle,
} from './phase4Tools';

// ============================================================================
// 1. Niên biểu Lịch sử & Dòng thời gian Dòng họ (Clan Historical Timeline)
// ============================================================================

export type TimelineEntryKind = 'chronicle' | 'birth' | 'marriage' | 'memorial';

export interface ClanTimelineEntry {
  id: string;
  year: number;
  decade: string;
  kind: TimelineEntryKind;
  title: string;
  subtitle: string;
  detail?: string;
  branch?: string;
  memberId?: string;
  secondaryMemberId?: string;
  generation?: number;
  kinshipRole?: MemberKinshipRole;
  kinshipBadge?: string;
  sortMonth?: number;
  sortDay?: number;
  dateLabel?: string;
  chronicleId?: string;
}

const TIMELINE_MIN_YEAR = 1400;

function getTimelineMaxYear(): number {
  return new Date().getFullYear() + 5;
}

function extractLeadingYear(text?: string): number | null {
  if (!text) return null;
  const maxYear = getTimelineMaxYear();
  const match = text.match(/\b(1[4-9]\d{2}|20\d{2})\b/);
  if (!match) return null;
  const yr = Number(match[1]);
  return Number.isFinite(yr) && yr >= TIMELINE_MIN_YEAR && yr <= maxYear ? yr : null;
}

function parseOptionalDateParts(
  raw?: string
): { day: number; month: number; year?: number } | null {
  if (!raw) return null;
  const s = raw.trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { day, month, year };
    }
    return null;
  }
  const dmy = s.match(/^(\d{1,2})\s*[/-]\s*(\d{1,2})(?:\s*[/-]\s*(\d{4}))?\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = dmy[3] ? Number(dmy[3]) : undefined;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { day, month, year };
    }
  }
  return null;
}

export function stripChronicleMarkdown(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\[(?:cover|img):[^\]]*\]/gi, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\|?[\s:-]+\|[\s|:-]*$/gm, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\|/g, ' · ')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|\s)\*([^*]+)\*(?=\s|[.,;!?]|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*·\s*){2,}/g, ' · ')
    .trim();
}

export function buildClanTimeline(
  members: Member[],
  marriages: Marriage[],
  chronicles: ChronicleChapter[],
  options?: {
    kindFilter?: 'all' | TimelineEntryKind;
    branchFilter?: string;
    order?: 'asc' | 'desc';
    lineageMap?: Record<string, LineageInfo>;
    kinshipScope?: TimelineKinshipScope;
  }
): ClanTimelineEntry[] {
  const maxYear = getTimelineMaxYear();
  const activeMembers = members.filter((m) => !m.isDeleted);
  const memberById = new Map(activeMembers.map((m) => [m.id, m]));
  const lineageMap = options?.lineageMap ?? {};
  const hasDxClan = hasIdentifiedDinhXuanClan(lineageMap);
  const kinshipScope: TimelineKinshipScope =
    options?.kinshipScope ?? (hasDxClan ? 'clan_family' : 'all_records');
  const kinshipMap = classifyAllMembersKinship(activeMembers, marriages, lineageMap);

  const entries: ClanTimelineEntry[] = [];

  // 1. Historical Chronicle chapters
  for (const ch of chronicles) {
    const yr = extractLeadingYear(ch.period) ?? extractLeadingYear(ch.title);
    if (!yr) continue;
    const cleanText = stripChronicleMarkdown(ch.summary?.trim() || ch.content);
    const excerpt =
      cleanText.length > 160 ? `${cleanText.slice(0, 157).trim()}...` : cleanText;
    entries.push({
      id: `tl-chr-${ch.id}`,
      year: yr,
      decade: `${Math.floor(yr / 10) * 10}s`,
      kind: 'chronicle',
      title: ch.title,
      subtitle: ch.period ? `Biên niên sử · Giai đoạn ${ch.period}` : 'Biên niên sử dòng họ',
      detail: excerpt || undefined,
      chronicleId: ch.id,
    });
  }

  // 2. Member birth & memorial milestones (strictly classified & filtered by kinshipScope)
  for (const m of activeMembers) {
    const info = kinshipMap[m.id];
    const role: MemberKinshipRole = info?.role ?? 'blood';
    if (hasDxClan && !matchesKinshipScope(role, kinshipScope)) {
      continue;
    }

    const safeDoi = info?.safeDoiLabel ?? `Đời ${m.generation}`;
    const safeBranch = info?.safeBranchLabel ?? m.branch;
    const birthYear = getMemberBirthYear(m);
    const deathYear = getMemberDeathYear(m);

    if (birthYear !== null && birthYear >= TIMELINE_MIN_YEAR && birthYear <= maxYear) {
      const birthParts = parseOptionalDateParts(m.birthDate);
      const detailParts = [
        info?.relationNote,
        m.occupation ? `Nghề nghiệp: ${m.occupation}` : '',
      ].filter(Boolean);
      const subtitleParts = [
        safeDoi,
        safeBranch,
        m.birthPlace ? m.birthPlace : '',
      ].filter(Boolean);

      entries.push({
        id: `tl-birth-${m.id}`,
        year: birthYear,
        decade: `${Math.floor(birthYear / 10) * 10}s`,
        kind: 'birth',
        title: `${m.fullName} chào đời`,
        subtitle: subtitleParts.join(' · '),
        detail: detailParts.join(' · ') || undefined,
        branch: safeBranch || undefined,
        memberId: m.id,
        generation: lineageMap[m.id]?.effectiveDoi ?? m.generation,
        kinshipRole: role,
        kinshipBadge: info?.badgeLabel,
        sortMonth: birthParts?.month,
        sortDay: birthParts?.day,
        dateLabel: birthParts
          ? `${String(birthParts.day).padStart(2, '0')}/${String(birthParts.month).padStart(2, '0')}/${birthYear}`
          : undefined,
      });
    }

    if (!m.isLiving && deathYear !== null && deathYear >= TIMELINE_MIN_YEAR && deathYear <= maxYear) {
      const deathParts = parseOptionalDateParts(m.deathDateSolar);
      const ageStr =
        birthYear !== null && deathYear >= birthYear
          ? `Hưởng ${deathYear - birthYear >= 60 ? 'thọ' : 'dương'} ${deathYear - birthYear} tuổi`
          : role === 'blood' && (lineageMap[m.id]?.effectiveDoi ?? m.generation) <= 5
            ? 'Tiền nhân quy tiên'
            : 'Đã khuất';
      const detailParts = [
        info?.relationNote,
        ageStr,
        m.burialPlace ? `An táng: ${m.burialPlace.split('|')[0].trim()}` : '',
      ].filter(Boolean);
      const subtitleParts = [
        safeDoi,
        safeBranch,
        m.lunarMemorialDate ? `Ngày giỗ ${m.lunarMemorialDate} ÂL` : '',
      ].filter(Boolean);

      entries.push({
        id: `tl-mem-${m.id}`,
        year: deathYear,
        decade: `${Math.floor(deathYear / 10) * 10}s`,
        kind: 'memorial',
        title: `Tưởng niệm · ${m.fullName}`,
        subtitle: subtitleParts.join(' · '),
        detail: detailParts.join(' · '),
        branch: safeBranch || undefined,
        memberId: m.id,
        generation: lineageMap[m.id]?.effectiveDoi ?? m.generation,
        kinshipRole: role,
        kinshipBadge: info?.badgeLabel,
        sortMonth: deathParts?.month,
        sortDay: deathParts?.day,
        dateLabel: deathParts
          ? `${String(deathParts.day).padStart(2, '0')}/${String(deathParts.month).padStart(2, '0')}/${deathYear}`
          : undefined,
      });
    }
  }

  // 3. Marriages with recorded marriageYear (filtered cleanly by kinshipScope)
  for (const mr of marriages) {
    if (!mr.marriageYear || mr.marriageYear < TIMELINE_MIN_YEAR || mr.marriageYear > maxYear) continue;
    const h = memberById.get(mr.husbandId);
    const w = memberById.get(mr.wifeId);
    if (!h && !w) continue;

    const hInfo = h ? kinshipMap[h.id] : undefined;
    const wInfo = w ? kinshipMap[w.id] : undefined;
    const hRole: MemberKinshipRole = hInfo?.role ?? 'blood';
    const wRole: MemberKinshipRole = wInfo?.role ?? 'blood';

    if (hasDxClan) {
      const coupleMatches =
        kinshipScope === 'all_records'
          ? true
          : kinshipScope === 'clan_family'
            ? hRole === 'blood' || wRole === 'blood'
            : matchesKinshipScope(hRole, kinshipScope) &&
              matchesKinshipScope(wRole, kinshipScope);
      if (!coupleMatches) continue;
    }

    const primaryMember = hRole === 'blood' ? h : wRole === 'blood' ? w : h ?? w;
    const primaryInfo = primaryMember ? kinshipMap[primaryMember.id] : undefined;
    const primaryRole: MemberKinshipRole = primaryInfo?.role ?? 'blood';
    const branch = primaryInfo?.safeBranchLabel || h?.branch || w?.branch;

    const marriageRoleLabel =
      hRole === 'blood' || wRole === 'blood'
        ? 'Hôn nhân gia đình Nội tộc'
        : hRole === 'in_law_parent' || wRole === 'in_law_parent'
          ? 'Ông bà Thông gia'
          : hRole === 'maternal' || wRole === 'maternal'
            ? 'Hôn nhân nhánh Ngoại'
            : 'Hôn nhân bên ngoại';

    const subtitleParts = [
      primaryInfo?.safeDoiLabel,
      branch || 'Dòng họ Đinh Xuân',
      marriageRoleLabel,
      mr.status !== 'married' ? (mr.status === 'widowed' ? 'Đã mất' : 'Ly hôn') : '',
    ].filter(Boolean);

    entries.push({
      id: `tl-mar-${mr.id}`,
      year: mr.marriageYear,
      decade: `${Math.floor(mr.marriageYear / 10) * 10}s`,
      kind: 'marriage',
      title: `Thành hôn ${h?.fullName ?? mr.husbandId} & ${w?.fullName ?? mr.wifeId}`,
      subtitle: subtitleParts.join(' · '),
      detail: mr.note || undefined,
      branch,
      memberId: primaryMember?.id,
      secondaryMemberId: primaryMember?.id === h?.id ? w?.id : h?.id,
      generation: primaryMember ? lineageMap[primaryMember.id]?.effectiveDoi ?? primaryMember.generation : undefined,
      kinshipRole: primaryRole,
      kinshipBadge:
        primaryRole === 'blood'
          ? 'Nội tộc'
          : primaryInfo?.badgeLabel,
    });
  }

  const kindFilter = options?.kindFilter ?? 'all';
  const branchFilter = options?.branchFilter ?? 'all';
  const order = options?.order ?? 'asc';

  const filtered = entries.filter((item) => {
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    if (branchFilter !== 'all') {
      // Always keep chronicles when viewing all kinds unless specifically filtering out
      if (item.kind !== 'chronicle' && item.branch !== branchFilter) return false;
    }
    return true;
  });

  const kindWeight: Record<TimelineEntryKind, number> = {
    chronicle: 0,
    birth: 1,
    marriage: 2,
    memorial: 3,
  };

  return filtered.sort((a, b) => {
    if (a.year !== b.year) return order === 'asc' ? a.year - b.year : b.year - a.year;
    const am = a.sortMonth ?? 0;
    const bm = b.sortMonth ?? 0;
    if (am !== bm) return order === 'asc' ? am - bm : bm - am;
    const ad = a.sortDay ?? 0;
    const bd = b.sortDay ?? 0;
    if (ad !== bd) return order === 'asc' ? ad - bd : bd - ad;
    if (kindWeight[a.kind] !== kindWeight[b.kind]) {
      return kindWeight[a.kind] - kindWeight[b.kind];
    }
    return a.title.localeCompare(b.title, 'vi');
  });
}

// ============================================================================
// 2. Global Command Palette Unified Search (Ctrl+K / Quick Jump)
// ============================================================================

export type CommandPaletteCategory = 'member' | 'event' | 'chronicle';

export interface CommandPaletteItem {
  id: string;
  category: CommandPaletteCategory;
  targetId: string;
  title: string;
  subtitle: string;
  secondarySubtitle?: string;
  badge?: string;
  matchReason?: string;
  highlightTerms?: string[];
  score: number;
}

export function searchGlobalCommandPalette(
  query: string,
  members: Member[],
  events: ClanEvent[],
  chronicles: ChronicleChapter[],
  lineageMap?: Record<string, LineageInfo>,
  limit = 14,
  memberEmailsMap?: Record<string, string[]>,
  options?: {
    marriages?: Marriage[];
    privatePiiMap?: Record<string, MemberPrivatePii>;
  }
): CommandPaletteItem[] {
  const activeMembers = members.filter((m) => !m.isDeleted);
  const qNorm = normalizeVietnamese(query.trim());

  // Empty query -> curated quick jumps (key elders + upcoming events + first chronicles)
  if (!qNorm) {
    const memberByIdQuick = new Map(activeMembers.map((m) => [m.id, m]));
    const quickMembers = [...activeMembers]
      .sort((a, b) => {
        if (a.generation !== b.generation) return a.generation - b.generation;
        return (a.birthYear ?? 9999) - (b.birthYear ?? 9999);
      })
      .slice(0, 6)
      .map<CommandPaletteItem>((m, i) => {
        const displayBranch = getDisplayBranchLabel(
          m,
          lineageMap?.[m.id],
          hasIdentifiedDinhXuanClan(lineageMap)
        );
        const disambig = buildMemberDisambiguationSummary(m, memberByIdQuick, options?.marriages);
        const familyLine = [disambig.familyLine, disambig.spouseLine].filter(Boolean).join(' · ');
        return {
          id: `cmd-m-${m.id}`,
          category: 'member',
          targetId: m.id,
          title: m.fullName,
          subtitle: `${lineageMap?.[m.id]?.doiLabel ?? `Đời ${m.generation}`}${
            displayBranch ? ` · ${displayBranch}` : ''
          }${m.birthOrder ? ` · Con thứ ${m.birthOrder}` : ''}${
            m.birthYear ? ` · ${m.birthYear}` : ''
          }`,
          secondarySubtitle: familyLine || disambig.extraLine || undefined,
          badge: m.id,
          score: 100 - i,
        };
      });

    const quickEvents = events.slice(0, 3).map<CommandPaletteItem>((ev, i) => ({
      id: `cmd-e-${ev.id}`,
      category: 'event',
      targetId: ev.id,
      title: ev.title,
      subtitle: `${ev.lunarDate ? `${ev.lunarDate} ÂL` : ev.solarDate || 'Sự kiện dòng họ'}${
        ev.location ? ` · ${ev.location}` : ''
      }`,
      badge: 'Lịch giỗ',
      score: 60 - i,
    }));

    const quickChronicles = chronicles.slice(0, 2).map<CommandPaletteItem>((ch, i) => ({
      id: `cmd-c-${ch.id}`,
      category: 'chronicle',
      targetId: ch.id,
      title: ch.title,
      subtitle: `Biên niên sử · Giai đoạn ${ch.period}`,
      badge: 'Sử tộc',
      score: 40 - i,
    }));

    return [...quickMembers, ...quickEvents, ...quickChronicles].slice(0, limit);
  }

  const parsed = parseSmartSearchQuery(query);
  const memberById = new Map(activeMembers.map((m) => [m.id, m]));
  const familyRelations = buildFamilyRelationIndex(activeMembers, options?.marriages);
  const safeLineageMap = lineageMap ?? {};
  const tokens = qNorm.split(/\s+/).filter(Boolean);
  const results: CommandPaletteItem[] = [];

  for (const m of activeMembers) {
    const res = evaluateMemberSmartMatch(
      m,
      parsed,
      memberById,
      safeLineageMap,
      options?.privatePiiMap?.[m.id] ?? null,
      memberEmailsMap?.[m.id],
      familyRelations
    );
    if (!res.matched) continue;

    const doi = safeLineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;
    const displayBranch = getDisplayBranchLabel(
      m,
      safeLineageMap[m.id],
      hasIdentifiedDinhXuanClan(safeLineageMap)
    );
    const disambig = buildMemberDisambiguationSummary(m, memberById, options?.marriages);
    const secondary = [disambig.familyLine, disambig.spouseLine, disambig.extraLine]
      .filter(Boolean)
      .join(' · ');
    const lifespan = m.birthYear
      ? m.isLiving
        ? `Sinh ${m.birthYear}`
        : `${m.birthYear}–${m.deathYear ?? '?'}`
      : !m.isLiving
        ? 'Đã khuất'
        : '';
    results.push({
      id: `cmd-m-${m.id}`,
      category: 'member',
      targetId: m.id,
      title: m.fullName,
      subtitle: [
        doi,
        displayBranch,
        m.birthOrder ? `Con thứ ${m.birthOrder}` : '',
        lifespan,
      ]
        .filter(Boolean)
        .join(' · '),
      secondarySubtitle: secondary || undefined,
      badge: m.id,
      matchReason: res.matchReason || undefined,
      highlightTerms: res.highlightTerms,
      score: res.score,
    });
  }

  for (const ev of events) {
    const titleNorm = normalizeVietnamese(ev.title);
    const haystack = normalizeVietnamese(
      [ev.title, ev.lunarDate ?? '', ev.solarDate ?? '', ev.location ?? '', ev.description ?? ''].join(
        ' '
      )
    );
    if (!tokens.every((t) => haystack.includes(t))) continue;
    results.push({
      id: `cmd-e-${ev.id}`,
      category: 'event',
      targetId: ev.id,
      title: ev.title,
      subtitle: `${ev.lunarDate ? `${ev.lunarDate} ÂL` : ev.solarDate || 'Sự kiện'}${
        ev.location ? ` · ${ev.location}` : ''
      }`,
      badge: 'Lịch giỗ',
      score: titleNorm.includes(qNorm) ? 72 : 45,
    });
  }

  for (const ch of chronicles) {
    const titleNorm = normalizeVietnamese(ch.title);
    const haystack = normalizeVietnamese(`${ch.title} ${ch.period} ${ch.content}`);
    if (!tokens.every((t) => haystack.includes(t))) continue;
    results.push({
      id: `cmd-c-${ch.id}`,
      category: 'chronicle',
      targetId: ch.id,
      title: ch.title,
      subtitle: `Biên niên sử · ${ch.period}`,
      badge: 'Sử tộc',
      score: titleNorm.includes(qNorm) ? 68 : 40,
    });
  }

  return results
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'vi'))
    .slice(0, limit);
}

// ============================================================================
// 3. Pure-Vector Archival SVG Renderer for High-DPI Pedigree Tree PNG Export
// ============================================================================

function escapeXmlText(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function truncateSvgLabel(s: string, maxChars: number): string {
  if (s.length <= maxChars) return s;
  return `${s.slice(0, Math.max(1, maxChars - 1)).trim()}…`;
}

export type ArchivalPaperSize = 'auto' | 'A4' | 'A3' | 'A2' | 'A1' | 'poster';
export type ArchivalPrintTheme = 'archival' | 'classic_bw';

export interface ArchivalPaperPreset {
  id: ArchivalPaperSize;
  label: string;
  dimensionsLabel: string;
  note: string;
  minWidthPx?: number;
  minHeightPx?: number;
}

export const ARCHIVAL_PAPER_PRESETS: ArchivalPaperPreset[] = [
  {
    id: 'auto',
    label: 'Tự động theo cây',
    dimensionsLabel: 'Vừa khít toàn bộ nhánh',
    note: 'Giữ nguyên tỷ lệ gốc của sơ đồ, tối ưu gửi Zalo hoặc xem máy tính.',
  },
  {
    id: 'A4',
    label: 'Khổ A4 Ngang',
    dimensionsLabel: '297 × 210 mm',
    note: 'Phù hợp in máy in gia đình hoặc lưu hồ sơ chi nhánh nhỏ (3–4 đời).',
    minWidthPx: 1122,
    minHeightPx: 794,
  },
  {
    id: 'A3',
    label: 'Khổ A3 Ngang',
    dimensionsLabel: '420 × 297 mm',
    note: 'Phù hợp in phả đồ gia đình 4–6 đời, chữ rõ nét.',
    minWidthPx: 1587,
    minHeightPx: 1122,
  },
  {
    id: 'A2',
    label: 'Khổ A2 Khung treo',
    dimensionsLabel: '594 × 420 mm',
    note: 'Tối ưu đóng khung treo phòng khách hoặc nhà thờ chi phái.',
    minWidthPx: 2245,
    minHeightPx: 1587,
  },
  {
    id: 'A1',
    label: 'Khổ A1 Nhà thờ họ',
    dimensionsLabel: '841 × 594 mm',
    note: 'Khổ lớn cho đại chi hoặc toàn họ nhiều thế hệ (SVG vector không vỡ nét).',
    minWidthPx: 3178,
    minHeightPx: 2245,
  },
  {
    id: 'poster',
    label: 'Cuộn Phả Đồ Ngang',
    dimensionsLabel: 'Tỷ lệ cuộn toàn họ',
    note: 'Mở rộng biên ngang cho tiệm in bạt/giấy ảnh khổ lớn.',
    minWidthPx: 2400,
    minHeightPx: 1200,
  },
];

export function renderTreeV2LayoutToArchivalSvg(params: {
  layout: TreeV2LayoutResult;
  title: string;
  subtitle: string;
  paperSize?: ArchivalPaperSize;
  theme?: ArchivalPrintTheme;
  showLegend?: boolean;
}): string {
  const {
    layout,
    title,
    subtitle,
    paperSize = 'auto',
    theme = 'archival',
    showLegend = true,
  } = params;
  const isBw = theme === 'classic_bw';
  const preset = ARCHIVAL_PAPER_PRESETS.find((p) => p.id === paperSize);

  const padX = 56;
  const headerH = 104;
  const legendH = showLegend ? 44 : 18;
  const padBottom = 38 + legendH;

  const contentW = Math.max(640, Math.round(layout.width));
  const contentH = Math.max(360, Math.round(layout.height));
  const naturalW = contentW + padX * 2;
  const naturalH = contentH + headerH + padBottom;

  const outW = Math.max(naturalW, preset?.minWidthPx ?? 0);
  const outH = Math.max(naturalH, preset?.minHeightPx ?? 0);
  const offsetX = Math.round((outW - contentW) / 2);
  const offsetY = headerH + Math.round(Math.max(0, outH - naturalH) / 2);

  const bgCanvas = isBw ? '#FFFFFF' : '#F9F7F2';
  const frameStroke = isBw ? '#262626' : '#D8D1C4';
  const titleColor = isBw ? '#111111' : '#064E3B';
  const subColor = isBw ? '#404040' : '#57534E';
  const dividerColor = isBw ? '#D4D4D4' : '#E6E1D6';

  const edgeMarkup = layout.edges
    .map((e) => {
      const stroke = e.isHighlight
        ? isBw
          ? '#111111'
          : '#B45309'
        : isBw
          ? '#737373'
          : '#B9B0A0';
      const width = e.isHighlight ? '2.6' : '1.5';
      return `<path d="${e.pathD}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" />`;
    })
    .join('');

  const nodeMarkup = layout.nodes
    .map((n) => {
      const isHighlight = n.isHighlighted;
      const borderColor = isBw
        ? isHighlight
          ? '#000000'
          : '#404040'
        : isHighlight
          ? '#B45309'
          : n.member.gender === 'male'
            ? '#065F46'
            : '#9A3412';
      const fillColor = isBw
        ? isHighlight
          ? '#F5F5F5'
          : '#FFFFFF'
        : isHighlight
          ? '#FDF7E7'
          : n.member.isLiving
            ? '#FFFFFF'
            : '#F7F4EE';
      const doiColor = isBw ? '#262626' : '#065F46';
      const metaColor = isBw ? '#525252' : '#78716C';
      const doiText = n.lineage?.doiLabel ?? `Đời ${n.member.generation}`;
      const lifespan = n.member.birthYear
        ? n.member.isLiving
          ? `${n.member.birthYear}`
          : `${n.member.birthYear}–${n.member.deathYear ?? '?'}`
        : n.member.isLiving
          ? 'Còn sống'
          : 'Tiên tổ';

      const isCompactCircle = n.primaryW <= 96;
      const initials = n.member.fullName
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((p) => p[0] ?? '')
        .join('')
        .toUpperCase();
      const shortName = n.member.fullName.trim().split(/\s+/).slice(-2).join(' ');
      const nameChars = n.primaryW < 150 ? 18 : 22;

      const primaryCard = isCompactCircle
        ? [
            `<circle cx="${n.primaryX + n.primaryW / 2}" cy="${n.primaryY + 25}" r="21" fill="${fillColor}" stroke="${borderColor}" stroke-width="${
              isHighlight ? '2.6' : '1.8'
            }" />`,
            `<text x="${n.primaryX + n.primaryW / 2}" y="${n.primaryY + 29}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${titleColor}">${escapeXmlText(
              initials || 'ĐX'
            )}</text>`,
            `<text x="${n.primaryX + n.primaryW / 2}" y="${n.primaryY + 61}" text-anchor="middle" font-size="10" font-weight="700" fill="#1C1917">${escapeXmlText(
              truncateSvgLabel(shortName, 13)
            )}</text>`,
            `<text x="${n.primaryX + n.primaryW / 2}" y="${n.primaryY + 74}" text-anchor="middle" font-size="8.5" fill="${metaColor}">${escapeXmlText(
              lifespan
            )}</text>`,
          ].join('')
        : [
            `<rect x="${n.primaryX}" y="${n.primaryY}" width="${n.primaryW}" height="${n.primaryH}" rx="10" fill="${fillColor}" stroke="${borderColor}" stroke-width="${
              isHighlight ? '2.4' : '1.4'
            }" />`,
            `<text x="${n.primaryX + 10}" y="${n.primaryY + 21}" font-size="11.5" font-weight="700" fill="#1C1917">${escapeXmlText(
              truncateSvgLabel(n.member.fullName, nameChars)
            )}</text>`,
            `<text x="${n.primaryX + 10}" y="${n.primaryY + 38}" font-size="10" fill="${doiColor}" font-weight="600">${escapeXmlText(
              `${doiText} · ${lifespan}`
            )}</text>`,
            n.primaryH >= 64
              ? `<text x="${n.primaryX + 10}" y="${n.primaryY + 54}" font-size="9.5" fill="${metaColor}">${escapeXmlText(
                  truncateSvgLabel(n.member.branch, nameChars)
                )}</text>`
              : '',
          ].join('');

      let spouseCard = '';
      if (n.spouse && n.spouseW > 0) {
        const spLifespan = n.spouse.birthYear
          ? n.spouse.isLiving
            ? `${n.spouse.birthYear}`
            : `${n.spouse.birthYear}–${n.spouse.deathYear ?? '?'}`
          : '';
        if (isCompactCircle) {
          const spInitials = n.spouse.fullName
            .trim()
            .split(/\s+/)
            .slice(-2)
            .map((p) => p[0] ?? '')
            .join('')
            .toUpperCase();
          const spShort = n.spouse.fullName.trim().split(/\s+/).slice(-2).join(' ');
          const cy = n.primaryY + 25;
          spouseCard = [
            `<line x1="${n.primaryX + n.primaryW / 2 + 21}" y1="${cy}" x2="${n.spouseX + n.spouseW / 2 - 19}" y2="${cy}" stroke="${
              isBw ? '#737373' : '#B9B0A0'
            }" stroke-width="1.3" stroke-dasharray="3,2" />`,
            `<circle cx="${n.spouseX + n.spouseW / 2}" cy="${cy}" r="19" fill="${
              isBw ? '#FAFAFA' : '#FAF8F4'
            }" stroke="${isBw ? '#737373' : '#C7BFA9'}" stroke-width="1.5" />`,
            `<text x="${n.spouseX + n.spouseW / 2}" y="${cy + 4}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#292524">${escapeXmlText(
              spInitials || 'HP'
            )}</text>`,
            `<text x="${n.spouseX + n.spouseW / 2}" y="${n.spouseY + 59}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#292524">${escapeXmlText(
              truncateSvgLabel(spShort, 12)
            )}</text>`,
            spLifespan
              ? `<text x="${n.spouseX + n.spouseW / 2}" y="${n.spouseY + 71}" text-anchor="middle" font-size="8" fill="${metaColor}">${escapeXmlText(
                  spLifespan
                )}</text>`
              : '',
          ].join('');
        } else {
          const connectorY = n.primaryY + Math.min(n.primaryH, n.spouseH) / 2;
          const spChars = n.spouseW < 135 ? 16 : 20;
          spouseCard = [
            `<line x1="${n.primaryX + n.primaryW}" y1="${connectorY}" x2="${n.spouseX}" y2="${connectorY}" stroke="${
              isBw ? '#737373' : '#B9B0A0'
            }" stroke-width="1.2" stroke-dasharray="3,2" />`,
            `<rect x="${n.spouseX}" y="${n.spouseY}" width="${n.spouseW}" height="${n.spouseH}" rx="9" fill="${
              isBw ? '#FAFAFA' : '#FAF8F4'
            }" stroke="${isBw ? '#737373' : '#C7BFA9'}" stroke-width="1.2" />`,
            `<text x="${n.spouseX + 9}" y="${n.spouseY + 20}" font-size="10.5" font-weight="600" fill="#292524">${escapeXmlText(
              truncateSvgLabel(n.spouse.fullName, spChars)
            )}</text>`,
            `<text x="${n.spouseX + 9}" y="${n.spouseY + 36}" font-size="9.5" fill="${metaColor}">${escapeXmlText(
              `${n.spouse.gender === 'female' ? 'Vợ' : 'Chồng'}${spLifespan ? ` · ${spLifespan}` : ''}`
            )}</text>`,
          ].join('');
        }
      }

      return primaryCard + spouseCard;
    })
    .join('');

  const legendY = outH - 26;
  const legendMarkup = showLegend
    ? [
        `<g transform="translate(${padX}, ${legendY - 12})">`,
        `<rect x="0" y="0" width="12" height="12" rx="3" fill="#FFFFFF" stroke="${isBw ? '#262626' : '#065F46'}" stroke-width="1.5" />`,
        `<text x="18" y="10" font-size="10.5" fill="${subColor}">Nam nội tộc</text>`,
        `<rect x="108" y="0" width="12" height="12" rx="3" fill="#FFFFFF" stroke="${isBw ? '#525252' : '#9A3412'}" stroke-width="1.5" />`,
        `<text x="126" y="10" font-size="10.5" fill="${subColor}">Nữ nội tộc</text>`,
        `<rect x="214" y="0" width="12" height="12" rx="3" fill="${isBw ? '#FAFAFA' : '#FAF8F4'}" stroke="${isBw ? '#737373' : '#C7BFA9'}" stroke-width="1.4" />`,
        `<text x="232" y="10" font-size="10.5" fill="${subColor}">Hôn phối (Dâu/Rể)</text>`,
        `<line x1="358" y1="6" x2="378" y2="6" stroke="${isBw ? '#111111' : '#B45309'}" stroke-width="2.5" />`,
        `<text x="384" y="10" font-size="10.5" fill="${subColor}">Tuyến huyết thống nổi bật</text>`,
        `</g>`,
      ].join('')
    : '';

  const paperTag = preset ? `${preset.label} (${preset.dimensionsLabel})` : 'Phả đồ đa thế hệ';

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${outW} ${outH}">`,
    `<defs><style>`,
    `text { font-family: "Plus Jakarta Sans", "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }`,
    `.archival-serif { font-family: "Newsreader", "Playfair Display", Georgia, "Times New Roman", serif; }`,
    `</style></defs>`,
    `<rect x="0" y="0" width="${outW}" height="${outH}" fill="${bgCanvas}" />`,
    `<rect x="14" y="14" width="${outW - 28}" height="${outH - 28}" rx="12" fill="none" stroke="${frameStroke}" stroke-width="1.6" />`,
    `<rect x="20" y="20" width="${outW - 40}" height="${outH - 40}" rx="8" fill="none" stroke="${dividerColor}" stroke-width="0.9" />`,
    `<text x="${outW / 2}" y="52" text-anchor="middle" class="archival-serif" font-size="23" font-weight="700" fill="${titleColor}">${escapeXmlText(
      title
    )}</text>`,
    `<text x="${outW / 2}" y="76" text-anchor="middle" font-size="12" fill="${subColor}">${escapeXmlText(
      subtitle
    )}</text>`,
    `<line x1="${padX}" y1="${headerH - 12}" x2="${outW - padX}" y2="${headerH - 12}" stroke="${dividerColor}" stroke-width="1" />`,
    `<g transform="translate(${offsetX}, ${offsetY})">${edgeMarkup}${nodeMarkup}</g>`,
    legendMarkup,
    `<text x="${outW - padX}" y="${legendY - 2}" text-anchor="end" font-size="10" fill="${subColor}">${escapeXmlText(
      `Đinh Xuân Tộc Phả · ${paperTag}`
    )}</text>`,
    `</svg>`,
  ].join('');
}

// ============================================================================
// 4. Deterministic Synthetic Clan Generator (500–2,000 Members Scale Testing)
// ============================================================================

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SyntheticClanBundle {
  members: Member[];
  marriages: Marriage[];
  tags: ClanTag[];
  tagAssignments: TagAssignment[];
  albums: Album[];
  media: MediaItem[];
  events: ClanEvent[];
  chronicles: ChronicleChapter[];
}

export function generateSyntheticClanDataset(targetCount = 500, seed = 202604): SyntheticClanBundle {
  const rand = mulberry32(seed);
  const members: Member[] = [];
  const marriages: Marriage[] = [];

  const maleGiven = [
    'Hùng',
    'Minh',
    'Tuấn',
    'Dũng',
    'Quang',
    'Hải',
    'Sơn',
    'Đức',
    'Long',
    'Nam',
    'Khánh',
    'Hoàng',
    'Trung',
    'Thành',
    'Việt',
    'An',
  ];
  const femaleGiven = [
    'Hoa',
    'Lan',
    'Mai',
    'Hương',
    'Thảo',
    'Ngọc',
    'Linh',
    'Trang',
    'Phương',
    'Hạnh',
    'Tâm',
    'Nhung',
    'Yến',
    'Hà',
    'Chi',
    'Vy',
  ];
  const spouseSurnames = ['Nguyễn Thị', 'Trần Thị', 'Lê Thị', 'Phạm Thị', 'Hoàng Thị', 'Võ Thị', 'Phan Thị'];
  const husbandSurnames = ['Nguyễn Văn', 'Trần Văn', 'Lê Đức', 'Phạm Minh', 'Hoàng Quốc'];
  const provinces = ['Nghệ An', 'Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Bình Dương', 'Đồng Nai'];
  const branches = ['Chi Trưởng', 'Chi Hai', 'Chi Ba', 'Chi Tư'];

  const padId = (n: number) => String(n).padStart(4, '0');

  // Root Đời 1 Thủy tổ + Vợ
  const rootId = 'SYN-0001';
  const rootWifeId = 'SYN-0002';
  const startBaseYear = targetCount > 600 ? 1815 : 1850;
  members.push({
    id: rootId,
    fullName: 'Đinh Xuân Khởi Tổ',
    gender: 'male',
    generation: 1,
    branch: 'Chi Trưởng',
    birthYear: startBaseYear,
    deathYear: startBaseYear + 72,
    lunarMemorialDate: '15/03',
    isLiving: false,
    spouseIds: [rootWifeId],
    birthPlace: 'Nam Đàn, Nghệ An',
    hometown: 'Nam Đàn, Nghệ An',
    province: 'Nghệ An',
    burialPlace: 'Nghĩa trang Đồi Tranh, Nam Đàn, Nghệ An | 18.7021, 105.5023',
    isClanMemorial: true,
    visibility: 'public',
    version: 1,
  });
  members.push({
    id: rootWifeId,
    fullName: 'Nguyễn Thị Phúc',
    gender: 'female',
    generation: 1,
    branch: 'Chi Trưởng',
    birthYear: startBaseYear + 4,
    deathYear: startBaseYear + 78,
    lunarMemorialDate: '22/08',
    isLiving: false,
    spouseIds: [rootId],
    birthPlace: 'Nam Đàn, Nghệ An',
    hometown: 'Nam Đàn, Nghệ An',
    province: 'Nghệ An',
    burialPlace: 'Nghĩa trang Đồi Tranh, Nam Đàn, Nghệ An | 18.7021, 105.5025',
    isClanMemorial: true,
    visibility: 'public',
    version: 1,
  });
  marriages.push({
    id: 'SHN-0001',
    husbandId: rootId,
    wifeId: rootWifeId,
    order: 1,
    marriageYear: startBaseYear + 22,
    status: 'widowed',
    visibility: 'public',
  });

  // Queue of parent pairs eligible to spawn children (BFS across generations 2..9)
  interface ParentPair {
    fatherId: string;
    motherId: string;
    generation: number;
    branch: string;
    baseBirthYear: number;
  }

  const queue: ParentPair[] = [
    {
      fatherId: rootId,
      motherId: rootWifeId,
      generation: 1,
      branch: 'Chi Trưởng',
      baseBirthYear: startBaseYear,
    },
  ];

  let nextMemberIdx = 3;
  let nextMarriageIdx = 2;

  while (members.length < targetCount && queue.length > 0) {
    const pair = queue.shift()!;
    const childGen = pair.generation + 1;
    // Root spawns 4 branches; later generations spawn 2-3 children (higher branching for >600)
    const childCount =
      pair.generation === 1
        ? 4
        : targetCount > 600
          ? 2 + Math.floor(rand() * 3)
          : 2 + Math.floor(rand() * 2);

    for (let c = 0; c < childCount && members.length < targetCount; c++) {
      const isMale = pair.generation === 1 ? true : rand() < 0.58;
      const childBranch = pair.generation === 1 ? branches[c % branches.length] : pair.branch;
      const birthYear = Math.min(2024, pair.baseBirthYear + 21 + c * 2 + Math.floor(rand() * 3));
      const isLiving = birthYear >= 1945 || (birthYear >= 1932 && rand() > 0.5);
      const deathYear = isLiving ? undefined : Math.min(2025, birthYear + 58 + Math.floor(rand() * 26));
      const province = provinces[Math.floor(rand() * provinces.length)];
      const given = isMale
        ? maleGiven[Math.floor(rand() * maleGiven.length)]
        : femaleGiven[Math.floor(rand() * femaleGiven.length)];

      const childId = `SYN-${padId(nextMemberIdx++)}`;
      const child: Member = {
        id: childId,
        fullName: isMale ? `Đinh Xuân ${given}` : `Đinh Thị ${given}`,
        gender: isMale ? 'male' : 'female',
        generation: childGen,
        branch: childBranch,
        birthYear,
        deathYear,
        lunarMemorialDate: !isLiving
          ? `${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}/${String(
              1 + Math.floor(rand() * 12)
            ).padStart(2, '0')}`
          : undefined,
        isLiving,
        fatherId: pair.fatherId,
        motherId: pair.motherId,
        spouseIds: [],
        birthOrder: c + 1,
        birthPlace: 'Nghệ An',
        hometown: 'Nam Đàn, Nghệ An',
        province,
        burialPlace: !isLiving ? `Nghĩa trang ${province}` : undefined,
        isClanMemorial: !isLiving && childGen <= 3,
        visibility: 'public',
        version: 1,
      };
      members.push(child);

      // Pair child with a spouse if adult (born <= 2003) and budget remains
      if (birthYear <= 2003 && members.length < targetCount) {
        const spouseId = `SYN-${padId(nextMemberIdx++)}`;
        const spouseBirth = Math.min(2005, birthYear + (isMale ? 2 : -2));
        const spouseLiving = spouseBirth >= 1945 || (spouseBirth >= 1935 && rand() > 0.45);
        const spouseDeath = spouseLiving
          ? undefined
          : Math.min(2025, spouseBirth + 62 + Math.floor(rand() * 22));
        const spGiven = isMale
          ? femaleGiven[Math.floor(rand() * femaleGiven.length)]
          : maleGiven[Math.floor(rand() * maleGiven.length)];
        const spPrefix = isMale
          ? spouseSurnames[Math.floor(rand() * spouseSurnames.length)]
          : husbandSurnames[Math.floor(rand() * husbandSurnames.length)];

        child.spouseIds.push(spouseId);

        const spouse: Member = {
          id: spouseId,
          fullName: `${spPrefix} ${spGiven}`,
          gender: isMale ? 'female' : 'male',
          generation: childGen,
          branch: childBranch,
          birthYear: spouseBirth,
          deathYear: spouseDeath,
          isLiving: spouseLiving,
          spouseIds: [childId],
          province,
          visibility: 'public',
          version: 1,
        };
        members.push(spouse);

        const mrStatus: Marriage['status'] =
          !isLiving || !spouseLiving
            ? 'widowed'
            : rand() < 0.04
              ? 'divorced'
              : 'married';

        marriages.push({
          id: `SHN-${padId(nextMarriageIdx++)}`,
          husbandId: isMale ? childId : spouseId,
          wifeId: isMale ? spouseId : childId,
          order: 1,
          marriageYear: Math.min(2025, birthYear + 22),
          status: mrStatus,
          visibility: 'public',
        });

        if (childGen <= 9 && birthYear <= 2000) {
          queue.push({
            fatherId: isMale ? childId : spouseId,
            motherId: isMale ? spouseId : childId,
            generation: childGen,
            branch: childBranch,
            baseBirthYear: birthYear,
          });
        }
      }
    }
  }

  const tags: ClanTag[] = [
    {
      id: 'STAG-01',
      name: 'Hội đồng Gia tộc',
      category: 'NHOM',
      color: '#065F46',
      inheritance: 'hau_due_sp',
      autoAssign: false,
      order: 1,
      visibility: 'public',
    },
    {
      id: 'STAG-02',
      name: 'Quỹ Khuyến học',
      category: 'NHOM',
      color: '#92400E',
      inheritance: 'khong',
      autoAssign: false,
      order: 2,
      visibility: 'public',
    },
  ];

  const tagAssignments: TagAssignment[] = [
    {
      id: 'SGT-001',
      tagId: 'STAG-01',
      memberId: members[2]?.id ?? rootId,
      exclude: false,
      visibility: 'public',
    },
  ];
  if (members[10]) {
    tagAssignments.push({
      id: 'SGT-002',
      tagId: 'STAG-01',
      memberId: members[10].id,
      exclude: true,
      visibility: 'public',
    });
  }

  const albums: Album[] = [
    {
      id: 'SALB-01',
      title: 'Tư liệu Dòng họ Kiểm thử',
      description: 'Album mẫu kiểm thử tải lớn',
      visibility: 'public',
    },
  ];

  const media: MediaItem[] = [
    {
      id: 'SMED-01',
      albumId: 'SALB-01',
      memberId: rootId,
      taggedMemberIds: [rootId, rootWifeId],
      title: 'Bức họa Tổ đường Đinh Xuân',
      mediaType: 'image',
      url: '/images/clan-hero.png',
      yearTaken: 2026,
      order: 1,
      visibility: 'public',
    },
  ];

  const events: ClanEvent[] = [
    {
      id: 'SEV-01',
      title: 'Giỗ Thủy tổ Đinh Xuân Khởi Tổ',
      category: 'CLAN_MEMORIAL',
      calendarType: 'lunar',
      lunarDate: '15/03',
      month: 3,
      day: 15,
      location: 'Nhà thờ Tổ Nam Đàn',
      relatedMemberId: rootId,
      visibility: 'public',
    },
  ];

  const chronicles: ChronicleChapter[] = [
    {
      id: 'SCHR-01',
      title: 'Chương I — Khai cơ lập ấp',
      period: '1855 – 1928',
      order: 1,
      content: 'Thủy tổ Đinh Xuân khai phá lập ấp tại Nam Đàn, Nghệ An.',
      visibility: 'public',
    },
    {
      id: 'SCHR-02',
      title: 'Chương II — Mở mang bốn chi phái',
      period: '1930 – 1975',
      order: 2,
      content: 'Bốn chi phái lớn mạnh, con cháu học hành thành đạt khắp ba miền.',
      visibility: 'public',
    },
  ];

  return {
    members,
    marriages,
    tags,
    tagAssignments,
    albums,
    media,
    events,
    chronicles,
  };
}

// ============================================================================
// 5. Real Quantitative Performance Benchmark Suite (Zero Fake Telemetry!)
// ============================================================================

export interface PerformanceBenchmarkMetric {
  id: string;
  label: string;
  durationMs: number;
  budgetMs: number;
  passed: boolean;
  detail: string;
}

export interface PerformanceBenchmarkReport {
  memberCount: number;
  marriageCount: number;
  totalMs: number;
  passedCount: number;
  totalChecks: number;
  metrics: PerformanceBenchmarkMetric[];
  executedAt: string;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function runPerformanceBenchmarkSuite(
  bundle: SyntheticClanBundle
): PerformanceBenchmarkReport {
  const metrics: PerformanceBenchmarkMetric[] = [];
  const activeMembers = bundle.members.filter((m) => !m.isDeleted);

  // 1. Lineage & 2-axis Tag Inheritance
  const t1Start = nowMs();
  const lineageMap = computeLineageAndTagsMap(
    activeMembers,
    bundle.marriages,
    bundle.tags,
    bundle.tagAssignments
  );
  const t1Ms = Number((nowMs() - t1Start).toFixed(2));
  const lineageCount = Object.keys(lineageMap).length;
  metrics.push({
    id: 'lineage',
    label: 'Tính Đời Nội/Ngoại & Kế thừa Thẻ 2 trục',
    durationMs: t1Ms,
    budgetMs: 180,
    passed: t1Ms <= 180 && lineageCount === activeMembers.length,
    detail: `Định danh ${lineageCount}/${activeMembers.length} hồ sơ`,
  });

  // 2. Smart Search & Multi-layer Directory Filter
  const effectiveTagMap = buildEffectiveTagMap(
    activeMembers,
    bundle.tags,
    bundle.tagAssignments,
    bundle.marriages
  );
  const t2Start = nowMs();
  const dirResult = evaluateDirectoryFilters(
    activeMembers,
    {
      search: 'Dinh Xuan Minh',
      subTab: 'all',
      includeInLaws: true,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
      drillGenerationKey: null,
      drillStatus: 'all',
    },
    lineageMap,
    new Set(),
    bundle.tags,
    effectiveTagMap
  );
  const t2Ms = Number((nowMs() - t2Start).toFixed(2));
  metrics.push({
    id: 'directory',
    label: 'Tìm kiếm không dấu & Lọc Danh bạ đa tầng',
    durationMs: t2Ms,
    budgetMs: 90,
    passed: t2Ms <= 90,
    detail: `Khớp ${dirResult.finalMembers.length} hồ sơ từ ${activeMembers.length} bản ghi`,
  });

  // 3. Tidy Tree V2 Multi-Generation Layout
  const rootId = activeMembers[0]?.id ?? '';
  const t3Start = nowMs();
  const treeLayout = computeTreeV2Layout({
    members: activeMembers,
    marriages: bundle.marriages,
    lineageMap,
    rootId,
    orientation: 'vertical',
    maxDepth: 5,
    showSpouses: true,
    patrilinealOnly: false,
    compact: false,
  });
  const t3Ms = Number((nowMs() - t3Start).toFixed(2));
  metrics.push({
    id: 'treeV2',
    label: 'Bố cục Cây đa thế hệ Tidy Tree V2',
    durationMs: t3Ms,
    budgetMs: 180,
    passed: t3Ms <= 180 && treeLayout.totalNodes > 0,
    detail: `Vẽ ${treeLayout.totalNodes} nút (${treeLayout.maxRenderedDepth + 1} thế hệ)`,
  });

  // 4. Kinship V6 6-Tier Nghệ An Algorithm (sample 10 pairs across deep generations)
  const samplePairs: Array<[string, string]> = [];
  if (activeMembers.length >= 20) {
    for (let i = 0; i < 10; i++) {
      const a = activeMembers[Math.min(activeMembers.length - 1, 5 + i * 7)];
      const b = activeMembers[Math.min(activeMembers.length - 1, activeMembers.length - 1 - i * 5)];
      if (a && b && a.id !== b.id) samplePairs.push([a.id, b.id]);
    }
  } else if (activeMembers.length >= 2) {
    samplePairs.push([activeMembers[0].id, activeMembers[activeMembers.length - 1].id]);
  }
  const t4Start = nowMs();
  let kinshipOk = 0;
  for (const [aId, bId] of samplePairs) {
    const res = analyzeKinshipV6(aId, bId, activeMembers, bundle.marriages);
    if (res && res.aCallsB && res.bCallsA) kinshipOk++;
  }
  const t4Ms = Number((nowMs() - t4Start).toFixed(2));
  metrics.push({
    id: 'kinship',
    label: `Xưng hô 6 lớp Nghệ An (${samplePairs.length} cặp sâu)`,
    durationMs: t4Ms,
    budgetMs: 120,
    passed: t4Ms <= 120 && kinshipOk === samplePairs.length,
    detail: `Giải đúng ${kinshipOk}/${samplePairs.length} cặp liên thế hệ`,
  });

  // 5. Patrilineal Partition (Invariant #14)
  const t5Start = nowMs();
  const partition = computePatrilinealBranches(activeMembers, bundle.marriages, lineageMap);
  const t5Ms = Number((nowMs() - t5Start).toFixed(2));
  metrics.push({
    id: 'patrilineal',
    label: 'Phân nhánh Phụ hệ chuẩn Bất biến #14',
    durationMs: t5Ms,
    budgetMs: 120,
    passed: t5Ms <= 120 && partition.invariantPassed,
    detail: `Khớp ${partition.accountedTotal}/${partition.totalActive} (${partition.buckets.length} nhánh)`,
  });

  // 6. 7-Point Production Health Check
  const t6Start = nowMs();
  const health = runGenealogyHealthCheck({
    members: bundle.members,
    marriages: bundle.marriages,
    tags: bundle.tags,
    tagAssignments: bundle.tagAssignments,
    albums: bundle.albums,
    media: bundle.media,
    events: bundle.events,
    chronicles: bundle.chronicles,
    lineageMap,
  });
  const t6Ms = Number((nowMs() - t6Start).toFixed(2));
  metrics.push({
    id: 'health',
    label: 'Kiểm tra Toàn vẹn Phả hệ 7 Hạng mục',
    durationMs: t6Ms,
    budgetMs: 150,
    passed: t6Ms <= 150 && health.passCount === health.totalCount,
    detail: `${health.passCount}/${health.totalCount} PASS`,
  });

  // 7. GEDCOM 5.5.1 Export + Parse Round-trip
  const t7Start = nowMs();
  const gedText = exportGenealogyToGedcom(activeMembers, bundle.marriages, 'Benchmark Clan');
  const parsedGed = parseGedcomToBundle(gedText);
  const t7Ms = Number((nowMs() - t7Start).toFixed(2));
  metrics.push({
    id: 'gedcom',
    label: 'Xuất & Nhập đối soát GEDCOM 5.5.1',
    durationMs: t7Ms,
    budgetMs: 250,
    passed: t7Ms <= 250 && parsedGed.members.length === activeMembers.length,
    detail: `Đọc lại ${parsedGed.members.length}/${activeMembers.length} INDI`,
  });

  const totalMs = Number(metrics.reduce((sum, m) => sum + m.durationMs, 0).toFixed(2));
  const passedCount = metrics.filter((m) => m.passed).length;

  return {
    memberCount: activeMembers.length,
    marriageCount: bundle.marriages.length,
    totalMs,
    passedCount,
    totalChecks: metrics.length,
    metrics,
    executedAt: new Date().toISOString(),
  };
}
