import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_MEMBERS } from '../data/seedData';
import { SEED_MARRIAGES } from '../data/seedV42';
import { buildAlertsBundle } from './alerts';
import { computeClanStats, getLongevityTierInfo } from './genealogy';
import { parseSchemaV42Bundle } from './importer';
import {
  BOOTSTRAP_ADMIN_EMAILS,
  DEFAULT_HOME_CUSTOMIZATION,
  HOME_BACKGROUND_PRESETS,
  HOME_EVENT_PRESETS,
  PRIMARY_OWNER_EMAIL,
  buildAuthorizedMemberEmailMap,
  buildUnifiedAccountDirectory,
  canViewMediaItem,
  filterUnifiedAccounts,
  isBootstrapAdminEmail,
  normalizeRoleTo4Tier,
  parseHomeCustomization,
  sanitizeSafeImageUrl,
} from './rbacTools';
import { formatRoleTierLabel, resolveUserRoleTier } from './syncEngine';
import type { Member, RoleBindingRecord, UserAccountRecord } from '../types/genealogy';

test('4-tier RBAC role resolution & dual bootstrap owner emails', () => {
  assert.equal(PRIMARY_OWNER_EMAIL, 'thaidx86@gmail.com');
  assert.ok(BOOTSTRAP_ADMIN_EMAILS.includes('doi3.anmcatphcm@gmail.com'));
  assert.ok(BOOTSTRAP_ADMIN_EMAILS.includes('thaidx86@gmail.com'));
  assert.equal(isBootstrapAdminEmail('THAIDX86@gmail.com'), true);
  assert.equal(isBootstrapAdminEmail('doi3.anmcatphcm@gmail.com'), true);
  assert.equal(isBootstrapAdminEmail('someone@gmail.com'), false);

  const mockUser = { uid: 'u1', email: 'member@gmail.com', emailVerified: true };
  assert.equal(resolveUserRoleTier(null, false, undefined, false), 'guest');
  assert.equal(resolveUserRoleTier(mockUser, false, undefined, false), 'guest');
  assert.equal(resolveUserRoleTier(mockUser, false, 'DX-04-001', false), 'verified_member');
  assert.equal(resolveUserRoleTier(mockUser, false, undefined, true), 'manager');
  assert.equal(resolveUserRoleTier(mockUser, true, undefined, true), 'admin');

  assert.equal(normalizeRoleTo4Tier('admin'), 'admin');
  assert.equal(normalizeRoleTo4Tier('manager'), 'manager');
  assert.equal(normalizeRoleTo4Tier('editor'), 'manager');
  assert.equal(normalizeRoleTo4Tier('user'), 'verified_member');
  assert.equal(normalizeRoleTo4Tier('verified_member'), 'verified_member');
  assert.equal(normalizeRoleTo4Tier('guest'), 'guest');
  assert.equal(normalizeRoleTo4Tier('viewer'), 'guest');

  assert.match(formatRoleTierLabel('manager'), /Quản lý/i);
  assert.match(formatRoleTierLabel('admin'), /Quản trị/i);
  assert.match(formatRoleTierLabel('verified_member'), /Người dùng/i);
  assert.match(formatRoleTierLabel('guest'), /Khách/i);
});

test('Unified 4-tier account directory merges /managers, phone & dual bootstrap admins', () => {
  const userAccounts: UserAccountRecord[] = [
    {
      uid: 'u-mgr',
      email: 'quanly.chi1@gmail.com',
      displayName: 'Đinh Xuân Quản Lý',
      phone: '0912345678',
      verifiedMemberId: 'DX-03-001',
    },
    {
      uid: 'u-usr',
      email: 'conchau@gmail.com',
      displayName: 'Đinh Xuân Con Cháu',
      phone: '0987654321',
      verifiedMemberId: 'DX-05-001',
    },
  ];
  const roleBindings: RoleBindingRecord[] = [
    {
      id: 'rb_legacy_mgr',
      email: 'quanly.chi1@gmail.com',
      phone: '0912345678',
      role: 'manager',
      memberId: 'DX-03-001',
      branchScope: 'Chi Trưởng',
      status: 'active',
    },
  ];

  const rows = buildUnifiedAccountDirectory({
    userAccounts,
    adminRecords: [],
    managerRecords: [{ uid: 'u-mgr', email: 'quanly.chi1@gmail.com' }],
    roleBindings,
    members: SEED_MEMBERS,
    bootstrapAdminEmail: 'doi3.anmcatphcm@gmail.com',
    bootstrapAdminEmails: BOOTSTRAP_ADMIN_EMAILS,
  });

  // Both bootstrap admins must be present and protected
  const thaiRow = rows.find((r) => r.email === 'thaidx86@gmail.com');
  const doi3Row = rows.find((r) => r.email === 'doi3.anmcatphcm@gmail.com');
  assert.ok(thaiRow?.isBootstrapAdmin);
  assert.ok(doi3Row?.isBootstrapAdmin);

  // Manager role resolves accurately
  const mgrRow = rows.find((r) => r.email === 'quanly.chi1@gmail.com');
  assert.equal(mgrRow?.role4Tier, 'manager');
  assert.equal(mgrRow?.hasManagerDoc, true);
  assert.equal(mgrRow?.phone, '0912345678');

  // Filter by phone digits works
  const byPhone = filterUnifiedAccounts(rows, '0987654321', 'all');
  assert.equal(byPhone.length, 1);
  assert.equal(byPhone[0].email, 'conchau@gmail.com');

  // Filter by manager tier works
  const onlyManagers = filterUnifiedAccounts(rows, '', 'manager');
  assert.equal(onlyManagers.length, 1);
  assert.equal(onlyManagers[0].email, 'quanly.chi1@gmail.com');

  // Manager gets authorized email search map just like Admin; guest gets empty
  const mgrEmails = buildAuthorizedMemberEmailMap({
    isAdmin: false,
    isManager: true,
    privatePiiMap: {},
    userAccounts,
    roleBindings,
  });
  assert.ok(mgrEmails['DX-03-001']?.includes('quanly.chi1@gmail.com'));

  const guestEmails = buildAuthorizedMemberEmailMap({
    isAdmin: false,
    isManager: false,
    privatePiiMap: {},
    userAccounts,
    roleBindings,
  });
  assert.deepEqual(guestEmails, {});
});

test('Legacy GAS PhanQuyen import parses SoDienThoai and 4-tier roles', () => {
  const payload = JSON.stringify({
    schemaVersion: '4.2',
    sheets: {
      ThanhVien: [
        {
          ID: 'DX-01-001',
          HoTen: 'Đinh Xuân Tổ',
          GioiTinh: 'Nam',
          Doi: 1,
          Chi: 'Chi Trưởng',
          TrangThai: 'Còn sống',
        },
      ],
      PhanQuyen: [
        {
          Email: 'quanly@gmail.com',
          SoDienThoai: '0909 111 222',
          HoTen: 'Ông Quản Lý',
          VaiTro: 'Quản lý',
          IDThanhVien: 'DX-01-001',
          TrangThai: 'Hoạt động',
        },
      ],
    },
  });

  const parsed = parseSchemaV42Bundle(payload);
  assert.equal(parsed.roleBindings?.length, 1);
  assert.equal(parsed.roleBindings?.[0].role, 'manager');
  assert.equal(parsed.roleBindings?.[0].phone, '0909 111 222');
  assert.equal(parsed.roleBindings?.[0].memberId, 'DX-01-001');
});

test('5-tier traditional Vietnamese longevity classification (GAS parity)', () => {
  assert.equal(getLongevityTierInfo(102)?.code, 'bach_tue');
  assert.equal(getLongevityTierInfo(102)?.title, 'Bách tuế');
  assert.equal(getLongevityTierInfo(95)?.code, 'thuong_thuong_tho');
  assert.equal(getLongevityTierInfo(95)?.title, 'Thượng thượng thọ');
  assert.equal(getLongevityTierInfo(82)?.code, 'dai_tho');
  assert.equal(getLongevityTierInfo(82)?.title, 'Đại thọ');
  assert.equal(getLongevityTierInfo(73)?.code, 'thuong_tho');
  assert.equal(getLongevityTierInfo(73)?.title, 'Thượng thọ');
  assert.equal(getLongevityTierInfo(65)?.code, 'tho');
  assert.equal(getLongevityTierInfo(65)?.title, 'Thọ');
  assert.equal(getLongevityTierInfo(59), null);

  const syntheticElders: Member[] = [
    { id: 'E100', fullName: 'Cụ Bách Tuế', gender: 'male', generation: 1, branch: 'Chi 1', birthYear: 1925, isLiving: true, spouseIds: [], visibility: 'public' },
    { id: 'E92', fullName: 'Cụ Thượng Thượng Thọ', gender: 'female', generation: 2, branch: 'Chi 1', birthYear: 1934, isLiving: true, spouseIds: [], visibility: 'public' },
    { id: 'E85', fullName: 'Cụ Đại Thọ', gender: 'male', generation: 2, branch: 'Chi 1', birthYear: 1941, isLiving: true, spouseIds: [], visibility: 'public' },
    { id: 'E74', fullName: 'Cụ Thượng Thọ', gender: 'female', generation: 3, branch: 'Chi 1', birthYear: 1952, isLiving: true, spouseIds: [], visibility: 'public' },
    { id: 'E65', fullName: 'Ông Thọ', gender: 'male', generation: 3, branch: 'Chi 1', birthYear: 1961, isLiving: true, spouseIds: [], visibility: 'public' },
  ];

  const stats = computeClanStats(syntheticElders, 2026);
  assert.equal(stats.longevityTiers.length, 5);
  assert.deepEqual(
    stats.longevityTiers.map((t) => [t.code, t.members.length]),
    [
      ['bach_tue', 1],
      ['thuong_thuong_tho', 1],
      ['dai_tho', 1],
      ['thuong_tho', 1],
      ['tho', 1],
    ]
  );

  // Verify alerts longevity milestones also surface traditional titles
  const alerts = buildAlertsBundle({
    members: [
      {
        id: 'E80',
        fullName: 'Cụ Tám Mươi',
        gender: 'male',
        generation: 2,
        branch: 'Chi 1',
        birthYear: 1946,
        isLiving: true,
        spouseIds: [],
        visibility: 'public',
      },
    ],
    marriages: SEED_MARRIAGES,
    events: [],
    lineageMap: {},
    isolatedIds: new Set(),
    referenceDate: new Date(2026, 0, 10),
  });
  const longevityAlert = alerts.upcoming.find((a) => a.kind === 'longevity');
  assert.ok(longevityAlert);
  assert.match(longevityAlert.title, /Đại thọ/);
});

test('Home Customization Studio presets, XSS URL sanitization, opacity clamp & hiddenFeatures', () => {
  // All preset local images point to /images/ (served in both dev & production builds)
  assert.equal(HOME_EVENT_PRESETS.tet.doodleUrl, '/images/doodle_tet_heritage_1798076551144.jpg');
  assert.equal(HOME_EVENT_PRESETS.gio_to.doodleUrl, '/images/doodle_gio_to_1798076551492.jpg');
  assert.equal(HOME_EVENT_PRESETS.mung_tho.doodleUrl, '/images/doodle_mung_tho_1798076553043.jpg');
  assert.ok(
    HOME_BACKGROUND_PRESETS.some(
      (b) => b.url === '/images/bg_parchment_lotus_1798076555703.jpg'
    )
  );

  // Safe URL sanitizer rejects javascript: and http:, accepts /images/ and https://
  assert.equal(sanitizeSafeImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeImageUrl('http://insecure.example.com/a.jpg'), '');
  assert.equal(sanitizeSafeImageUrl('/images/doodle_tet_heritage_1798076551144.jpg'), '/images/doodle_tet_heritage_1798076551144.jpg');
  assert.equal(sanitizeSafeImageUrl('https://cdn.example.com/pic.jpg'), 'https://cdn.example.com/pic.jpg');

  const parsed = parseHomeCustomization(
    JSON.stringify({
      eventPreset: 'tet',
      eventDoodleUrl: 'javascript:evil()',
      backgroundImageUrl: '/images/bg_parchment_lotus_1798076555703.jpg',
      backgroundOpacity: 999, // invalid -> fallback 18
      bannerText: 'Chúc Mừng Năm Mới',
      hiddenFeatures: ['stats', 'invalid_tab', 'gallery'],
      featuredImages: [
        { url: '/images/courtyard_gathering_1797943274450.jpg', caption: 'Sân đình' },
        { url: 'javascript:bad()', caption: 'XSS' },
      ],
    })
  );

  assert.equal(parsed.eventPreset, 'tet');
  assert.equal(parsed.eventDoodleUrl, '');
  assert.equal(parsed.backgroundImageUrl, '/images/bg_parchment_lotus_1798076555703.jpg');
  assert.equal(parsed.backgroundOpacity, DEFAULT_HOME_CUSTOMIZATION.backgroundOpacity);
  assert.equal(parsed.bannerText, 'Chúc Mừng Năm Mới');
  assert.deepEqual(parsed.hiddenFeatures, ['stats', 'gallery']);
  assert.equal(parsed.featuredImages?.length, 1);
});

test('4-tier RBAC media visibility matrix (public / members / private)', () => {
  // Guest sees public only
  assert.equal(canViewMediaItem({ visibility: 'public', roleTier: 'guest', isSignedIn: false }), true);
  assert.equal(canViewMediaItem({ visibility: 'members', roleTier: 'guest', isSignedIn: false }), false);
  assert.equal(canViewMediaItem({ visibility: 'private', itemMemberId: 'DX-05-001', roleTier: 'guest', isSignedIn: false }), false);

  // Verified user sees public, members, and own private only
  assert.equal(canViewMediaItem({ visibility: 'members', roleTier: 'verified_member', isSignedIn: true, verifiedMemberId: 'DX-05-001' }), true);
  assert.equal(canViewMediaItem({ visibility: 'private', itemMemberId: 'DX-05-001', roleTier: 'verified_member', isSignedIn: true, verifiedMemberId: 'DX-05-001' }), true);
  assert.equal(canViewMediaItem({ visibility: 'private', itemMemberId: 'DX-03-001', roleTier: 'verified_member', isSignedIn: true, verifiedMemberId: 'DX-05-001' }), false);

  // Manager & Admin see all scopes
  assert.equal(canViewMediaItem({ visibility: 'private', itemMemberId: 'DX-03-001', roleTier: 'manager', isSignedIn: true }), true);
  assert.equal(canViewMediaItem({ visibility: 'private', itemMemberId: 'DX-03-001', roleTier: 'admin', isSignedIn: true }), true);
});

test('Home Studio v5.5: 27 calligraphy fonts, 4-category art backgrounds, 8+ event presets & granular frame opacity', () => {
  // All seasonal & clan event presets have distinct artwork (zero duplicate doodleUrls among non-empty presets)
  const nonEmptyDoodles = Object.values(HOME_EVENT_PRESETS)
    .map((p) => p.doodleUrl)
    .filter(Boolean);
  assert.equal(nonEmptyDoodles.length, 7);
  assert.equal(new Set(nonEmptyDoodles).size, 7);
  assert.equal(HOME_EVENT_PRESETS.thanh_minh.doodleUrl, '/images/doodle_thanh_minh_spring.jpg');
  assert.equal(HOME_EVENT_PRESETS.vu_lan.doodleUrl, '/images/doodle_vu_lan_lotus.jpg');
  assert.equal(HOME_EVENT_PRESETS.hop_ho.doodleUrl, '/images/courtyard_gathering_1797943274450.jpg');

  // 4-category background gallery includes heritage_art & seasonal fine-art works
  const categories = new Set(HOME_BACKGROUND_PRESETS.map((b) => b.category));
  assert.ok(categories.has('watercolor'));
  assert.ok(categories.has('heritage_art'));
  assert.ok(categories.has('seasonal'));
  assert.ok(categories.has('heritage'));
  assert.ok(HOME_BACKGROUND_PRESETS.some((b) => b.url === '/images/bg_dong_son_bronze.jpg'));
  assert.ok(HOME_BACKGROUND_PRESETS.some((b) => b.url === '/images/bg_village_banyan_ink.jpg'));

  // Parse new v5.5 fields, HY-Thu Phap fonts, glass banner tone, framing & clamping
  const parsed = parseHomeCustomization(
    JSON.stringify({
      eventPreset: 'thanh_minh',
      titleFont: 'hy-thuphap-6',
      mottoFont: 'kolker-brush',
      bannerFont: 'petemoss',
      titleColor: '#7C1D1D',
      mottoColor: 'not-a-hex',
      titleScale: 'lg',
      textHalo: 'strong',
      bannerTone: 'glass',
      bannerOpacity: 15, // clamps to 20
      showEventCountdown: true,
      backgroundScrim: 120, // clamps to 90
      backgroundBlur: 25, // clamps to 12
      backgroundPosition: 'bottom',
      cardOpacity: 0, // allows full transparency
      cardBlur: 'md',
      cardBorderStyle: 'gold',
      cardBorderColor: '#9A7B3E',
      cardBorderOpacity: 60,
      titleBoxMode: 'glass',
      titleBoxOpacity: 50,
      searchBoxOpacity: 10, // clamps to 25
      featuredLayout: 'grid',
      doodleFit: 'contain',
      doodleAspect: '4/3',
      doodleFocalY: 18,
      doodleFrameStyle: 'fade',
      eventEndDate: '2026-04-15',
      festiveEffect: 'petals',
    })
  );

  assert.equal(parsed.eventPreset, 'thanh_minh');
  assert.equal(parsed.titleFont, 'hy-thuphap-6');
  assert.equal(parsed.mottoFont, 'kolker-brush');
  assert.equal(parsed.bannerFont, 'petemoss');
  assert.equal(parsed.titleColor, '#7C1D1D');
  assert.equal(parsed.mottoColor, '');
  assert.equal(parsed.titleScale, 'lg');
  assert.equal(parsed.textHalo, 'strong');
  assert.equal(parsed.bannerTone, 'glass');
  assert.equal(parsed.bannerOpacity, 20);
  assert.equal(parsed.showEventCountdown, true);
  assert.equal(parsed.backgroundScrim, 90);
  assert.equal(parsed.backgroundBlur, 12);
  assert.equal(parsed.backgroundPosition, 'bottom');
  assert.equal(parsed.cardOpacity, 0);
  assert.equal(parsed.cardBlur, 'md');
  assert.equal(parsed.cardBorderStyle, 'gold');
  assert.equal(parsed.cardBorderColor, '#9A7B3E');
  assert.equal(parsed.cardBorderOpacity, 60);
  assert.equal(parsed.titleBoxMode, 'glass');
  assert.equal(parsed.titleBoxOpacity, 50);
  assert.equal(parsed.searchBoxOpacity, 25);
  assert.equal(parsed.featuredLayout, 'grid');
  assert.equal(parsed.doodleFit, 'contain');
  assert.equal(parsed.doodleAspect, '4/3');
  assert.equal(parsed.doodleFocalY, 18);
  assert.equal(parsed.doodleFrameStyle, 'fade');
  assert.equal(parsed.eventEndDate, '2026-04-15');
  assert.equal(parsed.festiveEffect, 'petals');

  // Invalid ISO date is rejected cleanly
  const badDate = parseHomeCustomization({ eventEndDate: '15/04/2026' });
  assert.equal(badDate.eventEndDate, '');
});

