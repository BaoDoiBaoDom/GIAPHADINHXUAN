import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileScan,
  FileText,
  Printer,
  QrCode,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type {
  ChronicleChapter,
  ClanEvent,
  LineageInfo,
  Marriage,
  Member,
  OcrMemberCandidate,
  ScholarshipAward,
} from '../types/genealogy';
import {
  classifyAllMembersKinship,
  matchesKinshipScope,
  type TimelineKinshipScope,
} from '../utils/statsAnalytics';
import {
  buildGoogleMapsSearchUrl,
  buildZaloShareText,
  parseVietnameseGenealogyText,
  type ZaloInvitationPayload,
} from '../utils/v54Tools';
import { buildGenealogyBookHtml, type GenealogyBookOptions } from '../utils/pdfBookBuilder';
import { ClanEmblem } from './ClanEmblem';

interface HeritageStudioViewProps {
  clanName: string;
  clanMotto: string;
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  events: ClanEvent[];
  chronicles: ChronicleChapter[];
  awards: ScholarshipAward[];
  canManage: boolean;
  onImportOcrCandidates: (candidates: OcrMemberCandidate[]) => Promise<number>;
}

type StudioTab = 'invitation' | 'pdf_book' | 'ai_ocr';
type CardTheme = 'crimson_gold' | 'jade_archival' | 'ivory_classic';

const CARD_THEMES: Record<
  CardTheme,
  { label: string; bg: string; border: string; accent: string; ink: string; subtle: string }
> = {
  crimson_gold: {
    label: 'Son thiếp vàng (Lễ trọng)',
    bg: '#6F1419',
    border: '#D9A74A',
    accent: '#F5D487',
    ink: '#FFF8EA',
    subtle: '#F1D4B3',
  },
  jade_archival: {
    label: 'Ngọc bích Từ đường',
    bg: '#064E3B',
    border: '#D4B475',
    accent: '#F4DFB0',
    ink: '#FAF8F4',
    subtle: '#D1E5DC',
  },
  ivory_classic: {
    label: 'Giấy dó trang nhã',
    bg: '#FAF6EE',
    border: '#065F46',
    accent: '#8B261D',
    ink: '#1C1917',
    subtle: '#57534E',
  },
};

export const HeritageStudioView: React.FC<HeritageStudioViewProps> = ({
  clanName,
  clanMotto,
  members,
  marriages = [],
  lineageMap = {},
  events,
  chronicles,
  awards,
  canManage,
  onImportOcrCandidates,
}) => {
  const [studioTab, setStudioTab] = useState<StudioTab>('invitation');

  const kinshipMap = useMemo(
    () => classifyAllMembersKinship(members, marriages, lineageMap),
    [members, marriages, lineageMap]
  );

  /* ==================== TAB 1: ZALO QR INVITATION ==================== */
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cardTheme, setCardTheme] = useState<CardTheme>('crimson_gold');
  const [inviteKind, setInviteKind] = useState<'gio_to' | 'mung_tho' | 'hop_ho'>('gio_to');
  const [headline, setHeadline] = useState('TRÂN TRỌNG KÍNH MỜI DỰ LỄ GIỖ TỔ');
  const [honoreeName, setHonoreeName] = useState('Chư vị Tiền bối Tổ tiên dòng họ Đinh Xuân');
  const [subTitle, setSubTitle] = useState('Dâng hương tưởng niệm cội nguồn — Hội ngộ con cháu các chi');
  const [dateLunar, setDateLunar] = useState('20/07 Âm lịch');
  const [dateSolar, setDateSolar] = useState('');
  const [timeLabel, setTimeLabel] = useState('08:30 sáng');
  const [location, setLocation] = useState('Nhà thờ Họ Đinh Xuân');
  const [hostSignature, setHostSignature] = useState('Hội đồng Gia tộc Đinh Xuân');
  const [note, setNote] = useState('Quét mã QR để xem vị trí chỉ đường và thông tin gia phả.');
  const [qrMode, setQrMode] = useState<'app' | 'maps'>('app');
  const [copiedText, setCopiedText] = useState(false);

  const currentYear = new Date().getFullYear();
  const elderlyMembers = useMemo(
    () =>
      members
        .filter((m) => {
          if (m.isDeleted || !m.isLiving || !m.birthYear || currentYear - m.birthYear < 70) {
            return false;
          }
          const k = kinshipMap[m.id];
          // Gồm Nội tộc, Dâu/Rể đang kết hôn/góa & Ông bà Thông gia (loại Cựu Dâu/Rể & ngoại tộc xa)
          return k ? matchesKinshipScope(k.role, 'clan_plus_close_ext') : true;
        })
        .sort((a, b) => (a.birthYear ?? 2000) - (b.birthYear ?? 2000)),
    [members, kinshipMap, currentYear]
  );

  const qrTargetUrl = useMemo(() => {
    if (qrMode === 'maps' && location.trim()) {
      return buildGoogleMapsSearchUrl(location.trim());
    }
    return typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://dinhxuantocpha.pages.dev';
  }, [qrMode, location]);

  const invitePayload: ZaloInvitationPayload = useMemo(
    () => ({
      kind: inviteKind,
      clanName,
      headline,
      honoreeName,
      subTitle,
      dateLunar,
      dateSolar,
      timeLabel,
      location,
      hostSignature,
      note,
      qrTargetUrl,
    }),
    [
      inviteKind,
      clanName,
      headline,
      honoreeName,
      subTitle,
      dateLunar,
      dateSolar,
      timeLabel,
      location,
      hostSignature,
      note,
      qrTargetUrl,
    ]
  );

  const applyEventPreset = (evId: string) => {
    const ev = events.find((e) => e.id === evId);
    if (!ev) return;
    setInviteKind('gio_to');
    setHeadline('TRÂN TRỌNG KÍNH MỜI DỰ LỄ GIỖ');
    setHonoreeName(ev.title);
    setSubTitle(ev.description || 'Dâng hương tưởng niệm công đức tiền nhân');
    setDateLunar(ev.lunarDate ? `${ev.lunarDate} Âm lịch` : '');
    setDateSolar(ev.solarDate || `${ev.day}/${ev.month}/${currentYear}`);
    setLocation(ev.location || 'Nhà thờ Họ Đinh Xuân');
  };

  const applyLongevityPreset = (memberId: string) => {
    const m = members.find((x) => x.id === memberId);
    if (!m) return;
    const age = m.birthYear ? currentYear - m.birthYear : 80;
    const tierLabel =
      age >= 100
        ? 'BÁCH TUẾ'
        : age >= 90
        ? 'THƯỢNG THƯỢNG THỌ'
        : age >= 80
        ? 'THƯỢNG THỌ'
        : 'MỪNG THỌ';
    const kInfo = kinshipMap[m.id];
    const safeRoleText = [kInfo?.safeDoiLabel ?? `Đời thứ ${m.generation}`, kInfo?.safeBranchLabel]
      .filter(Boolean)
      .join(' · ');
    setInviteKind('mung_tho');
    setCardTheme('crimson_gold');
    setHeadline(`THIỆP CHÚC ${tierLabel} ${age} TUỔI`);
    setHonoreeName(`${m.gender === 'male' ? 'Cụ Ông' : 'Cụ Bà'} ${m.fullName}`);
    setSubTitle(`${safeRoleText} · Kính chúc Phúc như Đông Hải, Thọ tỷ Nam Sơn`);
    setDateSolar(`Xuân ${currentYear}`);
    setDateLunar('Mùng 4 Tết Nguyên Đán');
    setLocation(m.hometown || m.province || 'Tư gia & Nhà thờ Họ Đinh Xuân');
  };

  // Render high-resolution Zalo Portrait Invitation Canvas with scannable QR code
  useEffect(() => {
    if (studioTab !== 'invitation') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const drawCard = async () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = 1080;
      const H = 1480;
      canvas.width = W;
      canvas.height = H;
      const t = CARD_THEMES[cardTheme];

      // Background
      ctx.fillStyle = t.bg;
      ctx.fillRect(0, 0, W, H);

      // Outer & inner ornamental borders
      ctx.strokeStyle = t.border;
      ctx.lineWidth = 6;
      ctx.strokeRect(42, 42, W - 84, H - 84);
      ctx.lineWidth = 2;
      ctx.strokeRect(58, 58, W - 116, H - 116);

      // Corner ornaments
      const corners = [
        [72, 72],
        [W - 72, 72],
        [72, H - 72],
        [W - 72, H - 72],
      ];
      ctx.fillStyle = t.border;
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Clan Seal Top
      ctx.beginPath();
      ctx.arc(W / 2, 162, 54, 0, Math.PI * 2);
      ctx.strokeStyle = t.border;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = t.accent;
      ctx.font = 'bold 40px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('ĐX', W / 2, 176);

      ctx.fillStyle = t.subtle;
      ctx.font = '600 24px sans-serif';
      ctx.fillText(clanName.toUpperCase(), W / 2, 258);

      // Helper for centered wrapped text
      const drawWrapped = (
        text: string,
        x: number,
        startY: number,
        maxWidth: number,
        lineHeight: number,
        maxLines = 4
      ): number => {
        const words = (text || '').trim().split(/\s+/);
        let line = '';
        let y = startY;
        let count = 0;
        for (let i = 0; i < words.length; i++) {
          const test = line ? `${line} ${words[i]}` : words[i];
          if (ctx.measureText(test).width > maxWidth && line) {
            ctx.fillText(line, x, y);
            y += lineHeight;
            count++;
            line = words[i];
            if (count >= maxLines - 1) break;
          } else {
            line = test;
          }
        }
        if (line) {
          ctx.fillText(line, x, y);
          y += lineHeight;
        }
        return y;
      };

      // Headline
      ctx.fillStyle = t.accent;
      ctx.font = 'bold 46px Georgia, serif';
      let y = drawWrapped(headline || 'THƯ MỜI DÒNG HỌ', W / 2, 345, W - 200, 60, 2);

      // Divider
      ctx.strokeStyle = t.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 140, y + 6);
      ctx.lineTo(W / 2 + 140, y + 6);
      ctx.stroke();

      // Honoree Name
      y += 74;
      ctx.fillStyle = t.ink;
      ctx.font = 'bold 52px Georgia, serif';
      y = drawWrapped(honoreeName, W / 2, y, W - 180, 64, 2);

      // Subtitle
      y += 18;
      ctx.fillStyle = t.subtle;
      ctx.font = 'italic 30px Georgia, serif';
      y = drawWrapped(subTitle, W / 2, y, W - 200, 44, 3);

      // Details Box
      const boxTop = Math.max(y + 30, 680);
      ctx.strokeStyle = t.border;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(110, boxTop, W - 220, 280);

      let dy = boxTop + 58;
      ctx.textAlign = 'left';
      const detailRows = [
        ['Thời gian:', [timeLabel, dateSolar, dateLunar].filter(Boolean).join(' · ')],
        ['Địa điểm:', location],
        ['Ghi chú:', note],
      ].filter(([, val]) => Boolean(val && val.trim()));

      for (const [lbl, val] of detailRows) {
        ctx.fillStyle = t.accent;
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText(lbl, 145, dy);
        ctx.fillStyle = t.ink;
        ctx.font = '400 26px sans-serif';
        const shortVal = val.length > 52 ? `${val.slice(0, 52)}...` : val;
        ctx.fillText(shortVal, 310, dy);
        dy += 68;
      }

      // Generate real scannable QR code
      try {
        const qrDataUrl = await QRCode.toDataURL(qrTargetUrl, {
          width: 240,
          margin: 1,
          color: { dark: '#1C1917', light: '#FFFFFF' },
        });
        if (cancelled) return;
        const qrImg = new Image();
        qrImg.onload = () => {
          if (cancelled) return;
          const qrSize = 210;
          const qrX = 135;
          const qrY = H - 360;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);
          ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

          ctx.textAlign = 'left';
          ctx.fillStyle = t.accent;
          ctx.font = 'bold 26px sans-serif';
          ctx.fillText('Quét mã QR bằng Zalo / Camera', qrX + qrSize + 40, qrY + 46);
          ctx.fillStyle = t.subtle;
          ctx.font = '400 23px sans-serif';
          ctx.fillText(
            qrMode === 'maps'
              ? 'Mở ngay chỉ đường Google Maps đến địa điểm lễ'
              : 'Mở Gia phả số Đinh Xuân trên điện thoại',
            qrX + qrSize + 40,
            qrY + 88
          );

          ctx.fillStyle = t.ink;
          ctx.font = 'italic 28px Georgia, serif';
          ctx.fillText('Trân trọng kính mời!', qrX + qrSize + 40, qrY + 154);
          ctx.fillStyle = t.accent;
          ctx.font = 'bold 26px sans-serif';
          ctx.fillText(hostSignature || clanName, qrX + qrSize + 40, qrY + 196);
        };
        qrImg.src = qrDataUrl;
      } catch {
        // Ignore QR generation error
      }
    };

    void drawCard();
    return () => {
      cancelled = true;
    };
  }, [
    studioTab,
    cardTheme,
    clanName,
    headline,
    honoreeName,
    subTitle,
    dateLunar,
    dateSolar,
    timeLabel,
    location,
    hostSignature,
    note,
    qrTargetUrl,
    qrMode,
  ]);

  const handleDownloadCardPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `THIEP_${inviteKind.toUpperCase()}_DINH_XUAN_${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleCopyZaloText = async () => {
    const text = buildZaloShareText(invitePayload);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  /* ==================== TAB 2: PDF GENEALOGY BOOK ==================== */
  const branches = useMemo(() => {
    const set = new Set<string>();
    for (const m of members) {
      if (!m.isDeleted && m.branch) set.add(m.branch);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [members]);

  const [bookOptions, setBookOptions] = useState<GenealogyBookOptions>({
    bookTitle: `${clanName.toUpperCase()}`,
    subtitle: 'Gia Phả Truyền Thống — Lưu Truyền Thế Thứ Muôn Đời',
    motto: clanMotto || 'Cây có gốc, nước có nguồn — Lưu truyền thế thứ muôn đời',
    compilerCredit: 'Ban Biên soạn & Hội đồng Gia tộc Đinh Xuân',
    editionLabel: `Ấn bản điện tử & In đóng tập · Năm ${currentYear}`,
    includeChronicles: true,
    includeGenerationStats: true,
    includeMemberDirectory: true,
    includeEventsAndBurials: true,
    includeScholarships: true,
    branchFilter: 'all',
    maxGeneration: 'all',
    kinshipScope: 'clan_family',
  });
  const [bookNotice, setBookNotice] = useState<string | null>(null);

  const bookIncludedMembersCount = useMemo(
    () =>
      members.filter((m) => {
        if (m.isDeleted) return false;
        const scope: TimelineKinshipScope = bookOptions.kinshipScope ?? 'clan_family';
        const k = kinshipMap[m.id];
        if (scope !== 'all_records' && k && !matchesKinshipScope(k.role, scope)) {
          return false;
        }
        if (
          bookOptions.branchFilter !== 'all' &&
          m.branch !== bookOptions.branchFilter &&
          k?.safeBranchLabel !== bookOptions.branchFilter
        ) {
          return false;
        }
        if (bookOptions.maxGeneration !== 'all' && bookOptions.maxGeneration) {
          const effG = lineageMap[m.id]?.effectiveDoi ?? lineageMap[m.id]?.maternalDoi ?? m.generation;
          if (effG > 0 && effG > bookOptions.maxGeneration) return false;
        }
        return true;
      }).length,
    [members, kinshipMap, lineageMap, bookOptions.branchFilter, bookOptions.maxGeneration, bookOptions.kinshipScope]
  );

  const estimatedPages = useMemo(() => {
    let pages = 1; // Cover
    if (bookOptions.includeChronicles) pages += Math.max(1, chronicles.length);
    if (bookOptions.includeGenerationStats) pages += 1;
    if (bookOptions.includeMemberDirectory) pages += Math.max(1, Math.ceil(bookIncludedMembersCount / 12));
    if (bookOptions.includeEventsAndBurials) pages += Math.max(1, Math.ceil((events.length + 20) / 25));
    if (bookOptions.includeScholarships && awards.length > 0) pages += 1;
    return pages;
  }, [bookOptions, chronicles.length, bookIncludedMembersCount, events.length, awards.length]);

  const handlePrintPdfBook = () => {
    const html = buildGenealogyBookHtml({
      options: bookOptions,
      members,
      marriages,
      lineageMap,
      chronicles,
      events,
      awards,
    });

    // Safe iframe-based print (avoids window.open popup blocks inside iframes)
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();

    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setBookNotice(
        'Đã mở hộp thoại In / Lưu thành PDF khổ A4. Chọn "Lưu dưới dạng PDF (Save as PDF)" để đóng tập gửi in.'
      );
      window.setTimeout(() => iframe.remove(), 2500);
    }, 350);
  };

  const handleDownloadBookHtml = () => {
    const html = buildGenealogyBookHtml({
      options: bookOptions,
      members,
      marriages,
      lineageMap,
      chronicles,
      events,
      awards,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SACH_GIA_PHA_DINH_XUAN_${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBookNotice('Đã tải bản Sách Gia Phả HTML chuẩn in A4 (mở bằng trình duyệt là in PDF được ngay).');
  };

  /* ==================== TAB 3: AI OCR DIGITIZER ==================== */
  const [ocrImagePreview, setOcrImagePreview] = useState<string | null>(null);
  const [ocrImageMime, setOcrImageMime] = useState<string>('image/jpeg');
  const [ocrHint, setOcrHint] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrSummary, setOcrSummary] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<OcrMemberCandidate[]>([]);
  const [importingOcr, setImportingOcr] = useState(false);

  const handleSelectOcrFile = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setOcrError('Vui lòng chọn tệp hình ảnh (JPG, PNG hoặc WebP).');
      return;
    }
    if (file.size > 7 * 1024 * 1024) {
      setOcrError('Ảnh vượt quá 7MB. Vui lòng chụp lại ở độ phân giải vừa phải.');
      return;
    }
    setOcrError(null);
    setOcrImageMime(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setOcrImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunAiOcr = async () => {
    if (!ocrImagePreview) return;
    setOcrBusy(true);
    setOcrError(null);
    setOcrSummary(null);
    try {
      const resp = await fetch('/api/ocr-genealogy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: ocrImagePreview,
          mimeType: ocrImageMime,
          hintText: ocrHint,
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Bản web tĩnh hiện không chạy máy chủ AI OCR ảnh. Anh/chị hãy dùng ô "Phân tích danh sách văn bản" bên dưới hoặc chạy AI OCR trên bản ứng dụng đầy đủ.'
        );
      }
      const data = (await resp.json()) as {
        summary?: string;
        members?: OcrMemberCandidate[];
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể nhận diện ảnh lúc này.');
      }
      setCandidates(data.members ?? []);
      setOcrSummary(
        data.summary || `AI đã bóc tách được ${(data.members ?? []).length} hồ sơ chờ kiểm duyệt.`
      );
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Lỗi kết nối dịch vụ AI OCR.');
    } finally {
      setOcrBusy(false);
    }
  };

  const handleParseTextList = () => {
    setOcrError(null);
    const parsed = parseVietnameseGenealogyText(pasteText);
    if (parsed.length === 0) {
      setOcrError('Chưa tách được dòng thành viên hợp lệ. Vui lòng nhập mỗi người 1 dòng.');
      return;
    }
    setCandidates(parsed);
    setOcrSummary(`Đã phân tích nhanh ${parsed.length} hồ sơ từ văn bản. Vui lòng rà soát trước khi lưu.`);
  };

  const updateCandidate = (tempId: string, patch: Partial<OcrMemberCandidate>) => {
    setCandidates((prev) => prev.map((c) => (c.tempId === tempId ? { ...c, ...patch } : c)));
  };

  const handleConfirmImportOcr = async () => {
    const selected = candidates.filter((c) => c.selected && c.fullName.trim().length >= 2);
    if (selected.length === 0) return;
    setImportingOcr(true);
    setOcrError(null);
    try {
      const importedCount = await onImportOcrCandidates(selected);
      setOcrSummary(`Đã duyệt và thêm thành công ${importedCount} hồ sơ mới vào Gia phả chính thức.`);
      setCandidates((prev) => prev.filter((c) => !c.selected));
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Không thể lưu hồ sơ vào gia phả.');
    } finally {
      setImportingOcr(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="space-y-1 pb-4 border-b border-[#E7E2D8]">
        <p className="text-xs font-medium text-emerald-900">
          Bộ công cụ Di sản &amp; Xuất bản v5.4
        </p>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900 tracking-tight">
          Thiệp mời Zalo QR · Sách Gia Phả PDF · Số hóa AI
        </h1>
        <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
          Tạo thiệp mời Giỗ tổ &amp; Mừng thọ có mã QR, đóng tập Sách Gia Phả chuẩn in A4, và số hóa trang phả cũ viết tay có quy trình Ban Quản trị kiểm duyệt.
        </p>
      </div>

      {/* Studio 3-tab Switcher */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFECE4] border border-[#E7E2D8]">
        {(
          [
            { id: 'invitation', label: 'Thiệp Mừng thọ & Giỗ tổ QR', icon: QrCode },
            { id: 'pdf_book', label: 'Xuất Sách Gia Phả PDF (A4)', icon: BookOpen },
            { id: 'ai_ocr', label: 'Số hóa Gia phả giấy (AI OCR)', icon: FileScan },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStudioTab(tab.id)}
              className={`min-h-[40px] px-3.5 sm:px-4 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                studioTab === tab.id
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: ZALO QR INVITATION ==================== */}
      {studioTab === 'invitation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form Controls */}
          <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E7E2D8] p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">
                  Điền nhanh từ Lịch Giỗ / Sự kiện
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => applyEventPreset(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs"
                >
                  <option value="">-- Chọn ngày giỗ có sẵn --</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.lunarDate ? `${ev.lunarDate} ÂL` : `${ev.day}/${ev.month}`})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">
                  Điền nhanh Thiệp Mừng thọ ({elderlyMembers.length} cụ ≥ 70 tuổi)
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => applyLongevityPreset(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs"
                >
                  <option value="">-- Chọn cụ mừng thọ --</option>
                  {elderlyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({currentYear - (m.birthYear ?? currentYear)} tuổi · Đời {m.generation})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(CARD_THEMES) as CardTheme[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCardTheme(k)}
                  className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                    cardTheme === k
                      ? 'border-emerald-900 bg-emerald-950/[0.06] text-emerald-950'
                      : 'border-[#E7E2D8] bg-[#FAF8F4] text-stone-600'
                  }`}
                >
                  {CARD_THEMES[k].label.split(' (')[0]}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Tiêu đề trên thiệp</label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">
                  Kính lễ / Tên cụ được chúc thọ
                </label>
                <input
                  type="text"
                  value={honoreeName}
                  onChange={(e) => setHonoreeName(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Lời đề từ / Lời chúc</label>
                <input
                  type="text"
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Giờ</label>
                  <input
                    type="text"
                    value={timeLabel}
                    onChange={(e) => setTimeLabel(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Ngày Dương lịch</label>
                  <input
                    type="text"
                    value={dateSolar}
                    onChange={(e) => setDateSolar(e.target.value)}
                    placeholder="VD: 15/08/2026"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Ngày Âm lịch</label>
                  <input
                    type="text"
                    value={dateLunar}
                    onChange={(e) => setDateLunar(e.target.value)}
                    placeholder="VD: 20/07 ÂL"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Địa điểm tổ chức</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Đơn vị kính mời</label>
                  <input
                    type="text"
                    value={hostSignature}
                    onChange={(e) => setHostSignature(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Đích dẫn của mã QR</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQrMode('app')}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                      qrMode === 'app'
                        ? 'border-emerald-900 bg-emerald-950/[0.06] text-emerald-950'
                        : 'border-[#E7E2D8] text-stone-600'
                    }`}
                  >
                    Mở Gia phả số
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrMode('maps')}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                      qrMode === 'maps'
                        ? 'border-emerald-900 bg-emerald-950/[0.06] text-emerald-950'
                        : 'border-[#E7E2D8] text-stone-600'
                    }`}
                  >
                    Chỉ đường Google Maps
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadCardPng}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-900 text-white text-xs sm:text-sm font-medium hover:bg-emerald-800 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Tải ảnh thiệp PNG gửi Zalo</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyZaloText()}
                className="min-h-[44px] px-4 rounded-xl border border-[#DCD6CA] bg-white text-xs sm:text-sm font-medium text-stone-800 hover:bg-[#FAF8F4] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedText ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Đã sao chép lời mời</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Chép lời mời Zalo</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Live High-Res Preview */}
          <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E7E2D8] p-4 sm:p-5 space-y-3 flex flex-col items-center">
            <p className="text-xs text-stone-500 self-start">
              Xem trước thiệp (tỷ lệ dọc 1080×1480 sắc nét tối ưu gửi nhóm Zalo)
            </p>
            <canvas
              ref={canvasRef}
              className="w-full max-w-[380px] h-auto rounded-xl border border-[#E7E2D8] shadow-sm"
            />
          </div>
        </div>
      )}

      {/* ==================== TAB 2: PDF GENEALOGY BOOK ==================== */}
      {studioTab === 'pdf_book' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E7E2D8] p-5 space-y-4">
            <h2 className="font-serif text-lg font-semibold text-stone-900">
              Cấu hình đóng tập Sách Gia Phả (Khổ in A4)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Tên bìa sách</label>
                <input
                  type="text"
                  value={bookOptions.bookTitle}
                  onChange={(e) => setBookOptions((o) => ({ ...o, bookTitle: e.target.value }))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Dòng ấn bản</label>
                <input
                  type="text"
                  value={bookOptions.editionLabel}
                  onChange={(e) => setBookOptions((o) => ({ ...o, editionLabel: e.target.value }))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-stone-700">Lời đề từ trên trang bìa</label>
              <input
                type="text"
                value={bookOptions.motto}
                onChange={(e) => setBookOptions((o) => ({ ...o, motto: e.target.value }))}
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Phạm vi Dòng họ đưa vào sách</label>
                <select
                  value={bookOptions.kinshipScope ?? 'clan_family'}
                  onChange={(e) =>
                    setBookOptions((o) => ({
                      ...o,
                      kinshipScope: e.target.value as TimelineKinshipScope,
                    }))
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                >
                  <option value="clan_family">Nội tộc &amp; Dâu/Rể trực tiếp (Chuẩn gia phả)</option>
                  <option value="clan_plus_maternal">Gồm thêm Cháu ngoại (Mẫu hệ)</option>
                  <option value="clan_plus_close_ext">Gồm thêm Cháu ngoại &amp; Ông bà Thông gia</option>
                  <option value="all_records">Toàn sổ (gồm ngoại tộc mở rộng)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Phạm vi Chi / Nhánh</label>
                <select
                  value={bookOptions.branchFilter}
                  onChange={(e) => setBookOptions((o) => ({ ...o, branchFilter: e.target.value }))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                >
                  <option value="all">Toàn bộ các chi dòng họ</option>
                  {branches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium text-stone-700">Đơn vị biên soạn</label>
                <input
                  type="text"
                  value={bookOptions.compilerCredit}
                  onChange={(e) => setBookOptions((o) => ({ ...o, compilerCredit: e.target.value }))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-sm"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#EFECE4]">
              <p className="text-xs font-semibold text-stone-700">Các chương mục đưa vào sách:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    ['includeChronicles', `Lời tựa & Sử tộc (${chronicles.length} chương)`],
                    ['includeGenerationStats', 'Bảng thống kê cơ cấu thế hệ'],
                    ['includeMemberDirectory', `Phả hệ chi tiết (${bookIncludedMembersCount} hồ sơ)`],
                    ['includeEventsAndBurials', `Lịch Giỗ & Mộ phần (${events.length} sự kiện)`],
                    ['includeScholarships', `Bảng vàng Khuyến học (${awards.length} lượt)`],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] text-xs text-stone-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(bookOptions[key])}
                      onChange={(e) =>
                        setBookOptions((o) => ({ ...o, [key]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-900 rounded"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {bookNotice && (
              <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                {bookNotice}
              </p>
            )}

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={handlePrintPdfBook}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>In / Xuất Sách Gia Phả PDF (A4)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadBookHtml}
                className="min-h-[44px] px-4 rounded-xl border border-[#DCD6CA] bg-white text-xs sm:text-sm font-medium text-stone-700 hover:bg-[#FAF8F4] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Tải tệp đọc ngoại tuyến</span>
              </button>
            </div>
          </div>

          {/* Book Cover Visual Preview */}
          <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E7E2D8] p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Mô phỏng Trang bìa A4</span>
              <span className="font-mono tabular-nums">Ước tính ~{estimatedPages} trang in</span>
            </div>
            <div className="aspect-[210/297] w-full max-w-[340px] mx-auto rounded-lg border-2 border-double border-emerald-900 bg-[#FAF8F4] p-6 flex flex-col justify-between text-center shadow-sm">
              <div className="space-y-2">
                <div className="flex justify-center">
                  <ClanEmblem size="md" />
                </div>
                <p className="text-[10px] tracking-[0.2em] uppercase text-emerald-900 font-semibold">
                  Tộc phả lưu truyền chính thức
                </p>
                <h3 className="font-serif text-xl font-bold text-emerald-950 leading-snug">
                  {bookOptions.bookTitle}
                </h3>
                <p className="text-xs text-stone-600">{bookOptions.subtitle}</p>
              </div>

              <p className="font-serif italic text-xs text-amber-900 py-3 border-y border-[#D6CEBE]">
                “{bookOptions.motto}”
              </p>

              <div className="text-[11px] text-stone-500 space-y-0.5">
                <p className="font-medium text-stone-700">{bookOptions.editionLabel}</p>
                <p>{bookOptions.compilerCredit}</p>
                <p className="font-mono tabular-nums">{bookIncludedMembersCount} hồ sơ thành viên</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: AI OCR DIGITIZER ==================== */}
      {studioTab === 'ai_ocr' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Option A: Photo AI OCR */}
            <div className="rounded-2xl bg-white border border-[#E7E2D8] p-5 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-emerald-900 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Cách 1 · Quét ảnh gia phả giấy cũ bằng AI
                </p>
                <h2 className="font-serif text-lg font-semibold text-stone-900">
                  Tải ảnh trang phả cũ hoặc sổ viết tay
                </h2>
                <p className="text-xs text-stone-500 leading-relaxed">
                  AI sẽ bóc tách họ tên, đời thứ, năm sinh/mất, ngày giỗ Âm lịch và nơi an táng vào bảng nháp bên dưới để Ban Quản trị kiểm tra rồi mới ghi vào dữ liệu chính thức.
                </p>
              </div>

              <label className="block rounded-xl border border-dashed border-[#C8BFA9] bg-[#FAF8F4] p-5 text-center cursor-pointer hover:border-emerald-900 transition-colors">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleSelectOcrFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                {ocrImagePreview ? (
                  <img
                    src={ocrImagePreview}
                    alt="Trang gia phả cần số hóa"
                    className="max-h-52 mx-auto rounded-lg object-contain border border-[#E7E2D8]"
                  />
                ) : (
                  <div className="space-y-2 py-4">
                    <Upload className="w-7 h-7 text-emerald-900 mx-auto" aria-hidden="true" />
                    <p className="text-sm font-medium text-stone-800">
                      Chọn ảnh hoặc chụp trang gia phả giấy
                    </p>
                    <p className="text-xs text-stone-500">Hỗ trợ JPG, PNG, WebP (tối đa 7MB)</p>
                  </div>
                )}
              </label>

              <input
                type="text"
                value={ocrHint}
                onChange={(e) => setOcrHint(e.target.value)}
                placeholder="Gợi ý thêm cho AI (VD: Trang này thuộc Đời 11–12, Chi 2, quê Nghệ An)"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs"
              />

              <button
                type="button"
                disabled={!ocrImagePreview || ocrBusy}
                onClick={() => void handleRunAiOcr()}
                className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileScan className="w-4 h-4" aria-hidden="true" />
                <span>{ocrBusy ? 'AI đang đọc chữ và bóc tách...' : 'Phân tích ảnh bằng AI'}</span>
              </button>
            </div>

            {/* Option B: Instant Vietnamese Text / Zalo List Parser (works offline everywhere) */}
            <div className="rounded-2xl bg-white border border-[#E7E2D8] p-5 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-amber-800 inline-flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Cách 2 · Dán nhanh danh sách từ Zalo / Word / Excel (Chạy ngay ngoại tuyến)
                </p>
                <h2 className="font-serif text-lg font-semibold text-stone-900">
                  Tách danh sách thành viên tự động
                </h2>
                <p className="text-xs text-stone-500 leading-relaxed">
                  Mỗi người 1 dòng, ví dụ: <span className="font-mono">Đời 14 - Đinh Xuân Hùng (Nam, sn 1962, con ông Đinh Xuân Hòa, quê Bà Rịa)</span>
                </p>
              </div>

              <textarea
                rows={7}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`Đời thứ 13:\n1. Đinh Xuân Lợi (Nam, 1935 - 2010, giỗ 14/05 AL, an táng Nghĩa trang Long Điền)\n2. Nguyễn Thị Lan (Nữ, sn 1938, vợ ông Đinh Xuân Lợi)\nĐời thứ 14:\n- Đinh Xuân Minh (Nam, sn 1964, con ông Đinh Xuân Lợi, quê Bà Rịa)`}
                className="w-full p-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-mono leading-relaxed focus:outline-none focus:border-emerald-900"
              />

              <button
                type="button"
                disabled={pasteText.trim().length < 4}
                onClick={handleParseTextList}
                className="w-full min-h-[44px] px-4 rounded-xl border border-emerald-900 bg-emerald-950/[0.05] text-emerald-950 text-sm font-medium hover:bg-emerald-950/[0.1] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wand2 className="w-4 h-4" aria-hidden="true" />
                <span>Tách thành bảng kiểm duyệt</span>
              </button>
            </div>
          </div>

          {ocrError && (
            <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-3.5">
              {ocrError}
            </p>
          )}
          {ocrSummary && (
            <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
              {ocrSummary}
            </p>
          )}

          {/* Review & Approve Table */}
          {candidates.length > 0 && (
            <div className="rounded-2xl bg-white border border-[#E7E2D8] overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#EFECE4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-stone-900">
                    Bảng kiểm duyệt trước khi nhập Gia phả ({candidates.filter((c) => c.selected).length}/{candidates.length} được chọn)
                  </h3>
                  <p className="text-xs text-stone-500">
                    Sửa trực tiếp các ô nếu cần. Dữ liệu gốc sẽ không bị thay đổi cho đến khi Ban Quản trị bấm nút xác nhận nhập.
                  </p>
                </div>
                {canManage ? (
                  <button
                    type="button"
                    disabled={importingOcr || candidates.every((c) => !c.selected)}
                    onClick={() => void handleConfirmImportOcr()}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {importingOcr
                      ? 'Đang lưu vào Gia phả...'
                      : `Nhập ${candidates.filter((c) => c.selected).length} hồ sơ vào Gia phả`}
                  </button>
                ) : (
                  <span className="text-xs text-amber-800 font-medium">
                    Cần quyền Quản lý / Admin để ghi vào gia phả chính thức
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F4] border-b border-[#EFECE4] text-stone-500 font-semibold">
                      <th className="py-2.5 px-3 w-10">Chọn</th>
                      <th className="py-2.5 px-3">Họ và tên</th>
                      <th className="py-2.5 px-3">Giới tính</th>
                      <th className="py-2.5 px-3 w-20">Đời</th>
                      <th className="py-2.5 px-3 w-24">Năm sinh</th>
                      <th className="py-2.5 px-3 w-24">Giỗ ÂL</th>
                      <th className="py-2.5 px-3">Trạng thái</th>
                      <th className="py-2.5 px-3">Cha / Quê quán / Mộ phần</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {candidates.map((c) => (
                      <tr key={c.tempId} className={c.selected ? 'bg-white' : 'bg-stone-50 opacity-60'}>
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={c.selected}
                            onChange={(e) => updateCandidate(c.tempId, { selected: e.target.checked })}
                            className="w-4 h-4 accent-emerald-900"
                          />
                        </td>
                        <td className="py-2.5 px-3 min-w-[160px]">
                          <input
                            type="text"
                            value={c.fullName}
                            onChange={(e) => updateCandidate(c.tempId, { fullName: e.target.value })}
                            className="w-full px-2 py-1 rounded border border-[#DCD6CA] bg-[#FAF8F4] font-medium"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={c.gender}
                            onChange={(e) =>
                              updateCandidate(c.tempId, {
                                gender: e.target.value === 'female' ? 'female' : 'male',
                              })
                            }
                            className="px-2 py-1 rounded border border-[#DCD6CA] bg-[#FAF8F4]"
                          >
                            <option value="male">Nam</option>
                            <option value="female">Nữ</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={c.generation}
                            onChange={(e) =>
                              updateCandidate(c.tempId, {
                                generation: Math.min(30, Math.max(1, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-16 px-2 py-1 rounded border border-[#DCD6CA] bg-[#FAF8F4] font-mono"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            value={c.birthYear ?? ''}
                            onChange={(e) =>
                              updateCandidate(c.tempId, {
                                birthYear: e.target.value ? Number(e.target.value) : undefined,
                              })
                            }
                            placeholder="—"
                            className="w-20 px-2 py-1 rounded border border-[#DCD6CA] bg-[#FAF8F4] font-mono"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={c.lunarMemorialDate ?? ''}
                            onChange={(e) =>
                              updateCandidate(c.tempId, {
                                lunarMemorialDate: e.target.value || undefined,
                                isLiving: e.target.value ? false : c.isLiving,
                              })
                            }
                            placeholder="dd/mm"
                            className="w-20 px-2 py-1 rounded border border-[#DCD6CA] bg-[#FAF8F4] font-mono"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={c.isLiving ? 'living' : 'deceased'}
                            onChange={(e) =>
                              updateCandidate(c.tempId, { isLiving: e.target.value === 'living' })
                            }
                            className="px-2 py-1 rounded border border-[#DCD6CA] bg-[#FAF8F4]"
                          >
                            <option value="living">Còn sống</option>
                            <option value="deceased">Đã khuất</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3 min-w-[200px] text-stone-600">
                          {[
                            c.fatherName ? `Cha: ${c.fatherName}` : '',
                            c.spouseName ? `Vợ/Chồng: ${c.spouseName}` : '',
                            c.hometown ? `Quê: ${c.hometown}` : '',
                            c.burialPlace ? `Mộ: ${c.burialPlace}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
