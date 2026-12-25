import type {
  LineageInfo,
  Marriage,
  Member,
  MemberPrivatePii,
} from '../types/genealogy';

const RECENT_SEARCHES_KEY = 'dx_recent_searches_v1';
const MAX_RECENT_SEARCHES = 6;

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

export interface ParsedQueryChip {
  kind: 'doi' | 'branch' | 'status' | 'group' | 'year' | 'memorial' | 'age' | 'relation' | 'phone';
  label: string;
}

export interface ParsedSmartQuery {
  raw: string;
  norm: string;
  doi: number | null;
  branchToken: string | null;
  status: 'living' | 'deceased' | null;
  lineageGroup: 'blood' | 'inlaw' | null;
  birthYearExact: number | null;
  birthYearRange: [number, number] | null;
  deathYearExact: number | null;
  memorialMonth: number | null;
  memorialDayMonth: { day: number; month: number } | null;
  ageRange: { min?: number; max?: number; label: string } | null;
  relationFocus: 'parent' | 'spouse' | 'child' | null;
  phoneDigits: string;
  isPhoneOnly: boolean;
  textTokens: string[];
  rawRemaining: string;
  chips: ParsedQueryChip[];
}

export interface FamilySearchRelations {
  spousesById: Map<string, Member[]>;
  childrenById: Map<string, Member[]>;
}

export type SmartMatchType =
  | 'id'
  | 'phone'
  | 'email'
  | 'name_exact'
  | 'name_prefix'
  | 'given_name'
  | 'name_sub'
  | 'alt_name'
  | 'initials'
  | 'name_tokens'
  | 'fuzzy_name'
  | 'spouse'
  | 'parent'
  | 'child'
  | 'occupation'
  | 'location'
  | 'burial'
  | 'address'
  | 'cccd'
  | 'memorial'
  | 'tag'
  | 'structured'
  | 'secondary'
  | 'none';

export interface SmartMemberMatchResult {
  matched: boolean;
  score: number;
  matchReason: string;
  matchType: SmartMatchType;
  highlightTerms: string[];
}

/**
 * Accent-insensitive Vietnamese normalization for reliable search matching.
 * Converts đ/Đ -> d, strips combining diacritics, collapses whitespace.
 */
export function normalizeSearchText(str?: string | null): string {
  return String(str ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalize Vietnamese phone numbers (+84, 0084, 84..., dots/spaces/dashes/parens).
 */
export function normalizePhoneQuery(raw?: string | null): string {
  let clean = String(raw ?? '')
    .replace(/[\s.\-()]/g, '')
    .trim();
  if (!clean) return '';
  if (clean.startsWith('0084')) clean = '0' + clean.slice(4);
  else if (clean.startsWith('+84')) clean = '0' + clean.slice(3);
  else if (/^84[1-9]\d{6,9}$/.test(clean)) clean = '0' + clean.slice(2);
  return clean.replace(/\D/g, '');
}

export function isPhoneLikeQuery(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (!/^[\+\d\s.\-()]{4,}$/.test(trimmed)) return false;
  const digits = normalizePhoneQuery(trimmed);
  return digits.length >= 4 && (trimmed.startsWith('0') || trimmed.startsWith('+') || digits.length >= 6);
}

/**
 * Never store sensitive queries (phone, email, CCCD-length digits) in localStorage history.
 */
export function isSensitiveSearchQuery(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.includes('@')) return true;
  if (isPhoneLikeQuery(trimmed)) return true;
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length >= 9) return true;
  return false;
}

export function getRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0 && !isSensitiveSearchQuery(x))
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function saveRecentSearch(query: string): string[] {
  const clean = query.trim().replace(/\s+/g, ' ');
  if (typeof window === 'undefined' || clean.length < 2 || isSensitiveSearchQuery(clean)) {
    return getRecentSearches();
  }
  const norm = normalizeSearchText(clean);
  const existing = getRecentSearches().filter((x) => normalizeSearchText(x) !== norm);
  const next = [clean, ...existing].slice(0, MAX_RECENT_SEARCHES);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeRecentSearch(query: string): string[] {
  if (typeof window === 'undefined') return [];
  const norm = normalizeSearchText(query);
  const next = getRecentSearches().filter((x) => normalizeSearchText(x) !== norm);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function clearRecentSearches(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Extract fast spouse & children lookup maps from members + marriages.
 */
export function buildFamilyRelationIndex(
  members: Member[],
  marriages?: Marriage[]
): FamilySearchRelations {
  const active = members.filter((m) => !m.isDeleted);
  const byId = new Map(active.map((m) => [m.id, m]));
  const spousesById = new Map<string, Member[]>();
  const childrenById = new Map<string, Member[]>();

  const pushUnique = (map: Map<string, Member[]>, key: string, person: Member) => {
    let arr = map.get(key);
    if (!arr) {
      arr = [];
      map.set(key, arr);
    }
    if (!arr.some((x) => x.id === person.id)) {
      arr.push(person);
    }
  };

  for (const m of active) {
    if (m.fatherId && byId.has(m.fatherId)) {
      pushUnique(childrenById, m.fatherId, m);
    }
    if (m.motherId && byId.has(m.motherId)) {
      pushUnique(childrenById, m.motherId, m);
    }
    if (Array.isArray(m.spouseIds)) {
      for (const spId of m.spouseIds) {
        const sp = byId.get(spId);
        if (sp) {
          pushUnique(spousesById, m.id, sp);
          pushUnique(spousesById, spId, m);
        }
      }
    }
  }

  if (marriages) {
    for (const mr of marriages) {
      const h = byId.get(mr.husbandId);
      const w = byId.get(mr.wifeId);
      if (h && w) {
        pushUnique(spousesById, h.id, w);
        pushUnique(spousesById, w.id, h);
      }
    }
  }

  return { spousesById, childrenById };
}

/**
 * Compute Vietnamese name initials: "Đinh Xuân Thái" -> "dxt", "Đinh Xuân Hải Nam" -> "dxhn".
 */
export function getMemberInitials(fullName: string): string {
  return normalizeSearchText(fullName)
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0] ?? '')
    .join('');
}

/**
 * Bounded Levenshtein distance with early exit for typo-tolerant matching.
 */
export function boundedLevenshtein(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[lb];
}

function parseMemorialDayMonth(raw?: string | null): { day: number; month: number } | null {
  if (!raw) return null;
  const m = raw.match(/(\d{1,2})\s*[/\-]\s*(\d{1,2})/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  return { day, month };
}

/**
 * Natural Vietnamese structured query parser.
 * Understands phrases like:
 * - "đời 5", "doi 5", "d5", "đời thứ 3"
 * - "chi 2", "nhánh 1"
 * - "còn sống", "đã mất", "tiên tổ"
 * - "chính tộc", "dâu rể", "dâu", "rể"
 * - "1980-1990", "sn 1986", "sinh 1986", "mất 1995"
 * - "giỗ 15/8", "giỗ tháng 8", "gio t8"
 * - "thượng thọ", "mừng thọ", "trên 70 tuổi", "dưới 30 tuổi", "tuổi > 60"
 * - "con ông ...", "con bà ...", "con của ...", "cha ...", "mẹ ...", "vợ ...", "chồng ..."
 */
export function parseSmartSearchQuery(rawQuery: string): ParsedSmartQuery {
  const raw = String(rawQuery ?? '').trim();
  const chips: ParsedQueryChip[] = [];

  if (!raw) {
    return {
      raw,
      norm: '',
      doi: null,
      branchToken: null,
      status: null,
      lineageGroup: null,
      birthYearExact: null,
      birthYearRange: null,
      deathYearExact: null,
      memorialMonth: null,
      memorialDayMonth: null,
      ageRange: null,
      relationFocus: null,
      phoneDigits: '',
      isPhoneOnly: false,
      textTokens: [],
      rawRemaining: '',
      chips,
    };
  }

  const isPhoneOnly = isPhoneLikeQuery(raw);
  const phoneDigits = isPhoneOnly ? normalizePhoneQuery(raw) : '';
  if (isPhoneOnly && phoneDigits) {
    chips.push({ kind: 'phone', label: `SĐT: ${raw}` });
    return {
      raw,
      norm: normalizeSearchText(raw),
      doi: null,
      branchToken: null,
      status: null,
      lineageGroup: null,
      birthYearExact: null,
      birthYearRange: null,
      deathYearExact: null,
      memorialMonth: null,
      memorialDayMonth: null,
      ageRange: null,
      relationFocus: null,
      phoneDigits,
      isPhoneOnly: true,
      textTokens: [],
      rawRemaining: '',
      chips,
    };
  }

  let work = normalizeSearchText(raw);
  let doi: number | null = null;
  let branchToken: string | null = null;
  let status: 'living' | 'deceased' | null = null;
  let lineageGroup: 'blood' | 'inlaw' | null = null;
  let birthYearExact: number | null = null;
  let birthYearRange: [number, number] | null = null;
  let deathYearExact: number | null = null;
  let memorialMonth: number | null = null;
  let memorialDayMonth: { day: number; month: number } | null = null;
  let ageRange: { min?: number; max?: number; label: string } | null = null;
  let relationFocus: 'parent' | 'spouse' | 'child' | null = null;

  const consume = (pattern: RegExp, handler: (match: RegExpMatchArray) => boolean) => {
    const m = work.match(pattern);
    if (m && handler(m)) {
      work = work.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
    }
  };

  // 1. Birth year range: 1980-1990
  consume(/\b(1[7-9]\d{2}|20[0-3]\d)\s*[-–~]\s*(1[7-9]\d{2}|20[0-3]\d)\b/, (m) => {
    const a = Number(m[1]);
    const b = Number(m[2]);
    birthYearRange = [Math.min(a, b), Math.max(a, b)];
    chips.push({ kind: 'year', label: `Sinh ${birthYearRange[0]}–${birthYearRange[1]}` });
    return true;
  });

  // 2. Explicit death year: "mat 1995"
  consume(/\b(?:mat|qua doi|tu tran)\s+(?:nam\s+)?(1[7-9]\d{2}|20[0-3]\d)\b/, (m) => {
    deathYearExact = Number(m[1]);
    status = 'deceased';
    chips.push({ kind: 'year', label: `Mất ${deathYearExact}` });
    return true;
  });

  // 3. Explicit birth year: "sn 1986", "sinh 1986", "nam sinh 1986"
  consume(/\b(?:sn|sinh|nam sinh)\s+(1[7-9]\d{2}|20[0-3]\d)\b/, (m) => {
    birthYearExact = Number(m[1]);
    chips.push({ kind: 'year', label: `Sinh ${birthYearExact}` });
    return true;
  });

  // 4. Memorial day/month: "gio 15/8" or standalone "15/8"
  consume(/\b(?:gio\s+|ngay gio\s+)?(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*(?:al|am lich))?\b/, (m) => {
    const day = Number(m[1]);
    const month = Number(m[2]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      memorialDayMonth = { day, month };
      chips.push({ kind: 'memorial', label: `Giỗ ${day}/${month} ÂL` });
      return true;
    }
    return false;
  });

  // 5. Memorial month: "gio thang 8", "gio t8", "thang gio 8"
  consume(/\b(?:(?:ngay\s+)?gio\s+(?:thang\s+|t)|thang\s+gio\s+)(\d{1,2})\b/, (m) => {
    const month = Number(m[1]);
    if (month >= 1 && month <= 12) {
      memorialMonth = month;
      chips.push({ kind: 'memorial', label: `Giỗ tháng ${month} ÂL` });
      return true;
    }
    return false;
  });

  // 6. Generation: "doi thu 5", "doi 5", "d5"
  consume(/\b(?:doi\s+(?:thu\s+)?(\d{1,2})|d(\d{1,2}))\b/, (m) => {
    const g = Number(m[1] ?? m[2]);
    if (g >= 1 && g <= 30) {
      doi = g;
      chips.push({ kind: 'doi', label: `Đời ${g}` });
      return true;
    }
    return false;
  });

  // 7. Branch: "chi 2", "nhanh 2"
  consume(/\b(?:chi|nhanh)\s+(\d{1,2})\b/, (m) => {
    branchToken = m[1];
    chips.push({ kind: 'branch', label: `Chi/Nhánh ${branchToken}` });
    return true;
  });

  // 8. Longevity / age range
  consume(/\b(thuong tho|mung tho|dai tho)\b/, () => {
    ageRange = { min: 70, label: 'Từ 70 tuổi' };
    status = 'living';
    chips.push({ kind: 'age', label: 'Từ 70 tuổi (còn sống)' });
    return true;
  });
  consume(/\b(?:tren|tu)\s+(\d{1,3})\s*tuoi\b/, (m) => {
    const min = Number(m[1]);
    ageRange = { min, label: `≥ ${min} tuổi` };
    status = 'living';
    chips.push({ kind: 'age', label: `≥ ${min} tuổi` });
    return true;
  });
  consume(/\btuoi\s*(?:>=|>)\s*(\d{1,3})\b/, (m) => {
    const min = Number(m[1]);
    ageRange = { min, label: `≥ ${min} tuổi` };
    status = 'living';
    chips.push({ kind: 'age', label: `≥ ${min} tuổi` });
    return true;
  });
  consume(/\bduoi\s+(\d{1,3})\s*tuoi\b/, (m) => {
    const max = Number(m[1]);
    ageRange = { max, label: `≤ ${max} tuổi` };
    status = 'living';
    chips.push({ kind: 'age', label: `≤ ${max} tuổi` });
    return true;
  });
  consume(/\btuoi\s*(?:<=|<)\s*(\d{1,3})\b/, (m) => {
    const max = Number(m[1]);
    ageRange = { max, label: `≤ ${max} tuổi` };
    status = 'living';
    chips.push({ kind: 'age', label: `≤ ${max} tuổi` });
    return true;
  });

  // 9. Living / Deceased status
  consume(/\b(con song|dang song)\b/, () => {
    status = 'living';
    chips.push({ kind: 'status', label: 'Còn sống' });
    return true;
  });
  consume(/\b(da mat|tien to|da khuat)\b/, () => {
    status = 'deceased';
    chips.push({ kind: 'status', label: 'Đã mất' });
    return true;
  });

  // 10. Lineage group: "chinh toc", "dau re", "dau/re"
  consume(/\b(dau\s*\/?\s*re)\b/, () => {
    lineageGroup = 'inlaw';
    chips.push({ kind: 'group', label: 'Dâu / Rể' });
    return true;
  });
  consume(/\b(chinh toc|huyet thong)\b/, () => {
    lineageGroup = 'blood';
    chips.push({ kind: 'group', label: 'Chính tộc' });
    return true;
  });

  // 11. Relation-focused prefixes: "con ong X", "con ba X", "con cua X", "vo X", "chong X"
  const relParentMatch = work.match(/^(?:con\s+(?:cua\s+|ong\s+|ba\s+)?|(?:cha|me|bo)\s+(?:la\s+)?)(.+)$/);
  if (relParentMatch && relParentMatch[1].trim().length >= 2) {
    relationFocus = 'parent';
    work = relParentMatch[1].trim();
    chips.push({ kind: 'relation', label: `Theo cha/mẹ: ${work}` });
  } else {
    const relSpouseMatch = work.match(/^(?:vo|chong|phu nhan|hon phoi)\s+(?:cua\s+)?(.+)$/);
    if (relSpouseMatch && relSpouseMatch[1].trim().length >= 2) {
      relationFocus = 'spouse';
      work = relSpouseMatch[1].trim();
      chips.push({ kind: 'relation', label: `Theo hôn phối: ${work}` });
    } else {
      const relChildMatch = work.match(/^(?:cha|me|bo)\s+cua\s+(.+)$/);
      if (relChildMatch && relChildMatch[1].trim().length >= 2) {
        relationFocus = 'child';
        work = relChildMatch[1].trim();
        chips.push({ kind: 'relation', label: `Theo con: ${work}` });
      }
    }
  }

  // Also check if free text is a standalone phone-like token mixed with name (e.g. "hai 090123")
  const rawTokens = work.split(/\s+/).filter(Boolean);
  let inlinePhoneDigits = '';
  const textTokens: string[] = [];
  for (const tk of rawTokens) {
    const tkPhone = normalizePhoneQuery(tk);
    if (!inlinePhoneDigits && /^[\+\d.\-()]{5,}$/.test(tk) && (tk.startsWith('0') || tk.startsWith('+') || tkPhone.length >= 7)) {
      inlinePhoneDigits = tkPhone;
      chips.push({ kind: 'phone', label: `SĐT chứa: ${tk}` });
    } else {
      textTokens.push(tk);
    }
  }

  return {
    raw,
    norm: normalizeSearchText(raw),
    doi,
    branchToken,
    status,
    lineageGroup,
    birthYearExact,
    birthYearRange,
    deathYearExact,
    memorialMonth,
    memorialDayMonth,
    ageRange,
    relationFocus,
    phoneDigits: inlinePhoneDigits,
    isPhoneOnly: false,
    textTokens,
    rawRemaining: textTokens.join(' '),
    chips,
  };
}

/**
 * Check if a token matches any word inside a normalized haystack text with bounded typo tolerance.
 */
function fuzzyMatchesAnyWord(token: string, wordList: string[]): string | null {
  if (token.length < 4) return null;
  const maxDist = token.length >= 7 ? 2 : 1;
  for (const w of wordList) {
    if (Math.abs(w.length - token.length) > maxDist) continue;
    // Skip very short words
    if (w.length < 3) continue;
    const d = boundedLevenshtein(token, w, maxDist);
    if (d <= maxDist) return w;
  }
  return null;
}

/**
 * Core GAS-parity + Upgraded Smart Search Evaluator for a single Member.
 * Strictly indexes ONLY authorized fields (privatePii is only used when caller passes it).
 */
export function evaluateMemberSmartMatch(
  m: Member,
  parsedOrRaw: ParsedSmartQuery | string,
  memberById: Map<string, Member>,
  lineageMap: Record<string, LineageInfo>,
  privatePii?: MemberPrivatePii | null,
  extraEmails?: string[],
  familyRelations?: FamilySearchRelations
): SmartMemberMatchResult {
  const parsed =
    typeof parsedOrRaw === 'string' ? parseSmartSearchQuery(parsedOrRaw) : parsedOrRaw;

  if (!parsed.norm) {
    return { matched: true, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
  }

  const lin = lineageMap[m.id];
  const effDoi = lin ? lin.effectiveDoi : m.generation;
  const currentYear = new Date().getFullYear();

  // --- Phase 1: Structured Filter Checks (must all satisfy) ---
  if (parsed.doi !== null && effDoi !== parsed.doi) {
    return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
  }
  if (parsed.branchToken !== null) {
    const bNorm = normalizeSearchText(m.branch);
    const branchRegex = new RegExp(`(?:^|\\D)0*${parsed.branchToken}(?:$|\\D)`);
    if (!branchRegex.test(bNorm)) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
  }
  if (parsed.status === 'living' && !m.isLiving) {
    return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
  }
  if (parsed.status === 'deceased' && m.isLiving) {
    return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
  }
  if (parsed.lineageGroup === 'blood' && !lin?.isBloodDinhXuan) {
    return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
  }
  if (parsed.lineageGroup === 'inlaw' && !lin?.isInLawDinhXuan) {
    return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
  }
  if (parsed.birthYearExact !== null && m.birthYear !== parsed.birthYearExact) {
    return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
  }
  if (parsed.birthYearRange !== null) {
    if (!m.birthYear || m.birthYear < parsed.birthYearRange[0] || m.birthYear > parsed.birthYearRange[1]) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
  }
  if (parsed.deathYearExact !== null && m.deathYear !== parsed.deathYearExact) {
    return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
  }
  if (parsed.memorialDayMonth !== null) {
    const mem = parseMemorialDayMonth(m.lunarMemorialDate);
    if (
      !mem ||
      mem.day !== parsed.memorialDayMonth.day ||
      mem.month !== parsed.memorialDayMonth.month
    ) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
  }
  if (parsed.memorialMonth !== null) {
    const mem = parseMemorialDayMonth(m.lunarMemorialDate);
    if (!mem || mem.month !== parsed.memorialMonth) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
  }
  if (parsed.ageRange !== null) {
    if (!m.isLiving || !m.birthYear) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
    const age = currentYear - m.birthYear;
    if (parsed.ageRange.min !== undefined && age < parsed.ageRange.min) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
    if (parsed.ageRange.max !== undefined && age > parsed.ageRange.max) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
  }

  // --- Phase 2: Build Authorized Search Index ---
  const father = m.fatherId ? memberById.get(m.fatherId) : undefined;
  const mother = m.motherId ? memberById.get(m.motherId) : undefined;
  const spouses = familyRelations?.spousesById.get(m.id) ?? [];
  const children = familyRelations?.childrenById.get(m.id) ?? [];

  const phoneNorm = normalizePhoneQuery(privatePii?.phone);
  const cccdNorm = (privatePii?.cccd ?? '').replace(/\D/g, '');
  const addressNorm = normalizeSearchText(privatePii?.detailedAddress);
  const allEmails = [
    ...(privatePii?.email ? [privatePii.email.trim()] : []),
    ...(extraEmails ?? []).map((e) => e.trim()).filter(Boolean),
  ].filter((e, idx, arr) => arr.findIndex((x) => x.toLowerCase() === e.toLowerCase()) === idx);
  const emailNorm = normalizeSearchText(allEmails.join(' '));
  const tagText = (lin?.customTags ?? []).map((t) => t.name).join(' ');

  const nameNorm = normalizeSearchText(m.fullName);
  const nameWords = nameNorm.split(/\s+/).filter(Boolean);
  const givenName = nameWords.length > 0 ? nameWords[nameWords.length - 1] : '';
  const initials = nameWords.map((w) => w[0] ?? '').join('');
  const altNorm = normalizeSearchText(m.otherName);
  const idNorm = normalizeSearchText(m.id);
  const occNorm = normalizeSearchText(m.occupation);
  const provNorm = normalizeSearchText(m.province);
  const homeNorm = normalizeSearchText([m.hometown ?? '', m.birthPlace ?? ''].join(' '));
  const burialNorm = normalizeSearchText(m.burialPlace);
  const tagNorm = normalizeSearchText(tagText);
  const fatherNorm = normalizeSearchText(father?.fullName);
  const motherNorm = normalizeSearchText(mother?.fullName);
  const spousesNorm = normalizeSearchText(spouses.map((s) => s.fullName).join(' '));
  const childrenNorm = normalizeSearchText(children.map((c) => c.fullName).join(' '));
  const memNorm = normalizeSearchText(m.lunarMemorialDate);

  const haystack = normalizeSearchText(
    [
      m.id,
      m.fullName,
      m.otherName ?? '',
      m.surnameOverride ?? '',
      m.branch,
      lin?.doiLabel ?? `Doi ${m.generation}`,
      lin?.dongHoName ?? '',
      lin?.isInLawDinhXuan ? 'dau re' : '',
      tagText,
      m.hometown ?? '',
      m.birthPlace ?? '',
      m.province ?? '',
      m.burialPlace ?? '',
      m.occupation ?? '',
      m.careerHistory ?? '',
      m.biography ?? '',
      m.birthYear ? String(m.birthYear) : '',
      m.deathYear ? String(m.deathYear) : '',
      m.lunarMemorialDate ?? '',
      father ? `cha ${father.fullName}` : '',
      mother ? `me ${mother.fullName}` : '',
      spouses.length > 0 ? `vo chong ${spouses.map((s) => s.fullName).join(' ')}` : '',
      children.length > 0 ? `con ${children.map((c) => c.fullName).join(' ')}` : '',
      phoneNorm,
      emailNorm,
      addressNorm,
      cccdNorm,
    ].join(' ')
  );

  // --- Phase 3: Phone Direct Check (GAS Parity) ---
  let phoneMatched = false;
  let phoneExact = false;
  if (parsed.phoneDigits) {
    if (!phoneNorm || !phoneNorm.includes(parsed.phoneDigits)) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
    phoneMatched = true;
    phoneExact = phoneNorm === parsed.phoneDigits;
  }

  // If query only had structured filters (and/or phone) with no remaining text tokens
  const tokens = parsed.textTokens;
  if (tokens.length === 0) {
    if (phoneMatched) {
      return {
        matched: true,
        score: phoneExact ? 124 : 96,
        matchReason: `Khớp SĐT: ${privatePii?.phone}`,
        matchType: 'phone',
        highlightTerms: [parsed.phoneDigits],
      };
    }
    const label = parsed.chips.map((c) => c.label).join(' · ');
    return {
      matched: true,
      score: 42 + (m.isLiving ? 2 : 0),
      matchReason: label,
      matchType: 'structured',
      highlightTerms: [],
    };
  }

  // --- Phase 4: Relation-Focused Query ("con ông X", "vợ X", "cha của X") ---
  const relPhrase = parsed.rawRemaining;
  if (parsed.relationFocus === 'parent') {
    const fMatch = fatherNorm && tokens.every((tk) => fatherNorm.includes(tk));
    const mMatch = motherNorm && tokens.every((tk) => motherNorm.includes(tk));
    if (!fMatch && !mMatch) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
    return {
      matched: true,
      score: 88,
      matchReason: fMatch ? `Con của: ${father!.fullName}` : `Con của: ${mother!.fullName}`,
      matchType: 'parent',
      highlightTerms: tokens,
    };
  }
  if (parsed.relationFocus === 'spouse') {
    const sp = spouses.find((s) => {
      const sn = normalizeSearchText(s.fullName);
      return tokens.every((tk) => sn.includes(tk));
    });
    if (!sp) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
    return {
      matched: true,
      score: 86,
      matchReason: `${m.gender === 'female' ? 'Vợ' : 'Chồng'} của: ${sp.fullName}`,
      matchType: 'spouse',
      highlightTerms: tokens,
    };
  }
  if (parsed.relationFocus === 'child') {
    const ch = children.find((c) => {
      const cn = normalizeSearchText(c.fullName);
      return tokens.every((tk) => cn.includes(tk));
    });
    if (!ch) {
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
    return {
      matched: true,
      score: 85,
      matchReason: `${m.gender === 'female' ? 'Mẹ' : 'Cha'} của: ${ch.fullName}`,
      matchType: 'child',
      highlightTerms: tokens,
    };
  }

  // --- Phase 5: Multi-token AND match (exact -> initials -> fuzzy fallback) ---
  let usedFuzzy = false;
  let fuzzyWordNote = '';
  let matchedByInitials = false;

  // Check single-token initials fast path (e.g. "dxt" -> "Đinh Xuân Thái")
  if (
    tokens.length === 1 &&
    /^[a-z]{2,6}$/.test(tokens[0]) &&
    (initials === tokens[0] || initials.endsWith(tokens[0]) || initials.startsWith(tokens[0]))
  ) {
    matchedByInitials = true;
  }

  if (!matchedByInitials) {
    let altWordsCache: string[] | null = null;
    for (const tk of tokens) {
      if (haystack.includes(tk)) continue;
      // Allow inline phone digits inside a token
      const tkPhone = normalizePhoneQuery(tk);
      if (tkPhone.length >= 4 && phoneNorm && phoneNorm.includes(tkPhone)) continue;
      // Fuzzy typo tolerance restricted to name & alt-name words for predictable speed at scale
      const fuzzyNameHit = fuzzyMatchesAnyWord(tk, nameWords);
      if (fuzzyNameHit) {
        usedFuzzy = true;
        fuzzyWordNote = m.fullName;
        continue;
      }
      if (altNorm) {
        if (!altWordsCache) {
          altWordsCache = altNorm.split(/\s+/).filter((w) => w.length >= 3);
        }
        const fuzzyAltHit = fuzzyMatchesAnyWord(tk, altWordsCache);
        if (fuzzyAltHit) {
          usedFuzzy = true;
          fuzzyWordNote = m.otherName ?? fuzzyAltHit;
          continue;
        }
      }
      return { matched: false, score: 0, matchReason: '', matchType: 'none', highlightTerms: [] };
    }
  }

  // --- Phase 6: GAS-Parity + Upgraded Relevance Scoring & Match Reason ---
  const bonus = phoneMatched ? (phoneExact ? 30 : 12) : 0;

  if (idNorm === relPhrase) {
    return { matched: true, score: 130 + bonus, matchReason: `Khớp mã: ${m.id}`, matchType: 'id', highlightTerms: tokens };
  }
  if (phoneMatched && phoneExact) {
    return { matched: true, score: 124, matchReason: `Khớp SĐT: ${privatePii?.phone}`, matchType: 'phone', highlightTerms: [parsed.phoneDigits] };
  }
  if (emailNorm && allEmails.some((e) => normalizeSearchText(e) === relPhrase)) {
    const em = allEmails.find((e) => normalizeSearchText(e) === relPhrase) ?? allEmails[0];
    return { matched: true, score: 122 + bonus, matchReason: `Khớp Gmail: ${em}`, matchType: 'email', highlightTerms: tokens };
  }
  if (!usedFuzzy && nameNorm === relPhrase) {
    return { matched: true, score: 112 + bonus, matchReason: '', matchType: 'name_exact', highlightTerms: tokens };
  }
  if (!usedFuzzy && nameNorm.startsWith(relPhrase)) {
    return { matched: true, score: 100 + bonus, matchReason: '', matchType: 'name_prefix', highlightTerms: tokens };
  }
  if (phoneMatched) {
    return { matched: true, score: 96, matchReason: `Khớp SĐT: ${privatePii?.phone}`, matchType: 'phone', highlightTerms: [parsed.phoneDigits] };
  }
  if (emailNorm && (relPhrase.includes('@') || (tokens.some((tk) => emailNorm.includes(tk)) && !tokens.every((tk) => nameNorm.includes(tk))))) {
    const em = allEmails.find((e) => tokens.some((tk) => normalizeSearchText(e).includes(tk))) ?? allEmails[0];
    return { matched: true, score: 95 + bonus, matchReason: `Khớp Gmail: ${em}`, matchType: 'email', highlightTerms: tokens };
  }
  if (!usedFuzzy && givenName && givenName === relPhrase) {
    return { matched: true, score: 92 + bonus, matchReason: '', matchType: 'given_name', highlightTerms: tokens };
  }
  if (!usedFuzzy && nameNorm.includes(relPhrase)) {
    return { matched: true, score: 84 + bonus, matchReason: '', matchType: 'name_sub', highlightTerms: tokens };
  }
  if (altNorm && altNorm.includes(relPhrase)) {
    return { matched: true, score: 74 + bonus, matchReason: `Tên khác: ${m.otherName}`, matchType: 'alt_name', highlightTerms: tokens };
  }
  if (matchedByInitials) {
    const isExactInit = initials === tokens[0];
    return {
      matched: true,
      score: (isExactInit ? 76 : 64) + bonus,
      matchReason: `Viết tắt: ${initials.toUpperCase()}`,
      matchType: 'initials',
      highlightTerms: nameWords,
    };
  }
  if (!usedFuzzy && tokens.every((tk) => nameNorm.includes(tk))) {
    return { matched: true, score: 68 + bonus, matchReason: '', matchType: 'name_tokens', highlightTerms: tokens };
  }
  if (usedFuzzy && fuzzyWordNote === m.fullName) {
    return {
      matched: true,
      score: 58 + bonus,
      matchReason: `Gần đúng: ${m.fullName}`,
      matchType: 'fuzzy_name',
      highlightTerms: tokens,
    };
  }

  // Secondary match badge: first try full all-token match on a single field/relative for accurate attribution
  const fullAlt = m.otherName && tokens.every((tk) => altNorm.includes(tk));
  if (fullAlt) {
    return { matched: true, score: 66 + bonus, matchReason: `Tên khác: ${m.otherName}`, matchType: 'alt_name', highlightTerms: tokens };
  }
  const fullSpouse = spouses.find((s) => {
    const sn = normalizeSearchText(s.fullName);
    return tokens.every((tk) => sn.includes(tk));
  });
  if (fullSpouse) {
    return {
      matched: true,
      score: 58 + bonus,
      matchReason: `${m.gender === 'female' ? 'Vợ' : 'Chồng'} của: ${fullSpouse.fullName}`,
      matchType: 'spouse',
      highlightTerms: tokens,
    };
  }
  if (father && tokens.every((tk) => fatherNorm.includes(tk))) {
    return { matched: true, score: 56 + bonus, matchReason: `Con của: ${father.fullName}`, matchType: 'parent', highlightTerms: tokens };
  }
  if (mother && tokens.every((tk) => motherNorm.includes(tk))) {
    return { matched: true, score: 56 + bonus, matchReason: `Con của: ${mother.fullName}`, matchType: 'parent', highlightTerms: tokens };
  }
  const fullChild = children.find((c) => {
    const cn = normalizeSearchText(c.fullName);
    return tokens.every((tk) => cn.includes(tk));
  });
  if (fullChild) {
    return {
      matched: true,
      score: 54 + bonus,
      matchReason: `${m.gender === 'female' ? 'Mẹ' : 'Cha'} của: ${fullChild.fullName}`,
      matchType: 'child',
      highlightTerms: tokens,
    };
  }
  if (cccdNorm && tokens.every((tk) => tk.length >= 4 && cccdNorm.includes(tk.replace(/\D/g, '')))) {
    return { matched: true, score: 80 + bonus, matchReason: `Khớp CCCD: ${privatePii?.cccd}`, matchType: 'cccd', highlightTerms: tokens };
  }
  if (addressNorm && tokens.every((tk) => addressNorm.includes(tk))) {
    return { matched: true, score: 48 + bonus, matchReason: `Địa chỉ: ${privatePii?.detailedAddress}`, matchType: 'address', highlightTerms: tokens };
  }
  if (occNorm && tokens.every((tk) => occNorm.includes(tk))) {
    return { matched: true, score: 46 + bonus, matchReason: `Nghề: ${m.occupation}`, matchType: 'occupation', highlightTerms: tokens };
  }
  if (provNorm && tokens.every((tk) => provNorm.includes(tk))) {
    return { matched: true, score: 44 + bonus, matchReason: `Nơi ở: ${m.province}`, matchType: 'location', highlightTerms: tokens };
  }
  if (homeNorm && tokens.every((tk) => homeNorm.includes(tk))) {
    return {
      matched: true,
      score: 42 + bonus,
      matchReason: `Quê quán: ${m.hometown || m.birthPlace}`,
      matchType: 'location',
      highlightTerms: tokens,
    };
  }
  if (burialNorm && tokens.every((tk) => burialNorm.includes(tk))) {
    return { matched: true, score: 40 + bonus, matchReason: `An táng: ${m.burialPlace}`, matchType: 'burial', highlightTerms: tokens };
  }
  if (memNorm && tokens.every((tk) => memNorm.includes(tk))) {
    return { matched: true, score: 40 + bonus, matchReason: `Giỗ: ${m.lunarMemorialDate} ÂL`, matchType: 'memorial', highlightTerms: tokens };
  }
  if (tagNorm && tokens.every((tk) => tagNorm.includes(tk))) {
    return { matched: true, score: 38 + bonus, matchReason: `Thẻ: ${tagText}`, matchType: 'tag', highlightTerms: tokens };
  }

  // Partial fallback when tokens span across multiple fields
  if (m.otherName && tokens.some((tk) => altNorm.includes(tk))) {
    return { matched: true, score: 62 + bonus, matchReason: `Tên khác: ${m.otherName}`, matchType: 'alt_name', highlightTerms: tokens };
  }
  if (spouses.length > 0 && tokens.some((tk) => spousesNorm.includes(tk))) {
    const sp = spouses.find((s) => tokens.some((tk) => normalizeSearchText(s.fullName).includes(tk))) ?? spouses[0];
    return {
      matched: true,
      score: 54 + bonus,
      matchReason: `${m.gender === 'female' ? 'Vợ' : 'Chồng'} của: ${sp.fullName}`,
      matchType: 'spouse',
      highlightTerms: tokens,
    };
  }
  if (father && tokens.some((tk) => fatherNorm.includes(tk))) {
    return { matched: true, score: 52 + bonus, matchReason: `Con của: ${father.fullName}`, matchType: 'parent', highlightTerms: tokens };
  }
  if (mother && tokens.some((tk) => motherNorm.includes(tk))) {
    return { matched: true, score: 52 + bonus, matchReason: `Con của: ${mother.fullName}`, matchType: 'parent', highlightTerms: tokens };
  }
  if (children.length > 0 && tokens.some((tk) => childrenNorm.includes(tk))) {
    const ch = children.find((c) => tokens.some((tk) => normalizeSearchText(c.fullName).includes(tk))) ?? children[0];
    return {
      matched: true,
      score: 50 + bonus,
      matchReason: `${m.gender === 'female' ? 'Mẹ' : 'Cha'} của: ${ch.fullName}`,
      matchType: 'child',
      highlightTerms: tokens,
    };
  }
  if (cccdNorm && tokens.some((tk) => tk.length >= 4 && cccdNorm.includes(tk.replace(/\D/g, '')))) {
    return { matched: true, score: 80 + bonus, matchReason: `Khớp CCCD: ${privatePii?.cccd}`, matchType: 'cccd', highlightTerms: tokens };
  }
  if (addressNorm && tokens.some((tk) => addressNorm.includes(tk))) {
    return { matched: true, score: 46 + bonus, matchReason: `Địa chỉ: ${privatePii?.detailedAddress}`, matchType: 'address', highlightTerms: tokens };
  }
  if (occNorm && tokens.some((tk) => occNorm.includes(tk))) {
    return { matched: true, score: 44 + bonus, matchReason: `Nghề: ${m.occupation}`, matchType: 'occupation', highlightTerms: tokens };
  }
  if (provNorm && tokens.some((tk) => provNorm.includes(tk))) {
    return { matched: true, score: 42 + bonus, matchReason: `Nơi ở: ${m.province}`, matchType: 'location', highlightTerms: tokens };
  }
  if (homeNorm && tokens.some((tk) => homeNorm.includes(tk))) {
    return {
      matched: true,
      score: 40 + bonus,
      matchReason: `Quê quán: ${m.hometown || m.birthPlace}`,
      matchType: 'location',
      highlightTerms: tokens,
    };
  }
  if (burialNorm && tokens.some((tk) => burialNorm.includes(tk))) {
    return { matched: true, score: 38 + bonus, matchReason: `An táng: ${m.burialPlace}`, matchType: 'burial', highlightTerms: tokens };
  }
  if (memNorm && tokens.some((tk) => memNorm.includes(tk))) {
    return { matched: true, score: 38 + bonus, matchReason: `Giỗ: ${m.lunarMemorialDate} ÂL`, matchType: 'memorial', highlightTerms: tokens };
  }
  if (tagNorm && tokens.some((tk) => tagNorm.includes(tk))) {
    return { matched: true, score: 36 + bonus, matchReason: `Thẻ: ${tagText}`, matchType: 'tag', highlightTerms: tokens };
  }
  if (usedFuzzy) {
    return { matched: true, score: 26 + bonus, matchReason: `Gần đúng`, matchType: 'secondary', highlightTerms: tokens };
  }

  return { matched: true, score: 32 + bonus, matchReason: '', matchType: 'secondary', highlightTerms: tokens };
}

/**
 * Formats GAS-style parent summary line: "Con ông Đinh Xuân A & bà Nguyễn Thị B".
 */
export function formatParentSummaryLine(
  m: Member,
  memberById: Map<string, Member>
): string {
  const father = m.fatherId ? memberById.get(m.fatherId) : undefined;
  const mother = m.motherId ? memberById.get(m.motherId) : undefined;
  if (father && mother) return `Con ông ${father.fullName} & bà ${mother.fullName}`;
  if (father) return `Con ông ${father.fullName}`;
  if (mother) return `Con bà ${mother.fullName}`;
  return '';
}

/**
 * Splits original accented Vietnamese text into highlighted / plain segments
 * by matching normalized (accent-free) tokens back to original character offsets.
 */
export function splitHighlightSegments(
  originalText: string,
  rawQueryOrTokens: string | string[]
): HighlightSegment[] {
  if (!originalText) return [];
  const tokens = (
    Array.isArray(rawQueryOrTokens)
      ? rawQueryOrTokens
      : parseSmartSearchQuery(rawQueryOrTokens).textTokens
  )
    .map((t) => normalizeSearchText(t))
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length);

  if (tokens.length === 0) {
    return [{ text: originalText, highlight: false }];
  }

  // Build normalized string with exact index map back to originalText
  let normStr = '';
  const origStart: number[] = [];
  const origEnd: number[] = [];

  for (let i = 0; i < originalText.length; i++) {
    const ch = originalText[i];
    const chNorm = ch
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
    for (let k = 0; k < chNorm.length; k++) {
      normStr += chNorm[k];
      origStart.push(i);
      origEnd.push(i + 1);
    }
  }

  const marked = new Array<boolean>(originalText.length).fill(false);
  for (const tk of tokens) {
    let from = 0;
    while (from < normStr.length) {
      const idx = normStr.indexOf(tk, from);
      if (idx === -1) break;
      const start = origStart[idx];
      const end = origEnd[idx + tk.length - 1];
      for (let p = start; p < end; p++) marked[p] = true;
      from = idx + tk.length;
    }
  }

  const segments: HighlightSegment[] = [];
  let runStart = 0;
  for (let i = 1; i <= originalText.length; i++) {
    if (i === originalText.length || marked[i] !== marked[runStart]) {
      segments.push({
        text: originalText.slice(runStart, i),
        highlight: marked[runStart],
      });
      runStart = i;
    }
  }
  return segments;
}

export interface SmartQuickChip {
  label: string;
  query: string;
}

/**
 * Generates contextual 1-tap smart search suggestions based on actual clan data.
 */
export function buildSmartQuickChips(members: Member[]): SmartQuickChip[] {
  const active = members.filter((m) => !m.isDeleted);
  const chips: SmartQuickChip[] = [
    { label: 'Đời 1 (Thủy tổ)', query: 'đời 1' },
    { label: 'Còn sống', query: 'còn sống' },
    { label: 'Dâu / Rể', query: 'dâu rể' },
    { label: 'Từ 70 tuổi', query: 'thượng thọ' },
  ];

  // Add top province present in the dataset
  const provCount = new Map<string, number>();
  for (const m of active) {
    const p = m.province?.trim();
    if (p) provCount.set(p, (provCount.get(p) ?? 0) + 1);
  }
  const topProv = [...provCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (topProv) {
    chips.push({ label: topProv, query: topProv });
  }

  // Add a sample lunar memorial month present in the dataset
  const monthCount = new Map<number, number>();
  for (const m of active) {
    const mem = parseMemorialDayMonth(m.lunarMemorialDate);
    if (mem) monthCount.set(mem.month, (monthCount.get(mem.month) ?? 0) + 1);
  }
  const topMonth = [...monthCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (topMonth) {
    chips.push({ label: `Giỗ tháng ${topMonth} ÂL`, query: `giỗ tháng ${topMonth}` });
  }

  return chips.slice(0, 6);
}
