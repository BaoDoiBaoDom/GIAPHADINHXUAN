import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_MEMBERS } from '../data/seedData';
import { SEED_MARRIAGES, SEED_TAGS, SEED_TAG_ASSIGNMENTS } from '../data/seedV42';
import type { Member, Marriage } from '../types/genealogy';
import {
  buildEffectiveTagMap,
  buildTree5,
  calculateKinship,
  computeClanStats,
  filterMembers,
  getMemberMarriages,
  normalizeVietnamese,
} from './genealogy';
import { parseAppsScriptPayload, parseSchemaV42Bundle } from './importer';
import { validateMemberInput } from './validation';

test('normalizeVietnamese strips accents and handles đ/Đ cleanly', () => {
  assert.equal(normalizeVietnamese('Đinh Xuân Minh'), 'dinh xuan minh');
  assert.equal(normalizeVietnamese('Chi Trưởng'), 'chi truong');
});

test('filterMembers filters by accent-insensitive search, generation, tag, memorial, and status', () => {
  const tagMap = buildEffectiveTagMap(
    SEED_MEMBERS,
    SEED_TAGS,
    SEED_TAG_ASSIGNMENTS,
    SEED_MARRIAGES
  );

  const byName = filterMembers(
    SEED_MEMBERS,
    {
      search: 'dinh xuan tuan',
      generation: 'all',
      branch: 'all',
      tagId: 'all',
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
    },
    tagMap
  );
  assert.equal(byName.length, 1);
  assert.equal(byName[0].id, 'DX-04-001');

  const byTag = filterMembers(
    SEED_MEMBERS,
    {
      search: '',
      generation: 'all',
      branch: 'all',
      tagId: 'THE0002', // Chi Trưởng (hau_due_va_hon_phoi)
      gender: 'all',
      status: 'all',
      province: 'all',
      onlyClanMemorial: false,
    },
    tagMap
  );
  assert.ok(byTag.some((m) => m.id === 'DX-04-001'));
  assert.ok(byTag.some((m) => m.id === 'DX-04-002')); // spouse included via hau_due_va_hon_phoi
  assert.equal(byTag.some((m) => m.id === 'DX-02-005'), false); // Chi Ba excluded

  const clanMemorialOnly = filterMembers(SEED_MEMBERS, {
    search: '',
    generation: 'all',
    branch: 'all',
    tagId: 'all',
    gender: 'all',
    status: 'all',
    province: 'all',
    onlyClanMemorial: true,
  });
  assert.ok(clanMemorialOnly.some((m) => m.id === 'DX-01-001'));
});

test('buildEffectiveTagMap respects GanThe.exclude (LoaiTru=TRUE) override', () => {
  const assignmentsWithExclude = [
    ...SEED_TAG_ASSIGNMENTS,
    {
      id: 'GT_EX_1',
      memberId: 'DX-04-001',
      tagId: 'THE0001',
      exclude: true,
      visibility: 'public' as const,
    },
  ];
  const map = buildEffectiveTagMap(
    SEED_MEMBERS,
    SEED_TAGS,
    assignmentsWithExclude,
    SEED_MARRIAGES
  );
  assert.equal((map.get('DX-04-001') ?? []).some((t) => t.id === 'THE0001'), false);
  // Child of excluded node should not inherit through excluded parent
  assert.equal((map.get('DX-05-001') ?? []).some((t) => t.id === 'THE0001'), false);
  // Unrelated sibling branch still inherits THE0001
  assert.equal((map.get('DX-04-003') ?? []).some((t) => t.id === 'THE0001'), true);
});

test('buildTree5 assembles grandparents, parents, siblings, spouses, children, and grandchildren', () => {
  const tree = buildTree5('DX-04-001', SEED_MEMBERS, SEED_MARRIAGES);
  assert.ok(tree);
  assert.equal(tree.focus.fullName, 'Đinh Xuân Tuấn');
  assert.equal(tree.father?.id, 'DX-03-001');
  assert.equal(tree.mother?.id, 'DX-03-002');
  assert.equal(tree.paternalGrandparents.length, 2);
  assert.equal(tree.spouses[0]?.id, 'DX-04-002');
  assert.equal(tree.youngerSiblings.some((s) => s.id === 'DX-04-003'), true);
  assert.equal(tree.children.length, 2);
  assert.equal(tree.children[0].member.id, 'DX-05-001');
});

test('calculateKinship handles direct, sibling, uncle, cousin, in-law, multi-marriage, and adopted parent', () => {
  const grand = calculateKinship('DX-05-001', 'DX-03-001', SEED_MEMBERS, SEED_MARRIAGES);
  assert.ok(grand);
  assert.equal(grand.relationType, 'direct');
  assert.equal(grand.aCallsB, 'Ông nội');
  assert.equal(grand.bCallsA, 'Cháu nội');

  const uncle = calculateKinship('DX-05-001', 'DX-04-003', SEED_MEMBERS, SEED_MARRIAGES);
  assert.ok(uncle);
  assert.equal(uncle.aCallsB, 'Chú');
  assert.equal(uncle.bCallsA, 'Cháu ruột');

  const cousin = calculateKinship('DX-05-005', 'DX-05-001', SEED_MEMBERS, SEED_MARRIAGES);
  assert.ok(cousin);
  assert.equal(cousin.aCallsB, 'Anh họ');
  assert.ok(cousin.bCallsA.startsWith('Em ') && cousin.bCallsA.endsWith('họ'));

  const inlaw = calculateKinship('DX-03-001', 'DX-04-002', SEED_MEMBERS, SEED_MARRIAGES);
  assert.ok(inlaw);
  assert.equal(inlaw.relationType, 'inlaw');
  assert.equal(inlaw.aCallsB, 'Con dâu');

  // Adopted parent (QuanHeCha = nuoi) & multi-marriage (HonNhan)
  const syntheticMembers: Member[] = [
    { id: 'M1', fullName: 'Đinh Xuân A', gender: 'male', generation: 1, branch: 'Chi 1', isLiving: true, spouseIds: [], visibility: 'public' },
    { id: 'W1', fullName: 'Nguyễn Thị B', gender: 'female', generation: 1, branch: 'Chi 1', isLiving: true, spouseIds: [], visibility: 'public' },
    { id: 'W2', fullName: 'Trần Thị C', gender: 'female', generation: 1, branch: 'Chi 1', isLiving: true, spouseIds: [], visibility: 'public' },
    { id: 'C1', fullName: 'Đinh Xuân D', gender: 'male', generation: 2, branch: 'Chi 1', isLiving: true, fatherId: 'M1', fatherRelation: 'nuoi', spouseIds: [], visibility: 'public' },
  ];
  const syntheticMarriages: Marriage[] = [
    { id: 'HN1', husbandId: 'M1', wifeId: 'W1', status: 'divorced', marriageYear: 1990, divorceYear: 2000, order: 1, visibility: 'public' },
    { id: 'HN2', husbandId: 'M1', wifeId: 'W2', status: 'married', marriageYear: 2005, order: 2, visibility: 'public' },
  ];

  const mList = getMemberMarriages(syntheticMembers[0], syntheticMembers, syntheticMarriages);
  assert.equal(mList.length, 2);
  assert.equal(mList[0].marriage.status, 'divorced');
  assert.equal(mList[1].spouse.id, 'W2');

  const adopted = calculateKinship('C1', 'M1', syntheticMembers, syntheticMarriages);
  assert.equal(adopted?.aCallsB, 'Cha nuôi');
  assert.equal(adopted?.bCallsA, 'Con nuôi');
});

test('computeClanStats computes generation totals, living counts, clan memorials, and longevity tiers', () => {
  const stats = computeClanStats(SEED_MEMBERS, 2026);
  assert.equal(stats.total, SEED_MEMBERS.length);
  assert.equal(stats.living + stats.deceased, SEED_MEMBERS.length);
  assert.equal(stats.maxGeneration, 5);
  assert.ok(stats.clanMemorialCount >= 2);
  const ninetyPlus = stats.longevityTiers.find((t) => t.minAge === 90);
  assert.ok(ninetyPlus);
  assert.equal(ninetyPlus.members.some((m) => m.id === 'DX-03-001'), true);
});

test('parseSchemaV42Bundle imports full 15-sheet CSDL GIA PHA DINH XUAN v4.2 JSON and isolates PII', () => {
  const bundleJson = JSON.stringify({
    schemaVersion: '4.2',
    spreadsheetName: 'CSDL GIA PHẢ ĐINH XUÂN',
    sheets: {
      ThanhVien: [
        {
          ID: 'DX0001',
          HoTen: 'Đinh Xuân Long',
          GioiTinh: 'Nam',
          NamSinh: '1948',
          TrangThai: 'Còn sống',
          TinhThanh: 'TP. Hồ Chí Minh',
          DiaChiChiTiet: '123 Đường ABC, Quận 1',
          QueQuan: 'Xã Xuân Hòa, Nam Đàn',
          SoDienThoai: '0901234567',
          CCCD: '040048000001',
          Gmail: 'long@example.com',
          GhiChuNoiBo: 'Ghi chú nội bộ chỉ admin thấy',
          DoiGhiDe: '3',
          QuanHeCha: 'ruot',
          ToChucGioDongHo: 'FALSE',
          NgayMat_NhuanAm: 'FALSE',
          DaXoa: 'FALSE',
          PhienBan: '4',
        },
        {
          ID: 'DX0002',
          HoTen: 'Nguyễn Thị Mai',
          GioiTinh: 'Nữ',
          NamSinh: '1950',
          TrangThai: 'Đã mất',
          NgayMat_Am: '20/07',
          NgayMat_NhuanAm: 'TRUE',
          ToChucGioDongHo: 'TRUE',
          DaXoa: 'FALSE',
        },
        {
          ID: 'DX0003',
          HoTen: 'Đinh Xuân Con',
          GioiTinh: 'Nam',
          NamSinh: '1975',
          Cha_ID: 'DX0001',
          Me_ID: 'DX0002',
          TrangThai: 'Còn sống',
          DaXoa: 'FALSE',
        },
      ],
      HonNhan: [
        {
          ID_HonNhan: 'HN0001',
          Chong_ID: 'DX0001',
          Vo_ID: 'DX0002',
          TrangThaiHonNhan: 'Đang kết hôn',
          NamKetHon: '1972',
          ThuTu: '1',
        },
      ],
      The: [
        {
          ID_The: 'THE0001',
          TenThe: 'Dòng họ Đinh Xuân',
          Loai: 'DONG_HO',
          Mau: '#065f46',
          KeThua: 'hau_due',
          TuDong: 'FALSE',
          ThuTu: '1',
        },
      ],
      GanThe: [
        {
          ID: 'GT00001',
          ThanhVien_ID: 'DX0001',
          The_ID: 'THE0001',
          LoaiTru: 'FALSE',
        },
      ],
      Album: [
        {
          ID_Album: 'ALB0001',
          ThanhVien_ID: 'DX0001',
          TenAlbum: 'Gia đình',
          QuyenXem: 'CONG_KHAI',
        },
      ],
      KhoAnh: [
        {
          ID_Anh: 'ANH0001',
          ThanhVien_ID: 'DX0001',
          Album_ID: 'ALB0001',
          URL_Anh: 'https://drive.google.com/thumbnail?id=123',
          TieuDe: 'Ảnh đại diện',
          LoaiMedia: 'image',
          NguoiTrongAnh: 'DX0001,DX0002',
          QuyenXem: 'CONG_KHAI',
          DaXoa: 'FALSE',
        },
      ],
      SuKien: [
        {
          ID_SuKien: 'SK0001',
          TenSuKien: 'Giỗ Tổ đại gia đình Đinh Xuân',
          NgayDienRa: '20/07',
          LoaiLich: 'Âm lịch',
          ThanhVien_ID: 'DX0001',
          LapLai: 'HangNam',
          NhacTruocNgay: '7',
          NhuanAm: 'FALSE',
        },
      ],
      LichSu: [
        {
          ID: 'LS001',
          Phan: 'LOI_TUA',
          ThuTu: '1',
          TieuDe: 'Lời Tựa',
          NoiDung: 'Cây có gốc, nước có nguồn, muôn đời con cháu ghi nhớ công ơn tổ tiên.',
        },
      ],
      CauHinh: [{ Khoa: 'SchemaVersion', GiaTri: '4.2' }],
    },
  });

  const report = parseSchemaV42Bundle(bundleJson);
  assert.equal(report.isMultiSheetBundle, true);
  assert.equal(report.members.length, 3);
  assert.equal(report.privatePii.length, 1);
  assert.equal(report.privatePii[0].cccd, '040048000001');
  assert.equal(report.privatePii[0].phone, '0901234567');
  // Public member record MUST NOT contain raw PII properties
  assert.equal('cccd' in report.members[0], false);
  assert.equal('phone' in report.members[0], false);
  // HonNhan hydrated into spouseIds and generation inferred for child DX0003 (3 + 1 = 4)
  assert.deepEqual(report.members[0].spouseIds, ['DX0002']);
  assert.equal(report.members[2].generation, 4);
  assert.equal(report.members[1].isLunarLeapDeath, true);
  assert.equal(report.members[1].isClanMemorial, true);
  assert.equal(report.marriages.length, 1);
  assert.equal(report.tags.length, 1);
  assert.equal(report.tagAssignments.length, 1);
  assert.equal(report.albums.length, 1);
  assert.equal(report.media.length, 1);
  assert.deepEqual(report.media[0].taggedMemberIds, ['DX0001', 'DX0002']);
  assert.equal(report.events.length, 1);
  assert.equal(report.chronicles.length, 1);
  assert.equal(report.chronicles[0].section, 'LOI_TUA');
  assert.equal(report.settings.length, 1);
});

test('parseAppsScriptPayload preserves backward compatibility with single-table CSV', () => {
  const csvPayload = [
    'ID,HoTen,GioiTinh,Doi,ChiNhanh,NamSinh,NamMat,NgayGioAm,TinhThanh',
    'DX-99-001,Đinh Xuân Lộc,Nam,2,Chi Hai,1915,1988,12/05 ÂL,Hà Nội',
    'DX-99-002,,Nữ,3,Chi Hai,1950,,,Hà Nội',
  ].join('\n');
  const csvRes = parseAppsScriptPayload(csvPayload);
  assert.equal(csvRes.members.length, 1);
  assert.equal(csvRes.skipped, 1);
  assert.equal(csvRes.members[0].isLiving, false);
  assert.equal(csvRes.members[0].lunarMemorialDate, '12/05 ÂL');
});

test('validateMemberInput rejects empty name and deathYear earlier than birthYear', () => {
  const emptyCheck = validateMemberInput({
    fullName: ' ',
    gender: 'male',
    generation: 4,
    branch: 'Chi Trưởng',
    isLiving: true,
  });
  assert.equal(emptyCheck.valid, false);
  assert.ok(emptyCheck.errors.fullName);

  const yearCheck = validateMemberInput({
    fullName: 'Đinh Xuân Kiểm',
    gender: 'male',
    generation: 3,
    branch: 'Chi Trưởng',
    birthYear: 1960,
    deathYear: 1950,
    isLiving: false,
  });
  assert.equal(yearCheck.valid, false);
  assert.ok(yearCheck.errors.deathYear);
});
