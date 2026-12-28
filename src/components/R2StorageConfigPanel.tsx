import React, { useEffect, useState } from 'react';
import { Check, CloudCog, Code2, Copy, ShieldCheck } from 'lucide-react';
import {
  CLOUDFLARE_R2_WORKER_SNIPPET,
  MEDIA_UPLOAD_ENDPOINT_SETTING_KEY,
  R2_PUBLIC_BASE_SETTING_KEY,
  type MediaStorageConfig,
} from '../utils/mediaTools';

interface R2StorageConfigPanelProps {
  storageConfig?: MediaStorageConfig;
  onSaveSetting: (key: string, value: string) => Promise<void>;
  onClose?: () => void;
  onSavedFeedback?: (msg: string) => void;
}

export const R2StorageConfigPanel: React.FC<R2StorageConfigPanelProps> = ({
  storageConfig,
  onSaveSetting,
  onClose,
  onSavedFeedback,
}) => {
  const [draftR2Base, setDraftR2Base] = useState(storageConfig?.r2PublicBaseUrl ?? '');
  const [draftUploadEp, setDraftUploadEp] = useState(storageConfig?.uploadEndpointUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [showWorkerGuide, setShowWorkerGuide] = useState(false);
  const [copiedWorker, setCopiedWorker] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraftR2Base(storageConfig?.r2PublicBaseUrl ?? '');
    setDraftUploadEp(storageConfig?.uploadEndpointUrl ?? '');
  }, [storageConfig?.r2PublicBaseUrl, storageConfig?.uploadEndpointUrl]);

  const isConnected = Boolean(storageConfig?.uploadEndpointUrl);
  const hasPublicBase = Boolean(storageConfig?.r2PublicBaseUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanBase = draftR2Base.trim().replace(/\/+$/, '');
    const cleanEp = draftUploadEp.trim();

    if (cleanBase && !/^https:\/\//i.test(cleanBase)) {
      setErrorMsg('Tên miền R2 (HienThiR2Url) phải bắt đầu bằng https://');
      return;
    }
    if (cleanEp && !/^https:\/\//i.test(cleanEp)) {
      setErrorMsg('Endpoint tải lên (MediaUploadEndpoint) phải bắt đầu bằng https://');
      return;
    }

    setSaving(true);
    try {
      await onSaveSetting(R2_PUBLIC_BASE_SETTING_KEY, cleanBase);
      await onSaveSetting(MEDIA_UPLOAD_ENDPOINT_SETTING_KEY, cleanEp);
      onSavedFeedback?.(
        cleanEp
          ? 'Đã lưu cấu hình Cloudflare R2! Từ nay ảnh & video tải lên sẽ đẩy thẳng lên R2.'
          : 'Đã lưu cấu hình kho lưu trữ (đang dùng chế độ nén WebP tự động).'
      );
      onClose?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu cấu hình R2 lúc này.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(CLOUDFLARE_R2_WORKER_SNIPPET);
      setCopiedWorker(true);
      window.setTimeout(() => setCopiedWorker(false), 2500);
    } catch {
      // Clipboard blocked in restricted browser
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-emerald-900/25 rounded-xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="font-serif text-base font-semibold text-stone-900 flex items-center gap-2">
            <CloudCog className="w-4 h-4 text-emerald-900 shrink-0" aria-hidden="true" />
            <span>Cấu hình tải ảnh Cloudflare R2 / GAS Bridge</span>
          </h3>
          <p className="text-xs text-stone-600">
            Tương thích hoàn toàn với khóa cài đặt bản GAS (<code className="font-mono text-[11px] bg-stone-100 px-1 rounded">HienThiR2Url</code> &amp;{' '}
            <code className="font-mono text-[11px] bg-stone-100 px-1 rounded">MediaUploadEndpoint</code>).
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border shrink-0 ${
            isConnected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : hasPublicBase
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-stone-100 border-stone-200 text-stone-700'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected ? 'bg-emerald-600' : hasPublicBase ? 'bg-amber-500' : 'bg-stone-400'
            }`}
          />
          {isConnected
            ? 'Đã nối Endpoint tải R2'
            : hasPublicBase
              ? 'Chỉ mới có tên miền xem R2'
              : 'Chưa nối R2 (nén WebP mặc định)'}
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-stone-700">
            Tên miền công khai Cloudflare R2 (<span className="font-mono text-[11px]">HienThiR2Url</span>)
          </span>
          <input
            type="url"
            value={draftR2Base}
            onChange={(e) => setDraftR2Base(e.target.value)}
            placeholder="https://pub-xxxx.r2.dev hoặc https://media.dinhxuan.vn"
            className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] focus:bg-white text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
          />
          <span className="block text-[11px] text-stone-500">
            Dùng để hiển thị các tệp ảnh R2 cũ/mới (giống cấu hình bản GAS).
          </span>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-stone-700">
            Endpoint tải lên R2 Worker / GAS Bridge (<span className="font-mono text-[11px]">MediaUploadEndpoint</span>)
          </span>
          <input
            type="url"
            value={draftUploadEp}
            onChange={(e) => setDraftUploadEp(e.target.value)}
            placeholder="https://tocpha-r2-upload.yourname.workers.dev"
            className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] focus:bg-white text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
          />
          <span className="block text-[11px] text-stone-500">
            Nhận <code className="font-mono">POST multipart/form-data</code> (trường <code className="font-mono">file</code>), trả JSON <code className="font-mono">{'{ "url": "https://..." }'}</code>.
          </span>
        </label>
      </div>

      <div className="rounded-lg bg-[#FAF8F4] border border-[#E6E1D6] px-3 py-2 text-[11px] text-stone-700 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-900 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          <strong>Bảo mật:</strong> Hệ thống không bao giờ lưu khóa bí mật R2 lên trình duyệt. Khi tải lên, ứng dụng tự động gửi kèm Firebase ID Token qua header{' '}
          <code className="font-mono bg-white px-1 rounded border border-[#E6E1D6]">Authorization: Bearer</code> để Worker xác thực người đăng.
        </span>
      </div>

      {/* Collapsible Worker Code Snippet */}
      <div className="border-t border-[#EFECE4] pt-2.5">
        <button
          type="button"
          onClick={() => setShowWorkerGuide((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {showWorkerGuide
              ? 'Ẩn mã nguồn Cloudflare R2 Worker mẫu'
              : 'Xem mã nguồn Cloudflare R2 Worker mẫu (copy dán 1 phút)'}
          </span>
        </button>

        {showWorkerGuide && (
          <div className="mt-2.5 rounded-xl border border-[#D8D1C4] bg-stone-950 text-stone-100 overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 bg-stone-900 border-b border-stone-800">
              <span className="text-[11px] font-mono text-stone-300">
                worker.js · Cloudflare Workers + R2 Binding
              </span>
              <button
                type="button"
                onClick={() => void handleCopySnippet()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-800 hover:bg-emerald-700 text-white text-[11px] font-medium cursor-pointer"
              >
                {copiedWorker ? (
                  <>
                    <Check className="w-3 h-3" aria-hidden="true" />
                    <span>Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>Sao chép mã</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3 text-[11px] font-mono overflow-x-auto leading-relaxed max-h-56">
              {CLOUDFLARE_R2_WORKER_SNIPPET}
            </pre>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Đang lưu...' : 'Lưu cấu hình R2'}
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Đóng
          </button>
        )}
      </div>
    </form>
  );
};
