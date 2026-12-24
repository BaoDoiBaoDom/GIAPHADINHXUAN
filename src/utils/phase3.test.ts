import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_CHRONICLES, SEED_EVENTS, SEED_MEMBERS } from '../data/seedData';
import {
  SEED_ALBUMS,
  SEED_MARRIAGES,
  SEED_MEDIA,
  SEED_PRIVATE_PII,
  SEED_TAGS,
  SEED_TAG_ASSIGNMENTS,
} from '../data/seedV42';
import { computeLineageAndTagsMap } from './lineage';
import { parseSchemaV42Bundle } from './importer';
import {
  buildBackupJsonV42,
  buildChronicleZaloSummary,
  canUseAsProfileImage,
  detectMediaSource,
  extractGoogleDriveFileId,
  extractYouTubeVideoId,
  formatVideoDuration,
  isVideoMedia,
  parseFaceTags,
  parseVideoPlayback,
  runGenealogyHealthCheck,
  searchChronicles,
  serializeFaceTags,
  validateChronicleInput,
  validateClanTagInput,
} from './phase3Tools';

test('Video V4 detects YouTube, Drive Video, R2, and direct MP4 URLs cleanly', () => {
  assert.equal(
    extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ'),
    'dQw4w9WgXcQ'
  );
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s'),
    'dQw4w9WgXcQ'
  );
  assert.equal(
    extractGoogleDriveFileId('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view'),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz'
  );

  const yt = parseVideoPlayback({
    url: 'https://youtu.be/dQw4w9WgXcQ',
    mediaType: 'video',
    source: 'youtube',
  });
  assert.equal(yt.kind, 'youtube');
  assert.equal(yt.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');
  assert.equal(yt.autoThumbUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  const driveVid = parseVideoPlayback({
    url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view',
    mediaType: 'video',
    source: 'drive_video',
  });
  assert.equal(driveVid.kind, 'drive');
  assert.equal(
    driveVid.embedUrl,
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview'
  );

  const r2Relay = parseVideoPlayback({
    url: 'r2://videos/DX0001/gioto_2026.mp4',
    mediaType: 'video',
    source: 'r2',
  });
  assert.equal(r2Relay.kind, 'r2_relay');
  assert.equal(r2Relay.badgeLabel, 'Clip R2');

  assert.equal(detectMediaSource('https://youtu.be/dQw4w9WgXcQ', 'video'), 'youtube');
  assert.equal(detectMediaSource('https://media.r2.dev/clip.mp4', 'video'), 'r2');
  assert.equal(formatVideoDuration('185'), '3:05');
  assert.equal(formatVideoDuration('3665'), '1:01:05');
  assert.equal(formatVideoDuration('04:20'), '04:20');

  assert.equal(
    isVideoMedia({ mediaType: 'image', url: 'https://example.com/photo.jpg' }),
    false
  );
  assert.equal(
    canUseAsProfileImage({
      id: 'V1',
      url: 'https://youtu.be/dQw4w9WgXcQ',
      title: 'Clip',
      mediaType: 'video',
      order: 1,
      taggedMemberIds: [],
      visibility: 'public',
    }),
    false
  );
});

test('Face-tag pin parsing clamps coordinates and round-trips cleanly', () => {
  const serialized = serializeFaceTags([
    { id: 'DX-03-001', name: 'Đinh Xuân Minh', x: 120, y: -5 },
    { id: 'DX-04-001', name: 'Đinh Xuân Hùng', x: 52.34, y: 41.78 },
  ]);
  const parsed = parseFaceTags(serialized);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].x, 98);
  assert.equal(parsed[0].y, 2);
  assert.equal(parsed[1].x, 52.3);
  assert.equal(parsed[1].y, 41.8);
  assert.deepEqual(parseFaceTags('invalid-json'), []);
});

test('Chronicle search, Zalo summary, and validation work accurately', () => {
  const hits = searchChronicles(SEED_CHRONICLES, 'thuy to', 'ALL');
  assert.ok(hits.length >= 1, 'accent-insensitive search should match Thủy tổ');

  const zalo = buildChronicleZaloSummary(SEED_CHRONICLES[0]);
  assert.ok(zalo.includes('ĐINH XUÂN TỘC PHẢ'));
  assert.ok(zalo.includes(SEED_CHRONICLES[0].title.toUpperCase()));

  assert.equal(
    validateChronicleInput({ title: 'A', content: 'ngắn', order: 0 }).valid,
    false
  );
  assert.equal(
    validateChronicleInput({
      title: 'Tộc ước dòng họ Đinh Xuân',
      content: 'Nội dung tộc ước đầy đủ từ 10 ký tự trở lên.',
      order: 5,
    }).valid,
    true
  );

  assert.equal(
    validateClanTagInput({ name: 'Chi Tư', color: '#065f46', description: 'OK' }).valid,
    true
  );
  assert.equal(
    validateClanTagInput({ name: '', color: 'red' }).valid,
    false
  );
});

test('7-point Genealogy Health Check returns 7/7 PASS on clean seed archive', () => {
  const lineageMap = computeLineageAndTagsMap(
    SEED_MEMBERS,
    SEED_MARRIAGES,
    SEED_TAGS,
    SEED_TAG_ASSIGNMENTS
  );
  const report = runGenealogyHealthCheck({
    members: SEED_MEMBERS,
    marriages: SEED_MARRIAGES,
    tags: SEED_TAGS,
    tagAssignments: SEED_TAG_ASSIGNMENTS,
    albums: SEED_ALBUMS,
    media: SEED_MEDIA,
    events: SEED_EVENTS,
    chronicles: SEED_CHRONICLES,
    lineageMap,
  });

  assert.equal(report.totalCount, 7);
  assert.equal(report.passCount, 7);
});

test('Backup v4.2 JSON excludes PII by default and round-trips through parseSchemaV42Bundle', () => {
  const safeJson = buildBackupJsonV42({
    members: SEED_MEMBERS,
    marriages: SEED_MARRIAGES,
    tags: SEED_TAGS,
    tagAssignments: SEED_TAG_ASSIGNMENTS,
    albums: SEED_ALBUMS,
    media: SEED_MEDIA,
    events: SEED_EVENTS,
    chronicles: SEED_CHRONICLES,
    privatePiiMap: SEED_PRIVATE_PII,
    includePii: false,
  });

  assert.equal(safeJson.includes('Phường Lộc Vượng'), false);
  const parsed = parseSchemaV42Bundle(safeJson);
  assert.equal(parsed.isMultiSheetBundle, true);
  assert.equal(parsed.members.length, SEED_MEMBERS.length);
  assert.equal(parsed.tags.length, SEED_TAGS.length);
  assert.equal(parsed.chronicles.length, SEED_CHRONICLES.length);

  const piiJson = buildBackupJsonV42({
    members: SEED_MEMBERS,
    marriages: SEED_MARRIAGES,
    tags: SEED_TAGS,
    tagAssignments: SEED_TAG_ASSIGNMENTS,
    albums: SEED_ALBUMS,
    media: SEED_MEDIA,
    events: SEED_EVENTS,
    chronicles: SEED_CHRONICLES,
    privatePiiMap: SEED_PRIVATE_PII,
    includePii: true,
  });
  assert.equal(piiJson.includes('Phường Lộc Vượng'), true);
});
