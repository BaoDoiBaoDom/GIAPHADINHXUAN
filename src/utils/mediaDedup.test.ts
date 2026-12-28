import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Album, MediaItem, Member } from '../types/genealogy';
import {
  CLOUDFLARE_R2_WORKER_SNIPPET,
  R2_MAX_COMPRESSED_FILE_BYTES,
  formatStorageBytes,
  getCanonicalMediaFingerprint,
  getR2PresetBounds,
  planMediaDeduplication,
  validateUploadFile,
} from './mediaTools';
import { getMediaHighResUrl, upgradeGoogleDriveImageUrl } from './phase3Tools';

const SAMPLE_MEMBERS: Member[] = [
  {
    id: 'DX0021',
    fullName: 'Đinh Xuân Thái',
    gender: 'male',
    generation: 14,
    branch: 'Đinh Xuân',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    photoUrl: 'https://pub-demo.r2.dev/avatars/dx0021.webp',
  },
];

const SAMPLE_ALBUMS: Album[] = [
  { id: 'ALB001', memberId: 'DX0021', title: 'Gia đình', visibility: 'public' },
  { id: 'ALB002', memberId: 'DX0021', title: 'Ảnh đại diện', visibility: 'private' },
];

describe('Media Deduplication & Canonical Fingerprinting (GAS Parity)', () => {
  it('recognizes different Google Drive URL formats for the same file ID as identical', () => {
    const fp1 = getCanonicalMediaFingerprint({
      url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing',
      mediaType: 'image',
    });
    const fp2 = getCanonicalMediaFingerprint({
      url: 'https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOpQrStUvWxYz',
      mediaType: 'image',
    });
    assert.equal(fp1, fp2);
    assert.equal(fp1, 'img:drive:1AbCdEfGhIjKlMnOpQrStUvWxYz');
  });

  it('merges duplicate Public + Private copies of the same family photo while preserving all tags and face pins', () => {
    const media: MediaItem[] = [
      {
        id: 'MED001',
        memberId: 'DX0021',
        albumId: 'ALB001',
        url: 'https://pub-demo.r2.dev/family/tet-2025.webp?v=1',
        title: 'Ảnh gia đình Đinh Xuân Ngọ',
        mediaType: 'image',
        order: 1,
        visibility: 'public',
        taggedMemberIds: ['DX0001', 'DX0002', 'DX0021'],
        faceTagsJson: JSON.stringify([
          { id: 'DX0001', name: 'Đinh Xuân Ngọ', x: 50, y: 40 },
          { id: 'DX0021', name: 'Đinh Xuân Thái', x: 65, y: 42 },
        ]),
        yearTaken: 2025,
      },
      {
        id: 'MED002',
        memberId: 'DX0021',
        albumId: 'ALB001',
        url: 'https://pub-demo.r2.dev/family/tet-2025.webp?t=999',
        title: 'Ảnh đại gia đình',
        caption: 'Mùng 1 Tết Ất Tỵ - 2025',
        mediaType: 'image',
        order: 2,
        visibility: 'private',
        taggedMemberIds: ['DX0021', 'DX0099'],
        faceTagsJson: JSON.stringify([
          { id: 'DX0099', name: 'Thành viên bổ sung', x: 20, y: 50 },
        ]),
      },
      {
        id: 'MED003',
        memberId: 'DX0021',
        albumId: 'ALB001',
        url: 'https://pub-demo.r2.dev/family/other-photo.webp',
        title: 'Ảnh riêng khác',
        mediaType: 'image',
        order: 3,
        visibility: 'public',
        taggedMemberIds: ['DX0021'],
      },
    ];

    const plan = planMediaDeduplication(
      media,
      SAMPLE_MEMBERS,
      SAMPLE_ALBUMS,
      'https://pub-demo.r2.dev'
    );

    assert.equal(plan.duplicateGroupCount, 1);
    assert.deepEqual(plan.duplicateMediaIds, ['MED002']);
    assert.equal(plan.updatedPrimaryItems.length, 1);

    const primary = plan.updatedPrimaryItems[0];
    assert.equal(primary.id, 'MED001');
    assert.equal(primary.visibility, 'public');
    assert.equal(primary.caption, 'Mùng 1 Tết Ất Tỵ - 2025');
    assert.ok(primary.taggedMemberIds.includes('DX0001'));
    assert.ok(primary.taggedMemberIds.includes('DX0099'));
    assert.equal(primary.taggedMemberIds.length, 4);

    const parsedPins = JSON.parse(primary.faceTagsJson ?? '[]') as Array<{ id: string }>;
    assert.equal(parsedPins.length, 3);

    const dupInMerged = plan.mergedMedia.find((m) => m.id === 'MED002');
    assert.equal(dupInMerged?.isDeleted, true);
    const untouched = plan.mergedMedia.find((m) => m.id === 'MED003');
    assert.equal(untouched?.isDeleted, undefined);
  });

  it('keeps private visibility when deduplicating two copies of a single-person avatar photo', () => {
    const media: MediaItem[] = [
      {
        id: 'AVT1',
        memberId: 'DX0021',
        albumId: 'ALB002',
        url: 'https://pub-demo.r2.dev/avatars/dx0021.webp',
        title: 'Ảnh đại diện Đinh Xuân Thái',
        mediaType: 'image',
        order: 1,
        photoType: 'DaiDien',
        visibility: 'public',
        taggedMemberIds: ['DX0021'],
      },
      {
        id: 'AVT2',
        memberId: 'DX0021',
        albumId: 'ALB002',
        url: 'https://pub-demo.r2.dev/avatars/dx0021.webp',
        title: 'Ảnh đại diện Đinh Xuân Thái',
        mediaType: 'image',
        order: 2,
        photoType: 'DaiDien',
        visibility: 'private',
        taggedMemberIds: ['DX0021'],
      },
    ];

    const plan = planMediaDeduplication(media, SAMPLE_MEMBERS, SAMPLE_ALBUMS);
    assert.equal(plan.duplicateGroupCount, 1);
    assert.equal(plan.duplicateMediaIds.length, 1);
    assert.equal(plan.updatedPrimaryItems[0].visibility, 'private');
  });

  it('enforces Cloudflare R2 Free-Tier protection: allows images, blocks direct heavy video uploads, and includes 8.5GB hard cap in Worker template', () => {
    const imgCheck = validateUploadFile(
      { name: 'family.jpg', type: 'image/jpeg', size: 4 * 1024 * 1024 },
      'image',
      true
    );
    assert.equal(imgCheck.ok, true);

    const vidCheck = validateUploadFile(
      { name: 'le-gio.mp4', type: 'video/mp4', size: 35 * 1024 * 1024 },
      'video',
      true
    );
    assert.equal(vidCheck.ok, false);
    assert.match(vidCheck.error ?? '', /YouTube|Google Drive/i);

    const galleryBounds = getR2PresetBounds('gallery');
    assert.equal(galleryBounds.maxWidth, 2400);
    assert.ok(galleryBounds.targetMaxBytes < R2_MAX_COMPRESSED_FILE_BYTES);

    assert.equal(
      upgradeGoogleDriveImageUrl(
        'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456=w480',
        2400
      ),
      'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456=w2400'
    );
    assert.equal(
      getMediaHighResUrl({
        url: 'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456=s400',
      }),
      'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456=w2400'
    );

    assert.equal(formatStorageBytes(500 * 1024 * 1024), '500.0 MB');
    assert.equal(formatStorageBytes(8.5 * 1024 * 1024 * 1024), '8.50 GB');

    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /FREE_TIER_CAP_GB/);
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /FIREBASE_PROJECT_ID/);
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /status: 507/);
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /ALLOWED_MIMES/);
  });

  it('prevents Ngoại tộc / maternal-lineage members from falsely displaying or inheriting legacy Đinh Xuân branch', async () => {
    const {
      getDisplayBranchLabel,
      hasIdentifiedDinhXuanClan,
      isDefaultDinhXuanBranchLabel,
    } = await import('./lineage');
    const { computeRelativeAutoInference } = await import('./memberFormTools');

    assert.equal(isDefaultDinhXuanBranchLabel('Đinh Xuân'), true);
    assert.equal(isDefaultDinhXuanBranchLabel('Họ Đinh Xuân'), true);
    assert.equal(isDefaultDinhXuanBranchLabel('Họ Nguyễn Phước'), false);

    const dxDaughter: Member = {
      id: 'DX_M14',
      fullName: 'Đinh Thị Hạnh',
      gender: 'female',
      generation: 14,
      branch: 'Đinh Xuân',
      isLiving: true,
      spouseIds: ['EXT_F14'],
      visibility: 'public',
    };
    const extFather: Member = {
      id: 'EXT_F14',
      fullName: 'Nguyễn Phước Hải',
      gender: 'male',
      generation: 14,
      branch: 'Đinh Xuân', // legacy GAS default
      isLiving: true,
      spouseIds: ['DX_M14'],
      visibility: 'public',
    };
    const maternalChild: Member = {
      id: 'DX0662',
      fullName: 'Nguyễn Phước Khánh',
      gender: 'male',
      generation: 15,
      branch: 'Đinh Xuân', // legacy GAS default
      fatherId: 'EXT_F14',
      motherId: 'DX_M14',
      isLiving: true,
      spouseIds: [],
      visibility: 'public',
    };

    const lineageMap = {
      DX_M14: {
        doi: 14,
        effectiveDoi: 14,
        doiLabel: 'Đời 14',
        dongHoId: 'TAG_DX',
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
      EXT_F14: {
        doi: null,
        effectiveDoi: 14,
        doiLabel: 'Đời 14 (Rể)',
        dongHoId: '',
        dongHoName: '',
        dongHoColor: '',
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
      DX0662: {
        doi: 15,
        effectiveDoi: null,
        doiLabel: 'Đời 15 (Ngoại)',
        dongHoId: '',
        dongHoName: '',
        dongHoColor: '',
        isBloodDinhXuan: false,
        isMaternalDinhXuan: true,
        maternalDoi: 15,
        isInLawDinhXuan: false,
        isInLawOnly: false,
        inLawLabel: '',
        inLawDoi: null,
        hasCycle: false,
        customTags: [],
      },
    };

    const hasDx = hasIdentifiedDinhXuanClan(lineageMap);
    assert.equal(hasDx, true);

    // Maternal Ngoại tộc child with legacy "Đinh Xuân" branch must NOT display "Đinh Xuân"
    assert.equal(getDisplayBranchLabel(maternalChild, lineageMap.DX0662, hasDx), '');
    // Bloodline Đinh Xuân daughter keeps her branch
    assert.equal(getDisplayBranchLabel(dxDaughter, lineageMap.DX_M14, hasDx), 'Đinh Xuân');
    // Explicit external branch is still shown cleanly
    assert.equal(
      getDisplayBranchLabel({ ...maternalChild, branch: 'Họ Nguyễn Phước' }, lineageMap.DX0662, hasDx),
      'Họ Nguyễn Phước'
    );

    // Auto-inference for a new child of Đinh Xuân daughter must NOT suggest "Đinh Xuân"
    const infMotherOnly = computeRelativeAutoInference({
      motherId: 'DX_M14',
      members: [dxDaughter, extFather, maternalChild],
      marriages: [],
      lineageMap,
    });
    assert.equal(infMotherOnly.suggestedGeneration, 15);
    assert.notEqual(infMotherOnly.suggestedBranch, 'Đinh Xuân');
  });
});
