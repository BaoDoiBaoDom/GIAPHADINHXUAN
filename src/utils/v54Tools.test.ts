import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  ChronicleChapter,
  ClanEvent,
  ClanFundTransaction,
  Member,
  ScholarshipAward,
} from '../types/genealogy';
import {
  DEFAULT_COMMUNITY_SETTINGS,
  type UserPresenceRecord,
  aggregateClanGeography,
  buildGoogleMapsSearchUrl,
  buildZaloShareText,
  escapeHtml,
  evaluatePresenceRecord,
  formatVnd,
  matchVietnamRegion,
  parseCommunitySettings,
  parseVietnameseGenealogyText,
  resolveContactPresence,
  sanitizeMessageText,
  serializeCommunitySettings,
  stripVietnameseDiacritics,
  summarizeClanFunds,
} from './v54Tools';
import { buildGenealogyBookHtml } from './pdfBookBuilder';
import { validateMarriageYears } from './relationshipEngine';
import { parsePlausibleMarriageYear } from './importer';
import { runGenealogyHealthCheck } from './phase3Tools';

const SAMPLE_MEMBERS: Member[] = [
  {
    id: 'DX-01-001',
    fullName: 'Đinh Xuân Khởi Tổ',
    gender: 'male',
    generation: 1,
    branch: 'Chi 1',
    birthYear: 1850,
    deathYear: 1920,
    lunarMemorialDate: '15/03',
    isLiving: false,
    spouseIds: [],
    burialPlace: 'Nghĩa trang nhân dân Hải Hậu, Nam Định',
    hometown: 'Hải Hậu, Nam Định',
    province: 'Nam Định',
    visibility: 'public',
  },
  {
    id: 'DX-02-001',
    fullName: 'Đinh Xuân Bình',
    gender: 'male',
    generation: 2,
    branch: 'Chi 1',
    birthYear: 1955,
    isLiving: true,
    fatherId: 'DX-01-001',
    spouseIds: [],
    province: 'TP. Vũng Tàu, Bà Rịa - Vũng Tàu',
    visibility: 'public',
  },
  {
    id: 'DX-02-002',
    fullName: 'Đinh Thị Hạnh',
    gender: 'female',
    generation: 2,
    branch: 'Chi 1',
    birthYear: 1962,
    isLiving: true,
    fatherId: 'DX-01-001',
    spouseIds: [],
    province: 'Quận Bình Thạnh, TP. Hồ Chí Minh',
    visibility: 'public',
  },
  {
    id: 'DX-03-001',
    fullName: 'Đinh Xuân Hải Ngoại',
    gender: 'male',
    generation: 3,
    branch: 'Chi 1',
    birthYear: 1990,
    isLiving: true,
    fatherId: 'DX-02-001',
    spouseIds: [],
    province: 'California, Hoa Kỳ',
    visibility: 'public',
  },
];

test('v5.4 Geography: strips Vietnamese diacritics, matches provinces & aggregates living/burial counts', () => {
  assert.equal(
    stripVietnameseDiacritics('Đinh Xuân — Bà Rịa - Vũng Tàu'),
    'dinh xuan — ba ria - vung tau'
  );
  assert.equal(matchVietnamRegion('Xã Hải Bắc, Hải Hậu, Nam Định')?.key, 'nam_dinh');
  assert.equal(matchVietnamRegion('Phường 7, TP. Vũng Tàu')?.key, 'ba_ria_vung_tau');
  assert.equal(matchVietnamRegion('Quận 1, Sài Gòn')?.key, 'tp_hcm');
  assert.equal(matchVietnamRegion('California, USA')?.key, 'nuoc_ngoai');
  assert.equal(matchVietnamRegion(''), null);

  const geo = aggregateClanGeography(SAMPLE_MEMBERS);
  const totalLivingMapped = geo.regions.reduce((s, r) => s + r.livingMembers.length, 0);
  const totalBurialMapped = geo.regions.reduce((s, r) => s + r.burialMembers.length, 0);
  assert.equal(totalLivingMapped, 3);
  assert.equal(totalBurialMapped, 1);
  assert.equal(geo.burialSites.length, 1);
  assert.equal(geo.burialSites[0].members.length, 1);
  assert.equal(
    geo.regions.some((r) => r.point.key === 'ba_ria_vung_tau' && r.livingMembers.length === 1),
    true
  );
  assert.equal(
    geo.regions.some((r) => r.point.key === 'nam_dinh' && r.burialMembers.length === 1),
    true
  );
  assert.equal(
    geo.regions.some((r) => r.point.key === 'nuoc_ngoai' && r.livingMembers.length === 1),
    true
  );

  const mapsUrl = buildGoogleMapsSearchUrl('Nhà thờ họ Đinh Xuân, Hải Hậu, Nam Định');
  assert.match(mapsUrl, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
});

test('v5.4 Funds: summarizes income, expense, balance, category totals & formats VND', () => {
  const txs: ClanFundTransaction[] = [
    {
      id: 'TX1',
      type: 'income',
      category: 'cong_duc',
      amount: 10_000_000,
      date: '2026-01-10',
      title: 'Công đức đầu năm',
      visibility: 'public',
    },
    {
      id: 'TX2',
      type: 'income',
      category: 'khuyen_hoc',
      amount: 5_000_000,
      date: '2026-05-01',
      title: 'Quỹ khuyến học',
      visibility: 'public',
    },
    {
      id: 'TX3',
      type: 'expense',
      category: 'tu_bo',
      amount: 3_500_000,
      date: '2026-03-15',
      title: 'Sơn sửa nhà thờ',
      visibility: 'public',
    },
  ];
  const awards: ScholarshipAward[] = [
    {
      id: 'AW1',
      studentName: 'Đinh Xuân Khôi',
      year: 2026,
      level: 'dai_hoc',
      achievement: 'Đỗ ĐH Bách khoa',
      rewardAmount: 2_000_000,
      visibility: 'public',
    },
  ];

  const summary = summarizeClanFunds(txs, awards);
  assert.equal(summary.totalIncome, 15_000_000);
  assert.equal(summary.totalExpense, 3_500_000);
  assert.equal(summary.balance, 11_500_000);
  assert.equal(summary.scholarshipTotal, 2_000_000);
  assert.equal(summary.byCategory.cong_duc.income, 10_000_000);
  assert.equal(summary.byCategory.tu_bo.expense, 3_500_000);
  assert.equal(summary.years[0], 2026);
  assert.match(formatVnd(11_500_000), /11[.,]500[.,]000\s*₫/);
});

test('v5.4 Zalo Share Text & Message Sanitizer', () => {
  const text = buildZaloShareText({
    kind: 'gio_to',
    clanName: 'Dòng họ Đinh Xuân',
    headline: 'Lễ Giỗ Tổ Thường Niên',
    honoreeName: 'Tổ tiên dòng họ Đinh Xuân',
    subTitle: 'Con cháu tề tựu dâng hương tri ân nguồn cội',
    dateLunar: '15/03 Âm lịch',
    timeLabel: '08:30 sáng',
    location: 'Nhà thờ họ Đinh Xuân, Nam Định',
    hostSignature: 'Hội đồng Gia tộc',
    qrTargetUrl: 'https://dinhxuantocpha.pages.dev/',
  });

  assert.match(text, /Lễ Giỗ Tổ Thường Niên/);
  assert.match(text, /15\/03 Âm lịch/);
  assert.match(text, /https:\/\/dinhxuantocpha\.pages\.dev\//);

  const sanitized = sanitizeMessageText('  Xin chào\u0007  \n\n\nbà con   ', 50);
  assert.equal(sanitized, 'Xin chào\nbà con');
  assert.equal(
    escapeHtml('<script>alert("x")</script>'),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'
  );
});

test('v5.4 Offline Vietnamese Genealogy Text Parser extracts generations, dates, gender & TSV rows', () => {
  const rawText = `
Đời 14:
1. Cụ Đinh Xuân An (1920 - 1998, giỗ 12/04 ÂL), an táng tại Nam Định
2. Bà Nguyễn Thị Bích (1925 - 2005)
Đời 15:
- Đinh Xuân Cường, sinh 1955, con ông Đinh Xuân An, hiện ở Vũng Tàu
Đinh Thị Dung\tNữ\t1960\t\tĐinh Xuân An\tTP.HCM
  `;

  const parsed = parseVietnameseGenealogyText(rawText);
  assert.equal(parsed.length, 4);

  assert.equal(parsed[0].fullName, 'Đinh Xuân An');
  assert.equal(parsed[0].generation, 14);
  assert.equal(parsed[0].birthYear, 1920);
  assert.equal(parsed[0].deathYear, 1998);
  assert.equal(parsed[0].lunarMemorialDate, '12/04');
  assert.equal(parsed[0].isLiving, false);

  assert.equal(parsed[1].fullName, 'Nguyễn Thị Bích');
  assert.equal(parsed[1].gender, 'female');
  assert.equal(parsed[1].generation, 14);

  assert.equal(parsed[2].fullName, 'Đinh Xuân Cường');
  assert.equal(parsed[2].generation, 15);
  assert.equal(parsed[2].birthYear, 1955);
  assert.equal(parsed[2].fatherName, 'Đinh Xuân An');
  assert.equal(parsed[2].isLiving, true);

  assert.equal(parsed[3].fullName, 'Đinh Thị Dung');
  assert.equal(parsed[3].gender, 'female');
  assert.equal(parsed[3].birthYear, 1960);
  assert.equal(parsed[3].fatherName, 'Đinh Xuân An');
});

test('v5.4 A4 PDF Book Builder generates safe escaped HTML with requested sections', () => {
  const chronicles: ChronicleChapter[] = [
    {
      id: 'CH1',
      order: 1,
      title: 'Lời Tựa <script>bad()</script>',
      summary: 'Cây có gốc nước có nguồn',
      content: 'Đoạn một sử tộc.\n\nĐoạn hai sử tộc.',
      visibility: 'public',
    },
  ];
  const events: ClanEvent[] = [
    {
      id: 'EV1',
      title: 'Giỗ tổ đầu xuân',
      category: 'CLAN_MEMORIAL',
      calendarType: 'lunar',
      lunarDate: '15/01',
      month: 1,
      day: 15,
      location: 'Nhà thờ họ',
      visibility: 'public',
    },
  ];
  const awards: ScholarshipAward[] = [
    {
      id: 'AW1',
      studentName: 'Đinh Xuân Khôi',
      year: 2026,
      level: 'dai_hoc',
      achievement: 'Đỗ ĐH Bách khoa',
      rewardAmount: 2_000_000,
      visibility: 'public',
    },
  ];

  const html = buildGenealogyBookHtml({
    members: SAMPLE_MEMBERS,
    chronicles,
    events,
    awards,
    options: {
      bookTitle: 'Đinh Xuân Tộc Phả',
      subtitle: 'Ấn bản lưu trữ toàn họ',
      motto: 'Cây có gốc, nước có nguồn',
      compilerCredit: 'Ban Biên soạn Gia phả',
      editionLabel: 'Ấn bản kiểm thử A4',
      includeChronicles: true,
      includeGenerationStats: true,
      includeMemberDirectory: true,
      includeEventsAndBurials: true,
      includeScholarships: true,
      branchFilter: 'all',
      maxGeneration: 'all',
    },
  });

  assert.match(html, /<!DOCTYPE html>/);
  assert.match(html, /Đinh Xuân Tộc Phả/);
  assert.match(html, /Đinh Xuân Khởi Tổ/);
  assert.match(html, /Đinh Xuân Khôi/);
  assert.match(html, /Ấn bản kiểm thử A4/);
  assert.equal(html.includes('<script>bad()</script>'), false);
  assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
});

test('v5.4 CommunityInboxSettings parses JSON, clamps numeric limits, and respects legacy flags', () => {
  const defaults = parseCommunitySettings(undefined, undefined, undefined);
  assert.deepEqual(defaults, DEFAULT_COMMUNITY_SETTINGS);
  assert.equal(defaults.guestAutoApprove, false);

  const legacyAuto = parseCommunitySettings(undefined, 'false', 'true');
  assert.equal(legacyAuto.allowGuestChat, false);
  assert.equal(legacyAuto.guestAutoApprove, true);

  const serialized = serializeCommunitySettings({
    ...DEFAULT_COMMUNITY_SETTINGS,
    guestAutoApprove: true,
    allowGuestPrivateInbox: false,
    guestCooldownSeconds: 999,
    maxMessageLength: 50,
    groupRoomName: '  Phòng Trà Đinh Xuân  ',
    compactBubbles: true,
  });
  const parsed = parseCommunitySettings(serialized);
  assert.equal(parsed.guestAutoApprove, true);
  assert.equal(parsed.allowGuestPrivateInbox, false);
  assert.equal(parsed.guestCooldownSeconds, 300); // clamped max
  assert.equal(parsed.maxMessageLength, 150); // clamped min
  assert.equal(parsed.groupRoomName, 'Phòng Trà Đinh Xuân');
  assert.equal(parsed.compactBubbles, true);
});

test('Presence: evaluates 3-tier online/recent/offline and resolves merged UIDs/memberIds', () => {
  const now = Date.parse('2026-12-26T12:00:00.000Z');
  const onlineRec: UserPresenceRecord = {
    uid: 'uid-google-1',
    memberId: 'DX-14-001',
    status: 'online',
    lastSeenAt: '2026-12-26T11:57:00.000Z', // 3 mins ago
  };
  const recentRec: UserPresenceRecord = {
    uid: 'uid-phone-1',
    memberId: 'DX-14-001',
    status: 'offline',
    lastSeenAt: '2026-12-26T11:45:00.000Z', // 15 mins ago
  };
  const oldRec: UserPresenceRecord = {
    uid: 'uid-old',
    status: 'online',
    lastSeenAt: '2026-12-26T09:00:00.000Z', // 3 hours ago -> stale online becomes offline
  };

  assert.equal(evaluatePresenceRecord(onlineRec, now).tier, 'online');
  assert.equal(evaluatePresenceRecord(onlineRec, now).label, 'Đang online');

  const recentEval = evaluatePresenceRecord(recentRec, now);
  assert.equal(recentEval.tier, 'recent');
  assert.match(recentEval.label, /Mới offline · 15 phút trước/);

  const oldEval = evaluatePresenceRecord(oldRec, now);
  assert.equal(oldEval.tier, 'offline');
  assert.match(oldEval.label, /Offline · 3 giờ trước/);

  // Merged account matching: phone UID target picks fresher Google UID presence via linkedUids/memberId
  const merged = resolveContactPresence(
    [recentRec, onlineRec],
    { uid: 'uid-phone-1', linkedUids: ['uid-google-1'], memberId: 'DX-14-001' },
    now
  );
  assert.equal(merged.tier, 'online');
  assert.equal(resolveContactPresence([], { uid: 'missing' }, now).tier, 'offline');
});

test('Marriage year safeguards: rejects 2100/future years, parses dates & Excel serials, flags in Health Check', () => {
  assert.equal(validateMarriageYears(2010, undefined, 2026), null);
  assert.equal(validateMarriageYears(2010, 2020, 2026), null);
  assert.match(validateMarriageYears(2100, undefined, 2026) ?? '', /2100/);
  assert.match(validateMarriageYears(1650, undefined, 2026) ?? '', /1650/);
  assert.match(validateMarriageYears(2015, 2010, 2026) ?? '', /nhỏ hơn/);

  // Importer smart parsing
  assert.equal(parsePlausibleMarriageYear('2012', 2026), 2012);
  assert.equal(parsePlausibleMarriageYear('15/08/2015', 2026), 2015);
  assert.equal(parsePlausibleMarriageYear('2018-05-12', 2026), 2018);
  assert.equal(parsePlausibleMarriageYear(43232, 2026), 2018); // Excel serial date (2018-05-12)
  assert.equal(parsePlausibleMarriageYear(2100, 2026), undefined);
  assert.equal(parsePlausibleMarriageYear('20100', 2026), undefined);

  // Health Check flags existing abnormal marriageYear: 2100
  const health = runGenealogyHealthCheck({
    members: SAMPLE_MEMBERS,
    marriages: [
      {
        id: 'MAR-BAD',
        husbandId: 'DX-02-001',
        wifeId: 'DX-02-002',
        status: 'married',
        marriageYear: 2100,
        order: 1,
        visibility: 'public',
      },
    ],
    tags: [],
    tagAssignments: [],
    albums: [],
    media: [],
    events: [],
    chronicles: [],
    lineageMap: {},
  });
  const marriageCheck = health.checks.find((it) => it.id === 3);
  assert.ok(marriageCheck);
  assert.equal(marriageCheck.status, 'WARN');
  assert.match(marriageCheck.detail, /năm cưới\/ly hôn bất thường/i);
});


