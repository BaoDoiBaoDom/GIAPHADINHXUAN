import type { ClanEvent, LineageInfo, Marriage, Member } from '../types/genealogy';
import { getActiveMembers, getLongevityTierInfo } from './genealogy';
import { nextLunarOccurrence } from './lunar';

export type AlertScope = 'all' | 'five_gen';
export type AlertKind = 'memorial' | 'birthday' | 'event' | 'longevity' | 'missing';

export interface AlertItem {
  id: string;
  kind: AlertKind;
  title: string;
  subtitle: string;
  badge: string;
  urgency: number; // smaller = higher priority / sooner
  memberId?: string;
  eventId?: string;
  missingFields?: string[];
}

export interface AlertsBundle {
  fresh: AlertItem[];
  upcoming: AlertItem[];
  missing: AlertItem[];
  unreadCount: number;
  scopeMemberCount: number;
}

/**
 * Computes the 5-generation neighborhood IDs around an anchor member
 * (up to 2 generations up, 2 generations down, plus spouses & siblings).
 */
export function computeFiveGenScopeIds(
  members: Member[],
  marriages: Marriage[],
  anchorMemberId?: string
): Set<string> {
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  const result = new Set<string>();
  if (!anchorMemberId || !byId.has(anchorMemberId)) {
    return result;
  }

  // Build adjacency graph (parents, children, spouses)
  const adj = new Map<string, Set<string>>();
  const link = (a?: string, b?: string) => {
    if (!a || !b || !byId.has(a) || !byId.has(b) || a === b) return;
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };

  for (const m of active) {
    link(m.id, m.fatherId);
    link(m.id, m.motherId);
    for (const sp of m.spouseIds ?? []) {
      link(m.id, sp);
    }
  }
  for (const mr of marriages) {
    link(mr.husbandId, mr.wifeId);
  }

  const anchor = byId.get(anchorMemberId)!;
  const anchorGen = anchor.generation;

  // BFS up to 4 hops while keeping members within ±2 generations (5 generations total)
  const queue: Array<{ id: string; depth: number }> = [{ id: anchorMemberId, depth: 0 }];
  const visited = new Set<string>([anchorMemberId]);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const node = byId.get(curr.id);
    if (!node) continue;
    if (Math.abs(node.generation - anchorGen) <= 2) {
      result.add(curr.id);
    }
    if (curr.depth >= 4) continue;
    const neighbors = adj.get(curr.id);
    if (!neighbors) continue;
    for (const nextId of neighbors) {
      if (visited.has(nextId)) continue;
      const nextNode = byId.get(nextId);
      if (!nextNode) continue;
      if (Math.abs(nextNode.generation - anchorGen) <= 2) {
        visited.add(nextId);
        queue.push({ id: nextId, depth: curr.depth + 1 });
      }
    }
  }

  return result;
}

/**
 * Estimates days until a recurring month/day date relative to a reference date.
 */
export function daysUntilMonthDay(
  month: number,
  day: number,
  referenceDate: Date = new Date()
): number {
  const safeMonth = Math.min(12, Math.max(1, Math.round(month || 1)));
  const safeDay = Math.min(31, Math.max(1, Math.round(day || 1)));
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  let target = new Date(ref.getFullYear(), safeMonth - 1, safeDay);
  if (target.getTime() < ref.getTime()) {
    target = new Date(ref.getFullYear() + 1, safeMonth - 1, safeDay);
  }
  return Math.round((target.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
}

function parseDayMonth(raw?: string): { day: number; month: number } | null {
  if (!raw) return null;
  const m = raw.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  return { day, month };
}

export function formatLunarShort(raw?: string, isLeap?: boolean): string {
  if (!raw) return '';
  const clean = raw.trim();
  const hasSuffix = /ÂL|AL/i.test(clean);
  const base = hasSuffix ? clean : `${clean} ÂL`;
  return isLeap && !/nhuận/i.test(base) ? `${base} (nhuận)` : base;
}

/**
 * Builds the 3-tab Alert Drawer dataset (Mới, Sắp tới & Mừng thọ, Cần bổ sung dữ liệu)
 * matching legacy Drawer_Alerts.html semantics cleanly.
 */
export function buildAlertsBundle(params: {
  members: Member[];
  marriages: Marriage[];
  events: ClanEvent[];
  lineageMap?: Record<string, LineageInfo>;
  isolatedIds?: Set<string>;
  myMemberId?: string;
  scope?: AlertScope;
  seenIds?: Set<string>;
  referenceDate?: Date;
}): AlertsBundle {
  const {
    members,
    marriages,
    events,
    lineageMap = {},
    isolatedIds = new Set<string>(),
    myMemberId,
    scope = 'all',
    seenIds = new Set<string>(),
    referenceDate = new Date(),
  } = params;

  const active = getActiveMembers(members);
  const scopeIds =
    scope === 'five_gen' && myMemberId
      ? computeFiveGenScopeIds(active, marriages, myMemberId)
      : null;

  const inScopeMember = (memberId?: string): boolean => {
    if (!scopeIds || scopeIds.size === 0) return true;
    if (!memberId) return true; // Clan-wide events always visible
    return scopeIds.has(memberId);
  };

  const scopedMembers = scopeIds && scopeIds.size > 0
    ? active.filter((m) => scopeIds.has(m.id))
    : active;

  const upcoming: AlertItem[] = [];
  const seenEventMemberIds = new Set<string>();

  // 1. Clan events & memorials from SuKien
  for (const ev of events) {
    if (!inScopeMember(ev.relatedMemberId)) continue;
    if (ev.relatedMemberId) seenEventMemberIds.add(ev.relatedMemberId);

    const isLunarEvent = ev.calendarType === 'lunar' || (ev.calendarType !== 'solar' && Boolean(ev.lunarDate));
    let days: number;
    let dateLabel: string;
    let solarEquivalent = '';

    if (isLunarEvent) {
      const parsed = parseDayMonth(ev.lunarDate) ?? { day: ev.day, month: ev.month };
      const occ = nextLunarOccurrence(
        parsed.day,
        parsed.month,
        Boolean(ev.isLunarLeap),
        referenceDate
      );
      days = occ ? occ.daysUntil : daysUntilMonthDay(parsed.month, parsed.day, referenceDate);
      dateLabel = ev.lunarDate
        ? formatLunarShort(ev.lunarDate, ev.isLunarLeap)
        : formatLunarShort(
            `${String(parsed.day).padStart(2, '0')}/${String(parsed.month).padStart(2, '0')}`,
            ev.isLunarLeap
          );
      if (occ) {
        solarEquivalent = `DL ${occ.solarFormatted}`;
      }
    } else {
      const parsed = parseDayMonth(ev.solarDate) ?? { day: ev.day, month: ev.month };
      days = daysUntilMonthDay(parsed.month, parsed.day, referenceDate);
      dateLabel = `${String(parsed.day).padStart(2, '0')}/${String(parsed.month).padStart(2, '0')} DL`;
    }

    const kind: AlertKind =
      ev.category === 'CLAN_MEMORIAL' || ev.category === 'MEMORIAL'
        ? 'memorial'
        : ev.category === 'BIRTHDAY'
          ? 'longevity'
          : 'event';

    upcoming.push({
      id: `EV_${ev.id}`,
      kind,
      title: ev.title,
      subtitle: [dateLabel, solarEquivalent, ev.location].filter(Boolean).join(' · '),
      badge:
        days === 0
          ? 'Hôm nay'
          : days <= 30
            ? `Còn ${days} ngày`
            : dateLabel,
      urgency: days,
      memberId: ev.relatedMemberId,
      eventId: ev.id,
    });
  }

  // 2. Auto-surfaced memorials from deceased members with lunarMemorialDate
  for (const m of scopedMembers) {
    if (m.isLiving || !m.lunarMemorialDate || seenEventMemberIds.has(m.id)) continue;
    const dm = parseDayMonth(m.lunarMemorialDate);
    if (!dm) continue;
    const occ = nextLunarOccurrence(
      dm.day,
      dm.month,
      Boolean(m.isLunarLeapDeath),
      referenceDate
    );
    const days = occ ? occ.daysUntil : daysUntilMonthDay(dm.month, dm.day, referenceDate);
    const doiLabel = lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;
    const lunarLabel = formatLunarShort(m.lunarMemorialDate, m.isLunarLeapDeath);
    const solarEquivalent = occ ? `DL ${occ.solarFormatted}` : '';
    upcoming.push({
      id: `MEM_${m.id}`,
      kind: 'memorial',
      title: m.isClanMemorial ? `Giỗ dòng họ: ${m.fullName}` : `Ngày giỗ ${m.fullName}`,
      subtitle: [lunarLabel, solarEquivalent, doiLabel, m.burialPlace]
        .filter(Boolean)
        .join(' · '),
      badge:
        days === 0
          ? 'Hôm nay'
          : days <= 30
            ? `Còn ${days} ngày`
            : lunarLabel,
      urgency: m.isClanMemorial ? Math.max(0, days - 1) : days,
      memberId: m.id,
    });
  }

  // 2b. GAS-inherited: Upcoming birthdays within 30 days for living members in scope
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  const currentYear = referenceDate.getFullYear();
  for (const m of scopedMembers) {
    if (!m.isLiving || !m.birthDate) continue;
    const dm = parseDayMonth(m.birthDate);
    if (!dm) continue;
    const days = daysUntilMonthDay(dm.month, dm.day, referenceDate);
    if (days > 30) continue;
    const hasPassedThisYear = refMonth > dm.month || (refMonth === dm.month && refDay > dm.day);
    const targetYear = hasPassedThisYear ? currentYear + 1 : currentYear;
    const turningAge = m.birthYear ? targetYear - m.birthYear : undefined;
    const doiLabel = lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;
    const solarStr = `${String(dm.day).padStart(2, '0')}/${String(dm.month).padStart(2, '0')} DL`;
    upcoming.push({
      id: `BDAY_${m.id}_${targetYear}`,
      kind: 'birthday',
      title: `Sinh nhật ${m.fullName}`,
      subtitle: [
        solarStr,
        turningAge && turningAge > 0 && turningAge <= 130 ? `Tròn ${turningAge} tuổi` : '',
        doiLabel,
        m.branch,
      ]
        .filter(Boolean)
        .join(' · '),
      badge: days === 0 ? 'Hôm nay' : `Còn ${days} ngày`,
      urgency: days,
      memberId: m.id,
    });
  }

  // 3. Traditional Vietnamese Longevity celebrations (Mừng thọ >= 60 tuổi: Thọ, Thượng thọ, Đại thọ, Thượng thượng thọ, Bách tuế)
  for (const m of scopedMembers) {
    if (!m.isLiving || !m.birthYear) continue;
    const age = currentYear - m.birthYear;
    if (age < 60 || age > 130) continue;
    const tier = getLongevityTierInfo(age);
    if (!tier) continue;
    const isMajorMilestone = age % 5 === 0 || age >= 90;
    // Surface 60–69 elders on 5-year milestones (60, 65) and all 70+ elders in Sắp tới
    if (age < 70 && !isMajorMilestone) continue;
    const doiLabel = lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;
    upcoming.push({
      id: `LONG_${m.id}_${currentYear}`,
      kind: 'longevity',
      title: `Mừng ${tier.title} (${age} tuổi) — ${m.fullName}`,
      subtitle: [`Sinh năm ${m.birthYear}`, tier.title, doiLabel, m.branch]
        .filter(Boolean)
        .join(' · '),
      badge: `${tier.title} · ${age}`,
      urgency: age >= 90 ? 12 : isMajorMilestone ? 20 : 55,
      memberId: m.id,
    });
  }

  upcoming.sort((a, b) => a.urgency - b.urgency || a.title.localeCompare(b.title, 'vi'));

  // 4. Tab 3: Missing / incomplete data alerts (does NOT increment unread bell)
  const missing: AlertItem[] = [];
  for (const m of scopedMembers) {
    const gaps: string[] = [];
    if (!m.birthYear && !m.birthDate) gaps.push('Năm sinh');
    if (!m.isLiving && !m.lunarMemorialDate && !m.deathDateSolar) gaps.push('Ngày giỗ');
    if (!m.isLiving && !m.burialPlace) gaps.push('Nơi an táng');
    if (isolatedIds.has(m.id)) gaps.push('Chưa gắn quan hệ');

    if (gaps.length > 0) {
      const doiLabel = lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;
      missing.push({
        id: `MISS_${m.id}`,
        kind: 'missing',
        title: m.fullName,
        subtitle: `${doiLabel} · ${m.branch || 'Chưa rõ chi'}`,
        badge: `Thiếu ${gaps.length} mục`,
        urgency: 100 - gaps.length,
        memberId: m.id,
        missingFields: gaps,
      });
    }
  }
  missing.sort(
    (a, b) =>
      (b.missingFields?.length ?? 0) - (a.missingFields?.length ?? 0) ||
      a.title.localeCompare(b.title, 'vi')
  );

  // 5. Tab 1: Fresh & Unread — tinh lọc để tránh thông báo thừa, rối
  // Chỉ bật chuông cho: Giỗ & Sự kiện <= 30 ngày, Sinh nhật <= 14 ngày, Mừng thọ mốc chẵn 5 năm (60/65/70/75/80/85) & >= 90 tuổi
  const freshCandidates = upcoming.filter((item) => {
    if (item.kind === 'memorial' || item.kind === 'event') {
      return item.urgency <= 30;
    }
    if (item.kind === 'birthday') {
      return item.urgency <= 14;
    }
    if (item.kind === 'longevity') {
      return item.urgency <= 20;
    }
    return false;
  });
  const fresh = freshCandidates.filter((item) => !seenIds.has(item.id));

  return {
    fresh,
    upcoming,
    missing,
    unreadCount: fresh.length,
    scopeMemberCount: scopedMembers.length,
  };
}
