import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPhonePinSecret,
  buildRegisteredChatContacts,
  buildSyntheticPhoneEmail,
  buildUnifiedAccountDirectory,
  extractPhoneFromSyntheticEmail,
  filterUnifiedAccounts,
  formatVietnamPhoneDisplay,
  getUserAuthPhone,
  isSyntheticPhoneEmail,
  isUserAuthVerified,
  isValidSixDigitPin,
  makeRoleBindingDocId,
  normalizeVietnamesePhone,
  phonesMatch,
  resolveCurrentUserIdentity,
  toE164VietnamPhone,
} from './rbacTools';
import {
  buildDmPairKey,
  encodeDmContactInfo,
  isDmThreadParticipant,
  parseDmThreadMeta,
} from './v54Tools';
import { resolveUserRoleTier } from './syncEngine';
import { parseSchemaV42Bundle } from './importer';
import type { Member, RoleBindingRecord, UserAccountRecord } from '../types/genealogy';

test('Vietnam phone normalization, E.164 conversion, formatting & matching', () => {
  assert.equal(normalizeVietnamesePhone('0912 345 678'), '0912345678');
  assert.equal(normalizeVietnamesePhone('+84 912.345.678'), '0912345678');
  assert.equal(normalizeVietnamesePhone('84912345678'), '0912345678');
  assert.equal(normalizeVietnamesePhone('912345678'), '0912345678');

  assert.equal(toE164VietnamPhone('0912 345 678'), '+84912345678');
  assert.equal(toE164VietnamPhone('+84912345678'), '+84912345678');
  assert.equal(toE164VietnamPhone('84912345678'), '+84912345678');
  assert.equal(toE164VietnamPhone('+14085551234'), '+14085551234');
  assert.equal(toE164VietnamPhone('12345'), '');

  assert.equal(formatVietnamPhoneDisplay('+84912345678'), '0912 345 678');
  assert.equal(phonesMatch('+84912345678', '0912.345.678'), true);
  assert.equal(phonesMatch('0912345678', '0987654321'), false);
});

test('Phone-only senior accounts use synthetic email, 6-digit PIN secret & deterministic IDs safely', () => {
  const synth = buildSyntheticPhoneEmail('+84 944 274 008');
  assert.equal(synth, 'sdt.0944274008@phone.tocpha.local');
  assert.equal(isSyntheticPhoneEmail(synth), true);
  assert.equal(isSyntheticPhoneEmail('thaidx86@gmail.com'), false);
  assert.equal(extractPhoneFromSyntheticEmail(synth), '0944274008');
  assert.equal(makeRoleBindingDocId(synth), 'rb_sdt_0944274008');

  assert.equal(isValidSixDigitPin('195601'), true);
  assert.equal(isValidSixDigitPin('12345'), false);
  assert.equal(buildPhonePinSecret('195601'), 'DXP#195601#v1');
  assert.equal(buildPhonePinSecret('1234'), '');

  const phonePinUser = {
    uid: 'u_phone_pin_1',
    email: synth,
    emailVerified: false,
    phoneNumber: null,
  };
  assert.equal(getUserAuthPhone(phonePinUser), '0944274008');
  assert.equal(isUserAuthVerified(phonePinUser), true);
  assert.equal(resolveUserRoleTier(phonePinUser, false, 'DX-05-001', false), 'verified_member');

  // Legacy SMS phone-authenticated user also resolves to verified_member
  assert.equal(
    resolveUserRoleTier(
      { uid: 'u_phone_1', emailVerified: false, phoneNumber: '+84912345678' },
      false,
      'DX-05-001',
      false
    ),
    'verified_member'
  );

  // Unified account directory & search matches phone-only row cleanly
  const sampleMember: Member = {
    id: 'DX-05-001',
    fullName: 'Đinh Xuân Minh',
    gender: 'male',
    generation: 5,
    branch: 'Chi Trưởng',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };
  const phoneBinding: RoleBindingRecord = {
    id: makeRoleBindingDocId(synth),
    email: synth,
    phone: '0912345678',
    displayName: 'Bác Đinh Xuân Minh',
    role: 'verified_member',
    memberId: 'DX-05-001',
    status: 'active',
  };
  const rows = buildUnifiedAccountDirectory({
    userAccounts: [],
    adminRecords: [],
    managerRecords: [],
    roleBindings: [phoneBinding],
    members: [sampleMember],
    bootstrapAdminEmail: 'doi3.anmcatphcm@gmail.com',
    bootstrapAdminEmails: ['doi3.anmcatphcm@gmail.com', 'thaidx86@gmail.com'],
  });
  const matched = filterUnifiedAccounts(rows, '+84912345678');
  assert.equal(matched.length, 1);
  assert.equal(matched[0].memberId, 'DX-05-001');
});

test('parseSchemaV42Bundle accepts standalone PhanQuyen JSON with Gmail and phone-only rows', () => {
  const standaloneJson = JSON.stringify({
    PhanQuyen: [
      {
        Email: 'quanly@gmail.com',
        SoDienThoai: '0901234567',
        HoTen: 'Đinh Xuân An',
        VaiTro: 'Quản lý',
        ThanhVien_ID: 'DX-05-002',
      },
      {
        Email: '',
        SoDienThoai: '+84 988 777 666',
        HoTen: 'Ông Đinh Xuân Hòa',
        VaiTro: 'Thành viên',
        ThanhVien_ID: 'DX-04-001',
      },
    ],
  });

  const report = parseSchemaV42Bundle(standaloneJson);
  assert.equal(report.warnings.length, 0);
  const bindings = report.roleBindings ?? [];
  assert.equal(bindings.length, 2);
  assert.equal(bindings[0].email, 'quanly@gmail.com');
  assert.equal(bindings[0].role, 'manager');
  assert.equal(bindings[1].email, 'sdt.0988777666@phone.tocpha.local');
  assert.equal(bindings[1].memberId, 'DX-04-001');
});

test('Merges Email & Phone logins for same member/contact with identical highest permissions', () => {
  const memberThai: Member = {
    id: 'DX0021',
    fullName: 'Đinh Xuân Thái',
    gender: 'male',
    generation: 14,
    branch: 'Đinh Xuân',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };
  const memberLan: Member = {
    id: 'DX0022',
    fullName: 'Đinh Xuân Lan',
    gender: 'male',
    generation: 13,
    branch: 'Đinh Xuân',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };
  const memberUnregistered: Member = {
    id: 'DX0099',
    fullName: 'Chưa Có Tài Khoản',
    gender: 'male',
    generation: 14,
    branch: 'Đinh Xuân',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };

  const thaiPhoneSynth = buildSyntheticPhoneEmail('0944274008');
  const lanPhoneSynth = buildSyntheticPhoneEmail('0909111222');

  const userAccounts: UserAccountRecord[] = [
    {
      uid: 'uid_thai_gmail',
      email: 'thaidx86@gmail.com',
      displayName: 'Thái Đinh',
      verifiedMemberId: 'DX0021',
    },
    {
      uid: 'uid_thai_phone',
      email: thaiPhoneSynth,
      phone: '0944274008',
      displayName: 'SĐT 0944 274 008',
    },
    {
      uid: 'uid_lan_phone',
      email: lanPhoneSynth,
      phone: '0909111222',
      displayName: 'Đinh Xuân Lan',
      verifiedMemberId: 'DX0022',
    },
  ];

  const roleBindings: RoleBindingRecord[] = [
    {
      id: makeRoleBindingDocId('thaidx86@gmail.com'),
      email: 'thaidx86@gmail.com',
      phone: '0944274008',
      displayName: 'Đinh Xuân Thái',
      role: 'admin',
      memberId: 'DX0021',
      status: 'active',
    },
  ];

  const members = [memberThai, memberLan, memberUnregistered];

  const unified = buildUnifiedAccountDirectory({
    userAccounts,
    adminRecords: [],
    managerRecords: [],
    roleBindings,
    members,
    bootstrapAdminEmail: 'doi3.anmcatphcm@gmail.com',
    bootstrapAdminEmails: ['doi3.anmcatphcm@gmail.com', 'thaidx86@gmail.com'],
  });

  // Thai's Gmail + Phone+PIN must collapse into ONE merged account with admin permissions
  const thaiRows = unified.filter((r) => r.memberId === 'DX0021');
  assert.equal(thaiRows.length, 1);
  assert.equal(thaiRows[0].role4Tier, 'admin');
  assert.equal(thaiRows[0].email, 'thaidx86@gmail.com');
  assert.equal(thaiRows[0].phone, '0944274008');
  assert.deepEqual(thaiRows[0].loginMethods?.slice().sort(), ['email', 'phone']);
  assert.equal(thaiRows[0].linkedUids?.includes('uid_thai_gmail'), true);
  assert.equal(thaiRows[0].linkedUids?.includes('uid_thai_phone'), true);

  // Signing in via Phone+PIN receives the EXACT same admin role & memberId as Gmail login
  const phoneSessionIdentity = resolveCurrentUserIdentity({
    user: {
      uid: 'uid_thai_phone',
      email: thaiPhoneSynth,
      emailVerified: false,
      phoneNumber: null,
    },
    userAccounts,
    adminRecords: [],
    managerRecords: [],
    roleBindings,
    members,
    bootstrapAdminEmail: 'doi3.anmcatphcm@gmail.com',
    bootstrapAdminEmails: ['doi3.anmcatphcm@gmail.com', 'thaidx86@gmail.com'],
  });
  assert.ok(phoneSessionIdentity);
  assert.equal(phoneSessionIdentity.isAdmin, true);
  assert.equal(phoneSessionIdentity.role4Tier, 'admin');
  assert.equal(phoneSessionIdentity.verifiedMemberId, 'DX0021');
  assert.equal(phoneSessionIdentity.linkedUids.includes('uid_thai_gmail'), true);
  assert.equal(phoneSessionIdentity.linkedUids.includes('uid_thai_phone'), true);

  // Registered chat contacts strictly exclude self (across merged UIDs) & unregistered members
  const contacts = buildRegisteredChatContacts({
    unifiedRows: unified,
    publicDirectory: [],
    currentIdentity: phoneSessionIdentity,
  });
  assert.equal(contacts.some((c) => c.memberId === 'DX0021'), false);
  assert.equal(contacts.some((c) => c.memberId === 'DX0099'), false);
  const lanContact = contacts.find((c) => c.memberId === 'DX0022');
  assert.ok(lanContact);
  assert.equal(lanContact.displayName, 'Đinh Xuân Lan');
});

test('1-on-1 DM contactInfo encoding stays <= 160 chars and verifies participants accurately', () => {
  const fromKey = 'member:DX0021';
  const toKey = 'member:DX0022';
  const encoded = encodeDmContactInfo({
    fromKey,
    toKey,
    toMemberId: 'DX0022',
    toName: 'Ông Đinh Xuân Lan Chi Trưởng',
  });
  assert.ok(encoded.length <= 160);
  const parsed = parseDmThreadMeta(encoded);
  assert.ok(parsed);
  assert.equal(parsed.fromKey, fromKey);
  assert.equal(parsed.toKey, toKey);
  assert.equal(parsed.toMemberId, 'DX0022');
  assert.equal(parsed.pairKey, buildDmPairKey(fromKey, toKey));

  const mockThread = {
    id: 'th_dm_1',
    senderType: 'member' as const,
    senderUid: 'uid_thai_phone',
    senderName: 'Đinh Xuân Thái',
    contactInfo: encoded,
    subject: 'Nhắn riêng: Ông Đinh Xuân Lan',
    message: 'Chào chú Lan',
    status: 'new' as const,
    replies: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  // Both sender (even via merged Gmail UID) and recipient are participants; outsiders are not
  assert.equal(
    isDmThreadParticipant(mockThread, {
      canonicalKey: 'member:DX0021',
      uid: 'uid_thai_gmail',
      linkedUids: ['uid_thai_phone', 'uid_thai_gmail'],
      verifiedMemberId: 'DX0021',
    }),
    true
  );
  assert.equal(
    isDmThreadParticipant(mockThread, {
      canonicalKey: 'member:DX0022',
      uid: 'uid_lan_phone',
      linkedUids: ['uid_lan_phone'],
      verifiedMemberId: 'DX0022',
    }),
    true
  );
  assert.equal(
    isDmThreadParticipant(mockThread, {
      canonicalKey: 'uid:uid_outsider_999',
      uid: 'uid_outsider_999',
      linkedUids: ['uid_outsider_999'],
    }),
    false
  );
});

