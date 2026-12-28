import type { Gender, LineageInfo, Marriage, Member } from '../types/genealogy';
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
