import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClanTag, Marriage, Member, TagAssignment } from '../types/genealogy';
import { analyzeKinshipV6 } from './kinship';
import {
  computeClanStatsSummary,
  computeIsolatedMemberIds,
  computeLineageAndTagsMap,
  evaluateDirectoryFilters,
  matchMemberSmartSearch,
} from './lineage';

function mkMember(partial: Partial<Member> & Pick<Member, 'id' | 'fullName' | 'gender'>): Member {
  return {
    generation: 1,
    branch: 'Chi Trưởng',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    ...partial,
  };
}

function mkMarriage(
  id: string,
  husbandId: string,
  wifeId: string,
  status: Marriage['status'] = 'married',
  order = 1
): Marriage {
  return {
    id,
    husbandId,
    wifeId,
    status,
    order,
    visibility: 'public',
  };
}

/**
 * Rich multi-generation synthetic fixture exercising all 7 kinship tiers + Nghệ An rules:
 * Gen 1 (Thủy tổ): G1_M (1870) + G1_F (1872)
 * Gen 2:
 *   - G2_BRO_OLD (1900, male) + G2_BRO_OLD_W (1902, female)
 *   - G2_DAD (1905, male) + G2_MOM (1908, female)
 *   - G2_SIS (1910, female) + G2_SIS_H (1909, male)
 * Gen 3:
 *   - G3_PAT_UNCLE_OLD (1930, male, father G2_DAD) + G3_PAT_UNCLE_OLD_W (1932)
 *   - G3_DAD (1935, male, father G2_DAD) + G3_MOM (1938, female)
 *   - G3_PAT_UNCLE_YNG (1940, male, father G2_DAD) + G3_PAT_UNCLE_YNG_W (1942)
 *   - G3_PAT_AUNT (1943, female, father G2_DAD) + G3_PAT_AUNT_H (1941, male)
 *   - G3_COUSIN_M (1928, male, father G2_BRO_OLD)
 *   - Maternal family of G3_MOM (parents M_GP_M 1910 + M_GP_F 1912):
 *     - G3_MAT_UNCLE_OLD (1934, male) + G3_MAT_UNCLE_OLD_W (1936, female)
 *     - G3_MAT_AUNT_OLD (1936, female) + G3_MAT_AUNT_OLD_H (1935, male)
 *     - G3_MAT_UNCLE_YNG (1941, male) + G3_MAT_UNCLE_YNG_W (1943, female)
 *     - G3_MAT_AUNT_YNG (1944, female) + G3_MAT_AUNT_YNG_H (1942, male)
 *   - In-law parents of G4_ME's spouse (G4_WIFE's father SUI_DAD 1936 & mother SUI_MOM 1939)
 * Gen 4:
 *   - G4_BRO_OLD (1960, male, father G3_DAD, mother G3_MOM) + G4_BRO_OLD_W (1962, female)
 *   - G4_ME (1965, male, father G3_DAD, mother G3_MOM) + G4_WIFE (1967, female, father SUI_DAD, mother SUI_MOM)
 *   - G4_SIS_YNG (1968, female, father G3_DAD, mother G3_MOM) + G4_SIS_YNG_H (1966, male)
 *   - G4_SIS_YNG2 (1970, female, father G3_DAD, mother G3_MOM) + G4_SIS_YNG2_H (1969, male)
 *   - G4_HALF_BRO (1972, male, father G3_DAD, mother G3_WIFE2)
 *   - G4_ADOPTED (1975, male, father G3_DAD, fatherRelation 'nuoi')
 *   - G4_STEP_CHILD (1976, female, mother G3_MOM, father G3_STEP_DAD, fatherRelation 'ke')
 *   - G4_COUSIN_SENIOR (1970, male, father G3_PAT_UNCLE_OLD) — younger by age than G4_ME (1965), yet SENIOR by branch!
 *   - G4_COUSIN_JUNIOR (1962, female, father G3_PAT_UNCLE_YNG) — older by age than G4_ME, yet JUNIOR by branch!
 *   - G4_EX_WIFE (1966, female) divorced from G4_ME
 *   - G4_NO_YEAR_A & G4_NO_YEAR_B (siblings with no birthYear)
 * Gen 5:
 *   - G5_SON (1992, male, father G4_ME, mother G4_WIFE) + G5_SON_W (1994, female)
 *   - G5_DAU (1995, female, father G4_ME, mother G4_WIFE)
 *   - G5_MAT_CHILD (1996, male, mother G4_SIS_YNG, father G4_SIS_YNG_H) -> Đời 5 (Ngoại)
 * Gen 6:
 *   - G6_GRANDSON (2020, male, father G5_SON, mother G5_SON_W)
 * Isolated:
 *   - ISO_1 (1980, male, no links)
 */
function buildFixture() {
  const members: Member[] = [
    mkMember({ id: 'G1_M', fullName: 'Đinh Xuân Thủy Tổ', gender: 'male', generation: 1, birthYear: 1870, isLiving: false }),
    mkMember({ id: 'G1_F', fullName: 'Nguyễn Thị Tổ Bà', gender: 'female', generation: 1, birthYear: 1872, isLiving: false }),

    mkMember({ id: 'G2_BRO_OLD', fullName: 'Đinh Xuân Bá', gender: 'male', generation: 2, birthYear: 1900, fatherId: 'G1_M', motherId: 'G1_F', isLiving: false }),
    mkMember({ id: 'G2_BRO_OLD_W', fullName: 'Lê Thị Bá', gender: 'female', generation: 2, birthYear: 1902, isLiving: false }),
    mkMember({ id: 'G2_DAD', fullName: 'Đinh Xuân Ông Nội', gender: 'male', generation: 2, birthYear: 1905, fatherId: 'G1_M', motherId: 'G1_F', isLiving: false }),
    mkMember({ id: 'G2_MOM', fullName: 'Trần Thị Bà Nội', gender: 'female', generation: 2, birthYear: 1908, isLiving: false }),
    mkMember({ id: 'G2_SIS', fullName: 'Đinh Thị Bà Cô', gender: 'female', generation: 2, birthYear: 1910, fatherId: 'G1_M', motherId: 'G1_F', isLiving: false }),
    mkMember({ id: 'G2_SIS_H', fullName: 'Phạm Văn Ông Dượng', gender: 'male', generation: 2, birthYear: 1909, isLiving: false }),

    mkMember({ id: 'M_GP_M', fullName: 'Hồ Văn Ông Ngoại', gender: 'male', generation: 2, birthYear: 1910, isLiving: false }),
    mkMember({ id: 'M_GP_F', fullName: 'Võ Thị Bà Ngoại', gender: 'female', generation: 2, birthYear: 1912, isLiving: false }),

    mkMember({ id: 'G3_PAT_UNCLE_OLD', fullName: 'Đinh Xuân Bác', gender: 'male', generation: 3, birthYear: 1930, fatherId: 'G2_DAD', motherId: 'G2_MOM', isLiving: false }),
    mkMember({ id: 'G3_PAT_UNCLE_OLD_W', fullName: 'Phan Thị Bác Gái', gender: 'female', generation: 3, birthYear: 1932, isLiving: true }),
    mkMember({ id: 'G3_DAD', fullName: 'Đinh Xuân Cha', gender: 'male', generation: 3, birthYear: 1935, fatherId: 'G2_DAD', motherId: 'G2_MOM', isLiving: true }),
    mkMember({ id: 'G3_MOM', fullName: 'Hồ Thị Mẹ', gender: 'female', generation: 3, birthYear: 1938, fatherId: 'M_GP_M', motherId: 'M_GP_F', isLiving: true }),
    mkMember({ id: 'G3_WIFE2', fullName: 'Bùi Thị Hai', gender: 'female', generation: 3, birthYear: 1945, isLiving: true }),
    mkMember({ id: 'G3_STEP_DAD', fullName: 'Đặng Văn Dượng Kế', gender: 'male', generation: 3, birthYear: 1937, isLiving: true }),
    mkMember({ id: 'G3_PAT_UNCLE_YNG', fullName: 'Đinh Xuân Chú', gender: 'male', generation: 3, birthYear: 1940, fatherId: 'G2_DAD', motherId: 'G2_MOM', isLiving: true }),
    mkMember({ id: 'G3_PAT_UNCLE_YNG_W', fullName: 'Hoàng Thị Thím', gender: 'female', generation: 3, birthYear: 1942, isLiving: true }),
    mkMember({ id: 'G3_PAT_AUNT', fullName: 'Đinh Thị O', gender: 'female', generation: 3, birthYear: 1943, fatherId: 'G2_DAD', motherId: 'G2_MOM', isLiving: true }),
    mkMember({ id: 'G3_PAT_AUNT_H', fullName: 'Vũ Văn Dượng O', gender: 'male', generation: 3, birthYear: 1941, isLiving: true }),
    mkMember({ id: 'G3_COUSIN_M', fullName: 'Đinh Xuân Bác Họ', gender: 'male', generation: 3, birthYear: 1928, fatherId: 'G2_BRO_OLD', motherId: 'G2_BRO_OLD_W', isLiving: false }),

    mkMember({ id: 'G3_MAT_UNCLE_OLD', fullName: 'Hồ Văn Cậu Lớn', gender: 'male', generation: 3, birthYear: 1934, fatherId: 'M_GP_M', motherId: 'M_GP_F', isLiving: true }),
    mkMember({ id: 'G3_MAT_UNCLE_OLD_W', fullName: 'Ngô Thị Mợ Lớn', gender: 'female', generation: 3, birthYear: 1936, isLiving: true }),
    mkMember({ id: 'G3_MAT_AUNT_OLD', fullName: 'Hồ Thị Dì Lớn', gender: 'female', generation: 3, birthYear: 1936, fatherId: 'M_GP_M', motherId: 'M_GP_F', isLiving: true }),
    mkMember({ id: 'G3_MAT_AUNT_OLD_H', fullName: 'Lý Văn Dượng Lớn', gender: 'male', generation: 3, birthYear: 1935, isLiving: true }),
    mkMember({ id: 'G3_MAT_UNCLE_YNG', fullName: 'Hồ Văn Cậu Nhỏ', gender: 'male', generation: 3, birthYear: 1941, fatherId: 'M_GP_M', motherId: 'M_GP_F', isLiving: true }),
    mkMember({ id: 'G3_MAT_UNCLE_YNG_W', fullName: 'Mai Thị Mợ Nhỏ', gender: 'female', generation: 3, birthYear: 1943, isLiving: true }),
    mkMember({ id: 'G3_MAT_AUNT_YNG', fullName: 'Hồ Thị Dì Nhỏ', gender: 'female', generation: 3, birthYear: 1944, fatherId: 'M_GP_M', motherId: 'M_GP_F', isLiving: true }),

    mkMember({ id: 'SUI_DAD', fullName: 'Trịnh Văn Thông Gia', gender: 'male', generation: 3, birthYear: 1936, isLiving: true }),
    mkMember({ id: 'SUI_MOM', fullName: 'Đỗ Thị Thông Gia', gender: 'female', generation: 3, birthYear: 1939, isLiving: true }),

    mkMember({ id: 'G4_BRO_OLD', fullName: 'Đinh Xuân Anh', gender: 'male', generation: 4, birthYear: 1960, fatherId: 'G3_DAD', motherId: 'G3_MOM', isLiving: true }),
    mkMember({ id: 'G4_BRO_OLD_W', fullName: 'Cao Thị Chị Dâu', gender: 'female', generation: 4, birthYear: 1962, isLiving: true }),
    mkMember({ id: 'G4_ME', fullName: 'Đinh Xuân Tôi', gender: 'male', generation: 4, birthYear: 1965, fatherId: 'G3_DAD', motherId: 'G3_MOM', isLiving: true, province: 'Nghệ An', occupation: 'Kỹ sư xây dựng' }),
    mkMember({ id: 'G4_WIFE', fullName: 'Trịnh Thị Vợ', gender: 'female', generation: 4, birthYear: 1967, fatherId: 'SUI_DAD', motherId: 'SUI_MOM', isLiving: true }),
    mkMember({ id: 'G4_EX_WIFE', fullName: 'Lâm Thị Vợ Cũ', gender: 'female', generation: 4, birthYear: 1966, isLiving: true }),
    mkMember({ id: 'G4_SIS_YNG', fullName: 'Đinh Thị Em Gái 1', gender: 'female', generation: 4, birthYear: 1968, fatherId: 'G3_DAD', motherId: 'G3_MOM', isLiving: true }),
    mkMember({ id: 'G4_SIS_YNG_H', fullName: 'Tạ Văn Em Rể 1', gender: 'male', generation: 4, birthYear: 1966, isLiving: true }),
    mkMember({ id: 'G4_SIS_YNG2', fullName: 'Đinh Thị Em Gái 2', gender: 'female', generation: 4, birthYear: 1970, fatherId: 'G3_DAD', motherId: 'G3_MOM', isLiving: true }),
    mkMember({ id: 'G4_SIS_YNG2_H', fullName: 'Chu Văn Em Rể 2', gender: 'male', generation: 4, birthYear: 1969, isLiving: true }),
    mkMember({ id: 'G4_HALF_BRO', fullName: 'Đinh Xuân Em Khác Mẹ', gender: 'male', generation: 4, birthYear: 1972, fatherId: 'G3_DAD', motherId: 'G3_WIFE2', isLiving: true }),
    mkMember({ id: 'G4_ADOPTED', fullName: 'Đinh Xuân Con Nuôi', gender: 'male', generation: 4, birthYear: 1975, fatherId: 'G3_DAD', fatherRelation: 'nuoi', isLiving: true }),
    mkMember({ id: 'G4_STEP_CHILD', fullName: 'Đặng Thị Con Kế', gender: 'female', generation: 4, birthYear: 1976, motherId: 'G3_MOM', fatherId: 'G3_STEP_DAD', fatherRelation: 'ke', isLiving: true }),
    mkMember({ id: 'G4_COUSIN_SENIOR', fullName: 'Đinh Xuân Anh Họ Trẻ Tuổi', gender: 'male', generation: 4, birthYear: 1970, fatherId: 'G3_PAT_UNCLE_OLD', motherId: 'G3_PAT_UNCLE_OLD_W', isLiving: true }),
    mkMember({ id: 'G4_COUSIN_JUNIOR', fullName: 'Đinh Thị Em Họ Lớn Tuổi', gender: 'female', generation: 4, birthYear: 1962, fatherId: 'G3_PAT_UNCLE_YNG', motherId: 'G3_PAT_UNCLE_YNG_W', isLiving: true }),
    mkMember({ id: 'G4_NO_YEAR_A', fullName: 'Đinh Xuân Thiếu Năm A', gender: 'male', generation: 4, fatherId: 'G3_COUSIN_M', isLiving: true }),
    mkMember({ id: 'G4_NO_YEAR_B', fullName: 'Đinh Thị Thiếu Năm B', gender: 'female', generation: 4, fatherId: 'G3_COUSIN_M', isLiving: true }),

    mkMember({ id: 'G5_SON', fullName: 'Đinh Xuân Con Trai', gender: 'male', generation: 5, birthYear: 1992, fatherId: 'G4_ME', motherId: 'G4_WIFE', isLiving: true }),
    mkMember({ id: 'G5_SON_W', fullName: 'Đoàn Thị Con Dâu', gender: 'female', generation: 5, birthYear: 1994, isLiving: true }),
    mkMember({ id: 'G5_DAU', fullName: 'Đinh Thị Con Gái', gender: 'female', generation: 5, birthYear: 1995, fatherId: 'G4_ME', motherId: 'G4_WIFE', isLiving: true }),
    mkMember({ id: 'G5_MAT_CHILD', fullName: 'Tạ Văn Cháu Ngoại', gender: 'male', generation: 5, birthYear: 1996, fatherId: 'G4_SIS_YNG_H', motherId: 'G4_SIS_YNG', isLiving: true }),

    mkMember({ id: 'G6_GRANDSON', fullName: 'Đinh Xuân Cháu Nội', gender: 'male', generation: 6, birthYear: 2020, fatherId: 'G5_SON', motherId: 'G5_SON_W', isLiving: true }),

    mkMember({ id: 'ISO_1', fullName: 'Đinh Xuân Chưa Nối Cây', gender: 'male', generation: 4, birthYear: 1980, isLiving: true }),
  ];

  const marriages: Marriage[] = [
    mkMarriage('H1', 'G1_M', 'G1_F'),
    mkMarriage('H2', 'G2_BRO_OLD', 'G2_BRO_OLD_W'),
    mkMarriage('H3', 'G2_DAD', 'G2_MOM'),
    mkMarriage('H4', 'G2_SIS_H', 'G2_SIS'),
    mkMarriage('H5', 'M_GP_M', 'M_GP_F'),
    mkMarriage('H6', 'G3_PAT_UNCLE_OLD', 'G3_PAT_UNCLE_OLD_W'),
    mkMarriage('H7', 'G3_DAD', 'G3_MOM', 'first_wife', 1),
    mkMarriage('H8', 'G3_DAD', 'G3_WIFE2', 'concubine', 2),
    mkMarriage('H9', 'G3_PAT_UNCLE_YNG', 'G3_PAT_UNCLE_YNG_W'),
    mkMarriage('H10', 'G3_PAT_AUNT_H', 'G3_PAT_AUNT'),
    mkMarriage('H11', 'G3_MAT_UNCLE_OLD', 'G3_MAT_UNCLE_OLD_W'),
    mkMarriage('H12', 'G3_MAT_AUNT_OLD_H', 'G3_MAT_AUNT_OLD'),
    mkMarriage('H13', 'G3_MAT_UNCLE_YNG', 'G3_MAT_UNCLE_YNG_W'),
    mkMarriage('H14', 'SUI_DAD', 'SUI_MOM'),
    mkMarriage('H15', 'G4_BRO_OLD', 'G4_BRO_OLD_W'),
    mkMarriage('H16', 'G4_ME', 'G4_WIFE', 'married', 2),
    mkMarriage('H17', 'G4_ME', 'G4_EX_WIFE', 'divorced', 1),
    mkMarriage('H18', 'G4_SIS_YNG_H', 'G4_SIS_YNG'),
    mkMarriage('H19', 'G4_SIS_YNG2_H', 'G4_SIS_YNG2'),
    mkMarriage('H20', 'G5_SON', 'G5_SON_W'),
  ];

  const tags: ClanTag[] = [
    { id: 'THE0001', name: 'Dòng họ Đinh Xuân', category: 'DONG_HO', color: '#065f46', inheritance: 'phu_he', autoAssign: false, order: 1, visibility: 'public' },
    { id: 'THE_PHU_SP', name: 'Chi Trưởng (Phụ hệ + Vợ/Chồng)', category: 'CHI_NHANH', color: '#0369a1', inheritance: 'phu_he_sp', autoAssign: false, order: 2, visibility: 'public' },
    { id: 'THE_HAU_SP', name: 'Hậu duệ + Vợ/Chồng', category: 'NHOM', color: '#7c3aed', inheritance: 'hau_due_sp', autoAssign: false, order: 3, visibility: 'public' },
    { id: 'THE_CON', name: 'Con trực tiếp', category: 'NHOM', color: '#b45309', inheritance: 'con', autoAssign: false, order: 4, visibility: 'public' },
    { id: 'THE_KHONG', name: 'Ban Liên lạc', category: 'NHOM', color: '#be123c', inheritance: 'khong', autoAssign: false, order: 5, visibility: 'public' },
  ];

  const assignments: TagAssignment[] = [
    { id: 'GT1', memberId: 'G1_M', tagId: 'THE0001', exclude: false, visibility: 'public' },
    { id: 'GT2', memberId: 'G3_DAD', tagId: 'THE_PHU_SP', exclude: false, visibility: 'public' },
    { id: 'GT3', memberId: 'G4_BRO_OLD', tagId: 'THE_PHU_SP', exclude: true, visibility: 'public' },
    { id: 'GT4', memberId: 'G3_DAD', tagId: 'THE_HAU_SP', exclude: false, visibility: 'public' },
    { id: 'GT5', memberId: 'G3_DAD', tagId: 'THE_CON', exclude: false, visibility: 'public' },
    { id: 'GT6', memberId: 'G4_ME', tagId: 'THE_KHONG', exclude: false, visibility: 'public' },
  ];

  const lineageMap = computeLineageAndTagsMap(members, marriages, tags, assignments, 'G1_M');
  return { members, marriages, tags, assignments, lineageMap };
}

test('27 symmetric V6.2.0 Vietnamese + Nghệ An kinship test cases (both A->B and B->A)', () => {
  const { members, marriages, lineageMap } = buildFixture();

  const cases: Array<{
    name: string;
    a: string;
    b: string;
    expectedAB: string;
    expectedBA: string;
    expectedConnected?: boolean;
  }> = [
    // 1. Self
    { name: '1. Chính mình', a: 'G4_ME', b: 'G4_ME', expectedAB: 'Chính mình', expectedBA: 'Chính mình' },
    // 2. Active marriage
    { name: '2. Vợ chồng đang kết hôn', a: 'G4_ME', b: 'G4_WIFE', expectedAB: 'Vợ', expectedBA: 'Chồng' },
    // 3. Divorced marriage
    { name: '3. Vợ chồng đã ly hôn', a: 'G4_ME', b: 'G4_EX_WIFE', expectedAB: 'Vợ cũ', expectedBA: 'Chồng cũ' },
    // 4. Father - Son (biological)
    { name: '4. Cha ruột - Con trai', a: 'G4_ME', b: 'G3_DAD', expectedAB: 'Cha (Bố)', expectedBA: 'Con trai' },
    // 5. Mother - Daughter
    { name: '5. Mẹ ruột - Con gái', a: 'G5_DAU', b: 'G4_WIFE', expectedAB: 'Mẹ', expectedBA: 'Con gái' },
    // 6. Adopted parent
    { name: '6. Cha nuôi - Con nuôi', a: 'G4_ADOPTED', b: 'G3_DAD', expectedAB: 'Cha nuôi', expectedBA: 'Con nuôi' },
    // 7. Step father
    { name: '7. Cha dượng - Con kế', a: 'G4_STEP_CHILD', b: 'G3_STEP_DAD', expectedAB: 'Cha dượng', expectedBA: 'Con riêng (con kế)' },
    // 8. Paternal grandfather
    { name: '8. Ông nội - Cháu nội', a: 'G4_ME', b: 'G2_DAD', expectedAB: 'Ông nội', expectedBA: 'Cháu nội' },
    // 9. Maternal grandmother
    { name: '9. Bà ngoại - Cháu ngoại', a: 'G4_ME', b: 'M_GP_F', expectedAB: 'Bà ngoại', expectedBA: 'Cháu ngoại' },
    // 10. Great-grandfather (3 đời)
    { name: '10. Cụ ông nội (Ông cố) - Chắt', a: 'G4_ME', b: 'G1_M', expectedAB: 'Cụ ông nội (Ông cố)', expectedBA: 'Chắt' },
    // 11. 4-gen Thủy tổ (Kỵ ông)
    { name: '11. Kỵ ông (Thủy tổ) - Chút (Chít)', a: 'G5_SON', b: 'G1_M', expectedAB: 'Kỵ ông (Thủy tổ)', expectedBA: 'Chút (Chít)' },
    // 12. 5-gen Thủy tổ (Cao cao tổ)
    { name: '12. Cụ ông Thủy tổ (5 đời) - Hậu duệ', a: 'G6_GRANDSON', b: 'G1_M', expectedAB: 'Cụ ông Thủy tổ (Cao cao tổ)', expectedBA: 'Hậu duệ (cách 5 đời)' },
    // 13. Older brother - younger brother
    { name: '13. Anh ruột - Em trai ruột', a: 'G4_ME', b: 'G4_BRO_OLD', expectedAB: 'Anh ruột', expectedBA: 'Em trai ruột' },
    // 14. Half-brother (same father, different mother)
    { name: '14. Anh/Em cùng cha khác mẹ', a: 'G4_ME', b: 'G4_HALF_BRO', expectedAB: 'Em trai (cùng cha khác mẹ)', expectedBA: 'Anh (cùng cha khác mẹ)' },
    // 15. Paternal older uncle (Bác trai)
    { name: '15. Bác trai (anh cha) - Cháu ruột', a: 'G4_ME', b: 'G3_PAT_UNCLE_OLD', expectedAB: 'Bác trai', expectedBA: 'Cháu ruột' },
    // 16. Paternal younger uncle (Chú)
    { name: '16. Chú (em trai cha) - Cháu ruột', a: 'G4_ME', b: 'G3_PAT_UNCLE_YNG', expectedAB: 'Chú', expectedBA: 'Cháu ruột' },
    // 17. Paternal aunt (Nghệ An: Cô (O))
    { name: '17. Cô (O) (em gái cha) - Cháu ruột', a: 'G4_ME', b: 'G3_PAT_AUNT', expectedAB: 'Cô (O)', expectedBA: 'Cháu ruột' },
    // 18. Maternal older uncle (Nghệ An: Cậu (Bác))
    { name: '18. Cậu (Bác) (anh trai mẹ) - Cháu ruột', a: 'G4_ME', b: 'G3_MAT_UNCLE_OLD', expectedAB: 'Cậu (Bác)', expectedBA: 'Cháu ruột' },
    // 19. Maternal older aunt (Nghệ An: Dì (Bác gái))
    { name: '19. Dì (Bác gái) (chị gái mẹ) - Cháu ruột', a: 'G4_ME', b: 'G3_MAT_AUNT_OLD', expectedAB: 'Dì (Bác gái)', expectedBA: 'Cháu ruột' },
    // 20. Grand-aunt (Bà cô (Bà O))
    { name: '20. Bà cô (Bà O) - Cháu (cách 2 đời)', a: 'G4_ME', b: 'G2_SIS', expectedAB: 'Bà cô (Bà O)', expectedBA: 'Cháu (cách 2 đời)' },
    // 21. Cousins by BRANCH seniority (younger age 1970 is Anh họ because father 1930 > 1935!)
    { name: '21. Con chú con bác theo vai vế chi nhánh', a: 'G4_ME', b: 'G4_COUSIN_SENIOR', expectedAB: 'Anh họ', expectedBA: 'Em trai họ' },
    // 22. In-law: Father-in-law & Daughter-in-law
    { name: '22. Bố chồng - Con dâu', a: 'G4_ME', b: 'G5_SON_W', expectedAB: 'Con dâu', expectedBA: 'Bố chồng' },
    // 23. In-law: Paternal aunt's husband (Dượng (chồng O))
    { name: '23. Dượng (chồng O) - Cháu (bên vợ)', a: 'G4_ME', b: 'G3_PAT_AUNT_H', expectedAB: 'Dượng (chồng O)', expectedBA: 'Cháu (bên vợ)' },
    // 24. In-law: Paternal younger uncle's wife (Thím)
    { name: '24. Thím (vợ chú) - Cháu (bên chồng)', a: 'G4_ME', b: 'G3_PAT_UNCLE_YNG_W', expectedAB: 'Thím', expectedBA: 'Cháu (bên chồng)' },
    // 25. Thông gia (Sui gia)
    { name: '25. Ông thông gia (Sui gia)', a: 'G3_DAD', b: 'SUI_DAD', expectedAB: 'Ông thông gia (Sui gia)', expectedBA: 'Ông thông gia (Sui gia)' },
    // 26. 2-marriage in-law: Chị em dâu & Anh em cột chèo (Đồng hao)
    { name: '26. Chị em dâu (theo thứ bậc chồng)', a: 'G4_WIFE', b: 'G4_BRO_OLD_W', expectedAB: 'Chị dâu (chị em dâu)', expectedBA: 'Em dâu (chị em dâu)' },
    // 27. Anh em cột chèo (Đồng hao) + Disconnected member check
    { name: '27. Anh em cột chèo (Đồng hao)', a: 'G4_SIS_YNG2_H', b: 'G4_SIS_YNG_H', expectedAB: 'Anh cột chèo (Đồng hao)', expectedBA: 'Em cột chèo (Đồng hao)' },
  ];

  for (const tc of cases) {
    const ab = analyzeKinshipV6(tc.a, tc.b, members, marriages, lineageMap);
    assert.ok(ab, `Failed forward lookup for ${tc.name}`);
    assert.equal(ab.connected, tc.expectedConnected ?? true, `${tc.name} connected`);
    assert.equal(ab.aCallsB, tc.expectedAB, `${tc.name}: A->B`);
    assert.equal(ab.bCallsA, tc.expectedBA, `${tc.name}: B->A (forward)`);

    // Exact symmetry check: reversing arguments (B, A) MUST mirror titles identically
    const ba = analyzeKinshipV6(tc.b, tc.a, members, marriages, lineageMap);
    assert.ok(ba, `Failed reverse lookup for ${tc.name}`);
    assert.equal(ba.aCallsB, tc.expectedBA, `${tc.name}: reverse A->B symmetry`);
    assert.equal(ba.bCallsA, tc.expectedAB, `${tc.name}: reverse B->A symmetry`);
  }

  // Bonus: Disconnected pair returns connected: false
  const disconnected = analyzeKinshipV6('G4_ME', 'ISO_1', members, marriages, lineageMap);
  assert.ok(disconnected);
  assert.equal(disconnected.connected, false);
  assert.equal(disconnected.aCallsB, 'Chưa nối cây');
});

test('analyzeKinshipV6 surfaces missingYearMembers when siblings lack birthYear', () => {
  const { members, marriages, lineageMap } = buildFixture();
  const res = analyzeKinshipV6('G4_NO_YEAR_A', 'G4_NO_YEAR_B', members, marriages, lineageMap);
  assert.ok(res);
  assert.equal(res.aCallsB, 'Chị / Em gái ruột');
  assert.equal(res.missingYearMembers.length, 2);
});

test('computeLineageAndTagsMap enforces 2-axis inheritance, excludes divorced spouses, respects LoaiTru, and isolates Đời N (Ngoại)', () => {
  const { members, marriages, lineageMap } = buildFixture();

  // Patrilineal Đinh Xuân bloodline
  assert.equal(lineageMap['G1_M'].isBloodDinhXuan, true);
  assert.equal(lineageMap['G1_M'].doiLabel, 'Đời 1');
  assert.equal(lineageMap['G4_ME'].isBloodDinhXuan, true);
  assert.equal(lineageMap['G4_ME'].doiLabel, 'Đời 4');

  // Maternal grandchild (child of Đinh Xuân daughter) gets Đời 5 (Ngoại) and MUST NOT be counted as patrilineal Đinh Xuân
  assert.equal(lineageMap['G5_MAT_CHILD'].isBloodDinhXuan, false);
  assert.equal(lineageMap['G5_MAT_CHILD'].isMaternalDinhXuan, true);
  assert.equal(lineageMap['G5_MAT_CHILD'].doiLabel, 'Đời 5 (Ngoại)');

  // In-law spouse of Đinh Xuân gets Đời 4 (Dâu)
  assert.equal(lineageMap['G4_WIFE'].isInLawDinhXuan, true);
  assert.equal(lineageMap['G4_WIFE'].doiLabel, 'Đời 4 (Dâu)');

  // 2-axis tag THE_PHU_SP (`phu_he_sp`) from G3_DAD:
  // - G4_ME gets it via bloodline
  assert.ok(lineageMap['G4_ME'].customTags.some((t) => t.id === 'THE_PHU_SP' && !t.viaSpouse));
  // - G4_WIFE (married) gets it via spouse
  assert.ok(lineageMap['G4_WIFE'].customTags.some((t) => t.id === 'THE_PHU_SP' && t.viaSpouse));
  // - G4_EX_WIFE (divorced) MUST NOT receive _sp tag
  assert.equal(lineageMap['G4_EX_WIFE'].customTags.some((t) => t.id === 'THE_PHU_SP'), false);
  // - SUI_DAD (thông gia — parent of G4_WIFE) MUST NOT receive _sp leak
  assert.equal(lineageMap['SUI_DAD'].customTags.some((t) => t.id === 'THE_PHU_SP'), false);
  // - G4_BRO_OLD excluded by LoaiTru=TRUE MUST NOT receive it, nor his wife
  assert.equal(lineageMap['G4_BRO_OLD'].customTags.some((t) => t.id === 'THE_PHU_SP'), false);
  assert.equal(lineageMap['G4_BRO_OLD_W'].customTags.some((t) => t.id === 'THE_PHU_SP'), false);
  // - G5_MAT_CHILD (child of daughter G4_SIS_YNG) does NOT inherit phu_he_sp, DOES inherit hau_due_sp
  assert.equal(lineageMap['G5_MAT_CHILD'].customTags.some((t) => t.id === 'THE_PHU_SP'), false);
  assert.ok(lineageMap['G5_MAT_CHILD'].customTags.some((t) => t.id === 'THE_HAU_SP'));

  // 3-tier clanStatsSummary & isolated members
  const stats = computeClanStatsSummary(members, lineageMap, 2026);
  assert.equal(stats.dxBloodAll.some((m) => m.id === 'G5_MAT_CHILD'), false);
  assert.equal(stats.otherProfiles.some((m) => m.id === 'G5_MAT_CHILD'), true);
  assert.equal(stats.dxInLawLiving.some((m) => m.id === 'G4_WIFE'), true);

  const isolated = computeIsolatedMemberIds(members, marriages, 'G1_M');
  assert.equal(isolated.has('ISO_1'), true);
  assert.equal(isolated.has('G4_ME'), false);
});

test('evaluateDirectoryFilters preserves Layer 1 Bảng Đời on Layer 2 drill-down, triggers hiddenTagHint, and supports smart multi-token search', () => {
  const { members, marriages, tags, lineageMap } = buildFixture();
  const isolated = computeIsolatedMemberIds(members, marriages, 'G1_M');
  const memberById = new Map(members.map((m) => [m.id, m]));

  // Smart multi-token search (accent-insensitive + phone normalization)
  const smartHit = matchMemberSmartSearch(
    memberById.get('G4_ME')!,
    'ky su nghe an',
    memberById,
    lineageMap,
    { memberId: 'G4_ME', phone: '+84 912 345 678' }
  );
  assert.equal(smartHit.matched, true);

  const phoneHit = matchMemberSmartSearch(
    memberById.get('G4_ME')!,
    '0912345678',
    memberById,
    lineageMap,
    { memberId: 'G4_ME', phone: '+84 912 345 678' }
  );
  assert.equal(phoneHit.matched, true);
  assert.ok(phoneHit.matchReason.includes('SĐT'));

  // 2-Layer directory filter: Layer 2 drill-down keeps Layer 1 generationTable intact
  const baseOutcome = evaluateDirectoryFilters(
    members,
    {
      search: '',
      subTab: 'dinhxuan',
      includeInLaws: false,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
      drillGenerationKey: null,
      drillStatus: 'all',
    },
    lineageMap,
    isolated,
    tags,
    undefined,
    'G4_ME'
  );
  assert.ok(baseOutcome.generationTable.length >= 5);
  const myRow = baseOutcome.generationTable.find((r) => r.generationKey === '4');
  assert.ok(myRow?.hasMe);

  const drilled = evaluateDirectoryFilters(
    members,
    {
      search: '',
      subTab: 'dinhxuan',
      includeInLaws: false,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
      drillGenerationKey: '4',
      drillStatus: 'living',
    },
    lineageMap,
    isolated,
    tags,
    undefined,
    'G4_ME'
  );
  // Table row count stays identical to Layer 1!
  assert.equal(drilled.generationTable.length, baseOutcome.generationTable.length);
  assert.ok(drilled.finalMembers.every((m) => lineageMap[m.id].effectiveDoi === 4 && m.isLiving));

  // Hidden tag hint fires when filtering by THE_HAU_SP on `dinhxuan` tab without in-laws
  const tagOutcome = evaluateDirectoryFilters(
    members,
    {
      search: '',
      subTab: 'dinhxuan',
      includeInLaws: false,
      generation: 'all',
      branch: 'all',
      tagId: 'THE_HAU_SP',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
    },
    lineageMap,
    isolated,
    tags
  );
  assert.ok(tagOutcome.hiddenTagHint);
  assert.ok(tagOutcome.hiddenTagHint!.hiddenInLaws >= 1);
  assert.ok(tagOutcome.hiddenTagHint!.hiddenOthers >= 1);

  // GAS-parity tfoot reconciliation: sum of all generationTable rows must equal generationTotals
  const sumTotal = baseOutcome.generationTable.reduce((s, r) => s + r.total, 0);
  const sumMale = baseOutcome.generationTable.reduce((s, r) => s + r.male, 0);
  const sumFemale = baseOutcome.generationTable.reduce((s, r) => s + r.female, 0);
  const sumLiving = baseOutcome.generationTable.reduce((s, r) => s + r.living, 0);
  const sumDeceased = baseOutcome.generationTable.reduce((s, r) => s + r.deceased, 0);
  assert.equal(baseOutcome.generationTotals.total, sumTotal);
  assert.equal(baseOutcome.generationTotals.male, sumMale);
  assert.equal(baseOutcome.generationTotals.female, sumFemale);
  assert.equal(baseOutcome.generationTotals.living, sumLiving);
  assert.equal(baseOutcome.generationTotals.deceased, sumDeceased);
  assert.equal(sumMale + sumFemale, sumTotal);
  assert.equal(sumLiving + sumDeceased, sumTotal);

  // Footer gender drill-down (drillGenerationKey: null, drillGender: 'female') keeps generationTable intact
  const femaleFooterDrill = evaluateDirectoryFilters(
    members,
    {
      search: '',
      subTab: 'all',
      includeInLaws: false,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
      drillGenerationKey: null,
      drillStatus: 'all',
      drillGender: 'female',
    },
    lineageMap,
    isolated,
    tags
  );
  assert.equal(femaleFooterDrill.finalMembers.length, femaleFooterDrill.generationTotals.female);
  assert.ok(femaleFooterDrill.finalMembers.every((m) => m.gender === 'female'));
});

test('external/maternal relatives NEVER pollute Đời 1..N stats, Dâu/Rể follow spouse generation (inLawDoi), and default filter returns living Đinh Xuân & Dâu/Rể', () => {
  const { members: baseMembers, marriages: baseMarriages, tags: baseTags, assignments: baseAssignments } =
    buildFixture();

  // Add an external clan tag ("Họ Lê") on SUI_DAD (external thông gia parent of G4_WIFE, raw generation=1)
  // Previously, this caused SUI_DAD -> Đời 1 and G4_WIFE (Dâu Đời 4) -> Đời 2!
  const tags: ClanTag[] = [
    ...baseTags,
    {
      id: 'THE_HO_LE',
      name: 'Dòng họ Lê',
      category: 'DONG_HO',
      color: '#64748b',
      inheritance: 'phu_he',
      autoAssign: false,
      order: 99,
      visibility: 'public',
    },
  ];
  const assignments: TagAssignment[] = [
    ...baseAssignments,
    { id: 'GT_HO_LE', memberId: 'SUI_DAD', tagId: 'THE_HO_LE', exclude: false, visibility: 'public' },
  ];

  // Also add an external thông gia without ANY tag (raw generation=1, branch='Đinh Xuân' like importer default)
  const extraExternal = mkMember({
    id: 'EXT_NO_TAG',
    fullName: 'Nguyễn Thị Tư',
    gender: 'female',
    generation: 1,
    branch: 'Đinh Xuân',
    birthYear: 1928,
    isLiving: true,
  });
  const members = [...baseMembers, extraExternal];
  const lineageMap = computeLineageAndTagsMap(members, baseMarriages, tags, assignments);
  const isolated = computeIsolatedMemberIds(members, baseMarriages, 'G1_M');

  // 1) External thông gia MUST have effectiveDoi === null and NEVER show 'Đời 1'
  assert.equal(lineageMap['SUI_DAD'].effectiveDoi, null);
  assert.notEqual(lineageMap['SUI_DAD'].doiLabel, 'Đời 1');
  assert.equal(lineageMap['EXT_NO_TAG'].effectiveDoi, null);
  assert.equal(lineageMap['EXT_NO_TAG'].doiLabel, 'Hệ bên ngoại / Thông gia');

  // 2) Dâu Đời 4 whose father has external clan p.doi=1 MUST stay Đời 4 (Dâu), NEVER Đời 2!
  assert.equal(lineageMap['G4_WIFE'].isInLawDinhXuan, true);
  assert.equal(lineageMap['G4_WIFE'].inLawDoi, 4);
  assert.equal(lineageMap['G4_WIFE'].effectiveDoi, 4);
  assert.equal(lineageMap['G4_WIFE'].doiLabel, 'Đời 4 (Dâu)');

  // 3) Maternal grandchild keeps profile label 'Đời 5 (Ngoại)' but effectiveDoi === null so it never pollutes Đời 5
  assert.equal(lineageMap['G5_MAT_CHILD'].doiLabel, 'Đời 5 (Ngoại)');
  assert.equal(lineageMap['G5_MAT_CHILD'].effectiveDoi, null);

  // 4) In "Tất cả" view, Đời 1 contains ONLY G1_M (Chính tộc) + his wife (if any), ZERO external parents;
  //    Đời 2 contains ZERO Dâu Đời 4; external & maternal people sit cleanly in 'external' row!
  const allOutcome = evaluateDirectoryFilters(
    members,
    {
      search: '',
      subTab: 'all',
      includeInLaws: true,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
    },
    lineageMap,
    isolated,
    tags
  );
  const doi1Row = allOutcome.generationTable.find((r) => r.generationKey === '1');
  assert.ok(doi1Row);
  assert.equal(doi1Row.bloodCount, 1); // Only G1_M
  assert.equal(doi1Row.living, 0); // G1_M is deceased; living external parents MUST NOT appear in Đời 1!
  const doi4Row = allOutcome.generationTable.find((r) => r.generationKey === '4');
  assert.ok(doi4Row);
  assert.ok(doi4Row.inLawCount >= 1); // G4_WIFE is counted in Đời 4!
  const extRow = allOutcome.generationTable.find((r) => r.generationKey === 'external');
  assert.ok(extRow);
  assert.equal(extRow.isExternal, true);
  assert.ok(extRow.total >= 3); // SUI_DAD, EXT_NO_TAG, G5_MAT_CHILD, ISO_1

  // 5) Default filter (Còn sống + Dòng tộc Đinh Xuân & Dâu/Rể) excludes ALL external & deceased members
  const defaultOutcome = evaluateDirectoryFilters(
    members,
    {
      search: '',
      subTab: 'dinhxuan',
      includeInLaws: true,
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'living',
      province: 'all',
      onlyClanMemorial: false,
    },
    lineageMap,
    isolated,
    tags
  );
  assert.ok(defaultOutcome.finalMembers.length > 0);
  assert.ok(defaultOutcome.finalMembers.every((m) => m.isLiving));
  assert.ok(
    defaultOutcome.finalMembers.every(
      (m) => lineageMap[m.id].isBloodDinhXuan || lineageMap[m.id].isInLawDinhXuan
    )
  );
  assert.equal(
    defaultOutcome.generationTable.some((r) => r.isExternal),
    false
  );
  assert.equal(defaultOutcome.finalMembers.some((m) => m.id === 'SUI_DAD'), false);
  assert.equal(defaultOutcome.finalMembers.some((m) => m.id === 'EXT_NO_TAG'), false);
  assert.equal(defaultOutcome.finalMembers.some((m) => m.id === 'G4_WIFE'), true);
});


