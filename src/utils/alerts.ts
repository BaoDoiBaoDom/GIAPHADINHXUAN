import type { ClanEvent, LineageInfo, Marriage, Member } from '../types/genealogy';
import { getActiveMembers, getLongevityTierInfo } from './genealogy';
import { getDisplayBranchLabel, getMemberBirthYear, hasIdentifiedDinhXuanClan } from './lineage';
import { nextLunarOccurrence } from './lunar';
import { unpackBirthDateSolarAndLunar } from './memberFormTools';
import {
  classifyAllMembersKinship,
  getStatutoryLongevityMilestone,
  matchesKinshipScope,
} from './statsAnalytics';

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
 * purely from parent-child & marriage graph topology (relative offsets -2..+2),
 * completely independent of raw `m.generation` numbers (which are often 0/1/default
 * for married-in spouses Dâu/Rể, Mothers, Grandmothers, and external profiles).
 *
 * Included scope:
 * - Self (0), Father & Mother (-1), Paternal & Maternal Grandparents (-2)
 *   (including fallback to a parent's active spouse when only fatherId/motherId is filled)
 * - Descendants of those ancestors down to offset +2 (Siblings, Uncles/Aunts, Cousins, Children, Grandchildren)
 * - Anchor's active spouse(s) (0), Parents-in-law (-1) & their children/grandchildren, Grandparents-in-law (-2)
 * - All active spouses (Dâu / Rể) of everyone in the 5-generation neighborhood
 */
export function computeFiveGenScopeIds(
  members: Member[],
  marriages: Marriage[],
  anchorMemberId?: string
): Set<string> {
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  const scope = new Set<string>();
  if (!anchorMemberId || !byId.has(anchorMemberId)) {
    return scope;
  }

  // 1. Build children map from fatherId & motherId
  const childrenMap = new Map<string, string[]>();
  const addChild = (parentId: string | undefined, childId: string) => {
    if (!parentId || !byId.has(parentId)) return;
    const list = childrenMap.get(parentId) ?? [];
    if (!list.includes(childId)) list.push(childId);
    childrenMap.set(parentId, list);
  };
  for (const m of active) {
    addChild(m.fatherId, m.id);
    addChild(m.motherId, m.id);
  }

  // 2. Build active spouse map (excluding explicitly divorced marriages; biological parents
  //    remain directly linked via fatherId/motherId even if divorced)
  const divorcedPairs = new Set<string>();
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const activeSpouseMap = new Map<string, Set<string>>();
  const addActiveSpouse = (a?: string, b?: string) => {
    if (!a || !b || a === b || !byId.has(a) || !byId.has(b)) return;
    if (divorcedPairs.has(pairKey(a, b))) return;
    if (!activeSpouseMap.has(a)) activeSpouseMap.set(a, new Set());
    if (!activeSpouseMap.has(b)) activeSpouseMap.set(b, new Set());
    activeSpouseMap.get(a)!.add(b);
    activeSpouseMap.get(b)!.add(a);
  };

  for (const mr of marriages) {
    if (mr.status === 'divorced' && mr.husbandId && mr.wifeId) {
      divorcedPairs.add(pairKey(mr.husbandId, mr.wifeId));
    }
  }
  for (const mr of marriages) {
    if (mr.status !== 'divorced') {
      addActiveSpouse(mr.husbandId, mr.wifeId);
    }
  }
  for (const m of active) {
    for (const sid of m.spouseIds ?? []) {
      addActiveSpouse(m.id, sid);
    }
  }

  // 3. Walk UP up to 2 generations from anchor (offset 0 -> -1 -> -2)
  const ancestorSeeds = new Map<string, number>(); // memberId -> offset (-2..0)
  const upQueue: Array<{ id: string; offset: number }> = [{ id: anchorMemberId, offset: 0 }];
  ancestorSeeds.set(anchorMemberId, 0);

  const enqueueAncestor = (id: string | undefined, offset: number) => {
    if (!id || !byId.has(id)) return;
    const prev = ancestorSeeds.get(id);
    if (prev === undefined || offset > prev) {
      ancestorSeeds.set(id, offset);
      upQueue.push({ id, offset });
    }
  };

  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    if (cur.offset <= -2) continue;
    const m = byId.get(cur.id);
    if (!m) continue;

    const nextOffset = cur.offset - 1;
    const validFather = m.fatherId && byId.has(m.fatherId) ? m.fatherId : undefined;
    const validMother = m.motherId && byId.has(m.motherId) ? m.motherId : undefined;

    enqueueAncestor(validFather, nextOffset);
    enqueueAncestor(validMother, nextOffset);

    // Fallback when a sheet record only fills fatherId (or only motherId):
    // if that single recorded parent has an active spouse, include that spouse at the same
    // parent level so Mother / Grandmother (and Maternal Grandparents) are never missed.
    if (validFather && !validMother) {
      const spList = [...(activeSpouseMap.get(validFather) ?? [])];
      if (spList.length === 1) {
        enqueueAncestor(spList[0], nextOffset);
      }
    } else if (validMother && !validFather) {
      const spList = [...(activeSpouseMap.get(validMother) ?? [])];
      if (spList.length === 1) {
        enqueueAncestor(spList[0], nextOffset);
      }
    }
  }

  // 4. Walk DOWN from every blood ancestor seed while offset <= +2
  const downVisited = new Map<string, number>();
  const downQueue: Array<{ id: string; offset: number }> = [];
  const seedDown = (id: string, offset: number) => {
    const prev = downVisited.get(id);
    if (prev === undefined || offset < prev) {
      downVisited.set(id, offset);
      scope.add(id);
      downQueue.push({ id, offset });
    }
  };

  for (const [id, offset] of ancestorSeeds.entries()) {
    seedDown(id, offset);
  }

  // 5. Include anchor's direct active spouse(s) (0), their parents (-1, plus siblings/nieces),
  //    and their grandparents (-2) directly (without exploding distant spouse-cousin branches)
  for (const spId of activeSpouseMap.get(anchorMemberId) ?? []) {
    seedDown(spId, 0);
    const sp = byId.get(spId);
    if (!sp) continue;

    const inLawParents: string[] = [];
    const spFather = sp.fatherId && byId.has(sp.fatherId) ? sp.fatherId : undefined;
    const spMother = sp.motherId && byId.has(sp.motherId) ? sp.motherId : undefined;
    if (spFather) inLawParents.push(spFather);
    if (spMother) inLawParents.push(spMother);
    if (spFather && !spMother) {
      const spList = [...(activeSpouseMap.get(spFather) ?? [])];
      if (spList.length === 1) inLawParents.push(spList[0]);
    } else if (spMother && !spFather) {
      const spList = [...(activeSpouseMap.get(spMother) ?? [])];
      if (spList.length === 1) inLawParents.push(spList[0]);
    }

    for (const pid of inLawParents) {
      scope.add(pid);
      // Include spouse's siblings (0) & their children (+1)
      for (const sibId of childrenMap.get(pid) ?? []) {
        scope.add(sibId);
        for (const nibId of childrenMap.get(sibId) ?? []) {
          scope.add(nibId);
        }
      }
      // Include grandparents-in-law (-2) directly
      const p = byId.get(pid);
      if (p) {
        if (p.fatherId && byId.has(p.fatherId)) scope.add(p.fatherId);
        if (p.motherId && byId.has(p.motherId)) scope.add(p.motherId);
      }
    }
  }

  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    if (cur.offset >= 2) continue;
    const kids = childrenMap.get(cur.id) ?? [];
    for (const kidId of kids) {
      seedDown(kidId, cur.offset + 1);
    }
  }

  // 6. Include ALL active spouses (Dâu / Rể) of everyone in the 5-generation neighborhood
  const snapshot = [...scope];
  for (const id of snapshot) {
    for (const spId of activeSpouseMap.get(id) ?? []) {
      scope.add(spId);
    }
  }

  return scope;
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

  const hasDxClan = hasIdentifiedDinhXuanClan(lineageMap);
  const kinshipMap = classifyAllMembersKinship(active, marriages, lineageMap);
  // Khi ở chế độ Toàn dòng họ (scope === 'all'), tự động loại trừ ngoại tộc xa (anh/chị/em bên thông gia)
  // và hồ sơ độc lập khỏi thông báo Giỗ / Sinh nhật / Mừng thọ để tránh gây rối & nhầm lẫn.
  const alertEligibleMembers =
    scope === 'all' && hasDxClan
      ? scopedMembers.filter((m) =>
          matchesKinshipScope(kinshipMap[m.id]?.role ?? 'blood', 'clan_plus_close_ext')
        )
      : scopedMembers;

  // 2. Auto-surfaced memorials from deceased members with lunarMemorialDate
  for (const m of alertEligibleMembers) {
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
    const kInfo = kinshipMap[m.id];
    const doiLabel = kInfo?.safeDoiLabel ?? lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;
    const roleHint = kInfo && kInfo.role !== 'blood' ? kInfo.badgeLabel : '';
    const lunarLabel = formatLunarShort(m.lunarMemorialDate, m.isLunarLeapDeath);
    const solarEquivalent = occ ? `DL ${occ.solarFormatted}` : '';
    upcoming.push({
      id: `MEM_${m.id}`,
      kind: 'memorial',
      title: m.isClanMemorial ? `Giỗ dòng họ: ${m.fullName}` : `Ngày giỗ ${m.fullName}`,
      subtitle: [lunarLabel, solarEquivalent, roleHint, doiLabel, m.burialPlace]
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

  // 2b. GAS-inherited + Lunar-aware: Upcoming birthdays within 30 days for living members in scope
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  const currentYear = referenceDate.getFullYear();
  for (const m of alertEligibleMembers) {
    if (!m.isLiving || !m.birthDate) continue;
    const unpackedBirth = unpackBirthDateSolarAndLunar(m.birthDate, m.birthYear);
    let days: number | null = null;
    let dateLabel = '';
    let targetYear = currentYear;

    if (unpackedBirth.solarText) {
      const dm = parseDayMonth(unpackedBirth.solarText);
      if (dm) {
        days = daysUntilMonthDay(dm.month, dm.day, referenceDate);
        const hasPassedThisYear =
          refMonth > dm.month || (refMonth === dm.month && refDay > dm.day);
        targetYear = hasPassedThisYear ? currentYear + 1 : currentYear;
        dateLabel = `${String(dm.day).padStart(2, '0')}/${String(dm.month).padStart(2, '0')} DL`;
      }
    } else if (unpackedBirth.lunarText) {
      const dm = parseDayMonth(unpackedBirth.lunarText);
      if (dm) {
        const occ = nextLunarOccurrence(
          dm.day,
          dm.month,
          Boolean(unpackedBirth.isLunarLeap),
          referenceDate
        );
        if (occ) {
          days = occ.daysUntil;
          targetYear = occ.solarYear;
          dateLabel = `${formatLunarShort(
            `${String(dm.day).padStart(2, '0')}/${String(dm.month).padStart(2, '0')}`,
            unpackedBirth.isLunarLeap
          )} · DL ${occ.solarFormatted}`;
        }
      }
    }

    if (days === null || days > 30) continue;
    const birthYr = getMemberBirthYear(m);
    const turningAge = birthYr !== null ? targetYear - birthYr : undefined;
    const kInfo = kinshipMap[m.id];
    const doiLabel = kInfo?.safeDoiLabel ?? lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;
    const branchLabel = kInfo?.safeBranchLabel ?? getDisplayBranchLabel(m, lineageMap[m.id], hasDxClan);
    const roleHint = kInfo && kInfo.role !== 'blood' ? kInfo.relationNote : '';
    upcoming.push({
      id: `BDAY_${m.id}_${targetYear}`,
      kind: 'birthday',
      title: `Sinh nhật ${m.fullName}`,
      subtitle: [
        dateLabel,
        turningAge && turningAge > 0 && turningAge <= 130 ? `Tròn ${turningAge} tuổi` : '',
        roleHint || doiLabel,
        branchLabel,
      ]
        .filter(Boolean)
        .join(' · '),
      badge: days === 0 ? 'Hôm nay' : `Còn ${days} ngày`,
      urgency: days,
      memberId: m.id,
    });
  }

  // 3. Dual-layer Longevity celebrations:
  //    (a) Traditional honorifics (Thọ, Thượng thọ, Đại thọ, Thượng thượng thọ, Bách tuế)
  //    (b) Statutory milestones under Art. 21 Law on the Elderly (70, 75, 80, 85, 90, 95, 100, >100)
  //    (c) Pre-Tet preparation (Oct–Dec): proactively remind families of next year's Art. 21 milestones
  const isPreTetWindow = referenceDate.getMonth() >= 9; // Tháng 10, 11, 12 dương lịch — chuẩn bị trước Tết
  const nextTetYear = currentYear + 1;

  for (const m of alertEligibleMembers) {
    if (!m.isLiving) continue;
    const birthYear = getMemberBirthYear(m);
    if (birthYear === null) continue;
    const lin = lineageMap[m.id];
    const kInfo = kinshipMap[m.id];
    const doiLabel = kInfo?.safeDoiLabel ?? lin?.doiLabel ?? `Đời ${m.generation}`;
    const branchLabel = kInfo?.safeBranchLabel ?? getDisplayBranchLabel(m, lin, hasDxClan);
    const rolePrefix = kInfo && kInfo.role !== 'blood' ? `[${kInfo.badgeLabel}] ` : '';

    const age = currentYear - birthYear;
    if (age >= 60 && age <= 130) {
      const tier = getLongevityTierInfo(age);
      const statutory = getStatutoryLongevityMilestone(age);
      if (tier) {
        const isMajorMilestone = Boolean(statutory) || age % 5 === 0 || age >= 90;
        // Surface 60–69 elders on 5-year milestones (60, 65) and all 70+ elders in Sắp tới
        if (age >= 70 || isMajorMilestone) {
          upcoming.push({
            id: `LONG_${m.id}_${currentYear}`,
            kind: 'longevity',
            title: `${rolePrefix}Mừng ${tier.title} (${age} tuổi) — ${m.fullName}`,
            subtitle: [
              `Sinh năm ${birthYear}`,
              tier.title,
              statutory ? `Điều 21 Luật NCT: ${statutory.authorityLabel}` : '',
              kInfo && kInfo.role !== 'blood' ? kInfo.relationNote : doiLabel,
              branchLabel,
            ]
              .filter(Boolean)
              .join(' · '),
            badge: statutory ? statutory.shortBadge : `${tier.title} · ${age} tuổi`,
            urgency:
              statutory?.authorityLevel === 'president' || statutory?.authorityLevel === 'provincial'
                ? 10
                : age >= 90
                  ? 12
                  : isMajorMilestone
                    ? 20
                    : 55,
            memberId: m.id,
          });
        }
      }
    }

    // Nhắc chủ động trước Tết (Tháng 10–12) cho các cụ bước vào mốc Điều 21 Luật NCT dịp Tết năm tới
    if (isPreTetWindow) {
      const nextAge = nextTetYear - birthYear;
      const nextStatutory = getStatutoryLongevityMilestone(nextAge);
      const nextTier = getLongevityTierInfo(nextAge);
      if (nextStatutory && nextTier) {
        upcoming.push({
          id: `LONG_TET_${m.id}_${nextTetYear}`,
          kind: 'longevity',
          title: `${rolePrefix}Chuẩn bị Tết ${nextTetYear}: Mừng ${nextTier.title} (${nextAge} tuổi) — ${m.fullName}`,
          subtitle: [
            `Sinh năm ${birthYear}`,
            `Điều 21 Luật NCT: ${nextStatutory.authorityLabel}`,
            kInfo && kInfo.role !== 'blood' ? kInfo.relationNote : doiLabel,
            branchLabel,
          ]
            .filter(Boolean)
            .join(' · '),
          badge: `Tết ${nextTetYear} · ${nextStatutory.shortBadge}`,
          urgency:
            nextStatutory.authorityLevel === 'president' ||
            nextStatutory.authorityLevel === 'provincial'
              ? 11
              : 18,
          memberId: m.id,
        });
      }
    }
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
      const kInfo = kinshipMap[m.id];
      const doiLabel = kInfo?.safeDoiLabel ?? lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`;
      const branchLabel = kInfo?.safeBranchLabel || m.branch || 'Chưa rõ chi';
      missing.push({
        id: `MISS_${m.id}`,
        kind: 'missing',
        title: m.fullName,
        subtitle: `${doiLabel} · ${branchLabel}`,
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
