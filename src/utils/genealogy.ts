import type {
  ClanStats,
  ClanTag,
  KinshipResult,
  LineageInfo,
  LongevityTier,
  Marriage,
  Member,
  MemberFilter,
  MemberMarriageInfo,
  ParentRelationType,
  ResolvedTreeSpouse,
  TagAssignment,
  Tree5ChildNode,
  Tree5Model,
} from '../types/genealogy';
import { isDivorcedMarriage, parseTagInheritConfig } from './lineage';
import { analyzeKinshipV6 } from './kinship';

export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function getActiveMembers(members: Member[], includeDeleted = false): Member[] {
  return includeDeleted ? members : members.filter((m) => !m.isDeleted);
}

export function getMemberById(members: Member[], id?: string): Member | undefined {
  if (!id) return undefined;
  return members.find((m) => m.id === id);
}

export function formatParentRelationLabel(
  role: 'father' | 'mother',
  rel?: ParentRelationType
): string {
  if (role === 'father') {
    if (rel === 'nuoi') return 'Cha nuôi';
    if (rel === 'ke') return 'Cha dượng (kế)';
    if (rel === 'rieng') return 'Cha (con riêng)';
    return 'Cha ruột';
  }
  if (rel === 'nuoi') return 'Mẹ nuôi';
  if (rel === 'ke') return 'Mẹ kế';
  if (rel === 'rieng') return 'Mẹ (con riêng)';
  return 'Mẹ ruột';
}

export function formatMarriageStatusLabel(status: Marriage['status']): string {
  switch (status) {
    case 'divorced':
      return 'Đã ly hôn';
    case 'widowed':
      return 'Góa (vợ/chồng đã mất)';
    case 'remarried':
      return 'Tái hôn (sau khi vợ/chồng mất)';
    case 'first_wife':
      return 'Vợ cả (Đa thê - xưa)';
    case 'concubine':
      return 'Vợ thứ / Kế thất (Đa thê - xưa)';
    case 'separated':
      return 'Ly thân';
    default:
      return 'Đang kết hôn';
  }
}

/**
 * Returns ordered multi-marriage records for a member combining Sheet `HonNhan`
 * and fallback `spouseIds` for backward compatibility.
 */
export function getMemberMarriages(
  member: Member,
  members: Member[],
  marriages: Marriage[] = []
): MemberMarriageInfo[] {
  const result: MemberMarriageInfo[] = [];
  const seenSpouse = new Set<string>();

  const matched = marriages
    .filter((mr) => mr.husbandId === member.id || mr.wifeId === member.id)
    .sort((a, b) => (a.order ?? 1) - (b.order ?? 1));

  for (const mr of matched) {
    const spouseId = mr.husbandId === member.id ? mr.wifeId : mr.husbandId;
    const spouse = getMemberById(members, spouseId);
    if (spouse && !seenSpouse.has(spouse.id)) {
      seenSpouse.add(spouse.id);
      result.push({ marriage: mr, spouse });
    }
  }

  // Fallback for legacy spouseIds not yet represented in HonNhan
  const legacySpouseIds = new Set<string>(member.spouseIds ?? []);
  for (const candidate of members) {
    if (candidate.id !== member.id && (candidate.spouseIds ?? []).includes(member.id)) {
      legacySpouseIds.add(candidate.id);
    }
  }

  let fallbackOrder = result.length + 1;
  for (const sid of legacySpouseIds) {
    if (seenSpouse.has(sid)) continue;
    const spouse = getMemberById(members, sid);
    if (spouse) {
      seenSpouse.add(spouse.id);
      result.push({
        marriage: {
          id: `SYN_${member.id}_${spouse.id}`,
          husbandId: member.gender === 'male' ? member.id : spouse.id,
          wifeId: member.gender === 'female' ? member.id : spouse.id,
          status: 'married',
          order: fallbackOrder++,
          visibility: 'public',
        },
        spouse,
      });
    }
  }

  return result;
}

export function getSpouses(
  member: Member,
  members: Member[],
  marriages: Marriage[] = []
): Member[] {
  return getMemberMarriages(member, members, marriages).map((item) => item.spouse);
}

const CIRCLED_NUMS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];

export function toCircledNumber(n: number): string {
  if (n >= 1 && n <= CIRCLED_NUMS.length) return CIRCLED_NUMS[n - 1];
  return `(${n})`;
}

export function findMarriageBetween(
  memberAId: string | undefined,
  memberBId: string | undefined,
  marriages: Marriage[] = []
): Marriage | undefined {
  if (!memberAId || !memberBId) return undefined;
  return marriages.find(
    (mr) =>
      (mr.husbandId === memberAId && mr.wifeId === memberBId) ||
      (mr.husbandId === memberBId && mr.wifeId === memberAId)
  );
}

/**
 * Resolves ordered spouse entries for visual pedigree rendering (both V1 & V2):
 * 1. Always prioritizes active/non-divorced marriages ahead of divorced marriages.
 * 2. Keeps divorced spouses who share children (preserving biological lineage).
 * 3. Hides divorced spouses WITHOUT shared children by default unless `showDivorced` is enabled.
 */
export function resolveTreeSpouses(
  member: Member,
  members: Member[],
  marriages: Marriage[] = [],
  options: { showDivorced?: boolean } = {}
): ResolvedTreeSpouse[] {
  const active = getActiveMembers(members);
  const raw = getMemberMarriages(member, active, marriages);
  const showDivorced = Boolean(options.showDivorced);

  const enriched = raw
    .map((info, rawIdx) => {
      const sp = info.spouse;
      const divorced = isDivorcedMarriage(info.marriage);
      const hasSharedChildren = active.some(
        (child) =>
          (child.fatherId === member.id && child.motherId === sp.id) ||
          (child.motherId === member.id && child.fatherId === sp.id)
      );
      return { info, divorced, hasSharedChildren, rawIdx };
    })
    .filter((item) => !item.divorced || item.hasSharedChildren || showDivorced)
    .sort((a, b) => {
      // Active / historical non-divorced marriages ALWAYS precede divorced marriages
      if (a.divorced !== b.divorced) return a.divorced ? 1 : -1;
      const ao = a.info.marriage.order ?? 1;
      const bo = b.info.marriage.order ?? 1;
      if (ao !== bo) return ao - bo;
      return a.rawIdx - b.rawIdx;
    });

  return enriched.map((item, idx) => {
    const sp = item.info.spouse;
    const baseRole = sp.gender === 'female' ? 'Vợ' : 'Chồng';
    let roleShortLabel = baseRole;
    if (item.divorced) {
      roleShortLabel = `${baseRole} · Ly hôn`;
    } else if (item.info.marriage.status === 'first_wife' && sp.gender === 'female') {
      roleShortLabel = 'Vợ cả';
    } else if (item.info.marriage.status === 'concubine' && sp.gender === 'female') {
      roleShortLabel = 'Vợ thứ';
    }
    return {
      spouse: sp,
      marriage: item.info.marriage,
      isDivorced: item.divorced,
      hasSharedChildren: item.hasSharedChildren,
      displayIndex: idx + 1,
      roleShortLabel,
    };
  });
}

/**
 * Detects half-siblings when both members have recorded parents differing on one side.
 */
export function getHalfSiblingTag(
  focus: Member,
  sibling: Member
): 'Khác mẹ' | 'Khác cha' | null {
  const sameFather = Boolean(focus.fatherId && sibling.fatherId && focus.fatherId === sibling.fatherId);
  const sameMother = Boolean(focus.motherId && sibling.motherId && focus.motherId === sibling.motherId);
  if (
    sameFather &&
    focus.motherId &&
    sibling.motherId &&
    focus.motherId !== sibling.motherId
  ) {
    return 'Khác mẹ';
  }
  if (
    sameMother &&
    focus.fatherId &&
    sibling.fatherId &&
    focus.fatherId !== sibling.fatherId
  ) {
    return 'Khác cha';
  }
  return null;
}

export function getChildren(memberId: string, members: Member[]): Member[] {
  return members
    .filter((m) => !m.isDeleted && (m.fatherId === memberId || m.motherId === memberId))
    .sort((a, b) => {
      const ao = a.birthOrder ?? 99;
      const bo = b.birthOrder ?? 99;
      if (ao !== bo) return ao - bo;
      return (a.birthYear ?? 9999) - (b.birthYear ?? 9999);
    });
}

export function getSiblings(member: Member, members: Member[]): Member[] {
  if (!member.fatherId && !member.motherId) return [];
  return members
    .filter((m) => {
      if (m.isDeleted || m.id === member.id) return false;
      const sameFather = Boolean(member.fatherId && m.fatherId === member.fatherId);
      const sameMother = Boolean(member.motherId && m.motherId === member.motherId);
      return sameFather || sameMother;
    })
    .sort((a, b) => {
      const ao = a.birthOrder ?? 99;
      const bo = b.birthOrder ?? 99;
      if (ao !== bo) return ao - bo;
      return (a.birthYear ?? 9999) - (b.birthYear ?? 9999);
    });
}

export function isOlderThan(a: Member, b: Member): boolean {
  if (a.birthYear && b.birthYear && a.birthYear !== b.birthYear) {
    return a.birthYear < b.birthYear;
  }
  if (a.birthOrder !== undefined && b.birthOrder !== undefined && a.birthOrder !== b.birthOrder) {
    return a.birthOrder < b.birthOrder;
  }
  return a.id.localeCompare(b.id) < 0;
}

/**
 * Computes effective ClanTags per member from Sheet `The` & `GanThe`:
 * - Supports inheritance modes: `khong` (direct), `hau_due` (descendants), `hau_due_va_hon_phoi` (descendants + spouses).
 * - Respects explicit exclusion `GanThe.exclude === true` (`LoaiTru=TRUE`), stopping tag membership & downward inheritance for that node.
 */
export function buildEffectiveTagMap(
  members: Member[],
  tags: ClanTag[],
  assignments: TagAssignment[],
  marriages: Marriage[] = []
): Map<string, ClanTag[]> {
  const activeMembers = getActiveMembers(members);
  const tagById = new Map(tags.map((t) => [t.id, t]));
  const childrenByParent = new Map<string, string[]>();
  for (const m of activeMembers) {
    if (m.fatherId) {
      const list = childrenByParent.get(m.fatherId) ?? [];
      list.push(m.id);
      childrenByParent.set(m.fatherId, list);
    }
    if (m.motherId) {
      const list = childrenByParent.get(m.motherId) ?? [];
      list.push(m.id);
      childrenByParent.set(m.motherId, list);
    }
  }

  const excludedByTag = new Map<string, Set<string>>();
  const directByTag = new Map<string, Set<string>>();
  for (const a of assignments) {
    if (!tagById.has(a.tagId)) continue;
    if (a.exclude) {
      const set = excludedByTag.get(a.tagId) ?? new Set<string>();
      set.add(a.memberId);
      excludedByTag.set(a.tagId, set);
    } else {
      const set = directByTag.get(a.tagId) ?? new Set<string>();
      set.add(a.memberId);
      directByTag.set(a.tagId, set);
    }
  }

  const memberTagIds = new Map<string, Set<string>>();
  const addMemberTag = (memberId: string, tagId: string) => {
    const set = memberTagIds.get(memberId) ?? new Set<string>();
    set.add(tagId);
    memberTagIds.set(memberId, set);
  };

  const memberById = new Map(activeMembers.map((m) => [m.id, m]));
  const childrenByFather = new Map<string, string[]>();
  for (const m of activeMembers) {
    if (m.fatherId) {
      const list = childrenByFather.get(m.fatherId) ?? [];
      list.push(m.id);
      childrenByFather.set(m.fatherId, list);
    }
  }

  for (const tag of tags) {
    const excluded = excludedByTag.get(tag.id) ?? new Set<string>();
    const roots = directByTag.get(tag.id) ?? new Set<string>();
    const included = new Set<string>();
    const cfg = parseTagInheritConfig(tag.inheritance);

    for (const rootId of roots) {
      if (excluded.has(rootId) || !memberById.has(rootId)) continue;
      included.add(rootId);

      if (cfg.baseMode === 'con') {
        for (const kidId of childrenByParent.get(rootId) ?? []) {
          if (!excluded.has(kidId)) included.add(kidId);
        }
      } else if (cfg.baseMode === 'phu_he') {
        const visited = new Set<string>([rootId]);
        const queue: string[] = [rootId];
        while (queue.length > 0) {
          const cur = queue.shift()!;
          const curMember = memberById.get(cur);
          const kids =
            cur === rootId && curMember?.gender === 'female'
              ? childrenByParent.get(cur) ?? []
              : childrenByFather.get(cur) ?? [];
          for (const kidId of kids) {
            if (!visited.has(kidId) && !excluded.has(kidId)) {
              visited.add(kidId);
              included.add(kidId);
              queue.push(kidId);
            }
          }
        }
      } else if (cfg.baseMode === 'hau_due') {
        const visited = new Set<string>([rootId]);
        const queue: string[] = [rootId];
        while (queue.length > 0) {
          const cur = queue.shift()!;
          for (const kidId of childrenByParent.get(cur) ?? []) {
            if (!visited.has(kidId) && !excluded.has(kidId)) {
              visited.add(kidId);
              included.add(kidId);
              queue.push(kidId);
            }
          }
        }
      }
    }

    if (cfg.includeSpouse) {
      const spouseAdditions: string[] = [];
      for (const mid of included) {
        const member = memberById.get(mid);
        if (!member) continue;
        for (const info of getMemberMarriages(member, activeMembers, marriages)) {
          if (isDivorcedMarriage(info.marriage)) continue;
          if (!excluded.has(info.spouse.id) && !included.has(info.spouse.id)) {
            spouseAdditions.push(info.spouse.id);
          }
        }
      }
      for (const sid of spouseAdditions) included.add(sid);
    }

    for (const mid of included) {
      addMemberTag(mid, tag.id);
    }
  }

  const result = new Map<string, ClanTag[]>();
  const orderedTags = [...tags].sort((a, b) => a.order - b.order);
  for (const m of activeMembers) {
    const ids = memberTagIds.get(m.id);
    if (!ids || ids.size === 0) {
      result.set(m.id, []);
    } else {
      result.set(
        m.id,
        orderedTags.filter((t) => ids.has(t.id))
      );
    }
  }
  return result;
}

export function filterMembers(
  members: Member[],
  filter: MemberFilter,
  effectiveTagMap?: Map<string, ClanTag[]>
): Member[] {
  const q = normalizeVietnamese(filter.search);
  return getActiveMembers(members)
    .filter((m) => {
      if (filter.generation !== 'all' && m.generation !== filter.generation) return false;
      if (filter.branch !== 'all' && m.branch !== filter.branch) return false;
      if (filter.gender !== 'all' && m.gender !== filter.gender) return false;
      if (filter.status === 'living' && !m.isLiving) return false;
      if (filter.status === 'deceased' && m.isLiving) return false;
      if (filter.province !== 'all' && (m.province ?? '') !== filter.province) return false;
      if (filter.onlyClanMemorial && !m.isClanMemorial) return false;
      if (filter.tagId !== 'all' && effectiveTagMap) {
        const mTags = effectiveTagMap.get(m.id) ?? [];
        if (!mTags.some((t) => t.id === filter.tagId)) return false;
      }
      if (!q) return true;
      const haystack = normalizeVietnamese(
        [
          m.id,
          m.fullName,
          m.otherName ?? '',
          m.surnameOverride ?? '',
          m.branch,
          m.hometown ?? '',
          m.birthPlace ?? '',
          m.province ?? '',
          m.burialPlace ?? '',
          m.occupation ?? '',
          m.careerHistory ?? '',
          m.birthYear ? String(m.birthYear) : '',
          m.lunarMemorialDate ?? '',
        ].join(' ')
      );
      return haystack.includes(q);
    })
    .sort((a, b) => {
      if (a.generation !== b.generation) return a.generation - b.generation;
      if (a.branch !== b.branch) return a.branch.localeCompare(b.branch, 'vi');
      return (a.birthYear ?? 9999) - (b.birthYear ?? 9999);
    });
}

export function buildTree5(
  focusId: string,
  members: Member[],
  marriages: Marriage[] = [],
  options: { showDivorced?: boolean } = {}
): Tree5Model | null {
  const active = getActiveMembers(members);
  const focus = getMemberById(active, focusId) ?? active[0];
  if (!focus) return null;

  const father = getMemberById(active, focus.fatherId);
  const mother = getMemberById(active, focus.motherId);

  const paternalGrandparents = [
    getMemberById(active, father?.fatherId),
    getMemberById(active, father?.motherId),
  ].filter((x): x is Member => Boolean(x));

  const maternalGrandparents = [
    getMemberById(active, mother?.fatherId),
    getMemberById(active, mother?.motherId),
  ].filter((x): x is Member => Boolean(x));

  const paternalAuntsUncles = father ? getSiblings(father, active) : [];
  const maternalAuntsUncles = mother ? getSiblings(mother, active) : [];
  const parentSiblings =
    paternalAuntsUncles.length > 0 ? paternalAuntsUncles : maternalAuntsUncles;

  const spouseEntries = resolveTreeSpouses(focus, active, marriages, options);
  const spouses = spouseEntries.map((e) => e.spouse);
  const allSiblings = getSiblings(focus, active);
  const olderSiblings = allSiblings.filter((s) => isOlderThan(s, focus));
  const youngerSiblings = allSiblings.filter((s) => !isOlderThan(s, focus));

  const parentsMarriage = findMarriageBetween(father?.id, mother?.id, marriages);
  const patGpMarriage =
    paternalGrandparents.length >= 2
      ? findMarriageBetween(paternalGrandparents[0].id, paternalGrandparents[1].id, marriages)
      : undefined;
  const matGpMarriage =
    maternalGrandparents.length >= 2
      ? findMarriageBetween(maternalGrandparents[0].id, maternalGrandparents[1].id, marriages)
      : undefined;

  const childrenList = getChildren(focus.id, active);
  const children: Tree5ChildNode[] = childrenList.map((ch) => {
    const chSpouseEntries = resolveTreeSpouses(ch, active, marriages, options);
    return {
      member: ch,
      spouses: chSpouseEntries.map((e) => e.spouse),
      spouseEntries: chSpouseEntries,
      grandchildren: getChildren(ch.id, active),
    };
  });

  return {
    focus,
    paternalGrandparents,
    maternalGrandparents,
    father,
    mother,
    parentSiblings,
    paternalAuntsUncles,
    maternalAuntsUncles,
    spouses,
    spouseEntries,
    parentsDivorced: isDivorcedMarriage(parentsMarriage),
    paternalGpDivorced: isDivorcedMarriage(patGpMarriage),
    maternalGpDivorced: isDivorcedMarriage(matGpMarriage),
    olderSiblings,
    youngerSiblings,
    children,
  };
}

export function calculateKinship(
  personAId: string,
  personBId: string,
  members: Member[],
  marriages: Marriage[] = [],
  lineageMap?: Record<string, LineageInfo>
): KinshipResult | null {
  return analyzeKinshipV6(personAId, personBId, members, marriages, lineageMap);
}

export interface LongevityHonorificInfo {
  code: 'bach_tue' | 'thuong_thuong_tho' | 'dai_tho' | 'thuong_tho' | 'tho';
  title: string;
  label: string;
  minAge: number;
  maxAge: number;
}

export const LONGEVITY_TIER_DEFS: LongevityHonorificInfo[] = [
  { code: 'bach_tue', title: 'Bách tuế', label: 'Bách tuế (100+ tuổi)', minAge: 100, maxAge: 160 },
  {
    code: 'thuong_thuong_tho',
    title: 'Thượng thượng thọ',
    label: 'Thượng thượng thọ (90–99 tuổi)',
    minAge: 90,
    maxAge: 99,
  },
  { code: 'dai_tho', title: 'Đại thọ', label: 'Đại thọ (80–89 tuổi)', minAge: 80, maxAge: 89 },
  {
    code: 'thuong_tho',
    title: 'Thượng thọ',
    label: 'Thượng thọ (70–79 tuổi)',
    minAge: 70,
    maxAge: 79,
  },
  { code: 'tho', title: 'Thọ', label: 'Thọ (60–69 tuổi)', minAge: 60, maxAge: 69 },
];

export function getLongevityTierInfo(age: number): LongevityHonorificInfo | null {
  if (!Number.isFinite(age) || age < 60) return null;
  for (const def of LONGEVITY_TIER_DEFS) {
    if (age >= def.minAge && age <= def.maxAge) return def;
  }
  return null;
}

export function computeClanStats(
  members: Member[],
  referenceYear = new Date().getFullYear()
): ClanStats {
  const active = getActiveMembers(members);
  const living = active.filter((m) => m.isLiving).length;
  const deceased = active.length - living;
  const maleCount = active.filter((m) => m.gender === 'male').length;
  const femaleCount = active.length - maleCount;
  const clanMemorialCount = active.filter((m) => !m.isLiving && m.isClanMemorial).length;
  const maxGeneration = active.reduce((max, m) => Math.max(max, m.generation), 0);

  const genMap = new Map<number, Member[]>();
  const branchMap = new Map<string, Member[]>();
  const provinceMap = new Map<string, Member[]>();

  for (const m of active) {
    genMap.set(m.generation, [...(genMap.get(m.generation) ?? []), m]);
    const branch = m.branch || 'Chưa phân chi';
    branchMap.set(branch, [...(branchMap.get(branch) ?? []), m]);
    const prov = m.province?.trim() || 'Chưa cập nhật';
    provinceMap.set(prov, [...(provinceMap.get(prov) ?? []), m]);
  }

  const byGeneration = [...genMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([generation, list]) => ({
      generation,
      count: list.length,
      living: list.filter((m) => m.isLiving).length,
      members: list,
    }));

  const byBranch = [...branchMap.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([branch, list]) => ({
      branch,
      count: list.length,
      living: list.filter((m) => m.isLiving).length,
      members: list,
    }));

  const byProvince = [...provinceMap.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([province, list]) => ({
      province,
      count: list.length,
      living: list.filter((m) => m.isLiving).length,
      members: list,
    }));

  const longevityTiers: LongevityTier[] = LONGEVITY_TIER_DEFS.map((def) => {
    const list = active
      .filter((m) => {
        if (!m.isLiving || !m.birthYear) return false;
        const age = referenceYear - m.birthYear;
        return age >= def.minAge && age <= def.maxAge;
      })
      .sort((a, b) => (a.birthYear ?? 9999) - (b.birthYear ?? 9999));
    return {
      code: def.code,
      title: def.title,
      label: def.label,
      minAge: def.minAge,
      maxAge: def.maxAge,
      members: list,
    };
  });

  return {
    total: active.length,
    living,
    deceased,
    maleCount,
    femaleCount,
    clanMemorialCount,
    maxGeneration,
    byGeneration,
    byBranch,
    byProvince,
    longevityTiers,
  };
}
