import type {
  ClanStatsSummary,
  ClanTag,
  DirectorySubTab,
  GenerationTableRow,
  GenerationTableTotals,
  HiddenTagHint,
  LineageInfo,
  Marriage,
  Member,
  MemberCustomTagBadge,
  MemberFilter,
  MemberPrivatePii,
  TagAssignment,
  TagInheritanceBase,
} from '../types/genealogy';
import {
  buildFamilyRelationIndex,
  evaluateMemberSmartMatch,
  parseSmartSearchQuery,
  type FamilySearchRelations,
} from './smartSearch';

export function normalizeTextVi(input: unknown): string {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function extractYearNum(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1500 && raw <= 2100) {
    return raw;
  }
  const m = String(raw ?? '').match(/(?:^|\D)((?:15|16|17|18|19|20)\d{2})(?:\D|$)/);
  return m ? parseInt(m[1], 10) : null;
}

export function getMemberBirthYear(m?: Member | null): number | null {
  if (!m) return null;
  return extractYearNum(m.birthYear) ?? extractYearNum(m.birthDate);
}

export function getMemberDeathYear(m?: Member | null): number | null {
  if (!m) return null;
  return extractYearNum(m.deathYear) ?? extractYearNum(m.deathDateSolar);
}

export function parseTagInheritConfig(rawMode?: string): {
  baseMode: TagInheritanceBase;
  includeSpouse: boolean;
  normalized: string;
} {
  const raw = String(rawMode ?? '').trim().toLowerCase();
  if (raw === 'hau_due_va_hon_phoi') {
    return { baseMode: 'hau_due', includeSpouse: true, normalized: 'hau_due_sp' };
  }
  const includeSpouse = raw.length > 3 && raw.slice(-3) === '_sp';
  const baseRaw = includeSpouse ? raw.slice(0, -3) : raw;
  let baseMode: TagInheritanceBase = 'khong';
  if (baseRaw === 'con' || baseRaw === 'phu_he' || baseRaw === 'hau_due') {
    baseMode = baseRaw;
  }
  return {
    baseMode,
    includeSpouse,
    normalized: includeSpouse ? `${baseMode}_sp` : baseMode,
  };
}

export function isDivorcedMarriage(marriage?: Marriage | null): boolean {
  if (!marriage) return false;
  return marriage.status === 'divorced';
}

export function isDinhXuanRootTag(tag?: ClanTag | null): boolean {
  if (!tag || tag.category !== 'DONG_HO') return false;
  const norm = normalizeTextVi(tag.name);
  return norm === 'dong ho dinh xuan' || norm === 'dinh xuan';
}

function findClanTagByIdOrName(tags: ClanTag[], idOrName: string): ClanTag | undefined {
  const raw = idOrName.trim();
  if (!raw) return undefined;
  const norm = normalizeTextVi(raw);
  const byId = tags.find((t) => t.id === raw && t.category === 'DONG_HO');
  if (byId) return byId;
  return tags.find((t) => t.category === 'DONG_HO' && normalizeTextVi(t.name) === norm);
}

/**
 * Exact port of V6.2.0 `Tags.js` (`computeLineageAndTagsMap_`):
 * - Computes patrilineal generation & clan (`DoiGhiDe` + `DongHoGhiDe` + root climb)
 * - Computes maternal lineage `Đời N (Ngoại)` via Đinh Xuân daughters WITHOUT polluting `isBloodDinhXuan`
 * - Computes in-law generation `Đời N (Dâu/Rể)` & `isInLawDinhXuan`
 * - Computes 2-axis custom tag inheritance (`khong`/`con`/`phu_he`/`hau_due` + optional `_sp` excluding divorced, never leaking to thông gia, respecting `LoaiTru`)
 */
export function computeLineageAndTagsMap(
  members: Member[],
  marriages: Marriage[],
  tags: ClanTag[],
  assignments: TagAssignment[],
  rootDinhXuanId?: string
): Record<string, LineageInfo> {
  const activeMembers = members.filter((m) => !m.isDeleted);
  const memberMap = new Map<string, Member>(activeMembers.map((m) => [m.id, m]));
  const tagMap = new Map<string, ClanTag>(tags.map((t) => [t.id, t]));

  const dinhXuanTag = tags.find((t) => isDinhXuanRootTag(t));

  // Index GanThe by tagId & capture direct DONG_HO assignments
  const linksByTagId = new Map<string, TagAssignment[]>();
  const directClanByMember = new Map<string, { id: string; name: string; color: string }>();

  for (const gt of assignments) {
    if (!gt.tagId || !memberMap.has(gt.memberId)) continue;
    const list = linksByTagId.get(gt.tagId) ?? [];
    list.push(gt);
    linksByTagId.set(gt.tagId, list);

    if (gt.exclude) continue;
    const t = tagMap.get(gt.tagId);
    if (t && t.category === 'DONG_HO' && !directClanByMember.has(gt.memberId)) {
      directClanByMember.set(gt.memberId, {
        id: t.id,
        name: t.name,
        color: t.color || '#065f46',
      });
    }
  }

  // Default anchor root (DX0001 or DX-01-001 or first Gen 1 male)
  const inferredRootId =
    rootDinhXuanId ||
    (memberMap.has('DX0001')
      ? 'DX0001'
      : memberMap.has('DX-01-001')
        ? 'DX-01-001'
        : activeMembers.find((m) => !m.fatherId && m.generation === 1 && m.gender === 'male')?.id);

  if (dinhXuanTag && inferredRootId && memberMap.has(inferredRootId) && !directClanByMember.has(inferredRootId)) {
    directClanByMember.set(inferredRootId, {
      id: dinhXuanTag.id,
      name: dinhXuanTag.name,
      color: dinhXuanTag.color || '#065f46',
    });
  }

  // Decode DongHoGhiDe
  const overrideClanByMember = new Map<string, { id: string; name: string; color: string }>();
  for (const m of activeMembers) {
    const ov = (m.surnameOverride ?? '').trim();
    if (!ov) continue;
    const found = findClanTagByIdOrName(tags, ov);
    if (found) {
      overrideClanByMember.set(m.id, {
        id: found.id,
        name: found.name,
        color: found.color || '#065f46',
      });
    } else {
      overrideClanByMember.set(m.id, {
        id: `OVERRIDE:${ov}`,
        name: ov,
        color: '#0f766e',
      });
    }
  }

  // Step 2: Climb fatherId to locate root ancestor per clan
  const rootClanByMember = new Map<string, { id: string; name: string; color: string }>();
  for (const [memberId, clanInfo] of directClanByMember.entries()) {
    if (overrideClanByMember.has(memberId)) continue;
    let currId: string | undefined = memberId;
    const visited = new Set<string>();
    let hitCycle = false;

    while (currId && memberMap.has(currId)) {
      if (visited.has(currId)) {
        hitCycle = true;
        break;
      }
      visited.add(currId);
      const curr: Member = memberMap.get(currId)!;
      const nextFatherId: string | undefined =
        curr.fatherId && memberMap.has(curr.fatherId) ? curr.fatherId : undefined;
      if (!nextFatherId) break;
      const fatherOv = overrideClanByMember.get(nextFatherId);
      if (fatherOv && fatherOv.id !== clanInfo.id) break;
      currId = nextFatherId;
    }

    if (!hitCycle && currId && memberMap.has(currId) && !rootClanByMember.has(currId)) {
      rootClanByMember.set(currId, clanInfo);
    }
  }

  // Step 3: Patrilineal resolution with cycle protection
  interface PatRes {
    dongHoId: string;
    dongHoName: string;
    dongHoColor: string;
    doi: number | null;
    hasCycle: boolean;
  }
  const patrilinealMemo = new Map<string, PatRes>();

  const resolvePatrilineal = (id: string, visiting: Set<string>): PatRes => {
    const m = memberMap.get(id);
    if (!m) {
      return { dongHoId: '', dongHoName: '', dongHoColor: '', doi: null, hasCycle: false };
    }
    if (visiting.has(id)) {
      return { dongHoId: '', dongHoName: '', dongHoColor: '', doi: null, hasCycle: true };
    }
    const cached = patrilinealMemo.get(id);
    if (cached) return cached;

    visiting.add(id);
    const overrideDoi =
      m.generationOverride && m.generationOverride > 0 && m.generationOverride <= 200
        ? m.generationOverride
        : null;
    const overrideClan = overrideClanByMember.get(id) ?? null;

    let res: PatRes = { dongHoId: '', dongHoName: '', dongHoColor: '', doi: null, hasCycle: false };

    if (overrideClan) {
      let doiVal = overrideDoi;
      if (doiVal === null && m.motherId && memberMap.has(m.motherId)) {
        const momRes = resolvePatrilineal(m.motherId, visiting);
        if (!momRes.hasCycle && momRes.dongHoId === overrideClan.id && momRes.doi !== null) {
          doiVal = momRes.doi + 1;
        }
      }
      if (doiVal === null) doiVal = 1;
      res = {
        dongHoId: overrideClan.id,
        dongHoName: overrideClan.name,
        dongHoColor: overrideClan.color,
        doi: doiVal,
        hasCycle: false,
      };
    } else if (m.fatherId && memberMap.has(m.fatherId)) {
      const fatherRes = resolvePatrilineal(m.fatherId, visiting);
      if (fatherRes.hasCycle) {
        res = { dongHoId: '', dongHoName: '', dongHoColor: '', doi: null, hasCycle: true };
      } else {
        let clanId = fatherRes.dongHoId;
        let clanName = fatherRes.dongHoName;
        let clanColor = fatherRes.dongHoColor;
        const direct = directClanByMember.get(id);
        if (!clanId && direct) {
          clanId = direct.id;
          clanName = direct.name;
          clanColor = direct.color;
        }
        const doiVal =
          overrideDoi !== null ? overrideDoi : fatherRes.doi !== null ? fatherRes.doi + 1 : null;
        res = {
          dongHoId: clanId,
          dongHoName: clanName,
          dongHoColor: clanColor,
          doi: doiVal,
          hasCycle: false,
        };
      }
    } else {
      const rootClan = rootClanByMember.get(id) ?? directClanByMember.get(id) ?? null;
      if (rootClan) {
        res = {
          dongHoId: rootClan.id,
          dongHoName: rootClan.name,
          dongHoColor: rootClan.color,
          doi: overrideDoi !== null ? overrideDoi : 1,
          hasCycle: false,
        };
      } else if (overrideDoi !== null) {
        res = { dongHoId: '', dongHoName: '', dongHoColor: '', doi: overrideDoi, hasCycle: false };
      } else {
        res = { dongHoId: '', dongHoName: '', dongHoColor: '', doi: null, hasCycle: false };
      }
    }

    visiting.delete(id);
    patrilinealMemo.set(id, res);
    return res;
  };

  for (const m of activeMembers) {
    resolvePatrilineal(m.id, new Set<string>());
  }

  // Step 4: Index marriages (including fallback spouseIds not yet in HonNhan)
  const marriagesByMember = new Map<string, Array<{ marriage: Marriage; spouseId: string }>>();
  const seenMarriagePairs = new Set<string>();
  const addMarriageEdge = (h: Marriage, a: string, b: string) => {
    if (!memberMap.has(a) || !memberMap.has(b) || a === b) return;
    const pairKey = a < b ? `${a}|${b}|${h.id}` : `${b}|${a}|${h.id}`;
    if (seenMarriagePairs.has(pairKey)) return;
    seenMarriagePairs.add(pairKey);

    const listA = marriagesByMember.get(a) ?? [];
    listA.push({ marriage: h, spouseId: b });
    marriagesByMember.set(a, listA);

    const listB = marriagesByMember.get(b) ?? [];
    listB.push({ marriage: h, spouseId: a });
    marriagesByMember.set(b, listB);
  };

  const linkedPairs = new Set<string>();
  for (const h of marriages) {
    if (!memberMap.has(h.husbandId) || !memberMap.has(h.wifeId)) continue;
    const pk = h.husbandId < h.wifeId ? `${h.husbandId}|${h.wifeId}` : `${h.wifeId}|${h.husbandId}`;
    linkedPairs.add(pk);
    addMarriageEdge(h, h.husbandId, h.wifeId);
  }
  for (const m of activeMembers) {
    for (const sid of m.spouseIds ?? []) {
      if (!memberMap.has(sid) || sid === m.id) continue;
      const pk = m.id < sid ? `${m.id}|${sid}` : `${sid}|${m.id}`;
      if (linkedPairs.has(pk)) continue;
      linkedPairs.add(pk);
      const syn: Marriage = {
        id: `SYN_${m.id}_${sid}`,
        husbandId: m.gender === 'male' ? m.id : sid,
        wifeId: m.gender === 'female' ? m.id : sid,
        status: 'married',
        order: 99,
        visibility: 'public',
      };
      addMarriageEdge(syn, m.id, sid);
    }
  }

  for (const list of marriagesByMember.values()) {
    list.sort((a, b) => (a.marriage.order || 1) - (b.marriage.order || 1));
  }

  // Step 5: 2-axis custom tag inheritance (for non-DONG_HO tags, supporting KHAC / CHI_NHANH / NHOM)
  const childrenByFather = new Map<string, string[]>();
  const childrenByAnyParent = new Map<string, string[]>();
  for (const m of activeMembers) {
    if (m.fatherId && memberMap.has(m.fatherId)) {
      const fList = childrenByFather.get(m.fatherId) ?? [];
      fList.push(m.id);
      childrenByFather.set(m.fatherId, fList);

      const aList = childrenByAnyParent.get(m.fatherId) ?? [];
      aList.push(m.id);
      childrenByAnyParent.set(m.fatherId, aList);
    }
    if (m.motherId && memberMap.has(m.motherId)) {
      const aList = childrenByAnyParent.get(m.motherId) ?? [];
      if (!aList.includes(m.id)) aList.push(m.id);
      childrenByAnyParent.set(m.motherId, aList);
    }
  }

  const customTagsByMember = new Map<string, MemberCustomTagBadge[]>();
  for (const m of activeMembers) customTagsByMember.set(m.id, []);

  const orderedTags = [...tags].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  for (const tag of orderedTags) {
    if (tag.category === 'DONG_HO') continue;
    const tagLinks = linksByTagId.get(tag.id) ?? [];
    if (tagLinks.length === 0) continue;

    const directIds: string[] = [];
    const excludedSet = new Set<string>();
    for (const gt of tagLinks) {
      if (gt.exclude) excludedSet.add(gt.memberId);
      else directIds.push(gt.memberId);
    }

    const assignedMap = new Map<string, { inherited: boolean; viaSpouse: boolean }>();
    const addTagTo = (mid: string, isInherited: boolean, viaSpouse: boolean) => {
      if (!mid || !memberMap.has(mid) || excludedSet.has(mid)) return;
      const existing = assignedMap.get(mid);
      if (existing) {
        if (!isInherited) {
          existing.inherited = false;
          existing.viaSpouse = false;
        } else if (!viaSpouse && existing.viaSpouse) {
          existing.viaSpouse = false;
        }
        return;
      }
      assignedMap.set(mid, { inherited: isInherited, viaSpouse });
    };

    const cfg = parseTagInheritConfig(tag.inheritance);
    const baseMode = cfg.baseMode;

    // 5A: Bloodline propagation
    for (const startId of directIds) {
      if (excludedSet.has(startId) || !memberMap.has(startId)) continue;
      addTagTo(startId, false, false);

      if (baseMode === 'con') {
        for (const cid of childrenByAnyParent.get(startId) ?? []) {
          addTagTo(cid, true, false);
        }
      } else if (baseMode === 'phu_he') {
        const visited = new Set<string>([startId]);
        const queue: string[] = [startId];
        while (queue.length > 0) {
          const curr = queue.shift()!;
          const currMember = memberMap.get(curr);
          const kids =
            curr === startId && currMember?.gender === 'female'
              ? childrenByAnyParent.get(curr) ?? []
              : childrenByFather.get(curr) ?? [];
          for (const kidId of kids) {
            if (visited.has(kidId) || excludedSet.has(kidId)) continue;
            visited.add(kidId);
            addTagTo(kidId, true, false);
            queue.push(kidId);
          }
        }
      } else if (baseMode === 'hau_due') {
        const visited = new Set<string>([startId]);
        const queue: string[] = [startId];
        while (queue.length > 0) {
          const curr = queue.shift()!;
          for (const kidId of childrenByAnyParent.get(curr) ?? []) {
            if (visited.has(kidId) || excludedSet.has(kidId)) continue;
            visited.add(kidId);
            addTagTo(kidId, true, false);
            queue.push(kidId);
          }
        }
      }
    }

    // 5B: Optional _sp 1-hop leaf propagation to non-divorced spouses ONLY (never leaks to thông gia)
    if (cfg.includeSpouse) {
      const coreMemberIds = [...assignedMap.keys()];
      for (const coreId of coreMemberIds) {
        for (const entry of marriagesByMember.get(coreId) ?? []) {
          if (isDivorcedMarriage(entry.marriage)) continue;
          if (excludedSet.has(entry.spouseId) || assignedMap.has(entry.spouseId)) continue;
          addTagTo(entry.spouseId, true, true);
        }
      }
    }

    for (const [mid, meta] of assignedMap.entries()) {
      customTagsByMember.get(mid)!.push({
        id: tag.id,
        name: tag.name,
        color: tag.color || '#0369a1',
        inherited: meta.inherited,
        viaSpouse: meta.viaSpouse,
      });
    }
  }

  // Step 6: Maternal Đinh Xuân generation (`Đời N (Ngoại)`) & final LineageInfo
  const dinhXuanTagId = dinhXuanTag?.id ?? '';
  interface MatRes {
    doi: number | null;
    isMaternal: boolean;
    hitCycle: boolean;
  }
  const maternalDxMemo = new Map<string, MatRes>();

  const resolveMaternalDinhXuan = (id: string, visiting: Set<string>): MatRes => {
    if (!id || !memberMap.has(id) || !dinhXuanTagId) {
      return { doi: null, isMaternal: false, hitCycle: false };
    }
    const cached = maternalDxMemo.get(id);
    if (cached) return cached;
    if (visiting.has(id)) return { doi: null, isMaternal: false, hitCycle: true };

    const p = patrilinealMemo.get(id);
    if (p && p.dongHoId === dinhXuanTagId && p.doi !== null) {
      const baseRes: MatRes = { doi: p.doi, isMaternal: false, hitCycle: false };
      maternalDxMemo.set(id, baseRes);
      return baseRes;
    }

    visiting.add(id);
    const m = memberMap.get(id)!;
    let found: MatRes | null = null;
    let sawCycle = false;

    if (m.motherId && memberMap.has(m.motherId)) {
      const momRes = resolveMaternalDinhXuan(m.motherId, visiting);
      if (momRes.hitCycle) sawCycle = true;
      if (momRes.doi !== null) {
        found = { doi: momRes.doi + 1, isMaternal: true, hitCycle: false };
      }
    }
    if (!found && m.fatherId && memberMap.has(m.fatherId)) {
      const dadRes = resolveMaternalDinhXuan(m.fatherId, visiting);
      if (dadRes.hitCycle) sawCycle = true;
      if (dadRes.doi !== null) {
        found = { doi: dadRes.doi + 1, isMaternal: true, hitCycle: false };
      }
    }

    visiting.delete(id);
    const finalRes: MatRes = found ?? { doi: null, isMaternal: false, hitCycle: sawCycle };
    if (!sawCycle) maternalDxMemo.set(id, finalRes);
    return finalRes;
  };

  const lineageMap: Record<string, LineageInfo> = {};
  for (const m of activeMembers) {
    const p = patrilinealMemo.get(m.id)!;
    const spList = marriagesByMember.get(m.id) ?? [];

    let inLawClanId = '';
    let inLawDoi: number | null = null;
    let inLawLabel = '';
    let isInLawDinhXuan = false;
    let isFormerInLawDinhXuan = false;
    let formerInLawDoi: number | null = null;
    let formerInLawLabel = '';

    for (const sp of spList) {
      const spRes = patrilinealMemo.get(sp.spouseId);
      if (!spRes) continue;
      const divorced = isDivorcedMarriage(sp.marriage);
      if (!inLawClanId && !divorced && spRes.doi !== null) {
        inLawClanId = spRes.dongHoId;
        inLawDoi = spRes.doi;
        inLawLabel = m.gender === 'female' ? 'Dâu' : 'Rể';
      }
      if (dinhXuanTagId && spRes.dongHoId === dinhXuanTagId && p.dongHoId !== dinhXuanTagId) {
        if (!divorced) {
          isInLawDinhXuan = true;
          isFormerInLawDinhXuan = false;
          inLawClanId = spRes.dongHoId;
          inLawDoi = spRes.doi;
          inLawLabel = m.gender === 'female' ? 'Dâu' : 'Rể';
          break;
        } else if (!isInLawDinhXuan) {
          isFormerInLawDinhXuan = true;
          formerInLawDoi = spRes.doi;
          formerInLawLabel = m.gender === 'female' ? 'Cựu Dâu' : 'Cựu Rể';
        }
      }
    }

    if (isFormerInLawDinhXuan && !isInLawDinhXuan) {
      inLawDoi = formerInLawDoi;
      inLawLabel = formerInLawLabel;
    }

    const isBloodDinhXuan = Boolean(dinhXuanTagId && p.dongHoId === dinhXuanTagId);
    const matRes = !isBloodDinhXuan && p.doi === null ? resolveMaternalDinhXuan(m.id, new Set<string>()) : null;
    const maternalDoi = matRes && matRes.isMaternal && matRes.doi !== null ? matRes.doi : null;
    const isMaternalDinhXuan = maternalDoi !== null;
    const finalDoi = isBloodDinhXuan ? p.doi : p.doi !== null ? p.doi : maternalDoi;
    const isInLawOnly = !isBloodDinhXuan && isInLawDinhXuan;

    // Effective generation within Dòng tộc Đinh Xuân:
    // 1) Chính tộc Đinh Xuân -> p.doi
    // 2) Dâu / Rể đang kết hôn/góa trực tiếp Đinh Xuân -> ALWAYS spouse's generation (inLawDoi)
    // 3) Cựu Dâu / Cựu Rể (đã ly hôn), Hệ bên ngoại / Cháu ngoại / Thông gia -> null when dinhXuanTagId exists
    let effectiveDoi: number | null = null;
    if (dinhXuanTagId) {
      if (isBloodDinhXuan) {
        effectiveDoi = p.doi;
      } else if (isInLawDinhXuan) {
        effectiveDoi = inLawDoi;
      } else {
        effectiveDoi = null;
      }
    } else {
      effectiveDoi = finalDoi ?? inLawDoi ?? (m.generation > 0 ? m.generation : null);
    }

    let doiLabel = 'Hệ bên ngoại / Thông gia';
    if (isBloodDinhXuan && p.doi !== null) {
      doiLabel = `Đời ${p.doi}`;
    } else if (isInLawDinhXuan) {
      doiLabel =
        inLawDoi !== null
          ? `Đời ${inLawDoi} (${inLawLabel || 'Dâu / Rể'})`
          : inLawLabel || 'Dâu / Rể Đinh Xuân';
    } else if (isFormerInLawDinhXuan) {
      doiLabel =
        formerInLawDoi !== null
          ? `${formerInLawLabel || 'Cựu Dâu / Rể'} (Đời ${formerInLawDoi})`
          : formerInLawLabel || 'Cựu Dâu / Rể';
    } else if (maternalDoi !== null) {
      doiLabel = `Đời ${maternalDoi} (Ngoại)`;
    } else if (p.doi !== null && !dinhXuanTagId) {
      doiLabel = p.dongHoName ? `Đời ${p.doi} (${p.dongHoName})` : `Đời ${p.doi}`;
    } else if (p.dongHoName) {
      doiLabel = `Hệ ngoại · ${p.dongHoName}`;
    } else if (!dinhXuanTagId) {
      if (inLawDoi !== null) {
        doiLabel = `Đời ${inLawDoi} (${inLawLabel || 'Dâu / Rể'})`;
      } else if (m.generation > 0) {
        doiLabel = `Đời ${m.generation}`;
      } else {
        doiLabel = 'Chưa xác định';
      }
    }

    lineageMap[m.id] = {
      doi: finalDoi,
      effectiveDoi,
      doiLabel,
      dongHoId: p.dongHoId,
      dongHoName: p.dongHoName,
      dongHoColor: p.dongHoColor,
      isBloodDinhXuan,
      isMaternalDinhXuan,
      maternalDoi,
      isInLawDinhXuan,
      isFormerInLawDinhXuan,
      isInLawOnly,
      inLawLabel,
      inLawDoi,
      hasCycle: p.hasCycle,
      customTags: customTagsByMember.get(m.id) ?? [],
    };
  }

  return lineageMap;
}

/**
 * Detects whether a branch string is merely the default patrilineal clan name
 * ("Đinh Xuân", "Họ Đinh Xuân", "Dòng họ Đinh Xuân", "Chính tộc Đinh Xuân")
 * which legacy GAS sheets filled into blank rows including Dâu/Rể & Ngoại tộc profiles.
 */
export function isDefaultDinhXuanBranchLabel(branch?: string): boolean {
  const norm = normalizeTextVi(branch ?? '').replace(/\s+/g, ' ').trim();
  if (!norm) return true;
  return (
    norm === 'dinh xuan' ||
    norm === 'ho dinh xuan' ||
    norm === 'dong ho dinh xuan' ||
    norm === 'toc dinh xuan' ||
    norm === 'chinh toc dinh xuan'
  );
}

/**
 * Returns true when `lineageMap` has at least one identified Đinh Xuân patrilineal member.
 */
export function hasIdentifiedDinhXuanClan(
  lineageMap?: Record<string, LineageInfo>
): boolean {
  if (!lineageMap) return false;
  return Object.values(lineageMap).some((info) => info.isBloodDinhXuan);
}

/**
 * Resolves the accurate display branch / clan label for a member:
 * - Blood Đinh Xuân (`isBloodDinhXuan`): keeps `member.branch` (e.g. "Đinh Xuân" or sub-branch).
 * - ALL non-blood members — including Dâu/Rể, Cựu Dâu/Rể, Cháu ngoại, Thông gia, Ngoại tộc:
 *   - NEVER displays the false default `"Đinh Xuân"` label (e.g. a Rể of Họ Tưởng must not show "· Đinh Xuân").
 *   - Uses an explicit non-Đinh Xuân `DONG_HO` tag (`lineage.dongHoName`) if present.
 *   - Otherwise keeps `member.branch` only if it is a meaningful non-Đinh Xuân clan/branch name
 *     and not redundant with `doiLabel`.
 */
export function getDisplayBranchLabel(
  member: Pick<Member, 'id' | 'branch'>,
  lineage?: LineageInfo,
  hasDinhXuanClan = true
): string {
  const rawBranch = (member.branch ?? '').trim();
  const isNonBlood = Boolean(lineage) && hasDinhXuanClan && !lineage!.isBloodDinhXuan;

  if (isNonBlood) {
    const externalClan = (lineage?.dongHoName ?? '').trim();
    if (externalClan && !isDefaultDinhXuanBranchLabel(externalClan)) {
      return externalClan;
    }
    if (rawBranch && !isDefaultDinhXuanBranchLabel(rawBranch)) {
      const rawNorm = normalizeTextVi(rawBranch).replace(/\s+/g, ' ').trim();
      const doiNorm = normalizeTextVi(lineage?.doiLabel ?? '');
      if (
        (rawNorm === 'he ben ngoai' || rawNorm === 'ngoai toc' || rawNorm === 'ben ngoai') &&
        (doiNorm.includes('ngoai') || doiNorm.includes('thong gia'))
      ) {
        return '';
      }
      return rawBranch;
    }
    return '';
  }

  return rawBranch;
}

/**
 * Exact port of 3-tier `clanStatsSummary` from V6.2.0:
 * Separates Patrilineal Đinh Xuân bloodline, Đinh Xuân In-laws, and Maternal/Other profiles.
 */
export function computeClanStatsSummary(
  members: Member[],
  lineageMap: Record<string, LineageInfo>,
  referenceYear = new Date().getFullYear()
): ClanStatsSummary {
  const active = members.filter((m) => !m.isDeleted);
  const dxBloodAll: Member[] = [];
  const dxBloodLiving: Member[] = [];
  const dxBloodDeceased: Member[] = [];
  const dxBloodLivingMale: Member[] = [];
  const dxBloodLivingFemale: Member[] = [];
  const dxInLawLiving: Member[] = [];
  const dxInLawDeceased: Member[] = [];
  const otherProfiles: Member[] = [];
  const livingAll: Member[] = [];
  const deceasedAll: Member[] = [];

  for (const m of active) {
    const lin = lineageMap[m.id];
    const deceased = !m.isLiving;
    if (deceased) deceasedAll.push(m);
    else livingAll.push(m);

    if (lin?.isBloodDinhXuan) {
      dxBloodAll.push(m);
      if (deceased) {
        dxBloodDeceased.push(m);
      } else {
        dxBloodLiving.push(m);
        if (m.gender === 'female') dxBloodLivingFemale.push(m);
        else dxBloodLivingMale.push(m);
      }
    } else if (lin?.isInLawDinhXuan) {
      if (deceased) dxInLawDeceased.push(m);
      else dxInLawLiving.push(m);
    } else {
      otherProfiles.push(m);
    }
  }

  const dxFamilyLiving = [...dxBloodLiving, ...dxInLawLiving];
  const dxElderlyLiving = dxBloodLiving.filter((m) => {
    const by = getMemberBirthYear(m);
    if (by === null) return false;
    return referenceYear - by >= 70;
  });

  return {
    totalProfiles: active.length,
    livingAll,
    deceasedAll,
    dxBloodAll,
    dxBloodLiving,
    dxBloodDeceased,
    dxBloodLivingMale,
    dxBloodLivingFemale,
    dxInLawLiving,
    dxInLawDeceased,
    dxFamilyLiving,
    dxElderlyLiving,
    otherProfiles,
  };
}

/**
 * Connected-component BFS to identify profiles not yet linked to the main clan tree (`Chưa nối cây`).
 */
export function computeIsolatedMemberIds(
  members: Member[],
  marriages: Marriage[],
  rootId?: string
): Set<string> {
  const active = members.filter((m) => !m.isDeleted);
  if (active.length <= 1) return new Set();

  const memberMap = new Map(active.map((m) => [m.id, m]));
  const adj = new Map<string, string[]>();
  for (const m of active) adj.set(m.id, []);

  const addEdge = (u?: string, v?: string) => {
    if (!u || !v || u === v || !adj.has(u) || !adj.has(v)) return;
    adj.get(u)!.push(v);
    adj.get(v)!.push(u);
  };

  for (const m of active) {
    if (m.fatherId) addEdge(m.fatherId, m.id);
    if (m.motherId) addEdge(m.motherId, m.id);
    for (const sid of m.spouseIds ?? []) addEdge(m.id, sid);
  }
  for (const h of marriages) {
    if (memberMap.has(h.husbandId) && memberMap.has(h.wifeId)) {
      addEdge(h.husbandId, h.wifeId);
    }
  }

  const visited = new Set<string>();
  const components: string[][] = [];
  for (const m of active) {
    if (visited.has(m.id)) continue;
    const comp: string[] = [];
    const queue = [m.id];
    visited.add(m.id);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      comp.push(cur);
      for (const nxt of adj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    components.push(comp);
  }

  const anchor = rootId || (memberMap.has('DX0001') ? 'DX0001' : 'DX-01-001');
  components.sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;
    return (b.includes(anchor) ? 1 : 0) - (a.includes(anchor) ? 1 : 0);
  });

  const mainSet = new Set(components[0] ?? []);
  const isolated = new Set<string>();
  for (const m of active) {
    if (!mainSet.has(m.id)) isolated.add(m.id);
  }
  return isolated;
}

export function memberMatchesTag(
  memberId: string,
  tagId: string,
  lineageMap: Record<string, LineageInfo>,
  effectiveTagMap?: Map<string, ClanTag[]>
): boolean {
  if (!tagId || tagId === 'all') return true;
  const lin = lineageMap[memberId];
  if (lin) {
    if (lin.dongHoId === tagId) return true;
    if (lin.customTags.some((t) => t.id === tagId)) return true;
  }
  if (effectiveTagMap) {
    const list = effectiveTagMap.get(memberId) ?? [];
    if (list.some((t) => t.id === tagId)) return true;
  }
  return false;
}

/**
 * Smart multi-token Vietnamese accent-insensitive search (GAS parity + upgraded):
 * Matches name, alt name, initials, typo-tolerant fuzzy tokens, ID, birth/death/memorial year,
 * province, hometown, occupation, parents, spouses, children, tags, structured queries ("đời 5", "1980-1990",
 * "còn sống", "dâu rể", "thượng thọ", "con ông...", "vợ..."), and authorized private PII (phone/email/address/CCCD).
 */
export function matchMemberSmartSearch(
  m: Member,
  rawQuery: string,
  memberById: Map<string, Member>,
  lineageMap: Record<string, LineageInfo>,
  privatePii?: MemberPrivatePii | null,
  extraEmails?: string[],
  familyRelations?: FamilySearchRelations
): { matched: boolean; matchReason: string; score?: number; highlightTerms?: string[] } {
  const res = evaluateMemberSmartMatch(
    m,
    rawQuery,
    memberById,
    lineageMap,
    privatePii,
    extraEmails,
    familyRelations
  );
  return {
    matched: res.matched,
    matchReason: res.matchReason,
    score: res.score,
    highlightTerms: res.highlightTerms,
  };
}

export interface ClanGenerationBucket {
  key: string;
  num: number | null;
  label: string;
  isExternal: boolean;
}

export interface DirectoryFilterOutcome {
  layer1Base: Member[]; // Base list feeding live Bảng theo Đời (Layer 1)
  finalMembers: Member[]; // Final list after Layer 2 Bảng Đời drill-down
  generationTable: GenerationTableRow[];
  generationTotals: GenerationTableTotals;
  tabCounts: {
    dinhxuan: number;
    dinhxuanWithInLaws: number;
    inlaws: number;
    living: number;
    all: number;
    isolated: number;
  };
  statusScopedCounts: {
    dinhxuan: number;
    dinhxuanWithInLaws: number;
    inlaws: number;
    all: number;
    isolated: number;
  };
  allTabSearchMatchCount: number;
  hiddenTagHint: HiddenTagHint | null;
}

/**
 * Classifies a member into Dòng tộc Đinh Xuân generation buckets:
 * - Chính tộc Đinh Xuân -> Đời N (lin.doi)
 * - Dâu / Rể trực tiếp Đinh Xuân -> Thế hệ theo vợ/chồng Đinh Xuân (lin.inLawDoi)
 * - Hệ bên ngoại / Cháu ngoại / Thông gia / Họ khác -> NEVER counted into Đời 1..N;
 *   grouped separately as 'external' ("Hệ bên ngoại / Không tính Đời ĐX").
 */
export function getClanGenerationBucket(
  m: Member,
  lin: LineageInfo | undefined,
  hasDinhXuanClan: boolean
): ClanGenerationBucket {
  if (hasDinhXuanClan) {
    if (lin?.isBloodDinhXuan && lin.doi !== null && lin.doi > 0) {
      return { key: String(lin.doi), num: lin.doi, label: `Đời ${lin.doi}`, isExternal: false };
    }
    if (lin?.isInLawDinhXuan && lin.inLawDoi !== null && lin.inLawDoi > 0) {
      return {
        key: String(lin.inLawDoi),
        num: lin.inLawDoi,
        label: `Đời ${lin.inLawDoi}`,
        isExternal: false,
      };
    }
    return {
      key: 'external',
      num: null,
      label: 'Hệ bên ngoại / Không tính Đời ĐX',
      isExternal: true,
    };
  }

  const num = lin ? lin.effectiveDoi : m.generation > 0 ? m.generation : null;
  if (num !== null && num > 0) {
    return { key: String(num), num, label: `Đời ${num}`, isExternal: false };
  }
  return { key: 'unknown', num: null, label: 'Chưa rõ đời', isExternal: true };
}

/**
 * 2-Layer Directory Engine (Exact parity with V6.2.0 Home Directory):
 * - Layer 1: Primary SubTab (`ĐX & Dâu/Rể`, `Dâu/Rể`, `Còn sống`, `Tất cả`, `Chưa nối`) + Search + Extra Filters -> builds live `Bảng theo Đời`.
 * - Layer 2: Clicking any cell in `Bảng theo Đời` (`drillGenerationKey` + `drillStatus` + `drillGender`) narrows the member cards WITHOUT mutating the table rows.
 * - Computes 1-tap `hiddenTagHint` when a selected Tag has additional in-laws or maternal descendants hidden by the `Họ ĐX` tab.
 */
export function evaluateDirectoryFilters(
  members: Member[],
  filter: MemberFilter,
  lineageMap: Record<string, LineageInfo>,
  isolatedIds: Set<string>,
  tags: ClanTag[],
  effectiveTagMap?: Map<string, ClanTag[]>,
  myMemberId?: string,
  privatePiiMap?: Record<string, MemberPrivatePii>,
  memberEmailsMap?: Record<string, string[]>,
  marriages?: Marriage[]
): DirectoryFilterOutcome {
  const active = members.filter((m) => !m.isDeleted);
  const memberById = new Map(active.map((m) => [m.id, m]));
  const hasDinhXuanClan = active.some((m) => Boolean(lineageMap[m.id]?.isBloodDinhXuan));
  const subTab: DirectorySubTab = filter.subTab ?? 'dinhxuan';
  const includeInLaws = Boolean(filter.includeInLaws);
  const hasSearch = filter.search.trim().length > 0;
  const parsedSearch = hasSearch ? parseSmartSearchQuery(filter.search) : null;
  const familyRelations = hasSearch ? buildFamilyRelationIndex(active, marriages) : undefined;
  const searchScoreMap = new Map<string, number>();
  const searchMatchCache = new Map<string, boolean>();

  const dxBloodList = active.filter((m) => lineageMap[m.id]?.isBloodDinhXuan);
  const dxInLawsList = active.filter((m) => lineageMap[m.id]?.isInLawDinhXuan);
  const dxWithInLawsList = active.filter(
    (m) => lineageMap[m.id]?.isBloodDinhXuan || lineageMap[m.id]?.isInLawDinhXuan
  );
  const livingList = active.filter((m) => m.isLiving);

  const tabCounts = {
    dinhxuan: dxBloodList.length,
    dinhxuanWithInLaws: dxWithInLawsList.length,
    inlaws: dxInLawsList.length,
    living: livingList.length,
    all: active.length,
    isolated: isolatedIds.size,
  };

  const statusScopedMembers =
    filter.status === 'living'
      ? livingList
      : filter.status === 'deceased'
        ? active.filter((m) => !m.isLiving)
        : active;

  const statusScopedCounts = {
    dinhxuan: statusScopedMembers.filter((m) => lineageMap[m.id]?.isBloodDinhXuan).length,
    dinhxuanWithInLaws: statusScopedMembers.filter(
      (m) => lineageMap[m.id]?.isBloodDinhXuan || lineageMap[m.id]?.isInLawDinhXuan
    ).length,
    inlaws: statusScopedMembers.filter((m) => lineageMap[m.id]?.isInLawDinhXuan).length,
    all: statusScopedMembers.length,
    isolated: statusScopedMembers.filter((m) => isolatedIds.has(m.id)).length,
  };

  const matchesSubTab = (m: Member, tab: DirectorySubTab, withInLaws: boolean): boolean => {
    const lin = lineageMap[m.id];
    if (tab === 'dinhxuan') {
      if (lin?.isBloodDinhXuan) return true;
      if (withInLaws && lin?.isInLawDinhXuan) return true;
      return false;
    }
    if (tab === 'inlaws') return Boolean(lin?.isInLawDinhXuan);
    if (tab === 'living') return m.isLiving;
    if (tab === 'isolated') return isolatedIds.has(m.id);
    return true;
  };

  const evalSearch = (m: Member): boolean => {
    if (!parsedSearch) return true;
    const cached = searchMatchCache.get(m.id);
    if (cached !== undefined) return cached;
    const res = evaluateMemberSmartMatch(
      m,
      parsedSearch,
      memberById,
      lineageMap,
      privatePiiMap?.[m.id] ?? null,
      memberEmailsMap?.[m.id],
      familyRelations
    );
    if (res.matched) {
      searchScoreMap.set(m.id, res.score);
    }
    searchMatchCache.set(m.id, res.matched);
    return res.matched;
  };

  const matchesExtraAndSearch = (m: Member, applyTag = true): boolean => {
    const lin = lineageMap[m.id];
    const bucket = getClanGenerationBucket(m, lin, hasDinhXuanClan);
    if (filter.generation !== 'all' && bucket.num !== filter.generation) return false;
    if (filter.branch !== 'all' && m.branch !== filter.branch) return false;
    if (filter.gender !== 'all' && m.gender !== filter.gender) return false;
    if (filter.status === 'living' && !m.isLiving) return false;
    if (filter.status === 'deceased' && m.isLiving) return false;
    if (
      filter.province !== 'all' &&
      (m.province ?? '').replace(/\s*[|—–-]\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g, '').trim() !==
        filter.province
    )
      return false;
    if (filter.onlyClanMemorial && !m.isClanMemorial) return false;
    if (applyTag && filter.tagId !== 'all') {
      if (!memberMatchesTag(m.id, filter.tagId, lineageMap, effectiveTagMap)) return false;
    }
    if (parsedSearch && !evalSearch(m)) return false;
    return true;
  };

  const sortMembers = (list: Member[]): Member[] =>
    [...list].sort((a, b) => {
      if (parsedSearch) {
        const sa = searchScoreMap.get(a.id) ?? 0;
        const sb = searchScoreMap.get(b.id) ?? 0;
        if (sa !== sb) return sb - sa;
      }
      const ga = getClanGenerationBucket(a, lineageMap[a.id], hasDinhXuanClan).num ?? 999;
      const gb = getClanGenerationBucket(b, lineageMap[b.id], hasDinhXuanClan).num ?? 999;
      if (ga !== gb) return ga - gb;
      const ya = getMemberBirthYear(a) ?? 9999;
      const yb = getMemberBirthYear(b) ?? 9999;
      if (ya !== yb) return ya - yb;
      return a.id.localeCompare(b.id);
    });

  // Layer 1 base list
  const layer1Base = sortMembers(
    active.filter((m) => matchesSubTab(m, subTab, includeInLaws) && matchesExtraAndSearch(m, true))
  );

  // Live Bảng theo Đời built ONLY from Layer 1 base (GAS-parity detailed metrics + footer totals)
  const rowMap = new Map<string, GenerationTableRow>();
  let totalMale = 0;
  let totalFemale = 0;
  let totalLiving = 0;
  let totalDeceased = 0;
  let totalBlood = 0;
  let totalInLaw = 0;

  for (const m of layer1Base) {
    const lin = lineageMap[m.id];
    const g = getClanGenerationBucket(m, lin, hasDinhXuanClan);
    const isMale = m.gender === 'male';
    const isLiving = m.isLiving;
    const isBlood = Boolean(lin?.isBloodDinhXuan);
    const isInLaw = Boolean(lin?.isInLawDinhXuan);

    if (isMale) totalMale += 1;
    else totalFemale += 1;
    if (isLiving) totalLiving += 1;
    else totalDeceased += 1;
    if (isBlood) totalBlood += 1;
    if (isInLaw) totalInLaw += 1;

    const existing = rowMap.get(g.key);
    if (!existing) {
      rowMap.set(g.key, {
        generationKey: g.key,
        generationNumber: g.num,
        label: g.label,
        total: 1,
        male: isMale ? 1 : 0,
        female: isMale ? 0 : 1,
        living: isLiving ? 1 : 0,
        deceased: isLiving ? 0 : 1,
        bloodCount: isBlood ? 1 : 0,
        inLawCount: isInLaw ? 1 : 0,
        sharePercent: 0,
        livingRate: 0,
        hasMe: Boolean(myMemberId && m.id === myMemberId),
        isExternal: g.isExternal,
      });
    } else {
      existing.total += 1;
      if (isMale) existing.male += 1;
      else existing.female += 1;
      if (isLiving) existing.living += 1;
      else existing.deceased += 1;
      if (isBlood) existing.bloodCount += 1;
      if (isInLaw) existing.inLawCount += 1;
      if (myMemberId && m.id === myMemberId) existing.hasMe = true;
    }
  }

  const baseTotal = layer1Base.length;
  const generationTable = [...rowMap.values()]
    .map((row) => ({
      ...row,
      sharePercent: baseTotal > 0 ? Math.round((row.total / baseTotal) * 100) : 0,
      livingRate: row.total > 0 ? Math.round((row.living / row.total) * 100) : 0,
    }))
    .sort((a, b) => {
      if (a.generationNumber === null) return 1;
      if (b.generationNumber === null) return -1;
      return a.generationNumber - b.generationNumber;
    });

  const generationTotals: GenerationTableTotals = {
    total: baseTotal,
    male: totalMale,
    female: totalFemale,
    living: totalLiving,
    deceased: totalDeceased,
    bloodCount: totalBlood,
    inLawCount: totalInLaw,
    livingRate: baseTotal > 0 ? Math.round((totalLiving / baseTotal) * 100) : 0,
  };

  // Layer 2 drill-down from Bảng Đời (supports generation, status, and gender cells)
  const drillGen = filter.drillGenerationKey ?? null;
  const drillStatus = filter.drillStatus ?? 'all';
  const drillGender = filter.drillGender ?? 'all';
  const finalMembers =
    drillGen || drillStatus !== 'all' || drillGender !== 'all'
      ? layer1Base.filter((m) => {
          if (drillGen) {
            const g = getClanGenerationBucket(m, lineageMap[m.id], hasDinhXuanClan);
            if (g.key !== drillGen) return false;
          }
          if (drillStatus === 'living' && !m.isLiving) return false;
          if (drillStatus === 'deceased' && m.isLiving) return false;
          if (drillGender !== 'all' && m.gender !== drillGender) return false;
          return true;
        })
      : layer1Base;

  // All-tab search count for escape hatch banner
  const allTabSearchMatchCount = parsedSearch
    ? active.filter((m) => evalSearch(m)).length
    : active.length;

  // 1-tap hidden tag hint (Q2): when filtering by a Tag on `dinhxuan` tab hides in-laws or maternal/other profiles
  let hiddenTagHint: HiddenTagHint | null = null;
  if (subTab === 'dinhxuan' && filter.tagId !== 'all') {
    const tagObj = tags.find((t) => t.id === filter.tagId);
    const allTagMatches = active.filter((m) => matchesExtraAndSearch(m, true));
    const shownSet = new Set(layer1Base.map((m) => m.id));
    const hidden = allTagMatches.filter((m) => !shownSet.has(m.id));
    if (hidden.length > 0 && tagObj) {
      const hiddenInLaws = !includeInLaws
        ? hidden.filter((m) => lineageMap[m.id]?.isInLawDinhXuan).length
        : 0;
      const hiddenOthers = hidden.length - hiddenInLaws;
      const parts: string[] = [];
      if (hiddenInLaws > 0) parts.push(`${hiddenInLaws} dâu/rể`);
      if (hiddenOthers > 0) parts.push(`${hiddenOthers} cháu ngoại / hồ sơ khác`);
      hiddenTagHint = {
        tagName: tagObj.name,
        hiddenInLaws,
        hiddenOthers,
        totalAll: allTagMatches.length,
        summaryText: `Thẻ "${tagObj.name}" còn ${parts.join(' và ')} đang ẩn khỏi tab Họ Đinh Xuân.`,
      };
    }
  }

  return {
    layer1Base,
    finalMembers,
    generationTable,
    generationTotals,
    tabCounts,
    statusScopedCounts,
    allTabSearchMatchCount,
    hiddenTagHint,
  };
}

export type AncestorBadgeTone = 'root' | 'me' | 'current' | 'near' | 'mid' | 'far' | 'account' | 'muted';

export interface AncestorTitleBadge {
  text: string;
  tone: AncestorBadgeTone;
  title: string;
}

export interface AncestorChainNode {
  member: Member;
  doiText: string;
  years: string;
  isCurrent: boolean;
  isMe: boolean;
  distFromTarget: number;
  ancestorBadge: AncestorTitleBadge;
}

export interface AncestorChainResult {
  nodes: AncestorChainNode[];
  brokenNote: string;
  clanName: string;
}

/**
 * Port of GAS `getAncestorBadgeForChain_`:
 * Classifies each direct ancestor relative to the viewed profile:
 * Thủy tổ, Cha/Mẹ, Ông/Bà (Tổ), Cụ (Tằng tổ), Kỵ (Cao tổ), Cao cao tổ, Tiên tổ (-N đời).
 */
export function getAncestorTitleBadge(
  dist: number,
  member: Member | undefined,
  lin: LineageInfo | undefined,
  side: 'noi' | 'ngoai',
  isPerspectiveSelf: boolean
): AncestorTitleBadge {
  const isFemale = member?.gender === 'female';
  const hasExplicitLin = Boolean(lin);
  const doiNum = hasExplicitLin ? (lin?.doi ?? null) : (member?.generation ?? null);
  const isPatrilinealClanRoot =
    side === 'noi' &&
    Boolean(member && !member.fatherId && doiNum === 1) &&
    (!hasExplicitLin || Boolean(lin?.isBloodDinhXuan) || !lin?.isInLawOnly);
  const sideTxt = side === 'ngoai' ? ' ngoại' : '';

  if (dist === 0) {
    return {
      text: isPerspectiveSelf ? 'Tôi' : 'Đang xem',
      tone: isPerspectiveSelf ? 'me' : 'current',
      title: isPerspectiveSelf ? 'Hồ sơ tài khoản của bạn' : 'Hồ sơ đang xem',
    };
  }

  if (isPatrilinealClanRoot) {
    const rankSuffix =
      dist === 1
        ? isFemale
          ? ' · Mẹ'
          : ' · Cha'
        : dist === 2
          ? ` · ${isFemale ? 'Bà' : 'Ông'}`
          : dist === 3
            ? ' · Cụ'
            : dist === 4
              ? ' · Kỵ'
              : '';
    return {
      text: `Thủy tổ${rankSuffix}`,
      tone: 'root',
      title: `Cụ Thủy tổ khởi lập dòng họ (Đời 1 · cách ${dist} đời)`,
    };
  }

  if (dist === 1) {
    return {
      text: side === 'ngoai' ? (isFemale ? 'Mẹ' : 'Cha') : isFemale ? 'Mẹ' : 'Cha',
      tone: 'near',
      title: side === 'ngoai' ? 'Cách 1 đời — Thân mẫu (Bên ngoại)' : 'Cách 1 đời (Phụ mẫu)',
    };
  }
  if (dist === 2) {
    return {
      text: side === 'ngoai' ? `${isFemale ? 'Bà' : 'Ông'} ngoại` : `${isFemale ? 'Bà' : 'Ông'} (Tổ)`,
      tone: 'near',
      title:
        side === 'ngoai'
          ? 'Cách 2 đời — Ông / Bà ngoại'
          : 'Cách 2 đời — Bậc Tổ (Tổ phụ / Tổ mẫu)',
    };
  }
  if (dist === 3) {
    return {
      text: `Cụ${sideTxt} (Tằng tổ${sideTxt})`,
      tone: 'mid',
      title:
        side === 'ngoai'
          ? 'Cách 3 đời — Cụ ngoại (Tằng tổ bên ngoại)'
          : 'Cách 3 đời — Bậc Tằng tổ (Cụ / Ông cố)',
    };
  }
  if (dist === 4) {
    return {
      text: `Kỵ${sideTxt} (Cao tổ${sideTxt})`,
      tone: 'mid',
      title:
        side === 'ngoai'
          ? 'Cách 4 đời — Kỵ ngoại (Cao tổ bên ngoại)'
          : 'Cách 4 đời — Bậc Cao tổ (Kỵ / Ông sơ)',
    };
  }
  if (dist === 5) {
    return {
      text: `Cao cao tổ${sideTxt}`,
      tone: 'far',
      title: `Cách 5 đời — Bậc Cao cao tổ${sideTxt}`,
    };
  }
  return {
    text: side === 'ngoai' ? `Tổ tiên bên ngoại (-${dist} đời)` : `Tiên tổ (-${dist} đời)`,
    tone: 'far',
    title:
      side === 'ngoai'
        ? `Cách ${dist} đời — Tổ tiên bên ngoại`
        : `Cách ${dist} đời — Bậc Tiên tổ (tổ tiên đời xa)`,
  };
}

function formatChainLifespan(m: Member): string {
  const by = getMemberBirthYear(m);
  const dy = getMemberDeathYear(m);
  if (!by && !dy) return '';
  if (m.isLiving) return by ? `${by}` : '';
  return `${by ?? '?'} – ${dy ?? '?'}`;
}

export function buildPatrilinealChainNodes(
  memberId: string,
  members: Member[],
  lineageMap: Record<string, LineageInfo>,
  options?: {
    myMemberId?: string;
    perspective?: 'profile' | 'me';
    describeFromMe?: (targetId: string) => { label: string; title: string } | null;
  }
): AncestorChainResult {
  const active = members.filter((m) => !m.isDeleted);
  const memberMap = new Map(active.map((m) => [m.id, m]));
  if (!memberId || !memberMap.has(memberId)) {
    return { nodes: [], brokenNote: '', clanName: '' };
  }

  const myId = options?.myMemberId ?? '';
  const perspective = myId && myId !== memberId && options?.perspective === 'me' ? 'me' : 'profile';

  const reversed: Member[] = [];
  const visited = new Set<string>();
  let currId: string | undefined = memberId;
  let hitCycle = false;

  while (currId && memberMap.has(currId)) {
    if (visited.has(currId)) {
      hitCycle = true;
      break;
    }
    visited.add(currId);
    const m: Member = memberMap.get(currId)!;
    reversed.push(m);
    if (!m.fatherId || !memberMap.has(m.fatherId)) break;
    currId = m.fatherId;
  }

  reversed.reverse();
  const topMember = reversed[0];
  const topLin = topMember ? lineageMap[topMember.id] : undefined;
  const targetLin = lineageMap[memberId];

  const nodes: AncestorChainNode[] = reversed.map((m, idx) => {
    const lin = lineageMap[m.id];
    const dist = reversed.length - 1 - idx;
    const isMe = Boolean(myId && m.id === myId);
    const hasExplicitLin = Boolean(lin);
    const doiNum = hasExplicitLin ? (lin?.doi ?? null) : (m.generation > 0 ? m.generation : null);
    const isRootDoi1 = Boolean(
      !m.fatherId && doiNum === 1 && (!hasExplicitLin || lin?.isBloodDinhXuan || !lin?.isInLawOnly)
    );

    let ancestorBadge: AncestorTitleBadge;
    if (perspective === 'me' && options?.describeFromMe) {
      if (isMe) {
        ancestorBadge = { text: 'Tôi', tone: 'me', title: 'Hồ sơ tài khoản của bạn' };
      } else {
        const desc = options.describeFromMe(m.id);
        if (desc && desc.label) {
          ancestorBadge = {
            text: isRootDoi1 ? `Thủy tổ · ${desc.label}` : desc.label,
            tone: isRootDoi1 ? 'root' : 'account',
            title: desc.title,
          };
        } else if (isRootDoi1) {
          ancestorBadge = {
            text: 'Thủy tổ',
            tone: 'root',
            title: 'Cụ Thủy tổ khởi lập dòng họ (Đời 1)',
          };
        } else {
          ancestorBadge = {
            text: 'Chưa nối',
            tone: 'muted',
            title: 'Chưa tìm thấy đường liên kết trực tiếp với tài khoản của bạn',
          };
        }
      }
    } else {
      ancestorBadge = getAncestorTitleBadge(dist, m, lin, 'noi', isMe && dist === 0);
    }

    return {
      member: m,
      doiText: doiNum !== null ? `Đời ${doiNum}` : `Bậc ${idx + 1}`,
      years: formatChainLifespan(m),
      isCurrent: m.id === memberId,
      isMe,
      distFromTarget: dist,
      ancestorBadge,
    };
  });

  let brokenNote = '';
  if (hitCycle) {
    brokenNote = 'Phát hiện vòng lặp dữ liệu thân phụ — vui lòng kiểm tra lại liên kết.';
  } else if (topMember && !topMember.fatherId && topLin?.doi === null) {
    brokenNote = `Chưa rõ thân phụ của ${topMember.fullName}.`;
  }

  return {
    nodes,
    brokenNote,
    clanName: targetLin?.dongHoName || '',
  };
}

export function buildMaternalChainNodes(
  memberId: string,
  members: Member[],
  lineageMap: Record<string, LineageInfo>,
  options?: {
    myMemberId?: string;
    perspective?: 'profile' | 'me';
    describeFromMe?: (targetId: string) => { label: string; title: string } | null;
  }
): AncestorChainResult & { motherName: string } {
  const active = members.filter((m) => !m.isDeleted);
  const memberMap = new Map(active.map((m) => [m.id, m]));
  const self = memberMap.get(memberId);
  if (!self || !self.motherId || !memberMap.has(self.motherId)) {
    return { nodes: [], brokenNote: '', clanName: '', motherName: '' };
  }

  const mother = memberMap.get(self.motherId)!;
  const base = buildPatrilinealChainNodes(mother.id, active, lineageMap, options);
  const myId = options?.myMemberId ?? '';
  const perspective = myId && myId !== memberId && options?.perspective === 'me' ? 'me' : 'profile';
  const total = base.nodes.length;

  const nodes: AncestorChainNode[] = base.nodes.map((node, idx) => {
    const distFromProfile = total - idx; // Mẹ = 1, Ông/Bà ngoại = 2, Cụ ngoại = 3, Kỵ ngoại = 4...
    const lin = lineageMap[node.member.id];
    const isMe = Boolean(myId && node.member.id === myId);
    const isTrueBloodDx = Boolean(lin?.isBloodDinhXuan && lin.doi !== null);

    let ancestorBadge: AncestorTitleBadge;
    if (perspective === 'me') {
      // Never allow external/maternal ancestors to carry the patrilineal "Thủy tổ" badge
      if (node.ancestorBadge.tone === 'root' && !(isTrueBloodDx && lin?.doi === 1)) {
        const cleanLabel = node.ancestorBadge.text.replace(/^Thủy tổ\s*·\s*/i, '').trim();
        ancestorBadge =
          cleanLabel && cleanLabel !== 'Thủy tổ'
            ? { ...node.ancestorBadge, text: cleanLabel, tone: 'account' }
            : getAncestorTitleBadge(distFromProfile, node.member, lin, 'ngoai', false);
      } else {
        ancestorBadge = node.ancestorBadge;
      }
    } else {
      ancestorBadge = getAncestorTitleBadge(
        distFromProfile,
        node.member,
        lin,
        'ngoai',
        isMe && distFromProfile === 0
      );
    }

    // Never label an external maternal ancestor as "Đời 1" of the patrilineal Đinh Xuân clan
    const doiText = isTrueBloodDx
      ? `Đời ${lin!.doi} (ĐX)`
      : `Bậc ngoại ${distFromProfile}`;

    return {
      ...node,
      doiText,
      isCurrent: false,
      distFromTarget: distFromProfile,
      ancestorBadge,
    };
  });

  return {
    nodes,
    brokenNote: base.brokenNote,
    clanName: base.clanName,
    motherName: mother.fullName,
  };
}

