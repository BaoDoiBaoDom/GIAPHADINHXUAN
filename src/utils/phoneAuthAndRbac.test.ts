import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPhonePinSecret,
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
  toE164VietnamPhone,
} from './rbacTools';
import { resolveUserRoleTier } from './syncEngine';
import { parseSchemaV42Bundle } from './importer';
import type { Member, RoleBindingRecord } from '../types/genealogy';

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
