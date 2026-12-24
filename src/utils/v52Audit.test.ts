import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseSchemaV42Bundle } from './importer';
import {
  buildAlbumDedupKey,
  isAvatarMediaItem,
  normalizeMediaLinkInput,
  planAlbumDeduplication,
  planPrivatizeAvatarMedia,
} from './mediaTools';
import {
  buildUnifiedAccountDirectory,
  planGasAccountSync,
} from './rbacTools';
import type {
  Album,
  MediaItem,
  Member,
  MemberPrivatePii,
  RoleBindingRecord,
  UserAccountRecord,
} from '../types/genealogy';

describe('v5.2 Audit: Zero-data-loss GAS v4.2 import & Kho ảnh optimization', () => {
  it('parses all GAS v4.2 sheets, resolves R2 & bare Drive IDs, deduplicates albums, privatizes avatars, and extracts identified accounts + audit logs', () => {
    const payload = {
      CauHinh: [
        { Key: 'HienThiR2Url', Value: 'https://cdn.dinhxuan.vn', MoTa: 'R2 CDN' },
        { Key: 'TenDongHo', Value: 'Dòng họ Đinh Xuân' },
      ],
      ThanhVien: [
        {
          ID: 'TV_001',
          HoTen: 'Đinh Xuân An',
          GioiTinh: 'Nam',
          Doi: 5,
          ThuTuCon: 2,
          TieuSu: 'Trưởng ban liên lạc',
          GhiChu: 'Ghi chú nội bộ GAS',
          SoDT: '0912345678',
          Email: 'an.dinh@gmail.com',
          DiaChi: 'Hà Nội',
          AnhDaiDien: '1AbCdEfGhIjKlMnOpQrStUvWxYz123456',
          NguoiCapNhat: 'admin@dinhxuan.vn',
        },
        {
          ID: 'TV_002',
          HoTen: 'Đinh Xuân Bình',
          GioiTinh: 'Nam',
          Doi: 6,
          IDCha: 'TV_001',
          SoDT: '0987654321',
          Email: 'binh.dinh@gmail.com',
        },
      ],
      Album: [
        { ID: 'ALB_1', TenAlbum: 'Lễ Giỗ Tổ 2025', MoTa: 'Ảnh lễ giỗ', PhamVi: 'public' },
        { ID: 'ALB_2', TenAlbum: '  le gio to 2025 ', PhamVi: 'public' },
        { ID: 'ALB_3', TenAlbum: 'Ảnh đại diện thành viên', PhamVi: 'public' },
      ],
      KhoAnh: [
        {
          ID: 'ANH_1',
          IDAlbum: 'ALB_2',
          TieuDe: 'Lễ dâng hương',
          URL: 'r2://gio-to/dang-huong.jpg',
          LoaiAnh: 'SuKien',
          PhamVi: 'public',
        },
        {
          ID: 'ANH_2',
          IDAlbum: 'ALB_3',
          IDThanhVien: 'TV_001',
          TieuDe: 'Ảnh đại diện Đinh Xuân An',
          URL: '1AbCdEfGhIjKlMnOpQrStUvWxYz123456',
          LoaiAnh: 'DaiDien',
          PhamVi: 'public',
        },
        {
          ID: 'DOC_1',
          TieuDe: 'Gia phả chữ Hán 1920',
          URL: 'https://drive.google.com/file/d/2XyZaBcDeFgHiJkLmNoPqRsTuVwXyZ123/view',
          LoaiMedia: 'document',
          PhanLoaiTaiLieu: 'GIA_PHA_CO',
          DinhDangTep: 'PDF',
        },
      ],
      SuKien: [
        {
          ID: 'SK_1',
          TenSuKien: 'Giỗ Tổ Chi 1',
          NgayAm: '15/03',
          DiaDiem: 'Nhà thờ họ Đinh Xuân',
          Loai: 'GioTo',
        },
      ],
      LichSu: [
        {
          ID: 'LS_1',
          TieuDe: 'Khởi thủy dòng họ',
          GiaiDoan: 'Thế kỷ 17',
          TomTat: 'Cụ Tổ lập ấp',
          NoiDung: 'Chi tiết lịch sử dòng họ...',
        },
      ],
      PhanQuyen: [
        {
          Email: 'an.dinh@gmail.com',
          VaiTro: 'manager',
          IDThanhVien: 'TV_001',
          GhiChu: 'Ban liên lạc',
        },
      ],
      NhatKy: [
        {
          ID: 'LOG_1',
          ThoiGian: '2026-01-10T08:00:00Z',
          NguoiThucHien: 'admin@dinhxuan.vn',
          HanhDong: 'IMPORT_GAS',
          DoiTuong: 'TV_001',
          ChiTiet: 'Nạp dữ liệu mẫu',
        },
      ],
    };

    const report = parseSchemaV42Bundle(JSON.stringify(payload));
    assert.equal(report.members.length, 2);

    const an = report.members.find((m) => m.id === 'TV_001')!;
    assert.equal(an.birthOrder, 2);
    assert.ok(an.biography?.includes('Trưởng ban liên lạc'));
    assert.ok(an.biography?.includes('Ghi chú nội bộ GAS'));
    assert.ok(an.photoUrl?.includes('1AbCdEfGhIjKlMnOpQrStUvWxYz123456'));

    // Private PII extracted without loss
    assert.equal(report.privatePii.length, 2);
    const anPii = report.privatePii.find((p) => p.memberId === 'TV_001')!;
    assert.equal(anPii.phone, '0912345678');
    assert.equal(anPii.email, 'an.dinh@gmail.com');
    assert.equal(anPii.detailedAddress, 'Hà Nội');

    // Duplicate album "Lễ Giỗ Tổ 2025" collapsed and media remapped
    assert.equal(report.deduplicatedAlbumsCount, 1);
    assert.equal(report.albums.length, 2);
    const eventPhoto = report.media.find((m) => m.id === 'ANH_1')!;
    assert.equal(eventPhoto.url, 'https://cdn.dinhxuan.vn/gio-to/dang-huong.jpg');
    assert.ok(report.albums.some((a) => a.id === eventPhoto.albumId));

    // Avatar photo & avatar album automatically privatized
    const avatarPhoto = report.media.find((m) => m.id === 'ANH_2')!;
    assert.equal(avatarPhoto.visibility, 'private');
    assert.ok((report.privatizedAvatarsCount ?? 0) >= 1);
    const avatarAlbum = report.albums.find((a) => a.id === 'ALB_3')!;
    assert.equal(avatarAlbum.visibility, 'private');

    // Document category & format preserved
    const doc = report.media.find((m) => m.id === 'DOC_1')!;
    assert.equal(doc.mediaType, 'document');
    assert.equal(doc.docCategory, 'GIA_PHA_CO');

    // Events, Chronicles, Audit logs preserved
    assert.equal(report.events[0].location, 'Nhà thờ họ Đinh Xuân');
    assert.equal(report.chronicles[0].period, 'Thế kỷ 17');
    assert.equal(report.chronicles[0].summary, 'Cụ Tổ lập ấp');
    assert.equal(report.auditLogs?.length, 1);

    // RoleBindings enriched with phone from ThanhVien + auto-extracted TV_002 identified account
    const roleBindings = report.roleBindings ?? [];
    assert.equal(roleBindings.length, 2);
    const anBinding = roleBindings.find((r) => r.email === 'an.dinh@gmail.com')!;
    assert.equal(anBinding.role, 'manager');
    assert.equal(anBinding.phone, '0912345678');
    const binhBinding = roleBindings.find((r) => r.email === 'binh.dinh@gmail.com')!;
    assert.equal(binhBinding.role, 'verified_member');
    assert.equal(binhBinding.memberId, 'TV_002');
    assert.equal(binhBinding.phone, '0987654321');
  });

  it('normalizes bare Google Drive file IDs cleanly for images and videos', () => {
    const img = normalizeMediaLinkInput('1AbCdEfGhIjKlMnOpQrStUvWxYz123456', 'image');
    assert.equal(img.source, 'drive');
    assert.ok(img.url.includes('lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456'));

    const vid = normalizeMediaLinkInput('1AbCdEfGhIjKlMnOpQrStUvWxYz123456', 'video');
    assert.equal(vid.source, 'drive_video');
    assert.ok(vid.url.includes('drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view'));
  });

  it('planAlbumDeduplication merges duplicate album names keeping the richest album', () => {
    const albums: Album[] = [
      { id: 'ALB_EMPTY', title: 'Họp mặt đầu xuân', visibility: 'public' },
      { id: 'ALB_RICH', title: '  hop mat dau xuan  ', description: 'Đầy đủ ảnh', visibility: 'public' },
      { id: 'ALB_OTHER', title: 'Nhà thờ họ', visibility: 'public' },
    ];
    const media: MediaItem[] = [
      { id: 'M1', albumId: 'ALB_RICH', url: 'https://example.com/1.jpg', title: 'Ảnh 1', mediaType: 'image', order: 1, taggedMemberIds: [], visibility: 'public' },
      { id: 'M2', albumId: 'ALB_EMPTY', url: 'https://example.com/2.jpg', title: 'Ảnh 2', mediaType: 'image', order: 2, taggedMemberIds: [], visibility: 'public' },
      { id: 'M3', albumId: 'ALB_RICH', url: 'https://example.com/3.jpg', title: 'Ảnh 3', mediaType: 'image', order: 3, taggedMemberIds: [], visibility: 'public' },
    ];

    assert.equal(buildAlbumDedupKey(albums[0]), buildAlbumDedupKey(albums[1]));
    const plan = planAlbumDeduplication(albums, media);
    assert.equal(plan.keptAlbums.length, 2);
    assert.deepEqual(plan.removedAlbumIds, ['ALB_EMPTY']);
    assert.equal(plan.albumIdRemap['ALB_EMPTY'], 'ALB_RICH');
    assert.equal(plan.remappedMedia.find((m) => m.id === 'M2')?.albumId, 'ALB_RICH');
  });

  it('isAvatarMediaItem & planPrivatizeAvatarMedia detect avatars by photoType, album, title, and member photoUrl', () => {
    const members: Member[] = [
      {
        id: 'TV_10',
        fullName: 'Đinh Xuân C',
        gender: 'male',
        generation: 7,
        branch: 'Chi 1',
        isLiving: true,
        spouseIds: [],
        visibility: 'public',
        photoUrl: 'https://cdn.example.com/avatar-c.jpg',
      },
    ];
    const albums: Album[] = [
      { id: 'ALB_AV', title: 'Ảnh đại diện', visibility: 'public' },
      { id: 'ALB_EV', title: 'Sự kiện', visibility: 'public' },
    ];
    const media: MediaItem[] = [
      { id: 'A1', albumId: 'ALB_EV', url: 'https://cdn.example.com/avatar-c.jpg', title: 'C', mediaType: 'image', order: 1, taggedMemberIds: [], visibility: 'public' },
      { id: 'A2', albumId: 'ALB_AV', url: 'https://cdn.example.com/other.jpg', title: 'Khác', mediaType: 'image', order: 2, taggedMemberIds: [], visibility: 'members' },
      { id: 'A3', albumId: 'ALB_EV', url: 'https://cdn.example.com/group.jpg', title: 'Ảnh tập thể', photoType: 'GiaDinh', mediaType: 'image', order: 3, taggedMemberIds: [], visibility: 'public' },
    ];

    assert.equal(isAvatarMediaItem(media[0], members, albums), true);
    assert.equal(isAvatarMediaItem(media[1], members, albums), true);
    assert.equal(isAvatarMediaItem(media[2], members, albums), false);

    const plan = planPrivatizeAvatarMedia(media, members, albums);
    assert.equal(plan.changedItems.length, 2);
    assert.equal(plan.avatarAlbumsToPrivatize.length, 1);
    assert.equal(plan.updatedMedia.find((m) => m.id === 'A3')?.visibility, 'public');
  });

  it('planGasAccountSync & buildUnifiedAccountDirectory sync GAS Gmail + phone numbers to users and bindings', () => {
    const members: Member[] = [
      { id: 'TV_1', fullName: 'Đinh Xuân A', gender: 'male', generation: 5, branch: 'Chi 1', isLiving: true, spouseIds: [], visibility: 'public' },
      { id: 'TV_2', fullName: 'Đinh Xuân B', gender: 'male', generation: 6, branch: 'Chi 2', isLiving: true, spouseIds: [], visibility: 'public' },
    ];
    const privatePiiMap: Record<string, MemberPrivatePii> = {
      TV_1: { memberId: 'TV_1', email: 'a@gmail.com', phone: '0901111222' },
      TV_2: { memberId: 'TV_2', email: 'b@gmail.com', phone: '0903333444' },
    };
    const roleBindings: RoleBindingRecord[] = [
      { id: 'rb_a', email: 'a@gmail.com', role: 'manager', status: 'active' },
    ];
    const userAccounts: UserAccountRecord[] = [
      { uid: 'uid_a', email: 'a@gmail.com', displayName: 'A' },
      { uid: 'uid_b', email: 'b@gmail.com', displayName: 'B' },
    ];

    const plan = planGasAccountSync({
      members,
      privatePiiMap,
      roleBindings,
      userAccounts,
      adminRecords: [],
      managerRecords: [],
    });

    // Enriches rb_a with phone & memberId, creates rb_b from TV_2 PII
    assert.equal(plan.bindingsToSave.length, 2);
    assert.equal(plan.usersToUpdate.length, 2);
    assert.equal(plan.managersToGrant.length, 1);
    assert.equal(plan.managersToGrant[0].uid, 'uid_a');

    // Unified directory also surfaces PII phone immediately
    const dir = buildUnifiedAccountDirectory({
      members,
      userAccounts,
      roleBindings,
      adminRecords: [],
      managerRecords: [],
      privatePiiMap,
      bootstrapAdminEmail: 'doi3.anmcatphcm@gmail.com',
    });
    const rowA = dir.find((r) => r.email === 'a@gmail.com');
    assert.equal(rowA?.phone, '0901111222');
  });
});
