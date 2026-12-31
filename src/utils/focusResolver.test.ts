import test from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types/genealogy';
import {
  pickGuestFallbackMemberId,
  resolveActiveFocusMemberId,
  resolveV2ToV1TransferFocusId,
} from './focusResolver';

function mkMember(overrides: Partial<Member> & { id: string; fullName: string }): Member {
  return {
    gender: 'male',
    generation: 1,
    branch: 'Đinh Xuân',
    isLiving: true,
    visibility: 'public',
    spouseIds: [],
    ...overrides,
  };
}

const SAMPLE_MEMBERS: Member[] = [
  mkMember({ id: 'DX0001', fullName: 'Đinh Xuân Long', generation: 1, isLiving: false }),
  mkMember({
    id: 'DX0002',
    fullName: 'Đinh Xuân Phượng',
    generation: 13,
    isLiving: true,
    fatherId: 'DX0001',
    spouseIds: ['DX0003'],
  }),
  mkMember({
    id: 'DX0003',
    fullName: 'Đậu Thị Soa',
    gender: 'female',
    generation: 13,
    isLiving: true,
    spouseIds: ['DX0002'],
  }),
  mkMember({
    id: 'DX0004',
    fullName: 'Đinh Xuân Hưng',
    generation: 14,
    isLiving: true,
    fatherId: 'DX0002',
    motherId: 'DX0003',
    spouseIds: ['DX0005'],
  }),
  mkMember({
    id: 'DX0005',
    fullName: 'Lê Thị Thúy Huỳnh',
    gender: 'female',
    generation: 14,
    isLiving: true,
    spouseIds: ['DX0004'],
  }),
  mkMember({
    id: 'DX0006',
    fullName: 'Đinh Lê Việt Dũng',
    generation: 15,
    isLiving: true,
    fatherId: 'DX0004',
    motherId: 'DX0005',
  }),
];

test('resolveActiveFocusMemberId adopts verifiedMemberId when auth loads after mount (no manual override)', () => {
  // Initial mount before auth: fell back to DX0001 (Đinh Xuân Long) with hasManualFocus = false
  const resolved = resolveActiveFocusMemberId({
    activeMembers: SAMPLE_MEMBERS,
    currentFocusId: 'DX0001',
    hasManualFocus: false,
    savedFocusId: null,
    verifiedMemberId: 'DX0004',
    selectedProfileId: 'DX0001',
  });

  assert.equal(resolved, 'DX0004');
});

test('resolveActiveFocusMemberId preserves explicit manual focus over verifiedMemberId and savedFocusId', () => {
  const resolved = resolveActiveFocusMemberId({
    activeMembers: SAMPLE_MEMBERS,
    currentFocusId: 'DX0005',
    hasManualFocus: true,
    savedFocusId: 'DX0002',
    verifiedMemberId: 'DX0004',
    selectedProfileId: 'DX0002',
  });

  assert.equal(resolved, 'DX0005');
});

test('resolveActiveFocusMemberId preserves persisted savedFocusId across page reload', () => {
  const resolved = resolveActiveFocusMemberId({
    activeMembers: SAMPLE_MEMBERS,
    currentFocusId: '',
    hasManualFocus: false,
    savedFocusId: 'DX0005',
    verifiedMemberId: 'DX0004',
    selectedProfileId: '',
  });

  assert.equal(resolved, 'DX0005');
});

test('resolveActiveFocusMemberId falls back cleanly when savedFocusId was deleted or missing', () => {
  const resolved = resolveActiveFocusMemberId({
    activeMembers: SAMPLE_MEMBERS,
    currentFocusId: 'DELETED_ID',
    hasManualFocus: true,
    savedFocusId: 'DELETED_ID',
    verifiedMemberId: 'DX0004',
    selectedProfileId: 'DELETED_ID',
  });

  assert.equal(resolved, 'DX0004');
});

test('pickGuestFallbackMemberId prefers connected living multi-gen member over arbitrary first row', () => {
  // DX0001 is deceased founder with no parents; DX0002 & DX0004 are living with parents + spouse + children
  const picked = pickGuestFallbackMemberId(SAMPLE_MEMBERS);
  assert.notEqual(picked, 'DX0001');
  assert.ok(['DX0002', 'DX0004'].includes(picked));
});

test('resolveV2ToV1TransferFocusId follows selected or highlighted node when switching V2 -> V1', () => {
  const validIds = new Set(SAMPLE_MEMBERS.map((m) => m.id));

  assert.equal(
    resolveV2ToV1TransferFocusId({
      focusId: 'DX0001',
      selectedV2NodeId: 'DX0005',
      highlightTargetId: 'DX0004',
      v2RootId: 'DX0002',
      validMemberIds: validIds,
    }),
    'DX0005'
  );

  assert.equal(
    resolveV2ToV1TransferFocusId({
      focusId: 'DX0001',
      selectedV2NodeId: null,
      highlightTargetId: 'DX0004',
      v2RootId: 'DX0002',
      validMemberIds: validIds,
    }),
    'DX0004'
  );

  assert.equal(
    resolveV2ToV1TransferFocusId({
      focusId: 'DX0002',
      selectedV2NodeId: null,
      highlightTargetId: null,
      v2RootId: 'DX0001',
      validMemberIds: validIds,
    }),
    'DX0002'
  );
});
