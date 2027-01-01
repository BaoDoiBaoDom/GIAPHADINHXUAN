import type { Gender, Marriage, Member } from '../types/genealogy';
import { normalizeVietnamese } from './genealogy';
import {
  buildMemberDisambiguationSummary,
  parseFlexibleDateInput,
} from './memberFormTools';
import { LIMITS } from './validation';

export type RelationPickerRole = 'father' | 'mother' | 'spouse' | 'child' | 'sibling';

export interface RelationCandidateContext {
  role: RelationPickerRole;
  /** ID of the member being edited/viewed (undefined when creating a brand-new member). */
  subjectId?: string;
  /** Full name of the subject (including draft input while creating/editing a member). */
  subjectFullName?: string;
  /** Optional explicit surname override of the subject. */
  subjectSurnameOverride?: string;
  subjectGender?: Gender;
  subjectGeneration?: number;
  subjectBirthYear?: number;
  subjectBranch?: string;
  /** Current (or draft) fatherId of the subject. */
  subjectFatherId?: string;
  /** Current (or draft) motherId of the subject. */
  subjectMotherId?: string;
  /** Current (or draft) spouse IDs of the subject. */
  subjectSpouseIds?: string[];
  /** Current (or draft) child IDs of the subject. */
  subjectChildIds?: string[];
}

export interface ScoredRelationCandidate {
  member: Member;
  /** 1 = Gợi ý sát nhất (trực tiếp từ quan hệ gần), 2 = Phù hợp (hồ sơ mồ côi / chưa nối cây đúng đời & họ), 3 = Mở rộng */
  tier: 1 | 2 | 3;
  /** Short, plain-language reason why this candidate is suggested (rendered as quiet text, no pills). */
  reasonLabel: string;
  /** Non-empty when selecting this candidate requires caution (e.g. replaces existing parent, in-law of another branch, or partner currently married). */
  warningLabel?: string;
  /** True when linking this candidate as a child/sibling would replace an already-assigned different parent. */
  wouldReplaceParent?: boolean;
  /** True when the candidate has no parents, no spouse, and no children (isolated/orphan) or is missing the target slot. */
  isIncompleteOrOrphan: boolean;
  score: number;
}

export interface RelationCandidateBundle {
  recommended: ScoredRelationCandidate[];
  extended: ScoredRelationCandidate[];
  recommendedTotal: number;
  extendedTotal: number;
  excludedInvalidCount: number;
  contextHint: string;
}

const MIN_PARENT_CHILD_AGE_GAP = 12;
const MAX_PLAUSIBLE_PARENT_GAP = 75;
const MAX_SPOUSE_AGE_DIFF = 30;
const MAX_SIBLING_AGE_DIFF = 30;
const LOCAL_GRAPH_MAX_HOPS = 3;

const NON_SURNAME_PREFIXES = new Set([
  'ong',
  'ba',
  'cu',
  'vo',
  'chong',
  'con',
  'cha',
  'me',
  'anh',
  'chi',
  'em',
  'co',
  'chu',
  'bac',
  'cau',
  'di',
  'khong',
  'chua',
  'thuy',
  'hieu',
  'phap',
]);

/**
 * Extracts normalized Vietnamese surname (first word of surnameOverride or fullName).
 * Returns '' when the name starts with a generic placeholder/honorific (e.g. "Cụ", "Ông", "Bà", "Không rõ").
 */
export function extractNormalizedSurname(fullName?: string, surnameOverride?: string): string {
  const source = (surnameOverride || fullName || '').trim();
  if (!source) return '';
  const norm = normalizeVietnamese(source)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return '';
  const firstToken = norm.split(' ')[0] ?? '';
  if (!firstToken || firstToken.length < 2 || /^\d+$/.test(firstToken)) return '';
  if (NON_SURNAME_PREFIXES.has(firstToken)) return '';
  return firstToken;
}

function extractBirthYear(m: Member): number | undefined {
  if (typeof m.birthYear === 'number' && Number.isInteger(m.birthYear) && m.birthYear >= 1500 && m.birthYear <= 2100) {
    return m.birthYear;
  }
  const parsed = parseFlexibleDateInput(m.birthDate ?? '');
  return parsed.year;
}

function getAllSpouseIds(
  memberId: string,
  byId: Map<string, Member>,
  marriages: Marriage[],
  extraSpouseIds?: string[]
): Set<string> {
  const out = new Set<string>();
  const m = byId.get(memberId);
  if (m) {
    for (const sid of m.spouseIds ?? []) {
      if (sid && sid !== memberId && byId.has(sid)) out.add(sid);
    }
  }
  for (const sid of extraSpouseIds ?? []) {
    if (sid && sid !== memberId && byId.has(sid)) out.add(sid);
  }
  for (const mr of marriages) {
    if (mr.husbandId === memberId && byId.has(mr.wifeId)) out.add(mr.wifeId);
    else if (mr.wifeId === memberId && byId.has(mr.husbandId)) out.add(mr.husbandId);
  }
  return out;
}

function getActiveSpouseIds(
  memberId: string,
  byId: Map<string, Member>,
  marriages: Marriage[]
): Set<string> {
  const divorced = new Set<string>();
  const active = new Set<string>();
  for (const mr of marriages) {
    if (mr.husbandId === memberId && byId.has(mr.wifeId)) {
      if (mr.status === 'divorced' || mr.status === 'widowed') divorced.add(mr.wifeId);
      else active.add(mr.wifeId);
    } else if (mr.wifeId === memberId && byId.has(mr.husbandId)) {
      if (mr.status === 'divorced' || mr.status === 'widowed') divorced.add(mr.husbandId);
      else active.add(mr.husbandId);
    }
  }
  const m = byId.get(memberId);
  if (m) {
    for (const sid of m.spouseIds ?? []) {
      if (sid && sid !== memberId && byId.has(sid) && !divorced.has(sid)) {
        active.add(sid);
      }
    }
  }
  return active;
}

/**
 * Collects all ancestors of `startIds` via `fatherId` / `motherId` with cycle protection.
 */
export function collectAncestorIdSet(
  startIds: string[],
  byId: Map<string, Member>
): Set<string> {
  const visited = new Set<string>();
  const queue: string[] = [];
  for (const id of startIds) {
    const m = byId.get(id);
    if (!m) continue;
    if (m.fatherId && byId.has(m.fatherId)) queue.push(m.fatherId);
    if (m.motherId && byId.has(m.motherId)) queue.push(m.motherId);
  }
  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (visited.has(curId)) continue;
    visited.add(curId);
    const cur = byId.get(curId);
    if (!cur) continue;
    if (cur.fatherId && byId.has(cur.fatherId) && !visited.has(cur.fatherId)) {
      queue.push(cur.fatherId);
    }
    if (cur.motherId && byId.has(cur.motherId) && !visited.has(cur.motherId)) {
      queue.push(cur.motherId);
    }
  }
  return visited;
}

/**
 * Collects all descendants of `startIds` via reverse parent->children edges with cycle protection.
 */
export function collectDescendantIdSet(
  startIds: string[],
  childrenMap: Map<string, string[]>
): Set<string> {
  const visited = new Set<string>();
  const queue: string[] = [];
  for (const id of startIds) {
    for (const cid of childrenMap.get(id) ?? []) {
      queue.push(cid);
    }
  }
  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (visited.has(curId)) continue;
    visited.add(curId);
    for (const cid of childrenMap.get(curId) ?? []) {
      if (!visited.has(cid)) queue.push(cid);
    }
  }
  return visited;
}

/**
 * Computes undirected shortest-path BFS distances from the subject (supporting both saved and draft links).
 * Members absent from the returned map belong to completely separate/detached islands (orphans).
 */
function computeUndirectedBfsDistances(
  byId: Map<string, Member>,
  marriages: Marriage[],
  subjectKey: string,
  draftLinks: {
    fatherId?: string;
    motherId?: string;
    spouseIds: Set<string>;
    childIds: Set<string>;
  }
): Map<string, number> {
  const adj = new Map<string, Set<string>>();
  const addEdge = (a: string, b: string) => {
    if (!a || !b || a === b) return;
    let sa = adj.get(a);
    if (!sa) {
      sa = new Set<string>();
      adj.set(a, sa);
    }
    sa.add(b);
    let sb = adj.get(b);
    if (!sb) {
      sb = new Set<string>();
      adj.set(b, sb);
    }
    sb.add(a);
  };

  for (const m of byId.values()) {
    if (m.fatherId && byId.has(m.fatherId)) addEdge(m.id, m.fatherId);
    if (m.motherId && byId.has(m.motherId)) addEdge(m.id, m.motherId);
    for (const sid of m.spouseIds ?? []) {
      if (sid && byId.has(sid)) addEdge(m.id, sid);
    }
  }
  for (const mr of marriages) {
    if (byId.has(mr.husbandId) && byId.has(mr.wifeId)) {
      addEdge(mr.husbandId, mr.wifeId);
    }
  }

  // Inject draft edges around subjectKey so newly created / edited drafts get identical BFS topology
  if (draftLinks.fatherId && byId.has(draftLinks.fatherId)) {
    addEdge(subjectKey, draftLinks.fatherId);
  }
  if (draftLinks.motherId && byId.has(draftLinks.motherId)) {
    addEdge(subjectKey, draftLinks.motherId);
  }
  for (const sid of draftLinks.spouseIds) {
    if (byId.has(sid)) addEdge(subjectKey, sid);
  }
  for (const cid of draftLinks.childIds) {
    if (byId.has(cid)) addEdge(subjectKey, cid);
  }

  const dist = new Map<string, number>();
  dist.set(subjectKey, 0);
  const queue: string[] = [subjectKey];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const d = dist.get(cur)!;
    const neighbors = adj.get(cur);
    if (!neighbors) continue;
    for (const nxt of neighbors) {
      if (!dist.has(nxt)) {
        dist.set(nxt, d + 1);
        queue.push(nxt);
      }
    }
  }
  return dist;
}

/**
 * Detects whether a parentless candidate is actually a married-in spouse ("Dâu / Rể")
 * already attached to another branch of the family tree via their spouse.
 *
 * Crucial distinction:
 * - "Nguyễn Doãn Chương (Vợ: Đinh Thị Lê)" -> has NO father/mother, but his wife Đinh Thị Lê
 *   IS attached to the clan tree (has parents / belongs to subject's tree). He is a Rể, NOT an orphan!
 * - "Đinh Xuân Mồ Côi (Vợ: Lê Thị Vợ)" where NEITHER has parents and NEITHER is connected to subject's
 *   tree -> detached mini-island, NOT an in-law of another branch!
 */
function detectMarriedInLaw(
  candidate: Member,
  byId: Map<string, Member>,
  marriages: Marriage[],
  bfsDist: Map<string, number>,
  subjectId: string | undefined,
  subjectIsConnectedToTree: boolean
): { isMarriedInLaw: boolean; spouseName?: string; spouseId?: string } {
  const hasOwnParents = Boolean(
    (candidate.fatherId && byId.has(candidate.fatherId)) ||
      (candidate.motherId && byId.has(candidate.motherId))
  );
  if (hasOwnParents) return { isMarriedInLaw: false };

  const spouseIds = getAllSpouseIds(candidate.id, byId, marriages);
  for (const spId of spouseIds) {
    if (spId === subjectId) continue;
    const sp = byId.get(spId);
    if (!sp) continue;
    const spouseHasParents = Boolean(
      (sp.fatherId && byId.has(sp.fatherId)) || (sp.motherId && byId.has(sp.motherId))
    );
    const spouseInSubjectTree = subjectIsConnectedToTree && bfsDist.has(spId);
    if (spouseHasParents || spouseInSubjectTree) {
      return {
        isMarriedInLaw: true,
        spouseName: sp.fullName,
        spouseId: spId,
      };
    }
  }
  return { isMarriedInLaw: false };
}

function buildSearchMatchScore(
  m: Member,
  normQuery: string,
  tokens: string[],
  byId: Map<string, Member>,
  marriages: Marriage[]
): number | null {
  if (!normQuery) return 0;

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
  const father = m.fatherId ? byId.get(m.fatherId) : undefined;
  const mother = m.motherId ? byId.get(m.motherId) : undefined;
  const spouseIds = getAllSpouseIds(m.id, byId, marriages);
  const normFather = father ? normalizeVietnamese(father.fullName) : '';
  const normMother = mother ? normalizeVietnamese(mother.fullName) : '';
  const normSpouses = Array.from(spouseIds)
    .map((sid) => normalizeVietnamese(byId.get(sid)?.fullName ?? ''))
    .join(' ');
  const normPlace = normalizeVietnamese(
    [m.province ?? '', m.hometown ?? '', m.birthPlace ?? ''].join(' ')
  );
  const birthOrderStr = m.birthOrder ? `con thu ${m.birthOrder} thu ${m.birthOrder}` : '';

  const haystack = [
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

  if (!tokens.every((tk) => haystack.includes(tk))) return null;

  const nameTokenHits = tokens.filter((tk) => normName.includes(tk)).length;
  if (normName === normQuery) return 60;
  if (normId === normQuery) return 55;
  if (normName.startsWith(normQuery)) return 48;
  if (normName.includes(normQuery)) return 42;
  if (tokens.every((tk) => normName.includes(tk))) return 38;
  if (nameTokenHits > 0) return 24 + Math.min(12, nameTokenHits * 5);
  if (normId.includes(normQuery)) return 22;
  if (normOther.includes(normQuery)) return 20;
  if (normFather.includes(normQuery) || normMother.includes(normQuery)) return 16;
  if (normSpouses.includes(normQuery)) return 14;
  return 10;
}

function isIsolatedMember(
  m: Member,
  childrenMap: Map<string, string[]>,
  byId: Map<string, Member>,
  marriages: Marriage[]
): boolean {
  const hasParent = Boolean(
    (m.fatherId && byId.has(m.fatherId)) || (m.motherId && byId.has(m.motherId))
  );
  const hasChildren = (childrenMap.get(m.id)?.length ?? 0) > 0;
  const hasSpouse = getAllSpouseIds(m.id, byId, marriages).size > 0;
  return !hasParent && !hasChildren && !hasSpouse;
}

function normalizeBranch(branch?: string): string {
  return normalizeVietnamese(branch ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Smart genealogy relationship candidate engine v2 (Graph Topology + In-Law Detection + Surname Alignment):
 * 1. Hard-excludes every graph-invalid candidate (self, cycles/ancestors/descendants,
 *    wrong parent gender, biological age impossibilities < 12 yrs, close blood-relative marriage
 *    including siblings/aunts/uncles/nieces/nephews/first cousins, in-law incest such as linking
 *    a child's spouse as a child or a sibling's spouse as a sibling).
 * 2. Splits valid candidates into:
 *    - `recommended` (Tier 1 direct local-neighborhood inference + Tier 2 truly unattached orphans /
 *      detached islands matching generation, age, and patrilineal surname where applicable).
 *    - `extended` (Tier 3 valid fallback: distant branches already connected on the tree, married-in
 *      Dâu/Rể of other branches, different-surname adoption/half-sibling exceptions, reassigning
 *      existing parents, or remarriage) with explicit Vietnamese warnings.
 */
export function getRelationPickerCandidates(
  members: Member[],
  marriages: Marriage[],
  context: RelationCandidateContext,
  query = '',
  options?: {
    excludeIds?: string[];
    limit?: number;
  }
): RelationCandidateBundle {
  const limit = options?.limit ?? 30;
  const byId = new Map<string, Member>();
  const childrenMap = new Map<string, string[]>();

  for (const m of members) {
    if (m.isDeleted) continue;
    byId.set(m.id, m);
  }

  for (const m of byId.values()) {
    if (m.fatherId && byId.has(m.fatherId)) {
      const list = childrenMap.get(m.fatherId) ?? [];
      list.push(m.id);
      childrenMap.set(m.fatherId, list);
    }
    if (m.motherId && byId.has(m.motherId)) {
      const list = childrenMap.get(m.motherId) ?? [];
      list.push(m.id);
      childrenMap.set(m.motherId, list);
    }
  }

  // Also include draft child links if subject is in Add/Edit modal
  if (context.subjectId && context.subjectChildIds?.length) {
    const existingList = childrenMap.get(context.subjectId) ?? [];
    const merged = Array.from(new Set([...existingList, ...context.subjectChildIds]));
    childrenMap.set(context.subjectId, merged);
  }

  const subject = context.subjectId ? byId.get(context.subjectId) : undefined;
  const subjectFullName = context.subjectFullName ?? subject?.fullName ?? '';
  const subjectSurnameOverride = context.subjectSurnameOverride ?? subject?.surnameOverride;
  const subjectSurname = extractNormalizedSurname(subjectFullName, subjectSurnameOverride);
  const subjectGender = context.subjectGender ?? subject?.gender;
  const subjectGen = context.subjectGeneration ?? subject?.generation;
  const subjectBirthYear =
    context.subjectBirthYear ?? (subject ? extractBirthYear(subject) : undefined);
  const subjectBranch = normalizeBranch(context.subjectBranch ?? subject?.branch);
  const subjectFatherId = context.subjectFatherId ?? subject?.fatherId;
  const subjectMotherId = context.subjectMotherId ?? subject?.motherId;
  const subjectFather = subjectFatherId ? byId.get(subjectFatherId) : undefined;
  const subjectMother = subjectMotherId ? byId.get(subjectMotherId) : undefined;

  // Expected patrilineal surname for sibling/father inference
  const subjectPatrilinealSurname =
    (subjectFather ? extractNormalizedSurname(subjectFather.fullName, subjectFather.surnameOverride) : '') ||
    subjectSurname;

  // Build effective spouse IDs & child IDs for subject (including draft state in Add Member)
  const subjectSpouseIds = new Set<string>(context.subjectSpouseIds ?? []);
  if (subject) {
    for (const sid of getAllSpouseIds(subject.id, byId, marriages)) {
      subjectSpouseIds.add(sid);
    }
  }
  const subjectChildIds = new Set<string>(context.subjectChildIds ?? []);
  if (subject) {
    for (const cid of childrenMap.get(subject.id) ?? []) {
      subjectChildIds.add(cid);
    }
  }

  // Husband surnames (useful when Mother is picking a Child — children typically carry Father's surname)
  const subjectHusbandSurnames = new Set<string>();
  if (subjectGender === 'female') {
    for (const spId of subjectSpouseIds) {
      const sp = byId.get(spId);
      if (sp && sp.gender === 'male') {
        const sn = extractNormalizedSurname(sp.fullName, sp.surnameOverride);
        if (sn) subjectHusbandSurnames.add(sn);
      }
    }
  }

  // Undirected BFS graph topology from subject (handles both saved and brand-new draft subjects)
  const virtualSubjectKey = context.subjectId ?? '__DRAFT_SUBJECT__';
  const bfsDist = computeUndirectedBfsDistances(byId, marriages, virtualSubjectKey, {
    fatherId: subjectFatherId,
    motherId: subjectMotherId,
    spouseIds: subjectSpouseIds,
    childIds: subjectChildIds,
  });
  // Subject is already attached to a family tree if at least 1 other person is reachable
  const subjectIsConnectedToTree = bfsDist.size > 1;

  // Build full ancestor & descendant sets (even for brand-new draft members via draft parents/children!)
  const ancestorSeeds: string[] = [];
  if (subject) ancestorSeeds.push(subject.id);
  const ancestorIds = collectAncestorIdSet(ancestorSeeds, byId);
  if (subjectFatherId && byId.has(subjectFatherId)) {
    ancestorIds.add(subjectFatherId);
    for (const id of collectAncestorIdSet([subjectFatherId], byId)) ancestorIds.add(id);
  }
  if (subjectMotherId && byId.has(subjectMotherId)) {
    ancestorIds.add(subjectMotherId);
    for (const id of collectAncestorIdSet([subjectMotherId], byId)) ancestorIds.add(id);
  }

  const descendantSeeds: string[] = [];
  if (subject) descendantSeeds.push(subject.id);
  const descendantIds = collectDescendantIdSet(descendantSeeds, childrenMap);
  for (const cid of subjectChildIds) {
    if (byId.has(cid)) {
      descendantIds.add(cid);
      for (const d of collectDescendantIdSet([cid], childrenMap)) descendantIds.add(d);
    }
  }

  // Direct siblings of subject (sharing fatherId or motherId)
  const subjectSiblingIds = new Set<string>();
  if (subjectFatherId || subjectMotherId) {
    for (const m of byId.values()) {
      if (m.id === context.subjectId) continue;
      if (
        (subjectFatherId && m.fatherId === subjectFatherId) ||
        (subjectMotherId && m.motherId === subjectMotherId)
      ) {
        subjectSiblingIds.add(m.id);
      }
    }
  }

  // Spouses of subject's immediate relatives (anh rể/chị dâu, con dâu/con rể, thông gia parents-in-law)
  const subjectSiblingSpouseIds = new Set<string>();
  for (const sibId of subjectSiblingIds) {
    for (const spId of getAllSpouseIds(sibId, byId, marriages)) {
      if (spId !== context.subjectId) subjectSiblingSpouseIds.add(spId);
    }
  }

  const subjectChildSpouseIds = new Set<string>();
  for (const cid of subjectChildIds) {
    for (const spId of getAllSpouseIds(cid, byId, marriages)) {
      if (spId !== context.subjectId) subjectChildSpouseIds.add(spId);
    }
  }

  // Subject's parents-in-law (bố mẹ vợ / bố mẹ chồng — should NEVER be suggested as subject's own parents!)
  const subjectParentsInLawIds = new Set<string>();
  for (const spId of subjectSpouseIds) {
    const sp = byId.get(spId);
    if (!sp) continue;
    if (sp.fatherId && byId.has(sp.fatherId)) subjectParentsInLawIds.add(sp.fatherId);
    if (sp.motherId && byId.has(sp.motherId)) subjectParentsInLawIds.add(sp.motherId);
  }

  // Close blood relatives (ancestors, descendants, siblings, aunts/uncles, nieces/nephews, 1st cousins)
  const closeBloodRelativeIds = new Set<string>([
    ...ancestorIds,
    ...descendantIds,
    ...subjectSiblingIds,
  ]);
  // Nieces & nephews (children of siblings)
  for (const sibId of subjectSiblingIds) {
    for (const cid of childrenMap.get(sibId) ?? []) {
      closeBloodRelativeIds.add(cid);
    }
  }
  // Aunts/uncles (siblings of father or mother) & 1st cousins (their children)
  const parentObjs = [subjectFather, subjectMother].filter((p): p is Member => Boolean(p));
  for (const p of parentObjs) {
    const gpIds = [p.fatherId, p.motherId].filter((id): id is string => Boolean(id && byId.has(id)));
    for (const gpId of gpIds) {
      for (const auntUncleId of childrenMap.get(gpId) ?? []) {
        if (auntUncleId === p.id) continue;
        closeBloodRelativeIds.add(auntUncleId);
        for (const cousinId of childrenMap.get(auntUncleId) ?? []) {
          closeBloodRelativeIds.add(cousinId);
        }
      }
    }
  }
  if (context.subjectId) closeBloodRelativeIds.delete(context.subjectId);

  // Role-specific direct family inference sets (Tier 1 Gold!)
  const otherParentSpouseIds = new Set<string>(); // e.g. Father's wives when picking Mother
  const siblingOtherParentIds = new Set<string>(); // e.g. Siblings' mothers when picking Mother
  const sharedChildCoparentIds = new Set<string>(); // e.g. Other parent of subject's children when picking Spouse
  const spouseUnlinkedChildIds = new Set<string>(); // e.g. Spouse's children missing subject's parent slot
  const coParentSpouseSiblingIds = new Set<string>(); // e.g. Child of Father's wife (missing Father) when picking Sibling

  if (context.role === 'mother') {
    if (subjectFatherId && byId.has(subjectFatherId)) {
      for (const sid of getAllSpouseIds(subjectFatherId, byId, marriages)) {
        const sp = byId.get(sid);
        if (sp && sp.gender === 'female') otherParentSpouseIds.add(sid);
      }
    }
    for (const sibId of subjectSiblingIds) {
      const sib = byId.get(sibId);
      if (sib?.motherId && byId.has(sib.motherId)) {
        siblingOtherParentIds.add(sib.motherId);
      }
    }
  } else if (context.role === 'father') {
    if (subjectMotherId && byId.has(subjectMotherId)) {
      for (const sid of getAllSpouseIds(subjectMotherId, byId, marriages)) {
        const sp = byId.get(sid);
        if (sp && sp.gender === 'male') otherParentSpouseIds.add(sid);
      }
    }
    for (const sibId of subjectSiblingIds) {
      const sib = byId.get(sibId);
      if (sib?.fatherId && byId.has(sib.fatherId)) {
        siblingOtherParentIds.add(sib.fatherId);
      }
    }
  } else if (context.role === 'spouse') {
    for (const cid of subjectChildIds) {
      const ch = byId.get(cid);
      if (!ch) continue;
      if (ch.fatherId && ch.fatherId !== context.subjectId && byId.has(ch.fatherId)) {
        sharedChildCoparentIds.add(ch.fatherId);
      }
      if (ch.motherId && ch.motherId !== context.subjectId && byId.has(ch.motherId)) {
        sharedChildCoparentIds.add(ch.motherId);
      }
    }
  } else if (context.role === 'child') {
    const parentSlot: 'fatherId' | 'motherId' =
      subjectGender === 'female' ? 'motherId' : 'fatherId';
    for (const spId of subjectSpouseIds) {
      for (const cid of childrenMap.get(spId) ?? []) {
        const ch = byId.get(cid);
        if (ch && !ch[parentSlot]) {
          spouseUnlinkedChildIds.add(cid);
        }
      }
    }
  } else if (context.role === 'sibling') {
    // Detect children of Father's spouse(s) who lack Father, or children of Mother's spouse(s) who lack Mother
    if (subjectFatherId && byId.has(subjectFatherId)) {
      for (const wifeId of getAllSpouseIds(subjectFatherId, byId, marriages)) {
        for (const cid of childrenMap.get(wifeId) ?? []) {
          const ch = byId.get(cid);
          if (ch && !ch.fatherId && cid !== context.subjectId) {
            coParentSpouseSiblingIds.add(cid);
          }
        }
      }
    }
    if (subjectMotherId && byId.has(subjectMotherId)) {
      for (const husbId of getAllSpouseIds(subjectMotherId, byId, marriages)) {
        for (const cid of childrenMap.get(husbId) ?? []) {
          const ch = byId.get(cid);
          if (ch && !ch.motherId && cid !== context.subjectId) {
            coParentSpouseSiblingIds.add(cid);
          }
        }
      }
    }
  }

  const explicitExcludes = new Set<string>(options?.excludeIds ?? []);
  if (context.subjectId) explicitExcludes.add(context.subjectId);

  const normQuery = normalizeVietnamese(query).replace(/\s+/g, ' ').trim();
  const tokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];

  const recommended: ScoredRelationCandidate[] = [];
  const extended: ScoredRelationCandidate[] = [];
  let excludedInvalidCount = 0;

  for (const candidate of byId.values()) {
    if (explicitExcludes.has(candidate.id)) {
      excludedInvalidCount++;
      continue;
    }

    const candBirthYear = extractBirthYear(candidate);
    const candBranch = normalizeBranch(candidate.branch);
    const candSurname = extractNormalizedSurname(candidate.fullName, candidate.surnameOverride);
    const sameBranch = Boolean(subjectBranch && candBranch && subjectBranch === candBranch);
    const isolated = isIsolatedMember(candidate, childrenMap, byId, marriages);
    const dist = bfsDist.get(candidate.id);
    const inSameComponent = dist !== undefined;
    const isLocalNeighborhood = dist !== undefined && dist <= LOCAL_GRAPH_MAX_HOPS;
    const inLawInfo = detectMarriedInLaw(
      candidate,
      byId,
      marriages,
      bfsDist,
      context.subjectId,
      subjectIsConnectedToTree
    );

    // ------------------------------------------------------------------
    // 1. HARD GRAPH & BIOLOGICAL EXCLUSIONS (NEVER SHOW!)
    // ------------------------------------------------------------------
    if (context.role === 'father' || context.role === 'mother') {
      const requiredGender: Gender = context.role === 'father' ? 'male' : 'female';
      if (candidate.gender !== requiredGender) {
        excludedInvalidCount++;
        continue;
      }
      // Cannot be descendant (would form cycle), spouse, sibling, sibling's/child's spouse, or the other parent
      if (
        descendantIds.has(candidate.id) ||
        subjectSpouseIds.has(candidate.id) ||
        subjectSiblingIds.has(candidate.id) ||
        subjectSiblingSpouseIds.has(candidate.id) ||
        subjectChildSpouseIds.has(candidate.id) ||
        (context.role === 'father' && candidate.id === subjectMotherId) ||
        (context.role === 'mother' && candidate.id === subjectFatherId)
      ) {
        excludedInvalidCount++;
        continue;
      }
      // Parent must be at least 12 years older than subject when both birth years are known
      if (
        candBirthYear !== undefined &&
        subjectBirthYear !== undefined &&
        candBirthYear > subjectBirthYear - MIN_PARENT_CHILD_AGE_GAP
      ) {
        excludedInvalidCount++;
        continue;
      }
    } else if (context.role === 'child') {
      // Cannot be ancestor (cycle), already child, spouse, sibling, or spouse of subject's child (con dâu/rể)
      if (
        ancestorIds.has(candidate.id) ||
        subjectChildIds.has(candidate.id) ||
        subjectSpouseIds.has(candidate.id) ||
        subjectSiblingIds.has(candidate.id) ||
        subjectChildSpouseIds.has(candidate.id)
      ) {
        excludedInvalidCount++;
        continue;
      }
      // Child must be at least 12 years younger than parent when both birth years are known
      if (
        candBirthYear !== undefined &&
        subjectBirthYear !== undefined &&
        subjectBirthYear > candBirthYear - MIN_PARENT_CHILD_AGE_GAP
      ) {
        excludedInvalidCount++;
        continue;
      }
    } else if (context.role === 'spouse') {
      // Cannot be already married to subject or any close blood relative (ancestors, descendants, siblings, aunts/uncles, nieces/nephews, 1st cousins)
      if (
        subjectSpouseIds.has(candidate.id) ||
        closeBloodRelativeIds.has(candidate.id)
      ) {
        excludedInvalidCount++;
        continue;
      }
      // Respect max spouses limit on candidate
      if ((candidate.spouseIds?.length ?? 0) >= LIMITS.maxSpouses) {
        excludedInvalidCount++;
        continue;
      }
    } else if (context.role === 'sibling') {
      // Cannot be already sibling, ancestor, descendant, spouse, or married to subject's sibling/child/parent
      if (
        subjectSiblingIds.has(candidate.id) ||
        ancestorIds.has(candidate.id) ||
        descendantIds.has(candidate.id) ||
        subjectSpouseIds.has(candidate.id) ||
        subjectSiblingSpouseIds.has(candidate.id) ||
        subjectChildSpouseIds.has(candidate.id)
      ) {
        excludedInvalidCount++;
        continue;
      }
      // Hard guard against bloodline conflict: if BOTH subject and candidate already have DIFFERENT parents
      const subjectHasParents = Boolean(subjectFatherId || subjectMotherId);
      const candHasParents = Boolean(candidate.fatherId || candidate.motherId);
      if (!subjectHasParents && !candHasParents) {
        // Neither has parents yet -> cannot sync sibling relationship until one has a parent
        excludedInvalidCount++;
        continue;
      }
      if (subjectHasParents && candHasParents) {
        const fatherConflict = Boolean(
          subjectFatherId && candidate.fatherId && subjectFatherId !== candidate.fatherId
        );
        const motherConflict = Boolean(
          subjectMotherId && candidate.motherId && subjectMotherId !== candidate.motherId
        );
        if (fatherConflict || motherConflict) {
          excludedInvalidCount++;
          continue;
        }
      }
      // Check age gap against the shared parents that will be assigned
      const targetFather =
        (subjectFatherId ? byId.get(subjectFatherId) : undefined) ??
        (candidate.fatherId ? byId.get(candidate.fatherId) : undefined);
      const targetMother =
        (subjectMotherId ? byId.get(subjectMotherId) : undefined) ??
        (candidate.motherId ? byId.get(candidate.motherId) : undefined);
      const receiverBirth = subjectHasParents ? candBirthYear : subjectBirthYear;
      if (receiverBirth !== undefined) {
        const fBirth = targetFather ? extractBirthYear(targetFather) : undefined;
        const mBirth = targetMother ? extractBirthYear(targetMother) : undefined;
        if (fBirth !== undefined && fBirth > receiverBirth - MIN_PARENT_CHILD_AGE_GAP) {
          excludedInvalidCount++;
          continue;
        }
        if (mBirth !== undefined && mBirth > receiverBirth - MIN_PARENT_CHILD_AGE_GAP) {
          excludedInvalidCount++;
          continue;
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. SEARCH QUERY MATCHING
    // ------------------------------------------------------------------
    const searchBonus = buildSearchMatchScore(candidate, normQuery, tokens, byId, marriages);
    if (searchBonus === null) continue;

    // ------------------------------------------------------------------
    // 3. TIER CLASSIFICATION & CONTEXTUAL REASONING
    // ------------------------------------------------------------------
    let tier: 1 | 2 | 3 = 3;
    let score = searchBonus;
    let reasonLabel = '';
    let warningLabel: string | undefined;
    let wouldReplaceParent = false;
    let isIncompleteOrOrphan = isolated;

    if (context.role === 'father' || context.role === 'mother') {
      const otherParentName =
        context.role === 'mother'
          ? subjectFather?.fullName
          : subjectMother?.fullName;
      const expectedGen = subjectGen !== undefined ? Math.max(1, subjectGen - 1) : undefined;
      const genDiff = expectedGen !== undefined ? Math.abs(candidate.generation - expectedGen) : undefined;
      const ageGap =
        candBirthYear !== undefined && subjectBirthYear !== undefined
          ? subjectBirthYear - candBirthYear
          : undefined;
      const plausibleAge =
        ageGap === undefined || (ageGap >= MIN_PARENT_CHILD_AGE_GAP && ageGap <= MAX_PLAUSIBLE_PARENT_GAP);
      const hasChildren = (childrenMap.get(candidate.id)?.length ?? 0) > 0;
      const isParentInLaw = subjectParentsInLawIds.has(candidate.id);
      const fatherSurnameMismatch =
        context.role === 'father' &&
        Boolean(subjectSurname && candSurname && subjectSurname !== candSurname);
      isIncompleteOrOrphan = isolated || !inSameComponent;

      if (otherParentSpouseIds.has(candidate.id)) {
        tier = 1;
        score += 340;
        const relWord = context.role === 'mother' ? 'Vợ của Cha' : 'Chồng của Mẹ';
        reasonLabel = otherParentName ? `${relWord} (${otherParentName})` : relWord;
      } else if (siblingOtherParentIds.has(candidate.id)) {
        tier = 1;
        score += 310;
        reasonLabel = `${context.role === 'mother' ? 'Mẹ' : 'Cha'} của anh/chị/em cùng nhà`;
      } else if (isParentInLaw) {
        // Spouse's parent (thông gia) -> never suggest in Phù hợp!
        tier = 3;
        score += 5;
        reasonLabel = `Đời ${candidate.generation}`;
        warningLabel = 'Đang là cha/mẹ của vợ/chồng (thông gia)';
      } else if (
        // Case A: Subject is already connected to the clan tree -> ONLY suggest detached orphans / islands
        // (or very close local nodes) in Phù hợp; distant tree branches stay in Mở rộng!
        subjectIsConnectedToTree &&
        inSameComponent &&
        !isLocalNeighborhood
      ) {
        tier = 3;
        score += 20 + (sameBranch ? 10 : 0) + (genDiff === 0 ? 15 : 0);
        reasonLabel = `Đang ở nhánh xa trên phả đồ · Đời ${candidate.generation}`;
        if (ageGap !== undefined && ageGap > MAX_PLAUSIBLE_PARENT_GAP) {
          warningLabel = `Chênh lệch tuổi lớn (${ageGap} năm)`;
        }
      } else if (fatherSurnameMismatch) {
        // Father role with different surname -> move to Extended (valid for cha dượng / cha nuôi)
        tier = 3;
        score += 45 + (isolated ? 20 : 0) + (genDiff === 0 ? 15 : 0);
        reasonLabel = `Khác họ · Đời ${candidate.generation}`;
        warningLabel = 'Khác họ với hồ sơ (chỉ chọn nếu là cha dượng / cha nuôi)';
      } else if (
        !subjectIsConnectedToTree &&
        genDiff === 0 &&
        plausibleAge &&
        (sameBranch || isolated || !subjectBranch)
      ) {
        // Case B: Subject is a brand-new / completely isolated orphan joining the tree for the first time
        tier = 2;
        score +=
          175 +
          (sameBranch ? 25 : 0) +
          (isolated ? 20 : !hasChildren ? 15 : 0) +
          (context.role === 'father' && subjectSurname && candSurname === subjectSurname ? 25 : 0);
        reasonLabel = isolated
          ? 'Hồ sơ rời chưa nối cây'
          : `Đúng đời trên (Đời ${candidate.generation})${!hasChildren ? ' · Chưa có con' : ''}`;
      } else if (
        subjectIsConnectedToTree &&
        !inSameComponent &&
        plausibleAge &&
        (isolated || genDiff === undefined || genDiff <= 1)
      ) {
        // Truly detached orphan / unattached island profile
        tier = 2;
        score +=
          190 +
          (isolated ? 35 : 15) +
          (genDiff === 0 ? 30 : 10) +
          (sameBranch ? 15 : 0);
        reasonLabel = isolated
          ? 'Hồ sơ mồ côi chưa nối cây'
          : `Nhánh rời chưa nối cây · Đời ${candidate.generation}`;
      } else if (
        subjectIsConnectedToTree &&
        isLocalNeighborhood &&
        plausibleAge &&
        genDiff === 0 &&
        !inLawInfo.isMarriedInLaw
      ) {
        tier = 2;
        score += 170 + (sameBranch ? 20 : 0);
        reasonLabel = `Nhánh gần · Đời ${candidate.generation}`;
      } else {
        tier = 3;
        score += 20 + (sameBranch ? 10 : 0) + (genDiff !== undefined ? Math.max(0, 10 - genDiff * 3) : 0);
        reasonLabel =
          genDiff !== undefined && genDiff > 1
            ? `Khác thế hệ (Đời ${candidate.generation})`
            : `Đời ${candidate.generation}`;
        if (ageGap !== undefined && ageGap > MAX_PLAUSIBLE_PARENT_GAP) {
          warningLabel = `Chênh lệch tuổi lớn (${ageGap} năm)`;
        }
      }
    } else if (context.role === 'child') {
      const parentSlot: 'fatherId' | 'motherId' =
        subjectGender === 'female' ? 'motherId' : 'fatherId';
      const existingSlotParentId = candidate[parentSlot];
      const existingSlotParent = existingSlotParentId ? byId.get(existingSlotParentId) : undefined;
      const missingThisSlot = !existingSlotParent;
      isIncompleteOrOrphan = (missingThisSlot && !inLawInfo.isMarriedInLaw) || isolated;

      const expectedGen = subjectGen !== undefined ? Math.min(30, subjectGen + 1) : undefined;
      const genDiff = expectedGen !== undefined ? Math.abs(candidate.generation - expectedGen) : undefined;
      const ageGap =
        candBirthYear !== undefined && subjectBirthYear !== undefined
          ? candBirthYear - subjectBirthYear
          : undefined;
      const plausibleAge =
        ageGap === undefined || (ageGap >= MIN_PARENT_CHILD_AGE_GAP && ageGap <= MAX_PLAUSIBLE_PARENT_GAP);

      // Patrilineal surname check applies when subject is Cha (male); when subject is Mẹ, children usually carry husband's surname
      const fatherSurnameMismatch =
        subjectGender === 'male' &&
        Boolean(subjectSurname && candSurname && subjectSurname !== candSurname);
      const matchesHusbandSurname =
        subjectGender === 'female' && Boolean(candSurname && subjectHusbandSurnames.has(candSurname));

      if (spouseUnlinkedChildIds.has(candidate.id)) {
        tier = 1;
        score += 340;
        const otherName =
          subjectGender === 'female'
            ? candidate.fatherId
              ? byId.get(candidate.fatherId)?.fullName
              : undefined
            : candidate.motherId
              ? byId.get(candidate.motherId)?.fullName
              : undefined;
        reasonLabel = otherName
          ? `Con của vợ/chồng (${otherName}) · Chưa gắn ${subjectGender === 'female' ? 'Mẹ' : 'Cha'}`
          : `Con của vợ/chồng · Chưa gắn ${subjectGender === 'female' ? 'Mẹ' : 'Cha'}`;
      } else if (!missingThisSlot) {
        // ALREADY HAS A DIFFERENT FATHER/MOTHER -> strictly Tier 3 (hidden by default!) with explicit warning
        tier = 3;
        wouldReplaceParent = true;
        score += 10;
        const slotName = subjectGender === 'female' ? 'Mẹ' : 'Cha';
        reasonLabel = `Đã gắn ${slotName}: ${existingSlotParent?.fullName ?? existingSlotParentId}`;
        warningLabel = `Đã có ${slotName} (${existingSlotParent?.fullName ?? existingSlotParentId}) — gắn sẽ thay thế`;
      } else if (inLawInfo.isMarriedInLaw) {
        // CRITICAL FIX: Married-in Dâu/Rể of another branch (e.g. Đào Thị Huyền) is NOT an orphan child!
        tier = 3;
        score += 15;
        reasonLabel = inLawInfo.spouseName
          ? `Hồ sơ Dâu/Rể (vợ/chồng của ${inLawInfo.spouseName})`
          : 'Hồ sơ Dâu/Rể đã nối vào nhánh khác';
        warningLabel = inLawInfo.spouseName
          ? `Đang là vợ/chồng của ${inLawInfo.spouseName} trong cây phả đồ (không phải hồ sơ mồ côi)`
          : 'Đã gắn hôn phối vào nhánh khác trên cây phả đồ';
      } else if (subjectIsConnectedToTree && inSameComponent && !isLocalNeighborhood) {
        // Already attached to a distant branch (e.g. only has Mother in another distant family)
        tier = 3;
        score += 25;
        reasonLabel = `Thuộc nhánh xa trên phả đồ · Đời ${candidate.generation}`;
        warningLabel = 'Đã nối với một nhánh khác xa trên cây phả đồ';
      } else if (fatherSurnameMismatch) {
        // Orphan with different surname when subject is Cha -> Extended (valid for con nuôi / con theo họ mẹ)
        tier = 3;
        score += 55 + (isolated ? 20 : 0) + (genDiff === 0 ? 15 : 0);
        reasonLabel = isolated
          ? 'Hồ sơ mồ côi khác họ'
          : `Chưa gắn Cha · Khác họ · Đời ${candidate.generation}`;
        warningLabel = 'Khác họ với Cha (chọn nếu là con nuôi hoặc theo họ mẹ)';
      } else if (plausibleAge && (isolated || genDiff === undefined || genDiff <= 1)) {
        tier = 2;
        score +=
          190 +
          (isolated ? 45 : 20) +
          (genDiff === 0 ? 35 : 10) +
          (sameBranch ? 20 : 0) +
          (matchesHusbandSurname ? 25 : 0);
        const missingLabel = subjectGender === 'female' ? 'Chưa gắn Mẹ' : 'Chưa gắn Cha';
        if (isolated) {
          reasonLabel = 'Hồ sơ mồ côi chưa nối cây';
        } else if (!candidate.fatherId && !candidate.motherId) {
          reasonLabel = `Nhánh rời chưa gắn Cha Mẹ · Đời ${candidate.generation}`;
        } else {
          reasonLabel = `${missingLabel} · Đời ${candidate.generation}`;
        }
      } else {
        tier = 3;
        score += 50 + (isolated ? 15 : 0) + (sameBranch ? 10 : 0);
        reasonLabel = `${subjectGender === 'female' ? 'Chưa gắn Mẹ' : 'Chưa gắn Cha'} · Đời ${candidate.generation}`;
        if (ageGap !== undefined && ageGap > MAX_PLAUSIBLE_PARENT_GAP) {
          warningLabel = `Chênh lệch tuổi lớn (${ageGap} năm)`;
        }
      }
    } else if (context.role === 'spouse') {
      const oppositeGender = subjectGender ? candidate.gender !== subjectGender : true;
      const candActiveSpouses = getActiveSpouseIds(candidate.id, byId, marriages);
      const candAllSpouses = getAllSpouseIds(candidate.id, byId, marriages);
      const isCurrentlySingle = candActiveSpouses.size === 0;
      const neverMarried = candAllSpouses.size === 0;
      isIncompleteOrOrphan = neverMarried || isCurrentlySingle || isolated;

      const genDiff = subjectGen !== undefined ? Math.abs(candidate.generation - subjectGen) : undefined;
      const ageDiff =
        candBirthYear !== undefined && subjectBirthYear !== undefined
          ? Math.abs(candBirthYear - subjectBirthYear)
          : undefined;
      const plausibleAge = ageDiff === undefined || ageDiff <= MAX_SPOUSE_AGE_DIFF;
      const sameClanSurnameInTree = Boolean(
        subjectIsConnectedToTree &&
          inSameComponent &&
          subjectSurname &&
          candSurname &&
          subjectSurname === candSurname
      );
      const differentSurnameBonus =
        subjectSurname && candSurname && subjectSurname !== candSurname ? 20 : 0;

      if (sharedChildCoparentIds.has(candidate.id)) {
        tier = 1;
        score += 340;
        reasonLabel = 'Đã có con chung · Chưa gắn hôn nhân';
      } else if (sameClanSurnameInTree) {
        // Already a bloodline descendant with same surname inside the same clan tree -> Extended with warning!
        tier = 3;
        score += 25 + (oppositeGender ? 15 : 0);
        reasonLabel = `Cùng họ trong cây phả đồ · Đời ${candidate.generation}`;
        warningLabel = 'Đã thuộc nhánh huyết thống cùng họ trong phả đồ — vui lòng kiểm tra kỹ';
      } else if (
        oppositeGender &&
        isCurrentlySingle &&
        plausibleAge &&
        (isolated || !inSameComponent || genDiff === undefined || genDiff <= 1)
      ) {
        // If subject is connected to tree, prefer truly detached/unattached profiles; distant already-attached people only if different surname & single
        if (subjectIsConnectedToTree && inSameComponent && !isLocalNeighborhood && !isolated) {
          tier = 3;
          score += 65 + differentSurnameBonus;
          reasonLabel = `Đang ở nhánh khác trên cây · Đời ${candidate.generation}`;
          warningLabel = 'Hồ sơ này đã nối vào một nhánh khác trong gia phả';
        } else {
          tier = 2;
          score +=
            190 +
            differentSurnameBonus +
            (neverMarried ? 30 : 15) +
            (isolated ? 40 : !inSameComponent ? 25 : 0) +
            (genDiff === 0 ? 30 : 10) +
            (ageDiff !== undefined ? Math.max(0, 20 - Math.floor(ageDiff / 2)) : 0);
          if (isolated) {
            reasonLabel = 'Hồ sơ rời chưa gắn vợ/chồng';
          } else if (neverMarried) {
            reasonLabel = `Chưa gắn vợ/chồng · Đời ${candidate.generation}`;
          } else {
            reasonLabel = `Hiện độc thân (đã góa/ly hôn) · Đời ${candidate.generation}`;
          }
        }
      } else if (oppositeGender && isCurrentlySingle && isolated) {
        tier = 2;
        score += 145 + differentSurnameBonus;
        reasonLabel = 'Hồ sơ rời chưa gắn vợ/chồng';
      } else {
        tier = 3;
        score += 20 + (oppositeGender ? 25 : 0) + (isCurrentlySingle ? 20 : 0);
        if (!oppositeGender) {
          reasonLabel = `Cùng giới tính · Đời ${candidate.generation}`;
          warningLabel = 'Cùng giới tính với hồ sơ đang chọn';
        } else if (!isCurrentlySingle) {
          const activePartnerName = byId.get(Array.from(candActiveSpouses)[0])?.fullName;
          reasonLabel = activePartnerName
            ? `Đang kết hôn với ${activePartnerName}`
            : 'Đã có hôn phối hiện tại';
          warningLabel = activePartnerName
            ? `Đang có hôn phối (${activePartnerName})`
            : 'Đang có hôn phối khác';
        } else {
          reasonLabel = `Khác thế hệ · Đời ${candidate.generation}`;
          if (ageDiff !== undefined && ageDiff > MAX_SPOUSE_AGE_DIFF) {
            warningLabel = `Chênh lệch ${ageDiff} tuổi`;
          }
        }
      }
    } else if (context.role === 'sibling') {
      const subjectHasParents = Boolean(subjectFatherId || subjectMotherId);
      const candHasParents = Boolean(candidate.fatherId || candidate.motherId);
      const genDiff = subjectGen !== undefined ? Math.abs(candidate.generation - subjectGen) : undefined;
      const ageDiff =
        candBirthYear !== undefined && subjectBirthYear !== undefined
          ? Math.abs(candBirthYear - subjectBirthYear)
          : undefined;
      const plausibleAge = ageDiff === undefined || ageDiff <= MAX_SIBLING_AGE_DIFF;
      isIncompleteOrOrphan = (!candHasParents && !inLawInfo.isMarriedInLaw) || isolated;

      if (subjectHasParents) {
        const missingBothParents = !candidate.fatherId && !candidate.motherId;
        const fillsMissingHalf =
          candHasParents &&
          ((Boolean(subjectFatherId) && !candidate.fatherId) ||
            (Boolean(subjectMotherId) && !candidate.motherId));
        const surnameMismatch = Boolean(
          subjectPatrilinealSurname && candSurname && subjectPatrilinealSurname !== candSurname
        );

        if (coParentSpouseSiblingIds.has(candidate.id)) {
          // Candidate's sole parent is married to subject's sole parent (local 3-hop family match!)
          tier = 1;
          score += 335;
          const candOnlyParent =
            (candidate.motherId ? byId.get(candidate.motherId)?.fullName : undefined) ??
            (candidate.fatherId ? byId.get(candidate.fatherId)?.fullName : undefined);
          reasonLabel = candOnlyParent
            ? `Con của ${candOnlyParent} (vợ/chồng của Cha/Mẹ) · Đồng bộ cùng nhà`
            : 'Con của vợ/chồng Cha/Mẹ · Đồng bộ cùng nhà';
        } else if (fillsMissingHalf && (genDiff === undefined || genDiff <= 1) && isLocalNeighborhood) {
          tier = 1;
          score += 300 + (sameBranch ? 25 : 0);
          reasonLabel = 'Thiếu 1 bên Cha/Mẹ · Đồng bộ cùng nhà';
        } else if (inLawInfo.isMarriedInLaw) {
          // CRITICAL FIX: Married-in Rể/Dâu (e.g. Nguyễn Doãn Chương, Vợ: Đinh Thị Lê) is NOT a missing-parent sibling!
          tier = 3;
          score += 10;
          reasonLabel = inLawInfo.spouseName
            ? `Hồ sơ Dâu/Rể (vợ/chồng của ${inLawInfo.spouseName})`
            : 'Hồ sơ Dâu/Rể đã nối vào nhánh khác';
          warningLabel = inLawInfo.spouseName
            ? `Đang là vợ/chồng của ${inLawInfo.spouseName} ở nhánh khác — không phải hồ sơ mồ côi`
            : 'Đã gắn hôn phối vào nhánh khác trong gia phả';
        } else if (inSameComponent && !isLocalNeighborhood) {
          // Already connected to a distant branch on the tree -> never suggest in Phù hợp!
          tier = 3;
          score += 20;
          reasonLabel = `Thuộc nhánh xa trên phả đồ · Đời ${candidate.generation}`;
          warningLabel = 'Hồ sơ đã nối với nhánh khác xa trên cây phả đồ';
        } else if (missingBothParents && surnameMismatch) {
          // Detached orphan with a different surname -> Extended (supports half-siblings cùng mẹ khác cha / con nuôi)
          tier = 3;
          score += 55 + (isolated ? 20 : 0) + (genDiff === 0 ? 15 : 0);
          reasonLabel = isolated
            ? 'Hồ sơ rời khác họ'
            : `Chưa gắn Cha Mẹ · Khác họ · Đời ${candidate.generation}`;
          warningLabel = 'Khác họ (chỉ chọn nếu cùng mẹ khác cha, con nuôi hoặc đổi họ)';
        } else if (
          missingBothParents &&
          plausibleAge &&
          !inSameComponent &&
          (isolated || genDiff === undefined || genDiff <= 1)
        ) {
          tier = 2;
          score += 210 + (isolated ? 40 : 15) + (genDiff === 0 ? 30 : 10) + (sameBranch ? 20 : 0);
          reasonLabel = isolated
            ? 'Hồ sơ mồ côi cùng họ · Chưa gắn Cha Mẹ'
            : `Nhánh rời cùng họ · Chưa gắn Cha Mẹ · Đời ${candidate.generation}`;
        } else {
          tier = 3;
          score += 30 + (missingBothParents ? 20 : 0);
          reasonLabel = missingBothParents
            ? `Chưa gắn Cha Mẹ · Đời ${candidate.generation}`
            : `Đời ${candidate.generation}`;
        }
      } else {
        // Subject has NO parents yet -> candidate MUST have parents so subject joins their family
        const candFather = candidate.fatherId ? byId.get(candidate.fatherId) : undefined;
        const candMother = candidate.motherId ? byId.get(candidate.motherId) : undefined;
        const candPatrilinealSurname =
          (candFather ? extractNormalizedSurname(candFather.fullName, candFather.surnameOverride) : '') ||
          candSurname;
        const surnameMismatch = Boolean(
          subjectSurname && candPatrilinealSurname && subjectSurname !== candPatrilinealSurname
        );
        const parentsDesc = [
          candFather ? `ông ${candFather.fullName}` : null,
          candMother ? `bà ${candMother.fullName}` : null,
        ]
          .filter(Boolean)
          .join(' & ');

        if (surnameMismatch) {
          tier = 3;
          score += 35;
          reasonLabel = parentsDesc
            ? `Khác họ · Con ${parentsDesc}`
            : `Khác họ · Đời ${candidate.generation}`;
          warningLabel = 'Khác họ (chỉ chọn nếu cùng mẹ khác cha hoặc con nuôi)';
        } else if (plausibleAge && (genDiff === undefined || genDiff <= 1) && (sameBranch || !subjectBranch)) {
          tier = 2;
          score += 195 + (genDiff === 0 ? 35 : 10) + (sameBranch ? 25 : 0);
          reasonLabel = parentsDesc
            ? `Cùng họ · Nhập cùng Cha Mẹ (${parentsDesc})`
            : `Cùng họ · Đời ${candidate.generation}`;
        } else {
          tier = 3;
          score += 25;
          reasonLabel = parentsDesc
            ? `Con ${parentsDesc} · Đời ${candidate.generation}`
            : `Đời ${candidate.generation}`;
        }
      }
    }

    const item: ScoredRelationCandidate = {
      member: candidate,
      tier,
      reasonLabel,
      warningLabel,
      wouldReplaceParent,
      isIncompleteOrOrphan,
      score,
    };

    if (tier === 1 || tier === 2) {
      recommended.push(item);
    } else {
      extended.push(item);
    }
  }

  const sortFn = (a: ScoredRelationCandidate, b: ScoredRelationCandidate) =>
    a.tier - b.tier ||
    b.score - a.score ||
    a.member.generation - b.member.generation ||
    a.member.fullName.localeCompare(b.member.fullName, 'vi');

  recommended.sort(sortFn);
  extended.sort(sortFn);

  const contextHint = buildContextHint(
    context,
    subjectGender,
    Boolean(subjectFatherId),
    Boolean(subjectMotherId),
    subjectIsConnectedToTree
  );

  return {
    recommended: recommended.slice(0, limit),
    extended: extended.slice(0, limit),
    recommendedTotal: recommended.length,
    extendedTotal: extended.length,
    excludedInvalidCount,
    contextHint,
  };
}

function buildContextHint(
  context: RelationCandidateContext,
  subjectGender: Gender | undefined,
  hasFather: boolean,
  hasMother: boolean,
  subjectIsConnectedToTree: boolean
): string {
  switch (context.role) {
    case 'father':
      if (hasMother) {
        return 'Ưu tiên chồng của Mẹ, cha của anh/chị/em và hồ sơ mồ côi cùng họ; đã tách nhánh xa & thông gia sang Mở rộng.';
      }
      return subjectIsConnectedToTree
        ? 'Ưu tiên cha của anh/chị/em và hồ sơ rời chưa nối cây cùng họ; đã tách người ở nhánh xa sang Mở rộng.'
        : 'Hồ sơ chưa nối cây — gợi ý hồ sơ nam cùng họ đúng đời trên; đã ẩn người gây vòng lặp/sai tuổi.';
    case 'mother':
      if (hasFather) {
        return 'Ưu tiên vợ của Cha (ruột/kế), mẹ của anh/chị/em và hồ sơ rời chưa nối cây; đã tách nhánh xa & thông gia.';
      }
      return subjectIsConnectedToTree
        ? 'Ưu tiên mẹ của anh/chị/em và hồ sơ rời chưa nối cây; đã tách người ở nhánh xa trên phả đồ sang Mở rộng.'
        : 'Hồ sơ chưa nối cây — gợi ý hồ sơ nữ đúng đời trên; đã ẩn người gây vòng lặp/sai tuổi.';
    case 'child': {
      const slot = subjectGender === 'female' ? 'Mẹ' : 'Cha';
      return subjectGender === 'male'
        ? `Ưu tiên con của vợ/chồng chưa gắn ${slot} và hồ sơ mồ côi cùng họ; đã lọc bỏ Dâu/Rể nhánh khác & người đã có Cha.`
        : `Ưu tiên con của vợ/chồng chưa gắn ${slot} và hồ sơ mồ côi chưa nối cây; đã lọc bỏ Dâu/Rể nhánh khác & người đã có Mẹ.`;
    }
    case 'spouse':
      return 'Ưu tiên người đã có con chung và hồ sơ rời khác giới; đã ẩn người cận huyết (anh chị em, cô chú bác, anh em họ) & tách nhánh cùng họ.';
    case 'sibling':
      return hasFather || hasMother
        ? 'Chỉ gợi ý con chung nhánh gần & hồ sơ mồ côi cùng họ chưa gắn Cha/Mẹ; đã tách Dâu/Rể nhánh khác và người khác họ sang Mở rộng.'
        : 'Hồ sơ chưa có Cha/Mẹ — gợi ý anh/chị/em cùng họ đã có Cha/Mẹ cùng đời để đồng bộ gia đình.';
  }
}

/**
 * Helper used by UI cards to inspect a specific candidate before confirming a link
 * (e.g. to warn when selecting from Extended mode will replace an existing parent,
 * pick a married-in Dâu/Rể of another branch, or link an already-married spouse).
 */
export function inspectLinkCandidateWarning(
  candidateId: string,
  members: Member[],
  marriages: Marriage[],
  context: RelationCandidateContext
): { warning?: string; wouldReplaceParent?: boolean; existingParentName?: string } {
  if (!candidateId) return {};
  const byId = new Map<string, Member>();
  for (const m of members) {
    if (!m.isDeleted) byId.set(m.id, m);
  }
  const cand = byId.get(candidateId);
  if (!cand) return {};

  const subject = context.subjectId ? byId.get(context.subjectId) : undefined;
  const subjectSpouseIds = new Set<string>(context.subjectSpouseIds ?? []);
  if (subject) {
    for (const sid of getAllSpouseIds(subject.id, byId, marriages)) subjectSpouseIds.add(sid);
  }
  const subjectChildIds = new Set<string>(context.subjectChildIds ?? []);
  for (const m of byId.values()) {
    if (context.subjectId && (m.fatherId === context.subjectId || m.motherId === context.subjectId)) {
      subjectChildIds.add(m.id);
    }
  }
  const bfsDist = computeUndirectedBfsDistances(byId, marriages, context.subjectId ?? '__DRAFT_SUBJECT__', {
    fatherId: context.subjectFatherId ?? subject?.fatherId,
    motherId: context.subjectMotherId ?? subject?.motherId,
    spouseIds: subjectSpouseIds,
    childIds: subjectChildIds,
  });
  const inLawInfo = detectMarriedInLaw(
    cand,
    byId,
    marriages,
    bfsDist,
    context.subjectId,
    bfsDist.size > 1
  );

  if (context.role === 'child') {
    const slot: 'fatherId' | 'motherId' =
      context.subjectGender === 'female' ? 'motherId' : 'fatherId';
    const existingParentId = cand[slot];
    if (existingParentId && existingParentId !== context.subjectId) {
      const existingParent = byId.get(existingParentId);
      const slotLabel = context.subjectGender === 'female' ? 'Mẹ' : 'Cha';
      return {
        wouldReplaceParent: true,
        existingParentName: existingParent?.fullName ?? existingParentId,
        warning: `${cand.fullName} hiện đã gắn ${slotLabel} là ${existingParent?.fullName ?? existingParentId}. Xác nhận sẽ chuyển ${slotLabel} sang hồ sơ này.`,
      };
    }
    if (inLawInfo.isMarriedInLaw) {
      return {
        warning: `${cand.fullName} đang là vợ/chồng của ${inLawInfo.spouseName ?? 'một thành viên nhánh khác'} trong gia phả (hồ sơ Dâu/Rể). Vui lòng kiểm tra kỹ trước khi gắn làm Con.`,
      };
    }
  }

  if (context.role === 'sibling' && inLawInfo.isMarriedInLaw) {
    return {
      warning: `${cand.fullName} đang là vợ/chồng của ${inLawInfo.spouseName ?? 'một thành viên nhánh khác'} trong gia phả (hồ sơ Dâu/Rể). Vui lòng kiểm tra kỹ trước khi gắn làm Anh/Chị/Em.`,
    };
  }

  if (context.role === 'spouse') {
    const activeSpouses = getActiveSpouseIds(cand.id, byId, marriages);
    if (activeSpouses.size > 0) {
      const firstId = Array.from(activeSpouses)[0];
      if (firstId !== context.subjectId) {
        const partner = byId.get(firstId);
        return {
          warning: `${cand.fullName} hiện đang có liên kết hôn phối với ${partner?.fullName ?? firstId}. Vẫn có thể gắn nếu là kế thất / tái hôn.`,
        };
      }
    }
  }

  return {};
}

export { buildMemberDisambiguationSummary };
