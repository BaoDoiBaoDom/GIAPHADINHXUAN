import type {
  ClanTag,
  LineageInfo,
  Marriage,
  Member,
  MemberPrivatePii,
} from '../types/genealogy';
import {
  formatMarriageStatusLabel,
  getActiveMembers,
  getChildren,
  getMemberById,
  getMemberMarriages,
} from './genealogy';
import {
  getMemberBirthYear,
  getMemberDeathYear,
  normalizeTextVi,
} from './lineage';

export interface BurialSplitInfo {
  raw: string;
  placeName: string;
  pinPart: string;
  hasDirectPin: boolean;
  mapsUrl: string;
}

export interface BurialDirectoryItem {
  member: Member;
  lineage?: LineageInfo;
  burial: BurialSplitInfo;
  groupKey: string;
}

export interface BurialCemeteryGroup {
  groupKey: string;
  displayName: string;
  variants: string[];
  items: BurialDirectoryItem[];
  pinnedCount: number;
  unpinnedCount: number;
  sharedMapsUrl: string;
}

export interface BurialPlaceVariant {
  placeName: string;
  groupKey: string;
  count: number;
  pinnedCount: number;
  sampleMapsUrl: string;
}

export interface BurialStandardizePreviewRow {
  memberId: string;
  memberName: string;
  doiLabel: string;
  oldValue: string;
  newValue: string;
  preservedIndividualPin: boolean;
  attachedSharedPin: boolean;
}

export interface BurialStandardizeDryRun {
  targetName: string;
  sourcePlaceNames: string[];
  attachSharedPin: boolean;
  sharedMapUrl: string;
  totalAffected: number;
  preservedPinsCount: number;
  attachedSharedPinsCount: number;
  rows: BurialStandardizePreviewRow[];
}

export interface TagStatsRow {
  tag: ClanTag;
  total: number;
  living: number;
  deceased: number;
  viaSpouseCount: number;
  maleCount: number;
  femaleCount: number;
}

const URL_REGEX = /https?:\/\/\S+/i;
const GPS_REGEX = /(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/;

/**
 * Formats a lunar date string without duplicating the "ÂL" suffix if already present.
 */
export function formatLunarDateLabel(raw?: string, isLeap = false): string {
  const cleaned = String(raw ?? '').trim();
  if (!cleaned) return '';
  const hasSuffix = /\b(al|am lich)\b/i.test(normalizeTextVi(cleaned));
  const base = hasSuffix ? cleaned : `${cleaned} ÂL`;
  return isLeap && !/nhuan/i.test(normalizeTextVi(base)) ? `${base} (nhuận)` : base;
}

/**
 * Splits a raw `NoiAnTang` string into clean place name + optional direct GPS/Maps pin + clickable Google Maps URL.
 * Mirrors V6.2.0 `x4ToolsPwa.js` (`splitBurialLocation_`).
 */
export function splitBurialLocation(rawInput?: string): BurialSplitInfo {
  const raw = String(rawInput ?? '').trim();
  if (!raw) {
    return {
      raw: '',
      placeName: '',
      pinPart: '',
      hasDirectPin: false,
      mapsUrl: '',
    };
  }

  const cleanTrailingPunct = (str: string) =>
    str
      .replace(/^[\s\-–—|,;:()[\]]+/, '')
      .replace(/[\s\-–—|,;:()[\]]+$/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

  // 1. Direct URL (Google Maps / goo.gl / maps.app.goo.gl)
  const urlMatch = raw.match(URL_REGEX);
  if (urlMatch) {
    const rawUrl = urlMatch[0].replace(/[),.;]+$/, '');
    const placePart = cleanTrailingPunct(raw.replace(urlMatch[0], ' '));
    return {
      raw,
      placeName: placePart || 'Vị trí GPS / Google Maps',
      pinPart: rawUrl,
      hasDirectPin: true,
      mapsUrl: rawUrl,
    };
  }

  // 2. Direct GPS lat,lng coordinates
  const gpsMatch = raw.match(GPS_REGEX);
  if (gpsMatch) {
    const lat = gpsMatch[1];
    const lng = gpsMatch[2];
    const coords = `${lat},${lng}`;
    const placePart = cleanTrailingPunct(raw.replace(gpsMatch[0], ' '));
    return {
      raw,
      placeName: placePart || `Tọa độ ${coords}`,
      pinPart: coords,
      hasDirectPin: true,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coords)}`,
    };
  }

  // 3. Plain text burial location -> build Google Maps search link
  return {
    raw,
    placeName: raw,
    pinPart: '',
    hasDirectPin: false,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}`,
  };
}

/**
 * Computes a normalized cemetery grouping key so inconsistent names like
 * `"Nghĩa trang xã Xuân Hòa"` and `"NT Xuân Hòa"` group under `"xuan hoa"`.
 */
export function makeBurialGroupKey(rawPlace?: string): string {
  const split = splitBurialLocation(rawPlace);
  let norm = normalizeTextVi(split.placeName || rawPlace || '');
  if (!norm) return '';

  norm = norm
    .replace(/[.,;:|()[\]\-–—/\\]+/g, ' ')
    .replace(/\b(nghia trang|nghia dia|nt|khu mo|mo phan|tai|o)\b/g, ' ')
    .replace(/\b(xa|phuong|thi tran|tt|thon|xom)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return norm || normalizeTextVi(split.placeName || rawPlace || '');
}

export interface BurialDirectoryOptions {
  search?: string;
  pinFilter?: 'all' | 'pinned' | 'unpinned';
  onlyClanMemorial?: boolean;
  includeWithoutBurial?: boolean;
}

/**
 * Builds the burial directory list from deceased members (or any member with a recorded burialPlace).
 */
export function buildBurialDirectory(
  members: Member[],
  lineageMap: Record<string, LineageInfo> = {},
  options: BurialDirectoryOptions = {}
): BurialDirectoryItem[] {
  const {
    search = '',
    pinFilter = 'all',
    onlyClanMemorial = false,
    includeWithoutBurial = false,
  } = options;

  const active = getActiveMembers(members);
  const qNorm = normalizeTextVi(search);
  const items: BurialDirectoryItem[] = [];

  for (const m of active) {
    const hasBurialText = Boolean(m.burialPlace && m.burialPlace.trim());
    if (!hasBurialText && (!includeWithoutBurial || m.isLiving)) continue;
    if (onlyClanMemorial && !m.isClanMemorial) continue;

    const burial = splitBurialLocation(m.burialPlace);
    if (pinFilter === 'pinned' && !burial.hasDirectPin) continue;
    if (pinFilter === 'unpinned' && burial.hasDirectPin) continue;

    const lineage = lineageMap[m.id];
    if (qNorm) {
      const hay = normalizeTextVi(
        [
          m.fullName,
          m.otherName ?? '',
          m.id,
          lineage?.doiLabel ?? `Doi ${m.generation}`,
          burial.placeName,
          m.hometown ?? '',
          m.province ?? '',
          m.lunarMemorialDate ?? '',
        ].join(' ')
      );
      if (!hay.includes(qNorm)) continue;
    }

    items.push({
      member: m,
      lineage,
      burial,
      groupKey: makeBurialGroupKey(burial.placeName) || 'chua-ro',
    });
  }

  return items.sort((a, b) => {
    const cA = a.member.isClanMemorial ? 0 : 1;
    const cB = b.member.isClanMemorial ? 0 : 1;
    if (cA !== cB) return cA - cB;

    const gA = a.lineage?.effectiveDoi ?? a.member.generation ?? 99;
    const gB = b.lineage?.effectiveDoi ?? b.member.generation ?? 99;
    if (gA !== gB) return gA - gB;

    return a.member.fullName.localeCompare(b.member.fullName, 'vi');
  });
}

export function summarizeBurialDirectory(items: BurialDirectoryItem[]): {
  total: number;
  pinned: number;
  unpinned: number;
  cemeteryCount: number;
} {
  let pinned = 0;
  const keys = new Set<string>();
  for (const item of items) {
    if (item.burial.hasDirectPin) pinned += 1;
    if (item.groupKey) keys.add(item.groupKey);
  }
  return {
    total: items.length,
    pinned,
    unpinned: items.length - pinned,
    cemeteryCount: keys.size,
  };
}

/**
 * Groups burial directory entries by normalized cemetery key.
 */
export function groupBurialsByCemetery(items: BurialDirectoryItem[]): BurialCemeteryGroup[] {
  const map = new Map<string, BurialDirectoryItem[]>();
  for (const item of items) {
    const k = item.groupKey || 'chua-ro';
    const list = map.get(k) ?? [];
    list.push(item);
    map.set(k, list);
  }

  const groups: BurialCemeteryGroup[] = [];
  for (const [groupKey, list] of map.entries()) {
    const nameCounts = new Map<string, number>();
    let pinnedCount = 0;
    let firstDirectMapsUrl = '';

    for (const item of list) {
      const pn = item.burial.placeName || 'Chưa ghi rõ';
      nameCounts.set(pn, (nameCounts.get(pn) ?? 0) + 1);
      if (item.burial.hasDirectPin) {
        pinnedCount += 1;
        if (!firstDirectMapsUrl) firstDirectMapsUrl = item.burial.mapsUrl;
      }
    }

    const sortedVariants = [...nameCounts.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return b[0].length - a[0].length;
    });

    const displayName = sortedVariants[0]?.[0] ?? 'Chưa ghi rõ';
    const sharedMapsUrl =
      firstDirectMapsUrl ||
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(displayName)}`;

    groups.push({
      groupKey,
      displayName,
      variants: sortedVariants.map(([v]) => v),
      items: list,
      pinnedCount,
      unpinnedCount: list.length - pinnedCount,
      sharedMapsUrl,
    });
  }

  return groups.sort((a, b) => {
    if (b.items.length !== a.items.length) return b.items.length - a.items.length;
    return a.displayName.localeCompare(b.displayName, 'vi');
  });
}

/**
 * Returns unique burial place name variants sorted by usage count (used for Admin autocomplete & Standardization).
 */
export function getBurialPlaceVariants(members: Member[]): BurialPlaceVariant[] {
  const active = getActiveMembers(members);
  const byExactName = new Map<
    string,
    { groupKey: string; count: number; pinnedCount: number; sampleMapsUrl: string }
  >();

  for (const m of active) {
    if (!m.burialPlace?.trim()) continue;
    const split = splitBurialLocation(m.burialPlace);
    const pn = split.placeName.trim();
    if (!pn) continue;
    const existing = byExactName.get(pn);
    if (!existing) {
      byExactName.set(pn, {
        groupKey: makeBurialGroupKey(pn),
        count: 1,
        pinnedCount: split.hasDirectPin ? 1 : 0,
        sampleMapsUrl: split.hasDirectPin ? split.mapsUrl : '',
      });
    } else {
      existing.count += 1;
      if (split.hasDirectPin) {
        existing.pinnedCount += 1;
        if (!existing.sampleMapsUrl) existing.sampleMapsUrl = split.mapsUrl;
      }
    }
  }

  return [...byExactName.entries()]
    .map(([placeName, meta]) => ({
      placeName,
      groupKey: meta.groupKey,
      count: meta.count,
      pinnedCount: meta.pinnedCount,
      sampleMapsUrl: meta.sampleMapsUrl,
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.placeName.localeCompare(b.placeName, 'vi');
    });
}

/**
 * Dry-run preview for standardizing & merging inconsistent cemetery names (`Y2b`).
 * CRITICAL INVARIANT: Never overwrites an individual grave's existing GPS/Maps pin (`pinPart`).
 * Optionally attaches a shared cemetery Maps URL ONLY to graves that do NOT have a direct pin.
 */
export function computeBurialStandardizeDryRun(
  members: Member[],
  sourcePlaceNames: string[],
  targetNameRaw: string,
  attachSharedPin = false,
  sharedMapUrlRaw = '',
  lineageMap: Record<string, LineageInfo> = {}
): BurialStandardizeDryRun {
  const targetName = targetNameRaw.trim();
  const sharedMapUrl = sharedMapUrlRaw.trim();
  const sourceSet = new Set(sourcePlaceNames.map((s) => s.trim()).filter(Boolean));
  const rows: BurialStandardizePreviewRow[] = [];
  let preservedPinsCount = 0;
  let attachedSharedPinsCount = 0;

  if (!targetName || sourceSet.size === 0) {
    return {
      targetName,
      sourcePlaceNames: [...sourceSet],
      attachSharedPin,
      sharedMapUrl,
      totalAffected: 0,
      preservedPinsCount: 0,
      attachedSharedPinsCount: 0,
      rows: [],
    };
  }

  for (const m of getActiveMembers(members)) {
    if (!m.burialPlace?.trim()) continue;
    const split = splitBurialLocation(m.burialPlace);
    if (!sourceSet.has(split.placeName.trim())) continue;

    let newValue = targetName;
    let preservedIndividualPin = false;
    let attachedSharedPin = false;

    if (split.hasDirectPin && split.pinPart) {
      newValue = `${targetName} — ${split.pinPart}`;
      preservedIndividualPin = true;
    } else if (attachSharedPin && sharedMapUrl) {
      newValue = `${targetName} — ${sharedMapUrl}`;
      attachedSharedPin = true;
    }

    if (newValue === m.burialPlace.trim()) continue;

    if (preservedIndividualPin) preservedPinsCount += 1;
    if (attachedSharedPin) attachedSharedPinsCount += 1;

    rows.push({
      memberId: m.id,
      memberName: m.fullName,
      doiLabel: lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`,
      oldValue: m.burialPlace.trim(),
      newValue,
      preservedIndividualPin,
      attachedSharedPin,
    });
  }

  return {
    targetName,
    sourcePlaceNames: [...sourceSet],
    attachSharedPin,
    sharedMapUrl,
    totalAffected: rows.length,
    preservedPinsCount,
    attachedSharedPinsCount,
    rows,
  };
}

/**
 * Applies a computed Dry-run burial standardization immutably, returning the full updated member array
 * plus the slice of changed members (for efficient Firestore persistence).
 */
export function applyBurialStandardization(
  members: Member[],
  dryRun: BurialStandardizeDryRun
): { updatedMembers: Member[]; changedMembers: Member[] } {
  if (dryRun.rows.length === 0) {
    return { updatedMembers: members, changedMembers: [] };
  }
  const byMemberId = new Map(dryRun.rows.map((r) => [r.memberId, r.newValue]));
  const changedMembers: Member[] = [];

  const updatedMembers = members.map((m) => {
    const nextBurial = byMemberId.get(m.id);
    if (!nextBurial) return m;
    const updated: Member = {
      ...m,
      burialPlace: nextBurial,
      version: (m.version ?? 1) + 1,
    };
    changedMembers.push(updated);
    return updated;
  });

  return { updatedMembers, changedMembers };
}

/**
 * Generates a clean, respectful Vietnamese profile summary formatted for Zalo sharing.
 * Privacy-safe by default: does NOT include sensitive PII (phone/email/CCCD/address) unless explicitly requested via `includePii`.
 */
export function buildProfileZaloSummary(
  member: Member,
  members: Member[],
  marriages: Marriage[],
  lineageMap: Record<string, LineageInfo> = {},
  options?: {
    referenceYear?: number;
    privatePii?: MemberPrivatePii | null;
    includePii?: boolean;
  }
): string {
  const refYear = options?.referenceYear ?? new Date().getFullYear();
  const active = getActiveMembers(members);
  const lin = lineageMap[member.id];
  const father = getMemberById(active, member.fatherId);
  const mother = getMemberById(active, member.motherId);
  const memberMarriages = getMemberMarriages(member, active, marriages);
  const children = getChildren(member.id, active);

  const birthYear = getMemberBirthYear(member);
  const deathYear = getMemberDeathYear(member);
  const doiText = lin?.doiLabel ?? `Đời ${member.generation}`;
  const genderText = member.gender === 'male' ? 'Nam' : 'Nữ';

  const lines: string[] = [];
  lines.push(`GIA PHẢ ĐINH XUÂN — HỒ SƠ THÀNH VIÊN`);
  lines.push(`• Họ tên: ${member.fullName}${member.otherName ? ` (Tên khác: ${member.otherName})` : ''}`);
  lines.push(`• Mã / Thế hệ: ${member.id} • ${doiText} • ${genderText}`);
  if (member.branch) {
    const tagNames = (lin?.customTags ?? []).map((t) => t.name).join(', ');
    lines.push(`• Chi / Nhánh: ${member.branch}${tagNames ? ` (${tagNames})` : ''}`);
  }

  if (member.birthDate || birthYear) {
    const ageStr =
      member.isLiving && birthYear ? ` (${Math.max(0, refYear - birthYear)} tuổi)` : '';
    lines.push(`• Sinh: ${member.birthDate || birthYear}${ageStr}`);
  }

  if (!member.isLiving) {
    const longevity =
      birthYear && deathYear && deathYear >= birthYear
        ? ` — Hưởng ${deathYear - birthYear >= 60 ? 'thọ' : 'dương'} ${deathYear - birthYear} tuổi`
        : '';
    const solarText = member.deathDateSolar || (deathYear ? String(deathYear) : '');
    const lunarText = member.lunarMemorialDate
      ? formatLunarDateLabel(member.lunarMemorialDate, Boolean(member.isLunarLeapDeath))
      : '';
    const deathCombined = [solarText, lunarText ? `Ngày giỗ: ${lunarText}` : '']
      .filter(Boolean)
      .join(' • ');
    lines.push(`• Đã mất: ${deathCombined || 'Đã qua đời'}${longevity}`);
    if (member.isClanMemorial) {
      lines.push(`• Ghi chú giỗ: Giỗ chung toàn họ Đinh Xuân`);
    }
  } else {
    lines.push(`• Trạng thái: Còn sống`);
  }

  if (father || mother) {
    const pParts: string[] = [];
    if (father) pParts.push(`Cha: ${father.fullName}`);
    if (mother) pParts.push(`Mẹ: ${mother.fullName}`);
    lines.push(`• Song thân: ${pParts.join(' — ')}`);
  }

  if (memberMarriages.length > 0) {
    const spText = memberMarriages
      .map((item) => {
        const statusStr =
          item.marriage.status !== 'married'
            ? ` [${formatMarriageStatusLabel(item.marriage.status)}]`
            : '';
        return `${item.spouse.fullName}${statusStr}`;
      })
      .join('; ');
    lines.push(`• Hôn phối: ${spText}`);
  }

  if (children.length > 0) {
    const kidsPreview = children.map((c) => c.fullName).join(', ');
    lines.push(`• Con (${children.length}): ${kidsPreview}`);
  }

  const cleanShareProvince = (member.province || '')
    .replace(/\s*[|—–-]\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g, '')
    .trim();
  const placeParts = [member.hometown?.trim(), cleanShareProvince].filter(
    (v, idx, arr): v is string =>
      Boolean(v) && arr.findIndex((x) => (x || '').toLowerCase() === (v || '').toLowerCase()) === idx
  );
  if (placeParts.length > 0) {
    lines.push(`• Quê quán / Nơi ở: ${placeParts.join(' / ')}`);
  }
  if (member.occupation) {
    lines.push(`• Nghề nghiệp: ${member.occupation}`);
  }

  if (!member.isLiving && member.burialPlace?.trim()) {
    const split = splitBurialLocation(member.burialPlace);
    lines.push(`• An táng: ${split.placeName}`);
    if (split.mapsUrl) {
      lines.push(`• Chỉ đường Maps: ${split.mapsUrl}`);
    }
  }

  if (options?.includePii && options.privatePii) {
    if (options.privatePii.phone) lines.push(`• Điện thoại: ${options.privatePii.phone}`);
    if (options.privatePii.email) lines.push(`• Email: ${options.privatePii.email}`);
  }

  return lines.join('\n');
}

/**
 * Generates a Zalo-ready text listing of burial sites & Google Maps links.
 */
export function buildBurialDirectoryZaloSummary(
  items: BurialDirectoryItem[],
  heading = 'DANH BẠ MỘ PHẦN DÒNG HỌ ĐINH XUÂN'
): string {
  if (items.length === 0) return `${heading}\n(Chưa có dữ liệu mộ phần phù hợp)`;
  const lines: string[] = [heading, `Tổng số: ${items.length} phần mộ`, ''];

  items.forEach((item, idx) => {
    const doi = item.lineage?.doiLabel ?? `Đời ${item.member.generation}`;
    const memorial = item.member.lunarMemorialDate
      ? ` • Giỗ ${formatLunarDateLabel(item.member.lunarMemorialDate, Boolean(item.member.isLunarLeapDeath))}`
      : '';
    lines.push(`${idx + 1}. ${item.member.fullName} (${doi}${memorial})`);
    lines.push(`   An táng: ${item.burial.placeName}`);
    if (item.burial.mapsUrl) {
      lines.push(`   Maps: ${item.burial.mapsUrl}`);
    }
  });

  return lines.join('\n');
}

/**
 * Computes per-Tag statistics (2-axis aware: both DONG_HO & custom inherited/spouse tags)
 * for StatsView and 1-click Home Directory filtering.
 */
export function computeTagStatsRows(
  members: Member[],
  tags: ClanTag[],
  lineageMap: Record<string, LineageInfo>,
  options?: { onlyLiving?: boolean }
): TagStatsRow[] {
  const active = getActiveMembers(members);
  const onlyLiving = Boolean(options?.onlyLiving);
  const orderedTags = [...tags].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

  return orderedTags.map((tag) => {
    let total = 0;
    let living = 0;
    let deceased = 0;
    let viaSpouseCount = 0;
    let maleCount = 0;
    let femaleCount = 0;

    for (const m of active) {
      const lin = lineageMap[m.id];
      if (!lin) continue;

      let matched = false;
      let viaSpouse = false;
      if (tag.category === 'DONG_HO') {
        matched = lin.dongHoId === tag.id;
      } else {
        const badge = lin.customTags.find((ct) => ct.id === tag.id);
        if (badge) {
          matched = true;
          viaSpouse = badge.viaSpouse;
        }
      }
      if (!matched) continue;
      if (onlyLiving && !m.isLiving) continue;

      total += 1;
      if (m.isLiving) living += 1;
      else deceased += 1;
      if (viaSpouse) viaSpouseCount += 1;
      if (m.gender === 'male') maleCount += 1;
      else femaleCount += 1;
    }

    return {
      tag,
      total,
      living,
      deceased,
      viaSpouseCount,
      maleCount,
      femaleCount,
    };
  });
}
