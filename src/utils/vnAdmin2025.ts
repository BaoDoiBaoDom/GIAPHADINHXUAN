import wardsByProvinceRaw from '../data/vnAdmin2025Wards.json';
import type { Member } from '../types/genealogy';
import {
  OVERSEAS_COUNTRIES,
  VIETNAM_34_PROVINCES_2025,
  VIETNAM_63_LEGACY_PROVINCES,
  type AdminDivisionStandard,
  formatCleanLocationLabel,
  formatLivingLocationWithPin,
  matchGeoUnit,
  matchSubLocation,
  parseLivingLocationMeta,
} from './clanMapGeo';
import { stripVietnameseDiacritics } from './v54Tools';
import { LIMITS } from './validation';

/**
 * Official Vietnam 2025 2-tier administrative catalog (Resolution 202/2025/QH15 + 34 Standing Committee resolutions):
 * 34 Provinces/Cities and 3,321 official Wards / Communes / Special Zones, keyed by `vn25_*`.
 */
export const VN_2025_WARDS_BY_PROVINCE: Record<string, string[]> =
  wardsByProvinceRaw as Record<string, string[]>;

const PROVINCE_2025_BY_KEY = new Map(VIETNAM_34_PROVINCES_2025.map((p) => [p.key, p]));
const LEGACY_BARE_PROVINCE_NAMES = new Set(
  [...VIETNAM_34_PROVINCES_2025, ...VIETNAM_63_LEGACY_PROVINCES].map((u) =>
    stripVietnameseDiacritics(u.label)
      .replace(/^(tp\.?|thanh pho|tinh)\s+/g, '')
      .trim()
  )
);

/**
 * Common pre-2025 commune/ward/district bridges so older relatives typing familiar former names
 * (e.g. "Xuân Hòa", "Hòa Đông") immediately get suggested the official 2025 merged Ward/Commune.
 */
interface LegacyWardBridge {
  provinceKey: string;
  officialWard: string;
  legacyAliases: string[];
  note: string;
}

const LEGACY_WARD_BRIDGES: LegacyWardBridge[] = [
  {
    provinceKey: 'vn25_nghe_an',
    officialWard: 'Xã Vạn An',
    legacyAliases: ['xuan hoa', 'xa xuan hoa', 'thi tran nam dan', 'nam thai', 'nam nghia'],
    note: 'Gồm Xã Xuân Hòa / TT. Nam Đàn cũ',
  },
  {
    provinceKey: 'vn25_nghe_an',
    officialWard: 'Xã Kim Liên',
    legacyAliases: ['nam giang', 'nam cat', 'hung tien', 'xuan lam'],
    note: 'Khu vực Kim Liên – Nam Đàn',
  },
  {
    provinceKey: 'vn25_tp_hcm',
    officialWard: 'Phường Vũng Tàu',
    legacyAliases: ['phuong 1 vung tau', 'phuong 2 vung tau', 'phuong 3 vung tau', 'phuong 4 vung tau', 'phuong 5 vung tau', 'phuong thang nhi', 'phuong thang tam', 'tp vung tau'],
    note: 'Trung tâm TP. Vũng Tàu cũ',
  },
  {
    provinceKey: 'vn25_tp_hcm',
    officialWard: 'Phường Bà Rịa',
    legacyAliases: ['tp ba ria', 'phuoc trung', 'phuoc nguyen', 'phuoc hiep'],
    note: 'Trung tâm TP. Bà Rịa cũ',
  },
  {
    provinceKey: 'vn25_tp_hcm',
    officialWard: 'Phường Thủ Dầu Một',
    legacyAliases: ['tp thu dau mot', 'phu cuong', 'hiep thanh'],
    note: 'Trung tâm TP. Thủ Dầu Một cũ',
  },
  {
    provinceKey: 'vn25_dak_lak',
    officialWard: 'Xã Ea Knuếc',
    legacyAliases: ['hoa dong', 'xa hoa dong', 'hoa an krong pac'],
    note: 'Gồm Xã Hòa Đông – Krông Pắc cũ',
  },
  {
    provinceKey: 'vn25_dak_lak',
    officialWard: 'Xã Krông Pắc',
    legacyAliases: ['phuoc an', 'thi tran phuoc an', 'huyen krong pac'],
    note: 'Trung tâm Krông Pắc (TT. Phước An cũ)',
  },
];

interface IndexedWardEntry {
  provinceKey: string;
  provinceLabel: string;
  wardName: string;
  normFull: string;
  normBare: string;
}

let cachedWardIndex: IndexedWardEntry[] | null = null;
let cachedWardLookupByProvince: Map<string, Map<string, string>> | null = null;
let cachedBareWardLookupByProvince: Map<string, Map<string, string>> | null = null;

function stripWardPrefix(norm: string): string {
  return norm
    .replace(/^(phuong|p\.?|xa|x\.?|thi tran|tt\.?|dac khu|tp\.?|thanh pho|quan|q\.?|huyen|h\.?)\s+/g, '')
    .trim();
}

function ensureWardIndex() {
  if (cachedWardIndex && cachedWardLookupByProvince && cachedBareWardLookupByProvince) return;

  const list: IndexedWardEntry[] = [];
  const fullMap = new Map<string, Map<string, string>>();
  const bareMap = new Map<string, Map<string, string>>();

  for (const [provinceKey, wards] of Object.entries(VN_2025_WARDS_BY_PROVINCE)) {
    const prov = PROVINCE_2025_BY_KEY.get(provinceKey);
    if (!prov) continue;
    const pFull = new Map<string, string>();
    const pBare = new Map<string, string>();

    for (const wardName of wards) {
      const normFull = stripVietnameseDiacritics(wardName);
      const normBare = stripWardPrefix(normFull);
      list.push({
        provinceKey,
        provinceLabel: prov.label,
        wardName,
        normFull,
        normBare,
      });
      pFull.set(normFull, wardName);
      // Prefer Phường over Xã if bare name collides (rare) unless full prefix matches
      if (!pBare.has(normBare) || normFull.startsWith('phuong ')) {
        pBare.set(normBare, wardName);
      }
    }

    fullMap.set(provinceKey, pFull);
    bareMap.set(provinceKey, pBare);
  }

  cachedWardIndex = list;
  cachedWardLookupByProvince = fullMap;
  cachedBareWardLookupByProvince = bareMap;
}

export function getWardsForProvince2025(provinceKey: string): string[] {
  return VN_2025_WARDS_BY_PROVINCE[provinceKey] ?? [];
}

export function getTotalOfficialWards2025Count(): number {
  let total = 0;
  for (const list of Object.values(VN_2025_WARDS_BY_PROVINCE)) {
    total += list.length;
  }
  return total;
}

export interface OfficialWardSearchResult {
  wardName: string;
  provinceKey: string;
  provinceLabel: string;
  hint?: string;
}

/**
 * Instant offline accent-insensitive search across 3,321 official 2025 Wards/Communes/Special Zones.
 * Supports searching inside a selected province OR nationwide (reverse-filling province automatically)
 * as well as legacy pre-2025 commune/ward aliases.
 */
export function searchOfficialWards2025(
  query: string,
  provinceKey?: string,
  limit = 18
): OfficialWardSearchResult[] {
  ensureWardIndex();
  const qNorm = stripVietnameseDiacritics(query);
  const qBare = stripWardPrefix(qNorm);

  if (!qNorm) {
    if (provinceKey) {
      const prov = PROVINCE_2025_BY_KEY.get(provinceKey);
      const wards = getWardsForProvince2025(provinceKey);
      return wards.slice(0, limit).map((wardName) => ({
        wardName,
        provinceKey,
        provinceLabel: prov?.label ?? '',
      }));
    }
    return [];
  }

  const scored: Array<OfficialWardSearchResult & { score: number }> = [];
  const seenKeys = new Set<string>();

  // 1. Check Legacy Ward Bridges first for helpful pre-2025 -> 2025 suggestions
  for (const bridge of LEGACY_WARD_BRIDGES) {
    if (provinceKey && bridge.provinceKey !== provinceKey) continue;
    const hit = bridge.legacyAliases.some((a) => a.includes(qNorm) || qNorm.includes(a));
    if (hit) {
      const prov = PROVINCE_2025_BY_KEY.get(bridge.provinceKey);
      if (prov) {
        const dedup = `${bridge.provinceKey}__${bridge.officialWard}`;
        if (!seenKeys.has(dedup)) {
          seenKeys.add(dedup);
          scored.push({
            wardName: bridge.officialWard,
            provinceKey: bridge.provinceKey,
            provinceLabel: prov.label,
            hint: bridge.note,
            score: 120,
          });
        }
      }
    }
  }

  // 2. Search official 3,321 ward index
  for (const item of cachedWardIndex!) {
    if (provinceKey && item.provinceKey !== provinceKey) continue;

    let score = 0;
    if (item.normFull === qNorm || (qBare && item.normBare === qBare)) {
      score = 150;
    } else if (item.normBare.startsWith(qBare || qNorm) || item.normFull.startsWith(qNorm)) {
      score = 100 - Math.min(25, item.normBare.length);
    } else if (item.normFull.includes(qNorm) || (qBare.length >= 2 && item.normBare.includes(qBare))) {
      score = 60 - Math.min(20, item.normBare.length * 0.5);
    }

    if (score > 0) {
      const dedup = `${item.provinceKey}__${item.wardName}`;
      if (!seenKeys.has(dedup)) {
        seenKeys.add(dedup);
        scored.push({
          wardName: item.wardName,
          provinceKey: item.provinceKey,
          provinceLabel: item.provinceLabel,
          score,
        });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.wardName.localeCompare(b.wardName, 'vi'));
  return scored.slice(0, limit).map(({ score: _s, ...rest }) => rest);
}

/**
 * Matches a candidate ward/area fragment against the official 2025 ward catalog for a given province.
 * Avoids false-matching a bare province name (like "Bình Dương" or "Nghệ An") as a ward unless prefixed explicitly.
 */
export function matchOfficialWardInProvince(
  fragment: string,
  provinceKey: string,
  allowBareProvinceNameAsWard = false
): string | null {
  ensureWardIndex();
  const fullLookup = cachedWardLookupByProvince?.get(provinceKey);
  const bareLookup = cachedBareWardLookupByProvince?.get(provinceKey);
  if (!fullLookup || !bareLookup) return null;

  const norm = stripVietnameseDiacritics(fragment);
  if (!norm) return null;

  // Normalize shorthand prefixes ("p vung tau" -> "phuong vung tau", "x van an" -> "xa van an")
  const expanded = norm
    .replace(/^p\.?\s+/, 'phuong ')
    .replace(/^x\.?\s+/, 'xa ')
    .replace(/^tt\.?\s+/, 'thi tran ');

  // 1. Exact full match ("phuong vung tau", "xa van an", "dac khu con dao")
  const exactFull = fullLookup.get(expanded);
  if (exactFull) return exactFull;

  // 2. Check legacy ward bridges
  for (const bridge of LEGACY_WARD_BRIDGES) {
    if (bridge.provinceKey !== provinceKey) continue;
    if (bridge.legacyAliases.some((a) => expanded === a || expanded.includes(a))) {
      return bridge.officialWard;
    }
  }

  // 3. Bare match ("vung tau", "tp vung tau", "thu dau mot", "van an")
  const hasExplicitWardPrefix = /^(phuong|xa|dac khu)\s+/.test(expanded);
  const bare = stripWardPrefix(expanded);
  if (!bare || bare.length < 2) return null;

  // Prevent bare province names ("Bình Dương", "Đà Nẵng", "Hải Phòng") from falsely becoming a Ward unless prefixed with Phường/Xã
  if (!allowBareProvinceNameAsWard && !hasExplicitWardPrefix && LEGACY_BARE_PROVINCE_NAMES.has(bare)) {
    return null;
  }

  const exactBare = bareLookup.get(bare);
  if (exactBare) return exactBare;

  return null;
}

export type LivingLocationStatus =
  | 'standard_2tier'
  | 'province_only'
  | 'overseas'
  | 'custom_ward'
  | 'unrecognized'
  | 'empty';

export interface ParsedTwoTierLivingLocation {
  raw: string;
  cleanDisplay: string;
  scope: 'vn' | 'overseas' | 'empty';
  status: LivingLocationStatus;
  provinceKey: string | null;
  provinceLabel: string;
  legacyProvinceLabel?: string;
  wardName: string;
  isOfficialWard: boolean;
  overseasCity: string;
  lat: number | null;
  lng: number | null;
  hasCustomCoords: boolean;
}

/**
 * Parses any living location string (legacy 63, shorthand "HCM", 2-tier 2025, overseas, or pinned with | lat,lng)
 * into a structured 2-tier representation for both Form Inputs and accurate Statistics.
 */
export function parseTwoTierLivingLocation(rawInput?: string): ParsedTwoTierLivingLocation {
  const meta = parseLivingLocationMeta(rawInput);
  const clean = meta.displayLabel;

  if (!clean) {
    return {
      raw: meta.raw,
      cleanDisplay: '',
      scope: 'empty',
      status: 'empty',
      provinceKey: null,
      provinceLabel: '',
      wardName: '',
      isOfficialWard: false,
      overseasCity: '',
      lat: meta.lat,
      lng: meta.lng,
      hasCustomCoords: meta.hasCustomCoords,
    };
  }

  const geoMatch = matchGeoUnit(clean, 'vn_2025');
  if (!geoMatch) {
    return {
      raw: meta.raw,
      cleanDisplay: clean,
      scope: 'vn',
      status: 'unrecognized',
      provinceKey: null,
      provinceLabel: '',
      wardName: clean,
      isOfficialWard: false,
      overseasCity: '',
      lat: meta.lat,
      lng: meta.lng,
      hasCustomCoords: meta.hasCustomCoords,
    };
  }

  // Overseas branch
  if (geoMatch.unit.macroRegion === 'nuoc_ngoai') {
    const segments = clean
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    let overseasCity = '';
    if (segments.length >= 2) {
      overseasCity = segments.slice(0, -1).join(', ');
    }
    return {
      raw: meta.raw,
      cleanDisplay: overseasCity ? `${overseasCity}, ${geoMatch.unit.shortLabel}` : geoMatch.unit.label,
      scope: 'overseas',
      status: 'overseas',
      provinceKey: geoMatch.unit.key,
      provinceLabel: geoMatch.unit.label,
      wardName: '',
      isOfficialWard: false,
      overseasCity,
      lat: meta.lat,
      lng: meta.lng,
      hasCustomCoords: meta.hasCustomCoords,
    };
  }

  // Domestic Vietnam (34 Provinces 2025)
  const provinceKey = geoMatch.unit.key;
  const provinceLabel = geoMatch.unit.label;
  const legacyProvinceLabel =
    geoMatch.legacyUnit.key !== geoMatch.unit.key ? geoMatch.legacyUnit.label : undefined;

  const segments = clean
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  // Try matching an official 2025 ward from leading segments (from most-specific first)
  let officialWard: string | null = null;
  let customWardFallback = '';

  if (segments.length >= 2) {
    // Check segments before the province tail (e.g., ["P. Vũng Tàu", "TP. Hồ Chí Minh"] or ["Hòa Đông", "Krông Pắc", "Đắk Lắk"])
    const candidates = segments.slice(0, -1);
    for (const seg of candidates) {
      const hit = matchOfficialWardInProvince(seg, provinceKey, false);
      if (hit) {
        officialWard = hit;
        break;
      }
    }
    if (!officialWard) {
      // Also check full leading text in case user omitted comma
      officialWard = matchOfficialWardInProvince(candidates.join(' '), provinceKey, false);
    }
    if (!officialWard) {
      // Keep non-province leading fragment as custom ward text (excluding redundant legacy province name)
      const nonProvParts = candidates.filter((seg) => {
        const segBare = stripWardPrefix(stripVietnameseDiacritics(seg));
        return segBare && !LEGACY_BARE_PROVINCE_NAMES.has(segBare);
      });
      customWardFallback = nonProvParts.join(', ');
    }
  } else {
    // Single segment without comma (e.g. "Vũng Tàu", "TP.HCM", "Bình Dương", "Phường Vũng Tàu")
    officialWard = matchOfficialWardInProvince(clean, provinceKey, false);
  }

  if (officialWard) {
    return {
      raw: meta.raw,
      cleanDisplay: `${officialWard}, ${provinceLabel}`,
      scope: 'vn',
      status: 'standard_2tier',
      provinceKey,
      provinceLabel,
      legacyProvinceLabel,
      wardName: officialWard,
      isOfficialWard: true,
      overseasCity: '',
      lat: meta.lat,
      lng: meta.lng,
      hasCustomCoords: meta.hasCustomCoords,
    };
  }

  if (customWardFallback) {
    return {
      raw: meta.raw,
      cleanDisplay: `${customWardFallback}, ${provinceLabel}`,
      scope: 'vn',
      status: 'custom_ward',
      provinceKey,
      provinceLabel,
      legacyProvinceLabel,
      wardName: customWardFallback,
      isOfficialWard: false,
      overseasCity: '',
      lat: meta.lat,
      lng: meta.lng,
      hasCustomCoords: meta.hasCustomCoords,
    };
  }

  return {
    raw: meta.raw,
    cleanDisplay: provinceLabel,
    scope: 'vn',
    status: 'province_only',
    provinceKey,
    provinceLabel,
    legacyProvinceLabel,
    wardName: '',
    isOfficialWard: false,
    overseasCity: '',
    lat: meta.lat,
    lng: meta.lng,
    hasCustomCoords: meta.hasCustomCoords,
  };
}

/**
 * Formats a standardized 2-tier living location string strictly within `LIMITS.provinceMax` (80 chars).
 * Soft-enforcement: Ward/Commune is optional if unknown; preserves optional map area coordinates cleanly.
 */
export function formatStandardLivingLocation(params: {
  scope: 'vn' | 'overseas';
  provinceLabel: string;
  wardName?: string;
  overseasCity?: string;
  lat?: number | null;
  lng?: number | null;
  includeCoords?: boolean;
}): string {
  const prov = formatCleanLocationLabel(params.provinceLabel).trim();
  if (params.scope === 'overseas') {
    const city = formatCleanLocationLabel(params.overseasCity).trim();
    const label = [city, prov].filter(Boolean).join(', ');
    return label.slice(0, LIMITS.provinceMax);
  }

  const ward = formatCleanLocationLabel(params.wardName).trim();
  if (!prov && !ward) return '';

  // Auto-attach sub-location coordinates if user selected a known ward inside a merged province and didn't pass coords
  let lat = params.lat ?? null;
  let lng = params.lng ?? null;
  const shouldIncludeCoords = Boolean(params.includeCoords && lat !== null && lng !== null);

  if (shouldIncludeCoords) {
    return formatLivingLocationWithPin({
      wardOrArea: ward,
      provinceName: prov,
      lat,
      lng,
      includeCoords: true,
    });
  }

  const combined = [ward, prov].filter(Boolean).join(', ');
  return combined.slice(0, LIMITS.provinceMax);
}

/**
 * Finds known coordinates for a selected 2025 Ward + Province (used to center mini-map or auto-pin).
 */
export function resolveWardCenterCoords(
  wardName: string,
  provinceKey?: string
): { lat: number; lng: number } | null {
  const sub = matchSubLocation(wardName);
  if (sub && (!provinceKey || sub.parent2025Key === provinceKey)) {
    return { lat: sub.lat, lng: sub.lng };
  }
  if (provinceKey) {
    const prov = PROVINCE_2025_BY_KEY.get(provinceKey);
    if (prov) return { lat: prov.lat, lng: prov.lng };
  }
  return null;
}

export interface ProvinceSearchOption {
  key: string;
  label: string;
  shortLabel: string;
  mergedHint?: string;
  isOverseas: boolean;
}

export function searchProvincesAndCountries(
  query: string,
  scope: 'vn' | 'overseas'
): ProvinceSearchOption[] {
  const list = scope === 'overseas' ? OVERSEAS_COUNTRIES : VIETNAM_34_PROVINCES_2025;
  const qNorm = stripVietnameseDiacritics(query);

  const mapped: ProvinceSearchOption[] = list.map((u) => ({
    key: u.key,
    label: u.label,
    shortLabel: u.shortLabel,
    mergedHint: u.mergedFromLabels ? `Gồm: ${u.mergedFromLabels.join(', ')}` : undefined,
    isOverseas: u.macroRegion === 'nuoc_ngoai',
  }));

  if (!qNorm) return mapped;

  return mapped.filter((opt, idx) => {
    const unit = list[idx];
    const hay = stripVietnameseDiacritics(
      `${unit.label} ${unit.shortLabel} ${unit.aliases.join(' ')} ${(unit.mergedFromLabels ?? []).join(' ')}`
    );
    return hay.includes(qNorm);
  });
}

// ---------------------------------------------------------------------------
// 2-TIER STATISTICS AGGREGATION (StatsView + Analytics)
// ---------------------------------------------------------------------------

export interface TwoTierWardStatRow {
  wardLabel: string;
  isOfficial: boolean;
  isUnspecified: boolean;
  count: number;
  members: Member[];
}

export interface TwoTierProvinceStatRow {
  key: string;
  provinceLabel: string;
  isOverseas: boolean;
  isUnmapped: boolean;
  legacySubLabels: string[];
  count: number;
  members: Member[];
  wards: TwoTierWardStatRow[];
  specifiedWardCount: number;
}

export interface TwoTierLocationStatsSummary {
  standard: AdminDivisionStandard;
  rows: TwoTierProvinceStatRow[];
  totalMembers: number;
  standard2TierCount: number;
  provinceOnlyCount: number;
  customWardCount: number;
  overseasCount: number;
  unrecognizedCount: number;
  emptyCount: number;
}

/**
 * Clean 2-tier Province -> Ward statistics aggregator for `StatsView`.
 * Eliminates raw string fragmentation ("HCM" vs "TP. Hồ Chí Minh" vs "| 10.34,107.08")
 * and unlocks expandable Ward/Commune sub-breakdowns inside every province!
 */
export function aggregateTwoTierProvinceStats(
  members: Member[],
  standard: AdminDivisionStandard = 'vn_2025'
): TwoTierLocationStatsSummary {
  const active = members.filter((m) => !m.isDeleted);

  const buckets = new Map<
    string,
    {
      key: string;
      provinceLabel: string;
      isOverseas: boolean;
      isUnmapped: boolean;
      legacySet: Set<string>;
      members: Member[];
      wardMap: Map<string, { wardLabel: string; isOfficial: boolean; isUnspecified: boolean; members: Member[] }>;
    }
  >();

  let standard2TierCount = 0;
  let provinceOnlyCount = 0;
  let customWardCount = 0;
  let overseasCount = 0;
  let unrecognizedCount = 0;
  let emptyCount = 0;

  const ensureBucket = (key: string, provinceLabel: string, isOverseas: boolean, isUnmapped: boolean) => {
    const existing = buckets.get(key);
    if (existing) return existing;
    const created = {
      key,
      provinceLabel,
      isOverseas,
      isUnmapped,
      legacySet: new Set<string>(),
      members: [] as Member[],
      wardMap: new Map<
        string,
        { wardLabel: string; isOfficial: boolean; isUnspecified: boolean; members: Member[] }
      >(),
    };
    buckets.set(key, created);
    return created;
  };

  for (const m of active) {
    const parsed25 = parseTwoTierLivingLocation(m.province);

    if (parsed25.status === 'empty') {
      emptyCount += 1;
      const b = ensureBucket('__empty__', 'Chưa cập nhật', false, true);
      b.members.push(m);
      continue;
    }

    if (parsed25.status === 'unrecognized') {
      unrecognizedCount += 1;
      const b = ensureBucket(`__raw_${stripVietnameseDiacritics(parsed25.cleanDisplay)}`, parsed25.cleanDisplay, false, true);
      b.members.push(m);
      continue;
    }

    if (parsed25.status === 'standard_2tier') standard2TierCount += 1;
    else if (parsed25.status === 'province_only') provinceOnlyCount += 1;
    else if (parsed25.status === 'custom_ward') customWardCount += 1;
    else if (parsed25.status === 'overseas') overseasCount += 1;

    // Resolve Level 1 bucket based on chosen standard (vn_2025 vs legacy_63)
    const geoForStandard = matchGeoUnit(parsed25.cleanDisplay, standard);
    const level1Key = geoForStandard?.unit.key ?? parsed25.provinceKey ?? '__other__';
    const level1Label = geoForStandard?.unit.label ?? parsed25.provinceLabel;
    const isOverseas = (geoForStandard?.unit.macroRegion ?? (parsed25.scope === 'overseas' ? 'nuoc_ngoai' : 'bac')) === 'nuoc_ngoai';

    const bucket = ensureBucket(level1Key, level1Label, isOverseas, false);
    bucket.members.push(m);

    if (
      standard === 'vn_2025' &&
      geoForStandard &&
      geoForStandard.legacyUnit.label !== geoForStandard.unit.label
    ) {
      bucket.legacySet.add(geoForStandard.legacyUnit.label);
    }

    // Level 2: Ward / Commune / Overseas City breakdown
    const wardLabel = isOverseas
      ? parsed25.overseasCity || 'Chưa ghi thành phố / bang'
      : parsed25.wardName || 'Chưa rõ Phường/Xã';
    const isUnspecified = isOverseas ? !parsed25.overseasCity : !parsed25.wardName;
    const isOfficial = !isOverseas && parsed25.isOfficialWard;
    const wardKey = isUnspecified ? '__unspecified__' : stripVietnameseDiacritics(wardLabel);

    const wEntry = bucket.wardMap.get(wardKey);
    if (wEntry) {
      wEntry.members.push(m);
    } else {
      bucket.wardMap.set(wardKey, {
        wardLabel,
        isOfficial,
        isUnspecified,
        members: [m],
      });
    }
  }

  const rows: TwoTierProvinceStatRow[] = Array.from(buckets.values())
    .map((b) => {
      const wards: TwoTierWardStatRow[] = Array.from(b.wardMap.values())
        .map((w) => ({
          wardLabel: w.wardLabel,
          isOfficial: w.isOfficial,
          isUnspecified: w.isUnspecified,
          count: w.members.length,
          members: w.members,
        }))
        .sort((a, bRow) => {
          if (a.isUnspecified !== bRow.isUnspecified) return a.isUnspecified ? 1 : -1;
          return bRow.count - a.count || a.wardLabel.localeCompare(bRow.wardLabel, 'vi');
        });

      const specifiedWardCount = wards
        .filter((w) => !w.isUnspecified)
        .reduce((s, w) => s + w.count, 0);

      return {
        key: b.key,
        provinceLabel: b.provinceLabel,
        isOverseas: b.isOverseas,
        isUnmapped: b.isUnmapped,
        legacySubLabels: Array.from(b.legacySet).sort((a, c) => a.localeCompare(c, 'vi')),
        count: b.members.length,
        members: b.members,
        wards,
        specifiedWardCount,
      };
    })
    .sort((a, b) => {
      if (a.key === '__empty__') return 1;
      if (b.key === '__empty__') return -1;
      if (a.isUnmapped !== b.isUnmapped) return a.isUnmapped ? 1 : -1;
      return b.count - a.count || a.provinceLabel.localeCompare(b.provinceLabel, 'vi');
    });

  return {
    standard,
    rows,
    totalMembers: active.length,
    standard2TierCount,
    provinceOnlyCount,
    customWardCount,
    overseasCount,
    unrecognizedCount,
    emptyCount,
  };
}

// ---------------------------------------------------------------------------
// ADMIN BATCH DATA HYGIENE & STANDARDIZATION REPORT
// ---------------------------------------------------------------------------

export interface LocationStandardizationSuggestion {
  member: Member;
  currentRaw: string;
  currentClean: string;
  suggestedValue: string;
  suggestedClean: string;
  category: 'auto_upgrade' | 'missing_ward' | 'unrecognized';
  reason: string;
}

export interface BatchLocationHygieneReport {
  totalLivingEvaluated: number;
  alreadyStandard2Tier: number;
  autoUpgradeItems: LocationStandardizationSuggestion[];
  missingWardItems: LocationStandardizationSuggestion[];
  unrecognizedItems: LocationStandardizationSuggestion[];
}

/**
 * Scans living members' `province` field to produce an actionable Admin Data Hygiene report:
 * - `autoUpgradeItems`: Non-standard / shorthand / legacy 63 province values that can be safely upgraded 1-click to official 2025 format (preserving any GPS pin!)
 * - `missingWardItems`: Valid 2025 province only (soft-valid, optional to enrich with Ward/Commune)
 * - `unrecognizedItems`: Free text that could not be recognized as any province or country
 */
export function buildBatchLocationHygieneReport(members: Member[]): BatchLocationHygieneReport {
  const living = members.filter((m) => !m.isDeleted && m.isLiving);

  let alreadyStandard2Tier = 0;
  const autoUpgradeItems: LocationStandardizationSuggestion[] = [];
  const missingWardItems: LocationStandardizationSuggestion[] = [];
  const unrecognizedItems: LocationStandardizationSuggestion[] = [];

  for (const m of living) {
    const raw = (m.province ?? '').trim();
    if (!raw) continue;

    const parsed = parseTwoTierLivingLocation(raw);
    if (parsed.status === 'empty') continue;

    if (parsed.status === 'unrecognized') {
      unrecognizedItems.push({
        member: m,
        currentRaw: raw,
        currentClean: parsed.cleanDisplay,
        suggestedValue: raw,
        suggestedClean: parsed.cleanDisplay,
        category: 'unrecognized',
        reason: `Không nhận diện được Tỉnh/TP hoặc Quốc gia từ "${parsed.cleanDisplay}"`,
      });
      continue;
    }

    const formattedTarget = formatStandardLivingLocation({
      scope: parsed.scope === 'overseas' ? 'overseas' : 'vn',
      provinceLabel: parsed.provinceLabel,
      wardName: parsed.wardName,
      overseasCity: parsed.overseasCity,
      lat: parsed.lat,
      lng: parsed.lng,
      includeCoords: parsed.hasCustomCoords,
    });

    const targetClean = formatCleanLocationLabel(formattedTarget);
    const currentClean = formatCleanLocationLabel(raw);

    if (currentClean !== targetClean) {
      let reason = 'Chuẩn hóa tên địa danh theo chuẩn 34 Tỉnh/TP 2025';
      if (parsed.legacyProvinceLabel) {
        reason = `Quy đổi từ địa danh cũ (${parsed.legacyProvinceLabel}) sang ${parsed.provinceLabel}`;
      } else if (parsed.isOfficialWard) {
        reason = `Chuẩn hóa đủ 2 cấp: ${parsed.wardName}, ${parsed.provinceLabel}`;
      }

      autoUpgradeItems.push({
        member: m,
        currentRaw: raw,
        currentClean,
        suggestedValue: formattedTarget,
        suggestedClean: targetClean,
        category: 'auto_upgrade',
        reason,
      });
    } else if (parsed.status === 'standard_2tier' || parsed.status === 'overseas') {
      alreadyStandard2Tier += 1;
    } else if (parsed.status === 'province_only' || parsed.status === 'custom_ward') {
      missingWardItems.push({
        member: m,
        currentRaw: raw,
        currentClean,
        suggestedValue: formattedTarget,
        suggestedClean: targetClean,
        category: 'missing_ward',
        reason:
          parsed.status === 'province_only'
            ? `Đã chuẩn Tỉnh (${parsed.provinceLabel}), chưa bổ sung Phường/Xã`
            : `Phường/Xã "${parsed.wardName}" chưa khớp tên chính thức 2025`,
      });
    }
  }

  return {
    totalLivingEvaluated: living.length,
    alreadyStandard2Tier,
    autoUpgradeItems,
    missingWardItems,
    unrecognizedItems,
  };
}
