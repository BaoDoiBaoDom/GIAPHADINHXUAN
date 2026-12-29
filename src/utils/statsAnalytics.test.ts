import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClanTag, Marriage, Member, TagAssignment } from '../types/genealogy';
import {
  computeLineageAndTagsMap,
  getDisplayBranchLabel,
  hasIdentifiedDinhXuanClan,
} from './lineage';
import { computePatrilinealBranches } from './phase4Tools';
import { buildClanTimeline } from './phase5Tools';
import { buildYearlyCalendarMonths } from './mediaTools';
import { buildGenealogyBookHtml } from './pdfBookBuilder';
import { buildAlertsBundle } from './alerts';
import {
  classifyAllMembersKinship,
  computeDualLongevityReport,
  computeExternalKinshipAnalytics,
  extractExternalSurnameLabel,
  filterMembersByStatsScope,
  getStatutoryLongevityMilestone,
  matchesKinshipScope,
} from './statsAnalytics';

function makeMember(partial: Partial<Member> & { id: string; fullName: string }): Member {
  return {
    gender: 'male',
    generation: 1,
    branch: 'Đinh Xuân',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    ...partial,
  };
}

function buildKinshipFixture() {
  const members: Member[] = [
    // Đời 1: Thủy tổ Đinh Xuân
    makeMember({
      id: 'DX1',
      fullName: 'Đinh Xuân Tổ',
      generation: 1,
      isLiving: false,
      birthYear: 1900,
      province: 'Quảng Ngãi',
    }),
    // Đời 2: Con trai trưởng (90 tuổi năm 2026 -> Chủ tịch UBND tỉnh chúc thọ)
    makeMember({
      id: 'DX2_SON',
      fullName: 'Đinh Xuân Trưởng',
      generation: 2,
      fatherId: 'DX1',
      birthYear: 1936,
      province: 'Quảng Ngãi',
    }),
    // Đời 2: Vợ con trai trưởng (Dâu Đinh Xuân, 85 tuổi năm 2026 -> Điều 21 mốc 85)
    makeMember({
      id: 'DAU_DX2',
      fullName: 'Trần Thị Hoa',
      gender: 'female',
      generation: 2,
      branch: 'Đinh Xuân',
      fatherId: 'TG_FATHER',
      motherId: 'TG_MOTHER',
      spouseIds: ['DX2_SON'],
      birthYear: 1941,
      province: 'Quảng Ngãi',
    }),
    // Ông bà Thông gia (Cha mẹ của Dâu Đinh Xuân — 100 tuổi & 95 tuổi năm 2026)
    makeMember({
      id: 'TG_FATHER',
      fullName: 'Trần Văn Thông',
      gender: 'male',
      generation: 1,
      branch: 'Đinh Xuân', // Cố tình gán nhầm nhãn cũ để kiểm tra hệ thống tách bạch vẫn nhận diện đúng Thông gia
      spouseIds: ['TG_MOTHER'],
      birthYear: 1926, // 100 tuổi năm 2026 -> Chủ tịch nước
      province: 'TP. Hồ Chí Minh',
    }),
    makeMember({
      id: 'TG_MOTHER',
      fullName: 'Lê Thị Gia',
      gender: 'female',
      generation: 1,
      branch: 'Họ Lê',
      spouseIds: ['TG_FATHER'],
      birthYear: 1931, // 95 tuổi năm 2026
      province: 'TP. Hồ Chí Minh',
    }),
    // Anh trai của Dâu Đinh Xuân -> Thân nhân bên ngoại khác
    makeMember({
      id: 'EXT_BROTHER',
      fullName: 'Trần Văn Anh',
      gender: 'male',
      generation: 2,
      branch: 'Họ Trần',
      fatherId: 'TG_FATHER',
      motherId: 'TG_MOTHER',
      birthYear: 1960,
      province: 'Đà Nẵng',
    }),
    // Đời 2: Con gái Đinh Xuân (74 tuổi năm 2026 -> Tết 2027 tròn 75 tuổi Điều 21)
    makeMember({
      id: 'DX2_DAUGHTER',
      fullName: 'Đinh Thị Mai',
      gender: 'female',
      generation: 2,
      fatherId: 'DX1',
      spouseIds: ['RE_DX2'],
      birthYear: 1952,
      province: 'Quảng Ngãi',
    }),
    // Con rể Đinh Xuân (70 tuổi năm 2026 -> Điều 21 mốc 70)
    makeMember({
      id: 'RE_DX2',
      fullName: 'Nguyễn Phước Minh',
      gender: 'male',
      generation: 2,
      branch: 'Họ Nguyễn Phước',
      spouseIds: ['DX2_DAUGHTER'],
      birthYear: 1956,
      province: 'Huế',
    }),
    // Cháu ngoại (con của con gái Đinh Xuân — Đời 3 Ngoại)
    makeMember({
      id: 'CHAU_NGOAI',
      fullName: 'Nguyễn Phước Khang',
      gender: 'male',
      generation: 3,
      branch: 'Họ Nguyễn Phước',
      fatherId: 'RE_DX2',
      motherId: 'DX2_DAUGHTER',
      spouseIds: ['DAU_CHAU_NGOAI'],
      birthYear: 1982,
      province: 'Huế',
    }),
    // Vợ của cháu ngoại (Dâu nhánh ngoại)
    makeMember({
      id: 'DAU_CHAU_NGOAI',
      fullName: 'Phạm Thị Lan',
      gender: 'female',
      generation: 3,
      branch: 'Họ Phạm',
      spouseIds: ['CHAU_NGOAI'],
      birthYear: 1985,
      province: 'Huế',
    }),
    // Hồ sơ mồ côi / chưa nối cây thật sự (80 tuổi năm 2026)
    makeMember({
      id: 'ORPHAN_1',
      fullName: 'Võ Văn Độc Lập',
      gender: 'male',
      generation: 2,
      branch: 'Chưa rõ',
      birthYear: 1946,
      province: 'Hà Nội',
    }),
  ];

  const marriages: Marriage[] = [
    { id: 'M1', husbandId: 'DX2_SON', wifeId: 'DAU_DX2', status: 'married', order: 1, visibility: 'public' },
    { id: 'M2', husbandId: 'TG_FATHER', wifeId: 'TG_MOTHER', status: 'married', order: 1, visibility: 'public' },
    { id: 'M3', husbandId: 'RE_DX2', wifeId: 'DX2_DAUGHTER', status: 'married', order: 1, visibility: 'public' },
    { id: 'M4', husbandId: 'CHAU_NGOAI', wifeId: 'DAU_CHAU_NGOAI', status: 'married', order: 1, visibility: 'public' },
  ];

  const tags: ClanTag[] = [
    {
      id: 'TAG_DX',
      name: 'Dòng họ Đinh Xuân',
      category: 'DONG_HO',
      color: '#1b4332',
      inheritance: 'phu_he',
      order: 1,
      autoAssign: true,
      visibility: 'public',
    },
  ];

  const tagAssignments: TagAssignment[] = [
    {
      id: 'TA_DX1',
      memberId: 'DX1',
      tagId: 'TAG_DX',
      exclude: false,
      visibility: 'public',
    },
  ];

  const lineageMap = computeLineageAndTagsMap(members, marriages, tags, tagAssignments);
  const patrilinealReport = computePatrilinealBranches(members, marriages, lineageMap);

  return { members, marriages, lineageMap, patrilinealReport };
}

test('getStatutoryLongevityMilestone maps exact Art. 21 Law on the Elderly milestones and authorities', () => {
  assert.equal(getStatutoryLongevityMilestone(69), null);
  assert.equal(getStatutoryLongevityMilestone(73), null);
  assert.equal(getStatutoryLongevityMilestone(88), null);
  assert.equal(getStatutoryLongevityMilestone(99), null);

  assert.equal(getStatutoryLongevityMilestone(70)?.code, 'age_70');
  assert.equal(getStatutoryLongevityMilestone(70)?.authorityLevel, 'local');
  assert.equal(getStatutoryLongevityMilestone(75)?.code, 'age_75');
  assert.equal(getStatutoryLongevityMilestone(80)?.code, 'age_80');
  assert.equal(getStatutoryLongevityMilestone(85)?.code, 'age_85');

  const m90 = getStatutoryLongevityMilestone(90);
  assert.equal(m90?.code, 'age_90');
  assert.equal(m90?.authorityLevel, 'provincial');

  assert.equal(getStatutoryLongevityMilestone(95)?.code, 'age_95');

  const m100 = getStatutoryLongevityMilestone(100);
  assert.equal(m100?.code, 'age_100');
  assert.equal(m100?.authorityLevel, 'president');

  const m103 = getStatutoryLongevityMilestone(103);
  assert.equal(m103?.code, 'age_100_plus');
  assert.equal(m103?.authorityLevel, 'local');
});

test('filterMembersByStatsScope strictly separates Nội tộc & Dâu/Rể from Thông gia, Cháu ngoại, and orphan records', () => {
  const { members, lineageMap } = buildKinshipFixture();

  const clanFamily = filterMembersByStatsScope(members, lineageMap, 'clan_family');
  const clanFamilyIds = new Set(clanFamily.map((m) => m.id));

  // Nội tộc + Dâu/Rể trực tiếp
  assert.equal(clanFamilyIds.has('DX1'), true);
  assert.equal(clanFamilyIds.has('DX2_SON'), true);
  assert.equal(clanFamilyIds.has('DX2_DAUGHTER'), true);
  assert.equal(clanFamilyIds.has('DAU_DX2'), true);
  assert.equal(clanFamilyIds.has('RE_DX2'), true);

  // Thông gia, Cháu ngoại, Dâu nhánh ngoại, Thân nhân bên ngoại & Hồ sơ độc lập MUST be excluded
  assert.equal(clanFamilyIds.has('TG_FATHER'), false);
  assert.equal(clanFamilyIds.has('TG_MOTHER'), false);
  assert.equal(clanFamilyIds.has('EXT_BROTHER'), false);
  assert.equal(clanFamilyIds.has('CHAU_NGOAI'), false);
  assert.equal(clanFamilyIds.has('DAU_CHAU_NGOAI'), false);
  assert.equal(clanFamilyIds.has('ORPHAN_1'), false);

  // Chỉ Chính tộc (clan_blood) excludes Dâu/Rể too
  const clanBlood = filterMembersByStatsScope(members, lineageMap, 'clan_blood');
  const clanBloodIds = new Set(clanBlood.map((m) => m.id));
  assert.deepEqual([...clanBloodIds].sort(), ['DX1', 'DX2_DAUGHTER', 'DX2_SON']);

  // Toàn sổ includes all 11 records
  const allRecords = filterMembersByStatsScope(members, lineageMap, 'all_records');
  assert.equal(allRecords.length, members.length);
});

test('computeDualLongevityReport computes both Traditional honorifics and Art. 21 statutory milestones without mixing Thông gia', () => {
  const { members, lineageMap } = buildKinshipFixture();
  const clanFamily = filterMembersByStatsScope(members, lineageMap, 'clan_family');

  // Năm 2026 trên phạm vi Nội tộc & Dâu/Rể:
  // - DX2_SON (1936 -> 90 tuổi): Thượng thượng thọ + Điều 21 (90 · UBND tỉnh)
  // - DAU_DX2 (1941 -> 85 tuổi): Đại thọ + Điều 21 (85 · xã/phường)
  // - DX2_DAUGHTER (1952 -> 74 tuổi): Thượng thọ (không vào mốc Điều 21 năm 2026)
  // - RE_DX2 (1956 -> 70 tuổi): Thượng thọ + Điều 21 (70 · xã/phường)
  // (TG_FATHER 100 tuổi & TG_MOTHER 95 tuổi KHÔNG được lọt vào đây!)
  const report2026 = computeDualLongevityReport(clanFamily, 2026);
  assert.equal(report2026.totalTraditionalCount, 4);
  assert.equal(report2026.totalStatutoryCount, 3);
  assert.equal(report2026.specialAuthorityCount, 1); // Chỉ DX2_SON 90 tuổi

  assert.equal(report2026.metaByMemberId['DX2_SON']?.traditional?.code, 'thuong_thuong_tho');
  assert.equal(report2026.metaByMemberId['DX2_SON']?.statutory?.code, 'age_90');
  assert.equal(report2026.metaByMemberId['DX2_DAUGHTER']?.traditional?.code, 'thuong_tho');
  assert.equal(report2026.metaByMemberId['DX2_DAUGHTER']?.statutory, null);
  assert.equal(report2026.metaByMemberId['TG_FATHER'], undefined);

  // Dự báo Tết 2027: DX2_DAUGHTER (1952) tròn 75 tuổi -> đạt mốc Điều 21
  const report2027 = computeDualLongevityReport(clanFamily, 2027);
  assert.equal(report2027.metaByMemberId['DX2_DAUGHTER']?.statutory?.code, 'age_75');
  assert.equal(report2027.totalStatutoryCount, 1);
});

test('computeExternalKinshipAnalytics breaks down Hệ Ngoại & Thông gia accurately with compound surnames and isolated longevity', () => {
  const { members, marriages, lineageMap, patrilinealReport } = buildKinshipFixture();

  const ext = computeExternalKinshipAnalytics({
    members,
    marriages,
    lineageMap,
    patrilinealReport,
    referenceYear: 2026,
  });

  // 5 hồ sơ Hệ Ngoại & Thông gia đã nối cây (không tính ORPHAN_1 vì ORPHAN_1 là hồ sơ đứt gãy thật)
  assert.equal(ext.totalConnected, 5);
  assert.deepEqual(
    ext.maternalDescendants.map((m) => m.id),
    ['CHAU_NGOAI']
  );
  assert.deepEqual(
    ext.maternalInLaws.map((m) => m.id),
    ['DAU_CHAU_NGOAI']
  );
  assert.deepEqual(
    ext.inLawParents.map((m) => m.id).sort(),
    ['TG_FATHER', 'TG_MOTHER']
  );
  assert.deepEqual(
    ext.otherExternalRelatives.map((m) => m.id),
    ['EXT_BROTHER']
  );

  // Họ kép & chuẩn hóa họ (TG_FATHER bị ghi branch="Đinh Xuân" vẫn phải tách ra "Họ Trần")
  assert.equal(extractExternalSurnameLabel(members.find((m) => m.id === 'CHAU_NGOAI')!, lineageMap['CHAU_NGOAI']), 'Họ Nguyễn Phước');
  assert.equal(extractExternalSurnameLabel(members.find((m) => m.id === 'TG_FATHER')!, lineageMap['TG_FATHER']), 'Họ Trần');

  const surnames = new Map(ext.bySurname.map((r) => [r.surname, r]));
  // Họ Trần gồm Dâu Đinh Xuân (DAU_DX2) + Ông bà Thông gia (TG_FATHER) + Anh bên ngoại (EXT_BROTHER)
  assert.equal(surnames.get('Họ Trần')?.total, 3);
  assert.equal(surnames.get('Họ Trần')?.inLawCount, 1);
  assert.equal(surnames.get('Họ Trần')?.inLawFamilyCount, 2);
  assert.equal(surnames.get('Họ Trần')?.members[0].id, 'DAU_DX2');
  // Họ Nguyễn Phước gồm Rể Đinh Xuân (RE_DX2) + Cháu ngoại (CHAU_NGOAI)
  assert.equal(surnames.get('Họ Nguyễn Phước')?.total, 2);
  assert.equal(surnames.get('Họ Nguyễn Phước')?.inLawCount, 1);
  assert.equal(surnames.get('Họ Nguyễn Phước')?.maternalCount, 1);
  assert.equal(surnames.get('Họ Nguyễn Phước')?.members[0].id, 'RE_DX2');
  assert.equal(surnames.get('Họ Lê')?.inLawFamilyCount, 1);
  assert.equal(surnames.get('Họ Phạm')?.inLawFamilyCount, 1);

  // Đời Ngoại
  assert.equal(ext.byMaternalGeneration.length, 1);
  assert.equal(ext.byMaternalGeneration[0].maternalDoi, 3);
  assert.equal(ext.byMaternalGeneration[0].total, 1);

  // Tỉnh thành bên ngoại
  const topProv = ext.byProvince.map((p) => `${p.province}:${p.total}`);
  assert.ok(topProv.includes('TP. Hồ Chí Minh:2'));
  assert.ok(topProv.includes('TP. Huế:2'));

  // Mừng thọ 2 lớp riêng cho Thông gia & Hệ Ngoại (TG_FATHER 100 tuổi Chủ tịch nước + TG_MOTHER 95 tuổi + EXT_BROTHER 66 tuổi Thọ)
  assert.equal(ext.longevity.totalTraditionalCount, 3);
  assert.equal(ext.longevity.totalStatutoryCount, 2);
  assert.equal(ext.longevity.specialAuthorityCount, 1); // TG_FATHER tròn 100 tuổi
  assert.equal(ext.longevity.metaByMemberId['TG_FATHER']?.statutory?.authorityLevel, 'president');
});

test('buildAlertsBundle proactively emits pre-Tet Art. 21 longevity reminders in Oct–Dec and omits them in March', () => {
  const { members, marriages, lineageMap } = buildKinshipFixture();

  // Tháng 11/2026 (cửa sổ chuẩn bị Tết 2027): DX2_DAUGHTER (1952) sẽ tròn 75 tuổi dịp Tết 2027
  const novBundle = buildAlertsBundle({
    members,
    marriages,
    events: [],
    lineageMap,
    referenceDate: new Date(2026, 10, 15), // 15/11/2026
  });

  const preTetAlert = novBundle.upcoming.find(
    (item) => item.id === 'LONG_TET_DX2_DAUGHTER_2027'
  );
  assert.ok(preTetAlert, 'should emit proactive pre-Tet Art. 21 reminder in Nov');
  assert.match(preTetAlert!.title, /Chuẩn bị Tết 2027/);
  assert.match(preTetAlert!.subtitle, /Điều 21 Luật NCT/);
  assert.equal(
    novBundle.fresh.some((item) => item.id === 'LONG_TET_DX2_DAUGHTER_2027'),
    true,
    'pre-Tet Art. 21 reminder should surface in fresh alerts'
  );

  // Tháng 03/2026 (ngoài cửa sổ trước Tết): KHÔNG phát trùng cảnh báo chuẩn bị Tết 2027
  const marBundle = buildAlertsBundle({
    members,
    marriages,
    events: [],
    lineageMap,
    referenceDate: new Date(2026, 2, 10), // 10/03/2026
  });
  assert.equal(
    marBundle.upcoming.some((item) => item.id.startsWith('LONG_TET_')),
    false
  );

  // Kiểm tra tự động lọc bỏ ngoại tộc xa (EXT_BROTHER) và hồ sơ độc lập (ORPHAN_1, 80 tuổi) khỏi chuông toàn họ
  assert.equal(
    marBundle.upcoming.some((item) => item.memberId === 'ORPHAN_1'),
    false,
    'unlinked record must not pollute clan-wide alerts'
  );
  assert.equal(
    marBundle.upcoming.some((item) => item.memberId === 'EXT_BROTHER'),
    false,
    'distant external sibling of in-law must not pollute clan-wide alerts'
  );
  // Ông bà Thông gia (TG_FATHER, 100 tuổi) có ghi rõ tiền tố [Ông bà Thông gia]
  const tgAlert = marBundle.upcoming.find((item) => item.memberId === 'TG_FATHER');
  assert.ok(tgAlert, 'direct in-law parent should still be labeled clearly');
  assert.match(tgAlert!.title, /\[Ông bà Thông gia\]/);
});

test('classifyAllMembersKinship & buildClanTimeline eliminate mislabeled Thủy tổ/Tiên tổ/Đinh Xuân notes and filter distant external clutter', () => {
  const { members, marriages, lineageMap } = buildKinshipFixture();

  // Thêm 1 thành viên Chính tộc Đời 13 sinh 1958 đã mất để kiểm tra KHÔNG bị gọi là "Tiên tổ dòng họ"
  const modernDeceased = makeMember({
    id: 'DX13_MODERN',
    fullName: 'Đinh Xuân Hiện Đại',
    generation: 13,
    fatherId: 'DX2_SON',
    isLiving: false,
    birthYear: 1958,
    deathYear: 2020,
    lunarMemorialDate: '12/05',
  });
  const extMembers = [...members, modernDeceased];
  const extLineage = {
    ...lineageMap,
    DX13_MODERN: {
      ...lineageMap['DX2_SON'],
      effectiveDoi: 13,
      doiLabel: 'Đời 13',
      isBloodDinhXuan: true,
    },
  };

  const kinshipMap = classifyAllMembersKinship(extMembers, marriages, extLineage);

  // Ông bà Thông gia có generation=1 & branch='Đinh Xuân' KHÔNG BAO GIỜ bị gọi là Thủy tổ khai cơ hay Đinh Xuân
  assert.equal(kinshipMap['TG_FATHER'].role, 'in_law_parent');
  assert.equal(kinshipMap['TG_FATHER'].badgeLabel, 'Ông bà Thông gia');
  assert.equal(kinshipMap['TG_FATHER'].safeBranchLabel, 'Họ Trần');
  assert.match(kinshipMap['TG_FATHER'].relationNote, /Thân phụ của Trần Thị Hoa/);
  assert.doesNotMatch(kinshipMap['TG_FATHER'].relationNote, /Thủy tổ/);

  // Dâu Đinh Xuân ghi rõ "Dâu họ Đinh Xuân · Vợ ông ..." thay vì "Hậu duệ dòng họ"
  assert.equal(kinshipMap['DAU_DX2'].role, 'in_law');
  assert.match(kinshipMap['DAU_DX2'].relationNote, /Dâu họ Đinh Xuân · Vợ ông Đinh Xuân Trưởng/);

  // Anh trai của Dâu Đinh Xuân bị nhận diện là Ngoại tộc xa (isDistantOrUnlinked = true)
  assert.equal(kinshipMap['EXT_BROTHER'].role, 'distant_external');
  assert.equal(kinshipMap['EXT_BROTHER'].isDistantOrUnlinked, true);

  // Chính tộc Đời 13 sinh 1958 đã khuất KHÔNG bị ghi là "Tiên tổ dòng họ"
  assert.doesNotMatch(kinshipMap['DX13_MODERN'].relationNote, /Tiên tổ/);
  assert.match(kinshipMap['DX13_MODERN'].relationNote, /Chính tộc Đời 13 \(đã khuất\)/);

  // 1) Timeline mặc định ('clan_family'): chỉ Chính tộc + Dâu/Rể trực tiếp
  const tlDefault = buildClanTimeline(extMembers, marriages, [], {
    lineageMap: extLineage,
  });
  const defaultMemberIds = new Set(tlDefault.map((e) => e.memberId));
  assert.equal(defaultMemberIds.has('DX2_SON'), true);
  assert.equal(defaultMemberIds.has('DAU_DX2'), true);
  assert.equal(defaultMemberIds.has('TG_FATHER'), false);
  assert.equal(defaultMemberIds.has('EXT_BROTHER'), false);
  assert.equal(defaultMemberIds.has('ORPHAN_1'), false);

  // 2) Timeline mở rộng ('clan_plus_close_ext'): thêm Cháu ngoại & Ông bà Thông gia, vẫn ẨN ngoại tộc xa & độc lập
  const tlCloseExt = buildClanTimeline(extMembers, marriages, [], {
    lineageMap: extLineage,
    kinshipScope: 'clan_plus_close_ext',
  });
  const closeIds = new Set(tlCloseExt.map((e) => e.memberId));
  assert.equal(closeIds.has('TG_FATHER'), true);
  assert.equal(closeIds.has('CHAU_NGOAI'), true);
  assert.equal(closeIds.has('EXT_BROTHER'), false, 'distant external sibling must be skipped');
  assert.equal(closeIds.has('ORPHAN_1'), false, 'unlinked record must be skipped');

  const tgTimelineEntry = tlCloseExt.find((e) => e.memberId === 'TG_FATHER' && e.kind === 'birth');
  assert.ok(tgTimelineEntry);
  assert.equal(tgTimelineEntry!.kinshipBadge, 'Ông bà Thông gia');
  assert.doesNotMatch(tgTimelineEntry!.subtitle, /Đời 1|Đinh Xuân/);
  assert.doesNotMatch(tgTimelineEntry!.detail ?? '', /Thủy tổ/);
});

test('buildYearlyCalendarMonths scopes cleanly and annotates Dâu/Rể & Thông gia while omitting distant external relatives', () => {
  const { members, marriages, lineageMap } = buildKinshipFixture();
  // Gắn sinh nhật dương lịch cho Dâu, Thông gia và Anh trai bên ngoại
  const withDates = members.map((m) => {
    if (m.id === 'DAU_DX2') return { ...m, birthDate: '15/06/1941' };
    if (m.id === 'TG_FATHER') return { ...m, birthDate: '20/06/1926' };
    if (m.id === 'EXT_BROTHER') return { ...m, birthDate: '25/06/1960' };
    return m;
  });

  // Mặc định (clan_family): chỉ có Dâu Đinh Xuân, không lẫn Thông gia & ngoại tộc xa
  const calDefault = buildYearlyCalendarMonths([], withDates, lineageMap, { marriages });
  const juneDefault = calDefault.find((g) => g.month === 6)!.entries;
  assert.deepEqual(
    juneDefault.map((e) => e.relatedMemberId),
    ['DAU_DX2']
  );
  assert.equal(juneDefault[0].kinshipBadge, 'Dâu Đinh Xuân');
  assert.match(juneDefault[0].relationNote ?? '', /Vợ ông Đinh Xuân Trưởng/);

  // Mở rộng (+ Cháu ngoại & Thông gia): thêm TG_FATHER, vẫn bỏ qua EXT_BROTHER
  const calCloseExt = buildYearlyCalendarMonths([], withDates, lineageMap, {
    marriages,
    kinshipScope: 'clan_plus_close_ext',
  });
  const juneClose = calCloseExt.find((g) => g.month === 6)!.entries;
  assert.deepEqual(
    juneClose.map((e) => e.relatedMemberId),
    ['DAU_DX2', 'TG_FATHER']
  );
  assert.equal(juneClose[1].kinshipBadge, 'Ông bà Thông gia');
});

test('4-Axis Kinship Model: Rể never inherits Đinh Xuân label, Xuất giá daughter stays Nội tộc even when deceased, and divorced Cựu Rể is excluded from active stats/PDF', () => {
  const tags: ClanTag[] = [
    {
      id: 'TAG_DX',
      name: 'Đinh Xuân',
      category: 'DONG_HO',
      color: '#065f46',
      inheritance: 'phu_he',
      order: 1,
      autoAssign: true,
      visibility: 'public',
    },
  ];

  // Mô phỏng đúng gia đình Tưởng Đăng An (DX0018) & Đinh Thị Hường + 1 trường hợp Cựu Rể ly hôn
  const members: Member[] = [
    makeMember({
      id: 'DX_ROOT',
      fullName: 'Đinh Xuân Thủy Tổ',
      generation: 1,
      gender: 'male',
      isLiving: false,
      birthYear: 1850,
      branch: 'Đinh Xuân',
    }),
    makeMember({
      id: 'DX_DAUGHTER_LIVING',
      fullName: 'Đinh Thị Hường',
      generation: 2,
      gender: 'female',
      fatherId: 'DX_ROOT',
      isLiving: true,
      birthYear: 1962,
      branch: 'Đinh Xuân',
    }),
    makeMember({
      id: 'DX_DAUGHTER_DECEASED',
      fullName: 'Đinh Thị Lan',
      generation: 2,
      gender: 'female',
      fatherId: 'DX_ROOT',
      isLiving: false,
      birthYear: 1950,
      deathYear: 2020,
      branch: 'Đinh Xuân',
    }),
    makeMember({
      id: 'DX0018',
      fullName: 'Tưởng Đăng An',
      generation: 2,
      gender: 'male',
      fatherId: 'TG_TUONG_CHA',
      isLiving: true,
      birthYear: 1960,
      branch: 'Đinh Xuân', // Lỗi dữ liệu cũ từ GAS gán mặc định "Đinh Xuân" cho Rể!
    }),
    makeMember({
      id: 'TG_TUONG_CHA',
      fullName: 'Tưởng Đăng Đệ',
      generation: 1,
      gender: 'male',
      isLiving: false,
      birthYear: 1930,
      branch: 'Đinh Xuân',
    }),
    makeMember({
      id: 'CHAU_TUONG_BINH',
      fullName: 'Tưởng Đăng Bình',
      generation: 3,
      gender: 'male',
      fatherId: 'DX0018',
      motherId: 'DX_DAUGHTER_LIVING',
      isLiving: true,
      birthYear: 1984,
      branch: 'Đinh Xuân',
    }),
    makeMember({
      id: 'RE_DAU_DECEASED',
      fullName: 'Lê Văn Minh',
      generation: 2,
      gender: 'male',
      isLiving: true,
      birthYear: 1948,
      branch: 'Đinh Xuân',
    }),
    makeMember({
      id: 'CUU_RE_DIVORCED',
      fullName: 'Phạm Văn Cựu',
      generation: 2,
      gender: 'male',
      isLiving: true,
      birthYear: 1954,
      branch: 'Đinh Xuân',
    }),
    makeMember({
      id: 'DX_DAUGHTER_DIVORCED',
      fullName: 'Đinh Thị Mai',
      generation: 2,
      gender: 'female',
      fatherId: 'DX_ROOT',
      isLiving: true,
      birthYear: 1965,
      branch: 'Đinh Xuân',
    }),
  ];

  const marriages: Marriage[] = [
    {
      id: 'M1',
      husbandId: 'DX0018',
      wifeId: 'DX_DAUGHTER_LIVING',
      status: 'married',
      order: 1,
      visibility: 'public',
    },
    {
      id: 'M2',
      husbandId: 'RE_DAU_DECEASED',
      wifeId: 'DX_DAUGHTER_DECEASED',
      status: 'widowed',
      order: 1,
      visibility: 'public',
    },
    {
      id: 'M3',
      husbandId: 'CUU_RE_DIVORCED',
      wifeId: 'DX_DAUGHTER_DIVORCED',
      status: 'divorced',
      order: 1,
      visibility: 'public',
    },
  ];

  const lineageMap = computeLineageAndTagsMap(
    members,
    marriages,
    tags,
    [{ id: 'A1', tagId: 'TAG_DX', memberId: 'DX_ROOT', exclude: false, visibility: 'public' }]
  );
  const hasDx = hasIdentifiedDinhXuanClan(lineageMap);
  assert.equal(hasDx, true);

  // 1) Tưởng Đăng An (Rể) KHÔNG BAO GIỜ bị hiển thị "Đinh Xuân"
  assert.equal(lineageMap['DX0018'].isInLawDinhXuan, true);
  assert.equal(getDisplayBranchLabel(members.find((m) => m.id === 'DX0018')!, lineageMap['DX0018'], hasDx), '');

  const kMap = classifyAllMembersKinship(members, marriages, lineageMap);
  assert.equal(kMap['DX0018'].role, 'in_law');
  assert.equal(kMap['DX0018'].bloodline, 'non_blood');
  assert.equal(kMap['DX0018'].originClanLabel, 'Họ Tưởng');
  assert.equal(kMap['DX0018'].safeBranchLabel, 'Họ Tưởng');
  assert.match(kMap['DX0018'].relationNote, /Rể họ Đinh Xuân · Chồng bà Đinh Thị Hường/);

  // 2) Con gái Nội tộc đã xuất giá (kể cả đã khuất) vẫn là Nội tộc Phụ hệ + Xuất giá độc lập
  assert.equal(kMap['DX_DAUGHTER_LIVING'].bloodline, 'patrilineal');
  assert.equal(kMap['DX_DAUGHTER_LIVING'].role, 'blood');
  assert.equal(kMap['DX_DAUGHTER_LIVING'].livingStatus, 'living');
  assert.equal(kMap['DX_DAUGHTER_LIVING'].familyStatus, 'married_out');
  assert.equal(kMap['DX_DAUGHTER_LIVING'].isMarriedOutDaughter, true);

  assert.equal(kMap['DX_DAUGHTER_DECEASED'].bloodline, 'patrilineal');
  assert.equal(kMap['DX_DAUGHTER_DECEASED'].role, 'blood');
  assert.equal(kMap['DX_DAUGHTER_DECEASED'].livingStatus, 'deceased');
  assert.equal(kMap['DX_DAUGHTER_DECEASED'].familyStatus, 'married_out');
  assert.equal(kMap['DX_DAUGHTER_DECEASED'].isMarriedOutDaughter, true);

  // Con gái Nội tộc vẫn nằm trong phạm vi clan_blood (không bị đẩy ra ngoại tộc)
  const bloodOnly = filterMembersByStatsScope(members, lineageMap, 'clan_blood');
  assert.equal(bloodOnly.some((m) => m.id === 'DX_DAUGHTER_LIVING'), true);
  assert.equal(bloodOnly.some((m) => m.id === 'DX_DAUGHTER_DECEASED'), true);
  assert.equal(bloodOnly.some((m) => m.id === 'DX0018'), false);

  // 3) Cháu ngoại (Tưởng Đăng Bình): mẫu hệ, tách khỏi clan_family, gộp nhanh qua clan_plus_maternal
  assert.equal(kMap['CHAU_TUONG_BINH'].bloodline, 'maternal');
  assert.equal(kMap['CHAU_TUONG_BINH'].role, 'maternal');
  assert.equal(kMap['CHAU_TUONG_BINH'].originClanLabel, 'Họ Tưởng');
  assert.equal(matchesKinshipScope(kMap['CHAU_TUONG_BINH'].role, 'clan_family'), false);
  assert.equal(matchesKinshipScope(kMap['CHAU_TUONG_BINH'].role, 'clan_plus_maternal'), true);

  // 4) Cựu Rể đã ly hôn (Phạm Văn Cựu): tách khỏi isInLawDinhXuan, clan_family, longevity & active branches,
  //    NHƯNG vẫn giữ kết nối cây (không bị báo lỗi hồ sơ mồ côi)
  assert.equal(lineageMap['CUU_RE_DIVORCED'].isInLawDinhXuan, false);
  assert.equal(lineageMap['CUU_RE_DIVORCED'].isFormerInLawDinhXuan, true);
  assert.equal(kMap['CUU_RE_DIVORCED'].role, 'former_in_law');
  assert.equal(matchesKinshipScope(kMap['CUU_RE_DIVORCED'].role, 'clan_family'), false);
  assert.equal(matchesKinshipScope(kMap['CUU_RE_DIVORCED'].role, 'clan_plus_close_ext'), false);

  const familyScope = filterMembersByStatsScope(members, lineageMap, 'clan_family');
  assert.equal(familyScope.some((m) => m.id === 'CUU_RE_DIVORCED'), false);
  assert.equal(familyScope.some((m) => m.id === 'DX0018'), true);

  const patReport = computePatrilinealBranches(members, marriages, lineageMap);
  const extReport = computeExternalKinshipAnalytics({
    members,
    marriages,
    lineageMap,
    patrilinealReport: patReport,
    referenceYear: 2026,
  });
  assert.equal(patReport.trulyUnconnectedCount, 0, 'Cựu Rể vẫn nối cây hợp lệ, không phải hồ sơ đứt gãy');
  assert.deepEqual(extReport.formerInLaws.map((m) => m.id), ['CUU_RE_DIVORCED']);
  // Cựu Rể (sinh 1954 = 72 tuổi) không xuất hiện trong danh sách mừng thọ Hệ Ngoại/Thông gia
  assert.equal(extReport.longevity.metaByMemberId['CUU_RE_DIVORCED'], undefined);

  // Kiểm tra bảng "Các dòng họ liên kết": Họ Tưởng PHẢI có đầy đủ Tưởng Đăng An (Rể ĐX) + Tưởng Đăng Đệ (Thông gia) + Tưởng Đăng Bình (Cháu ngoại)
  const hoTuong = extReport.bySurname.find((r) => r.surname === 'Họ Tưởng');
  assert.ok(hoTuong, 'Phải có nhóm Họ Tưởng');
  assert.equal(hoTuong.total, 3);
  assert.equal(hoTuong.inLawCount, 1);
  assert.equal(hoTuong.maternalCount, 1);
  assert.equal(hoTuong.inLawFamilyCount, 1);
  assert.deepEqual(
    hoTuong.members.map((m) => m.id),
    ['DX0018', 'TG_TUONG_CHA', 'CHAU_TUONG_BINH']
  );

  // Kiểm tra phạm vi thống kê '+ Cháu ngoại' (clan_plus_maternal)
  const plusMat = filterMembersByStatsScope(members, lineageMap, 'clan_plus_maternal');
  assert.equal(plusMat.some((m) => m.id === 'CHAU_TUONG_BINH'), true);
  assert.equal(plusMat.some((m) => m.id === 'DX0018'), true);
  assert.equal(plusMat.some((m) => m.id === 'TG_TUONG_CHA'), false);
  assert.equal(plusMat.some((m) => m.id === 'CUU_RE_DIVORCED'), false);

  // 5) PDF Book Builder mặc định ('clan_family'): loại Cựu Rể & Thông gia, in Họ Tưởng cho Rể, in Xuất giá cho con gái
  const bookHtml = buildGenealogyBookHtml({
    options: {
      bookTitle: 'GIA PHẢ HỌ ĐINH XUÂN',
      subtitle: 'Test',
      motto: 'Motto',
      compilerCredit: 'BQT',
      editionLabel: '2026',
      includeChronicles: false,
      includeGenerationStats: true,
      includeMemberDirectory: true,
      includeEventsAndBurials: false,
      includeScholarships: false,
      branchFilter: 'all',
      maxGeneration: 'all',
      kinshipScope: 'clan_family',
    },
    members,
    marriages,
    lineageMap,
    chronicles: [],
    events: [],
    awards: [],
  });
  assert.match(bookHtml, /Tưởng Đăng An/);
  assert.match(bookHtml, /Họ Tưởng/);
  assert.match(bookHtml, /Nội tộc · Xuất giá/);
  assert.doesNotMatch(bookHtml, /Phạm Văn Cựu/);
  assert.doesNotMatch(bookHtml, /TG_TUONG_CHA/);
  assert.match(bookHtml, /Đời thứ 1 <span class="gen-count">\(1 vị\)<\/span>/);
});

test('Graph-Clustered External Families: separates unrelated Họ Nguyễn, folds singletons & dâu nhánh ngoại, merges Thông gia kép, and splits >=2-gen sub-branches', () => {
  const tags: ClanTag[] = [
    {
      id: 'TAG_DX',
      name: 'Dòng họ Đinh Xuân',
      category: 'DONG_HO',
      color: '#065f46',
      inheritance: 'phu_he',
      order: 1,
      autoAssign: true,
      visibility: 'public',
    },
  ];

  const members: Member[] = [
    // Nội tộc Đinh Xuân
    makeMember({ id: 'DX_TO', fullName: 'Đinh Xuân Tổ', generation: 1, gender: 'male', isLiving: false, birthYear: 1920 }),
    makeMember({ id: 'DX_S1', fullName: 'Đinh Xuân Một', generation: 2, gender: 'male', fatherId: 'DX_TO', birthYear: 1950 }),
    makeMember({ id: 'DX_S2', fullName: 'Đinh Xuân Hai', generation: 2, gender: 'male', fatherId: 'DX_TO', birthYear: 1952 }),
    makeMember({ id: 'DX_S3', fullName: 'Đinh Xuân Ba', generation: 2, gender: 'male', fatherId: 'DX_TO', birthYear: 1954 }),
    makeMember({ id: 'DX_S4', fullName: 'Đinh Xuân Tư', generation: 2, gender: 'male', fatherId: 'DX_TO', birthYear: 1956 }),
    makeMember({ id: 'DX_S5', fullName: 'Đinh Xuân Năm', generation: 2, gender: 'male', fatherId: 'DX_TO', birthYear: 1958 }),
    makeMember({ id: 'DX_DAU_GAI', fullName: 'Đinh Thị Hường', generation: 2, gender: 'female', fatherId: 'DX_TO', birthYear: 1960 }),

    // 1) Hai nhà Họ Nguyễn HOÀN TOÀN KHÔNG LIÊN QUAN NHAU
    makeMember({ id: 'NG1_CHA', fullName: 'Nguyễn Văn Nhất', generation: 1, gender: 'male', birthYear: 1925 }),
    makeMember({ id: 'NG1_DAU', fullName: 'Nguyễn Thị Hoa', generation: 2, gender: 'female', fatherId: 'NG1_CHA', birthYear: 1951 }),
    makeMember({ id: 'NG2_CHA', fullName: 'Nguyễn Văn Nhị', generation: 1, gender: 'male', birthYear: 1928 }),
    makeMember({ id: 'NG2_DAU', fullName: 'Nguyễn Thị Hồng', generation: 2, gender: 'female', fatherId: 'NG2_CHA', birthYear: 1955 }),

    // 2) Thông gia kép: 2 chị em ruột Họ Trần cùng lấy 2 anh em Đinh Xuân (DX_S3 & DX_S4)
    makeMember({ id: 'TR_CHA', fullName: 'Trần Văn Thông', generation: 1, gender: 'male', birthYear: 1930 }),
    makeMember({ id: 'TR_DAU1', fullName: 'Trần Thị Cả', generation: 2, gender: 'female', fatherId: 'TR_CHA', birthYear: 1955 }),
    makeMember({ id: 'TR_DAU2', fullName: 'Trần Thị Thứ', generation: 2, gender: 'female', fatherId: 'TR_CHA', birthYear: 1957 }),

    // 3) Dâu đơn lẻ (chưa nhập cha mẹ, không tạo cụm riêng)
    makeMember({ id: 'BUI_SINGLE', fullName: 'Bùi Thị Đơn', generation: 2, gender: 'female', birthYear: 1960 }),

    // 4) Nhánh Rể Họ Tưởng: có dâu nhánh ngoại đơn lẻ (Hà Thị Thuý -> gom vào Họ Tưởng),
    //    rể nhánh ngoại chưa có con (Võ Văn Chưa -> gom vào Họ Tưởng),
    //    và rể nhánh ngoại ĐÃ CÓ CON mang họ mới (Phạm Văn Minh + Phạm Minh Khôi -> TÁCH NHÁNH PHỤ!)
    makeMember({ id: 'TUONG_CHA', fullName: 'Tưởng Đăng Đệ', generation: 1, gender: 'male', birthYear: 1930 }),
    makeMember({ id: 'TUONG_AN', fullName: 'Tưởng Đăng An', generation: 2, gender: 'male', fatherId: 'TUONG_CHA', birthYear: 1960 }),
    makeMember({ id: 'TUONG_PHUONG', fullName: 'Tưởng Đăng Phương', generation: 3, gender: 'male', fatherId: 'TUONG_AN', motherId: 'DX_DAU_GAI', birthYear: 1987 }),
    makeMember({ id: 'HA_THUY', fullName: 'Hà Thị Thuý', generation: 3, gender: 'female', birthYear: 1989 }),
    makeMember({ id: 'TUONG_BACH', fullName: 'Tưởng Hoàng Bách', generation: 4, gender: 'male', fatherId: 'TUONG_PHUONG', motherId: 'HA_THUY', birthYear: 2015 }),

    // Cháu ngoại gái 1 + Rể ngoại chưa có con (KHÔNG tách)
    makeMember({ id: 'TUONG_MAI', fullName: 'Tưởng Thị Mai', generation: 3, gender: 'female', fatherId: 'TUONG_AN', motherId: 'DX_DAU_GAI', birthYear: 1990 }),
    makeMember({ id: 'VO_CHUA', fullName: 'Võ Văn Chưa', generation: 3, gender: 'male', birthYear: 1989 }),

    // Cháu ngoại gái 2 + Rể ngoại Phạm Văn Minh + Chắt ngoại Phạm Minh Khôi (≥ 2 thế hệ -> TÁCH NHÁNH PHỤ!)
    makeMember({ id: 'TUONG_LAN', fullName: 'Tưởng Thị Lan', generation: 3, gender: 'female', fatherId: 'TUONG_AN', motherId: 'DX_DAU_GAI', birthYear: 1988 }),
    makeMember({ id: 'PHAM_MINH', fullName: 'Phạm Văn Minh', generation: 3, gender: 'male', birthYear: 1986 }),
    makeMember({ id: 'PHAM_KHOI', fullName: 'Phạm Minh Khôi', generation: 4, gender: 'male', fatherId: 'PHAM_MINH', motherId: 'TUONG_LAN', birthYear: 2016 }),
  ];

  const marriages: Marriage[] = [
    { id: 'M_NG1', husbandId: 'DX_S1', wifeId: 'NG1_DAU', status: 'married', order: 1, visibility: 'public' },
    { id: 'M_NG2', husbandId: 'DX_S2', wifeId: 'NG2_DAU', status: 'married', order: 1, visibility: 'public' },
    { id: 'M_TR1', husbandId: 'DX_S3', wifeId: 'TR_DAU1', status: 'married', order: 1, visibility: 'public' },
    { id: 'M_TR2', husbandId: 'DX_S4', wifeId: 'TR_DAU2', status: 'married', order: 1, visibility: 'public' },
    { id: 'M_BUI', husbandId: 'DX_S5', wifeId: 'BUI_SINGLE', status: 'married', order: 1, visibility: 'public' },
    { id: 'M_TUONG', husbandId: 'TUONG_AN', wifeId: 'DX_DAU_GAI', status: 'married', order: 1, visibility: 'public' },
    { id: 'M_HA', husbandId: 'TUONG_PHUONG', wifeId: 'HA_THUY', status: 'married', order: 1, visibility: 'public' },
    { id: 'M_VO', husbandId: 'VO_CHUA', wifeId: 'TUONG_MAI', status: 'married', order: 1, visibility: 'public' },
    { id: 'M_PHAM', husbandId: 'PHAM_MINH', wifeId: 'TUONG_LAN', status: 'married', order: 1, visibility: 'public' },
  ];

  const lineageMap = computeLineageAndTagsMap(members, marriages, tags, [
    { id: 'TA_TO', memberId: 'DX_TO', tagId: 'TAG_DX', exclude: false, visibility: 'public' },
  ]);
  const patReport = computePatrilinealBranches(members, marriages, lineageMap);
  const ext = computeExternalKinshipAnalytics({
    members,
    marriages,
    lineageMap,
    patrilinealReport: patReport,
    referenceYear: 2026,
  });

  // A) Hai nhà Họ Nguyễn KHÔNG được gộp chung: có 2 cụm Họ Nguyễn độc lập
  const nguyenClusters = ext.familyClusters.filter((c) => c.surname === 'Họ Nguyễn');
  assert.equal(nguyenClusters.length, 2, 'Hai nhà họ Nguyễn không liên quan phải tách thành 2 cụm riêng');
  const hoNguyenRow = ext.bySurname.find((r) => r.surname === 'Họ Nguyễn');
  assert.equal(hoNguyenRow?.clusterCount, 2);

  // B) Thông gia kép Họ Trần (2 chị em lấy 2 anh em ĐX) gộp thành ĐÚNG 1 cụm 3 người
  const tranClusters = ext.familyClusters.filter((c) => c.surname === 'Họ Trần');
  assert.equal(tranClusters.length, 1);
  assert.equal(tranClusters[0].total, 3);
  assert.equal(tranClusters[0].inLawCount, 2);
  assert.equal(tranClusters[0].inLawParentCount, 1);

  // C) Dâu đơn lẻ Bùi Thị Đơn được gom vào singletonSummary, KHÔNG đẻ cụm rác trong familyClusters
  assert.equal(ext.familyClusters.some((c) => c.surname === 'Họ Bùi'), false);
  assert.deepEqual(
    ext.singletonSummary.members.map((m) => m.id),
    ['BUI_SINGLE']
  );

  // D) Cụm Họ Tưởng gom Hà Thị Thuý & Võ Văn Chưa (không đẻ Họ Hà / Họ Võ đơn côi),
  //    và tự tách nhánh phụ Họ Phạm (Phạm Văn Minh + Phạm Minh Khôi >= 2 thế hệ)!
  assert.equal(ext.familyClusters.some((c) => c.surname === 'Họ Hà'), false);
  assert.equal(ext.familyClusters.some((c) => c.surname === 'Họ Võ'), false);

  const tuongCluster = ext.familyClusters.find((c) => c.surname === 'Họ Tưởng');
  assert.ok(tuongCluster, 'Phải có cụm Họ Tưởng');
  assert.equal(tuongCluster.isSplitSubBranch, false);
  assert.ok(tuongCluster.members.some((m) => m.id === 'TUONG_AN'));
  assert.ok(tuongCluster.members.some((m) => m.id === 'HA_THUY'), 'Dâu nhánh ngoại đơn lẻ đi theo cụm Họ Tưởng');
  assert.ok(tuongCluster.members.some((m) => m.id === 'VO_CHUA'), 'Rể nhánh ngoại chưa có con ở trong cụm Họ Tưởng');
  assert.ok(tuongCluster.members.some((m) => m.id === 'TUONG_LAN'), 'Cháu ngoại Tưởng Thị Lan vẫn ở cụm Họ Tưởng');
  assert.equal(tuongCluster.members.some((m) => m.id === 'PHAM_MINH'), false);
  assert.equal(tuongCluster.members.some((m) => m.id === 'PHAM_KHOI'), false);

  const phamSubCluster = ext.familyClusters.find((c) => c.surname === 'Họ Phạm');
  assert.ok(phamSubCluster, 'Nhánh Phạm Văn Minh + Phạm Minh Khôi (>=2 thế hệ) phải tự tách thành cụm phụ');
  assert.equal(phamSubCluster.isSplitSubBranch, true);
  assert.match(phamSubCluster.bridgeNote, /Họ Tưởng/);
  assert.deepEqual(
    phamSubCluster.members.map((m) => m.id).sort(),
    ['PHAM_KHOI', 'PHAM_MINH']
  );

  // E) Bảo toàn tổng thành viên: không thất thoát, không tính trùng giữa familyClusters & singletonSummary
  const clusterMemberIds = ext.familyClusters.flatMap((c) => c.members.map((m) => m.id));
  const singletonIds = ext.singletonSummary.members.map((m) => m.id);
  const allAccounted = [...clusterMemberIds, ...singletonIds];
  assert.equal(new Set(allAccounted).size, allAccounted.length, 'Không trùng lặp thành viên giữa các cụm');
  assert.equal(allAccounted.length, 18, 'Khớp đủ 18 thành viên ngoại + dâu/rể ĐX');
});

test('External Family Cluster: picks Rể ngoại Nguyễn Phước Hải as anchor (never child Nguyễn Phước Ngọc) and separates mother Trần Thị Hạ (Họ Trần)', () => {
  const tags: ClanTag[] = [
    {
      id: 'TAG_DX',
      name: 'Dòng họ Đinh Xuân',
      category: 'DONG_HO',
      color: '#065f46',
      inheritance: 'phu_he',
      order: 1,
      autoAssign: true,
      visibility: 'public',
    },
  ];

  // Tái hiện chính xác tình huống: Đinh Thị Em -> Trần Thị Hạ (Đời 14 Ngoại, Họ Trần) <-> Nguyễn Phước Hải -> Ngọc, Linh, Khánh (Đời 15 Ngoại)
  const members: Member[] = [
    makeMember({ id: 'DX_ROOT', fullName: 'Đinh Xuân Tổ', generation: 12, gender: 'male', isLiving: false, birthYear: 1910 }),
    makeMember({ id: 'DX_EM', fullName: 'Đinh Thị Em', generation: 13, gender: 'female', fatherId: 'DX_ROOT', birthYear: 1940 }),
    makeMember({ id: 'TRAN_HA', fullName: 'Trần Thị Hạ', generation: 14, gender: 'female', motherId: 'DX_EM', birthYear: 1963 }),
    makeMember({ id: 'NP_HAI', fullName: 'Nguyễn Phước Hải', generation: 14, gender: 'male' }), // Chưa có năm sinh như ảnh thực tế
    makeMember({ id: 'NP_NGOC', fullName: 'Nguyễn Phước Ngọc', generation: 15, gender: 'female', fatherId: 'NP_HAI', motherId: 'TRAN_HA', birthYear: 1988 }),
    makeMember({ id: 'NP_LINH', fullName: 'Nguyễn Phước Linh', generation: 15, gender: 'female', fatherId: 'NP_HAI', motherId: 'TRAN_HA', birthYear: 1991 }),
    makeMember({ id: 'NP_KHANH', fullName: 'Nguyễn Phước Khánh', generation: 15, gender: 'male', fatherId: 'NP_HAI', motherId: 'TRAN_HA', birthYear: 1997 }),
  ];

  const marriages: Marriage[] = [
    { id: 'M_NP', husbandId: 'NP_HAI', wifeId: 'TRAN_HA', status: 'married', order: 1, visibility: 'public' },
  ];

  const lineageMap = computeLineageAndTagsMap(members, marriages, tags, [
    { id: 'TA_ROOT', memberId: 'DX_ROOT', tagId: 'TAG_DX', exclude: false, visibility: 'public' },
  ]);
  const patReport = computePatrilinealBranches(members, marriages, lineageMap);
  const ext = computeExternalKinshipAnalytics({
    members,
    marriages,
    lineageMap,
    patrilinealReport: patReport,
    referenceYear: 2026,
  });

  const npCluster = ext.familyClusters.find((c) => c.surname === 'Họ Nguyễn Phước');
  assert.ok(npCluster, 'Phải có cụm Họ Nguyễn Phước');
  // 1) Tên cụm PHẢI lấy theo Rể ngoại Nguyễn Phước Hải (KHÔNG phải con Nguyễn Phước Ngọc!)
  assert.equal(npCluster.anchorMemberId, 'NP_HAI');
  assert.equal(npCluster.title, 'Họ Nguyễn Phước · Nhánh Rể ngoại Nguyễn Phước Hải');
  assert.equal(npCluster.isSplitSubBranch, false, 'Không gắn nhãn Nhánh tách khi không có cụm cha Họ Trần nhiều người');
  assert.match(npCluster.bridgeNote, /Nguyễn Phước Hải.*Trần Thị Hạ/);
  assert.match(npCluster.bridgeNote, /Đinh Thị Em/);

  // 2) Cụm Họ Nguyễn Phước CHỈ gồm 4 người (Cha Nguyễn Phước Hải + 3 con), KHÔNG đếm lẫn mẹ Trần Thị Hạ vào số cháu ngoại!
  assert.equal(npCluster.total, 4);
  assert.equal(npCluster.maternalCount, 3, 'Chỉ đếm đúng 3 con đời 15 (không đếm lẫn mẹ Trần Thị Hạ)');
  assert.equal(npCluster.maternalInLawCount, 1);
  // Cha Nguyễn Phước Hải đứng ĐẦU danh sách (trước cả 3 con!)
  assert.deepEqual(
    npCluster.members.map((m) => m.id),
    ['NP_HAI', 'NP_NGOC', 'NP_LINH', 'NP_KHANH']
  );

  // 3) Mẹ Trần Thị Hạ (Cháu ngoại Đời 14 · Họ Trần, chưa nhập cha Họ Trần) nằm gọn trong singletonSummary, không thất thoát
  assert.deepEqual(
    ext.singletonSummary.members.map((m) => m.id),
    ['TRAN_HA']
  );
});




