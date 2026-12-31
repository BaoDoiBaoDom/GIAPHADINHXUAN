import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CloudCog,
  Code2,
  Copy,
  HardDrive,
  ShieldCheck,
} from 'lucide-react';
import {
  CLOUDFLARE_R2_WORKER_SNIPPET,
  MEDIA_UPLOAD_ENDPOINT_SETTING_KEY,
  R2_PUBLIC_BASE_SETTING_KEY,
  checkR2WorkerHealth,
  detectR2ConfigMismatch,
  formatStorageBytes,
  type MediaStorageConfig,
  type R2WorkerHealthStatus,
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
  const [testing, setTesting] = useState(false);
  const [healthStatus, setHealthStatus] = useState<R2WorkerHealthStatus | null>(null);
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
          ? 'Đã lưu cấu hình Cloudflare R2! Từ nay ảnh sẽ tự nén HD WebP (~250 KB) và lưu thẳng lên R2 (trần miễn phí 8.5 GB).'
          : 'Đã lưu cấu hình kho lưu trữ (đang dùng chế độ nén WebP tự động).'
      );
      onClose?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu cấu hình R2 lúc này.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setErrorMsg(null);
    const targetEp = draftUploadEp.trim();
    if (!targetEp) {
      setErrorMsg('Hãy dán đường dẫn Worker R2 vào ô MediaUploadEndpoint trước khi kiểm tra.');
      return;
    }
    setTesting(true);
    try {
      const status = await checkR2WorkerHealth(targetEp, draftR2Base.trim());
      setHealthStatus(status);
    } finally {
      setTesting(false);
    }
  };

  const liveMismatchWarning = detectR2ConfigMismatch(draftR2Base, draftUploadEp);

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
            <span>Cấu hình Kho ảnh Cloudflare R2 (Tối ưu 100% Free)</span>
          </h3>
          <p className="text-xs text-stone-600">
            Dùng lại chính Bucket R2 bản GAS (<code className="font-mono text-[11px] bg-stone-100 px-1 rounded">HienThiR2Url</code>). Ảnh tự nén HD WebP (~250 KB) lưu được ~40.000 ảnh miễn phí; Video dài dùng YouTube/Google Drive.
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
              ? 'Đã có link xem R2 · Chưa nối Worker tải'
              : 'Chưa nối R2 (nén WebP mặc định)'}
        </span>
      </div>

      {/* Free-Tier Guard Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-lg border border-emerald-900/15 bg-emerald-50/50 px-3 py-2 text-emerald-950">
          <strong className="block">Nén HD WebP trước khi đẩy</strong>
          <span className="text-stone-600">Tới 2400px (Đại diện 720px) · ~50–650 KB/ảnh</span>
        </div>
        <div className="rounded-lg border border-emerald-900/15 bg-emerald-50/50 px-3 py-2 text-emerald-950">
          <strong className="block">Khóa trần cứng 8.5 GB / 10 GB</strong>
          <span className="text-stone-600">Worker tự dừng trước mốc tính phí (0đ phát sinh)</span>
        </div>
        <div className="rounded-lg border border-amber-900/20 bg-amber-50/50 px-3 py-2 text-amber-950">
          <strong className="block">Tự phát ảnh /file/ &amp; Bảo vệ RS256</strong>
          <span className="text-stone-600">Worker v2.0 chống lỗi xem trước; Video dán YouTube/Drive</span>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 font-medium">
          {errorMsg}
        </div>
      )}

      {(healthStatus?.configWarning || liveMismatchWarning) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{healthStatus?.configWarning || liveMismatchWarning}</span>
        </div>
      )}

      {/* Live Free-Tier Quota Bar after Test */}
      {healthStatus && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-2 ${
            healthStatus.ok
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
              : 'border-rose-200 bg-rose-50/70 text-rose-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-medium">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{healthStatus.message}</span>
            </span>
            {healthStatus.ok && (
              <span className="font-mono text-[11px] font-semibold tabular-nums shrink-0">
                {healthStatus.percentUsed}%
              </span>
            )}
          </div>
          {healthStatus.ok && (
            <div className="space-y-1">
              <div className="w-full h-2 rounded-full bg-white/80 border border-emerald-900/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    healthStatus.percentUsed >= 85
                      ? 'bg-rose-600'
                      : healthStatus.percentUsed >= 65
                        ? 'bg-amber-600'
                        : 'bg-emerald-700'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(2, healthStatus.percentUsed))}%` }}
                />
              </div>
              <p className="text-[11px] text-emerald-900/80 tabular-nums">
                Còn trống {formatStorageBytes(healthStatus.remainingBytes)} trong trần an toàn{' '}
                {formatStorageBytes(healthStatus.capBytes)} (gói Free Cloudflare: 10 GB · 0đ băng thông).
              </p>
            </div>
          )}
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
            placeholder="https://pub-xxxx.r2.dev hoặc tên miền R2 cũ của GAS"
            className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] focus:bg-white text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
          />
          <span className="block text-[11px] text-stone-500">
            Giữ nguyên tên miền R2 cũ của bản GAS để không mất ảnh cũ.
          </span>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-stone-700">
            Endpoint tải lên R2 Worker (<span className="font-mono text-[11px]">MediaUploadEndpoint</span>)
          </span>
          <input
            type="url"
            value={draftUploadEp}
            onChange={(e) => setDraftUploadEp(e.target.value)}
            placeholder="https://tocpha-r2-upload.yourname.workers.dev"
            className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] focus:bg-white text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
          />
          <span className="block text-[11px] text-stone-500">
            URL Worker miễn phí đã gắn R2 Bucket Binding và khóa trần 8.5 GB.
          </span>
        </label>
      </div>

      <div className="rounded-lg bg-[#FAF8F4] border border-[#E6E1D6] px-3 py-2 text-[11px] text-stone-700 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-900 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          <strong>Bảo mật:</strong> Không bao giờ lưu Access Key / Secret Key R2 trên trình duyệt. Khi tải lên, ứng dụng tự gửi kèm Firebase ID Token (<code className="font-mono bg-white px-1 rounded border border-[#E6E1D6]">Authorization: Bearer</code>) để Worker chỉ nhận ảnh từ thành viên đã đăng nhập dự án <code className="font-mono">thai-f992a</code>.
        </span>
      </div>

      {/* Collapsible 4-Step Guide & Hard-Capped Worker Code */}
      <div className="border-t border-[#EFECE4] pt-2.5">
        <button
          type="button"
          onClick={() => setShowWorkerGuide((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 hover:underline cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {showWorkerGuide
              ? 'Ẩn hướng dẫn & Mã nguồn Cloudflare R2 Worker (Chống phát sinh phí)'
              : 'Xem hướng dẫn 4 bước & Mã nguồn Cloudflare R2 Worker (Chống phát sinh phí 8.5 GB)'}
          </span>
        </button>

        {showWorkerGuide && (
          <div className="mt-2.5 space-y-2.5">
            <ol className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3.5 text-xs text-stone-800 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Vào <strong>Cloudflare Dashboard → Workers &amp; Pages → Create → Create Worker</strong> (đặt tên VD: <code className="font-mono bg-white px-1 rounded">tocpha-r2-upload</code>) rồi bấm <strong>Deploy</strong>.
              </li>
              <li>
                Bấm <strong>Edit code</strong>, dán toàn bộ mã nguồn bên dưới vào file <code className="font-mono bg-white px-1 rounded">worker.js</code> và bấm <strong>Deploy</strong>.
              </li>
              <li>
                Vào tab <strong>Settings → Bindings → Add → R2 bucket</strong>: đặt <em>Variable name</em> = <code className="font-mono bg-white px-1 rounded">R2_BUCKET</code> và chọn <strong>đúng Bucket R2 cũ của bản GAS</strong>.
              </li>
              <li>
                Vào <strong>Settings → Variables and Secrets → Add</strong> thêm 3 biến: <code className="font-mono bg-white px-1 rounded">PUBLIC_BASE_URL</code> (tên miền <code className="font-mono">https://pub-xxxx.r2.dev</code> đã bật Public Access — hoặc để trống để Worker v2.0 tự phát ảnh trực tiếp qua <code className="font-mono">/file/</code>), <code className="font-mono bg-white px-1 rounded">FIREBASE_PROJECT_ID</code> = <code className="font-mono bg-white px-1 rounded">thai-f992a</code>, và <code className="font-mono bg-white px-1 rounded">FREE_TIER_CAP_GB</code> = <code className="font-mono bg-white px-1 rounded">8.5</code>. Xong dán URL Worker vào ô trên và bấm <strong>Kiểm tra kết nối</strong>!
              </li>
            </ol>

            <div className="rounded-xl border border-[#D8D1C4] bg-stone-950 text-stone-100 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-stone-900 border-b border-stone-800">
                <span className="text-[11px] font-mono text-stone-300">
                  worker.js v2.0 · GET /file/ + RS256 Firebase JWKS + Trần 8.5 GB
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
              <pre className="p-3 text-[11px] font-mono overflow-x-auto leading-relaxed max-h-64">
                {CLOUDFLARE_R2_WORKER_SNIPPET}
              </pre>
            </div>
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
        <button
          type="button"
          disabled={testing || !draftUploadEp.trim()}
          onClick={() => void handleTestConnection()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-900/30 bg-emerald-50 text-emerald-950 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
        >
          <Activity className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{testing ? 'Đang kiểm tra...' : 'Kiểm tra kết nối & Dung lượng'}</span>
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
