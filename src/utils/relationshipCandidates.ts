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
  /** 1 = Gợi ý sát nhất (trực tiếp từ quan hệ gần), 2 = Phù hợp (hồ sơ thiếu liên kết / đúng đời), 3 = Mở rộng */
  tier: 1 | 2 | 3;
  /** Short, plain-language reason why this candidate is suggested (rendered as quiet text, no pills). */
  reasonLabel: string;
  /** Non-empty when selecting this candidate requires caution (e.g. replaces existing parent or partner currently married). */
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
 * Smart genealogy relationship candidate engine:
 * 1. Hard-excludes every graph-invalid candidate (self, cycles/ancestors/descendants,
 *    wrong parent gender, biological age impossibilities < 12 yrs, sibling-incest for spouse,
 *    already-linked relatives).
 * 2. Splits valid candidates into:
 *    - `recommended` (Tier 1 direct family inference + Tier 2 incomplete/orphan/generation-matched)
 *    - `extended` (Tier 3 valid fallback, e.g. distant generation, reassigning existing parent, remarriage)
 * 3. Attaches plain-Vietnamese reason labels and safety warnings so the user immediately sees
 *    ONLY the right few candidates instead of dumping hundreds of unrelated profiles.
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
  const subjectGender = context.subjectGender ?? subject?.gender;
  const subjectGen = context.subjectGeneration ?? subject?.generation;
  const subjectBirthYear =
    context.subjectBirthYear ?? (subject ? extractBirthYear(subject) : undefined);
  const subjectBranch = normalizeBranch(context.subjectBranch ?? subject?.branch);
  const subjectFatherId = context.subjectFatherId ?? subject?.fatherId;
  const subjectMotherId = context.subjectMotherId ?? subject?.motherId;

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

  // Role-specific direct family inference sets (Tier 1 Gold!)
  const otherParentSpouseIds = new Set<string>(); // e.g. Father's wives when picking Mother
  const siblingOtherParentIds = new Set<string>(); // e.g. Siblings' mothers when picking Mother
  const sharedChildCoparentIds = new Set<string>(); // e.g. Other parent of subject's children when picking Spouse
  const spouseUnlinkedChildIds = new Set<string>(); // e.g. Spouse's children missing subject's parent slot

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
    const sameBranch = Boolean(subjectBranch && candBranch && subjectBranch === candBranch);
    const isolated = isIsolatedMember(candidate, childrenMap, byId, marriages);

    // ------------------------------------------------------------------
    // 1. HARD GRAPH & BIOLOGICAL EXCLUSIONS (NEVER SHOW!)
    // ------------------------------------------------------------------
    if (context.role === 'father' || context.role === 'mother') {
      const requiredGender: Gender = context.role === 'father' ? 'male' : 'female';
      if (candidate.gender !== requiredGender) {
        excludedInvalidCount++;
        continue;
      }
      // Cannot be descendant (would form cycle), spouse, or the other parent
      if (
        descendantIds.has(candidate.id) ||
        subjectSpouseIds.has(candidate.id) ||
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
      // Cannot be ancestor (cycle), already child, or spouse
      if (
        ancestorIds.has(candidate.id) ||
        subjectChildIds.has(candidate.id) ||
        subjectSpouseIds.has(candidate.id)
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
      // Cannot be already married to subject, ancestor, descendant, or sibling
      if (
        subjectSpouseIds.has(candidate.id) ||
        ancestorIds.has(candidate.id) ||
        descendantIds.has(candidate.id) ||
        subjectSiblingIds.has(candidate.id)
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
      // Cannot be already sibling, ancestor, descendant, or spouse
      if (
        subjectSiblingIds.has(candidate.id) ||
        ancestorIds.has(candidate.id) ||
        descendantIds.has(candidate.id) ||
        subjectSpouseIds.has(candidate.id)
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
          ? subjectFatherId
            ? byId.get(subjectFatherId)?.fullName
            : undefined
          : subjectMotherId
            ? byId.get(subjectMotherId)?.fullName
            : undefined;
      const expectedGen = subjectGen !== undefined ? Math.max(1, subjectGen - 1) : undefined;
      const genDiff = expectedGen !== undefined ? Math.abs(candidate.generation - expectedGen) : undefined;
      const ageGap =
        candBirthYear !== undefined && subjectBirthYear !== undefined
          ? subjectBirthYear - candBirthYear
          : undefined;
      const plausibleAge =
        ageGap === undefined || (ageGap >= MIN_PARENT_CHILD_AGE_GAP && ageGap <= MAX_PLAUSIBLE_PARENT_GAP);
      const hasChildren = (childrenMap.get(candidate.id)?.length ?? 0) > 0;
      isIncompleteOrOrphan = isolated || !hasChildren;

      if (otherParentSpouseIds.has(candidate.id)) {
        tier = 1;
        score += 320;
        const relWord = context.role === 'mother' ? 'Vợ của Cha' : 'Chồng của Mẹ';
        reasonLabel = otherParentName ? `${relWord} (${otherParentName})` : relWord;
      } else if (siblingOtherParentIds.has(candidate.id)) {
        tier = 1;
        score += 290;
        reasonLabel = `${context.role === 'mother' ? 'Mẹ' : 'Cha'} của anh/chị/em cùng nhà`;
      } else if (
        (genDiff === 0 && plausibleAge && (sameBranch || isolated || !hasChildren)) ||
        (ageGap !== undefined && ageGap >= 16 && ageGap <= 55 && (genDiff === undefined || genDiff <= 1))
      ) {
        tier = 2;
        score +=
          160 +
          (genDiff === 0 ? 35 : 10) +
          (sameBranch ? 20 : 0) +
          (isolated ? 25 : !hasChildren ? 15 : 0);
        if (isolated) {
          reasonLabel = 'Hồ sơ rời chưa nối cây';
        } else if (genDiff === 0) {
          reasonLabel = `Đúng thế hệ (Đời ${candidate.generation})${!hasChildren ? ' · Chưa có con' : ''}`;
        } else if (ageGap !== undefined) {
          reasonLabel = `Hơn ${ageGap} tuổi · Đời ${candidate.generation}`;
        } else {
          reasonLabel = `Đời ${candidate.generation}`;
        }
      } else if (isolated && plausibleAge) {
        tier = 2;
        score += 130;
        reasonLabel = 'Hồ sơ rời chưa nối cây';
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
      isIncompleteOrOrphan = missingThisSlot || isolated;

      const expectedGen = subjectGen !== undefined ? Math.min(30, subjectGen + 1) : undefined;
      const genDiff = expectedGen !== undefined ? Math.abs(candidate.generation - expectedGen) : undefined;
      const ageGap =
        candBirthYear !== undefined && subjectBirthYear !== undefined
          ? candBirthYear - subjectBirthYear
          : undefined;
      const plausibleAge =
        ageGap === undefined || (ageGap >= MIN_PARENT_CHILD_AGE_GAP && ageGap <= MAX_PLAUSIBLE_PARENT_GAP);

      if (spouseUnlinkedChildIds.has(candidate.id)) {
        tier = 1;
        score += 330;
        const otherRole = subjectGender === 'female' ? 'Cha' : 'Mẹ';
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
          : `Con của vợ/chồng · Chưa gắn ${otherRole === 'Cha' ? 'Mẹ' : 'Cha'}`;
      } else if (missingThisSlot && plausibleAge && (isolated || genDiff === undefined || genDiff <= 1)) {
        tier = 2;
        score +=
          180 +
          (isolated ? 40 : 20) +
          (genDiff === 0 ? 35 : 10) +
          (sameBranch ? 20 : 0);
        const missingLabel = subjectGender === 'female' ? 'Chưa gắn Mẹ' : 'Chưa gắn Cha';
        if (isolated) {
          reasonLabel = `Hồ sơ mồ côi chưa nối cây`;
        } else if (!candidate.fatherId && !candidate.motherId) {
          reasonLabel = `Chưa gắn Cha Mẹ · Đời ${candidate.generation}`;
        } else {
          reasonLabel = `${missingLabel} · Đời ${candidate.generation}`;
        }
      } else if (missingThisSlot) {
        // Missing this parent slot but generation/age is further away -> still Tier 2 if no gen known, else Tier 3
        tier = 3;
        score += 65 + (isolated ? 20 : 0) + (sameBranch ? 10 : 0);
        reasonLabel = `${subjectGender === 'female' ? 'Chưa gắn Mẹ' : 'Chưa gắn Cha'} · Đời ${candidate.generation}`;
        if (ageGap !== undefined && ageGap > MAX_PLAUSIBLE_PARENT_GAP) {
          warningLabel = `Chênh lệch tuổi lớn (${ageGap} năm)`;
        }
      } else {
        // ALREADY HAS A DIFFERENT FATHER/MOTHER -> strictly Tier 3 (hidden by default!) with explicit warning
        tier = 3;
        wouldReplaceParent = true;
        score += 10;
        const slotName = subjectGender === 'female' ? 'Mẹ' : 'Cha';
        reasonLabel = `Đã gắn ${slotName}: ${existingSlotParent?.fullName ?? existingSlotParentId}`;
        warningLabel = `Đã có ${slotName} (${existingSlotParent?.fullName ?? existingSlotParentId}) — gắn sẽ thay thế`;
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

      if (sharedChildCoparentIds.has(candidate.id)) {
        tier = 1;
        score += 340;
        reasonLabel = 'Đã có con chung · Chưa gắn hôn nhân';
      } else if (
        oppositeGender &&
        isCurrentlySingle &&
        plausibleAge &&
        (isolated || genDiff === undefined || genDiff <= 1)
      ) {
        tier = 2;
        score +=
          190 +
          (neverMarried ? 30 : 15) +
          (isolated ? 35 : 0) +
          (genDiff === 0 ? 30 : 10) +
          (ageDiff !== undefined ? Math.max(0, 20 - Math.floor(ageDiff / 2)) : 0);
        if (isolated) {
          reasonLabel = 'Hồ sơ rời chưa gắn vợ/chồng';
        } else if (neverMarried) {
          reasonLabel = `Chưa gắn vợ/chồng · Đời ${candidate.generation}`;
        } else {
          reasonLabel = `Hiện độc thân (đã góa/ly hôn) · Đời ${candidate.generation}`;
        }
      } else if (oppositeGender && isCurrentlySingle && isolated) {
        tier = 2;
        score += 140;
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
      isIncompleteOrOrphan = !candHasParents || isolated;

      if (subjectHasParents) {
        // Subject has parents -> look for orphan / parentless profiles (or partial-parent match) of same generation
        const missingBothParents = !candidate.fatherId && !candidate.motherId;
        const fillsMissingHalf =
          candHasParents &&
          ((Boolean(subjectFatherId) && !candidate.fatherId) ||
            (Boolean(subjectMotherId) && !candidate.motherId));

        if (fillsMissingHalf && (genDiff === undefined || genDiff <= 1)) {
          tier = 1;
          score += 290 + (sameBranch ? 25 : 0);
          reasonLabel = `Thiếu 1 bên Cha/Mẹ · Đồng bộ cùng nhà`;
        } else if (missingBothParents && plausibleAge && (isolated || genDiff === undefined || genDiff <= 1)) {
          tier = 2;
          score += 200 + (isolated ? 35 : 15) + (genDiff === 0 ? 30 : 10) + (sameBranch ? 20 : 0);
          reasonLabel = isolated
            ? 'Hồ sơ rời chưa gắn Cha Mẹ'
            : `Chưa gắn Cha Mẹ · Đời ${candidate.generation}`;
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
        const parentsDesc = [
          candFather ? `ông ${candFather.fullName}` : null,
          candMother ? `bà ${candMother.fullName}` : null,
        ]
          .filter(Boolean)
          .join(' & ');

        if (plausibleAge && (genDiff === undefined || genDiff <= 1) && (sameBranch || !subjectBranch)) {
          tier = 2;
          score += 190 + (genDiff === 0 ? 35 : 10) + (sameBranch ? 25 : 0);
          reasonLabel = parentsDesc
            ? `Sẽ nhập cùng Cha Mẹ (${parentsDesc})`
            : `Cùng đời ${candidate.generation}`;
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

  const contextHint = buildContextHint(context, subjectGender, Boolean(subjectFatherId), Boolean(subjectMotherId));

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
  hasMother: boolean
): string {
  switch (context.role) {
    case 'father':
      return hasMother
        ? 'Ưu tiên chồng của Mẹ, hồ sơ nam đúng thế hệ và hồ sơ chưa nối cây; đã ẩn người gây vòng lặp/sai tuổi.'
        : 'Ưu tiên hồ sơ nam đúng thế hệ (đời trên) và hồ sơ chưa nối cây; đã ẩn người gây vòng lặp/sai tuổi.';
    case 'mother':
      return hasFather
        ? 'Ưu tiên vợ của Cha (ruột/kế), hồ sơ nữ đúng thế hệ; đã ẩn người gây vòng lặp/sai tuổi.'
        : 'Ưu tiên hồ sơ nữ đúng thế hệ (đời trên) và hồ sơ chưa nối cây; đã ẩn người gây vòng lặp/sai tuổi.';
    case 'child': {
      const slot = subjectGender === 'female' ? 'Mẹ' : 'Cha';
      return `Chỉ gợi ý hồ sơ chưa gắn ${slot} (ưu tiên con của vợ/chồng & hồ sơ mồ côi); đã ẩn người đã có ${slot} khác và tổ tiên.`;
    }
    case 'spouse':
      return 'Ưu tiên người đã có con chung, hồ sơ khác giới chưa gắn hôn phối cùng thế hệ; đã ẩn người trực hệ và anh chị em ruột.';
    case 'sibling':
      return hasFather || hasMother
        ? 'Chỉ gợi ý hồ sơ chưa gắn Cha/Mẹ cùng thế hệ; đã ẩn người đã có Cha/Mẹ khác để tránh ghi đè huyết thống.'
        : 'Hồ sơ hiện tại chưa có Cha/Mẹ — gợi ý anh/chị/em đã có Cha/Mẹ cùng đời để đồng bộ gia đình.';
  }
}

/**
 * Helper used by UI cards to inspect a specific candidate before confirming a link
 * (e.g. to check whether linking a child from Extended mode will replace an existing parent).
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
