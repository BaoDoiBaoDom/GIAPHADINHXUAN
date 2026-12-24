import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_CHRONICLES, SEED_EVENTS, SEED_MEMBERS } from '../data/seedData';
import { SEED_MARRIAGES, SEED_PRIVATE_PII, SEED_ROLE_BINDINGS } from '../data/seedV42';
import { computeLineageAndTagsMap, matchMemberSmartSearch } from './lineage';
import {
  renderTreeV2LayoutToArchivalSvg,
  searchGlobalCommandPalette,
} from './phase5Tools';
import { computeTreeV2Layout } from './treeV2';
import { parseSchemaV42Bundle } from './importer';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  buildAuthorizedMemberEmailMap,
  buildUnifiedAccountDirectory,
  filterUnifiedAccounts,
  makeRoleBindingDocId,
  parseHomeCustomization,
} from './rbacTools';
import type { AdminRegistryRecord, RoleBindingRecord, UserAccountRecord } from '../types/genealogy';

const lineageMap = computeLineageAndTagsMap(SEED_MEMBERS, SEED_MARRIAGES, [], []);

test('RBAC unified directory merges users, admins, roleBindings & bootstrap admin and filters by Gmail', () => {
  const users: UserAccountRecord[] = [
    {
      uid: 'uid-admin-1',
      displayName: 'Đinh Xuân Admin',
      email: 'doi3.anmcatphcm@gmail.com',
      verifiedMemberId: 'DX-04-001',
    },
    {
      uid: 'uid-member-2',
      displayName: 'Đinh Xuân Minh',
      email: 'minh.dinhxuan@gmail.com',
      verifiedMemberId: 'DX-05-001',
    },
  ];
  const admins: AdminRegistryRecord[] = [
    { uid: 'uid-admin-1', email: 'doi3.anmcatphcm@gmail.com' },
  ];
  const bindings: RoleBindingRecord[] = [
    ...SEED_ROLE_BINDINGS,
    {
      id: makeRoleBindingDocId('editor.chi2@gmail.com'),
      email: 'editor.chi2@gmail.com',
      displayName: 'Phó ban Chi 2',
      role: 'editor',
      memberId: 'DX-04-002',
      status: 'active',
    },
  ];

  const rows = buildUnifiedAccountDirectory({
    userAccounts: users,
    adminRecords: admins,
    roleBindings: bindings,
    members: SEED_MEMBERS,
    bootstrapAdminEmail: 'doi3.anmcatphcm@gmail.com',
  });

  assert.ok(rows.length >= 3, 'Should merge all unique accounts');
  const bootstrapRow = rows.find((r) => r.email === 'doi3.anmcatphcm@gmail.com');
  assert.ok(bootstrapRow, 'Bootstrap admin must be present');
  assert.equal(bootstrapRow.isBootstrapAdmin, true);
  assert.equal(bootstrapRow.effectiveRole, 'admin');

  const gmailFiltered = filterUnifiedAccounts(rows, 'editor.chi2@gmail.com', 'all');
  assert.equal(gmailFiltered.length, 1);
  assert.equal(gmailFiltered[0].effectiveRole, 'editor');

  const adminOnly = filterUnifiedAccounts(rows, '', 'admin');
  assert.ok(adminOnly.every((r) => r.effectiveRole === 'admin'));
});

test('buildAuthorizedMemberEmailMap protects guest privacy while enabling Admin & self Gmail search', () => {
  const users: UserAccountRecord[] = [
    {
      uid: 'u1',
      displayName: 'Thành viên A',
      email: 'member.a@gmail.com',
      verifiedMemberId: 'DX-05-001',
    },
  ];
  const bindings: RoleBindingRecord[] = [
    {
      id: 'rb1',
      email: 'active.role@gmail.com',
      role: 'verified_member',
      memberId: 'DX-04-002',
      status: 'active',
    },
    {
      id: 'rb2',
      email: 'revoked.role@gmail.com',
      role: 'viewer',
      memberId: 'DX-04-003',
      status: 'revoked',
    },
  ];

  // Guest gets zero emails
  const guestMap = buildAuthorizedMemberEmailMap({
    isAdmin: false,
    verifiedMemberId: undefined,
    currentUserEmail: null,
    privatePiiMap: SEED_PRIVATE_PII,
    userAccounts: users,
    roleBindings: bindings,
  });
  assert.deepEqual(guestMap, {});

  // Verified member gets ONLY own email
  const selfMap = buildAuthorizedMemberEmailMap({
    isAdmin: false,
    verifiedMemberId: 'DX-05-001',
    currentUserEmail: 'member.a@gmail.com',
    privatePiiMap: SEED_PRIVATE_PII,
    userAccounts: users,
    roleBindings: bindings,
  });
  assert.deepEqual(Object.keys(selfMap), ['DX-05-001']);
  assert.ok(selfMap['DX-05-001'].includes('member.a@gmail.com'));

  // Admin gets PII + userAccounts + active roleBindings (not revoked)
  const adminMap = buildAuthorizedMemberEmailMap({
    isAdmin: true,
    verifiedMemberId: 'DX-04-001',
    currentUserEmail: 'doi3.anmcatphcm@gmail.com',
    privatePiiMap: SEED_PRIVATE_PII,
    userAccounts: users,
    roleBindings: bindings,
  });
  assert.ok(adminMap['DX-04-001']?.includes('doi3.anmcatphcm@gmail.com'));
  assert.ok(adminMap['DX-05-001']?.includes('member.a@gmail.com'));
  assert.ok(adminMap['DX-04-002']?.includes('active.role@gmail.com'));
  assert.equal(adminMap['DX-04-003'], undefined);
});

test('Smart search and Ctrl+K command palette match members by Gmail', () => {
  const target = SEED_MEMBERS.find((m) => m.id === 'DX-04-001');
  assert.ok(target);
  const memberById = new Map(SEED_MEMBERS.map((m) => [m.id, m]));
  const emailsMap = { 'DX-04-001': ['doi3.anmcatphcm@gmail.com'] };

  const smart = matchMemberSmartSearch(
    target,
    'doi3.anmcatphcm@gmail.com',
    memberById,
    lineageMap,
    undefined,
    emailsMap['DX-04-001']
  );
  assert.equal(smart.matched, true);
  assert.ok(smart.matchReason.includes('Khớp Gmail:'));

  const paletteHits = searchGlobalCommandPalette(
    'anmcatphcm@gmail.com',
    SEED_MEMBERS,
    SEED_EVENTS,
    SEED_CHRONICLES,
    lineageMap,
    14,
    emailsMap
  );
  assert.ok(paletteHits.some((h) => h.category === 'member' && h.targetId === 'DX-04-001'));
});

test('Legacy PhanQuyen sheet imports cleanly into roleBindings', () => {
  const legacyJson = JSON.stringify({
    schemaVersion: '4.2',
    ThanhVien: [
      { ID: 'DX-01-001', HoTen: 'Đinh Xuân Thủy Tổ', GioiTinh: 'Nam', Doi: 1, Chi: 'Chi 1' },
    ],
    PhanQuyen: [
      {
        Email: 'banlienlac@gmail.com',
        HoTen: 'Trưởng Ban Liên Lạc',
        VaiTro: 'Admin',
        ThanhVien_ID: 'DX-01-001',
        TrangThai: 'HoatDong',
      },
      {
        Email: 'conchau.chi1@gmail.com',
        VaiTro: 'Biên tập',
        ThanhVien_ID: 'DX-01-001',
      },
    ],
  });

  const bundle = parseSchemaV42Bundle(legacyJson);
  assert.equal(bundle.roleBindings?.length, 2);
  assert.equal(bundle.roleBindings?.[0].email, 'banlienlac@gmail.com');
  assert.equal(bundle.roleBindings?.[0].role, 'admin');
  assert.equal(bundle.roleBindings?.[1].role, 'editor');
});

test('Tree V2 compact mode uses circular emblem geometry and renders <circle> nodes in archival SVG', () => {
  const layout = computeTreeV2Layout({
    members: SEED_MEMBERS,
    marriages: SEED_MARRIAGES,
    lineageMap,
    rootId: 'DX-01-001',
    orientation: 'vertical',
    compact: true,
    showSpouses: true,
  });

  assert.ok(layout.nodes.length > 0);
  for (const node of layout.nodes) {
    assert.ok(node.primaryW <= 96, `Expected circular compact width <= 96, got ${node.primaryW}`);
    assert.ok(node.primaryH <= 96, `Expected circular compact height <= 96, got ${node.primaryH}`);
  }

  const svg = renderTreeV2LayoutToArchivalSvg({
    layout,
    title: 'Đinh Xuân Tộc Phả',
    subtitle: 'Kiểm thử chế độ rút gọn tròn',
  });
  assert.ok(svg.includes('<circle '), 'Compact archival SVG should draw circular emblem nodes');
});

test('parseHomeCustomization handles valid JSON, partial fields, and invalid strings gracefully', () => {
  const valid = parseHomeCustomization(
    JSON.stringify({
      layoutMode: 'dashboard',
      showHeroBanner: true,
      showQuickStats: true,
      density: 'compact',
    })
  );
  assert.equal(valid.layoutMode, 'dashboard');
  assert.equal(valid.showHeroBanner, true);
  assert.equal(valid.showQuickStats, true);
  assert.equal(valid.density, 'compact');
  assert.equal(valid.showShortcuts, DEFAULT_HOME_CUSTOMIZATION.showShortcuts);

  const invalid = parseHomeCustomization('{bad json');
  assert.deepEqual(invalid, DEFAULT_HOME_CUSTOMIZATION);
});
