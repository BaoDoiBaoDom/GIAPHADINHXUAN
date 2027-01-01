import test from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types/genealogy';
import {
  validateFlexibleDateText,
  validateLunarMemorialDateText,
  validateMemberGraphIntegrity,
  validatePrivatePiiInput,
} from './validation';
import { detectVersionConflict } from './syncEngine';

test('validateFlexibleDateText accepts valid solar dates and years', () => {
  assert.equal(validateFlexibleDateText('', 'Ngày / Năm sinh', { referenceYear: 2026 }), null);
  assert.equal(validateFlexibleDateText('1986', 'Ngày / Năm sinh', { referenceYear: 2026 }), null);
  assert.equal(
    validateFlexibleDateText('15/08/1986', 'Ngày / Năm sinh', { referenceYear: 2026 }),
    null
  );
  assert.equal(
    validateFlexibleDateText('1986-08-15', 'Ngày / Năm sinh', { referenceYear: 2026 }),
    null
  );
  assert.equal(
    validateFlexibleDateText('08/1986', 'Ngày / Năm sinh', { referenceYear: 2026 }),
    null
  );
  assert.equal(
    validateFlexibleDateText('29/02/2024', 'Ngày / Năm sinh', { referenceYear: 2026 }),
    null
  );
});

test('validateFlexibleDateText rejects nonexistent calendar dates and future years', () => {
  const feb31 = validateFlexibleDateText('31/02/1990', 'Ngày / Năm sinh', {
    referenceYear: 2026,
  });
  assert.ok(feb31 && feb31.includes('không tồn tại'));

  const nonLeap = validateFlexibleDateText('29/02/2023', 'Ngày / Năm sinh', {
    referenceYear: 2026,
  });
  assert.ok(nonLeap && nonLeap.includes('không tồn tại'));

  const futureYear = validateFlexibleDateText('2035', 'Ngày / Năm sinh', {
    referenceYear: 2026,
  });
  assert.ok(futureYear && futureYear.includes('không thể lớn hơn năm hiện tại'));

  const futureFullDate = validateFlexibleDateText('10/05/2030', 'Ngày / Năm mất', {
    referenceYear: 2026,
  });
  assert.ok(futureFullDate && futureFullDate.includes('không thể lớn hơn năm hiện tại'));

  const malformed = validateFlexibleDateText('99/99/99', 'Ngày / Năm sinh', {
    referenceYear: 2026,
  });
  assert.ok(malformed && malformed.includes('chưa đúng định dạng'));
});

test('validateLunarMemorialDateText enforces lunar day 1..30 and month 1..12', () => {
  assert.equal(validateLunarMemorialDateText(''), null);
  assert.equal(validateLunarMemorialDateText('10/07 ÂL'), null);
  assert.equal(validateLunarMemorialDateText('15/8'), null);
  assert.equal(validateLunarMemorialDateText('30/12 AL'), null);
  assert.equal(validateLunarMemorialDateText('05/04 ÂL (nhuận)'), null);

  assert.ok(validateLunarMemorialDateText('31/07 ÂL'));
  assert.ok(validateLunarMemorialDateText('10/13 ÂL'));
  assert.ok(validateLunarMemorialDateText('abc'));
});

test('validateMemberGraphIntegrity catches ancestor cycles, gender mismatches, and generation > 30', () => {
  const father: Member = {
    id: 'DX01',
    fullName: 'Đinh Xuân Cha',
    gender: 'male',
    generation: 5,
    branch: 'Đinh Xuân',
    birthYear: 1960,
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };
  const child: Member = {
    id: 'DX02',
    fullName: 'Đinh Xuân Con',
    gender: 'male',
    generation: 6,
    branch: 'Đinh Xuân',
    birthYear: 1990,
    isLiving: true,
    fatherId: 'DX01',
    spouseIds: [],
    visibility: 'public',
  };

  // Cycle: setting child as father of father
  const cycleRes = validateMemberGraphIntegrity(
    { ...father, fatherId: 'DX02' },
    [father, child],
    { isEdit: true }
  );
  assert.equal(cycleRes.valid, false);
  assert.ok(cycleRes.errors.fatherId?.includes('Vòng lặp phả hệ'));

  // Generation > 30 (must align with firestore.rules max 30)
  const genRes = validateMemberGraphIntegrity(
    { ...child, generation: 35 },
    [father, child],
    { isEdit: true }
  );
  assert.equal(genRes.valid, false);
  assert.ok(genRes.errors.generation);

  // Empty branch must fail validation rather than silently reverting
  const branchRes = validateMemberGraphIntegrity(
    { ...child, branch: '   ' },
    [father, child],
    { isEdit: true }
  );
  assert.equal(branchRes.valid, false);
  assert.ok(branchRes.errors.branch);
});

test('validatePrivatePiiInput catches malformed email', () => {
  const bad = validatePrivatePiiInput({ email: 'not-an-email' });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.email);

  const good = validatePrivatePiiInput({
    phone: '0912345678',
    email: 'thanhvien@dinhxuan.vn',
  });
  assert.equal(good.valid, true);
});

test('sequential version sync (v1 -> v2 -> v3) never triggers self-conflict while stale v1 vs remote v2 does', () => {
  // Initial save: client has v1, server has v1 -> no conflict, server writes v2 and returns 2
  assert.equal(detectVersionConflict(1, 1).conflict, false);
  const syncedAfterSave1 = 2;

  // Second save after client reconciles returned version (2 vs 2) -> no conflict
  assert.equal(detectVersionConflict(syncedAfterSave1, 2).conflict, false);
  const syncedAfterSave2 = 3;

  // Third save (3 vs 3) -> no conflict
  assert.equal(detectVersionConflict(syncedAfterSave2, 3).conflict, false);

  // Genuine external concurrent edit: client still has v1 while server already moved to v2
  const realConflict = detectVersionConflict(1, 2);
  assert.equal(realConflict.conflict, true);
  assert.equal(realConflict.expected, 1);
  assert.equal(realConflict.actual, 2);
});
