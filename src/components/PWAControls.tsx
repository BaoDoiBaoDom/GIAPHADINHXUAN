import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-emerald-900 hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0 min-h-[36px] px-1 cursor-pointer"
      >
        {isIOS ? <Smartphone className="w-4 h-4" aria-hidden="true" /> : <Download className="w-4 h-4" aria-hidden="true" />}
        <span className="sm:hidden">Cài PWA</span>
        <span className="hidden sm:inline">Cài ứng dụng PWA</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E1D6] p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <h3 id="pwa-guide-title" className="font-serif text-xl font-semibold text-stone-900">
                Cài đặt Đinh Xuân Tộc Phả (PWA)
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Đóng hướng dẫn cài đặt PWA"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-stone-700 leading-relaxed list-decimal pl-5">
                <li>Mở trang web bằng trình duyệt <strong>Safari</strong> trên iPhone hoặc iPad.</li>
                <li>Chạm vào biểu tượng <strong>Chia sẻ (Share)</strong> ở thanh công cụ phía dưới.</li>
                <li>Cuộn xuống chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong> rồi nhấn <strong>Thêm</strong>.</li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-stone-700 leading-relaxed list-decimal pl-5">
                <li>Trên máy tính (Chrome / Edge): nhấn biểu tượng <strong>Cài đặt ứng dụng</strong> ở góc phải thanh địa chỉ.</li>
                <li>Trên điện thoại Android: mở trình đơn trình duyệt (<strong>⋮</strong>) và chọn <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong>.</li>
                <li>Sau khi cài, ứng dụng hoạt động toàn màn hình như app gốc và hỗ trợ tra cứu cả khi mất mạng.</li>
              </ol>
            )}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 transition-colors"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-900 text-amber-50 px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Đang ở chế độ ngoại tuyến — hiển thị dữ liệu gia phả đã lưu.</span>
    </div>
  );
};
