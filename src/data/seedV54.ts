import type {
  ClanFundTransaction,
  ClanMessage,
  InboxThread,
  ScholarshipAward,
} from '../types/genealogy';

export const SEED_CLAN_MESSAGES: ClanMessage[] = [
  {
    id: 'MSG_SEED_001',
    senderType: 'member',
    senderUid: 'system_seed',
    senderName: 'Ban Quản Trị Tộc Phả',
    senderGeneration: 14,
    senderBranch: 'Họ Đinh Xuân',
    content:
      'Chào mừng bà con, con cháu và quý khách đến với Sổ lưu bút & Phòng giao lưu dòng họ Đinh Xuân. Mọi người có thể để lại lời chúc, chia sẻ kỷ niệm hoặc nhắn riêng cho Ban Quản trị khi cần bổ sung thông tin hồ sơ.',
    status: 'approved',
    isPinned: true,
    createdAt: '2026-01-15T08:00:00.000Z',
    updatedAt: '2026-01-15T08:00:00.000Z',
  },
];

export const SEED_INBOX_THREADS: InboxThread[] = [];

export const SEED_FUND_TRANSACTIONS: ClanFundTransaction[] = [
  {
    id: 'QUY_2026_001',
    type: 'income',
    category: 'cong_duc',
    amount: 15000000,
    date: '2026-02-10',
    title: 'Đóng góp công đức đầu xuân Bính Ngọ 2026',
    contributorName: 'Con cháu các chi họ Đinh Xuân',
    note: 'Tổng hợp tiền công đức lễ tế xuân tại nhà thờ họ.',
    visibility: 'public',
  },
  {
    id: 'QUY_2026_002',
    type: 'income',
    category: 'khuyen_hoc',
    amount: 8000000,
    date: '2026-05-20',
    title: 'Ủng hộ Quỹ Khuyến học năm học 2025–2026',
    contributorName: 'Hội đồng Gia tộc & Mạnh thường quân',
    note: 'Dành trao thưởng các cháu đạt thành tích xuất sắc và đỗ đại học.',
    visibility: 'public',
  },
  {
    id: 'QUY_2026_003',
    type: 'expense',
    category: 'tu_bo',
    amount: 4500000,
    date: '2026-03-18',
    title: 'Tu bổ khuôn viên & dọn cỏ khu mộ tổ dịp Thanh Minh',
    contributorName: 'Ban Khánh tiết',
    note: 'Chi mua vật tư, sơn sửa bia đá và hương hoa lễ tảo mộ.',
    visibility: 'public',
  },
  {
    id: 'QUY_2026_004',
    type: 'expense',
    category: 'khuyen_hoc',
    amount: 3500000,
    date: '2026-07-12',
    title: 'Trao thưởng Khuyến học đợt 1 năm 2026',
    contributorName: 'Ban Khuyến học dòng họ',
    note: 'Khen thưởng các cháu đạt giải cấp tỉnh, cấp huyện và đỗ đại học.',
    visibility: 'public',
  },
];

export const SEED_SCHOLARSHIP_AWARDS: ScholarshipAward[] = [
  {
    id: 'KH_2026_001',
    studentName: 'Cháu Đinh Xuân Minh Khôi',
    year: 2026,
    level: 'dai_hoc',
    achievement: 'Đỗ Đại học Bách khoa TP.HCM — Ngành Kỹ thuật Máy tính',
    rewardAmount: 2000000,
    school: 'ĐH Bách khoa — ĐHQG TP.HCM',
    note: 'Tuyên dương tại lễ Giỗ tổ thường niên.',
    visibility: 'public',
  },
  {
    id: 'KH_2026_002',
    studentName: 'Cháu Đinh Thị Bảo Ngọc',
    year: 2026,
    level: 'cap_tinh',
    achievement: 'Giải Nhì Học sinh Giỏi môn Ngữ văn cấp Tỉnh',
    rewardAmount: 1500000,
    school: 'THPT Chuyên',
    note: 'Học sinh tiêu biểu năm học 2025–2026.',
    visibility: 'public',
  },
];
