import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Gauge,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  Album,
  ChronicleChapter,
  ClanEvent,
  ClanSetting,
  ClanTag,
  LineageInfo,
  Marriage,
  MediaItem,
  Member,
  MemberPrivatePii,
  TagAssignment,
} from '../types/genealogy';
import { buildBackupJsonV42, runGenealogyHealthCheck } from '../utils/phase3Tools';
import {
  exportGenealogyToGedcom,
  exportMembersToCsv,
  parseGedcomToBundle,
} from '../utils/phase4Tools';
import {
  generateSyntheticClanDataset,
  runPerformanceBenchmarkSuite,
  type PerformanceBenchmarkReport,
} from '../utils/phase5Tools';

interface AdminHealthBackupPanelProps {
  members: Member[];
  marriages: Marriage[];
  tags: ClanTag[];
  tagAssignments: TagAssignment[];
  albums: Album[];
  media: MediaItem[];
  events: ClanEvent[];
  chronicles: ChronicleChapter[];
  settings: ClanSetting[];
  privatePiiMap: Record<string, MemberPrivatePii>;
  lineageMap: Record<string, LineageInfo>;
  isAdmin: boolean;
  canManage?: boolean;
  showSystemConfig?: boolean;
  onSaveSetting: (setting: ClanSetting) => Promise<void>;
  onImportGedcom?: (parsed: { members: Member[]; marriages: Marriage[] }) => Promise<void>;
  onNotify: (message: string) => void;
}

export const AdminHealthBackupPanel: React.FC<AdminHealthBackupPanelProps> = ({
  members,
  marriages,
  tags,
  tagAssignments,
  albums,
  media,
  events,
  chronicles,
  settings,
  privatePiiMap,
  lineageMap,
  isAdmin,
  canManage = isAdmin,
  showSystemConfig = false,
  onSaveSetting,
  onImportGedcom,
  onNotify,
}) => {
  const [checkNonce, setCheckNonce] = useState(0);
  const [includePiiInBackup, setIncludePiiInBackup] = useState(false);
  const [gedcomRawText, setGedcomRawText] = useState('');
  const [importingGedcom, setImportingGedcom] = useState(false);

  const [clanTitleDraft, setClanTitleDraft] = useState(
    settings.find((s) => s.key === 'TenDongHo')?.value ?? 'Dòng họ Đinh Xuân'
  );
  const [taglineDraft, setTaglineDraft] = useState(
    settings.find((s) => s.key === 'KhauHieu')?.value ??
      'Cây có gốc, nước có nguồn — Lưu truyền thế thứ muôn đời'
  );
  const [trashDaysDraft, setTrashDaysDraft] = useState(
    settings.find((s) => s.key === 'SoNgayLuuThungRac')?.value ?? '30'
  );
  const [defaultTreeModeDraft, setDefaultTreeModeDraft] = useState<'v1' | 'v2'>(
    settings.find((s) => s.key === 'DefaultTreeMode')?.value === 'v1' ? 'v1' : 'v2'
  );
  const [savingCfg, setSavingCfg] = useState(false);
  const [perfReport, setPerfReport] = useState<PerformanceBenchmarkReport | null>(null);
  const [perfMode, setPerfMode] = useState<'synthetic500' | 'live'>('synthetic500');

  const handleRunPerfBenchmark = (mode: 'synthetic500' | 'live') => {
    setPerfMode(mode);
    const dataset =
      mode === 'synthetic500'
        ? generateSyntheticClanDataset(500)
        : {
            members,
            marriages,
            tags,
            tagAssignments,
            albums,
            media,
            events,
            chronicles,
          };
    const result = runPerformanceBenchmarkSuite(dataset);
    setPerfReport(result);
    onNotify(
      `Đã hoàn tất đo hiệu năng (${result.memberCount} hồ sơ): ${result.passedCount}/${result.totalChecks} đạt chuẩn trong ${result.totalMs} ms.`
    );
  };

  const report = useMemo(() => {
    void checkNonce;
    return runGenealogyHealthCheck({
      members,
      marriages,
      tags,
      tagAssignments,
      albums,
      media,
      events,
      chronicles,
      lineageMap,
    });
  }, [
    checkNonce,
    members,
    marriages,
    tags,
    tagAssignments,
    albums,
    media,
    events,
    chronicles,
    lineageMap,
  ]);

  const gedcomPreview = useMemo(() => {
    if (!gedcomRawText.trim()) return null;
    return parseGedcomToBundle(gedcomRawText);
  }, [gedcomRawText]);

  const triggerDownload = (content: string, mime: string, filename: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackup = () => {
    const json = buildBackupJsonV42({
      members,
      marriages,
      tags,
      tagAssignments,
      albums,
      media,
      events,
      chronicles,
      settings,
      privatePiiMap,
      includePii: isAdmin && includePiiInBackup,
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      json,
      'application/json;charset=utf-8',
      `CSDL_GIA_PHA_DINH_XUAN_v42_${dateStamp}${
        isAdmin && includePiiInBackup ? '_FULL_PII' : '_PUBLIC'
      }.json`
    );
    onNotify(
      isAdmin && includePiiInBackup
        ? 'Đã tải bản sao lưu v4.2 đầy đủ (bao gồm PII nội bộ — vui lòng lưu trữ bảo mật).'
        : 'Đã tải bản sao lưu chuẩn Schema v4.2 (đã ẩn toàn bộ PII nhạy cảm).'
    );
  };

  const handleDownloadCsv = () => {
    const csv = exportMembersToCsv(members, lineageMap);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      csv,
      'text/csv;charset=utf-8',
      `DANH_SACH_THANH_VIEN_DINH_XUAN_${dateStamp}.csv`
    );
    onNotify('Đã xuất bảng Excel CSV chuẩn UTF-8 BOM (mở trực tiếp trên Microsoft Excel không lỗi dấu tiếng Việt).');
  };

  const handleDownloadGedcom = () => {
    const ged = exportGenealogyToGedcom(members, marriages, clanTitleDraft || 'Đinh Xuân Tộc Phả');
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      ged,
      'text/plain;charset=utf-8',
      `DINH_XUAN_TOC_PHA_${dateStamp}.ged`
    );
    onNotify('Đã xuất tệp GEDCOM 5.5.1 (.ged) tương thích chuẩn gia phả quốc tế.');
  };

  const handleGedcomFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setGedcomRawText(String(reader.result ?? ''));
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmGedcomImport = async () => {
    if (!gedcomPreview || gedcomPreview.members.length === 0 || !onImportGedcom) return;
    setImportingGedcom(true);
    try {
      await onImportGedcom({
        members: gedcomPreview.members,
        marriages: gedcomPreview.marriages,
      });
      onNotify(
        `Đã nhập và gộp thành công ${gedcomPreview.members.length} thành viên cùng ${gedcomPreview.marriages.length} quan hệ hôn nhân từ GEDCOM 5.5.1.`
      );
      setGedcomRawText('');
    } finally {
      setImportingGedcom(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      const clampedDays = Math.max(7, Math.min(365, Number(trashDaysDraft) || 30));
      await onSaveSetting({
        key: 'TenDongHo',
        value: clanTitleDraft.trim() || 'Dòng họ Đinh Xuân',
        visibility: 'public',
      });
      await onSaveSetting({
        key: 'KhauHieu',
        value: taglineDraft.trim(),
        visibility: 'public',
      });
      await onSaveSetting({
        key: 'SoNgayLuuThungRac',
        value: String(clampedDays),
        visibility: 'public',
      });
      await onSaveSetting({
        key: 'DefaultTreeMode',
        value: defaultTreeModeDraft,
        visibility: 'public',
      });
      setTrashDaysDraft(String(clampedDays));
      onNotify('Đã lưu Cấu hình Dòng họ (bảng CauHinh).');
    } finally {
      setSavingCfg(false);
    }
  };

  const allPassed = report.passCount === report.totalCount;

  return (
    <div className="space-y-5">
      {/* 1. 7-Point Production Health Check */}
      <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-900" aria-hidden="true" />
              <h3 className="font-serif text-lg font-semibold text-stone-900">
                Kiểm tra Toàn vẹn Dữ liệu Phả hệ (7 Hạng mục)
              </h3>
            </div>
            <p className="text-xs text-stone-600">
              Kế thừa quy trình kiểm thử <span className="font-mono">runProductionHealthCheck()</span> cho đồ thị Cha/Mẹ, Hôn nhân, Thẻ 2 trục, Kho Ảnh/Video V4 và Mộ phần.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-lg text-xs font-semibold tabular-nums ${
                allPassed
                  ? 'bg-emerald-900 text-white'
                  : 'bg-amber-900 text-white'
              }`}
            >
              {report.passCount}/{report.totalCount} PASS
            </span>
            <button
              type="button"
              onClick={() => {
                setCheckNonce((n) => n + 1);
                onNotify(`Đã chạy lại kiểm tra 7 hạng mục: ${report.passCount}/${report.totalCount} PASS.`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chạy lại</span>
            </button>
          </div>
        </div>

        <ul className="divide-y divide-[#EFECE4]">
          {report.checks.map((item) => (
            <li key={item.id} className="py-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                {item.status === 'PASS' ? (
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="w-4 h-4 text-amber-800 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-stone-900">{item.title}</p>
                  <p className="text-xs text-stone-600 mt-0.5">{item.detail}</p>
                </div>
              </div>
              <span
                className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded shrink-0 ${
                  item.status === 'PASS'
                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-900/20'
                    : 'bg-amber-50 text-amber-950 border border-amber-900/25'
                }`}
              >
                {item.status}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* 1b. On-Demand Quantitative Performance Benchmark (Tucked in collapsible technical drawer) */}
      <details
        data-testid="perf-benchmark-section"
        className="bg-white border border-[#E6E1D6] rounded-xl p-4 sm:p-5 group"
      >
        <summary className="flex flex-wrap items-center justify-between gap-2 cursor-pointer list-none select-none">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-emerald-900 shrink-0" aria-hidden="true" />
            <span className="font-serif text-base font-semibold text-stone-900">
              Công cụ kiểm thử hiệu năng kỹ thuật (500 hồ sơ)
            </span>
          </div>
          <span className="text-xs text-stone-500 group-open:hidden">Mở rộng ▾</span>
          <span className="text-xs text-stone-500 hidden group-open:inline">Thu gọn ▴</span>
        </summary>

        <div className="pt-4 mt-3 border-t border-[#EFECE4] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-stone-600">
              Đo trực tiếp thời gian xử lý thực tế (ms) cho 7 thuật toán cốt lõi trên tập dữ liệu giả lập 500 thành viên hoặc dữ liệu hiện tại.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleRunPerfBenchmark('synthetic500')}
                className="px-3.5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
              >
                Chạy đo tải 500 hồ sơ
              </button>
              <button
                type="button"
                onClick={() => handleRunPerfBenchmark('live')}
                className="px-3.5 py-2 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-stone-800 text-xs font-medium hover:bg-stone-100 cursor-pointer"
              >
                Đo dữ liệu hiện tại ({members.filter((m) => !m.isDeleted).length})
              </button>
            </div>
          </div>

        {perfReport && (
          <div className="space-y-3 border-t border-[#EFECE4] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-700 bg-[#FAF8F4] border border-[#E6E1D6] rounded-lg px-3.5 py-2.5 tabular-nums">
              <span>
                Tập đo:{' '}
                <strong className="text-stone-900">
                  {perfMode === 'synthetic500' ? 'Giả lập quy mô lớn' : 'Dữ liệu dòng họ hiện tại'}
                </strong>{' '}
                ({perfReport.memberCount} thành viên · {perfReport.marriageCount} hôn nhân)
              </span>
              <span className="font-mono font-semibold text-emerald-950">
                {perfReport.passedCount}/{perfReport.totalChecks} PASS · Tổng {perfReport.totalMs} ms
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E1D6] text-stone-500">
                    <th className="py-2 pr-3 font-medium">Thuật toán</th>
                    <th className="py-2 px-2 font-medium">Kết quả kiểm chứng</th>
                    <th className="py-2 px-2 font-medium text-right">Thực đo</th>
                    <th className="py-2 pl-2 font-medium text-right">Ngưỡng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {perfReport.metrics.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-3 font-medium text-stone-900">{m.label}</td>
                      <td className="py-2.5 px-2 text-stone-600">{m.detail}</td>
                      <td className="py-2.5 px-2 text-right font-mono font-semibold tabular-nums text-stone-900">
                        {m.durationMs} ms
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            m.passed
                              ? 'bg-emerald-50 text-emerald-900 border border-emerald-900/20'
                              : 'bg-amber-50 text-amber-950 border border-amber-900/25'
                          }`}
                        >
                          {m.passed ? 'PASS' : 'CHẬM'} (&le;{m.budgetMs}ms)
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </div>
      </details>

      {/* 2. Export JSON v4.2, Excel CSV (UTF-8 BOM) & GEDCOM 5.5.1 */}
      <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="font-serif text-lg font-semibold text-stone-900">
            Xuất Sao lưu v4.2, Excel CSV & Chuẩn Quốc tế GEDCOM 5.5.1
          </h3>
          <p className="text-xs text-stone-600">
            Hỗ trợ trọn bộ định dạng trao đổi dữ liệu gia phả: JSON Schema v4.2 (9 bảng), bảng Excel CSV UTF-8 BOM và GEDCOM 5.5.1 (.ged).
          </p>
        </div>

        <div className="bg-[#FAF8F4] border border-[#E6E1D6] rounded-xl p-4 space-y-3.5">
          <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={isAdmin && includePiiInBackup}
              onChange={(e) => setIncludePiiInBackup(e.target.checked)}
              className="w-4 h-4 accent-amber-900"
            />
            <span>
              Bao gồm dữ liệu PII nội bộ khi xuất JSON v4.2 (SĐT, Gmail, CCCD, Địa chỉ) — mặc định tắt để bảo mật
              {!isAdmin ? ' (chỉ mở khi đăng nhập Quản trị)' : ''}
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Tải Sao lưu JSON v4.2</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D8D1C4] bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-900" aria-hidden="true" />
              <span>Xuất Excel CSV (UTF-8 BOM)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadGedcom}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D8D1C4] bg-white text-stone-800 text-xs font-medium hover:bg-stone-50 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-amber-900" aria-hidden="true" />
              <span>Xuất GEDCOM 5.5.1 (.ged)</span>
            </button>
          </div>
        </div>

        {/* Import GEDCOM 5.5.1 */}
        {canManage && onImportGedcom && (
          <div className="border-t border-[#EFECE4] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-stone-900">
                  Nhập tệp GEDCOM 5.5.1 (.ged) từ phần mềm gia phả khác
                </p>
                <p className="text-xs text-stone-500">
                  Tự động đọc thẻ INDI / FAM, quy đổi Họ Tên, ngày sinh/mất, hôn nhân và tính số đời theo cây gốc.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chọn tệp .ged</span>
                <input
                  type="file"
                  accept=".ged,.gedcom,.txt"
                  onChange={handleGedcomFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <textarea
              rows={3}
              value={gedcomRawText}
              onChange={(e) => setGedcomRawText(e.target.value)}
              placeholder="Hoặc dán trực tiếp nội dung tệp GEDCOM 5.5.1 (0 HEAD ... 0 @I1@ INDI ... 0 TRLR)..."
              className="w-full p-2.5 rounded-lg border border-[#D8D1C4] text-xs font-mono"
            />

            {gedcomPreview && (
              <div className="rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-stone-700 space-y-0.5">
                  <p className="font-semibold text-stone-900">
                    Bản xem trước GEDCOM: {gedcomPreview.members.length} thành viên ·{' '}
                    {gedcomPreview.marriages.length} quan hệ hôn nhân
                  </p>
                  {gedcomPreview.warnings.length > 0 && (
                    <p className="text-amber-900">{gedcomPreview.warnings[0]}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={importingGedcom || gedcomPreview.members.length === 0}
                  onClick={handleConfirmGedcomImport}
                  className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {importingGedcom
                    ? 'Đang nhập GEDCOM...'
                    : `Nạp & Gộp ${gedcomPreview.members.length} hồ sơ GEDCOM`}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. System Config (Sheet CauHinh — Admin only) */}
      {showSystemConfig && isAdmin && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4"
        >
        <div className="flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-emerald-900" aria-hidden="true" />
          <h3 className="font-serif text-lg font-semibold text-stone-900">
            Cấu hình Chung Hệ thống (Bảng CauHinh)
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="space-y-1">
            <label htmlFor="cfg-clan" className="block text-xs font-medium text-stone-700">
              Tên dòng họ (TenDongHo)
            </label>
            <input
              id="cfg-clan"
              type="text"
              value={clanTitleDraft}
              onChange={(e) => setClanTitleDraft(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="cfg-tagline" className="block text-xs font-medium text-stone-700">
              Khẩu hiệu / Gia huấn (KhauHieu)
            </label>
            <input
              id="cfg-tagline"
              type="text"
              value={taglineDraft}
              onChange={(e) => setTaglineDraft(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="cfg-trashdays" className="block text-xs font-medium text-stone-700">
              Lưu Thùng rác (ngày)
            </label>
            <input
              id="cfg-trashdays"
              type="number"
              min={7}
              max={365}
              value={trashDaysDraft}
              onChange={(e) => setTrashDaysDraft(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="cfg-default-tree" className="block text-xs font-medium text-stone-700">
              Phả đồ mở mặc định (DefaultTreeMode)
            </label>
            <select
              id="cfg-default-tree"
              value={defaultTreeModeDraft}
              onChange={(e) =>
                setDefaultTreeModeDraft(e.target.value === 'v1' ? 'v1' : 'v2')
              }
              className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-sm"
            >
              <option value="v2">Phả đồ toàn họ (Vector)</option>
              <option value="v1">Cây 5 đời (Nội – Ngoại)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 text-xs text-stone-500">
          <span>
            SchemaVersion: <strong className="font-mono text-stone-800">4.2</strong> · Tổng khóa cấu hình: {Math.max(settings.length, 1)}
          </span>
          <button
            type="submit"
            disabled={savingCfg || !isAdmin}
            className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
          >
            {savingCfg ? 'Đang lưu...' : 'Lưu cấu hình'}
          </button>
        </div>
      </form>
      )}
    </div>
  );
};

