import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Album, MediaItem, Member } from '../types/genealogy';
import {
  CLOUDFLARE_R2_WORKER_SNIPPET,
  LIGHTBOX_MAX_SCALE,
  LIGHTBOX_MIN_SCALE,
  MAX_DATA_IMAGE_URL_CHARS,
  R2_MAX_COMPRESSED_FILE_BYTES,
  canonicalUrlFingerprint,
  clampLightboxPan,
  clampLightboxScale,
  computeFocusFacePan,
  detectR2ConfigMismatch,
  formatStorageBytes,
  getCanonicalMediaFingerprint,
  getR2PresetBounds,
  isAvatarMediaItem,
  isSafeDataImageUrl,
  planMediaDeduplication,
  planPrivatizeAvatarMedia,
  sanitizeImageOrMediaUrl,
  scaleDimensionsPreservingRatio,
  sortMediaItems,
  validateUploadFile,
} from './mediaTools';
import {
  canUseAsProfileImage,
  detectMediaSource,
  getMediaHighResUrl,
  getMediaThumbnailUrl,
  isVideoMedia,
  parseVideoPlayback,
  upgradeGoogleDriveImageUrl,
} from './phase3Tools';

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

  it('never misclassifies R2-hosted images as videos and still detects real R2 videos properly', () => {
    const r2Photo: MediaItem = {
      id: 'MED_R2_IMG',
      memberId: 'DX0021',
      url: 'https://pub-demo.r2.dev/avatar/1735600000-abcd1234.webp',
      title: 'Ảnh đại diện R2',
      mediaType: 'image',
      source: 'r2',
      order: 1,
      taggedMemberIds: ['DX0021'],
      visibility: 'private',
    };
    const r2WorkerPhoto: MediaItem = {
      ...r2Photo,
      id: 'MED_R2_WORKER_IMG',
      url: 'https://tocpha-r2.example.workers.dev/file/avatar/1735600000-abcd1234.webp',
    };
    const r2ProtocolPhoto: MediaItem = {
      ...r2Photo,
      id: 'MED_R2_PROTO_IMG',
      url: 'r2://gallery/tet-2026.webp',
    };
    const r2Video: MediaItem = {
      id: 'MED_R2_VID',
      url: 'https://pub-demo.r2.dev/videos/gioto-2026.mp4',
      title: 'Clip Lễ Giỗ Tổ',
      mediaType: 'video',
      source: 'r2',
      order: 2,
      taggedMemberIds: [],
      visibility: 'public',
    };

    assert.equal(isVideoMedia(r2Photo), false);
    assert.equal(parseVideoPlayback(r2Photo).isVideo, false);
    assert.equal(canUseAsProfileImage(r2Photo), true);

    assert.equal(isVideoMedia(r2WorkerPhoto), false);
    assert.equal(detectMediaSource(r2WorkerPhoto.url, 'image'), 'r2');

    assert.equal(isVideoMedia(r2ProtocolPhoto), false);
    assert.equal(
      getMediaThumbnailUrl(r2ProtocolPhoto, 'https://pub-demo.r2.dev'),
      'https://pub-demo.r2.dev/gallery/tet-2026.webp'
    );
    assert.equal(
      getMediaHighResUrl(r2ProtocolPhoto, 2400, 'https://pub-demo.r2.dev'),
      'https://pub-demo.r2.dev/gallery/tet-2026.webp'
    );

    assert.equal(isVideoMedia(r2Video), true);
    assert.equal(parseVideoPlayback(r2Video).isVideo, true);
    assert.equal(parseVideoPlayback(r2Video).badgeLabel, 'Clip R2');
    assert.equal(canUseAsProfileImage(r2Video), false);
  });

  it('preserves aspect ratio on downscale, enforces Firestore <=220k data URL limit, and diagnoses R2 misconfiguration', () => {
    // Portrait 540x720 (ratio 0.75) scaled by 0.85 -> must stay ~0.75, never stretch to square!
    const portrait = scaleDimensionsPreservingRatio(540, 720, 0.85, 320);
    assert.ok(Math.abs(portrait.width / portrait.height - 540 / 720) < 0.02);

    // Wide panorama 2400x600 (ratio 4.0) scaled by 0.8 -> must stay ~4.0
    const pano = scaleDimensionsPreservingRatio(2400, 600, 0.8, 640);
    assert.ok(Math.abs(pano.width / pano.height - 4.0) < 0.02);

    // Firestore safety cap check
    assert.ok(MAX_DATA_IMAGE_URL_CHARS <= 220_000);
    const tinyWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    assert.equal(isSafeDataImageUrl(tinyWebp), true);
    assert.equal(sanitizeImageOrMediaUrl(tinyWebp, { allowDataImage: true }), tinyWebp);
    assert.equal(sanitizeImageOrMediaUrl(tinyWebp, { allowDataImage: false }), '');

    // R2 mismatch diagnostics
    const sameOriginWarn = detectR2ConfigMismatch(
      'https://my-worker.user.workers.dev',
      'https://my-worker.user.workers.dev'
    );
    assert.ok(sameOriginWarn && sameOriginWarn.includes('HienThiR2Url'));

    const privateS3Warn = detectR2ConfigMismatch(
      'https://f750886d7bcb6d05a106431873bc1f56.r2.cloudflarestorage.com/',
      'https://my-worker.user.workers.dev'
    );
    assert.ok(privateS3Warn && privateS3Warn.includes('r2.cloudflarestorage.com'));

    const validConfigWarn = detectR2ConfigMismatch(
      'https://pub-12345.r2.dev',
      'https://my-worker.user.workers.dev'
    );
    assert.equal(validConfigWarn, null);

    // Worker v2.0 template checks
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /workerVersion: '2\.0'/);
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /servesFiles: true/);
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /RSASSA-PKCS1-v1_5/);
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /request\.method === 'DELETE'/);
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /\/file\//);
    assert.match(CLOUDFLARE_R2_WORKER_SNIPPET, /\.r2\.cloudflarestorage\.com/);
  });

  it('detects orphan avatars across R2 URL formats, /avatar/ paths, and portrait titles without flagging multi-person family photos', () => {
    const r2Base = 'https://pub-demo.r2.dev';
    const members: Member[] = [
      ...SAMPLE_MEMBERS,
      {
        id: 'DX0099',
        fullName: 'Đinh Nguyễn Minh Tâm',
        gender: 'female',
        generation: 15,
        branch: 'Đinh Xuân',
        isLiving: true,
        spouseIds: [],
        visibility: 'public',
        photoUrl: 'https://tocpha-r2.workers.dev/file/avatar/minh-tam-01.webp',
      },
    ];

    // Cross-format canonical fingerprint matches r2:// vs Worker /file/ vs pub R2 domain
    assert.equal(
      canonicalUrlFingerprint('r2://avatar/minh-tam-01.webp', r2Base),
      canonicalUrlFingerprint(
        'https://tocpha-r2.workers.dev/file/avatar/minh-tam-01.webp',
        r2Base
      )
    );
    assert.equal(
      canonicalUrlFingerprint('https://pub-demo.r2.dev/avatar/minh-tam-01.webp', r2Base),
      'r2key:avatar/minh-tam-01.webp'
    );

    const legacyR2Avatar: MediaItem = {
      id: 'ORPHAN_1',
      memberId: 'DX0099',
      url: 'r2://avatar/minh-tam-01.webp',
      title: 'Đinh Nguyễn Minh Tâm',
      mediaType: 'image',
      photoType: 'CaNhan', // legacy wrong photoType
      visibility: 'public',
      order: 1,
      taggedMemberIds: ['DX0099'],
    };
    const pathOnlyAvatar: MediaItem = {
      id: 'ORPHAN_2',
      memberId: 'DX0099',
      url: 'https://pub-demo.r2.dev/avatar/old-replaced-avatar.webp',
      title: 'Ảnh cũ của bé Tâm',
      mediaType: 'image',
      photoType: 'CaNhan',
      visibility: 'members',
      order: 2,
      taggedMemberIds: ['DX0099'],
    };
    const portraitTitleAvatar: MediaItem = {
      id: 'ORPHAN_3',
      memberId: 'DX0099',
      url: 'https://pub-demo.r2.dev/gallery/photo-123.webp',
      title: 'Chân dung Đinh Nguyễn Minh Tâm',
      mediaType: 'image',
      photoType: 'CaNhan',
      visibility: 'public',
      order: 3,
      taggedMemberIds: ['DX0099'],
    };
    const familyGroupPhoto: MediaItem = {
      id: 'FAMILY_1',
      memberId: 'DX0021',
      url: 'https://pub-demo.r2.dev/avatar/group-wrong-folder.webp',
      title: 'Ảnh cả nhà dịp Tết',
      mediaType: 'image',
      photoType: 'GiaDinh',
      visibility: 'public',
      order: 4,
      taggedMemberIds: ['DX0021', 'DX0099'],
    };

    assert.equal(isAvatarMediaItem(legacyR2Avatar, members, SAMPLE_ALBUMS, r2Base), true);
    assert.equal(isAvatarMediaItem(pathOnlyAvatar, members, SAMPLE_ALBUMS, r2Base), true);
    assert.equal(isAvatarMediaItem(portraitTitleAvatar, members, SAMPLE_ALBUMS, r2Base), true);
    // Multi-person family photo must NEVER be misclassified as a single-person avatar
    assert.equal(isAvatarMediaItem(familyGroupPhoto, members, SAMPLE_ALBUMS, r2Base), false);

    // planPrivatizeAvatarMedia must enforce both visibility='private' AND photoType='DaiDien'
    const plan = planPrivatizeAvatarMedia(
      [legacyR2Avatar, pathOnlyAvatar, familyGroupPhoto],
      members,
      SAMPLE_ALBUMS,
      r2Base
    );
    assert.equal(plan.changedItems.length, 2);
    for (const updated of plan.changedItems) {
      assert.equal(updated.visibility, 'private');
      assert.equal(updated.photoType, 'DaiDien');
    }
  });

  it('sorts media newest-first by default and supports year, people, and oldest modes', () => {
    const items: MediaItem[] = [
      {
        id: 'MED_M1AAA001',
        url: 'https://pub-demo.r2.dev/g/1.webp',
        title: 'Ảnh cũ nhất',
        mediaType: 'image',
        visibility: 'public',
        order: 1,
        yearTaken: 1998,
        taggedMemberIds: ['A'],
      },
      {
        id: 'MED_M5BBB002',
        url: 'https://pub-demo.r2.dev/g/2.webp',
        title: 'Ảnh đại gia đình',
        mediaType: 'image',
        visibility: 'public',
        order: 2,
        yearTaken: 2024,
        taggedMemberIds: ['A', 'B', 'C', 'D'],
      },
      {
        id: 'MED_M9CCC003',
        url: 'https://pub-demo.r2.dev/g/3.webp',
        title: 'Ảnh mới nhất vừa tải',
        mediaType: 'image',
        visibility: 'public',
        order: 3,
        yearTaken: 2015,
        taggedMemberIds: ['A', 'B'],
      },
    ];

    assert.deepEqual(
      sortMediaItems(items, 'newest').map((x) => x.id),
      ['MED_M9CCC003', 'MED_M5BBB002', 'MED_M1AAA001']
    );
    assert.deepEqual(
      sortMediaItems(items, 'oldest').map((x) => x.id),
      ['MED_M1AAA001', 'MED_M5BBB002', 'MED_M9CCC003']
    );
    assert.deepEqual(
      sortMediaItems(items, 'year_desc').map((x) => x.id),
      ['MED_M5BBB002', 'MED_M9CCC003', 'MED_M1AAA001']
    );
    assert.deepEqual(
      sortMediaItems(items, 'year_asc').map((x) => x.id),
      ['MED_M1AAA001', 'MED_M9CCC003', 'MED_M5BBB002']
    );
    assert.deepEqual(
      sortMediaItems(items, 'people').map((x) => x.id),
      ['MED_M5BBB002', 'MED_M9CCC003', 'MED_M1AAA001']
    );
  });

  it('clamps Lightbox zoom/pan bounds accurately and centers Focus-to-Face coordinates including 90deg rotation', () => {
    assert.equal(clampLightboxScale(0.2), LIGHTBOX_MIN_SCALE);
    assert.equal(clampLightboxScale(99), LIGHTBOX_MAX_SCALE);
    assert.equal(clampLightboxScale(2.5), 2.5);

    // At scale 1x, pan must snap to (0, 0)
    assert.deepEqual(clampLightboxPan(200, -150, 1, 800, 600, 800, 600), { x: 0, y: 0 });

    // At scale 2x on 800x600 inside 800x600 viewport, max pan is (1600-800)/2 + 48 = 448 and 348
    assert.deepEqual(clampLightboxPan(900, -900, 2, 800, 600, 800, 600), { x: 448, y: -348 });

    // Center face (50%, 50%) stays centered at (0, 0) regardless of scale or rotation
    const center0 = computeFocusFacePan(50, 50, 2.6, 800, 600, 800, 600, 0);
    assert.deepEqual(center0, { scale: 2.6, x: 0, y: 0 });
    const center90 = computeFocusFacePan(50, 50, 2.6, 800, 600, 800, 600, 90);
    assert.deepEqual(center90, { scale: 2.6, x: 0, y: 0 });

    // Face in top-left quadrant (25%, 25%) requires positive (right, down) pan to bring into center
    const topLeftPan = computeFocusFacePan(25, 25, 2, 800, 600, 800, 600, 0);
    assert.equal(topLeftPan.x, 400);
    assert.equal(topLeftPan.y, 300);

    // Rotated 90° clockwise: top-right (75%, 25%) moves to bottom-right -> requires negative pan
    const rot90Pan = computeFocusFacePan(75, 25, 2, 800, 600, 800, 600, 90);
    assert.ok(rot90Pan.x < 0);
    assert.ok(rot90Pan.y < 0);
  });
});
