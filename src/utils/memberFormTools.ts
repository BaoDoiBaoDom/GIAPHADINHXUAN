import type { Gender, Marriage, Member } from '../types/genealogy';
import { convertSolar2Lunar } from './lunar';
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
// Smart Father auto-suggestion (Đời, Chi nhánh, và Mẹ nếu Cha chỉ có 1 vợ)
// ---------------------------------------------------------------------------

export interface FatherAutoSuggestion {
  suggestedGeneration: number;
  suggestedBranch: string;
  suggestedMotherId?: string;
  suggestedMotherName?: string;
}

export function computeFatherAutoSuggestions(
  fatherId: string,
  members: Member[],
  marriages: Marriage[]
): FatherAutoSuggestion | null {
  if (!fatherId) return null;
  const activeById = new Map<string, Member>();
  for (const m of members) {
    if (!m.isDeleted) activeById.set(m.id, m);
  }
  const father = activeById.get(fatherId);
  if (!father) return null;

  const baseGen = father.generationOverride || father.generation || 1;
  const suggestedGeneration = Math.min(30, Math.max(1, baseGen + 1));
  const suggestedBranch = (father.branch ?? '').trim();

  // Gather unique active female spouses of this father
  const spouseIdSet = new Set<string>();
  for (const sid of father.spouseIds ?? []) {
    const sp = activeById.get(sid);
    if (sp && sp.gender === 'female') spouseIdSet.add(sp.id);
  }
  for (const mr of marriages) {
    if (mr.husbandId === father.id && activeById.has(mr.wifeId)) {
      const sp = activeById.get(mr.wifeId)!;
      if (sp.gender === 'female') spouseIdSet.add(sp.id);
    } else if (mr.wifeId === father.id && activeById.has(mr.husbandId)) {
      const sp = activeById.get(mr.husbandId)!;
      if (sp.gender === 'female') spouseIdSet.add(sp.id);
    }
  }

  let suggestedMotherId: string | undefined;
  let suggestedMotherName: string | undefined;
  if (spouseIdSet.size === 1) {
    const onlyMotherId = Array.from(spouseIdSet)[0];
    const mother = activeById.get(onlyMotherId);
    if (mother) {
      suggestedMotherId = mother.id;
      suggestedMotherName = mother.fullName;
    }
  }

  return {
    suggestedGeneration,
    suggestedBranch,
    suggestedMotherId,
    suggestedMotherName,
  };
}

// ---------------------------------------------------------------------------
// Fast accent-insensitive member search for SearchableMemberPicker
// ---------------------------------------------------------------------------

export function searchMembersForPicker(
  members: Member[],
  query: string,
  options?: {
    gender?: Gender;
    excludeIds?: string[];
    limit?: number;
  }
): Member[] {
  const excludeSet = new Set(options?.excludeIds ?? []);
  const normQuery = normalizeVietnamese(query);
  const limit = options?.limit ?? 30;

  const pool = members.filter((m) => {
    if (m.isDeleted) return false;
    if (excludeSet.has(m.id)) return false;
    if (options?.gender && m.gender !== options.gender) return false;
    return true;
  });

  if (!normQuery) {
    return pool
      .slice()
      .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi'))
      .slice(0, limit);
  }

  const scored: { member: Member; score: number }[] = [];
  for (const m of pool) {
    const normName = normalizeVietnamese(m.fullName);
    const normOther = normalizeVietnamese(m.otherName ?? '');
    const normBranch = normalizeVietnamese(m.branch ?? '');
    const normId = normalizeVietnamese(m.id);
    const yearStr = m.birthYear ? String(m.birthYear) : '';
    const genStr = `doi ${m.generation}`;

    let score = 0;
    if (normName === normQuery) score = 100;
    else if (normName.startsWith(normQuery)) score = 80;
    else if (normName.includes(normQuery)) score = 60;
    else if (normOther && normOther.includes(normQuery)) score = 45;
    else if (normId.includes(normQuery)) score = 40;
    else if (yearStr && yearStr.includes(normQuery)) score = 30;
    else if (normBranch.includes(normQuery) || genStr.includes(normQuery)) score = 20;

    if (score > 0) {
      scored.push({ member: m, score });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.member.generation - b.member.generation ||
      a.member.fullName.localeCompare(b.member.fullName, 'vi')
  );
  return scored.slice(0, limit).map((item) => item.member);
}
