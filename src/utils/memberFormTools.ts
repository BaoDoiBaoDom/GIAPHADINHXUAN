import type { Gender, LineageInfo, Marriage, Member } from '../types/genealogy';
import { convertLunar2Solar, convertSolar2Lunar } from './lunar';
import { normalizeVietnamese } from './genealogy';
import { LIMITS } from './validation';

export interface QuickCreatedRelativePayload {
  role: 'father' | 'mother' | 'spouse' | 'child';
  member: Member;
  marriage?: Marriage;
}

export interface MemberFormFamilyOps {
  linkedExistingChildIds?: string[];
  unlinkedChildIds?: string[];
  quickCreatedRelatives?: QuickCreatedRelativePayload[];
}

export interface ParsedFlexibleDate {
  day?: number;
  month?: number;
  year?: number;
  normalizedDate: string;
  isFullDate: boolean;
}

export function parseFlexibleDateInput(raw: string): ParsedFlexibleDate {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { normalizedDate: '', isFullDate: false };
  }

  // Case 1: Pure 4-digit year e.g. "1978"
  const pureYear = trimmed.match(/^(\d{4})$/);
  if (pureYear) {
    const year = Number(pureYear[1]);
    if (year >= 1500 && year <= 2150) {
      return { year, normalizedDate: '', isFullDate: false };
    }
    return { normalizedDate: trimmed, isFullDate: false };
  }

  // Case 2: ISO yyyy-mm-dd or yyyy/mm/dd
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(day, month, year)) {
      return {
        day,
        month,
        year,
        normalizedDate: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
        isFullDate: true,
      };
    }
  }

  // Case 3: Vietnamese dd/mm/yyyy or dd-mm-yyyy or dd.mm.yyyy
  const vnMatch = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (vnMatch) {
    const day = Number(vnMatch[1]);
    const month = Number(vnMatch[2]);
    const year = Number(vnMatch[3]);
    if (isValidCalendarDate(day, month, year)) {
      return {
        day,
        month,
        year,
        normalizedDate: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
        isFullDate: true,
      };
    }
  }

  // Fallback: extract any 4-digit plausible year embedded in text (e.g. "05/1975")
  const fallbackYear = trimmed.match(/\b(1[5-9]\d{2}|20\d{2}|21[0-4]\d)\b/);
  return {
    year: fallbackYear ? Number(fallbackYear[1]) : undefined,
    normalizedDate: trimmed,
    isFullDate: false,
  };
}

function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (year < 1500 || year > 2150 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

export interface AutoLunarDeathResult {
  deathYear: number;
  normalizedSolar: string;
  lunarMemorialDate: string;
  isLunarLeapDeath: boolean;
  lunarYear: number;
}

/**
 * Parses a Vietnamese Solar death date (dd/mm/yyyy or yyyy-mm-dd) and automatically
 * converts it to the Vietnamese Lunar memorial date (DD/MM ÂL + leap month flag).
 */
export function autoConvertSolarDeathToLunar(solarText: string): AutoLunarDeathResult | null {
  const parsed = parseFlexibleDateInput(solarText);
  if (!parsed.isFullDate || !parsed.day || !parsed.month || !parsed.year) {
    return null;
  }
  if (parsed.year < 1600 || parsed.year > 2150) {
    return null;
  }
  const lunar = convertSolar2Lunar(parsed.day, parsed.month, parsed.year, 7);
  if (!lunar || lunar.day < 1 || lunar.month < 1) return null;

  const dd = String(lunar.day).padStart(2, '0');
  const mm = String(lunar.month).padStart(2, '0');
  return {
    deathYear: parsed.year,
    normalizedSolar: parsed.normalizedDate,
    lunarMemorialDate: `${dd}/${mm} ÂL`,
    isLunarLeapDeath: Boolean(lunar.leap),
    lunarYear: lunar.year,
  };
}

// ---------------------------------------------------------------------------
// Bidirectional Solar <-> Lunar Date Helpers (Birth & Death, <= 40 chars)
// ---------------------------------------------------------------------------

export interface ParsedLunarInput {
  day?: number;
  month?: number;
  year?: number;
  isLeap: boolean;
  isFullDate: boolean;
  normalizedShort: string; // e.g. "15/08 ÂL"
  normalizedFull: string; // e.g. "15/08/1940 ÂL" or "15/08 ÂL"
}

export function parseFlexibleLunarInput(raw: string, explicitLeap = false): ParsedLunarInput {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { isLeap: explicitLeap, isFullDate: false, normalizedShort: '', normalizedFull: '' };
  }
  const hasLeapWord = explicitLeap || /nhuận|nhuan/i.test(trimmed);
  const stripped = trimmed
    .replace(/\((?:nhuận|nhuan|âm\s*lịch|am\s*lich|âl|al)\)/gi, ' ')
    .replace(/(?:^|[\s,()\-–]|(?<=\d))(?:âm\s*lịch|am\s*lich|nhuận|nhuan|âl|al)(?=$|[\s,()\-–.])/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const fullMatch = stripped.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})$/);
  if (fullMatch) {
    const day = Number(fullMatch[1]);
    const month = Number(fullMatch[2]);
    const year = Number(fullMatch[3]);
    if (day >= 1 && day <= 30 && month >= 1 && month <= 12 && year >= 1500 && year <= 2150) {
      const dd = String(day).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      const leapSuffix = hasLeapWord ? ' nhuận' : '';
      return {
        day,
        month,
        year,
        isLeap: hasLeapWord,
        isFullDate: true,
        normalizedShort: `${dd}/${mm}${leapSuffix} ÂL`,
        normalizedFull: `${dd}/${mm}/${year}${leapSuffix} ÂL`,
      };
    }
  }

  const dmMatch = stripped.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})$/);
  if (dmMatch) {
    const day = Number(dmMatch[1]);
    const month = Number(dmMatch[2]);
    if (day >= 1 && day <= 30 && month >= 1 && month <= 12) {
      const dd = String(day).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      const leapSuffix = hasLeapWord ? ' nhuận' : '';
      return {
        day,
        month,
        isLeap: hasLeapWord,
        isFullDate: false,
        normalizedShort: `${dd}/${mm}${leapSuffix} ÂL`,
        normalizedFull: `${dd}/${mm}${leapSuffix} ÂL`,
      };
    }
  }

  const pureYear = stripped.match(/^(\d{4})$/);
  if (pureYear) {
    const year = Number(pureYear[1]);
    if (year >= 1500 && year <= 2150) {
      return {
        year,
        isLeap: hasLeapWord,
        isFullDate: false,
        normalizedShort: `${year} ÂL`,
        normalizedFull: `${year} ÂL`,
      };
    }
  }

  return {
    isLeap: hasLeapWord,
    isFullDate: false,
    normalizedShort: trimmed,
    normalizedFull: trimmed,
  };
}

export interface AutoSolarToLunarResult {
  solarDate: string;
  solarYear: number;
  lunarDay: number;
  lunarMonth: number;
  lunarYear: number;
  isLeap: boolean;
  lunarShort: string;
  lunarFull: string;
}

/**
 * Converts a full Vietnamese Solar date (DD/MM/YYYY or YYYY-MM-DD) to Vietnamese Lunar date (GMT+7).
 */
export function autoConvertSolarToLunarText(solarText: string): AutoSolarToLunarResult | null {
  const parsed = parseFlexibleDateInput(solarText);
  if (!parsed.isFullDate || !parsed.day || !parsed.month || !parsed.year) {
    return null;
  }
  if (parsed.year < 1600 || parsed.year > 2150) {
    return null;
  }
  const lunar = convertSolar2Lunar(parsed.day, parsed.month, parsed.year, 7);
  if (!lunar || lunar.day < 1 || lunar.month < 1) return null;

  const dd = String(lunar.day).padStart(2, '0');
  const mm = String(lunar.month).padStart(2, '0');
  const leapSuffix = lunar.leap ? ' nhuận' : '';
  return {
    solarDate: parsed.normalizedDate,
    solarYear: parsed.year,
    lunarDay: lunar.day,
    lunarMonth: lunar.month,
    lunarYear: lunar.year,
    isLeap: Boolean(lunar.leap),
    lunarShort: `${dd}/${mm}${leapSuffix} ÂL`,
    lunarFull: `${dd}/${mm}/${lunar.year}${leapSuffix} ÂL`,
  };
}

export interface AutoLunarToSolarResult {
  solarDate: string;
  solarYear: number;
  lunarDay: number;
  lunarMonth: number;
  lunarYear: number;
  isLeap: boolean;
  usedLeapFallback: boolean;
  clampedTo29: boolean;
  normalizedLunarShort: string;
  normalizedLunarFull: string;
}

/**
 * Converts a Vietnamese Lunar date with year (e.g. "15/08/1940 ÂL" or "15/08" + fallbackYear)
 * into the corresponding Gregorian Solar date (DD/MM/YYYY, GMT+7).
 */
export function autoConvertLunarToSolar(
  lunarText: string,
  options?: { isLeap?: boolean; fallbackYear?: number }
): AutoLunarToSolarResult | null {
  const parsed = parseFlexibleLunarInput(lunarText, Boolean(options?.isLeap));
  const year = parsed.year ?? options?.fallbackYear;
  if (!parsed.day || !parsed.month || !year) return null;
  if (year < 1600 || year > 2150) return null;

  let isLeapActual = parsed.isLeap;
  let usedLeapFallback = false;
  let solar = convertLunar2Solar(parsed.day, parsed.month, year, isLeapActual, 7);
  if (!solar && isLeapActual) {
    solar = convertLunar2Solar(parsed.day, parsed.month, year, false, 7);
    usedLeapFallback = true;
    isLeapActual = false;
  }
  if (!solar) return null;

  let clampedTo29 = false;
  let finalLunarDay = parsed.day;
  if (parsed.day === 30) {
    const verify = convertSolar2Lunar(solar.day, solar.month, solar.year, 7);
    if (verify.month !== parsed.month || verify.day !== 30) {
      const clamped = convertLunar2Solar(29, parsed.month, year, isLeapActual, 7);
      if (clamped) {
        solar = clamped;
        finalLunarDay = 29;
        clampedTo29 = true;
      }
    }
  }

  const sDd = String(solar.day).padStart(2, '0');
  const sMm = String(solar.month).padStart(2, '0');
  const lDd = String(finalLunarDay).padStart(2, '0');
  const lMm = String(parsed.month).padStart(2, '0');
  const leapSuffix = isLeapActual ? ' nhuận' : '';

  return {
    solarDate: `${sDd}/${sMm}/${solar.year}`,
    solarYear: solar.year,
    lunarDay: finalLunarDay,
    lunarMonth: parsed.month,
    lunarYear: year,
    isLeap: isLeapActual,
    usedLeapFallback,
    clampedTo29,
    normalizedLunarShort: `${lDd}/${lMm}${leapSuffix} ÂL`,
    normalizedLunarFull: `${lDd}/${lMm}/${year}${leapSuffix} ÂL`,
  };
}

export interface UnpackedBirthDate {
  solarText: string;
  lunarText: string;
  isLunarLeap: boolean;
  inferredBirthYear?: number;
}

/**
 * Unpacks Firestore `birthDate` into separate Solar and Lunar display/edit values.
 * Supports:
 * - "15/08/1986" -> solar="15/08/1986", lunar=""
 * - "15/08/1986 (10/07 ÂL)" -> solar="15/08/1986", lunar="10/07 ÂL"
 * - "25/01/1951 (18/12/1950 ÂL)" -> solar="25/01/1951", lunar="18/12/1950 ÂL"
 * - "15/07/1940 ÂL" -> solar="", lunar="15/07/1940 ÂL"
 * - "15/07 ÂL" -> solar="", lunar="15/07 ÂL"
 * - empty + birthYear=1986 -> solar="1986", lunar=""
 */
export function unpackBirthDateSolarAndLunar(
  birthDate?: string,
  birthYear?: number
): UnpackedBirthDate {
  const raw = (birthDate ?? '').trim();
  if (!raw) {
    return {
      solarText: birthYear ? String(birthYear) : '',
      lunarText: '',
      isLunarLeap: false,
      inferredBirthYear: birthYear,
    };
  }

  // Pattern 1: "SolarPart (LunarPart ÂL)"
  const combinedMatch = raw.match(/^(.+?)\s*\(([^()]*?(?:ÂL|AL|âm lịch|am lich)[^()]*)\)$/i);
  if (combinedMatch) {
    const solarPart = combinedMatch[1].trim();
    const lunarPart = combinedMatch[2].trim();
    const parsedSolar = parseFlexibleDateInput(solarPart);
    const parsedLunar = parseFlexibleLunarInput(lunarPart);
    return {
      solarText: solarPart,
      lunarText: lunarPart,
      isLunarLeap: parsedLunar.isLeap,
      inferredBirthYear: parsedSolar.year ?? parsedLunar.year ?? birthYear,
    };
  }

  // Pattern 2: Pure Lunar string ("15/07/1940 ÂL", "15/07 ÂL", "1940 ÂL")
  if (/(?:ÂL|AL|âm lịch|am lich)/i.test(raw)) {
    const parsedLunar = parseFlexibleLunarInput(raw);
    return {
      solarText: '',
      lunarText: raw,
      isLunarLeap: parsedLunar.isLeap,
      inferredBirthYear: parsedLunar.year ?? birthYear,
    };
  }

  // Pattern 3: Pure Solar string
  const parsedSolar = parseFlexibleDateInput(raw);
  return {
    solarText: raw,
    lunarText: '',
    isLunarLeap: false,
    inferredBirthYear: parsedSolar.year ?? birthYear,
  };
}

/**
 * Packs Solar + Lunar birth inputs into the Firestore-whitelisted `birthDate` (<= 40 chars)
 * and `birthYear` fields without requiring schema migration.
 */
export function packBirthDateSolarAndLunar(
  solarInput: string,
  lunarInput: string,
  isLunarLeap = false
): { birthDate?: string; birthYear?: number } {
  const cleanSolar = (solarInput ?? '').trim();
  const cleanLunar = (lunarInput ?? '').trim();

  const parsedSolar = parseFlexibleDateInput(cleanSolar);
  const parsedLunar = parseFlexibleLunarInput(cleanLunar, isLunarLeap);

  const solarDisplay =
    parsedSolar.isFullDate
      ? parsedSolar.normalizedDate
      : parsedSolar.normalizedDate || (parsedSolar.year ? String(parsedSolar.year) : '');

  const lunarDisplay = cleanLunar
    ? parsedLunar.isFullDate
      ? parsedLunar.normalizedFull
      : parsedLunar.normalizedShort
    : '';

  // Compute canonical birthYear (prefer Solar year; fall back to converted Solar year from Lunar, then Lunar year)
  let resolvedYear = parsedSolar.year;
  if (resolvedYear === undefined && cleanLunar) {
    if (parsedLunar.isFullDate && parsedLunar.year) {
      const converted = autoConvertLunarToSolar(cleanLunar, { isLeap: parsedLunar.isLeap });
      resolvedYear = converted?.solarYear ?? parsedLunar.year;
    } else if (parsedLunar.year) {
      resolvedYear = parsedLunar.year;
    }
  }

  // Both Solar and Lunar provided
  if (solarDisplay && lunarDisplay) {
    // Keep compact within 40 chars: drop lunar year inside parentheses if identical to solar year
    const compactLunar =
      parsedLunar.isFullDate && parsedSolar.year && parsedLunar.year === parsedSolar.year
        ? parsedLunar.normalizedShort
        : lunarDisplay;
    const combined = `${solarDisplay} (${compactLunar})`;
    if (combined.length <= LIMITS.dateStrMax) {
      return { birthDate: combined, birthYear: resolvedYear };
    }
    // Ultra-compact fallback without "nhuận" word if ever > 40 chars
    const tighter = `${solarDisplay} (${parsedLunar.normalizedShort.replace(' nhuận', 'N')})`.slice(
      0,
      LIMITS.dateStrMax
    );
    return { birthDate: tighter, birthYear: resolvedYear };
  }

  // Only Lunar provided (very common in historical Vietnamese genealogies!)
  if (lunarDisplay) {
    return {
      birthDate: lunarDisplay.slice(0, LIMITS.dateStrMax),
      birthYear: resolvedYear,
    };
  }

  // Only Solar provided (preserve exact existing behavior: pure year stores only birthYear, full/partial stores birthDate)
  if (cleanSolar) {
    return {
      birthDate: parsedSolar.normalizedDate ? parsedSolar.normalizedDate.slice(0, LIMITS.dateStrMax) : undefined,
      birthYear: resolvedYear,
    };
  }

  return { birthDate: undefined, birthYear: undefined };
}

// ---------------------------------------------------------------------------
// Backward-compatible structured packers within existing Firestore whitelist
// ---------------------------------------------------------------------------

const COURTESY_MARKER = 'Tự/Pháp danh:';
const ACADEMIC_MARKER = 'Học vị:';
const ZALO_REGEX = /^\[Zalo:\s*([^\]]+)\]\s*/i;

export function unpackOtherNameAndCourtesy(raw?: string): {
  otherName: string;
  courtesyName: string;
} {
  const text = (raw ?? '').trim();
  if (!text) return { otherName: '', courtesyName: '' };

  const idx = text.indexOf(COURTESY_MARKER);
  if (idx === -1) {
    return { otherName: text, courtesyName: '' };
  }
  const before = text
    .slice(0, idx)
    .replace(/[·|•,-]\s*$/, '')
    .trim();
  const after = text.slice(idx + COURTESY_MARKER.length).trim();
  return {
    otherName: before,
    courtesyName: after,
  };
}

export function packOtherNameAndCourtesy(otherName: string, courtesyName: string): string {
  const a = otherName.trim();
  const b = courtesyName.trim();
  if (!a && !b) return '';
  if (!b) return a.slice(0, LIMITS.otherNameMax);
  const suffix = `${COURTESY_MARKER} ${b}`;
  if (!a) return suffix.slice(0, LIMITS.otherNameMax);
  return `${a} · ${suffix}`.slice(0, LIMITS.otherNameMax);
}

export function unpackAcademicAndOccupation(raw?: string): {
  academicTitle: string;
  occupation: string;
} {
  const text = (raw ?? '').trim();
  if (!text) return { academicTitle: '', occupation: '' };

  if (text.startsWith(ACADEMIC_MARKER)) {
    const rest = text.slice(ACADEMIC_MARKER.length).trim();
    const sepIdx = rest.indexOf('·');
    if (sepIdx === -1) {
      return { academicTitle: rest, occupation: '' };
    }
    return {
      academicTitle: rest.slice(0, sepIdx).trim(),
      occupation: rest.slice(sepIdx + 1).trim(),
    };
  }
  return { academicTitle: '', occupation: text };
}

export function packAcademicAndOccupation(academicTitle: string, occupation: string): string {
  const deg = academicTitle.trim();
  const job = occupation.trim();
  if (!deg && !job) return '';
  if (!deg) return job.slice(0, LIMITS.occupationMax);
  const prefix = `${ACADEMIC_MARKER} ${deg}`;
  if (!job) return prefix.slice(0, LIMITS.occupationMax);
  return `${prefix} · ${job}`.slice(0, LIMITS.occupationMax);
}

export function unpackZaloAndNotes(internalNotes?: string): {
  zalo: string;
  notes: string;
} {
  const text = (internalNotes ?? '').trim();
  if (!text) return { zalo: '', notes: '' };
  const match = text.match(ZALO_REGEX);
  if (!match) {
    return { zalo: '', notes: text };
  }
  return {
    zalo: match[1].trim(),
    notes: text.slice(match[0].length).trim(),
  };
}

export function packZaloAndNotes(zalo: string, notes: string): string {
  const cleanZalo = zalo.trim();
  const cleanNotes = notes.trim();
  if (!cleanZalo && !cleanNotes) return '';
  if (!cleanZalo) return cleanNotes.slice(0, LIMITS.internalNotesMax);
  const tag = `[Zalo: ${cleanZalo}]`;
  if (!cleanNotes) return tag.slice(0, LIMITS.internalNotesMax);
  return `${tag}\n${cleanNotes}`.slice(0, LIMITS.internalNotesMax);
}

// ---------------------------------------------------------------------------
// Smart GAS-aligned Auto-Inference (Đời, Chi nhánh, Con thứ, Cha/Mẹ đồng cặp)
// ---------------------------------------------------------------------------

export interface FatherAutoSuggestion {
  suggestedGeneration: number;
  suggestedBranch: string;
  suggestedMotherId?: string;
  suggestedMotherName?: string;
}

export interface RelativeAutoInferenceInput {
  fatherId?: string;
  motherId?: string;
  spouseId?: string;
  existingSpouseIds?: string[];
  linkedChildIds?: string[];
  attachAsParentOfId?: string;
  birthYear?: number;
  editingMemberId?: string;
  members: Member[];
  marriages: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
}

export interface RelativeAutoInferenceResult {
  hasLinkedSource: boolean;
  suggestedGeneration?: number;
  suggestedBranch?: string;
  sourceRole?: 'father' | 'mother' | 'spouse' | 'child';
  sourceMemberId?: string;
  sourceMemberName?: string;
  sourceDescription?: string;
  suggestedMotherId?: string;
  suggestedMotherName?: string;
  suggestedFatherId?: string;
  suggestedFatherName?: string;
  suggestedBirthOrder?: number;
  siblingCount: number;
}

function clampGeneration(val: number): number {
  return Math.min(30, Math.max(1, Math.round(val)));
}

export function resolveEffectiveMemberGeneration(
  member: Member,
  lineageMap?: Record<string, LineageInfo>
): number {
  const lin = lineageMap?.[member.id];
  const candidate =
    lin?.effectiveDoi ??
    lin?.doi ??
    (member.generationOverride && member.generationOverride > 0
      ? member.generationOverride
      : undefined) ??
    (member.generation > 0 ? member.generation : undefined) ??
    1;
  return clampGeneration(candidate);
}

export function resolveEffectiveMemberBranch(
  member: Member,
  lineageMap?: Record<string, LineageInfo>
): string {
  const lin = lineageMap?.[member.id];
  const hasDx = Boolean(lineageMap && Object.values(lineageMap).some((v) => v.isBloodDinhXuan));
  const isExternal = Boolean(hasDx && lin && !lin.isBloodDinhXuan && !lin.isInLawDinhXuan);

  const direct = (member.branch ?? '').trim();
  const clanName = (lin?.dongHoName ?? '').trim();
  const isDefaultDx = (v: string) => {
    const n = normalizeVietnamese(v).replace(/\s+/g, ' ').trim();
    return (
      !n ||
      n === 'dinh xuan' ||
      n === 'ho dinh xuan' ||
      n === 'dong ho dinh xuan' ||
      n === 'toc dinh xuan' ||
      n === 'chinh toc dinh xuan'
    );
  };

  if (isExternal) {
    if (clanName && !isDefaultDx(clanName)) return clanName;
    if (direct && !isDefaultDx(direct)) return direct;
    return 'Hệ bên ngoại';
  }

  if (direct) return direct;
  if (clanName) return clanName;
  return '';
}

function getUniqueSpouseByGender(
  member: Member,
  targetGender: Gender,
  activeById: Map<string, Member>,
  marriages: Marriage[]
): Member | undefined {
  const spouseIdSet = new Set<string>();
  for (const sid of member.spouseIds ?? []) {
    const sp = activeById.get(sid);
    if (sp && sp.gender === targetGender) spouseIdSet.add(sp.id);
  }
  for (const mr of marriages) {
    if (mr.husbandId === member.id && activeById.has(mr.wifeId)) {
      const sp = activeById.get(mr.wifeId)!;
      if (sp.gender === targetGender) spouseIdSet.add(sp.id);
    } else if (mr.wifeId === member.id && activeById.has(mr.husbandId)) {
      const sp = activeById.get(mr.husbandId)!;
      if (sp.gender === targetGender) spouseIdSet.add(sp.id);
    }
  }
  if (spouseIdSet.size !== 1) return undefined;
  return activeById.get(Array.from(spouseIdSet)[0]);
}

function extractSortableBirthYear(member: Member): number | undefined {
  if (
    typeof member.birthYear === 'number' &&
    Number.isInteger(member.birthYear) &&
    member.birthYear >= 1500 &&
    member.birthYear <= 2150
  ) {
    return member.birthYear;
  }
  const parsed = parseFlexibleDateInput(member.birthDate ?? '');
  return parsed.year;
}

/**
 * Auto-detects `Con thứ` (`birthOrder`) from existing siblings sharing the same
 * Father or Mother. When a valid `birthYear` is given and siblings have known
 * birth years, computes the chronological birth rank; otherwise returns next rank.
 */
export function computeSuggestedBirthOrder(options: {
  fatherId?: string;
  motherId?: string;
  birthYear?: number;
  editingMemberId?: string;
  members: Member[];
}): { suggestedBirthOrder?: number; siblingCount: number } {
  const { fatherId, motherId, birthYear, editingMemberId, members } = options;
  if (!fatherId && !motherId) {
    return { suggestedBirthOrder: undefined, siblingCount: 0 };
  }

  const siblings = members.filter((m) => {
    if (m.isDeleted) return false;
    if (editingMemberId && m.id === editingMemberId) return false;
    const sameFather = Boolean(fatherId && m.fatherId === fatherId);
    const sameMother = Boolean(motherId && m.motherId === motherId);
    return sameFather || sameMother;
  });

  if (siblings.length === 0) {
    return { suggestedBirthOrder: 1, siblingCount: 0 };
  }

  const validBirthYear =
    typeof birthYear === 'number' &&
    Number.isInteger(birthYear) &&
    birthYear >= 1500 &&
    birthYear <= 2150
      ? birthYear
      : undefined;

  if (validBirthYear !== undefined) {
    const siblingYears = siblings.map((s) => extractSortableBirthYear(s));
    if (siblingYears.every((y): y is number => y !== undefined)) {
      const olderCount = siblingYears.filter((y) => y < validBirthYear).length;
      return {
        suggestedBirthOrder: Math.min(30, olderCount + 1),
        siblingCount: siblings.length,
      };
    }
  }

  const maxOrder = siblings.reduce(
    (max, s) => Math.max(max, typeof s.birthOrder === 'number' && s.birthOrder > 0 ? s.birthOrder : 0),
    0
  );
  return {
    suggestedBirthOrder: Math.min(30, Math.max(siblings.length, maxOrder) + 1),
    siblingCount: siblings.length,
  };
}

/**
 * Unified GAS-parity auto-inference engine:
 * Priority: Father (+1) -> Mother (+1) -> Spouse (same gen) -> Linked Children (-1).
 * Infers generation, branch, paired parent (if unique spouse), and sibling birth order.
 */
export function computeRelativeAutoInference(
  input: RelativeAutoInferenceInput
): RelativeAutoInferenceResult {
  const activeById = new Map<string, Member>();
  for (const m of input.members) {
    if (!m.isDeleted) activeById.set(m.id, m);
  }

  const father = input.fatherId ? activeById.get(input.fatherId) : undefined;
  const mother = input.motherId ? activeById.get(input.motherId) : undefined;
  const spouseCandidateId =
    input.spouseId ||
    (input.existingSpouseIds ?? []).find((sid) => activeById.has(sid));
  const spouse = spouseCandidateId ? activeById.get(spouseCandidateId) : undefined;

  const childIdSet = new Set<string>();
  if (input.attachAsParentOfId && activeById.has(input.attachAsParentOfId)) {
    childIdSet.add(input.attachAsParentOfId);
  }
  for (const cid of input.linkedChildIds ?? []) {
    if (activeById.has(cid)) childIdSet.add(cid);
  }
  const linkedChildren = Array.from(childIdSet)
    .map((cid) => activeById.get(cid)!)
    .filter(Boolean);

  const birthOrderInfo = computeSuggestedBirthOrder({
    fatherId: father?.id,
    motherId: mother?.id,
    birthYear: input.birthYear,
    editingMemberId: input.editingMemberId,
    members: input.members,
  });

  // Auto-suggest paired spouse when only Father or only Mother is chosen
  const suggestedMother = father
    ? getUniqueSpouseByGender(father, 'female', activeById, input.marriages)
    : undefined;
  const suggestedFather = !father && mother
    ? getUniqueSpouseByGender(mother, 'male', activeById, input.marriages)
    : undefined;

  const hasDx = Boolean(
    input.lineageMap && Object.values(input.lineageMap).some((v) => v.isBloodDinhXuan)
  );
  const isDefaultDxBranch = (v?: string) => {
    const n = normalizeVietnamese(v ?? '').replace(/\s+/g, ' ').trim();
    return (
      !n ||
      n === 'dinh xuan' ||
      n === 'ho dinh xuan' ||
      n === 'dong ho dinh xuan' ||
      n === 'toc dinh xuan' ||
      n === 'chinh toc dinh xuan'
    );
  };
  const resolveExternalChildBranch = (candidate?: Member): string => {
    if (!candidate) return 'Hệ bên ngoại';
    const lin = input.lineageMap?.[candidate.id];
    const clan = (lin?.dongHoName ?? '').trim();
    if (clan && !isDefaultDxBranch(clan)) return clan;
    const raw = (candidate.branch ?? '').trim();
    if (raw && !isDefaultDxBranch(raw)) return raw;
    return 'Hệ bên ngoại';
  };

  if (father) {
    const fGen = resolveEffectiveMemberGeneration(father, input.lineageMap);
    const fatherLin = input.lineageMap?.[father.id];
    const fatherIsNonBloodDx = Boolean(hasDx && fatherLin && !fatherLin.isBloodDinhXuan);
    const fBranch = fatherIsNonBloodDx
      ? resolveExternalChildBranch(father)
      : resolveEffectiveMemberBranch(father, input.lineageMap) ||
        (mother ? resolveEffectiveMemberBranch(mother, input.lineageMap) : '');
    return {
      hasLinkedSource: true,
      suggestedGeneration: clampGeneration(fGen + 1),
      suggestedBranch: fBranch || undefined,
      sourceRole: 'father',
      sourceMemberId: father.id,
      sourceMemberName: father.fullName,
      sourceDescription: `theo Cha (${father.fullName})`,
      suggestedMotherId: suggestedMother?.id,
      suggestedMotherName: suggestedMother?.fullName,
      suggestedBirthOrder: birthOrderInfo.suggestedBirthOrder,
      siblingCount: birthOrderInfo.siblingCount,
    };
  }

  if (mother) {
    const mGen = resolveEffectiveMemberGeneration(mother, input.lineageMap);
    const motherLin = input.lineageMap?.[mother.id];
    // Child of a Đinh Xuân daughter (without a bloodline Đinh Xuân father) is Ngoại tộc (maternal)
    const childIsMaternalOnly = Boolean(
      hasDx &&
        motherLin &&
        (motherLin.isBloodDinhXuan || (!motherLin.isInLawDinhXuan && !motherLin.isBloodDinhXuan))
    );
    const mBranch = childIsMaternalOnly
      ? resolveExternalChildBranch(suggestedFather)
      : resolveEffectiveMemberBranch(mother, input.lineageMap);
    return {
      hasLinkedSource: true,
      suggestedGeneration: clampGeneration(mGen + 1),
      suggestedBranch: mBranch || undefined,
      sourceRole: 'mother',
      sourceMemberId: mother.id,
      sourceMemberName: mother.fullName,
      sourceDescription: `theo Mẹ (${mother.fullName})`,
      suggestedFatherId: suggestedFather?.id,
      suggestedFatherName: suggestedFather?.fullName,
      suggestedBirthOrder: birthOrderInfo.suggestedBirthOrder,
      siblingCount: birthOrderInfo.siblingCount,
    };
  }

  if (spouse) {
    const sGen = resolveEffectiveMemberGeneration(spouse, input.lineageMap);
    const sBranch = resolveEffectiveMemberBranch(spouse, input.lineageMap);
    return {
      hasLinkedSource: true,
      suggestedGeneration: clampGeneration(sGen),
      suggestedBranch: sBranch || undefined,
      sourceRole: 'spouse',
      sourceMemberId: spouse.id,
      sourceMemberName: spouse.fullName,
      sourceDescription: `theo Vợ/Chồng (${spouse.fullName})`,
      suggestedBirthOrder: birthOrderInfo.suggestedBirthOrder,
      siblingCount: birthOrderInfo.siblingCount,
    };
  }

  if (linkedChildren.length > 0) {
    let minChildGen = 30;
    let firstChildWithBranch: Member | undefined;
    for (const ch of linkedChildren) {
      const cGen = resolveEffectiveMemberGeneration(ch, input.lineageMap);
      if (cGen < minChildGen) minChildGen = cGen;
      if (!firstChildWithBranch && resolveEffectiveMemberBranch(ch, input.lineageMap)) {
        firstChildWithBranch = ch;
      }
    }
    const anchorChild = linkedChildren[0];
    const cBranch = firstChildWithBranch
      ? resolveEffectiveMemberBranch(firstChildWithBranch, input.lineageMap)
      : '';
    return {
      hasLinkedSource: true,
      suggestedGeneration: clampGeneration(minChildGen - 1),
      suggestedBranch: cBranch || undefined,
      sourceRole: 'child',
      sourceMemberId: anchorChild.id,
      sourceMemberName: anchorChild.fullName,
      sourceDescription: `theo Con (${anchorChild.fullName})`,
      suggestedBirthOrder: birthOrderInfo.suggestedBirthOrder,
      siblingCount: birthOrderInfo.siblingCount,
    };
  }

  return {
    hasLinkedSource: false,
    suggestedBirthOrder: birthOrderInfo.suggestedBirthOrder,
    siblingCount: birthOrderInfo.siblingCount,
  };
}

export function computeFatherAutoSuggestions(
  fatherId: string,
  members: Member[],
  marriages: Marriage[],
  lineageMap?: Record<string, LineageInfo>
): FatherAutoSuggestion | null {
  if (!fatherId) return null;
  const inferred = computeRelativeAutoInference({
    fatherId,
    members,
    marriages,
    lineageMap,
  });
  if (!inferred.hasLinkedSource || inferred.sourceRole !== 'father') return null;

  return {
    suggestedGeneration: inferred.suggestedGeneration ?? 1,
    suggestedBranch: inferred.suggestedBranch ?? '',
    suggestedMotherId: inferred.suggestedMotherId,
    suggestedMotherName: inferred.suggestedMotherName,
  };
}

// ---------------------------------------------------------------------------
// Smart Living/Deceased Inference & Real-Time Duplicate Guard
// ---------------------------------------------------------------------------

export interface LivingStatusInferenceResult {
  isLiving: boolean;
  reason?: string;
}

/**
 * Infers whether a newly added member should default to `Đã khuất` based on historical
 * birth years of linked relatives (e.g. Father born 1758 -> child is almost certainly deceased).
 */
export function inferDefaultLivingStatus(input: {
  father?: Member;
  mother?: Member;
  spouse?: Member;
  child?: Member;
  referenceYear?: number;
}): LivingStatusInferenceResult {
  const refYear = input.referenceYear ?? new Date().getFullYear();

  if (input.father?.birthYear && input.father.birthYear <= refYear - 115) {
    return {
      isLiving: false,
      reason: `Tự gợi ý Đã khuất vì Cha (${input.father.fullName}) sinh năm ${input.father.birthYear}.`,
    };
  }
  if (input.mother?.birthYear && input.mother.birthYear <= refYear - 115) {
    return {
      isLiving: false,
      reason: `Tự gợi ý Đã khuất vì Mẹ (${input.mother.fullName}) sinh năm ${input.mother.birthYear}.`,
    };
  }
  if (input.spouse?.birthYear && input.spouse.birthYear <= refYear - 110) {
    return {
      isLiving: false,
      reason: `Tự gợi ý Đã khuất vì Vợ/Chồng (${input.spouse.fullName}) sinh năm ${input.spouse.birthYear}.`,
    };
  }
  if (input.child?.birthYear && input.child.birthYear <= refYear - 95) {
    return {
      isLiving: false,
      reason: `Tự gợi ý Đã khuất vì Con (${input.child.fullName}) sinh năm ${input.child.birthYear}.`,
    };
  }
  if (input.child && !input.child.isLiving && input.child.deathYear && input.child.deathYear <= refYear - 40) {
    return {
      isLiving: false,
      reason: `Tự gợi ý Đã khuất vì Con (${input.child.fullName}) đã khuất năm ${input.child.deathYear}.`,
    };
  }
  return { isLiving: true };
}

export interface DuplicateMemberMatch {
  member: Member;
  reason: string;
}

/**
 * Detects potential duplicate profiles while creating a new member to prevent accidental double-entry.
 */
export function findPotentialDuplicateMembers(input: {
  fullName: string;
  fatherId?: string;
  motherId?: string;
  generation?: number;
  birthYear?: number;
  editingMemberId?: string;
  members: Member[];
}): DuplicateMemberMatch[] {
  const normName = normalizeVietnamese(input.fullName).replace(/\s+/g, ' ').trim();
  if (normName.length < 3) return [];

  const matches: DuplicateMemberMatch[] = [];
  for (const m of input.members) {
    if (m.isDeleted) continue;
    if (input.editingMemberId && m.id === input.editingMemberId) continue;
    const candidateNorm = normalizeVietnamese(m.fullName).replace(/\s+/g, ' ').trim();
    if (candidateNorm !== normName) continue;

    const sameFather = Boolean(input.fatherId && m.fatherId && m.fatherId === input.fatherId);
    const sameMother = Boolean(input.motherId && m.motherId && m.motherId === input.motherId);
    const sameBirthYear = Boolean(
      input.birthYear && m.birthYear && Math.abs(input.birthYear - m.birthYear) <= 1
    );
    const sameGen = Boolean(input.generation && m.generation === input.generation);

    if (sameFather && sameMother) {
      matches.push({ member: m, reason: 'Trùng họ tên và cùng Cha Mẹ' });
    } else if (sameFather) {
      matches.push({ member: m, reason: 'Trùng họ tên và cùng Cha' });
    } else if (sameMother) {
      matches.push({ member: m, reason: 'Trùng họ tên và cùng Mẹ' });
    } else if (sameBirthYear) {
      matches.push({ member: m, reason: `Trùng họ tên và năm sinh (${m.birthYear})` });
    } else if (sameGen) {
      matches.push({ member: m, reason: `Trùng họ tên ở cùng Đời ${m.generation}` });
    }
  }
  return matches.slice(0, 4);
}

// ---------------------------------------------------------------------------
// Rich Disambiguation Summary & Multi-Field Accent-Insensitive Picker Search
// ---------------------------------------------------------------------------

export interface MemberDisambiguationInfo {
  primaryMeta: string; // e.g. "Đời 12 · Đinh Xuân · Con thứ 2 · Sinh 1986"
  familyLine: string; // e.g. "Con ông Đinh Xuân Dũng & bà Nguyễn Thị Yên"
  spouseLine: string; // e.g. "Vợ/Chồng: Trần Văn Bình"
  extraLine: string; // e.g. "Tên khác: Tư · TP. Hồ Chí Minh"
}

function getSpouseListForMember(
  m: Member,
  memberById: Map<string, Member>,
  marriages?: Marriage[]
): Member[] {
  const seen = new Set<string>();
  const out: Member[] = [];
  const push = (id?: string) => {
    if (!id || id === m.id || seen.has(id)) return;
    const sp = memberById.get(id);
    if (sp && !sp.isDeleted) {
      seen.add(id);
      out.push(sp);
    }
  };
  for (const sid of m.spouseIds ?? []) push(sid);
  if (marriages) {
    for (const mr of marriages) {
      if (mr.husbandId === m.id) push(mr.wifeId);
      else if (mr.wifeId === m.id) push(mr.husbandId);
    }
  }
  return out;
}

/**
 * Builds concise multi-field disambiguation lines so homonymous members
 * (many people sharing the exact same full name) are immediately distinguishable.
 */
export function buildMemberDisambiguationSummary(
  m: Member,
  memberById: Map<string, Member>,
  marriages?: Marriage[]
): MemberDisambiguationInfo {
  const father = m.fatherId ? memberById.get(m.fatherId) : undefined;
  const mother = m.motherId ? memberById.get(m.motherId) : undefined;
  const spouses = getSpouseListForMember(m, memberById, marriages);

  const lifespan = m.birthYear
    ? m.isLiving
      ? `Sinh ${m.birthYear}`
      : `${m.birthYear}–${m.deathYear ?? '?'}`
    : !m.isLiving
      ? m.deathYear
        ? `Mất ${m.deathYear}`
        : 'Đã khuất'
      : '';

  const primaryParts = [
    `Đời ${m.generation}`,
    m.branch?.trim() || '',
    m.birthOrder ? `Con thứ ${m.birthOrder}` : '',
    lifespan,
  ].filter(Boolean);

  let familyLine = '';
  if (father && mother) {
    familyLine = `Con ông ${father.fullName} & bà ${mother.fullName}`;
  } else if (father) {
    familyLine = `Con ông ${father.fullName}`;
  } else if (mother) {
    familyLine = `Con bà ${mother.fullName}`;
  }

  let spouseLine = '';
  if (spouses.length > 0) {
    const prefix = m.gender === 'female' ? 'Chồng' : 'Vợ';
    const names = spouses
      .slice(0, 2)
      .map((s) => s.fullName)
      .join(', ');
    spouseLine = `${prefix}: ${names}${spouses.length > 2 ? ` (+${spouses.length - 2})` : ''}`;
  }

  const location = (m.province || m.hometown || m.birthPlace || '').split('|')[0].trim();
  const unpackedName = unpackOtherNameAndCourtesy(m.otherName);
  const alias = [unpackedName.otherName, unpackedName.courtesyName].filter(Boolean).join(' · ');
  const extraParts = [alias ? `Tên khác: ${alias}` : '', location].filter(Boolean);

  return {
    primaryMeta: primaryParts.join(' · '),
    familyLine,
    spouseLine,
    extraLine: extraParts.join(' · '),
  };
}

export function searchMembersForPicker(
  members: Member[],
  query: string,
  options?: {
    gender?: Gender;
    excludeIds?: string[];
    limit?: number;
    marriages?: Marriage[];
  }
): Member[] {
  const excludeSet = new Set(options?.excludeIds ?? []);
  const normQuery = normalizeVietnamese(query).replace(/\s+/g, ' ').trim();
  const limit = options?.limit ?? 30;

  const activeById = new Map<string, Member>();
  const pool: Member[] = [];
  for (const m of members) {
    if (m.isDeleted) continue;
    activeById.set(m.id, m);
    if (excludeSet.has(m.id)) continue;
    if (options?.gender && m.gender !== options.gender) continue;
    pool.push(m);
  }

  if (!normQuery) {
    return pool
      .slice()
      .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi'))
      .slice(0, limit);
  }

  const tokens = normQuery.split(' ').filter(Boolean);
  const scored: { member: Member; score: number }[] = [];

  for (const m of pool) {
    const normName = normalizeVietnamese(m.fullName);
    const normOther = normalizeVietnamese(m.otherName ?? '');
    const normBranch = normalizeVietnamese(m.branch ?? '');
    const normId = normalizeVietnamese(m.id);
    const yearStr = [
      m.birthYear ? String(m.birthYear) : '',
      m.deathYear ? String(m.deathYear) : '',
    ]
      .filter(Boolean)
      .join(' ');
    const genStr = `doi ${m.generation} d${m.generation}`;
    const father = m.fatherId ? activeById.get(m.fatherId) : undefined;
    const mother = m.motherId ? activeById.get(m.motherId) : undefined;
    const spouses = getSpouseListForMember(m, activeById, options?.marriages);

    const normFather = father ? normalizeVietnamese(father.fullName) : '';
    const normMother = mother ? normalizeVietnamese(mother.fullName) : '';
    const normSpouses = spouses.map((s) => normalizeVietnamese(s.fullName)).join(' ');
    const normPlace = normalizeVietnamese(
      [m.province ?? '', m.hometown ?? '', m.birthPlace ?? ''].join(' ')
    );
    const birthOrderStr = m.birthOrder ? `con thu ${m.birthOrder} thu ${m.birthOrder}` : '';

    const combinedHaystack = [
      normName,
      normOther,
      normId,
      yearStr,
      genStr,
      normBranch,
      normFather ? `cha ${normFather} con ong ${normFather}` : '',
      normMother ? `me ${normMother} con ba ${normMother}` : '',
      normSpouses ? `vo chong ${normSpouses}` : '',
      normPlace,
      birthOrderStr,
    ]
      .filter(Boolean)
      .join(' ');

    if (!tokens.every((tk) => combinedHaystack.includes(tk))) {
      continue;
    }

    let score = 0;
    const nameTokenHits = tokens.filter((tk) => normName.includes(tk)).length;
    if (normName === normQuery) score = 120;
    else if (normId === normQuery) score = 115;
    else if (normName.startsWith(normQuery)) score = 104;
    else if (normName.includes(normQuery)) score = 96;
    else if (tokens.every((tk) => normName.includes(tk))) score = 90;
    else if (nameTokenHits > 0) {
      // Name + disambiguator (e.g. "thi xuan dung", "minh 1986", "xuan doi 12")
      score = 68 + Math.min(18, nameTokenHits * 6);
    } else if (normId.includes(normQuery)) score = 60;
    else if (normOther && normOther.includes(normQuery)) score = 58;
    else if (normFather.includes(normQuery) || normMother.includes(normQuery)) {
      score = 52;
    } else if (normSpouses.includes(normQuery)) {
      score = 48;
    } else if (yearStr && yearStr.includes(normQuery)) {
      score = 40;
    } else {
      score = 30;
    }

    scored.push({ member: m, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.member.generation - b.member.generation ||
      a.member.fullName.localeCompare(b.member.fullName, 'vi')
  );
  return scored.slice(0, limit).map((item) => item.member);
}
