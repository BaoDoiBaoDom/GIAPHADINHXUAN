import assert from 'node:assert/strict';
import test from 'node:test';
import type { InboxThread, LineageInfo, Marriage, Member } from '../types/genealogy';
import {
  buildMaternalChainNodes,
  buildPatrilinealChainNodes,
  getAncestorTitleBadge,
} from './lineage';
import {
  encodeDmContactInfo,
  getThreadLatestActivityIso,
  isInboxThreadUnreadForUser,
  isThreadLastMessageFromSelf,
} from './v54Tools';
import {
  DEFAULT_A11Y_CONFIG,
  isA11yModified,
  normalizeA11yConfig,
} from '../components/AccessibilityModal';
import {
  autoConvertSolarDeathToLunar,
  computeFatherAutoSuggestions,
  computeRelativeAutoInference,
  computeSuggestedBirthOrder,
  packAcademicAndOccupation,
  packOtherNameAndCourtesy,
  packZaloAndNotes,
  parseFlexibleDateInput,
  searchMembersForPicker,
  unpackAcademicAndOccupation,
  unpackOtherNameAndCourtesy,
  unpackZaloAndNotes,
} from './memberFormTools';
import { buildNewRelativeDraft } from './relationshipEngine';

// ---------------------------------------------------------------------------
// 1. Nguồn gốc — Maternal side must NEVER display "Thủy tổ" or "Đời 1"
// ---------------------------------------------------------------------------
test('Maternal ancestor Võ Thị Tợ (generation 1, no fatherId) never receives Thủy tổ or Đời 1', () => {
  const voThiTo: Member = {
    id: 'MAT_01',
    fullName: 'Võ Thị Tợ',
    gender: 'female',
    generation: 1,
    branch: 'Chi Trưởng',
    isLiving: false,
    spouseIds: [],
    visibility: 'public',
  };
  const target: Member = {
    id: 'DX_13',
    fullName: 'Nguyễn Thị Cháu',
    gender: 'female',
    generation: 12,
    branch: 'Chi Trưởng',
    isLiving: false,
    motherId: 'MAT_01',
    spouseIds: [],
    visibility: 'public',
  };

  const lineageMap: Record<string, LineageInfo> = {
    MAT_01: {
      dongHoId: '',
      dongHoName: '',
      dongHoColor: '',
      doi: 1,
      effectiveDoi: 1,
      doiLabel: '',
      isBloodDinhXuan: false,
      isMaternalDinhXuan: false,
      maternalDoi: null,
      isInLawDinhXuan: true,
      isInLawOnly: true,
      inLawLabel: 'Dâu',
      inLawDoi: 12,
      hasCycle: false,
      customTags: [],
    },
  };

  // Direct badge check on maternal side
  const badge = getAncestorTitleBadge(1, voThiTo, lineageMap.MAT_01, 'ngoai', false);
  assert.ok(!badge.text.includes('Thủy tổ'), `Unexpected Thủy tổ badge: ${badge.text}`);
  assert.ok(!badge.text.includes('Cha'), `Female maternal ancestor should not say Cha: ${badge.text}`);

  // Chain check on maternal side
  const maternalChain = buildMaternalChainNodes(target.id, [voThiTo, target], lineageMap);
  assert.equal(maternalChain.nodes.length, 1);
  for (const node of maternalChain.nodes) {
    assert.ok(
      !node.ancestorBadge.text.includes('Thủy tổ'),
      `Maternal node must not have Thủy tổ: ${node.ancestorBadge.text}`
    );
    assert.ok(
      !node.doiText.startsWith('Đời '),
      `Maternal node must not show Đời: ${node.doiText}`
    );
    assert.ok(
      node.doiText.startsWith('Bậc ngoại '),
      `Expected Bậc ngoại label, got: ${node.doiText}`
    );
  }
});

test('Patrilineal clan root still receives Thủy tổ and Đời 1 on Bên nội', () => {
  const thuyTo: Member = {
    id: 'DX_01',
    fullName: 'Đinh Xuân Tổ',
    gender: 'male',
    generation: 1,
    branch: 'Chi Trưởng',
    isLiving: false,
    spouseIds: [],
    visibility: 'public',
  };
  const hauDue: Member = {
    id: 'DX_02',
    fullName: 'Đinh Xuân Con',
    gender: 'male',
    generation: 2,
    branch: 'Chi Trưởng',
    isLiving: true,
    fatherId: 'DX_01',
    spouseIds: [],
    visibility: 'public',
  };

  const patChain = buildPatrilinealChainNodes(hauDue.id, [thuyTo, hauDue], {});
  assert.equal(patChain.nodes.length, 2);
  assert.ok(patChain.nodes[0].ancestorBadge.text.includes('Thủy tổ'));
  assert.equal(patChain.nodes[0].doiText, 'Đời 1');
});

// ---------------------------------------------------------------------------
// 2. Hộp thư — Read-state & own outgoing DM must NEVER show unread badge
// ---------------------------------------------------------------------------
test('Own outgoing DM is never marked unread, while incoming DM respects readMap timestamps', () => {
  const dmFromMe: InboxThread = {
    id: 'TH_DM_1',
    senderType: 'member',
    senderUid: 'uid_me',
    senderName: 'Đinh Xuân Tú',
    contactInfo: encodeDmContactInfo({
      fromKey: 'email:me@example.com',
      toKey: 'email:other@example.com',
      toName: 'Đinh Anh Tú',
    }),
    subject: 'Trò chuyện riêng',
    message: 'hi (gửi BQT)',
    status: 'new',
    createdAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    replies: [],
  };

  // Sender viewing their own sent DM -> MUST NOT be unread (even for managers!)
  assert.equal(
    isThreadLastMessageFromSelf(dmFromMe, {
      uids: new Set(['uid_me']),
      names: new Set(['dinh xuan tu']),
      canonicalKey: 'email:me@example.com',
    }),
    true
  );
  assert.equal(
    isInboxThreadUnreadForUser({
      thread: dmFromMe,
      readMap: {},
      canManage: true,
      selfUids: new Set(['uid_me']),
      selfNames: new Set(['Đinh Xuân Tú']),
      selfCanonicalKey: 'email:me@example.com',
    }),
    false
  );
  assert.equal(
    isInboxThreadUnreadForUser({
      thread: dmFromMe,
      readMap: {},
      canManage: false,
      selfUids: new Set(['uid_me']),
      selfNames: new Set(['Đinh Xuân Tú']),
      selfCanonicalKey: 'email:me@example.com',
    }),
    false
  );

  // Recipient viewing before reading -> MUST be unread
  assert.equal(
    isInboxThreadUnreadForUser({
      thread: dmFromMe,
      readMap: {},
      canManage: false,
      selfUids: new Set(['uid_other']),
      selfNames: new Set(['Đinh Anh Tú']),
      selfCanonicalKey: 'email:other@example.com',
    }),
    true
  );

  // Recipient opens thread -> readMap records latest activity timestamp -> MUST become read
  const latestIso = getThreadLatestActivityIso(dmFromMe);
  assert.equal(
    isInboxThreadUnreadForUser({
      thread: dmFromMe,
      readMap: { TH_DM_1: latestIso },
      canManage: false,
      selfUids: new Set(['uid_other']),
      selfNames: new Set(['Đinh Anh Tú']),
      selfCanonicalKey: 'email:other@example.com',
    }),
    false
  );

  // New reply arrives later -> becomes unread again for recipient, remains read for sender of reply
  const withNewReply: InboxThread = {
    ...dmFromMe,
    updatedAt: '2026-12-25T11:00:00.000Z',
    replies: [
      {
        senderName: 'Đinh Xuân Tú',
        senderRole: 'admin',
        text: 'Tin nhắn mới',
        createdAtIso: '2026-12-25T11:00:00.000Z',
      },
    ],
  };
  assert.equal(
    isInboxThreadUnreadForUser({
      thread: withNewReply,
      readMap: { TH_DM_1: latestIso },
      canManage: false,
      selfUids: new Set(['uid_other']),
      selfNames: new Set(['Đinh Anh Tú']),
      selfCanonicalKey: 'email:other@example.com',
    }),
    true
  );
  assert.equal(
    isInboxThreadUnreadForUser({
      thread: withNewReply,
      readMap: {},
      canManage: true,
      selfUids: new Set(['uid_me']),
      selfNames: new Set(['Đinh Xuân Tú']),
      selfCanonicalKey: 'email:me@example.com',
    }),
    false
  );
});

// ---------------------------------------------------------------------------
// 3. Accessibility config normalization & backward compatibility
// ---------------------------------------------------------------------------
test('normalizeA11yConfig preserves legacy highContrast and supports 4 sizes & 3 contrast modes', () => {
  const legacy = normalizeA11yConfig({ fontSize: 'large', highContrast: true });
  assert.equal(legacy.fontSize, 'large');
  assert.equal(legacy.contrastMode, 'high');
  assert.equal(legacy.highContrast, true);
  assert.equal(isA11yModified(legacy), true);

  const def = normalizeA11yConfig({});
  assert.deepEqual(def, DEFAULT_A11Y_CONFIG);
  assert.equal(isA11yModified(def), false);

  const senior = normalizeA11yConfig({
    fontSize: 'xxlarge',
    contrastMode: 'warm',
    boldText: true,
    relaxedSpacing: true,
    readableFont: true,
    reducedMotion: true,
  });
  assert.equal(senior.fontSize, 'xxlarge');
  assert.equal(senior.contrastMode, 'warm');
  assert.equal(senior.highContrast, false);
  assert.equal(senior.boldText, true);
  assert.equal(isA11yModified(senior), true);
});

// ---------------------------------------------------------------------------
// 4. Smart Member Form tools (Dates, Auto Lunar, Packing, Father Suggest)
// ---------------------------------------------------------------------------
test('parseFlexibleDateInput & autoConvertSolarDeathToLunar accurately convert Solar dates', () => {
  const yOnly = parseFlexibleDateInput('1978');
  assert.equal(yOnly.year, 1978);
  assert.equal(yOnly.isFullDate, false);

  const fullVn = parseFlexibleDateInput('5/9/1988');
  assert.equal(fullVn.isFullDate, true);
  assert.equal(fullVn.normalizedDate, '05/09/1988');
  assert.equal(fullVn.year, 1988);

  // Known Tet 2025: 29/01/2025 Solar = 01/01/2025 Lunar
  const tetLunar = autoConvertSolarDeathToLunar('29/01/2025');
  assert.ok(tetLunar);
  assert.equal(tetLunar.deathYear, 2025);
  assert.equal(tetLunar.lunarMemorialDate, '01/01 ÂL');
  assert.equal(tetLunar.isLunarLeapDeath, false);

  // Invalid calendar date returns null
  assert.equal(autoConvertSolarDeathToLunar('31/02/2024'), null);
});

test('Structured field packers round-trip Tên tự/Pháp danh, Học vị, and private Zalo safely', () => {
  const packedName = packOtherNameAndCourtesy('Tên húy Minh', 'Pháp danh Thiện Tâm');
  assert.equal(unpackOtherNameAndCourtesy(packedName).otherName, 'Tên húy Minh');
  assert.equal(unpackOtherNameAndCourtesy(packedName).courtesyName, 'Pháp danh Thiện Tâm');

  const packedOcc = packAcademicAndOccupation('Tiến sĩ', 'Giảng viên Đại học');
  assert.equal(unpackAcademicAndOccupation(packedOcc).academicTitle, 'Tiến sĩ');
  assert.equal(unpackAcademicAndOccupation(packedOcc).occupation, 'Giảng viên Đại học');

  const packedPii = packZaloAndNotes('0912345678', 'Liên hệ giờ hành chính');
  assert.equal(unpackZaloAndNotes(packedPii).zalo, '0912345678');
  assert.equal(unpackZaloAndNotes(packedPii).notes, 'Liên hệ giờ hành chính');
});

test('computeFatherAutoSuggestions suggests Đời, Chi, and Mẹ only when Father has 1 wife', () => {
  const father1: Member = {
    id: 'F1',
    fullName: 'Đinh Xuân Hùng',
    gender: 'male',
    generation: 12,
    branch: 'Chi Nhì',
    isLiving: true,
    spouseIds: ['M1'],
    visibility: 'public',
  };
  const mother1: Member = {
    id: 'M1',
    fullName: 'Nguyễn Thị Mai',
    gender: 'female',
    generation: 12,
    branch: 'Chi Nhì',
    isLiving: true,
    spouseIds: ['F1'],
    visibility: 'public',
  };
  const mother2: Member = {
    id: 'M2',
    fullName: 'Trần Thị Hoa',
    gender: 'female',
    generation: 12,
    branch: 'Chi Nhì',
    isLiving: true,
    spouseIds: ['F2'],
    visibility: 'public',
  };
  const father2: Member = {
    id: 'F2',
    fullName: 'Đinh Xuân Bắc',
    gender: 'male',
    generation: 11,
    branch: 'Chi Trưởng',
    isLiving: false,
    spouseIds: ['M1', 'M2'],
    visibility: 'public',
  };
  const marriages: Marriage[] = [
    { id: 'HN1', husbandId: 'F1', wifeId: 'M1', status: 'married', order: 1, visibility: 'public' },
  ];

  const sug1 = computeFatherAutoSuggestions('F1', [father1, mother1, mother2, father2], marriages);
  assert.ok(sug1);
  assert.equal(sug1.suggestedGeneration, 13);
  assert.equal(sug1.suggestedBranch, 'Chi Nhì');
  assert.equal(sug1.suggestedMotherId, 'M1');
  assert.equal(sug1.suggestedMotherName, 'Nguyễn Thị Mai');

  // Father with 2 wives -> does NOT guess which mother
  const sug2 = computeFatherAutoSuggestions('F2', [father1, mother1, mother2, father2], marriages);
  assert.ok(sug2);
  assert.equal(sug2.suggestedGeneration, 12);
  assert.equal(sug2.suggestedMotherId, undefined);

  // Accent-insensitive picker search works smoothly
  const found = searchMembersForPicker([father1, mother1, mother2, father2], 'dinh xuan hung');
  assert.equal(found[0]?.id, 'F1');
});

test('computeRelativeAutoInference infers Đời & Chi nhánh from Father, Mother, Spouse, and Child using GAS lineageMap', () => {
  const father: Member = {
    id: 'F10',
    fullName: 'Đinh Xuân An',
    gender: 'male',
    generation: 3, // stale stored value — GAS lineageMap computes Đời 13
    branch: 'Chi Nhì',
    isLiving: true,
    spouseIds: ['M10'],
    visibility: 'public',
  };
  const mother: Member = {
    id: 'M10',
    fullName: 'Lê Thị Bình',
    gender: 'female',
    generation: 3,
    branch: 'Chi Nhì',
    isLiving: true,
    spouseIds: ['F10'],
    visibility: 'public',
  };
  const child1: Member = {
    id: 'C10',
    fullName: 'Đinh Xuân Cường',
    gender: 'male',
    generation: 14,
    branch: 'Chi Nhì',
    birthYear: 1988,
    birthOrder: 1,
    fatherId: 'F10',
    motherId: 'M10',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };
  const child2: Member = {
    id: 'C11',
    fullName: 'Đinh Thị Dung',
    gender: 'female',
    generation: 14,
    branch: 'Chi Nhì',
    birthYear: 1994,
    birthOrder: 2,
    fatherId: 'F10',
    motherId: 'M10',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };
  const externalSpouseAnchor: Member = {
    id: 'EXT1',
    fullName: 'Tường Đăng Bắc',
    gender: 'male',
    generation: 3,
    branch: 'Chi Ba',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
  };

  const marriages: Marriage[] = [
    { id: 'HN10', husbandId: 'F10', wifeId: 'M10', status: 'married', order: 1, visibility: 'public' },
  ];
  const lineageMap: Record<string, LineageInfo> = {
    F10: {
      doi: 13,
      effectiveDoi: 13,
      doiLabel: 'Đời 13',
      dongHoId: 'DX',
      dongHoName: 'Đinh Xuân',
      dongHoColor: '#065f46',
      isBloodDinhXuan: true,
      isMaternalDinhXuan: false,
      maternalDoi: null,
      isInLawDinhXuan: false,
      isInLawOnly: false,
      inLawLabel: '',
      inLawDoi: null,
      hasCycle: false,
      customTags: [],
    },
    EXT1: {
      doi: 14,
      effectiveDoi: 14,
      doiLabel: 'Đời 14 (Rể)',
      dongHoId: 'DX',
      dongHoName: 'Chi Ba',
      dongHoColor: '#065f46',
      isBloodDinhXuan: false,
      isMaternalDinhXuan: false,
      maternalDoi: null,
      isInLawDinhXuan: true,
      isInLawOnly: true,
      inLawLabel: 'Rể',
      inLawDoi: 14,
      hasCycle: false,
      customTags: [],
    },
  };

  const pool = [father, mother, child1, child2, externalSpouseAnchor];

  // 1. By Father: uses GAS effectiveDoi (13 -> 14), inherits Chi Nhì, suggests M10 & birthOrder 3
  const byFather = computeRelativeAutoInference({
    fatherId: 'F10',
    members: pool,
    marriages,
    lineageMap,
  });
  assert.equal(byFather.suggestedGeneration, 14);
  assert.equal(byFather.suggestedBranch, 'Chi Nhì');
  assert.equal(byFather.suggestedMotherId, 'M10');
  assert.equal(byFather.suggestedBirthOrder, 3);
  assert.equal(byFather.sourceRole, 'father');

  // 2. Chronological birthOrder when birthYear is earlier than existing siblings
  const chrono = computeSuggestedBirthOrder({
    fatherId: 'F10',
    motherId: 'M10',
    birthYear: 1990,
    members: pool,
  });
  assert.equal(chrono.suggestedBirthOrder, 2); // between 1988 and 1994

  // 3. By Mother only: infers +1 gen and auto-suggests unique husband F10
  const byMother = computeRelativeAutoInference({
    motherId: 'M10',
    members: pool,
    marriages,
    lineageMap,
  });
  assert.equal(byMother.suggestedGeneration, 4); // M10 has no lineageMap entry -> uses stored gen 3 + 1
  assert.equal(byMother.suggestedFatherId, 'F10');
  assert.equal(byMother.sourceRole, 'mother');

  // 4. By Spouse: uses GAS effectiveDoi (14) & real branch (Chi Ba), and does NOT force fake birthOrder
  const bySpouse = computeRelativeAutoInference({
    spouseId: 'EXT1',
    members: pool,
    marriages,
    lineageMap,
  });
  assert.equal(bySpouse.suggestedGeneration, 14);
  assert.equal(bySpouse.suggestedBranch, 'Chi Ba');
  assert.equal(bySpouse.suggestedBirthOrder, undefined);
  assert.equal(bySpouse.sourceRole, 'spouse');

  // 5. By Linked Child: infers childGen - 1 (14 -> 13)
  const byChild = computeRelativeAutoInference({
    linkedChildIds: ['C10'],
    members: pool,
    marriages,
    lineageMap,
  });
  assert.equal(byChild.suggestedGeneration, 13);
  assert.equal(byChild.suggestedBranch, 'Chi Nhì');
  assert.equal(byChild.sourceRole, 'child');

  // 6. buildNewRelativeDraft with lineageMap for Spouse inherits Đời 14, Chi Ba, no fake birthOrder
  const spouseDraft = buildNewRelativeDraft(externalSpouseAnchor, 'spouse', pool, marriages, lineageMap);
  assert.equal(spouseDraft.suggestedGeneration, 14);
  assert.equal(spouseDraft.suggestedBranch, 'Chi Ba');
  assert.equal(spouseDraft.suggestedBirthOrder, undefined);
});

