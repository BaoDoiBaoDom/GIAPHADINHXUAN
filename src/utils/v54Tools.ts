import type {
  ClanFundCategory,
  ClanFundTransaction,
  Member,
  OcrMemberCandidate,
  ScholarshipAward,
} from '../types/genealogy';

export interface VietnamRegionPoint {
  key: string;
  label: string;
  region: 'bac' | 'trung' | 'nam' | 'nuoc_ngoai';
  /** Normalized SVG coordinates on 420x680 Vietnam map canvas */
  x: number;
  y: number;
  aliases: string[];
}

export const VIETNAM_MAP_REGIONS: VietnamRegionPoint[] = [
  { key: 'ha_noi', label: 'Hà Nội', region: 'bac', x: 188, y: 122, aliases: ['ha noi', 'hanoi', 'hn', 'son tay', 'ha tay'] },
  { key: 'hai_phong', label: 'Hải Phòng', region: 'bac', x: 226, y: 132, aliases: ['hai phong', 'haiphong'] },
  { key: 'quang_ninh', label: 'Quảng Ninh', region: 'bac', x: 252, y: 118, aliases: ['quang ninh', 'ha long'] },
  { key: 'thai_binh', label: 'Thái Bình', region: 'bac', x: 220, y: 150, aliases: ['thai binh'] },
  { key: 'nam_dinh', label: 'Nam Định', region: 'bac', x: 208, y: 158, aliases: ['nam dinh', 'hai hau', 'giao thuy', 'xuan truong'] },
  { key: 'ninh_binh', label: 'Ninh Bình', region: 'bac', x: 196, y: 164, aliases: ['ninh binh'] },
  { key: 'bac_ninh', label: 'Bắc Ninh / Bắc Giang', region: 'bac', x: 208, y: 114, aliases: ['bac ninh', 'bac giang', 'thai nguyen', 'vinh phuc', 'phu tho'] },
  { key: 'thanh_hoa', label: 'Thanh Hóa', region: 'trung', x: 186, y: 192, aliases: ['thanh hoa'] },
  { key: 'nghe_an', label: 'Nghệ An', region: 'trung', x: 184, y: 232, aliases: ['nghe an', 'vinh', 'nam dan', 'do luong', 'dien chau', 'quynh luu'] },
  { key: 'ha_tinh', label: 'Hà Tĩnh', region: 'trung', x: 206, y: 266, aliases: ['ha tinh', 'huong son', 'duc tho', 'can loc', 'ky anh'] },
  { key: 'quang_binh', label: 'Quảng Bình', region: 'trung', x: 226, y: 298, aliases: ['quang binh', 'dong hoi'] },
  { key: 'quang_tri', label: 'Quảng Trị', region: 'trung', x: 244, y: 326, aliases: ['quang tri', 'dong ha'] },
  { key: 'hue', label: 'Thừa Thiên Huế', region: 'trung', x: 260, y: 348, aliases: ['hue', 'thua thien hue'] },
  { key: 'da_nang', label: 'Đà Nẵng', region: 'trung', x: 274, y: 368, aliases: ['da nang', 'danang'] },
  { key: 'quang_nam', label: 'Quảng Nam / Quảng Ngãi', region: 'trung', x: 286, y: 394, aliases: ['quang nam', 'quang ngai', 'hoi an', 'tam ky'] },
  { key: 'binh_dinh', label: 'Bình Định / Phú Yên', region: 'trung', x: 300, y: 444, aliases: ['binh dinh', 'quy nhon', 'phu yen', 'tuy hoa'] },
  { key: 'khanh_hoa', label: 'Khánh Hòa', region: 'trung', x: 296, y: 486, aliases: ['khanh hoa', 'nha trang', 'cam ranh'] },
  { key: 'tay_nguyen', label: 'Tây Nguyên (Đắk Lắk · Lâm Đồng)', region: 'trung', x: 264, y: 492, aliases: ['dak lak', 'daklak', 'lam dong', 'da lat', 'gia lai', 'kon tum', 'dak nong', 'buon ma thuot'] },
  { key: 'binh_thuan', label: 'Bình Thuận / Ninh Thuận', region: 'nam', x: 280, y: 526, aliases: ['binh thuan', 'phan thiet', 'ninh thuan', 'phan rang'] },
  { key: 'dong_nai', label: 'Đồng Nai', region: 'nam', x: 242, y: 542, aliases: ['dong nai', 'bien hoa', 'long khanh', 'long thanh', 'xuan loc'] },
  { key: 'ba_ria_vung_tau', label: 'Bà Rịa – Vũng Tàu', region: 'nam', x: 256, y: 568, aliases: ['ba ria', 'vung tau', 'brvt', 'br-vt', 'long dien', 'dat do', 'chau duc', 'xuyen moc', 'phu my'] },
  { key: 'binh_duong', label: 'Bình Dương / Bình Phước', region: 'nam', x: 224, y: 530, aliases: ['binh duong', 'thu dau mot', 'binh phuoc', 'tay ninh'] },
  { key: 'tp_hcm', label: 'TP. Hồ Chí Minh', region: 'nam', x: 222, y: 556, aliases: ['ho chi minh', 'tp hcm', 'tphcm', 'tp.hcm', 'sai gon', 'saigon', 'hcm', 'thu duc'] },
  { key: 'mien_tay', label: 'ĐBSCL (Cần Thơ · Long An · Miền Tây)', region: 'nam', x: 192, y: 592, aliases: ['can tho', 'long an', 'tien giang', 'ben tre', 'vinh long', 'dong thap', 'an giang', 'kien giang', 'ca mau', 'soc trang', 'tra vinh', 'bac lieu', 'hau giang', 'phu quoc'] },
  { key: 'nuoc_ngoai', label: 'Hải ngoại', region: 'nuoc_ngoai', x: 356, y: 180, aliases: ['hoa ky', 'california', 'texas', 'usa', 'us', 'my', 'uc', 'australia', 'duc', 'phap', 'nhat', 'han quoc', 'canada', 'anh', 'singapore', 'nuoc ngoai', 'hai ngoai', 'dai loan', 'chau au'] },
];

export function stripVietnameseDiacritics(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function matchVietnamRegion(locationText?: string): VietnamRegionPoint | null {
  const norm = stripVietnameseDiacritics(locationText ?? '');
  if (!norm) return null;
  for (const pt of VIETNAM_MAP_REGIONS) {
    if (pt.aliases.some((alias) => norm.includes(alias))) {
      return pt;
    }
  }
  return null;
}

export interface MapRegionSummary {
  point: VietnamRegionPoint;
  livingMembers: Member[];
  burialMembers: Member[];
  hometownMembers: Member[];
  totalCount: number;
}

export function aggregateClanGeography(members: Member[]): {
  regions: MapRegionSummary[];
  burialSites: Array<{
    place: string;
    regionLabel: string;
    members: Member[];
    mapsUrl: string;
  }>;
  unmappedLivingCount: number;
  unmappedBurialCount: number;
} {
  const active = members.filter((m) => !m.isDeleted);
  const byKey = new Map<string, MapRegionSummary>();

  const ensureRegion = (pt: VietnamRegionPoint): MapRegionSummary => {
    const existing = byKey.get(pt.key);
    if (existing) return existing;
    const created: MapRegionSummary = {
      point: pt,
      livingMembers: [],
      burialMembers: [],
      hometownMembers: [],
      totalCount: 0,
    };
    byKey.set(pt.key, created);
    return created;
  };

  let unmappedLivingCount = 0;
  let unmappedBurialCount = 0;
  const burialMap = new Map<string, { place: string; regionLabel: string; members: Member[] }>();

  for (const m of active) {
    if (m.isLiving) {
      const pt =
        matchVietnamRegion(m.province) ??
        matchVietnamRegion(m.birthPlace) ??
        matchVietnamRegion(m.hometown);
      if (pt) {
        const bucket = ensureRegion(pt);
        bucket.livingMembers.push(m);
        bucket.totalCount++;
      } else {
        unmappedLivingCount++;
      }
    } else {
      const burialText = (m.burialPlace ?? '').trim();
      const pt =
        matchVietnamRegion(burialText) ??
        matchVietnamRegion(m.province) ??
        matchVietnamRegion(m.hometown);
      if (pt) {
        const bucket = ensureRegion(pt);
        bucket.burialMembers.push(m);
        bucket.totalCount++;
      } else if (burialText) {
        unmappedBurialCount++;
      }

      if (burialText) {
        const key = stripVietnameseDiacritics(burialText);
        const entry = burialMap.get(key);
        if (entry) {
          entry.members.push(m);
        } else {
          burialMap.set(key, {
            place: burialText,
            regionLabel: pt?.label ?? (m.province || 'Chưa phân tỉnh'),
            members: [m],
          });
        }
      }
    }

    const homePt = matchVietnamRegion(m.hometown);
    if (homePt) {
      const bucket = ensureRegion(homePt);
      bucket.hometownMembers.push(m);
    }
  }

  const regions = Array.from(byKey.values()).sort((a, b) => b.totalCount - a.totalCount);
  const burialSites = Array.from(burialMap.values())
    .sort((a, b) => b.members.length - a.members.length || a.place.localeCompare(b.place, 'vi'))
    .map((site) => ({
      ...site,
      mapsUrl: buildGoogleMapsSearchUrl(site.place),
    }));

  return { regions, burialSites, unmappedLivingCount, unmappedBurialCount };
}

export function buildGoogleMapsSearchUrl(queryText: string): string {
  const clean = (queryText || '').trim();
  if (!clean) return 'https://www.google.com/maps';
  const directUrlMatch = clean.match(/https?:\/\/\S+/i);
  if (directUrlMatch) {
    return directUrlMatch[0].replace(/[),.;]+$/, '');
  }
  const gpsMatch = clean.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
  if (gpsMatch) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${gpsMatch[1]},${gpsMatch[2]}`)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean)}`;
}

export interface FundSummary {
  totalIncome: number;
  totalExpense: number;
  balance: number;
  scholarshipTotal: number;
  byCategory: Record<ClanFundCategory, { income: number; expense: number }>;
  years: number[];
}

export const FUND_CATEGORY_LABELS: Record<ClanFundCategory, string> = {
  cong_duc: 'Công đức & Đóng góp',
  khuyen_hoc: 'Quỹ Khuyến học',
  tu_bo: 'Tu bổ Từ đường & Mộ phần',
  gio_to: 'Tổ chức Giỗ tổ & Lễ hội',
  khac: 'Khoản mục khác',
};

export const SCHOLARSHIP_LEVEL_LABELS: Record<ScholarshipAward['level'], string> = {
  quoc_gia: 'Giải Quốc gia / Quốc tế',
  cap_tinh: 'Học sinh Giỏi cấp Tỉnh / TP',
  dai_hoc: 'Đỗ Đại học / Cao học',
  cap_huyen: 'Giải cấp Quận / Huyện',
  hoc_sinh_gioi: 'Học sinh Giỏi / Xuất sắc',
  khac: 'Khen thưởng đặc biệt',
};

export function summarizeClanFunds(
  transactions: ClanFundTransaction[],
  awards: ScholarshipAward[],
  yearFilter: number | 'all' = 'all'
): FundSummary {
  const yearSet = new Set<number>();
  for (const tx of transactions) {
    const y = Number((tx.date || '').slice(0, 4));
    if (Number.isFinite(y) && y >= 1900 && y <= 2200) yearSet.add(y);
  }
  for (const a of awards) {
    if (a.year >= 1900 && a.year <= 2200) yearSet.add(a.year);
  }

  const filteredTx =
    yearFilter === 'all'
      ? transactions
      : transactions.filter((t) => Number((t.date || '').slice(0, 4)) === yearFilter);

  const filteredAwards =
    yearFilter === 'all' ? awards : awards.filter((a) => a.year === yearFilter);

  const byCategory: Record<ClanFundCategory, { income: number; expense: number }> = {
    cong_duc: { income: 0, expense: 0 },
    khuyen_hoc: { income: 0, expense: 0 },
    tu_bo: { income: 0, expense: 0 },
    gio_to: { income: 0, expense: 0 },
    khac: { income: 0, expense: 0 },
  };

  let totalIncome = 0;
  let totalExpense = 0;

  for (const tx of filteredTx) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    const cat = byCategory[tx.category] ? tx.category : 'khac';
    if (tx.type === 'income') {
      totalIncome += amt;
      byCategory[cat].income += amt;
    } else {
      totalExpense += amt;
      byCategory[cat].expense += amt;
    }
  }

  const scholarshipTotal = filteredAwards.reduce(
    (sum, a) => sum + Math.max(0, Number(a.rewardAmount) || 0),
    0
  );

  return {
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
    scholarshipTotal,
    byCategory,
    years: Array.from(yearSet).sort((a, b) => b - a),
  };
}

export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('vi-VN')} ₫`;
}

export interface ZaloInvitationPayload {
  kind: 'gio_to' | 'mung_tho' | 'hop_ho';
  clanName: string;
  headline: string;
  honoreeName: string;
  subTitle: string;
  dateLunar?: string;
  dateSolar?: string;
  timeLabel?: string;
  location: string;
  hostSignature: string;
  note?: string;
  qrTargetUrl: string;
}

export function buildZaloShareText(p: ZaloInvitationPayload): string {
  const lines: string[] = [];
  const headerTag =
    p.kind === 'mung_tho'
      ? 'THIỆP MỪNG THỌ'
      : p.kind === 'gio_to'
      ? 'THƯ MỜI LỄ GIỖ TỔ'
      : 'THÔNG BÁO HỌP HỌ';

  lines.push(`【${headerTag} — ${p.clanName.toUpperCase()}】`);
  lines.push(p.headline.trim());
  if (p.honoreeName.trim()) {
    lines.push(`• Kính lễ / Chúc mừng: ${p.honoreeName.trim()}`);
  }
  if (p.subTitle.trim()) {
    lines.push(`• ${p.subTitle.trim()}`);
  }
  if (p.dateLunar?.trim() || p.dateSolar?.trim()) {
    const parts = [
      p.timeLabel?.trim(),
      p.dateSolar?.trim() ? `Dương lịch: ${p.dateSolar.trim()}` : '',
      p.dateLunar?.trim() ? `Âm lịch: ${p.dateLunar.trim()}` : '',
    ].filter(Boolean);
    lines.push(`• Thời gian: ${parts.join(' · ')}`);
  }
  if (p.location.trim()) {
    lines.push(`• Địa điểm: ${p.location.trim()}`);
  }
  if (p.note?.trim()) {
    lines.push(`• Ghi chú: ${p.note.trim()}`);
  }
  if (p.qrTargetUrl.trim()) {
    lines.push(`• Xem chi tiết & chỉ đường: ${p.qrTargetUrl.trim()}`);
  }
  lines.push(`Trân trọng kính mời! — ${p.hostSignature.trim() || 'Ban Quản trị dòng họ'}`);
  return lines.join('\n');
}

/**
 * Pure client-side Vietnamese genealogy text/table parser (works offline & on static hosts,
 * and complements the server-side Gemini Vision OCR route).
 * Understands bulleted lists, tab-separated/comma-separated rows, or free-form lines like:
 * "Đời 14 - Đinh Xuân Hùng (Nam, sn 1962, con ông Đinh Xuân Hòa, quê Bà Rịa)"
 */
export function parseVietnameseGenealogyText(rawText: string): OcrMemberCandidate[] {
  const lines = (rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2 && !/^[-_=•*]+$/.test(l));

  const results: OcrMemberCandidate[] = [];
  let currentGeneration = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check if the line is purely a generation header like "Đời thứ 12:" or "THẾ HỆ 13"
    const genHeaderOnly = line.match(/^(?:đời|doi|thế hệ|the he)\s*(?:thứ|thu)?\s*(\d{1,2})\s*[:\-–.]*$/i);
    if (genHeaderOnly) {
      currentGeneration = Math.min(30, Math.max(1, Number(genHeaderOnly[1])));
      continue;
    }

    // Handle TSV / CSV / Pipe separated rows
    if (line.includes('\t') || line.includes('|')) {
      const sep = line.includes('\t') ? '\t' : '|';
      const cols = line.split(sep).map((c) => c.trim());
      // Skip header row
      if (
        i === 0 &&
        cols.some((c) => /họ\s*tên|ho\s*ten|fullname|năm\s*sinh/i.test(c))
      ) {
        continue;
      }
      const nameCol = cols[0]?.replace(/^\d+[.)]\s*/, '').trim();
      if (!nameCol || nameCol.length < 2) continue;

      const joinedRest = cols.slice(1).join(' ');
      const parsed = extractFieldsFromLine(nameCol, joinedRest, currentGeneration, i);
      if (!parsed.fatherName && cols[4] && !/^\d+$/.test(cols[4])) {
        parsed.fatherName = cols[4];
      }
      if (!parsed.hometown && cols[5]) {
        parsed.hometown = cols[5];
      }
      results.push(parsed);
      continue;
    }

    // Free-form bullet / numbered line
    const cleaned = line.replace(/^[-•*+]\s*/, '').replace(/^\d+[.)]\s*/, '').trim();
    const inlineGenMatch = cleaned.match(/(?:đời|doi)\s*(?:thứ|thu)?\s*(\d{1,2})/i);
    if (inlineGenMatch) {
      currentGeneration = Math.min(30, Math.max(1, Number(inlineGenMatch[1])));
    }

    const withoutGen = cleaned
      .replace(/^(?:đời|doi)\s*(?:thứ|thu)?\s*\d{1,2}\s*[:\-–,.]?\s*/i, '')
      .trim();
    if (!withoutGen) continue;

    // Split name before first parenthesis, comma, dash, or keyword
    const nameMatch = withoutGen.match(/^([^(\-,;:]+)/);
    const rawName = (nameMatch?.[1] ?? withoutGen)
      .replace(/^(?:ông|ong|bà|ba|cụ|cu|chú|chu|bác|bac|anh|chị|chi)\s+/i, '')
      .trim();

    if (rawName.length < 2) continue;
    const rest = withoutGen.slice(nameMatch?.[0]?.length ?? 0);
    results.push(extractFieldsFromLine(rawName, `${cleaned} ${rest}`, currentGeneration, i));
  }

  return results;
}

function extractFieldsFromLine(
  fullName: string,
  context: string,
  defaultGen: number,
  index: number
): OcrMemberCandidate {
  const lower = stripVietnameseDiacritics(context);
  const nameLower = stripVietnameseDiacritics(fullName);

  const genMatch = context.match(/(?:đời|doi)\s*(?:thứ|thu)?\s*(\d{1,2})/i);
  const generation = genMatch
    ? Math.min(30, Math.max(1, Number(genMatch[1])))
    : defaultGen;

  let gender: 'male' | 'female' = 'male';
  if (
    /\b(nu|gai|ba|co|di|chi|vo)\b/.test(lower) ||
    /\bthi\b/.test(nameLower)
  ) {
    gender = 'female';
  }
  if (/\b(nam|trai|ong|chong)\b/.test(lower)) {
    gender = 'male';
  }

  let birthYear: number | undefined;
  let deathYear: number | undefined;

  const spanMatch = context.match(/\b((?:1[4-9]|20)\d{2})\s*[-–]\s*((?:1[4-9]|20)\d{2})\b/);
  if (spanMatch) {
    birthYear = Number(spanMatch[1]);
    deathYear = Number(spanMatch[2]);
  } else {
    const birthMatch = context.match(/(?:sinh|sn|s\.?n\.?)\s*[:.]?\s*(?:\d{1,2}[\/\-]\d{1,2}[\/\-])?((?:1[4-9]|20)\d{2})/i);
    if (birthMatch) birthYear = Number(birthMatch[1]);

    const deathMatch = context.match(/(?:mất|mat|từ trần|tu tran|m\.?)\s*[:.]?\s*(?:\d{1,2}[\/\-]\d{1,2}[\/\-])?((?:1[4-9]|20)\d{2})/i);
    if (deathMatch) deathYear = Number(deathMatch[1]);

    if (!birthYear) {
      const standaloneYear = context.match(/\b((?:1[6-9]|20)\d{2})\b/);
      if (standaloneYear) birthYear = Number(standaloneYear[1]);
    }
  }

  const lunarMatch = context.match(/(?:giỗ|gio|âm lịch|am lich|al)\s*[:.]?\s*(\d{1,2}[\/\-]\d{1,2})/i);
  const lunarMemorialDate = lunarMatch ? lunarMatch[1].replace('-', '/') : undefined;

  const isLiving =
    !deathYear &&
    !lunarMemorialDate &&
    !/\b(da mat|tu tran|an tang|mo phan|gio|qua co)\b/.test(lower);

  const fatherMatch = context.match(/(?:con ông|con ong|cha|bố|bo)\s*[:.]?\s*([A-ZÀ-Ỹa-zà-ỹ\s]{3,45}?)(?=[,.;)]|$)/i);
  const motherMatch = context.match(/(?:con bà|con ba|mẹ|me)\s*[:.]?\s*([A-ZÀ-Ỹa-zà-ỹ\s]{3,45}?)(?=[,.;)]|$)/i);
  const spouseMatch = context.match(/(?:vợ|vo|chồng|chong|phối ngẫu)\s*(?:là|la)?\s*[:.]?\s*([A-ZÀ-Ỹa-zà-ỹ\s]{3,45}?)(?=[,.;)]|$)/i);
  const burialMatch = context.match(/(?:an táng|an tang|mộ tại|mo tai|nghĩa trang|nghia trang)\s*[:.]?\s*([^,.;)\n]{3,90})/i);
  const hometownMatch = context.match(/(?:quê|que|trú tại|ở|tại)\s*[:.]?\s*([^,.;)\n]{3,80})/i);

  return {
    tempId: `OCR_${Date.now()}_${index + 1}`,
    selected: true,
    fullName: fullName.slice(0, 120),
    gender,
    generation,
    branch: 'Họ Đinh Xuân',
    birthYear,
    deathYear,
    lunarMemorialDate,
    isLiving,
    fatherName: fatherMatch?.[1]?.trim(),
    motherName: motherMatch?.[1]?.trim(),
    spouseName: spouseMatch?.[1]?.trim(),
    burialPlace: burialMatch?.[1]?.trim(),
    hometown: hometownMatch?.[1]?.trim(),
    confidence: birthYear || fatherMatch || lunarMatch ? 'high' : 'medium',
  };
}

const GUEST_RATE_LIMIT_KEY = 'dx_guest_post_cooldown_v1';

export function checkGuestCooldown(channel: 'chat' | 'inbox', cooldownMs = 60_000): {
  allowed: boolean;
  waitSeconds: number;
} {
  try {
    const raw = localStorage.getItem(`${GUEST_RATE_LIMIT_KEY}_${channel}`);
    if (!raw) return { allowed: true, waitSeconds: 0 };
    const lastTs = Number(raw);
    if (!Number.isFinite(lastTs)) return { allowed: true, waitSeconds: 0 };
    const diff = Date.now() - lastTs;
    if (diff >= cooldownMs) return { allowed: true, waitSeconds: 0 };
    return { allowed: false, waitSeconds: Math.ceil((cooldownMs - diff) / 1000) };
  } catch {
    return { allowed: true, waitSeconds: 0 };
  }
}

export function markGuestPostTimestamp(channel: 'chat' | 'inbox'): void {
  try {
    localStorage.setItem(`${GUEST_RATE_LIMIT_KEY}_${channel}`, String(Date.now()));
  } catch {
    // ignore storage quota errors
  }
}

export function sanitizeMessageText(raw: string, maxLen = 500): string {
  return (raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

/**
 * Escapes text safely for standalone printable HTML documents (PDF Book export).
 */
export function escapeHtml(raw: string | number | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ============================================================================
 * Community Inbox & Group Chat Customization Settings
 * ============================================================================ */

export interface CommunityInboxSettings {
  /** Allow unauthenticated guests to post into the public clan chat room */
  allowGuestChat: boolean;
  /** When true, guest messages in the public clan chat publish immediately without moderation */
  guestAutoApprove: boolean;
  /** Allow unauthenticated guests to send confidential private messages to Managers/Admins */
  allowGuestPrivateInbox: boolean;
  /** Allow signed-in registered accounts to send 1-on-1 direct messages to each other */
  allowMemberDirectMessages: boolean;
  /** Display the Messenger-style quick-access circular contacts bar (registered accounts only) */
  showQuickPeopleStrip: boolean;
  /** Display the Zalo-style pinned announcement banner at top of group chat */
  showPinnedBanner: boolean;
  /** Compact chat bubbles for denser reading on small screens */
  compactBubbles: boolean;
  /** Anti-spam cooldown in seconds between guest posts (0 = disabled) */
  guestCooldownSeconds: number;
  /** Maximum characters per public chat message (150–500) */
  maxMessageLength: number;
  /** Custom display title for the clan group chat room */
  groupRoomName: string;
  /** Optional welcome message / group etiquette notice shown inside the chat room */
  welcomeNotice: string;
}

export const COMMUNITY_SETTINGS_KEY = 'CauHinhHopThu';
export const GUEST_AUTO_APPROVE_SETTING_KEY = 'ChoPhepKhachTuDuyet';

export const DEFAULT_COMMUNITY_SETTINGS: CommunityInboxSettings = {
  allowGuestChat: true,
  guestAutoApprove: false,
  allowGuestPrivateInbox: true,
  allowMemberDirectMessages: true,
  showQuickPeopleStrip: true,
  showPinnedBanner: true,
  compactBubbles: false,
  guestCooldownSeconds: 60,
  maxMessageLength: 500,
  groupRoomName: 'Phòng Giao lưu Dòng họ',
  welcomeNotice: '',
};

export function parseCommunitySettings(
  rawJson?: string | null,
  legacyGuestChatRaw?: string | null,
  legacyAutoApproveRaw?: string | null
): CommunityInboxSettings {
  const base: CommunityInboxSettings = { ...DEFAULT_COMMUNITY_SETTINGS };

  if (legacyGuestChatRaw !== undefined && legacyGuestChatRaw !== null && legacyGuestChatRaw !== '') {
    base.allowGuestChat = legacyGuestChatRaw !== 'false' && legacyGuestChatRaw !== '0';
  }
  if (
    legacyAutoApproveRaw !== undefined &&
    legacyAutoApproveRaw !== null &&
    legacyAutoApproveRaw !== ''
  ) {
    base.guestAutoApprove = legacyAutoApproveRaw === 'true' || legacyAutoApproveRaw === '1';
  }

  if (!rawJson || typeof rawJson !== 'string') return base;
  try {
    const parsed = JSON.parse(rawJson) as Partial<CommunityInboxSettings>;
    if (!parsed || typeof parsed !== 'object') return base;

    const cooldownNum = Number(parsed.guestCooldownSeconds);
    const maxLenNum = Number(parsed.maxMessageLength);

    return {
      allowGuestChat:
        typeof parsed.allowGuestChat === 'boolean' ? parsed.allowGuestChat : base.allowGuestChat,
      guestAutoApprove:
        typeof parsed.guestAutoApprove === 'boolean'
          ? parsed.guestAutoApprove
          : base.guestAutoApprove,
      allowGuestPrivateInbox:
        typeof parsed.allowGuestPrivateInbox === 'boolean'
          ? parsed.allowGuestPrivateInbox
          : base.allowGuestPrivateInbox,
      allowMemberDirectMessages:
        typeof parsed.allowMemberDirectMessages === 'boolean'
          ? parsed.allowMemberDirectMessages
          : base.allowMemberDirectMessages,
      showQuickPeopleStrip:
        typeof parsed.showQuickPeopleStrip === 'boolean'
          ? parsed.showQuickPeopleStrip
          : base.showQuickPeopleStrip,
      showPinnedBanner:
        typeof parsed.showPinnedBanner === 'boolean'
          ? parsed.showPinnedBanner
          : base.showPinnedBanner,
      compactBubbles:
        typeof parsed.compactBubbles === 'boolean' ? parsed.compactBubbles : base.compactBubbles,
      guestCooldownSeconds: Number.isFinite(cooldownNum)
        ? Math.min(300, Math.max(0, Math.round(cooldownNum)))
        : base.guestCooldownSeconds,
      maxMessageLength: Number.isFinite(maxLenNum)
        ? Math.min(500, Math.max(150, Math.round(maxLenNum)))
        : base.maxMessageLength,
      groupRoomName:
        typeof parsed.groupRoomName === 'string' && parsed.groupRoomName.trim().length >= 2
          ? sanitizeMessageText(parsed.groupRoomName, 60)
          : base.groupRoomName,
      welcomeNotice:
        typeof parsed.welcomeNotice === 'string'
          ? sanitizeMessageText(parsed.welcomeNotice, 200)
          : base.welcomeNotice,
    };
  } catch {
    return base;
  }
}

export function serializeCommunitySettings(settings: CommunityInboxSettings): string {
  const clean = parseCommunitySettings(JSON.stringify(settings));
  return JSON.stringify(clean);
}

/* ============================================================================
 * 1-on-1 Direct Message (DM) Metadata Helpers (Firestore-Rules Safe <= 160 chars)
 * Encoded cleanly inside `InboxThread.contactInfo` so zero `firestore.rules` schema changes are required.
 * Format: `dm|<fromKey>|<toKey>|<toMemberId>|<toName>`
 * ============================================================================ */

export interface DmThreadMeta {
  pairKey: string;
  fromKey: string;
  toKey: string;
  toMemberId?: string;
  toName: string;
}

function cleanDmToken(raw?: string | null, maxLen = 40): string {
  return (raw || '')
    .replace(/\|/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function buildDmPairKey(keyA: string, keyB: string): string {
  const a = cleanDmToken(keyA, 48).toLowerCase();
  const b = cleanDmToken(keyB, 48).toLowerCase();
  return [a, b].sort().join('__');
}

export function encodeDmContactInfo(params: {
  fromKey: string;
  toKey: string;
  toName: string;
  toMemberId?: string;
}): string {
  const fromKey = cleanDmToken(params.fromKey, 42);
  const toKey = cleanDmToken(params.toKey, 42);
  const toMemberId = cleanDmToken(params.toMemberId, 24);
  const prefix = `dm|${fromKey}|${toKey}|${toMemberId}|`;
  const maxNameLen = Math.max(10, 160 - prefix.length);
  const toName = cleanDmToken(params.toName, maxNameLen) || 'Thành viên';
  return `${prefix}${toName}`.slice(0, 160);
}

export function parseDmThreadMeta(contactInfo?: string | null): DmThreadMeta | null {
  if (!contactInfo || typeof contactInfo !== 'string') return null;
  if (!contactInfo.startsWith('dm|')) return null;
  const parts = contactInfo.split('|');
  if (parts.length < 5) return null;
  const fromKey = parts[1]?.trim() || '';
  const toKey = parts[2]?.trim() || '';
  const toMemberId = parts[3]?.trim() || undefined;
  const toName = parts.slice(4).join('|').trim() || 'Thành viên';
  if (!fromKey || !toKey) return null;
  return {
    pairKey: buildDmPairKey(fromKey, toKey),
    fromKey,
    toKey,
    toMemberId,
    toName,
  };
}

export function isDmThreadParticipant(
  thread: { senderUid?: string; contactInfo?: string },
  identity?: {
    canonicalKey: string;
    uid: string;
    linkedUids?: string[];
    verifiedMemberId?: string;
  } | null
): boolean {
  const meta = parseDmThreadMeta(thread.contactInfo);
  if (!meta || !identity) return false;
  const myUids = new Set([identity.uid, ...(identity.linkedUids ?? [])]);
  const myKeys = new Set<string>([identity.canonicalKey.toLowerCase()]);
  if (identity.verifiedMemberId) myKeys.add(`member:${identity.verifiedMemberId}`.toLowerCase());
  for (const u of myUids) myKeys.add(`uid:${u}`.toLowerCase());

  if (thread.senderUid && myUids.has(thread.senderUid)) return true;
  if (myKeys.has(meta.fromKey.toLowerCase())) return true;
  if (myKeys.has(meta.toKey.toLowerCase())) return true;
  if (identity.verifiedMemberId && meta.toMemberId === identity.verifiedMemberId) return true;
  return false;
}

/* ============================================================================
 * Per-User Inbox & 1-on-1 DM Read-State Helpers (Zero Firestore Rules Changes)
 * Ensures:
 * 1) Outgoing messages sent by self NEVER trigger an unread badge or dot.
 * 2) Opening a conversation immediately marks it read and persists per identity.
 * 3) Header badge, sidebar badge, and Inbox filter tabs share ONE unified rule.
 * ============================================================================ */

export type ThreadReadStateMap = Record<string, string>;

function normalizeCompareName(raw?: string | null): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getThreadLatestActivityIso(thread: {
  createdAt?: string;
  updatedAt?: string;
  replies?: Array<{ createdAtIso?: string }>;
}): string {
  const replies = thread.replies ?? [];
  const lastReplyIso = replies.length > 0 ? replies[replies.length - 1]?.createdAtIso || '' : '';
  const candidates = [lastReplyIso, thread.updatedAt || '', thread.createdAt || ''].filter(Boolean);
  if (candidates.length === 0) return '';
  return candidates.sort().pop() || '';
}

export function isThreadLastMessageFromSelf(
  thread: {
    senderUid?: string;
    senderName?: string;
    contactInfo?: string;
    replies?: Array<{ senderName: string; senderRole: string; createdAtIso: string }>;
  },
  self: {
    uids: Set<string>;
    names: Set<string>;
    canonicalKey?: string;
  }
): boolean {
  const replies = thread.replies ?? [];
  if (replies.length === 0) {
    if (thread.senderUid && self.uids.has(thread.senderUid)) return true;
    const dmMeta = parseDmThreadMeta(thread.contactInfo);
    if (dmMeta && self.canonicalKey && dmMeta.fromKey.toLowerCase() === self.canonicalKey.toLowerCase()) {
      return true;
    }
    const senderNorm = normalizeCompareName(thread.senderName);
    if (senderNorm && self.names.has(senderNorm)) return true;
    return false;
  }
  const lastReply = replies[replies.length - 1];
  const lastNorm = normalizeCompareName(lastReply.senderName);
  return Boolean(lastNorm && self.names.has(lastNorm));
}

export function isInboxThreadUnreadForUser(params: {
  thread: {
    id: string;
    senderUid?: string;
    senderName?: string;
    contactInfo?: string;
    status: 'new' | 'in_progress' | 'resolved';
    createdAt?: string;
    updatedAt?: string;
    replies?: Array<{ senderName: string; senderRole: string; createdAtIso: string }>;
  };
  readMap: ThreadReadStateMap;
  canManage: boolean;
  selfUids: Set<string>;
  selfNames: Set<string>;
  selfCanonicalKey?: string;
}): boolean {
  const { thread, readMap, canManage, selfUids, selfNames, selfCanonicalKey } = params;
  const normalizedNames = new Set<string>();
  for (const n of selfNames) {
    const clean = normalizeCompareName(n);
    if (clean) normalizedNames.add(clean);
  }

  // Rule 1: Never mark a thread unread when the latest message was sent by SELF
  if (
    isThreadLastMessageFromSelf(thread, {
      uids: selfUids,
      names: normalizedNames,
      canonicalKey: selfCanonicalKey,
    })
  ) {
    return false;
  }

  const latestIso = getThreadLatestActivityIso(thread);
  const readIso = readMap[thread.id];
  const hasReadLatest = Boolean(readIso && (!latestIso || readIso >= latestIso));

  const dmMeta = parseDmThreadMeta(thread.contactInfo);
  if (dmMeta) {
    // Rule 2: For 1-on-1 DM threads where the OTHER person sent the last message,
    // it is unread until the user opens it (readIso >= latestIso).
    return !hasReadLatest;
  }

  // Rule 3: For BQT threads (non-DM)
  if (canManage) {
    if (thread.status === 'resolved') return false;
    if (hasReadLatest) return false;
    // Unread for Managers/Admins if status is 'new' or latest reply is from a member
    if (thread.status === 'new') return true;
    const replies = thread.replies ?? [];
    if (replies.length > 0) {
      const last = replies[replies.length - 1];
      return last.senderRole === 'member';
    }
    return false;
  }

  // Regular member viewing their own BQT thread: unread only when BQT replied after last read
  const replies = thread.replies ?? [];
  if (replies.length === 0) return false;
  const last = replies[replies.length - 1];
  const fromBqt = last.senderRole === 'admin' || last.senderRole === 'manager';
  return fromBqt && !hasReadLatest;
}

export function getInboxReadStorageKey(identityKey?: string | null): string {
  const safe = (identityKey || 'anon').replace(/[^a-zA-Z0-9_:-]+/g, '_').slice(0, 80);
  return `gp_dx_inbox_read_v1_${safe}`;
}

export function loadInboxReadMap(identityKey?: string | null): ThreadReadStateMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getInboxReadStorageKey(identityKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: ThreadReadStateMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && typeof v === 'string') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveInboxReadMap(identityKey: string | null | undefined, map: ThreadReadStateMap): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep most recent 250 entries to stay lightweight
    const entries = Object.entries(map).slice(-250);
    window.localStorage.setItem(
      getInboxReadStorageKey(identityKey),
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch {
    // ignore storage quota errors
  }
}

/* ============================================================================
 * 8. REAL-TIME PRESENCE (Đang online / Mới offline / Offline)
 * ============================================================================ */

export interface UserPresenceRecord {
  uid: string;
  memberId?: string;
  status: 'online' | 'offline';
  lastSeenAt: string;
}

export type PresenceTier = 'online' | 'recent' | 'offline';

export interface PresenceDisplay {
  tier: PresenceTier;
  label: string;
  shortLabel: string;
  lastSeenAt?: string;
}

export const PRESENCE_ONLINE_WINDOW_MS = 5 * 60 * 1000; // 5 phút
export const PRESENCE_RECENT_OFFLINE_WINDOW_MS = 60 * 60 * 1000; // 60 phút
export const PRESENCE_HEARTBEAT_INTERVAL_MS = 3 * 60 * 1000; // 3 phút (tiết kiệm quota)

export function evaluatePresenceRecord(
  record: UserPresenceRecord | null | undefined,
  nowMs: number = Date.now()
): PresenceDisplay {
  if (!record || !record.lastSeenAt) {
    return { tier: 'offline', label: 'Offline', shortLabel: 'Offline' };
  }
  const seenMs = new Date(record.lastSeenAt).getTime();
  if (Number.isNaN(seenMs)) {
    return { tier: 'offline', label: 'Offline', shortLabel: 'Offline' };
  }
  const diffMs = Math.max(0, nowMs - seenMs);

  if (record.status === 'online' && diffMs <= PRESENCE_ONLINE_WINDOW_MS) {
    return {
      tier: 'online',
      label: 'Đang online',
      shortLabel: 'Online',
      lastSeenAt: record.lastSeenAt,
    };
  }

  if (diffMs <= PRESENCE_RECENT_OFFLINE_WINDOW_MS) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return {
      tier: 'recent',
      label: mins <= 1 ? 'Mới offline · Vừa xong' : `Mới offline · ${mins} phút trước`,
      shortLabel: 'Mới offline',
      lastSeenAt: record.lastSeenAt,
    };
  }

  const hours = Math.floor(diffMs / (60 * 60 * 1000));
  if (hours < 24) {
    return {
      tier: 'offline',
      label: `Offline · ${hours} giờ trước`,
      shortLabel: 'Offline',
      lastSeenAt: record.lastSeenAt,
    };
  }

  return {
    tier: 'offline',
    label: 'Offline',
    shortLabel: 'Offline',
    lastSeenAt: record.lastSeenAt,
  };
}

export function resolveContactPresence(
  records: UserPresenceRecord[],
  target: { uid?: string; linkedUids?: string[]; memberId?: string } | null | undefined,
  nowMs: number = Date.now()
): PresenceDisplay {
  if (!target || records.length === 0) {
    return { tier: 'offline', label: 'Offline', shortLabel: 'Offline' };
  }
  const uidSet = new Set<string>();
  if (target.uid) uidSet.add(target.uid);
  for (const u of target.linkedUids ?? []) {
    if (u) uidSet.add(u);
  }
  const memberId = target.memberId?.trim() || '';

  let best: UserPresenceRecord | null = null;
  let bestMs = -1;

  for (const rec of records) {
    const matched =
      (rec.uid && uidSet.has(rec.uid)) ||
      (memberId !== '' && rec.memberId === memberId);
    if (!matched) continue;
    const ms = new Date(rec.lastSeenAt).getTime();
    const score = Number.isNaN(ms) ? 0 : ms;
    if (
      !best ||
      score > bestMs ||
      (score === bestMs && rec.status === 'online' && best.status !== 'online')
    ) {
      best = rec;
      bestMs = score;
    }
  }

  return evaluatePresenceRecord(best, nowMs);
}




