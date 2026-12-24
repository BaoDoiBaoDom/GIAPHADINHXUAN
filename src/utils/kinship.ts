import type {
  KinshipPathStep,
  KinshipResult,
  LineageInfo,
  Marriage,
  Member,
} from '../types/genealogy';
import { getMemberBirthYear } from './lineage';

function compareBirthSeniority(m1?: Member | null, m2?: Member | null): number {
  const y1 = getMemberBirthYear(m1);
  const y2 = getMemberBirthYear(m2);
  if (y1 !== null && y2 !== null && y1 !== y2) {
    return y1 < y2 ? 1 : -1;
  }
  return 0;
}

function formatMarriageStatusText(status?: Marriage['status']): string {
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

function getOrderedMarriagesForMember(
  memberId: string,
  marriages: Marriage[],
  memberMap: Map<string, Member>
): Array<{ marriage: Marriage; member: Member }> {
  const list: Array<{ marriage: Marriage; member: Member }> = [];
  const seenSpouse = new Set<string>();

  for (const h of marriages) {
    let spouseId = '';
    if (h.husbandId === memberId) spouseId = h.wifeId;
    else if (h.wifeId === memberId) spouseId = h.husbandId;
    else continue;

    const sp = memberMap.get(spouseId);
    if (sp && !seenSpouse.has(sp.id)) {
      seenSpouse.add(sp.id);
      list.push({ marriage: h, member: sp });
    }
  }

  // Fallback for legacy spouseIds not listed in HonNhan
  const self = memberMap.get(memberId);
  if (self) {
    const legacyIds = new Set<string>(self.spouseIds ?? []);
    for (const candidate of memberMap.values()) {
      if (candidate.id !== memberId && (candidate.spouseIds ?? []).includes(memberId)) {
        legacyIds.add(candidate.id);
      }
    }
    for (const sid of legacyIds) {
      if (seenSpouse.has(sid)) continue;
      const sp = memberMap.get(sid);
      if (sp) {
        seenSpouse.add(sp.id);
        list.push({
          marriage: {
            id: `SYN_${memberId}_${sid}`,
            husbandId: self.gender === 'male' ? memberId : sid,
            wifeId: self.gender === 'female' ? memberId : sid,
            status: 'married',
            order: 99,
            visibility: 'public',
          },
          member: sp,
        });
      }
    }
  }

  const rankStatus = (st: Marriage['status']): number => {
    if (st === 'married' || st === 'remarried') return 1;
    if (st === 'first_wife') return 2;
    if (st === 'concubine') return 3;
    if (st === 'widowed') return 4;
    return 5;
  };

  list.sort((a, b) => {
    const ra = rankStatus(a.marriage.status);
    const rb = rankStatus(b.marriage.status);
    if (ra !== rb) return ra - rb;
    const oa = a.marriage.order || 99;
    const ob = b.marriage.order || 99;
    if (oa !== ob) return oa - ob;
    return a.marriage.id.localeCompare(b.marriage.id);
  });

  return list;
}

interface AncEntry {
  dist: number;
  path: string[];
}

function getAncestorsMap(startId: string, memberMap: Map<string, Member>): Map<string, AncEntry> {
  const result = new Map<string, AncEntry>();
  if (!startId || !memberMap.has(startId)) return result;

  const queue: Array<{ id: string; dist: number; path: string[] }> = [
    { id: startId, dist: 0, path: [startId] },
  ];
  result.set(startId, { dist: 0, path: [startId] });

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.dist >= 20) continue;
    const m = memberMap.get(cur.id);
    if (!m) continue;
    const parents = [m.fatherId, m.motherId].filter(
      (pid): pid is string => Boolean(pid && memberMap.has(pid))
    );
    for (const pid of parents) {
      if (!result.has(pid)) {
        const nextPath = [...cur.path, pid];
        result.set(pid, { dist: cur.dist + 1, path: nextPath });
        queue.push({ id: pid, dist: cur.dist + 1, path: nextPath });
      }
    }
  }
  return result;
}

interface BloodLCA {
  lcaId: string;
  lca: Member;
  upA: number;
  upB: number;
  total: number;
  malePriority: number;
  pathA: string[];
  pathB: string[];
}

function findBloodLCA(
  idA: string,
  idB: string,
  memberMap: Map<string, Member>
): BloodLCA | null {
  const ancA = getAncestorsMap(idA, memberMap);
  const ancB = getAncestorsMap(idB, memberMap);
  let best: BloodLCA | null = null;

  for (const [ancId, entryA] of ancA.entries()) {
    const entryB = ancB.get(ancId);
    if (!entryB) continue;
    const upA = entryA.dist;
    const upB = entryB.dist;
    const total = upA + upB;
    const ancMember = memberMap.get(ancId)!;
    const malePriority = ancMember.gender !== 'female' ? 0 : 1;
    if (
      !best ||
      total < best.total ||
      (total === best.total && malePriority < best.malePriority)
    ) {
      best = {
        lcaId: ancId,
        lca: ancMember,
        upA,
        upB,
        total,
        malePriority,
        pathA: entryA.path,
        pathB: entryB.path,
      };
    }
  }
  return best;
}

function buildBloodPathSteps(
  pathA: string[],
  pathB: string[],
  memberMap: Map<string, Member>
): KinshipPathStep[] {
  const fullIds = [...pathA, ...pathB.slice(0, -1).reverse()];
  return fullIds.map((id, i) => {
    const curr = memberMap.get(id)!;
    let edgeToNext = '';
    if (i < fullIds.length - 1) {
      const next = memberMap.get(fullIds[i + 1])!;
      if (curr.fatherId === next.id) edgeToNext = 'Cha là';
      else if (curr.motherId === next.id) edgeToNext = 'Mẹ là';
      else if (next.fatherId === curr.id || next.motherId === curr.id) edgeToNext = 'Sinh ra';
      else edgeToNext = 'Liên kết';
    }
    return { member: curr, edgeToNext };
  });
}

function getDirectParentTitles(child: Member, parent: Member): {
  childCallsParent: string;
  parentCallsChild: string;
  note: string;
} {
  const isFather = child.fatherId === parent.id;
  const isFemale = parent.gender === 'female';
  const childIsFemale = child.gender === 'female';
  const relCode = isFather ? child.fatherRelation : child.motherRelation;

  if (relCode === 'nuoi') {
    return {
      childCallsParent: isFemale ? 'Mẹ nuôi' : 'Cha nuôi',
      parentCallsChild: 'Con nuôi',
      note: 'Quan hệ cha/mẹ nuôi – con nuôi.',
    };
  }
  if (relCode === 'ke') {
    return {
      childCallsParent: isFemale ? 'Mẹ kế' : 'Cha dượng',
      parentCallsChild: 'Con riêng (con kế)',
      note: 'Quan hệ cha dượng / mẹ kế – con kế.',
    };
  }
  if (relCode === 'rieng') {
    return {
      childCallsParent: isFemale ? 'Mẹ' : 'Cha (Bố)',
      parentCallsChild: childIsFemale ? 'Con gái riêng' : 'Con trai riêng',
      note: 'Quan hệ cha/mẹ – con riêng.',
    };
  }
  return {
    childCallsParent: isFemale ? 'Mẹ' : 'Cha (Bố)',
    parentCallsChild: childIsFemale ? 'Con gái' : 'Con trai',
    note: 'Quan hệ cha/mẹ – con ruột.',
  };
}

function getUncleAuntTitle(
  uncleAunt: Member,
  parent: Member,
  isPaternal: boolean,
  isCousin: boolean
): string {
  const cmp = compareBirthSeniority(uncleAunt, parent);
  const isFemale = uncleAunt.gender === 'female';
  const suf = isCousin ? ' họ' : '';

  if (isPaternal) {
    if (isFemale) return isCousin ? 'Cô họ (O họ)' : 'Cô (O)';
    if (cmp > 0) return `Bác trai${suf}`;
    if (cmp < 0) return `Chú${suf}`;
    return `Bác trai / Chú${suf}`;
  }

  // Bên ngoại: chuẩn phổ thông + chú thích Nghệ An (anh/chị của mẹ gọi là Bác)
  if (isFemale) {
    if (cmp > 0) return isCousin ? 'Dì họ (Bác gái họ)' : 'Dì (Bác gái)';
    if (cmp < 0) return `Dì${suf}`;
    return isCousin ? 'Dì họ (Bác gái / Dì)' : 'Dì (Bác gái / Dì)';
  }
  if (cmp > 0) return isCousin ? 'Cậu họ (Bác họ)' : 'Cậu (Bác)';
  if (cmp < 0) return `Cậu${suf}`;
  return isCousin ? 'Cậu họ (Bác / Cậu)' : 'Cậu (Bác / Cậu)';
}

function getGrandUncleAuntTitle(grandUncle: Member, grandParent: Member): string {
  const cmp = compareBirthSeniority(grandUncle, grandParent);
  const isFemale = grandUncle.gender === 'female';
  const gpIsMale = grandParent.gender !== 'female';

  if (gpIsMale) {
    if (isFemale) return 'Bà cô (Bà O)';
    if (cmp > 0) return 'Ông bác';
    if (cmp < 0) return 'Ông chú';
    return 'Ông bác / Ông chú';
  }
  if (isFemale) {
    if (cmp > 0) return 'Bà dì (Bà bác)';
    return 'Bà dì';
  }
  if (cmp > 0) return 'Ông cậu (Ông bác)';
  return 'Ông cậu';
}

function formatBloodRelation(
  A: Member,
  B: Member,
  blood: BloodLCA,
  memberMap: Map<string, Member>,
  lineageMap?: Record<string, LineageInfo>
): KinshipResult {
  const upA = blood.upA;
  const upB = blood.upB;
  const lca = blood.lca;
  const pathA = blood.pathA;
  const pathB = blood.pathB;

  let aCallsB = '';
  let bCallsA = '';
  let explanation = '';
  let missingYearMembers: Member[] = [];
  let relationType: KinshipResult['relationType'] = 'collateral';

  const sideOf = (path: string[]): 'nội' | 'ngoại' | '' => {
    if (path.length < 2) return '';
    const child = memberMap.get(path[0]);
    if (!child) return '';
    return child.fatherId === path[1] ? 'nội' : child.motherId === path[1] ? 'ngoại' : '';
  };

  const isThuyTo = (target: Member): boolean => {
    if (!target || target.fatherId) return false;
    const lin = lineageMap?.[target.id];
    if (lin) return Number(lin.doi) === 1;
    return target.generation === 1 && !target.fatherId && !target.motherId;
  };

  const ancestorRankNote = (up: number, target: Member): string => {
    const base =
      up === 2
        ? 'bậc Tổ'
        : up === 3
          ? 'bậc Tằng tổ'
          : up === 4
            ? 'bậc Cao tổ / Ông sơ'
            : up === 5
              ? 'bậc Cao cao tổ'
              : 'bậc Tiên tổ';
    return isThuyTo(target) ? `Thủy tổ khởi lập dòng họ · ${base}` : base;
  };

  const directAncestorTitle = (up: number, target: Member, side: string): string => {
    const isF = target.gender === 'female';
    const rootFlag = isThuyTo(target);
    if (up === 2) return (isF ? 'Bà' : 'Ông') + (side ? ` ${side}` : '');
    if (up === 3) {
      return (isF ? 'Cụ bà' : 'Cụ ông') + (side ? ` ${side}` : '') + (isF ? ' (Bà cố)' : ' (Ông cố)');
    }
    if (up === 4) {
      if (rootFlag) return isF ? 'Kỵ bà (Thủy tổ)' : 'Kỵ ông (Thủy tổ)';
      return isF ? 'Kỵ bà (Cao tổ)' : 'Kỵ ông (Cao tổ)';
    }
    if (up === 5) {
      if (rootFlag) return isF ? 'Cụ bà Thủy tổ (Cao cao tổ)' : 'Cụ ông Thủy tổ (Cao cao tổ)';
      return isF ? 'Cụ bà Cao cao tổ' : 'Cụ ông Cao cao tổ';
    }
    if (rootFlag) {
      return `${isF ? 'Cụ bà Thủy tổ' : 'Cụ Thủy tổ'} (cách ${up} đời)`;
    }
    return `${isF ? 'Cụ bà Tiên tổ' : 'Cụ Tiên tổ'} (cách ${up} đời)`;
  };

  const directDescTitle = (down: number, side: string): string => {
    if (down === 2) return `Cháu${side ? ` ${side}` : ''}`;
    if (down === 3) return 'Chắt';
    if (down === 4) return 'Chút (Chít)';
    return `Hậu duệ (cách ${down} đời)`;
  };

  if (upA === 1 && upB === 0) {
    relationType = 'direct';
    const d = getDirectParentTitles(A, B);
    aCallsB = d.childCallsParent;
    bCallsA = d.parentCallsChild;
    explanation = d.note;
  } else if (upB === 1 && upA === 0) {
    relationType = 'direct';
    const d = getDirectParentTitles(B, A);
    aCallsB = d.parentCallsChild;
    bCallsA = d.childCallsParent;
    explanation = d.note;
  } else if (upA > 1 && upB === 0) {
    relationType = 'direct';
    const side = sideOf(pathA);
    aCallsB = directAncestorTitle(upA, B, side);
    bCallsA = directDescTitle(upA, side);
    explanation = `Quan hệ trực hệ ${side ? `bên ${side} ` : ''}cách ${upA} đời (${ancestorRankNote(upA, B)}).`;
  } else if (upB > 1 && upA === 0) {
    relationType = 'direct';
    const side = sideOf(pathB);
    aCallsB = directDescTitle(upB, side);
    bCallsA = directAncestorTitle(upB, A, side);
    explanation = `Quan hệ trực hệ ${side ? `bên ${side} ` : ''}cách ${upB} đời (${ancestorRankNote(upB, A)}).`;
  } else if (upA === 1 && upB === 1) {
    const sameFather = Boolean(A.fatherId && B.fatherId && A.fatherId === B.fatherId);
    const sameMother = Boolean(A.motherId && B.motherId && A.motherId === B.motherId);
    const diffMotherKnown = sameFather && Boolean(A.motherId && B.motherId && A.motherId !== B.motherId);
    const diffFatherKnown = sameMother && Boolean(A.fatherId && B.fatherId && A.fatherId !== B.fatherId);

    let suffix = 'ruột';
    let noteDetail = 'Anh/chị/em ruột';
    if (diffMotherKnown) {
      suffix = '(cùng cha khác mẹ)';
      noteDetail = `Cùng cha (${lca.fullName}) khác mẹ`;
    } else if (diffFatherKnown) {
      suffix = '(cùng mẹ khác cha)';
      noteDetail = `Cùng mẹ (${lca.fullName}) khác cha`;
    }

    const cmp = compareBirthSeniority(B, A);
    if (cmp > 0) {
      aCallsB = `${B.gender === 'female' ? 'Chị ' : 'Anh '}${suffix}`;
      bCallsA = `${A.gender === 'female' ? 'Em gái ' : 'Em trai '}${suffix}`;
    } else if (cmp < 0) {
      aCallsB = `${B.gender === 'female' ? 'Em gái ' : 'Em trai '}${suffix}`;
      bCallsA = `${A.gender === 'female' ? 'Chị ' : 'Anh '}${suffix}`;
    } else {
      aCallsB = `${B.gender === 'female' ? 'Chị / Em gái ' : 'Anh / Em trai '}${suffix}`;
      bCallsA = `${A.gender === 'female' ? 'Chị / Em gái ' : 'Anh / Em trai '}${suffix}`;
    }
    explanation =
      noteDetail +
      (cmp === 0 ? ' (chưa đủ năm sinh để phân định lớn/nhỏ).' : ` (chung ${lca.fullName}).`);
    if (cmp === 0) {
      missingYearMembers = [A, B].filter((x) => getMemberBirthYear(x) === null);
    }
  } else if (upA === 2 && upB === 1) {
    const pA = memberMap.get(pathA[1])!;
    const isPaternal = A.fatherId === pA.id;
    aCallsB = getUncleAuntTitle(B, pA, isPaternal, false);
    bCallsA = 'Cháu ruột';
    explanation = `${B.fullName} là anh/chị/em của ${isPaternal ? 'Cha' : 'Mẹ'} (${pA.fullName}).`;
    if (compareBirthSeniority(B, pA) === 0 && !(isPaternal && B.gender === 'female')) {
      missingYearMembers = [B, pA].filter((x) => getMemberBirthYear(x) === null);
    }
  } else if (upA === 1 && upB === 2) {
    const pB = memberMap.get(pathB[1])!;
    const isPaternal = B.fatherId === pB.id;
    aCallsB = 'Cháu ruột';
    bCallsA = getUncleAuntTitle(A, pB, isPaternal, false);
    explanation = `${A.fullName} là anh/chị/em của ${isPaternal ? 'Cha' : 'Mẹ'} (${pB.fullName}).`;
    if (compareBirthSeniority(A, pB) === 0 && !(isPaternal && A.gender === 'female')) {
      missingYearMembers = [A, pB].filter((x) => getMemberBirthYear(x) === null);
    }
  } else if (upA === 3 && upB === 1) {
    const gpA = memberMap.get(pathA[2])!;
    aCallsB = getGrandUncleAuntTitle(B, gpA);
    bCallsA = 'Cháu (cách 2 đời)';
    explanation = `${B.fullName} là anh/chị/em của Ông/Bà (${gpA.fullName}).`;
  } else if (upA === 1 && upB === 3) {
    const gpB = memberMap.get(pathB[2])!;
    aCallsB = 'Cháu (cách 2 đời)';
    bCallsA = getGrandUncleAuntTitle(A, gpB);
    explanation = `${A.fullName} là anh/chị/em của Ông/Bà (${gpB.fullName}).`;
  } else if (upA === upB) {
    // Cùng thế hệ: vai vế tính theo CHI / NHÁNH (tổ nhánh trực tiếp dưới LCA), không theo tuổi thật của A & B
    const branchA = memberMap.get(pathA[upA - 1])!;
    const branchB = memberMap.get(pathB[upB - 1])!;
    const cmpBranch = compareBirthSeniority(branchB, branchA);
    const pA = memberMap.get(pathA[1])!;
    const pB = memberMap.get(pathB[1])!;
    const cousinKind =
      upA === 2
        ? A.fatherId === pA.id && B.fatherId === pB.id
          ? 'con chú con bác'
          : 'con cô con cậu / con dì'
        : `đời họ cách ${upA} đời`;

    if (cmpBranch > 0) {
      aCallsB = B.gender === 'female' ? 'Chị họ' : 'Anh họ';
      bCallsA = A.gender === 'female' ? 'Em gái họ' : 'Em trai họ';
    } else if (cmpBranch < 0) {
      aCallsB = B.gender === 'female' ? 'Em gái họ' : 'Em trai họ';
      bCallsA = A.gender === 'female' ? 'Chị họ' : 'Anh họ';
    } else {
      aCallsB = B.gender === 'female' ? 'Chị / Em gái họ' : 'Anh / Em trai họ';
      bCallsA = A.gender === 'female' ? 'Chị / Em gái họ' : 'Anh / Em trai họ';
    }

    explanation =
      `Cùng thế hệ (${cousinKind}), chung tổ tiên ${lca.fullName}. ` +
      (cmpBranch !== 0
        ? `Vai vế tính theo chi/nhánh của ${branchA.fullName} và ${branchB.fullName}.`
        : 'Chưa đủ năm sinh hai nhánh để phân định vai anh/em.');
    if (cmpBranch === 0) {
      missingYearMembers = [branchA, branchB].filter((x) => getMemberBirthYear(x) === null);
    }
  } else {
    const diff = upA - upB;
    const branchA = memberMap.get(pathA[upA - 1])!;
    const branchB = memberMap.get(pathB[upB - 1])!;

    if (diff === 1) {
      const pA = memberMap.get(pathA[1])!;
      const isPaternal = A.fatherId === pA.id;
      const cmpBr = compareBirthSeniority(branchB, branchA);
      if (B.gender === 'female') {
        aCallsB = isPaternal
          ? 'Cô họ (O họ)'
          : cmpBr > 0
            ? 'Dì họ (Bác gái họ)'
            : 'Dì họ';
      } else {
        aCallsB = isPaternal
          ? cmpBr > 0
            ? 'Bác trai họ'
            : cmpBr < 0
              ? 'Chú họ'
              : 'Bác / Chú họ'
          : cmpBr > 0
            ? 'Cậu họ (Bác họ)'
            : 'Cậu họ';
      }
      bCallsA = 'Cháu họ';
    } else if (diff === -1) {
      const pB = memberMap.get(pathB[1])!;
      const isPaternal = B.fatherId === pB.id;
      const cmpBr = compareBirthSeniority(branchA, branchB);
      aCallsB = 'Cháu họ';
      if (A.gender === 'female') {
        bCallsA = isPaternal
          ? 'Cô họ (O họ)'
          : cmpBr > 0
            ? 'Dì họ (Bác gái họ)'
            : 'Dì họ';
      } else {
        bCallsA = isPaternal
          ? cmpBr > 0
            ? 'Bác trai họ'
            : cmpBr < 0
              ? 'Chú họ'
              : 'Bác / Chú họ'
          : cmpBr > 0
            ? 'Cậu họ (Bác họ)'
            : 'Cậu họ';
      }
    } else if (diff > 1) {
      aCallsB =
        diff === 2
          ? B.gender === 'female'
            ? 'Bà họ'
            : 'Ông họ'
          : diff === 3
            ? B.gender === 'female'
              ? 'Cụ bà họ (Bà cố họ)'
              : 'Cụ ông họ (Ông cố họ)'
            : `${B.gender === 'female' ? 'Tổ bà họ' : 'Tổ ông họ'} (cách ${diff} đời)`;
      bCallsA = diff === 3 ? 'Chắt họ' : `Cháu họ (cách ${diff} đời)`;
    } else {
      const absDiff = Math.abs(diff);
      aCallsB = absDiff === 3 ? 'Chắt họ' : `Cháu họ (cách ${absDiff} đời)`;
      bCallsA =
        absDiff === 2
          ? A.gender === 'female'
            ? 'Bà họ'
            : 'Ông họ'
          : absDiff === 3
            ? A.gender === 'female'
              ? 'Cụ bà họ (Bà cố họ)'
              : 'Cụ ông họ (Ông cố họ)'
            : `${A.gender === 'female' ? 'Tổ bà họ' : 'Tổ ông họ'} (cách ${absDiff} đời)`;
    }
    explanation = `Quan hệ họ hàng chung tổ tiên ${lca.fullName} (chênh nhau ${Math.abs(diff)} đời).`;
  }

  return {
    connected: true,
    personA: A,
    personB: B,
    aCallsB,
    bCallsA,
    relationType,
    summary: explanation,
    stepSummary: `${upA + upB} bước · Chung tổ tiên: ${lca.fullName}`,
    commonAncestor: lca,
    generationDiff: upA - upB,
    pathFromA: pathA.map((id) => memberMap.get(id)!),
    pathFromB: pathB.map((id) => memberMap.get(id)!),
    pathSteps: buildBloodPathSteps(pathA, pathB, memberMap),
    missingYearMembers,
  };
}

function formatSpouseCallingBlood(bloodTitle: string, spouseGender: Member['gender']): string {
  const side = spouseGender === 'female' ? 'vợ' : 'chồng';
  const t = bloodTitle.trim();
  if (!t) return `Họ hàng bên ${side}`;

  if (t === 'Cha (Bố)') return `Bố ${side}`;
  if (t === 'Mẹ') return `Mẹ ${side}`;
  if (t === 'Cha nuôi' || t === 'Mẹ nuôi') return `${t} ${side}`;
  if (t === 'Cha dượng' || t === 'Mẹ kế') return `${t} của ${side}`;

  if (/^(Ông|Bà|Cụ ông|Cụ bà)\s+(nội|ngoại)/.test(t)) {
    return t.replace(/(nội|ngoại)/, `$1 ${side}`);
  }
  if (/^(Anh|Chị|Em trai|Em gái|Anh \/ Em trai|Chị \/ Em gái)\s+ruột$/.test(t)) {
    return t.replace(/\s+ruột$/, ` ${side}`);
  }
  if (
    /^(Bác trai|Chú|Bác trai \/ Chú|Cô \(O\)|Cậu \(Bác\)|Cậu|Dì \(Bác gái\)|Dì|Ông bác|Ông chú|Bà cô \(Bà O\)|Ông cậu|Bà dì)/.test(
      t
    )
  ) {
    return `${t} ${side}`;
  }
  return `${t} (bên ${side})`;
}

function formatInLawBIsSpouse(
  A: Member,
  B: Member,
  bridgeSpouse: Member,
  marriage: Marriage,
  blood: BloodLCA,
  memberMap: Map<string, Member>,
  lineageMap?: Record<string, LineageInfo>
): KinshipResult {
  const base = formatBloodRelation(A, bridgeSpouse, blood, memberMap, lineageMap);
  const upA = blood.upA;
  const upB = blood.upB;
  const side = bridgeSpouse.gender === 'female' ? 'vợ' : 'chồng';
  const isBFemale = B.gender === 'female';

  let aCallsB = '';
  let bCallsA = '';

  if (upA === 0 && upB === 1) {
    aCallsB = isBFemale ? 'Con dâu' : 'Con rể';
    bCallsA = formatSpouseCallingBlood(base.bCallsA, bridgeSpouse.gender);
  } else if (upA === 0 && upB === 2) {
    aCallsB = isBFemale ? 'Cháu dâu' : 'Cháu rể';
    bCallsA = formatSpouseCallingBlood(base.bCallsA, bridgeSpouse.gender);
  } else if (upA === 0 && upB === 3) {
    aCallsB = isBFemale ? 'Chắt dâu' : 'Chắt rể';
    bCallsA = formatSpouseCallingBlood(base.bCallsA, bridgeSpouse.gender);
  } else if (upA === 1 && upB === 0) {
    aCallsB = isBFemale ? 'Mẹ kế' : 'Cha dượng';
    bCallsA = `${A.gender === 'female' ? 'Con gái riêng' : 'Con trai riêng'} (của ${side})`;
  } else if (upA === 1 && upB === 1) {
    const cmp = compareBirthSeniority(bridgeSpouse, A);
    if (cmp > 0) {
      aCallsB = isBFemale ? 'Chị dâu' : 'Anh rể';
      bCallsA = `${A.gender === 'female' ? 'Em gái ' : 'Em trai '}${side}`;
    } else if (cmp < 0) {
      aCallsB = isBFemale ? 'Em dâu' : 'Em rể';
      bCallsA = `${A.gender === 'female' ? 'Chị ' : 'Anh '}${side}`;
    } else {
      aCallsB = isBFemale ? 'Chị / Em dâu' : 'Anh / Em rể';
      bCallsA = `Anh / Chị / Em ${side}`;
    }
  } else if (upA === 2 && upB === 1) {
    const pA = memberMap.get(blood.pathA[1])!;
    const isPaternal = A.fatherId === pA.id;
    const cmp = compareBirthSeniority(bridgeSpouse, pA);

    if (isPaternal) {
      if (bridgeSpouse.gender === 'female') {
        aCallsB = 'Dượng (chồng O)';
      } else {
        aCallsB = cmp > 0 ? 'Bác gái' : cmp < 0 ? 'Thím' : 'Bác gái / Thím';
      }
    } else {
      if (bridgeSpouse.gender === 'female') {
        aCallsB = cmp > 0 ? 'Dượng (Bác)' : 'Dượng';
      } else {
        aCallsB = cmp > 0 ? 'Mợ (Bác gái)' : 'Mợ';
      }
    }
    bCallsA = `Cháu (bên ${side})`;
  } else if (upA === 1 && upB === 2) {
    aCallsB = isBFemale ? 'Cháu dâu' : 'Cháu rể';
    bCallsA = formatSpouseCallingBlood(base.bCallsA, bridgeSpouse.gender);
  } else if (upA === 3 && upB === 1) {
    const gpA = memberMap.get(blood.pathA[2])!;
    const gpIsMale = gpA.gender !== 'female';
    const cmp = compareBirthSeniority(bridgeSpouse, gpA);
    if (bridgeSpouse.gender === 'female') {
      aCallsB = 'Ông dượng';
    } else if (gpIsMale) {
      aCallsB = cmp > 0 ? 'Bà bác' : cmp < 0 ? 'Bà thím' : 'Bà bác / Bà thím';
    } else {
      aCallsB = 'Bà mợ';
    }
    bCallsA = `Cháu (cách 2 đời, bên ${side})`;
  } else if (upA === upB && upA >= 2) {
    const branchA = memberMap.get(blood.pathA[upA - 1])!;
    const branchB = memberMap.get(blood.pathB[upB - 1])!;
    const cmpBr = compareBirthSeniority(branchB, branchA);
    if (cmpBr > 0) {
      aCallsB = isBFemale ? 'Chị dâu họ' : 'Anh rể họ';
      bCallsA = `Em họ ${side}`;
    } else if (cmpBr < 0) {
      aCallsB = isBFemale ? 'Em dâu họ' : 'Em rể họ';
      bCallsA = `${A.gender === 'female' ? 'Chị họ ' : 'Anh họ '}${side}`;
    } else {
      aCallsB = isBFemale ? 'Chị / Em dâu họ' : 'Anh / Em rể họ';
      bCallsA = `Anh / Chị / Em họ ${side}`;
    }
  } else {
    const diff = upA - upB;
    if (diff === 1) {
      const pA = memberMap.get(blood.pathA[1])!;
      const isPaternal = A.fatherId === pA.id;
      const cmpBr = compareBirthSeniority(
        memberMap.get(blood.pathB[upB - 1]),
        memberMap.get(blood.pathA[upA - 1])
      );
      if (bridgeSpouse.gender === 'female') {
        aCallsB = isPaternal
          ? 'Dượng họ (chồng O họ)'
          : cmpBr > 0
            ? 'Dượng họ (Bác họ)'
            : 'Dượng họ';
      } else if (isPaternal) {
        aCallsB = cmpBr > 0 ? 'Bác gái họ' : cmpBr < 0 ? 'Thím họ' : 'Bác gái / Thím họ';
      } else {
        aCallsB = cmpBr > 0 ? 'Mợ họ (Bác gái họ)' : 'Mợ họ';
      }
      bCallsA = `Cháu họ (bên ${side})`;
    } else if (diff < 0) {
      const absDiff = Math.abs(diff);
      aCallsB = (absDiff >= 3 ? 'Chắt' : 'Cháu') + (isBFemale ? ' dâu họ' : ' rể họ');
      bCallsA = formatSpouseCallingBlood(base.bCallsA, bridgeSpouse.gender);
    } else {
      aCallsB = `${isBFemale ? 'Vợ của ' : 'Chồng của '}${base.aCallsB}`;
      bCallsA = formatSpouseCallingBlood(base.bCallsA, bridgeSpouse.gender);
    }
  }

  const marLabel = formatMarriageStatusText(marriage.status);
  const steps = base.pathSteps.map((st) => ({ ...st }));
  steps[steps.length - 1].edgeToNext = marLabel;
  steps.push({ member: B, edgeToNext: '' });

  return {
    connected: true,
    personA: A,
    personB: B,
    aCallsB,
    bCallsA,
    relationType: 'inlaw',
    summary: `Quan hệ thông qua hôn nhân của ${bridgeSpouse.fullName} (${marLabel}).`,
    stepSummary: `${steps.length - 1} bước (Qua hôn nhân)`,
    commonAncestor: base.commonAncestor,
    generationDiff: upA - upB,
    pathFromA: base.pathFromA,
    pathFromB: [B, ...base.pathFromB],
    pathSteps: steps,
    missingYearMembers: base.missingYearMembers,
  };
}

function formatTwoMarriageRelation(
  A: Member,
  B: Member,
  sA: Member,
  marA: Marriage,
  sB: Member,
  marB: Marriage,
  blood: BloodLCA,
  memberMap: Map<string, Member>
): KinshipResult {
  const upA = blood.upA;
  const upB = blood.upB;
  const sideA = sA.gender === 'female' ? 'vợ' : 'chồng';
  const sideB = sB.gender === 'female' ? 'vợ' : 'chồng';

  let aCallsB = '';
  let bCallsA = '';
  let explanation = '';

  if (upA === 1 && upB === 1) {
    const cmp = compareBirthSeniority(sB, sA);
    const bothBrothers = sA.gender !== 'female' && sB.gender !== 'female';
    const bothSisters = sA.gender === 'female' && sB.gender === 'female';

    if (bothBrothers) {
      if (cmp > 0) {
        aCallsB = 'Chị dâu (chị em dâu)';
        bCallsA = 'Em dâu (chị em dâu)';
      } else if (cmp < 0) {
        aCallsB = 'Em dâu (chị em dâu)';
        bCallsA = 'Chị dâu (chị em dâu)';
      } else {
        aCallsB = 'Chị / Em dâu (bạn dâu)';
        bCallsA = 'Chị / Em dâu (bạn dâu)';
      }
      explanation = `Chị em dâu (vợ của hai anh em ${sA.fullName} và ${sB.fullName}, vai vế tính theo thứ bậc của hai người chồng).`;
    } else if (bothSisters) {
      if (cmp > 0) {
        aCallsB = 'Anh cột chèo (Đồng hao)';
        bCallsA = 'Em cột chèo (Đồng hao)';
      } else if (cmp < 0) {
        aCallsB = 'Em cột chèo (Đồng hao)';
        bCallsA = 'Anh cột chèo (Đồng hao)';
      } else {
        aCallsB = 'Anh / Em cột chèo (Đồng hao)';
        bCallsA = 'Anh / Em cột chèo (Đồng hao)';
      }
      explanation = `Anh em cột chèo / Đồng hao (chồng của hai chị em ${sA.fullName} và ${sB.fullName}, vai vế tính theo thứ bậc của hai người vợ).`;
    } else {
      if (cmp > 0) {
        aCallsB = `${B.gender === 'female' ? 'Chị dâu' : 'Anh rể'} (bên ${sideA})`;
        bCallsA = `${A.gender === 'female' ? 'Em dâu' : 'Em rể'} (bên ${sideB})`;
      } else if (cmp < 0) {
        aCallsB = `${B.gender === 'female' ? 'Em dâu' : 'Em rể'} (bên ${sideA})`;
        bCallsA = `${A.gender === 'female' ? 'Chị dâu' : 'Anh rể'} (bên ${sideB})`;
      } else {
        aCallsB = `${B.gender === 'female' ? 'Chị / Em dâu' : 'Anh / Em rể'} (bên ${sideA})`;
        bCallsA = `${A.gender === 'female' ? 'Chị / Em dâu' : 'Anh / Em rể'} (bên ${sideB})`;
      }
      explanation = `Hôn phối của hai anh/chị/em ${sA.fullName} và ${sB.fullName}.`;
    }
  } else if (upA === 0 && upB === 1) {
    aCallsB = `${B.gender === 'female' ? 'Con dâu' : 'Con rể'} (của con riêng)`;
    bCallsA = `${A.gender === 'female' ? 'Mẹ kế' : 'Cha dượng'} của ${sideB}`;
    explanation = `${A.fullName} là hôn phối của ${sA.fullName} (cha/mẹ của ${sB.fullName}).`;
  } else if (upA === 1 && upB === 0) {
    aCallsB = `${B.gender === 'female' ? 'Mẹ kế' : 'Cha dượng'} của ${sideA}`;
    bCallsA = `${A.gender === 'female' ? 'Con dâu' : 'Con rể'} (của con riêng)`;
    explanation = `${B.fullName} là hôn phối của ${sB.fullName} (cha/mẹ của ${sA.fullName}).`;
  } else if (upA === upB && upA >= 2) {
    const branchA = memberMap.get(blood.pathA[upA - 1])!;
    const branchB = memberMap.get(blood.pathB[upB - 1])!;
    const cmpBr = compareBirthSeniority(branchB, branchA);
    const bothMaleSp = sA.gender !== 'female' && sB.gender !== 'female';
    const bothFemaleSp = sA.gender === 'female' && sB.gender === 'female';

    if (bothMaleSp) {
      aCallsB = cmpBr > 0 ? 'Chị dâu họ' : cmpBr < 0 ? 'Em dâu họ' : 'Chị / Em dâu họ';
      bCallsA = cmpBr > 0 ? 'Em dâu họ' : cmpBr < 0 ? 'Chị dâu họ' : 'Chị / Em dâu họ';
    } else if (bothFemaleSp) {
      aCallsB = cmpBr > 0 ? 'Anh cột chèo họ' : cmpBr < 0 ? 'Em cột chèo họ' : 'Anh / Em cột chèo họ';
      bCallsA = cmpBr > 0 ? 'Em cột chèo họ' : cmpBr < 0 ? 'Anh cột chèo họ' : 'Anh / Em cột chèo họ';
    } else {
      aCallsB =
        cmpBr > 0
          ? B.gender === 'female'
            ? 'Chị dâu họ'
            : 'Anh rể họ'
          : cmpBr < 0
            ? B.gender === 'female'
              ? 'Em dâu họ'
              : 'Em rể họ'
            : 'Họ hàng cùng thế hệ';
      bCallsA =
        cmpBr > 0
          ? A.gender === 'female'
            ? 'Em dâu họ'
            : 'Em rể họ'
          : cmpBr < 0
            ? A.gender === 'female'
              ? 'Chị dâu họ'
              : 'Anh rể họ'
            : 'Họ hàng cùng thế hệ';
    }
    explanation = `Cùng thế hệ thông qua hai anh/chị/em họ ${sA.fullName} và ${sB.fullName}.`;
  } else {
    const diff = upA - upB;
    if (diff > 0) {
      aCallsB =
        diff === 1
          ? `${B.gender === 'female' ? 'Bác gái / Thím / Mợ' : 'Dượng / Bác / Chú'} (bên ${sideA})`
          : `${B.gender === 'female' ? 'Bà' : 'Ông'} (bậc trên, bên ${sideA})`;
      bCallsA = `${A.gender === 'female' ? 'Cháu dâu' : 'Cháu rể'} (bên ${sideB})`;
    } else {
      const absDiff = Math.abs(diff);
      aCallsB = `${B.gender === 'female' ? 'Cháu dâu' : 'Cháu rể'} (bên ${sideA})`;
      bCallsA =
        absDiff === 1
          ? `${A.gender === 'female' ? 'Bác gái / Thím / Mợ' : 'Dượng / Bác / Chú'} (bên ${sideB})`
          : `${A.gender === 'female' ? 'Bà' : 'Ông'} (bậc trên, bên ${sideB})`;
    }
    explanation = `Quan hệ họ hàng qua hai cuộc hôn nhân (${sA.fullName} và ${sB.fullName}).`;
  }

  const midSteps = buildBloodPathSteps(blood.pathA, blood.pathB, memberMap);
  const fullSteps: KinshipPathStep[] = [
    { member: A, edgeToNext: formatMarriageStatusText(marA.status) },
    ...midSteps,
  ];
  fullSteps[fullSteps.length - 1].edgeToNext = formatMarriageStatusText(marB.status);
  fullSteps.push({ member: B, edgeToNext: '' });

  return {
    connected: true,
    personA: A,
    personB: B,
    aCallsB,
    bCallsA,
    relationType: 'inlaw',
    summary: explanation,
    stepSummary: `${fullSteps.length - 1} bước (Qua 2 hôn nhân)`,
    commonAncestor: blood.lca,
    generationDiff: upA - upB,
    pathFromA: [A, ...blood.pathA.map((id) => memberMap.get(id)!)],
    pathFromB: [B, ...blood.pathB.map((id) => memberMap.get(id)!)],
    pathSteps: fullSteps,
    missingYearMembers: [],
  };
}

interface FallbackEdge {
  to: string;
  type: 'father' | 'mother' | 'child' | 'spouse';
  label: string;
}

function findShortestGraphFallback(
  idA: string,
  idB: string,
  members: Member[],
  marriages: Marriage[],
  memberMap: Map<string, Member>
): { nodes: Member[]; edges: FallbackEdge[] } | null {
  const adj = new Map<string, FallbackEdge[]>();
  const addEdge = (from: string, to: string, type: FallbackEdge['type'], label: string) => {
    if (!from || !to || from === to || !memberMap.has(from) || !memberMap.has(to)) return;
    const list = adj.get(from) ?? [];
    if (!list.some((x) => x.to === to && x.type === type)) {
      list.push({ to, type, label });
      adj.set(from, list);
    }
  };

  for (const m of members) {
    if (m.fatherId && memberMap.has(m.fatherId)) {
      addEdge(m.id, m.fatherId, 'father', 'Cha là');
      addEdge(m.fatherId, m.id, 'child', 'Sinh ra');
    }
    if (m.motherId && memberMap.has(m.motherId)) {
      addEdge(m.id, m.motherId, 'mother', 'Mẹ là');
      addEdge(m.motherId, m.id, 'child', 'Sinh ra');
    }
    for (const sid of m.spouseIds ?? []) {
      if (memberMap.has(sid)) {
        addEdge(m.id, sid, 'spouse', 'Kết hôn');
        addEdge(sid, m.id, 'spouse', 'Kết hôn');
      }
    }
  }
  for (const h of marriages) {
    if (memberMap.has(h.husbandId) && memberMap.has(h.wifeId)) {
      const lbl = formatMarriageStatusText(h.status);
      addEdge(h.husbandId, h.wifeId, 'spouse', lbl);
      addEdge(h.wifeId, h.husbandId, 'spouse', lbl);
    }
  }

  const visited = new Set<string>([idA]);
  const queue: Array<{ id: string; nodes: Member[]; edges: FallbackEdge[] }> = [
    { id: idA, nodes: [memberMap.get(idA)!], edges: [] },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.edges.length >= 24) continue;
    for (const e of adj.get(cur.id) ?? []) {
      if (visited.has(e.to)) continue;
      const nextNodes = [...cur.nodes, memberMap.get(e.to)!];
      const nextEdges = [...cur.edges, e];
      if (e.to === idB) {
        return { nodes: nextNodes, edges: nextEdges };
      }
      visited.add(e.to);
      queue.push({ id: e.to, nodes: nextNodes, edges: nextEdges });
    }
  }
  return null;
}

/**
 * 7-Tier Vietnamese + Nghệ An Kinship Analyzer (exact 1:1 port of V6.2.0 `kinship.js`):
 * 1. Self -> 2. Direct Marriage -> 3. Blood LCA (7 ancestor tiers) -> 4. Symmetric 1-step In-Law
 * -> 5. Thông gia (Sui gia) -> 6. 2-step In-Law (Chị em dâu / Anh em cột chèo) -> 7. 24-step BFS fallback.
 */
export function analyzeKinshipV6(
  personAId: string,
  personBId: string,
  members: Member[],
  marriages: Marriage[] = [],
  lineageMap?: Record<string, LineageInfo>
): KinshipResult | null {
  const active = members.filter((m) => !m.isDeleted);
  const memberMap = new Map<string, Member>(active.map((m) => [m.id, m]));
  const A = memberMap.get(personAId);
  const B = memberMap.get(personBId);
  if (!A || !B) return null;

  // Tier 1: Self
  if (A.id === B.id) {
    return {
      connected: true,
      personA: A,
      personB: B,
      aCallsB: 'Chính mình',
      bCallsA: 'Chính mình',
      relationType: 'same',
      summary: 'Hai lựa chọn cùng là một thành viên.',
      stepSummary: '0 bước',
      generationDiff: 0,
      pathFromA: [A],
      pathFromB: [B],
      pathSteps: [{ member: A, edgeToNext: '' }],
      missingYearMembers: [],
    };
  }

  // Tier 2: Direct marriage
  const spousesA = getOrderedMarriagesForMember(A.id, marriages, memberMap);
  const directMarriageEntry = spousesA.find((item) => item.member.id === B.id);
  if (directMarriageEntry) {
    const mar = directMarriageEntry.marriage;
    const isDivorced = mar.status === 'divorced';
    const statusLbl = formatMarriageStatusText(mar.status);
    return {
      connected: true,
      personA: A,
      personB: B,
      aCallsB: B.gender === 'female' ? (isDivorced ? 'Vợ cũ' : 'Vợ') : isDivorced ? 'Chồng cũ' : 'Chồng',
      bCallsA: A.gender === 'female' ? (isDivorced ? 'Vợ cũ' : 'Vợ') : isDivorced ? 'Chồng cũ' : 'Chồng',
      relationType: 'spouse',
      summary: `Quan hệ hôn nhân trực tiếp (${statusLbl}${mar.marriageYear ? `, kết hôn năm ${mar.marriageYear}` : ''}).`,
      stepSummary: '1 bước (Hôn nhân)',
      generationDiff: 0,
      pathFromA: [A],
      pathFromB: [B],
      pathSteps: [
        { member: A, edgeToNext: statusLbl },
        { member: B, edgeToNext: '' },
      ],
      missingYearMembers: [],
    };
  }

  // Tier 3: Blood LCA
  const blood = findBloodLCA(A.id, B.id, memberMap);
  if (blood) {
    return formatBloodRelation(A, B, blood, memberMap, lineageMap);
  }

  const spousesB = getOrderedMarriagesForMember(B.id, marriages, memberMap);

  // Tier 4: Symmetric 1-step In-Law (choose shortest blood path)
  let bestInLaw: {
    mode: 'B_is_spouse' | 'A_is_spouse';
    spouseObj: { marriage: Marriage; member: Member };
    blood: BloodLCA;
  } | null = null;

  for (const spB of spousesB) {
    const rel = findBloodLCA(A.id, spB.member.id, memberMap);
    if (rel && (!bestInLaw || rel.total < bestInLaw.blood.total)) {
      bestInLaw = { mode: 'B_is_spouse', spouseObj: spB, blood: rel };
    }
  }
  for (const spA of spousesA) {
    const rel = findBloodLCA(B.id, spA.member.id, memberMap);
    if (rel && (!bestInLaw || rel.total < bestInLaw.blood.total)) {
      bestInLaw = { mode: 'A_is_spouse', spouseObj: spA, blood: rel };
    }
  }

  if (bestInLaw) {
    if (bestInLaw.mode === 'B_is_spouse') {
      return formatInLawBIsSpouse(
        A,
        B,
        bestInLaw.spouseObj.member,
        bestInLaw.spouseObj.marriage,
        bestInLaw.blood,
        memberMap,
        lineageMap
      );
    }
    const spA = bestInLaw.spouseObj;
    const mirrored = formatInLawBIsSpouse(
      B,
      A,
      spA.member,
      spA.marriage,
      bestInLaw.blood,
      memberMap,
      lineageMap
    );
    const revBlood = findBloodLCA(spA.member.id, B.id, memberMap)!;
    const steps: KinshipPathStep[] = [
      { member: A, edgeToNext: formatMarriageStatusText(spA.marriage.status) },
      ...buildBloodPathSteps(revBlood.pathA, revBlood.pathB, memberMap),
    ];
    return {
      connected: true,
      personA: A,
      personB: B,
      aCallsB: mirrored.bCallsA,
      bCallsA: mirrored.aCallsB,
      relationType: 'inlaw',
      summary: mirrored.summary,
      stepSummary: `${steps.length - 1} bước (Qua hôn nhân)`,
      commonAncestor: mirrored.commonAncestor,
      generationDiff: -mirrored.generationDiff,
      pathFromA: [A, ...revBlood.pathA.map((id) => memberMap.get(id)!)],
      pathFromB: revBlood.pathB.map((id) => memberMap.get(id)!),
      pathSteps: steps,
      missingYearMembers: mirrored.missingYearMembers,
    };
  }

  // Tier 5: Thông gia (Sui gia)
  const kidsA = active.filter((m) => m.fatherId === A.id || m.motherId === A.id);
  const kidsB = active.filter((m) => m.fatherId === B.id || m.motherId === B.id);
  for (const cA of kidsA) {
    const cASpouses = getOrderedMarriagesForMember(cA.id, marriages, memberMap);
    for (const cB of kidsB) {
      const marKids = cASpouses.find((x) => x.member.id === cB.id);
      if (marKids) {
        const edgeToB = cB.fatherId === B.id ? 'Cha là' : 'Mẹ là';
        return {
          connected: true,
          personA: A,
          personB: B,
          aCallsB: B.gender === 'female' ? 'Bà thông gia (Sui gia)' : 'Ông thông gia (Sui gia)',
          bCallsA: A.gender === 'female' ? 'Bà thông gia (Sui gia)' : 'Ông thông gia (Sui gia)',
          relationType: 'inlaw',
          summary: `Thông gia (Sui gia): con của hai bên (${cA.fullName} và ${cB.fullName}) kết hôn với nhau.`,
          stepSummary: '3 bước (Thông gia)',
          generationDiff: 0,
          pathFromA: [A, cA],
          pathFromB: [B, cB],
          pathSteps: [
            { member: A, edgeToNext: 'Sinh ra' },
            { member: cA, edgeToNext: formatMarriageStatusText(marKids.marriage.status) },
            { member: cB, edgeToNext: edgeToB },
            { member: B, edgeToNext: '' },
          ],
          missingYearMembers: [],
        };
      }
    }
  }

  // Tier 6: 2-step In-Law (Chị em dâu / Anh em cột chèo / Đồng hao)
  let bestTwoMar: {
    spA: { marriage: Marriage; member: Member };
    spB: { marriage: Marriage; member: Member };
    blood: BloodLCA;
  } | null = null;
  for (const spA of spousesA) {
    for (const spB of spousesB) {
      const rel = findBloodLCA(spA.member.id, spB.member.id, memberMap);
      if (rel && (!bestTwoMar || rel.total < bestTwoMar.blood.total)) {
        bestTwoMar = { spA, spB, blood: rel };
      }
    }
  }
  if (bestTwoMar) {
    return formatTwoMarriageRelation(
      A,
      B,
      bestTwoMar.spA.member,
      bestTwoMar.spA.marriage,
      bestTwoMar.spB.member,
      bestTwoMar.spB.marriage,
      bestTwoMar.blood,
      memberMap
    );
  }

  // Tier 7: 24-step BFS fallback
  const shortest = findShortestGraphFallback(A.id, B.id, active, marriages, memberMap);
  if (!shortest) {
    return {
      connected: false,
      personA: A,
      personB: B,
      aCallsB: 'Chưa nối cây',
      bCallsA: 'Chưa nối cây',
      relationType: 'distant',
      summary: 'Hai thành viên hiện chưa có liên kết chung trên cây gia phả.',
      stepSummary: 'Chưa có đường nối',
      generationDiff: (A.generation ?? 0) - (B.generation ?? 0),
      pathFromA: [A],
      pathFromB: [B],
      pathSteps: [],
      missingYearMembers: [],
    };
  }

  let genDiff = 0;
  for (const e of shortest.edges) {
    if (e.type === 'father' || e.type === 'mother') genDiff += 1;
    else if (e.type === 'child') genDiff -= 1;
  }

  let aCallsB = '';
  let bCallsA = '';
  if (genDiff === 0) {
    const cmp = compareBirthSeniority(B, A);
    aCallsB =
      cmp > 0
        ? B.gender === 'female'
          ? 'Chị (họ hàng qua hôn nhân)'
          : 'Anh (họ hàng qua hôn nhân)'
        : cmp < 0
          ? 'Em (họ hàng qua hôn nhân)'
          : 'Cùng thế hệ (họ hàng qua hôn nhân)';
    bCallsA =
      cmp > 0
        ? 'Em (họ hàng qua hôn nhân)'
        : cmp < 0
          ? A.gender === 'female'
            ? 'Chị (họ hàng qua hôn nhân)'
            : 'Anh (họ hàng qua hôn nhân)'
          : 'Cùng thế hệ (họ hàng qua hôn nhân)';
  } else if (genDiff > 0) {
    aCallsB =
      genDiff === 1
        ? B.gender === 'female'
          ? 'Bác gái / Cô / Dì (bậc trên)'
          : 'Bác / Chú / Cậu (bậc trên)'
        : `${B.gender === 'female' ? 'Bà' : 'Ông'} (trên ${genDiff} đời)`;
    bCallsA = `Cháu (dưới ${genDiff} đời)`;
  } else {
    const absD = Math.abs(genDiff);
    aCallsB = `Cháu (dưới ${absD} đời)`;
    bCallsA =
      absD === 1
        ? A.gender === 'female'
          ? 'Bác gái / Cô / Dì (bậc trên)'
          : 'Bác / Chú / Cậu (bậc trên)'
        : `${A.gender === 'female' ? 'Bà' : 'Ông'} (trên ${absD} đời)`;
  }

  const pathSteps: KinshipPathStep[] = shortest.nodes.map((node, idx) => ({
    member: node,
    edgeToNext: idx < shortest.edges.length ? shortest.edges[idx].label : '',
  }));

  return {
    connected: true,
    personA: A,
    personB: B,
    aCallsB,
    bCallsA,
    relationType: 'distant',
    summary: `Hai thành viên có liên kết họ hàng qua hôn nhân (${shortest.edges.length} mắt xích).`,
    stepSummary: `${shortest.edges.length} bước kết nối`,
    generationDiff: genDiff,
    pathFromA: [A],
    pathFromB: [B],
    pathSteps,
    missingYearMembers: [],
  };
}
