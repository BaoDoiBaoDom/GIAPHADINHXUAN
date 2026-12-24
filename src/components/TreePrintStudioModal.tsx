import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, FileCode2, Image as ImageIcon, Printer, X } from 'lucide-react';
import type { TreeV2LayoutResult } from '../utils/treeV2';
import {
  ARCHIVAL_PAPER_PRESETS,
  renderTreeV2LayoutToArchivalSvg,
  type ArchivalPaperSize,
  type ArchivalPrintTheme,
} from '../utils/phase5Tools';

interface TreePrintStudioModalProps {
  layout: TreeV2LayoutResult;
  rootName: string;
  onClose: () => void;
  onExported?: (message: string) => void;
}

export const TreePrintStudioModal: React.FC<TreePrintStudioModalProps> = ({
  layout,
  rootName,
  onClose,
  onExported,
}) => {
  const [paperSize, setPaperSize] = useState<ArchivalPaperSize>('A3');
  const [theme, setTheme] = useState<ArchivalPrintTheme>('archival');
  const [showLegend, setShowLegend] = useState(true);
  const [customTitle, setCustomTitle] = useState(
    `PHẢ ĐỒ DÒNG HỌ ĐINH XUÂN · NHÁNH ${rootName.toUpperCase()}`
  );
  const [busyMode, setBusyMode] = useState<'svg' | 'png' | 'print' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const selectedPreset = useMemo(
    () => ARCHIVAL_PAPER_PRESETS.find((p) => p.id === paperSize) ?? ARCHIVAL_PAPER_PRESETS[0],
    [paperSize]
  );

  const dateLabel = useMemo(() => new Date().toLocaleDateString('vi-VN'), []);
  const dateStamp = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const svgMarkup = useMemo(
    () =>
      renderTreeV2LayoutToArchivalSvg({
        layout,
        title: customTitle.trim() || 'PHẢ ĐỒ DÒNG HỌ ĐINH XUÂN',
        subtitle: `Hiển thị ${layout.totalNodes} thành viên (${layout.maxRenderedDepth + 1} thế hệ) · Xuất ngày ${dateLabel}`,
        paperSize,
        theme,
        showLegend,
      }),
    [layout, customTitle, dateLabel, paperSize, theme, showLegend]
  );

  const previewDataUri = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`,
    [svgMarkup]
  );

  const handleDownloadSvg = () => {
    setBusyMode('svg');
    try {
      const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PHA_DO_DINH_XUAN_${paperSize.toUpperCase()}_${dateStamp}.svg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const msg = `Đã tải tệp Phả đồ Vector SVG (${selectedPreset.label}) — sắc nét mọi kích thước in ấn.`;
      setFeedback(msg);
      onExported?.(msg);
    } finally {
      setBusyMode(null);
    }
  };

  const handleDownloadPng = () => {
    setBusyMode('png');
    const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > 2600 ? 1.5 : 2;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('canvas-unavailable');
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) {
            handleDownloadSvg();
            return;
          }
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `PHA_DO_DINH_XUAN_${paperSize.toUpperCase()}_${dateStamp}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(pngUrl);
          const msg = `Đã tải ảnh Phả đồ PNG độ phân giải cao (${canvas.width}×${canvas.height} px).`;
          setFeedback(msg);
          onExported?.(msg);
          setBusyMode(null);
        }, 'image/png');
      } catch {
        handleDownloadSvg();
        setBusyMode(null);
      } finally {
        URL.revokeObjectURL(svgUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      handleDownloadSvg();
      setBusyMode(null);
    };
    img.src = svgUrl;
  };

  const handleDirectPrint = () => {
    setBusyMode('print');
    setFeedback('Đang mở hộp thoại in ấn / lưu PDF của trình duyệt...');
    window.setTimeout(() => {
      window.print();
      setBusyMode(null);
    }, 120);
  };

  return (
    <>
      {/* Dedicated Print-Only Full-Width Archival Canvas (No window.open) */}
      <div className="print-only w-full bg-white">
        <img
          src={previewDataUri}
          alt={customTitle}
          className="w-full h-auto object-contain"
        />
      </div>

      {/* Interactive Print Studio Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tree-print-studio-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="no-print fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      >
        <div className="w-full max-w-4xl bg-white border border-[#DED7C9] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="px-6 py-4 border-b border-[#E7E2D7] flex items-center justify-between gap-4 bg-[#FAF8F4]">
            <div>
              <h2
                id="tree-print-studio-title"
                className="font-serif text-xl font-semibold text-stone-900"
              >
                Xưởng In Ấn &amp; Xuất Phả Đồ Khổ Lớn
              </h2>
              <p className="text-xs text-stone-600 mt-0.5 tabular-nums">
                {layout.totalNodes} thành viên · {layout.maxRenderedDepth + 1} thế hệ · Vector sắc nét không vỡ hình
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng Xưởng In Ấn"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#DFD8CA] bg-white text-stone-600 hover:bg-stone-100 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Configuration Controls */}
            <div className="lg:col-span-5 space-y-5">
              <div>
                <label
                  htmlFor="print-custom-title"
                  className="block text-xs font-semibold text-stone-700 mb-1.5"
                >
                  Tiêu đề trang trọng trên bản in
                </label>
                <input
                  id="print-custom-title"
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  maxLength={120}
                  className="w-full rounded-xl border border-[#D8D1C4] bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-stone-700 mb-2">Khổ giấy &amp; Tỷ lệ xuất</p>
                <div className="grid grid-cols-2 gap-2">
                  {ARCHIVAL_PAPER_PRESETS.map((preset) => {
                    const active = paperSize === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setPaperSize(preset.id)}
                        className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-900 bg-emerald-50/70 text-emerald-950'
                            : 'border-[#E6E1D6] bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <div className="text-xs font-semibold">{preset.label}</div>
                        <div className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                          {preset.dimensionsLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-stone-500 mt-2 leading-relaxed">
                  {selectedPreset.note}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTheme('archival')}
                  className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    theme === 'archival'
                      ? 'border-emerald-900 bg-emerald-900 text-white'
                      : 'border-[#DFD8CA] bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  Giấy dó Á Đông
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('classic_bw')}
                  className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    theme === 'classic_bw'
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-[#DFD8CA] bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  Trắng đen in laser
                </button>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-stone-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showLegend}
                  onChange={(e) => setShowLegend(e.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 text-emerald-900 accent-emerald-900"
                />
                <span>Hiển thị thanh chú giải màu sắc (Nội tộc · Dâu/Rể · Huyết thống)</span>
              </label>

              {feedback && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-emerald-900/20 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950"
                >
                  <Check className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{feedback}</span>
                </div>
              )}
            </div>

            {/* Live Archival Preview */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs text-stone-600">
                <span className="font-semibold text-stone-800">Xem trước bố cục bản in</span>
                <span className="tabular-nums">
                  {selectedPreset.label} · {selectedPreset.dimensionsLabel}
                </span>
              </div>
              <div className="flex-1 min-h-[280px] rounded-2xl border border-[#E2DCCE] bg-[#F3EFE6] p-3 flex items-center justify-center overflow-hidden">
                <img
                  src={previewDataUri}
                  alt="Xem trước Phả đồ dòng họ Đinh Xuân"
                  className="max-h-[360px] w-auto max-w-full object-contain rounded-lg shadow-sm border border-[#DDD5C5] bg-white"
                />
              </div>

              {/* 3 Direct Export / Print Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busyMode !== null}
                  onClick={handleDownloadSvg}
                  data-testid="print-studio-svg-btn"
                  className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tải SVG In Khổ Lớn</span>
                </button>
                <button
                  type="button"
                  disabled={busyMode !== null}
                  onClick={handleDownloadPng}
                  data-testid="print-studio-png-btn"
                  className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-emerald-900/30 bg-emerald-50 text-emerald-950 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tải Ảnh PNG 2×</span>
                </button>
                <button
                  type="button"
                  disabled={busyMode !== null}
                  onClick={handleDirectPrint}
                  data-testid="print-studio-pdf-btn"
                  className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#D8D1C4] bg-white text-stone-800 text-xs font-semibold hover:bg-stone-50 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>In / Lưu PDF</span>
                </button>
              </div>
              <p className="text-[11px] text-stone-500">
                Mẹo in nhà thờ họ: chọn khổ A2/A1 rồi tải <strong>SVG In Khổ Lớn</strong> gửi tiệm in để chữ và đường nối sắc nét tuyệt đối.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
