import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import {
  getActiveMembers,
  getLongevityTierInfo,
  LONGEVITY_TIER_DEFS,
  type LongevityHonorificInfo,
} from './genealogy';
import {
  getDisplayBranchLabel,
  getMemberBirthYear,
  hasIdentifiedDinhXuanClan,
  isDefaultDinhXuanBranchLabel,
  normalizeTextVi,
} from './lineage';
import type { PatrilinealBranchReport } from './phase4Tools';
import { parseTwoTierLivingLocation } from './vnAdmin2025';

// ============================================================================
// 1. MỪNG THỌ 2 LỚP: DANH XƯNG TRUYỀN THỐNG & ĐIỀU 21 LUẬT NGƯỜI CAO TUỔI
// ============================================================================

export type StatutoryLongevityAuthority = 'president' | 'provincial' | 'local';

export type StatutoryLongevityCode =
  | 'age_100_plus'
  | 'age_100'
  | 'age_95'
  | 'age_90'
  | 'age_85'
  | 'age_80'
  | 'age_75'
  | 'age_70';

export interface StatutoryLongevityDef {
  code: StatutoryLongevityCode;
  ageMilestone: number; // 101 represents >100
  label: string;
  shortBadge: string;
  authorityLevel: StatutoryLongevityAuthority;
  authorityLabel: string;
  legalNote: string;
}

/**
 * Điều 21 Luật Người cao tuổi Việt Nam (Luật số 39/2009/QH12):
 * - Khoản 1: Người thọ 100 tuổi được Chủ tịch nước chúc thọ và tặng quà.
 * - Khoản 2: Người thọ 90 tuổi được Chủ tịch UBND cấp tỉnh/TP trực thuộc TW chúc thọ và tặng quà.
 * - Khoản 3: UBND cấp xã phối hợp Hội NCT và gia đình tổ chức chúc thọ, mừng thọ ở tuổi
 *   70, 75, 80, 85, 95 và trên 100 tuổi (dịp Tết Nguyên đán, Ngày NCT VN 06/6, 01/10 hoặc sinh nhật).
 */
export const STATUTORY_LONGEVITY_DEFS: StatutoryLongevityDef[] = [
  {
    code: 'age_100_plus',
    ageMilestone: 101,
    label: 'Trên 100 tuổi (101+)',
    shortBadge: 'Trên 100 tuổi',
    authorityLevel: 'local',
    authorityLabel: 'UBND xã/phường & Hội NCT + Gia đình',
    legalNote: 'Khoản 3 Điều 21 Luật NCT — Mừng thọ hàng năm trên 100 tuổi',
  },
  {
    code: 'age_100',
    ageMilestone: 100,
    label: 'Tròn 100 tuổi',
    shortBadge: '100 tuổi · Chủ tịch nước',
    authorityLevel: 'president',
    authorityLabel: 'Chủ tịch nước chúc thọ & tặng quà',
    legalNote: 'Khoản 1 Điều 21 Luật NCT — Gia đình chủ động đối chiếu danh sách tại UBND xã/phường trước Tết',
  },
  {
    code: 'age_95',
    ageMilestone: 95,
    label: 'Tròn 95 tuổi',
    shortBadge: '95 tuổi · Điều 21',
    authorityLevel: 'local',
    authorityLabel: 'UBND xã/phường & Hội NCT tổ chức',
    legalNote: 'Khoản 3 Điều 21 Luật NCT — Mốc mừng thọ 95 tuổi',
  },
  {
    code: 'age_90',
    ageMilestone: 90,
    label: 'Tròn 90 tuổi',
    shortBadge: '90 tuổi · UBND Tỉnh/TP',
    authorityLevel: 'provincial',
    authorityLabel: 'Chủ tịch UBND tỉnh/TP chúc thọ & tặng quà',
    legalNote: 'Khoản 2 Điều 21 Luật NCT — Gia đình chủ động đối chiếu danh sách tại UBND xã/phường trước Tết',
  },
  {
    code: 'age_85',
    ageMilestone: 85,
    label: 'Tròn 85 tuổi',
    shortBadge: '85 tuổi · Điều 21',
    authorityLevel: 'local',
    authorityLabel: 'UBND xã/phường & Hội NCT tổ chức',
    legalNote: 'Khoản 3 Điều 21 Luật NCT — Mốc mừng thọ 85 tuổi',
  },
  {
    code: 'age_80',
    ageMilestone: 80,
    label: 'Tròn 80 tuổi',
    shortBadge: '80 tuổi · Điều 21',
    authorityLevel: 'local',
    authorityLabel: 'UBND xã/phường & Hội NCT tổ chức',
    legalNote: 'Khoản 3 Điều 21 Luật NCT — Mốc mừng thọ 80 tuổi',
  },
  {
    code: 'age_75',
    ageMilestone: 75,
    label: 'Tròn 75 tuổi',
    shortBadge: '75 tuổi · Điều 21',
    authorityLevel: 'local',
    authorityLabel: 'UBND xã/phường & Hội NCT tổ chức',
    legalNote: 'Khoản 3 Điều 21 Luật NCT — Mốc mừng thọ 75 tuổi',
  },
  {
    code: 'age_70',
    ageMilestone: 70,
    label: 'Tròn 70 tuổi',
    shortBadge: '70 tuổi · Điều 21',
    authorityLevel: 'local',
    authorityLabel: 'UBND xã/phường & Hội NCT tổ chức',
    legalNote: 'Khoản 3 Điều 21 Luật NCT — Mốc mừng thọ 70 tuổi',
  },
];

export function getStatutoryLongevityMilestone(age: number): StatutoryLongevityDef | null {
  if (!Number.isFinite(age) || age < 70 || age > 160) return null;
  if (age > 100) return STATUTORY_LONGEVITY_DEFS[0];
  return STATUTORY_LONGEVITY_DEFS.find((d) => d.ageMilestone === age) ?? null;
}

export interface LongevityMemberMeta {
  memberId: string;
  birthYear: number;
  age: number;
  traditional: LongevityHonorificInfo | null;
  statutory: StatutoryLongevityDef | null;
}

export interface TraditionalLongevityTierRow {
  code: LongevityHonorificInfo['code'];
  title: string;
  label: string;
  minAge: number;
  maxAge: number;
  members: Member[];
  statutoryHitCount: number;
}

export interface StatutoryLongevityRow extends StatutoryLongevityDef {
  members: Member[];
}

export interface DualLongevityReport {
  referenceYear: number;
  traditionalTiers: TraditionalLongevityTierRow[];
  statutoryMilestones: StatutoryLongevityRow[];
  totalTraditionalCount: number;
  totalStatutoryCount: number;
  specialAuthorityCount: number; // Tròn 90 hoặc 100 tuổi (Chủ tịch UBND tỉnh / Chủ tịch nước)
  metaByMemberId: Record<string, LongevityMemberMeta>;
}

export function computeDualLongevityReport(
  members: Member[],
  referenceYear = new Date().getFullYear()
): DualLongevityReport {
  const active = getActiveMembers(members);
  const metaByMemberId: Record<string, LongevityMemberMeta> = {};

  const eligibleLiving: Array<{ member: Member; age: number; birthYear: number }> = [];
  for (const m of active) {
    if (!m.isLiving) continue;
    const birthYear = getMemberBirthYear(m);
    if (birthYear === null) continue;
    const age = referenceYear - birthYear;
    if (age < 60 || age > 160) continue;
    const traditional = getLongevityTierInfo(age);
    const statutory = getStatutoryLongevityMilestone(age);
    metaByMemberId[m.id] = {
      memberId: m.id,
      birthYear,
      age,
      traditional,
      statutory,
    };
    eligibleLiving.push({ member: m, age, birthYear });
  }

  eligibleLiving.sort(
    (a, b) => a.birthYear - b.birthYear || a.member.fullName.localeCompare(b.member.fullName, 'vi')
  );

  const traditionalTiers: TraditionalLongevityTierRow[] = LONGEVITY_TIER_DEFS.map((def) => {
    const matched = eligibleLiving.filter((x) => x.age >= def.minAge && x.age <= def.maxAge);
    const statutoryHitCount = matched.filter((x) => Boolean(metaByMemberId[x.member.id]?.statutory)).length;
    return {
      code: def.code,
      title: def.title,
      label: def.label,
      minAge: def.minAge,
      maxAge: def.maxAge,
      members: matched.map((x) => x.member),
      statutoryHitCount,
    };
  });

  const statutoryMilestones: StatutoryLongevityRow[] = STATUTORY_LONGEVITY_DEFS.map((def) => {
    const matched = eligibleLiving.filter((x) => {
      if (def.code === 'age_100_plus') return x.age > 100;
      return x.age === def.ageMilestone;
    });
    return {
      ...def,
      members: matched.map((x) => x.member),
    };
  });

  const totalTraditionalCount = eligibleLiving.length;
  const totalStatutoryCount = statutoryMilestones.reduce((sum, r) => sum + r.members.length, 0);
  const specialAuthorityCount = statutoryMilestones
    .filter((r) => r.authorityLevel === 'president' || r.authorityLevel === 'provincial')
    .reduce((sum, r) => sum + r.members.length, 0);

  return {
    referenceYear,
    traditionalTiers,
    statutoryMilestones,
    totalTraditionalCount,
    totalStatutoryCount,
    specialAuthorityCount,
    metaByMemberId,
  };
}

// ============================================================================
// 2. PHẠM VI THỐNG KÊ TÁCH BẠCH NỘI TỘC — CHÍNH TỘC — TOÀN SỔ
// ============================================================================

export type StatsScope = 'clan_family' | 'clan_blood' | 'clan_plus_maternal' | 'all_records';

export function filterMembersByStatsScope(
  members: Member[],
  lineageMap: Record<string, LineageInfo>,
  scope: StatsScope
): Member[] {
  const active = getActiveMembers(members);
  if (scope === 'all_records') return active;
  if (!hasIdentifiedDinhXuanClan(lineageMap)) return active;

  if (scope === 'clan_blood') {
    return active.filter((m) => Boolean(lineageMap[m.id]?.isBloodDinhXuan));
  }
  if (scope === 'clan_plus_maternal') {
    return active.filter((m) =>
      Boolean(
        lineageMap[m.id]?.isBloodDinhXuan ||
          lineageMap[m.id]?.isInLawDinhXuan ||
          lineageMap[m.id]?.isMaternalDinhXuan
      )
    );
  }
  // 'clan_family': Chính tộc Đinh Xuân + Dâu/Rể trực tiếp (loại trừ hoàn toàn Thông gia, Cháu ngoại, Cựu Dâu/Rể, Đứt gãy)
  return active.filter(
    (m) => Boolean(lineageMap[m.id]?.isBloodDinhXuan || lineageMap[m.id]?.isInLawDinhXuan)
  );
}

// ============================================================================
// 3. PHÂN HỆ THỐNG KÊ CHUYÊN BIỆT CHO HỆ NGOẠI & THÔNG GIA (ĐÃ NỐI CÂY)
// ============================================================================

const COMPOUND_VI_SURNAMES = [
  'nguyễn phước',
  'nguyễn phúc',
  'tôn thất',
  'tôn nữ',
  'hoàng phủ',
  'công tằng',
  'âu dương',
  'dương công',
  'phạm đình',
  'đinh xuân',
];

export function extractExternalSurnameLabel(
  member: Pick<Member, 'id' | 'fullName' | 'branch'>,
  lineage?: LineageInfo
): string {
  const explicitClan = (lineage?.dongHoName ?? '').trim();
  if (explicitClan && !isDefaultDinhXuanBranchLabel(explicitClan)) {
    return explicitClan;
  }

  const branchLabel = getDisplayBranchLabel(member, lineage, true);
  if (branchLabel && /^họ\s+/i.test(branchLabel)) {
    return branchLabel;
  }

  const cleanName = (member.fullName ?? '')
    .trim()
    .replace(/^(cụ|ông|bà|anh|chị|cô|chú|bác)\s+/i, '')
    .replace(/\s+/g, ' ');
  if (!cleanName) return 'Chưa rõ họ';

  const parts = cleanName.split(' ');
  if (parts.length >= 2) {
    const firstTwo = `${parts[0]} ${parts[1]}`;
    const firstTwoNorm = normalizeTextVi(firstTwo);
    if (COMPOUND_VI_SURNAMES.some((c) => normalizeTextVi(c) === firstTwoNorm)) {
      return `Họ ${firstTwo}`;
    }
  }
  const surname = parts[0];
  if (!surname || surname.length < 2) return 'Chưa rõ họ';
  return `Họ ${surname}`;
}

export interface ExternalSurnameStatRow {
  surname: string;
  total: number;
  living: number;
  deceased: number;
  /** Số Dâu / Rể trực tiếp Đinh Xuân xuất thân từ dòng họ này (VD: Tưởng Đăng An thuộc Họ Tưởng) */
  inLawCount: number;
  /** Số Cháu ngoại (Mẫu hệ) mang họ này */
  maternalCount: number;
  /** Số Ông bà Thông gia, Dâu/Rể nhánh ngoại & thân nhân bên ngoại khác */
  inLawFamilyCount: number;
  /** Số Cựu Dâu / Cựu Rể đã ly hôn (giữ liên kết trên cây) */
  formerInLawCount: number;
  /** Số cụm gia đình độc lập cùng mang họ này (nhận diện họ phổ biến như Họ Nguyễn gồm nhiều nhà khác nhau) */
  clusterCount: number;
  members: Member[];
}

export interface ExternalFamilyCluster {
  id: string;
  /** Họ gốc chủ đạo của cụm gia đình (VD: "Họ Tưởng", "Họ Nguyễn Phước") */
  surname: string;
  /** Tên định danh cụm (VD: "Họ Tưởng · Nhánh Rể Tưởng Đăng An") */
  title: string;
  /** Chú thích cầu nối với dòng họ Đinh Xuân hoặc cụm cha đã tách nhánh */
  bridgeNote: string;
  /** true nếu tách tự động từ một Chi Ngoại lớn hơn (≥ 3 người hoặc ≥ 2 thế hệ mang họ mới) */
  isSplitSubBranch: boolean;
  parentClusterId?: string;
  parentClusterTitle?: string;
  anchorMemberId: string;
  total: number;
  living: number;
  deceased: number;
  inLawCount: number;
  maternalCount: number;
  inLawParentCount: number;
  maternalInLawCount: number;
  otherExternalCount: number;
  formerInLawCount: number;
  members: Member[];
}

export interface ExternalSingletonSummary {
  total: number;
  living: number;
  deceased: number;
  distinctSurnameCount: number;
  topSurnames: Array<{ surname: string; count: number }>;
  members: Member[];
}

export interface MaternalGenStatRow {
  maternalDoi: number;
  label: string;
  total: number;
  living: number;
  male: number;
  female: number;
  members: Member[];
}

export interface ExternalProvinceRow {
  province: string;
  total: number;
  living: number;
  members: Member[];
}

export interface ExternalKinshipAnalytics {
  totalConnected: number;
  livingCount: number;
  deceasedCount: number;
  maleCount: number;
  femaleCount: number;
  /** Cháu ngoại / hậu duệ mẫu hệ (qua con gái Đinh Xuân) */
  maternalDescendants: Member[];
  /** Dâu / Rể kết hôn với cháu ngoại */
  maternalInLaws: Member[];
  /** Ông bà Thông gia (Cha/Mẹ của Dâu/Rể Đinh Xuân) */
  inLawParents: Member[];
  /** Cựu Dâu / Cựu Rể đã ly hôn (vẫn giữ liên kết trên cây) */
  formerInLaws: Member[];
  /** Thân nhân bên ngoại khác (anh chị em, họ hàng bên dâu/rể) */
  otherExternalRelatives: Member[];
  /** Tất cả hồ sơ Hệ Ngoại & Thông gia đã nối cây */
  allConnectedMembers: Member[];
  /** Các Cụm Gia đình Thông gia & Chi Ngoại thực thụ (≥ 2 người liên kết trên đồ thị, tự tách họ trùng & tách nhánh phụ đạt ngưỡng) */
  familyClusters: ExternalFamilyCluster[];
  /** Khối gom gọn Dâu / Rể đơn lẻ (1 người, chưa nhập gia đình gốc) để loại bỏ nhiễu họ đơn côi */
  singletonSummary: ExternalSingletonSummary;
  /** Phân bổ tổng hợp theo Họ gốc (A–Z), kèm clusterCount thể hiện số gia đình độc lập */
  bySurname: ExternalSurnameStatRow[];
  /** Phân bổ Cháu ngoại theo Đời Ngoại */
  byMaternalGeneration: MaternalGenStatRow[];
  /** Phân bổ Địa bàn cư trú (Tỉnh / Thành phố) bên ngoại */
  byProvince: ExternalProvinceRow[];
  /** Cơ cấu Mừng thọ 2 lớp (Truyền thống & Điều 21 Luật NCT) riêng cho Thông gia & Hệ Ngoại */
  longevity: DualLongevityReport;
}

export function computeExternalKinshipAnalytics(params: {
  members: Member[];
  marriages: Marriage[];
  lineageMap: Record<string, LineageInfo>;
  patrilinealReport: PatrilinealBranchReport;
  referenceYear?: number;
}): ExternalKinshipAnalytics {
  const {
    members,
    marriages,
    lineageMap,
    patrilinealReport,
    referenceYear = new Date().getFullYear(),
  } = params;

  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));

  // Build spouse lookup & children lookup to classify external subgroups precisely
  const spouseAdj = new Map<string, Set<string>>();
  const addSp = (a?: string, b?: string) => {
    if (!a || !b || a === b || !byId.has(a) || !byId.has(b)) return;
    if (!spouseAdj.has(a)) spouseAdj.set(a, new Set());
    if (!spouseAdj.has(b)) spouseAdj.set(b, new Set());
    spouseAdj.get(a)!.add(b);
    spouseAdj.get(b)!.add(a);
  };
  for (const m of active) {
    for (const sid of m.spouseIds ?? []) addSp(m.id, sid);
  }
  for (const mr of marriages) addSp(mr.husbandId, mr.wifeId);

  const childrenByParent = new Map<string, Member[]>();
  for (const m of active) {
    if (m.fatherId && byId.has(m.fatherId)) {
      const list = childrenByParent.get(m.fatherId) ?? [];
      list.push(m);
      childrenByParent.set(m.fatherId, list);
    }
    if (m.motherId && byId.has(m.motherId)) {
      const list = childrenByParent.get(m.motherId) ?? [];
      list.push(m);
      childrenByParent.set(m.motherId, list);
    }
  }

  const externalBucket = patrilinealReport.buckets.find((b) => b.kind === 'external');
  const allConnectedMembers = externalBucket ? [...externalBucket.members] : [];

  const maternalDescendants: Member[] = [];
  const maternalInLaws: Member[] = [];
  const inLawParents: Member[] = [];
  const formerInLaws: Member[] = [];
  const otherExternalRelatives: Member[] = [];

  const surnameMap = new Map<
    string,
    {
      members: Member[];
      memberIds: Set<string>;
      inLawCount: number;
      maternalCount: number;
      inLawFamilyCount: number;
      formerInLawCount: number;
    }
  >();
  const matGenMap = new Map<number, Member[]>();
  const provMap = new Map<string, Member[]>();

  const registerSurnameMember = (
    m: Member,
    kind: 'in_law' | 'maternal' | 'in_law_family' | 'former_in_law'
  ) => {
    const lin = lineageMap[m.id];
    const surname = extractExternalSurnameLabel(m, lin);
    const sEntry = surnameMap.get(surname) ?? {
      members: [],
      memberIds: new Set<string>(),
      inLawCount: 0,
      maternalCount: 0,
      inLawFamilyCount: 0,
      formerInLawCount: 0,
    };
    if (sEntry.memberIds.has(m.id)) return;
    sEntry.memberIds.add(m.id);
    sEntry.members.push(m);
    if (kind === 'in_law') sEntry.inLawCount += 1;
    else if (kind === 'maternal') sEntry.maternalCount += 1;
    else if (kind === 'former_in_law') sEntry.formerInLawCount += 1;
    else sEntry.inLawFamilyCount += 1;
    surnameMap.set(surname, sEntry);
  };

  for (const m of allConnectedMembers) {
    const lin = lineageMap[m.id];
    const isMat = Boolean(lin?.isMaternalDinhXuan);

    if (isMat) {
      maternalDescendants.push(m);
      if (lin?.maternalDoi) {
        const list = matGenMap.get(lin.maternalDoi) ?? [];
        list.push(m);
        matGenMap.set(lin.maternalDoi, list);
      }
      registerSurnameMember(m, 'maternal');
    } else if (lin?.isFormerInLawDinhXuan) {
      formerInLaws.push(m);
      registerSurnameMember(m, 'former_in_law');
    } else {
      const marriedToMaternal = [...(spouseAdj.get(m.id) ?? [])].some(
        (sid) => Boolean(lineageMap[sid]?.isMaternalDinhXuan)
      );
      const isParentOfDxInLaw = (childrenByParent.get(m.id) ?? []).some((kid) =>
        Boolean(lineageMap[kid.id]?.isInLawDinhXuan)
      );

      if (marriedToMaternal) {
        maternalInLaws.push(m);
      } else if (isParentOfDxInLaw) {
        inLawParents.push(m);
      } else {
        otherExternalRelatives.push(m);
      }
      registerSurnameMember(m, 'in_law_family');
    }

    const parsedLoc = parseTwoTierLivingLocation(m.province);
    const prov =
      parsedLoc.status === 'empty'
        ? 'Chưa cập nhật'
        : parsedLoc.provinceLabel || parsedLoc.cleanDisplay || 'Chưa cập nhật';
    const pList = provMap.get(prov) ?? [];
    pList.push(m);
    provMap.set(prov, pList);
  }

  // Bổ sung đầy đủ Dâu / Rể trực tiếp Đinh Xuân vào bảng "Các dòng họ liên kết" theo họ gốc
  // (VD: Tưởng Đăng An là Rể Đinh Xuân thuộc Họ Tưởng — không tính vào totalConnected để bảo toàn tổng bất biến)
  for (const m of active) {
    const lin = lineageMap[m.id];
    if (lin?.isInLawDinhXuan && !lin.isBloodDinhXuan) {
      registerSurnameMember(m, 'in_law');
    }
  }

  const inLawParentIdSet = new Set(inLawParents.map((m) => m.id));
  const maternalInLawIdSet = new Set(maternalInLaws.map((m) => m.id));
  const otherExtIdSet = new Set(otherExternalRelatives.map((m) => m.id));

  // Tính thế hệ ngoại hiệu dụng để vợ/chồng nhánh ngoại (VD: Nguyễn Phước Hải) đứng NGANG ĐỜI với vợ (Trần Thị Hạ - Đời 14),
  // không bao giờ bị đẩy xuống sau thế hệ con cái (Đời 15)!
  const getEffectiveExternalGen = (m: Member): number => {
    const lin = lineageMap[m.id];
    if (lin?.maternalDoi != null) return lin.maternalDoi;
    if (lin?.effectiveDoi != null) return lin.effectiveDoi;
    let spouseMinDoi = Infinity;
    for (const sid of spouseAdj.get(m.id) ?? []) {
      const sDoi = lineageMap[sid]?.maternalDoi ?? lineageMap[sid]?.effectiveDoi;
      if (sDoi != null && sDoi < spouseMinDoi) spouseMinDoi = sDoi;
    }
    if (Number.isFinite(spouseMinDoi)) return spouseMinDoi;
    let childMinDoi = Infinity;
    for (const kid of childrenByParent.get(m.id) ?? []) {
      const kDoi = lineageMap[kid.id]?.maternalDoi ?? lineageMap[kid.id]?.effectiveDoi;
      if (kDoi != null && kDoi < childMinDoi) childMinDoi = kDoi;
    }
    if (Number.isFinite(childMinDoi)) return Math.max(1, childMinDoi - 1);
    return 99;
  };

  const surnameMemberSortRank = (m: Member): number => {
    const lin = lineageMap[m.id];
    if (lin?.isInLawDinhXuan) return 0; // Cầu nối trực tiếp (Dâu / Rể Đinh Xuân) lên đầu
    if (inLawParentIdSet.has(m.id)) return 1; // Ông bà Thông gia
    if (lin?.isMaternalDinhXuan || maternalInLawIdSet.has(m.id)) return 2; // Cháu ngoại & Vợ/Chồng nhánh ngoại sắp cùng thế hệ
    if (lin?.isFormerInLawDinhXuan) return 4; // Cựu Dâu / Cựu Rể
    return 3; // Thân nhân bên ngoại khác
  };

  const sortClusterMembers = (list: Member[]): Member[] =>
    [...list].sort((a, b) => {
      const ra = surnameMemberSortRank(a);
      const rb = surnameMemberSortRank(b);
      if (ra !== rb) return ra - rb;
      const da = getEffectiveExternalGen(a);
      const db = getEffectiveExternalGen(b);
      if (da !== db) return da - db;
      // Trong cùng 1 thế hệ (VD: Rể nhánh ngoại Nguyễn Phước Hải & vợ Trần Thị Hạ), ưu tiên người là cha/mẹ của thế hệ sau
      const aHasChild = (childrenByParent.get(a.id)?.length ?? 0) > 0 ? 0 : 1;
      const bHasChild = (childrenByParent.get(b.id)?.length ?? 0) > 0 ? 0 : 1;
      if (aHasChild !== bHasChild) return aHasChild - bHasChild;
      // Nếu một người là Rể nhánh ngoại cùng thế hệ vợ/chồng, xếp ngay sát nhau ổn định theo năm sinh & tên
      return (a.birthYear ?? 9999) - (b.birthYear ?? 9999) || a.fullName.localeCompare(b.fullName, 'vi');
    });

  // ============================================================================
  // GRAPH-BASED FAMILY CLUSTERING (Cụm Gia đình Thông gia & Chi Ngoại)
  // 1) Tạm cắt toàn bộ cạnh nối vào Nội tộc Đinh Xuân -> tìm cụm liên thông thực tế
  //    (tách triệt để các gia đình trùng họ như Họ Nguyễn; gom chung Thông gia kép)
  // 2) Tách nhánh phụ tự động khi phát sinh họ mới đạt ngưỡng (≥ 3 người hoặc ≥ 2 thế hệ)
  // 3) Gom gọn nhóm 1 người (Dâu/Rể đơn lẻ chưa nhập gia đình gốc) vào 1 khối duy nhất
  // ============================================================================
  const extPoolMap = new Map<string, Member>();
  for (const m of allConnectedMembers) extPoolMap.set(m.id, m);
  for (const m of active) {
    const lin = lineageMap[m.id];
    if (lin?.isInLawDinhXuan && !lin.isBloodDinhXuan) {
      extPoolMap.set(m.id, m);
    }
  }
  const extPoolIds = new Set(extPoolMap.keys());

  const surnameOf = new Map<string, string>();
  for (const [id, m] of extPoolMap.entries()) {
    surnameOf.set(id, extractExternalSurnameLabel(m, lineageMap[id]));
  }

  // Build undirected graph strictly INSIDE extPoolIds (all edges to blood Đinh Xuân are cut)
  const extAdj = new Map<string, Set<string>>();
  for (const id of extPoolIds) extAdj.set(id, new Set());
  const addExtEdge = (a?: string, b?: string) => {
    if (!a || !b || a === b || !extPoolIds.has(a) || !extPoolIds.has(b)) return;
    extAdj.get(a)!.add(b);
    extAdj.get(b)!.add(a);
  };
  for (const m of extPoolMap.values()) {
    if (m.fatherId) addExtEdge(m.id, m.fatherId);
    if (m.motherId) addExtEdge(m.id, m.motherId);
    for (const sid of spouseAdj.get(m.id) ?? []) addExtEdge(m.id, sid);
  }

  const pickClusterAnchorAndSurname = (
    compIds: Set<string>,
    forcedRootId?: string
  ): { anchor: Member; surname: string } => {
    const compMembers = [...compIds].map((id) => extPoolMap.get(id)!);
    if (forcedRootId && compIds.has(forcedRootId)) {
      const rootM = extPoolMap.get(forcedRootId)!;
      return { anchor: rootM, surname: surnameOf.get(rootM.id) ?? 'Chưa rõ họ' };
    }

    const countSurname = (s: string) =>
      compMembers.filter((m) => surnameOf.get(m.id) === s).length;

    const dxInLaws = compMembers.filter((m) => Boolean(lineageMap[m.id]?.isInLawDinhXuan));
    if (dxInLaws.length > 0) {
      const sorted = [...dxInLaws].sort((a, b) => {
        const ca = countSurname(surnameOf.get(a.id) ?? '');
        const cb = countSurname(surnameOf.get(b.id) ?? '');
        if (ca !== cb) return cb - ca;
        // Prefer male Rể (whose surname propagates to cháu ngoại) over female when tied
        if (a.gender !== b.gender) return a.gender === 'male' ? -1 : 1;
        return (a.birthYear ?? 9999) - (b.birthYear ?? 9999) || a.fullName.localeCompare(b.fullName, 'vi');
      });
      const anchor = sorted[0];
      return { anchor, surname: surnameOf.get(anchor.id) ?? 'Chưa rõ họ' };
    }

    const parents = compMembers.filter((m) => inLawParentIdSet.has(m.id));
    if (parents.length > 0) {
      const sorted = [...parents].sort((a, b) => {
        if (a.gender !== b.gender) return a.gender === 'male' ? -1 : 1;
        return (a.birthYear ?? 9999) - (b.birthYear ?? 9999) || a.fullName.localeCompare(b.fullName, 'vi');
      });
      return { anchor: sorted[0], surname: surnameOf.get(sorted[0].id) ?? 'Chưa rõ họ' };
    }

    // Trường hợp cụm Chi Ngoại không có Dâu/Rể ĐX và không có Ông bà Thông gia:
    // 1) Tìm thế hệ cao nhất (maternalDoi nhỏ nhất) làm gốc cầu nối (VD: Trần Thị Hạ Đời 14 trước con Đời 15)
    // 2) Chọn người đứng đầu họ chủ đạo theo quy tắc PHẢI LÀ THẾ HỆ CHA/GỐC (không có cha/mẹ cùng họ trong cụm),
    //    tuyệt đối không lấy tên con (VD: Nguyễn Phước Ngọc) thay cho cha/rể (Nguyễn Phước Hải)!
    const maternalMembers = compMembers.filter((m) => Boolean(lineageMap[m.id]?.isMaternalDinhXuan));
    if (maternalMembers.length > 0) {
      const minMatDoi = Math.min(
        ...maternalMembers.map((m) => lineageMap[m.id]?.maternalDoi ?? 99)
      );
      const topGenMaternals = maternalMembers
        .filter((m) => (lineageMap[m.id]?.maternalDoi ?? 99) === minMatDoi)
        .sort((a, b) => (a.birthYear ?? 9999) - (b.birthYear ?? 9999) || a.fullName.localeCompare(b.fullName, 'vi'));
      // Nếu thế hệ gốc cao nhất có một người mang họ khác làm cầu nối (VD: Trần Thị Hạ Đời 14)
      // thì dùng chính người đó làm gốc ban đầu để bước tách nhánh phụ có thể tách sạch họ chồng (Nguyễn Phước Hải + 3 con)
      const earliestBridge = topGenMaternals[0];
      if (earliestBridge) {
        return { anchor: earliestBridge, surname: surnameOf.get(earliestBridge.id) ?? 'Chưa rõ họ' };
      }
    }

    const freq = new Map<string, number>();
    for (const m of compMembers) {
      const s = surnameOf.get(m.id) ?? 'Chưa rõ họ';
      freq.set(s, (freq.get(s) ?? 0) + 1);
    }
    const topSurname =
      [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))[0]?.[0] ??
      'Chưa rõ họ';
    const sameSurname = compMembers.filter((m) => surnameOf.get(m.id) === topSurname);
    const founders = sameSurname.filter((m) => {
      const fatherSameInCluster =
        m.fatherId && compIds.has(m.fatherId) && surnameOf.get(m.fatherId) === topSurname;
      const motherSameInCluster =
        m.motherId && compIds.has(m.motherId) && surnameOf.get(m.motherId) === topSurname;
      return !fatherSameInCluster && !motherSameInCluster;
    });
    const anchorCandidates = founders.length > 0 ? founders : sameSurname;
    const anchor = sortClusterMembers(anchorCandidates)[0] ?? sortClusterMembers(compMembers)[0];
    return { anchor, surname: topSurname };
  };

  interface RawCluster {
    id: string;
    memberIds: Set<string>;
    forcedRootId?: string;
    isSplitSubBranch: boolean;
    parentClusterId?: string;
    parentClusterTitle?: string;
    splitViaId?: string;
    splitViaName?: string;
    depth: number;
  }

  // 1) Initial connected components inside extPoolIds
  const visited = new Set<string>();
  const pendingClusters: RawCluster[] = [];
  let clusterSeq = 1;

  for (const id of extPoolIds) {
    if (visited.has(id)) continue;
    const comp = new Set<string>();
    const q: string[] = [id];
    visited.add(id);
    while (q.length > 0) {
      const curr = q.shift()!;
      comp.add(curr);
      for (const nxt of extAdj.get(curr) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          q.push(nxt);
        }
      }
    }
    pendingClusters.push({
      id: `EXT_CLUSTER_${clusterSeq++}`,
      memberIds: comp,
      isSplitSubBranch: false,
      depth: 0,
    });
  }

  // Helper to format a human-friendly cluster title (used for parent labels during sub-branch split)
  const buildClusterLabel = (
    compIds: Set<string>,
    isSplitSubBranch: boolean,
    forcedRootId?: string
  ): { anchor: Member; surname: string; title: string } => {
    const { anchor, surname } = pickClusterAnchorAndSurname(compIds, forcedRootId);
    const compMembers = [...compIds].map((id) => extPoolMap.get(id)!);
    const dxInLaws = compMembers.filter((m) => Boolean(lineageMap[m.id]?.isInLawDinhXuan));
    const parentsSameSurname = compMembers
      .filter((m) => inLawParentIdSet.has(m.id) && surnameOf.get(m.id) === surname)
      .sort((a, b) => (a.gender === 'male' ? -1 : 1) - (b.gender === 'male' ? -1 : 1));

    let title: string;
    if (isSplitSubBranch) {
      title =
        maternalInLawIdSet.has(anchor.id) && anchor.gender === 'male'
          ? `${surname} · Nhánh Rể ngoại ${anchor.fullName}`
          : `${surname} · Nhánh ${anchor.fullName}`;
    } else if (dxInLaws.length >= 2 && parentsSameSurname.length > 0) {
      title = `${surname} · Nhà Thông gia ${parentsSameSurname[0].fullName}`;
    } else if (lineageMap[anchor.id]?.isInLawDinhXuan) {
      if (anchor.gender === 'male') {
        title = `${surname} · Nhánh Rể ${anchor.fullName}`;
      } else if (parentsSameSurname.length > 0) {
        title = `${surname} · Nhà Thông gia ${parentsSameSurname[0].fullName}`;
      } else {
        title = `${surname} · Gia đình Dâu ${anchor.fullName}`;
      }
    } else if (maternalInLawIdSet.has(anchor.id) && anchor.gender === 'male') {
      title = `${surname} · Nhánh Rể ngoại ${anchor.fullName}`;
    } else {
      title = `${surname} · Gia đình ${anchor.fullName}`;
    }
    return { anchor, surname, title };
  };

  // 2) Automatic Sub-Branch Splitting:
  //    Nếu một nhánh họ mới phát sinh từ đời cháu ngoại đạt ngưỡng:
  //    - ≥ 3 thành viên cùng họ mới, HOẶC
  //    - ≥ 2 thế hệ mang họ mới (VD: Rể ngoại + ít nhất 1 chắt ngoại mang họ mới)
  //    thì tự động tách thành Chi Ngoại phụ kèm ghi chú nguồn gốc cụm cha.
  const finalRawClusters: RawCluster[] = [];
  while (pendingClusters.length > 0) {
    const current = pendingClusters.shift()!;
    if (current.memberIds.size < 3 || current.depth >= 3) {
      finalRawClusters.push(current);
      continue;
    }

    const { anchor: parentAnchor, surname: primarySurname, title: parentTitle } = buildClusterLabel(
      current.memberIds,
      current.isSplitSubBranch,
      current.forcedRootId
    );

    let splitFound: {
      childIds: Set<string>;
      rootId: string;
      bridgeId: string;
      bridgeName: string;
    } | null = null;

    // Evaluate candidate split roots (non-inLaw, non-maternal spouses marrying into this cluster with a new surname)
    for (const candidateId of current.memberIds) {
      if (candidateId === parentAnchor.id) continue;
      const candLin = lineageMap[candidateId];
      if (candLin?.isInLawDinhXuan || candLin?.isMaternalDinhXuan) continue;

      const candSurname = surnameOf.get(candidateId) ?? 'Chưa rõ họ';
      if (candSurname === primarySurname || candSurname === 'Chưa rõ họ') continue;

      // Find spouse M inside the current cluster who belongs to the primary lineage
      const primarySpouses = [...(spouseAdj.get(candidateId) ?? [])].filter((sid) => {
        if (!current.memberIds.has(sid)) return false;
        const sLin = lineageMap[sid];
        return Boolean(sLin?.isMaternalDinhXuan) || surnameOf.get(sid) === primarySurname;
      });
      if (primarySpouses.length === 0) continue;

      const bridgeSpouseId = primarySpouses[0];
      const bridgeSpouse = extPoolMap.get(bridgeSpouseId);
      if (!bridgeSpouse) continue;

      // Build cut set: cut (candidateId <-> bridgeSpouseId) + parent-child edges crossing surnames
      const blockedPairs = new Set<string>();
      const blockEdge = (a: string, b: string) => {
        blockedPairs.add(`${a}|${b}`);
        blockedPairs.add(`${b}|${a}`);
      };
      for (const sid of primarySpouses) {
        blockEdge(candidateId, sid);
        // For shared children of (candidateId, sid):
        // - If child carries candSurname (e.g. Rể ngoại Phạm Văn Minh's child Phạm A), cut child <-> mother (sid) so child goes to Phạm sub-branch
        // - If child carries primarySurname (e.g. Dâu ngoại Hà Thị Thuý's child Tưởng Hà My), cut child <-> mother (candidateId) so child stays in Họ Tưởng
        for (const kid of childrenByParent.get(candidateId) ?? []) {
          if (!current.memberIds.has(kid.id)) continue;
          const isSharedChild = kid.fatherId === sid || kid.motherId === sid;
          if (!isSharedChild) continue;
          if (surnameOf.get(kid.id) === candSurname) {
            blockEdge(kid.id, sid);
          } else {
            blockEdge(kid.id, candidateId);
          }
        }
      }

      // BFS from candidateId inside current.memberIds avoiding blockedPairs
      const subSet = new Set<string>([candidateId]);
      const bfsQueue: string[] = [candidateId];
      while (bfsQueue.length > 0) {
        const u = bfsQueue.shift()!;
        for (const v of extAdj.get(u) ?? []) {
          if (!current.memberIds.has(v) || subSet.has(v)) continue;
          if (blockedPairs.has(`${u}|${v}`)) continue;
          subSet.add(v);
          bfsQueue.push(v);
        }
      }

      // Must NOT swallow parent anchor; allow remaining cluster size >= 1 when the remaining member is
      // a maternal descendant / ĐX in-law (VD: Mẹ Trần Thị Hạ tách khỏi cụm Họ Nguyễn Phước của chồng & 3 con!)
      if (subSet.has(parentAnchor.id)) continue;
      const remainingCount = current.memberIds.size - subSet.size;
      if (remainingCount < 1) continue;
      if (
        remainingCount === 1 &&
        !lineageMap[parentAnchor.id]?.isMaternalDinhXuan &&
        !lineageMap[parentAnchor.id]?.isInLawDinhXuan
      ) {
        continue;
      }

      // Threshold check (approved): >= 3 members of candSurname OR >= 2 generations (root + at least 1 child of candSurname)
      const sameSurnameCount = [...subSet].filter(
        (mid) => surnameOf.get(mid) === candSurname
      ).length;
      const hasChildWithNewSurname = (childrenByParent.get(candidateId) ?? []).some(
        (kid) => subSet.has(kid.id) && surnameOf.get(kid.id) === candSurname
      );
      const meetsThreshold =
        sameSurnameCount >= 3 || (hasChildWithNewSurname && sameSurnameCount >= 2);

      if (meetsThreshold) {
        splitFound = {
          childIds: subSet,
          rootId: candidateId,
          bridgeId: bridgeSpouseId,
          bridgeName: bridgeSpouse.fullName,
        };
        break;
      }
    }

    if (splitFound) {
      const remainingIds = new Set<string>(
        [...current.memberIds].filter((id) => !splitFound!.childIds.has(id))
      );
      const hasMultiPersonParent = remainingIds.size >= 2;
      // Re-queue remaining parent cluster (in case it has another independent sub-branch to split)
      pendingClusters.unshift({
        ...current,
        memberIds: remainingIds,
      });
      // Queue extracted sub-branch: chỉ gắn cờ isSplitSubBranch nếu cụm cha vẫn là cụm nhiều người (≥ 2);
      // nếu cụm cha chỉ còn 1 người mẹ đơn lẻ (VD: Trần Thị Hạ chưa nhập cha Họ Trần), cụm mới đứng làm cụm chính độc lập!
      pendingClusters.push({
        id: `EXT_CLUSTER_${clusterSeq++}`,
        memberIds: splitFound.childIds,
        forcedRootId: splitFound.rootId,
        isSplitSubBranch: hasMultiPersonParent,
        parentClusterId: hasMultiPersonParent ? current.id : undefined,
        parentClusterTitle: hasMultiPersonParent ? parentTitle : undefined,
        splitViaId: splitFound.bridgeId,
        splitViaName: splitFound.bridgeName,
        depth: current.depth + 1,
      });
    } else {
      finalRawClusters.push(current);
    }
  }

  // 3) Finalize multi-person familyClusters (>= 2 members) vs compact singletonSummary (1 member)
  const familyClusters: ExternalFamilyCluster[] = [];
  const singletonMembersList: Member[] = [];
  const memberClusterKey = new Map<string, string>();

  for (const raw of finalRawClusters) {
    const membersInCluster = sortClusterMembers(
      [...raw.memberIds].map((id) => extPoolMap.get(id)!)
    );

    if (membersInCluster.length <= 1) {
      for (const m of membersInCluster) {
        singletonMembersList.push(m);
        memberClusterKey.set(m.id, `SINGLETON_${m.id}`);
      }
      continue;
    }

    for (const m of membersInCluster) {
      memberClusterKey.set(m.id, raw.id);
    }

    const { anchor, surname, title } = buildClusterLabel(
      raw.memberIds,
      raw.isSplitSubBranch,
      raw.forcedRootId
    );

    // Build human-readable bridgeNote explaining how this family connects to Đinh Xuân
    let bridgeNote = '';
    if (raw.isSplitSubBranch && raw.parentClusterTitle) {
      bridgeNote = `Chi ngoại tách nhánh từ ${raw.parentClusterTitle}${
        raw.splitViaName ? ` (qua ${raw.splitViaName})` : ''
      }`;
    } else if (raw.splitViaName) {
      const viaMember = raw.splitViaId ? byId.get(raw.splitViaId) : undefined;
      const viaDxMother =
        viaMember?.motherId && lineageMap[viaMember.motherId]?.isBloodDinhXuan
          ? byId.get(viaMember.motherId)
          : undefined;
      const viaDoi = raw.splitViaId ? lineageMap[raw.splitViaId]?.maternalDoi : undefined;
      const viaSuffix = viaDxMother
        ? ` (${viaDoi ? `Đời ${viaDoi} Ngoại · ` : ''}con ${viaDxMother.fullName})`
        : viaDoi
          ? ` (Đời ${viaDoi} Ngoại)`
          : '';
      bridgeNote = `Qua ${anchor.gender === 'male' ? 'Rể ngoại' : 'Dâu ngoại'} ${anchor.fullName} · ${
        anchor.gender === 'male' ? 'chồng' : 'vợ'
      } ${raw.splitViaName}${viaSuffix}`;
    } else {
      const dxInLaws = membersInCluster.filter((m) => Boolean(lineageMap[m.id]?.isInLawDinhXuan));
      if (dxInLaws.length === 1) {
        const inLaw = dxInLaws[0];
        const dxSpouse = [...(spouseAdj.get(inLaw.id) ?? [])]
          .map((sid) => byId.get(sid))
          .find((sp) => sp && lineageMap[sp.id]?.isBloodDinhXuan);
        const doiTxt = lineageMap[inLaw.id]?.effectiveDoi
          ? `Đời ${lineageMap[inLaw.id].effectiveDoi}`
          : '';
        if (dxSpouse) {
          bridgeNote = `Qua ${inLaw.gender === 'male' ? 'Rể' : 'Dâu'} ${inLaw.fullName} · ${
            inLaw.gender === 'male' ? 'chồng' : 'vợ'
          } ${dxSpouse.fullName}${doiTxt ? ` (${doiTxt})` : ''}`;
        } else {
          bridgeNote = `Qua ${inLaw.gender === 'male' ? 'Rể' : 'Dâu'} ${inLaw.fullName}${
            doiTxt ? ` (${doiTxt})` : ''
          }`;
        }
      } else if (dxInLaws.length > 1) {
        bridgeNote = `Thông gia liên kết qua ${dxInLaws.length} dâu/rể (${dxInLaws
          .map((d) => d.fullName)
          .slice(0, 2)
          .join(', ')}${dxInLaws.length > 2 ? '…' : ''})`;
      } else {
        const firstMat = membersInCluster.find((m) => Boolean(lineageMap[m.id]?.isMaternalDinhXuan));
        const dxMother = firstMat?.motherId ? byId.get(firstMat.motherId) : undefined;
        if (dxMother && lineageMap[dxMother.id]?.isBloodDinhXuan) {
          bridgeNote = `Chi ngoại qua con gái Đinh Xuân ${dxMother.fullName}`;
        } else {
          bridgeNote = 'Gia đình liên kết bên ngoại đã nối cây';
        }
      }
    }

    let inLawCount = 0;
    let maternalCount = 0;
    let inLawParentCount = 0;
    let maternalInLawCount = 0;
    let otherExternalCount = 0;
    let formerInLawCount = 0;

    for (const m of membersInCluster) {
      const lin = lineageMap[m.id];
      if (lin?.isInLawDinhXuan) inLawCount += 1;
      else if (lin?.isMaternalDinhXuan) maternalCount += 1;
      else if (lin?.isFormerInLawDinhXuan) formerInLawCount += 1;
      else if (inLawParentIdSet.has(m.id)) inLawParentCount += 1;
      else if (maternalInLawIdSet.has(m.id)) maternalInLawCount += 1;
      else if (otherExtIdSet.has(m.id)) otherExternalCount += 1;
      else otherExternalCount += 1;
    }

    familyClusters.push({
      id: raw.id,
      surname,
      title,
      bridgeNote,
      isSplitSubBranch: raw.isSplitSubBranch,
      parentClusterId: raw.parentClusterId,
      parentClusterTitle: raw.parentClusterTitle,
      anchorMemberId: anchor.id,
      total: membersInCluster.length,
      living: membersInCluster.filter((m) => m.isLiving).length,
      deceased: membersInCluster.filter((m) => !m.isLiving).length,
      inLawCount,
      maternalCount,
      inLawParentCount,
      maternalInLawCount,
      otherExternalCount,
      formerInLawCount,
      members: membersInCluster,
    });
  }

  familyClusters.sort(
    (a, b) =>
      b.total - a.total ||
      Number(a.isSplitSubBranch) - Number(b.isSplitSubBranch) ||
      a.title.localeCompare(b.title, 'vi')
  );

  // Build compact singletonSummary
  const sortedSingletons = sortClusterMembers(singletonMembersList);
  const singletonSurnameCounts = new Map<string, number>();
  for (const m of sortedSingletons) {
    const s = surnameOf.get(m.id) ?? 'Chưa rõ họ';
    singletonSurnameCounts.set(s, (singletonSurnameCounts.get(s) ?? 0) + 1);
  }
  const topSingletonSurnames = [...singletonSurnameCounts.entries()]
    .map(([surname, count]) => ({ surname, count }))
    .sort((a, b) => b.count - a.count || a.surname.localeCompare(b.surname, 'vi'));

  const singletonSummary: ExternalSingletonSummary = {
    total: sortedSingletons.length,
    living: sortedSingletons.filter((m) => m.isLiving).length,
    deceased: sortedSingletons.filter((m) => !m.isLiving).length,
    distinctSurnameCount: topSingletonSurnames.length,
    topSurnames: topSingletonSurnames,
    members: sortedSingletons,
  };

  const bySurname: ExternalSurnameStatRow[] = [...surnameMap.entries()]
    .map(([surname, data]) => {
      const sortedMembers = sortClusterMembers(data.members);
      const distinctClusters = new Set(
        sortedMembers.map((m) => memberClusterKey.get(m.id) ?? `SINGLETON_${m.id}`)
      );
      return {
        surname,
        total: sortedMembers.length,
        living: sortedMembers.filter((m) => m.isLiving).length,
        deceased: sortedMembers.filter((m) => !m.isLiving).length,
        inLawCount: data.inLawCount,
        maternalCount: data.maternalCount,
        inLawFamilyCount: data.inLawFamilyCount,
        formerInLawCount: data.formerInLawCount,
        clusterCount: distinctClusters.size,
        members: sortedMembers,
      };
    })
    .sort((a, b) => b.total - a.total || a.surname.localeCompare(b.surname, 'vi'));

  const byMaternalGeneration: MaternalGenStatRow[] = [...matGenMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([maternalDoi, list]) => ({
      maternalDoi,
      label: `Đời ${maternalDoi} (Ngoại)`,
      total: list.length,
      living: list.filter((m) => m.isLiving).length,
      male: list.filter((m) => m.gender === 'male').length,
      female: list.filter((m) => m.gender === 'female').length,
      members: list,
    }));

  const byProvince: ExternalProvinceRow[] = [...provMap.entries()]
    .map(([province, list]) => ({
      province,
      total: list.length,
      living: list.filter((m) => m.isLiving).length,
      members: list,
    }))
    .sort((a, b) => {
      if (a.province === 'Chưa cập nhật') return 1;
      if (b.province === 'Chưa cập nhật') return -1;
      return b.total - a.total || a.province.localeCompare(b.province, 'vi');
    });

  // Loại Cựu Dâu/Rể đã ly hôn khỏi danh sách mừng thọ Thông gia & Hệ Ngoại
  const longevityEligibleExternal = allConnectedMembers.filter(
    (m) => !lineageMap[m.id]?.isFormerInLawDinhXuan
  );
  const longevity = computeDualLongevityReport(longevityEligibleExternal, referenceYear);

  return {
    totalConnected: allConnectedMembers.length,
    livingCount: allConnectedMembers.filter((m) => m.isLiving).length,
    deceasedCount: allConnectedMembers.filter((m) => !m.isLiving).length,
    maleCount: allConnectedMembers.filter((m) => m.gender === 'male').length,
    femaleCount: allConnectedMembers.filter((m) => m.gender === 'female').length,
    maternalDescendants,
    maternalInLaws,
    inLawParents,
    formerInLaws,
    otherExternalRelatives,
    allConnectedMembers,
    familyClusters,
    singletonSummary,
    bySurname,
    byMaternalGeneration,
    byProvince,
    longevity,
  };
}

// ============================================================================
// 4. MÔ HÌNH PHÂN LOẠI 4 TRỤC DÙNG CHUNG (HUYẾT THỐNG · VAI TRÒ · TRẠNG THÁI · HỌ GỐC)
// ============================================================================

/** Trục 1: Quan hệ huyết thống với dòng họ gốc (Đinh Xuân) */
export type BloodlineAxis =
  | 'patrilineal' // Nội tộc (Phụ hệ — con trai, con gái, cháu nội dòng cha Đinh Xuân)
  | 'maternal'    // Ngoại hệ (Mẫu hệ — con, cháu sinh ra từ con gái Đinh Xuân)
  | 'non_blood';  // Không cùng huyết thống (Dâu, Rể, Cựu Dâu/Rể, Thông gia, Ngoại tộc xa, Chưa nối cây)

/** Trục 2: Vai trò với dòng họ */
export type MemberKinshipRole =
  | 'blood'            // Chính tộc Đinh Xuân (Nội tộc Phụ hệ)
  | 'in_law'           // Dâu / Rể trực tiếp Đinh Xuân (đang kết hôn / góa)
  | 'former_in_law'    // Cựu Dâu / Cựu Rể đã ly hôn (giữ liên kết trên cây, loại khỏi thống kê & lịch hiện tại)
  | 'maternal'         // Cháu ngoại (con/cháu của con gái Đinh Xuân)
  | 'in_law_parent'    // Ông bà Thông gia trực tiếp (cha/mẹ của Dâu/Rể Đinh Xuân)
  | 'maternal_in_law'  // Dâu / Rể nhánh ngoại (vợ/chồng của cháu ngoại)
  | 'distant_external' // Ngoại tộc xa (anh/chị/em, họ hàng mở rộng bên thông gia / bên ngoại)
  | 'unlinked';        // Hồ sơ độc lập, chưa nối vào cây gia phả Đinh Xuân

/** Trục 3A (Độc lập): Tình trạng sinh / tử */
export type LivingStatusAxis = 'living' | 'deceased';

/** Trục 3B (Độc lập): Trạng thái hôn nhân / Gia tộc (không bị ghi đè bởi sinh/tử) */
export type FamilyStatusAxis =
  | 'married_out' // Xuất giá (Con gái Nội tộc đã kết hôn — giữ kể cả khi đã khuất hoặc góa)
  | 'married'     // Đang kết hôn
  | 'widowed'     // Góa
  | 'divorced'    // Đã ly hôn
  | 'single';     // Chưa kết hôn / chưa ghi nhận hôn nhân

export type TimelineKinshipScope =
  | 'clan_family'         // Mặc định: Chính tộc + Dâu/Rể trực tiếp (gọn sạch, đúng chuẩn dòng họ)
  | 'clan_plus_maternal'  // Gộp nhanh Cháu ngoại: Chính tộc + Dâu/Rể + Cháu ngoại (Mẫu hệ)
  | 'clan_plus_close_ext' // Mở rộng: thêm Cháu ngoại & Ông bà Thông gia trực tiếp (vẫn ẩn ngoại tộc xa & Cựu Dâu/Rể)
  | 'all_records';        // Toàn sổ (gồm cả Cựu Dâu/Rể, ngoại tộc xa & hồ sơ chưa nối cây để BQT đối soát)

export interface MemberKinshipClassification {
  /** Trục 1: Huyết thống */
  bloodline: BloodlineAxis;
  bloodlineLabel: string;
  /** Trục 2: Vai trò với dòng họ */
  role: MemberKinshipRole;
  /** Nhãn phân biệt ngắn gọn để hiển thị badge */
  badgeLabel: string;
  /** Chú thích quan hệ chi tiết (VD: "Rể họ Đinh Xuân · Chồng bà Đinh Thị Hường") */
  relationNote: string;
  /** Trục 3A: Tình trạng sinh / tử độc lập */
  livingStatus: LivingStatusAxis;
  /** Trục 3B: Trạng thái hôn nhân / gia tộc độc lập */
  familyStatus: FamilyStatusAxis;
  familyStatusLabel: string;
  /** true nếu là con gái Nội tộc Đinh Xuân đã xuất giá (kể cả đã khuất hay góa) */
  isMarriedOutDaughter: boolean;
  /** Trục 4A: Họ gốc / Dòng họ xuất thân (VD: "Họ Đinh Xuân" hoặc "Họ Tưởng") */
  originClanLabel: string;
  /** Trục 4B: Chi nhánh gắn kết trong Đinh Xuân (VD: "Nhánh Vũng Tàu" qua hôn phối hoặc chi nội) */
  affiliatedBranchLabel: string;
  /** Nhãn Đời an toàn (không gán nhầm Đời 1–2 nội tộc cho bên ngoại) */
  safeDoiLabel: string;
  /** Nhãn Chi nhánh / Họ gốc an toàn (KHÔNG BAO GIỜ gán "Đinh Xuân" cho Dâu/Rể hoặc Ngoại tộc) */
  safeBranchLabel: string;
  /** Có phải Cựu Dâu/Rể, ngoại tộc xa hoặc chưa nối cây cần mặc định bỏ qua không */
  isDistantOrUnlinked: boolean;
}

export function matchesKinshipScope(
  role: MemberKinshipRole,
  scope: TimelineKinshipScope
): boolean {
  if (scope === 'all_records') return true;
  if (scope === 'clan_family') {
    return role === 'blood' || role === 'in_law';
  }
  if (scope === 'clan_plus_maternal') {
    return role === 'blood' || role === 'in_law' || role === 'maternal';
  }
  // 'clan_plus_close_ext': Chính tộc + Dâu/Rể + Cháu ngoại + Ông bà Thông gia trực tiếp
  return (
    role === 'blood' ||
    role === 'in_law' ||
    role === 'maternal' ||
    role === 'in_law_parent'
  );
}

/**
 * Classifies every active member using the unified 4-Axis Genealogy Model:
 * 1) Bloodline (Nội tộc Phụ hệ / Ngoại hệ Mẫu hệ / Không cùng huyết thống)
 * 2) Role (Chính tộc / Dâu-Rể / Cựu Dâu-Rể / Cháu ngoại / Ông bà Thông gia / Dâu-Rể nhánh ngoại / Ngoại tộc xa / Chưa nối cây)
 * 3) Independent Statuses: Living/Deceased + Family/Marriage Status (including Xuất giá for married Nội tộc daughters)
 * 4) Origin Clan vs Affiliated Branch (strictly prevents default "Đinh Xuân" from appearing on Rể/Dâu/External profiles)
 */
export function classifyAllMembersKinship(
  members: Member[],
  marriages: Marriage[],
  lineageMap: Record<string, LineageInfo> = {}
): Record<string, MemberKinshipClassification> {
  const active = getActiveMembers(members);
  const byId = new Map(active.map((m) => [m.id, m]));
  const hasDxClan = hasIdentifiedDinhXuanClan(lineageMap);

  const isDivorcedStatus = (status?: string) => {
    const s = normalizeTextVi(status ?? '').trim();
    return s === 'divorced' || s === 'ly hon' || s === 'da ly hon' || s === 'ly than';
  };

  const isWidowedStatus = (status?: string) => {
    const s = normalizeTextVi(status ?? '').trim();
    return s === 'widowed' || s === 'goa' || s === 'goa phu' || s === 'goa chong' || s === 'goa vo';
  };

  interface SpouseEdge {
    spouseId: string;
    divorced: boolean;
    widowed: boolean;
  }

  // Build spouse edges, undirected graph, and parent->children lookup
  const spouseAdj = new Map<string, Set<string>>();
  const spouseEdgesByMember = new Map<string, SpouseEdge[]>();
  const undirectedAdj = new Map<string, Set<string>>();
  const childrenByParent = new Map<string, Member[]>();

  for (const m of active) {
    undirectedAdj.set(m.id, new Set());
    spouseEdgesByMember.set(m.id, []);
  }

  const linkUndirected = (a?: string, b?: string) => {
    if (!a || !b || a === b || !byId.has(a) || !byId.has(b)) return;
    undirectedAdj.get(a)!.add(b);
    undirectedAdj.get(b)!.add(a);
  };

  const recordEdge = (a: string, b: string, divorced: boolean, widowed: boolean) => {
    if (!a || !b || a === b || !byId.has(a) || !byId.has(b)) return;
    if (!spouseAdj.has(a)) spouseAdj.set(a, new Set());
    if (!spouseAdj.has(b)) spouseAdj.set(b, new Set());
    spouseAdj.get(a)!.add(b);
    spouseAdj.get(b)!.add(a);
    linkUndirected(a, b);

    const addOne = (owner: string, target: string) => {
      const list = spouseEdgesByMember.get(owner)!;
      const existing = list.find((e) => e.spouseId === target);
      if (existing) {
        if (!divorced) existing.divorced = false;
        if (widowed) existing.widowed = true;
      } else {
        list.push({ spouseId: target, divorced, widowed });
      }
    };
    addOne(a, b);
    addOne(b, a);
  };

  for (const mr of marriages) {
    recordEdge(mr.husbandId, mr.wifeId, isDivorcedStatus(mr.status), isWidowedStatus(mr.status));
  }

  for (const m of active) {
    if (m.fatherId && byId.has(m.fatherId)) {
      const list = childrenByParent.get(m.fatherId) ?? [];
      list.push(m);
      childrenByParent.set(m.fatherId, list);
      linkUndirected(m.id, m.fatherId);
    }
    if (m.motherId && byId.has(m.motherId)) {
      const list = childrenByParent.get(m.motherId) ?? [];
      list.push(m);
      childrenByParent.set(m.motherId, list);
      linkUndirected(m.id, m.motherId);
    }
    for (const sid of m.spouseIds ?? []) {
      // Only synthesize a legacy 'married' edge if no explicit Marriage record exists between (m.id, sid)
      const alreadyRecorded = spouseEdgesByMember
        .get(m.id)
        ?.some((e) => e.spouseId === sid);
      if (!alreadyRecorded) {
        recordEdge(m.id, sid, false, false);
      }
    }
  }

  // BFS from all Đinh Xuân blood & active in-law members to distinguish connected external vs truly unlinked
  const connectedToClan = new Set<string>();
  if (hasDxClan) {
    const queue: string[] = [];
    for (const m of active) {
      const lin = lineageMap[m.id];
      if (lin?.isBloodDinhXuan || lin?.isInLawDinhXuan) {
        connectedToClan.add(m.id);
        queue.push(m.id);
      }
    }
    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      for (const nxt of undirectedAdj.get(curr) ?? []) {
        if (!connectedToClan.has(nxt)) {
          connectedToClan.add(nxt);
          queue.push(nxt);
        }
      }
    }
  }

  const resolveFamilyStatus = (
    m: Member,
    isBloodDx: boolean
  ): {
    familyStatus: FamilyStatusAxis;
    familyStatusLabel: string;
    isMarriedOutDaughter: boolean;
  } => {
    const edges = spouseEdgesByMember.get(m.id) ?? [];
    if (edges.length === 0) {
      return {
        familyStatus: 'single',
        familyStatusLabel: 'Chưa kết hôn',
        isMarriedOutDaughter: false,
      };
    }

    const activeOrWidowed = edges.filter((e) => !e.divorced);
    if (isBloodDx && m.gender === 'female') {
      if (activeOrWidowed.length > 0) {
        return {
          familyStatus: 'married_out',
          familyStatusLabel: 'Xuất giá',
          isMarriedOutDaughter: true,
        };
      }
      return {
        familyStatus: 'divorced',
        familyStatusLabel: 'Đã ly hôn',
        isMarriedOutDaughter: false,
      };
    }

    if (activeOrWidowed.length > 0) {
      const hasLivingNonWidowed = activeOrWidowed.some((e) => {
        if (e.widowed) return false;
        const sp = byId.get(e.spouseId);
        return sp ? sp.isLiving : true;
      });
      if (!hasLivingNonWidowed && m.isLiving) {
        return {
          familyStatus: 'widowed',
          familyStatusLabel: 'Góa',
          isMarriedOutDaughter: false,
        };
      }
      return {
        familyStatus: 'married',
        familyStatusLabel: 'Đang kết hôn',
        isMarriedOutDaughter: false,
      };
    }

    return {
      familyStatus: 'divorced',
      familyStatusLabel: 'Đã ly hôn',
      isMarriedOutDaughter: false,
    };
  };

  const out: Record<string, MemberKinshipClassification> = {};

  for (const m of active) {
    const lin = lineageMap[m.id];
    const birthYear = getMemberBirthYear(m);
    const displayBranch = getDisplayBranchLabel(m, lin, hasDxClan);
    const externalSurname = extractExternalSurnameLabel(m, lin);
    const livingStatus: LivingStatusAxis = m.isLiving ? 'living' : 'deceased';
    const spouseViaTags = (lin?.customTags ?? [])
      .filter((t) => t.viaSpouse)
      .map((t) => t.name);

    // Fallback when no Đinh Xuân root tag exists (e.g. minimal unit-test fixtures)
    if (!hasDxClan) {
      const effDoi = lin?.effectiveDoi ?? m.generation;
      const isHistoricalFounder = effDoi === 1 && (birthYear === null || birthYear <= 1920);
      const isGen2Builder = effDoi === 2 && (birthYear === null || birthYear <= 1935);
      const isAncestral = !m.isLiving && (effDoi <= 5 || (birthYear !== null && birthYear < 1920));
      const note = isHistoricalFounder
        ? 'Thủy tổ khai cơ dòng họ'
        : isGen2Builder
          ? 'Thế hệ Đời 2 gây dựng chi phái'
          : isAncestral
            ? `Tiền nhân Đời ${effDoi}`
            : m.isLiving
              ? `Thành viên Đời ${effDoi}`
              : `Thành viên Đời ${effDoi} (đã khuất)`;
      const fStatus = resolveFamilyStatus(m, true);

      out[m.id] = {
        bloodline: 'patrilineal',
        bloodlineLabel: 'Nội tộc (Phụ hệ)',
        role: 'blood',
        badgeLabel: fStatus.isMarriedOutDaughter ? `Đời ${effDoi} · Xuất giá` : `Đời ${effDoi}`,
        relationNote: note,
        livingStatus,
        ...fStatus,
        originClanLabel: displayBranch || m.branch || 'Đinh Xuân',
        affiliatedBranchLabel: displayBranch || m.branch || '',
        safeDoiLabel: lin?.doiLabel ?? `Đời ${effDoi}`,
        safeBranchLabel: displayBranch || m.branch || '',
        isDistantOrUnlinked: false,
      };
      continue;
    }

    // 1. Chính tộc Đinh Xuân (Nội tộc · Phụ hệ — bao gồm cả con gái đã xuất giá)
    if (lin?.isBloodDinhXuan) {
      const effDoi = lin.effectiveDoi ?? m.generation;
      const isHistoricalFounder = effDoi === 1 && (birthYear === null || birthYear <= 1920);
      const isGen2Builder = effDoi === 2 && (birthYear === null || birthYear <= 1935);
      const isAncestral = !m.isLiving && (effDoi <= 5 || (birthYear !== null && birthYear < 1920));
      const fStatus = resolveFamilyStatus(m, true);

      const baseNote = isHistoricalFounder
        ? 'Thủy tổ khai cơ dòng họ Đinh Xuân'
        : isGen2Builder
          ? 'Thế hệ Đời 2 gây dựng chi phái'
          : isAncestral
            ? `Tiền nhân chính tộc Đời ${effDoi}`
            : m.isLiving
              ? `Chính tộc Đời ${effDoi}`
              : `Chính tộc Đời ${effDoi} (đã khuất)`;
      const relationNote =
        fStatus.isMarriedOutDaughter && !isHistoricalFounder && !isGen2Builder
          ? `${baseNote} · Xuất giá`
          : baseNote;

      out[m.id] = {
        bloodline: 'patrilineal',
        bloodlineLabel: 'Nội tộc (Phụ hệ)',
        role: 'blood',
        badgeLabel: fStatus.isMarriedOutDaughter
          ? `Nội tộc Đời ${effDoi} · Xuất giá`
          : `Chính tộc Đời ${effDoi}`,
        relationNote,
        livingStatus,
        ...fStatus,
        originClanLabel: 'Họ Đinh Xuân',
        affiliatedBranchLabel: displayBranch || 'Đinh Xuân',
        safeDoiLabel: lin.doiLabel || `Đời ${effDoi}`,
        safeBranchLabel: displayBranch || 'Đinh Xuân',
        isDistantOrUnlinked: false,
      };
      continue;
    }

    // 2. Dâu / Rể trực tiếp Đinh Xuân (đang kết hôn hoặc góa)
    if (lin?.isInLawDinhXuan) {
      const activeBloodSpouses = (spouseEdgesByMember.get(m.id) ?? [])
        .filter((e) => !e.divorced)
        .map((e) => byId.get(e.spouseId))
        .filter((sp): sp is Member => Boolean(sp && lineageMap[sp.id]?.isBloodDinhXuan));
      const primarySpouse = activeBloodSpouses[0];
      const isWife = m.gender === 'female';
      const titleWord = isWife ? 'Dâu họ Đinh Xuân' : 'Rể họ Đinh Xuân';
      const spouseLink = primarySpouse
        ? `${isWife ? 'Vợ ông' : 'Chồng bà'} ${primarySpouse.fullName}`
        : '';
      const effDoi = lin.effectiveDoi ?? primarySpouse?.generation ?? m.generation;
      const fStatus = resolveFamilyStatus(m, false);

      const spouseSubBranch =
        primarySpouse && primarySpouse.branch && !isDefaultDinhXuanBranchLabel(primarySpouse.branch)
          ? primarySpouse.branch.trim()
          : '';
      const affiliatedBranchLabel = spouseViaTags[0] || spouseSubBranch || '';

      out[m.id] = {
        bloodline: 'non_blood',
        bloodlineLabel: 'Không cùng huyết thống (Hôn nhân)',
        role: 'in_law',
        badgeLabel: isWife ? 'Dâu Đinh Xuân' : 'Rể Đinh Xuân',
        relationNote: [titleWord, spouseLink].filter(Boolean).join(' · '),
        livingStatus,
        ...fStatus,
        originClanLabel: externalSurname,
        affiliatedBranchLabel,
        safeDoiLabel: lin.doiLabel || `Đời ${effDoi} (${isWife ? 'Dâu' : 'Rể'})`,
        // KHÔNG BAO GIỜ gán "Đinh Xuân" cho Rể/Dâu — hiển thị Họ gốc (VD: "Họ Tưởng")
        safeBranchLabel: displayBranch || externalSurname,
        isDistantOrUnlinked: false,
      };
      continue;
    }

    // 2B. Cựu Dâu / Cựu Rể (đã ly hôn — giữ liên kết trên cây, tách khỏi phạm vi sinh hoạt hiện tại)
    if (lin?.isFormerInLawDinhXuan) {
      const formerSpouses = (spouseEdgesByMember.get(m.id) ?? [])
        .map((e) => byId.get(e.spouseId))
        .filter((sp): sp is Member => Boolean(sp && lineageMap[sp.id]?.isBloodDinhXuan));
      const primaryFormer = formerSpouses[0];
      const isWife = m.gender === 'female';
      const roleTitle = isWife ? 'Cựu Dâu Đinh Xuân' : 'Cựu Rể Đinh Xuân';
      const spouseLink = primaryFormer
        ? `Từng kết hôn với ${primaryFormer.fullName}`
        : 'Đã ly hôn';
      const fStatus = resolveFamilyStatus(m, false);

      out[m.id] = {
        bloodline: 'non_blood',
        bloodlineLabel: 'Không cùng huyết thống (Cựu hôn nhân)',
        role: 'former_in_law',
        badgeLabel: isWife ? 'Cựu Dâu' : 'Cựu Rể',
        relationNote: `${roleTitle} · ${spouseLink}`,
        livingStatus,
        ...fStatus,
        originClanLabel: externalSurname,
        affiliatedBranchLabel: '',
        safeDoiLabel: lin.doiLabel || (isWife ? 'Cựu Dâu' : 'Cựu Rể'),
        safeBranchLabel: displayBranch || externalSurname,
        isDistantOrUnlinked: true,
      };
      continue;
    }

    // 3. Cháu ngoại (Hậu duệ mẫu hệ Đinh Xuân — mang huyết thống Đinh Xuân qua dòng mẹ)
    if (lin?.isMaternalDinhXuan) {
      const mother = m.motherId ? byId.get(m.motherId) : undefined;
      const father = m.fatherId ? byId.get(m.fatherId) : undefined;
      const maternalParent =
        mother && (lineageMap[mother.id]?.isBloodDinhXuan || lineageMap[mother.id]?.isMaternalDinhXuan)
          ? `Con bà ${mother.fullName}`
          : father && lineageMap[father.id]?.isMaternalDinhXuan
            ? `Con ông ${father.fullName}`
            : '';
      const matDoi = lin.maternalDoi;
      const safeDoi = matDoi ? `Đời ${matDoi} (Ngoại)` : 'Hệ Ngoại';
      const fStatus = resolveFamilyStatus(m, false);

      out[m.id] = {
        bloodline: 'maternal',
        bloodlineLabel: 'Ngoại hệ (Mẫu hệ · Cháu ngoại)',
        role: 'maternal',
        badgeLabel: 'Cháu ngoại',
        relationNote: ['Cháu ngoại họ Đinh Xuân', maternalParent].filter(Boolean).join(' · '),
        livingStatus,
        ...fStatus,
        originClanLabel: externalSurname,
        affiliatedBranchLabel: '',
        safeDoiLabel: safeDoi,
        safeBranchLabel: displayBranch || externalSurname,
        isDistantOrUnlinked: false,
      };
      continue;
    }

    // 4. Phân tách bên ngoại kết nối (Ông bà Thông gia / Dâu-Rể nhánh ngoại / Ngoại tộc xa) vs Chưa nối cây
    const fStatus = resolveFamilyStatus(m, false);

    if (!connectedToClan.has(m.id)) {
      out[m.id] = {
        bloodline: 'non_blood',
        bloodlineLabel: 'Chưa xác định (Độc lập)',
        role: 'unlinked',
        badgeLabel: 'Chưa nối cây',
        relationNote: 'Hồ sơ độc lập (chưa nối quan hệ về dòng họ Đinh Xuân)',
        livingStatus,
        ...fStatus,
        originClanLabel: externalSurname,
        affiliatedBranchLabel: '',
        safeDoiLabel: 'Hồ sơ độc lập',
        safeBranchLabel: displayBranch || externalSurname,
        isDistantOrUnlinked: true,
      };
      continue;
    }

    const inLawKids = (childrenByParent.get(m.id) ?? []).filter((kid) =>
      Boolean(lineageMap[kid.id]?.isInLawDinhXuan)
    );
    if (inLawKids.length > 0) {
      const kid = inLawKids[0];
      const kidRole = kid.gender === 'female' ? 'Dâu Đinh Xuân' : 'Rể Đinh Xuân';
      const parentWord = m.gender === 'female' ? 'Thân mẫu của' : 'Thân phụ của';
      out[m.id] = {
        bloodline: 'non_blood',
        bloodlineLabel: 'Không cùng huyết thống (Thông gia)',
        role: 'in_law_parent',
        badgeLabel: 'Ông bà Thông gia',
        relationNote: `Ông bà Thông gia · ${parentWord} ${kid.fullName} (${kidRole})`,
        livingStatus,
        ...fStatus,
        originClanLabel: externalSurname,
        affiliatedBranchLabel: '',
        safeDoiLabel: 'Thông gia',
        safeBranchLabel: displayBranch || externalSurname,
        isDistantOrUnlinked: false,
      };
      continue;
    }

    const matSpouses = [...(spouseAdj.get(m.id) ?? [])]
      .map((sid) => byId.get(sid))
      .filter((sp): sp is Member => Boolean(sp && lineageMap[sp.id]?.isMaternalDinhXuan));
    if (matSpouses.length > 0) {
      const sp = matSpouses[0];
      const spWord = m.gender === 'female' ? 'Vợ của' : 'Chồng của';
      out[m.id] = {
        bloodline: 'non_blood',
        bloodlineLabel: 'Không cùng huyết thống (Nhánh ngoại)',
        role: 'maternal_in_law',
        badgeLabel: 'Dâu/Rể nhánh ngoại',
        relationNote: `Dâu/Rể nhánh ngoại · ${spWord} ${sp.fullName} (Cháu ngoại)`,
        livingStatus,
        ...fStatus,
        originClanLabel: externalSurname,
        affiliatedBranchLabel: '',
        safeDoiLabel: 'Nhánh ngoại',
        safeBranchLabel: displayBranch || externalSurname,
        isDistantOrUnlinked: true,
      };
      continue;
    }

    // 5. Ngoại tộc xa (anh/chị/em bên nhà thông gia, họ hàng mở rộng bên ngoại)
    out[m.id] = {
      bloodline: 'non_blood',
      bloodlineLabel: 'Không cùng huyết thống (Ngoại tộc xa)',
      role: 'distant_external',
      badgeLabel: 'Ngoại tộc xa',
      relationNote: `Thân nhân mở rộng bên ngoại (${externalSurname})`,
      livingStatus,
      ...fStatus,
      originClanLabel: externalSurname,
      affiliatedBranchLabel: '',
      safeDoiLabel: 'Bên ngoại',
      safeBranchLabel: displayBranch || externalSurname,
      isDistantOrUnlinked: true,
    };
  }

  return out;
}

