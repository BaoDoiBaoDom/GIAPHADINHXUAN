import assert from 'node:assert/strict';
import test from 'node:test';
import type { ChronicleChapter, Marriage, MediaItem, Member } from '../types/genealogy';
import {
  CHRONICLE_QUOTES_LIBRARY,
  buildChronicleQuotePool,
  canEditMemberRecord,
  canViewMediaItem,
  computeFiveGenScopeIds,
} from './rbacTools';
import { planLinkSibling, planUnlinkSibling } from './relationshipEngine';
import {
  composeChronicleContentWithCover,
  extractChronicleCoverAndBody,
  paginateChronicleBlocks,
  parseChronicleBlocks,
} from './chronicleTools';
import { parseSchemaV42Bundle } from './importer';

function makeMember(partial: Partial<Member> & Pick<Member, 'id' | 'fullName'>): Member {
  return {
    gender: 'male',
    generation: 1,
    branch: 'Chi Trưởng',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    ...partial,
  };
}

// 7-generation chain (Gen 1 -> Gen 7) + spouses + sibling at Gen 4
const sampleMembers: Member[] = [
  makeMember({ id: 'G1', fullName: 'Đinh Xuân Cụ Tổ', generation: 1, isLiving: false }),
  makeMember({ id: 'G2', fullName: 'Đinh Xuân Ông Nội', generation: 2, fatherId: 'G1', isLiving: false }),
  makeMember({ id: 'G2_W', fullName: 'Nguyễn Thị Bà Nội', gender: 'female', generation: 2, spouseIds: ['G2'], isLiving: false }),
  makeMember({ id: 'G3', fullName: 'Đinh Xuân Cha', generation: 3, fatherId: 'G2', motherId: 'G2_W' }),
  makeMember({ id: 'G3_W', fullName: 'Trần Thị Mẹ', gender: 'female', generation: 3, spouseIds: ['G3'] }),
  makeMember({ id: 'G4_ME', fullName: 'Đinh Xuân Tôi', generation: 4, fatherId: 'G3', motherId: 'G3_W', spouseIds: ['G4_W'] }),
  makeMember({ id: 'G4_W', fullName: 'Lê Thị Vợ', gender: 'female', generation: 4, spouseIds: ['G4_ME'] }),
  makeMember({ id: 'G4_SIB', fullName: 'Đinh Xuân Em', generation: 4, fatherId: 'G3', motherId: 'G3_W' }),
  makeMember({ id: 'G5', fullName: 'Đinh Xuân Con', generation: 5, fatherId: 'G4_ME', motherId: 'G4_W' }),
  makeMember({ id: 'G6', fullName: 'Đinh Xuân Cháu', generation: 6, fatherId: 'G5' }),
  makeMember({ id: 'G7', fullName: 'Đinh Xuân Chắt', generation: 7, fatherId: 'G6' }),
];

const sampleMarriages: Marriage[] = [
  { id: 'HN_G2', husbandId: 'G2', wifeId: 'G2_W', status: 'married', order: 1, visibility: 'public' },
  { id: 'HN_G3', husbandId: 'G3', wifeId: 'G3_W', status: 'married', order: 1, visibility: 'public' },
  { id: 'HN_G4', husbandId: 'G4_ME', wifeId: 'G4_W', status: 'married', order: 1, visibility: 'public' },
];

test('5-gen RBAC scope includes grandparents, parents, self, siblings, spouses, children, grandchildren and excludes distant generations', () => {
  const scope = computeFiveGenScopeIds('G4_ME', sampleMembers, sampleMarriages);

  // Inside 5-generation scope (Gen 2..6)
  for (const allowedId of ['G2', 'G2_W', 'G3', 'G3_W', 'G4_ME', 'G4_W', 'G4_SIB', 'G5', 'G6']) {
    assert.equal(scope.has(allowedId), true, `Expected ${allowedId} inside 5-gen scope`);
    assert.equal(
      canEditMemberRecord({
        roleTier: 'verified_member',
        verifiedMemberId: 'G4_ME',
        targetMemberId: allowedId,
        fiveGenScopeIds: scope,
      }),
      true
    );
  }

  // Outside 5-generation scope (Gen 1 great-grandparent & Gen 7 great-grandchild)
  assert.equal(scope.has('G1'), false);
  assert.equal(scope.has('G7'), false);
  assert.equal(
    canEditMemberRecord({
      roleTier: 'verified_member',
      verifiedMemberId: 'G4_ME',
      targetMemberId: 'G1',
      fiveGenScopeIds: scope,
    }),
    false
  );
  assert.equal(
    canEditMemberRecord({
      roleTier: 'verified_member',
      verifiedMemberId: 'G4_ME',
      targetMemberId: 'G7',
      fiveGenScopeIds: scope,
    }),
    false
  );

  // Manager and Admin can edit everyone regardless of generation
  assert.equal(
    canEditMemberRecord({
      roleTier: 'manager',
      verifiedMemberId: 'G4_ME',
      targetMemberId: 'G1',
      fiveGenScopeIds: scope,
    }),
    true
  );
  assert.equal(
    canEditMemberRecord({
      roleTier: 'guest',
      verifiedMemberId: undefined,
      targetMemberId: 'G4_ME',
      fiveGenScopeIds: scope,
    }),
    false
  );
});

test('3-tier media visibility enforces public, 5-gen family members, and private rules', () => {
  const scope = computeFiveGenScopeIds('G4_ME', sampleMembers, sampleMarriages);

  // Public visible to guests
  assert.equal(
    canViewMediaItem({ visibility: 'public', itemMemberId: 'G1', roleTier: 'guest', isSignedIn: false }),
    true
  );

  // Family ('members') visible to verified user inside 5-gen scope, hidden to guests & distant relatives
  assert.equal(
    canViewMediaItem({
      visibility: 'members',
      itemMemberId: 'G5',
      roleTier: 'verified_member',
      isSignedIn: true,
      verifiedMemberId: 'G4_ME',
      fiveGenScopeIds: scope,
    }),
    true
  );
  assert.equal(
    canViewMediaItem({
      visibility: 'members',
      itemMemberId: 'G1',
      roleTier: 'verified_member',
      isSignedIn: true,
      verifiedMemberId: 'G4_ME',
      fiveGenScopeIds: scope,
    }),
    false
  );
  assert.equal(
    canViewMediaItem({
      visibility: 'members',
      itemMemberId: 'G5',
      roleTier: 'guest',
      isSignedIn: false,
    }),
    false
  );

  // Private visible only to owner or Manager/Admin
  assert.equal(
    canViewMediaItem({
      visibility: 'private',
      itemMemberId: 'G4_ME',
      roleTier: 'verified_member',
      isSignedIn: true,
      verifiedMemberId: 'G4_ME',
      fiveGenScopeIds: scope,
    }),
    true
  );
  assert.equal(
    canViewMediaItem({
      visibility: 'private',
      itemMemberId: 'G4_SIB',
      roleTier: 'verified_member',
      isSignedIn: true,
      verifiedMemberId: 'G4_ME',
      fiveGenScopeIds: scope,
    }),
    false
  );
  assert.equal(
    canViewMediaItem({
      visibility: 'private',
      itemMemberId: 'G4_SIB',
      roleTier: 'admin',
      isSignedIn: true,
      verifiedMemberId: 'G4_ME',
      fiveGenScopeIds: scope,
    }),
    true
  );
});

test('planLinkSibling and planUnlinkSibling sync shared parents cleanly and reject invalid links', () => {
  const orphanMember = makeMember({ id: 'G4_NEW', fullName: 'Đinh Xuân Anh Ba', generation: 4 });
  const list = [...sampleMembers, orphanMember];

  // Link orphanMember as sibling of G4_ME -> inherits fatherId=G3, motherId=G3_W
  const linkPlan = planLinkSibling('G4_ME', 'G4_NEW', list);
  assert.equal(linkPlan.ok, true);
  assert.equal(linkPlan.updatedMembers.length, 1);
  assert.equal(linkPlan.updatedMembers[0].id, 'G4_NEW');
  assert.equal(linkPlan.updatedMembers[0].fatherId, 'G3');
  assert.equal(linkPlan.updatedMembers[0].motherId, 'G3_W');

  // Cannot link spouse as sibling
  const spouseReject = planLinkSibling('G4_ME', 'G4_W', list);
  assert.equal(spouseReject.ok, false);

  // Cannot link own child as sibling
  const childReject = planLinkSibling('G4_ME', 'G5', list);
  assert.equal(childReject.ok, false);

  // Unlink sibling G4_SIB from G4_ME -> clears shared parent references on G4_SIB
  const unlinkPlan = planUnlinkSibling('G4_ME', 'G4_SIB', list);
  assert.equal(unlinkPlan.ok, true);
  assert.equal(unlinkPlan.updatedMembers.length, 1);
  assert.equal(unlinkPlan.updatedMembers[0].id, 'G4_SIB');
  assert.equal(unlinkPlan.updatedMembers[0].fatherId, undefined);
  assert.equal(unlinkPlan.updatedMembers[0].motherId, undefined);
});

test('chronicleTools parses cover, media:<id> illustrations, pipe tables, and paginates without orphan headings', () => {
  const mediaList: MediaItem[] = [
    {
      id: 'MED_HERO',
      memberId: 'G1',
      url: 'https://images.example.com/nha-tho-to.jpg',
      title: 'Nhà thờ Tổ Đinh Xuân',
      mediaType: 'image',
      order: 1,
      taggedMemberIds: [],
      visibility: 'public',
    },
  ];

  const composed = composeChronicleContentWithCover(
    'media:MED_HERO',
    [
      '## I. Khởi nguyên dòng họ',
      'Đoạn văn đầu tiên kể về nguồn gốc dòng họ Đinh Xuân tại đất Xuân Hòa.',
      '',
      '> Cây có gốc mới nảy cành xanh ngọn.',
      '',
      '| Đời | Giai đoạn | Ghi nhận |',
      '| --- | --- | --- |',
      '| Đời 1 | Thế kỷ XVIII | Cụ Thủy Tổ khai phá |',
      '| Đời 2 | Thế kỷ XIX | Xây dựng từ đường |',
      '',
      '![Từ đường Đinh Xuân](media:MED_HERO)',
      '',
      '## II. Chi phái phát triển',
      'A'.repeat(1100),
      '',
      '## III. Gia phong truyền thống',
      'B'.repeat(900),
    ].join('\n')
  );

  const { coverRef, coverUrl, body } = extractChronicleCoverAndBody(composed, mediaList);
  assert.equal(coverRef, 'media:MED_HERO');
  assert.equal(coverUrl, 'https://images.example.com/nha-tho-to.jpg');
  assert.equal(body.startsWith('## I.'), true);

  const blocks = parseChronicleBlocks(composed, mediaList);
  assert.equal(blocks.some((b) => b.type === 'table' && b.headers.length === 3 && b.rows.length === 2), true);
  assert.equal(
    blocks.some((b) => b.type === 'image' && b.url === 'https://images.example.com/nha-tho-to.jpg'),
    true
  );

  const pages = paginateChronicleBlocks(blocks, 1300);
  assert.ok(pages.length >= 2, 'Expected multiple pages for long chronicle chapter');
  // Verify NO page ends with an orphaned heading
  for (const page of pages) {
    const last = page[page.length - 1];
    assert.notEqual(last?.type, 'heading', 'A page must never end with an orphaned heading');
  }
});

test('buildChronicleQuotePool returns rotating archival quotes combining chapters and library', () => {
  assert.ok(CHRONICLE_QUOTES_LIBRARY.length >= 10);
  const chapters: ChronicleChapter[] = [
    {
      id: 'CH_1',
      order: 1,
      title: 'Khởi nguyên',
      period: 'Thế kỷ XVIII',
      summary: 'Đức độ tổ tiên lưu truyền muôn thuở cho con cháu Đinh Xuân.',
      content: 'Nội dung chi tiết.',
      visibility: 'public',
    },
  ];
  const pool = buildChronicleQuotePool(chapters, 'Cây có gốc, nước có nguồn');
  assert.ok(pool.length >= CHRONICLE_QUOTES_LIBRARY.length);
  assert.equal(pool.some((q) => q.text.includes('Đức độ tổ tiên')), true);
});

test('parseSchemaV42Bundle maps Vietnamese GAS PII aliases without dropping phone/zalo/CCCD/address/notes', () => {
  const payload = JSON.stringify({
    schemaVersion: '4.2',
    ThanhVien: [
      {
        ID: 'DX_TEST_01',
        HoTen: 'Đinh Xuân Kiểm Thử',
        GioiTinh: 'Nam',
        Doi: 5,
        Chi: 'Chi Trưởng',
        Zalo: '0987654321',
        Gmail: 'kiemthu@gmail.com',
        CCCD_CMND: '036086001234',
        DiaChiHienTai: 'Số 12, Phố Xuân Hòa, Hà Nội',
        GhiChuNoiBo: 'Liên lạc trưởng chi',
      },
    ],
  });

  const report = parseSchemaV42Bundle(payload);
  assert.equal(report.members.length, 1);
  const pii = report.privatePii.find((p) => p.memberId === 'DX_TEST_01');
  assert.ok(pii, 'Expected privatePii entry for DX_TEST_01');
  assert.equal(pii.phone, '0987654321');
  assert.equal(pii.email, 'kiemthu@gmail.com');
  assert.equal(pii.cccd, '036086001234');
  assert.equal(pii.detailedAddress, 'Số 12, Phố Xuân Hòa, Hà Nội');
  assert.equal(pii.internalNotes, 'Liên lạc trưởng chi');
});
