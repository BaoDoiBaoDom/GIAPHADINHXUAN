import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
}) => {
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
        data-testid="pwa-install-btn"
        className={
          fullWidth
            ? 'w-full min-h-[40px] px-3 rounded-xl border border-emerald-900/25 bg-emerald-50/70 text-xs font-semibold text-emerald-950 hover:bg-emerald-100/80 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer'
            : compact
              ? 'inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-full border border-emerald-900/25 bg-emerald-50/80 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              : 'inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-emerald-900 hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0 min-h-[36px] px-1.5 cursor-pointer'
        }
      >
        {isIOS ? (
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{compact ? 'Cài App' : isInstallable ? 'Cài ứng dụng PWA' : 'Cài đặt trên điện thoại'}</span>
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
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-stone-700 leading-relaxed list-decimal pl-5">
                <li>
                  Mở đường dẫn <strong>dinhxuantocpha.pages.dev</strong> bằng trình duyệt <strong>Safari</strong> trên iPhone hoặc iPad.
                </li>
                <li>
                  Chạm vào biểu tượng <strong>Chia sẻ (Share)</strong> ở thanh công cụ phía dưới.
                </li>
                <li>
                  Cuộn xuống chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong> rồi nhấn <strong>Thêm</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-stone-700 leading-relaxed list-decimal pl-5">
                <li>
                  Trên điện thoại Android (Chrome): mở trình đơn (<strong>⋮</strong>) và chọn <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong>.
                </li>
                <li>
                  Trên máy tính (Chrome / Edge): nhấn biểu tượng <strong>Cài đặt ứng dụng</strong> ở góc phải thanh địa chỉ.
                </li>
                <li>
                  Sau khi cài, ứng dụng hoạt động toàn màn hình như app gốc và tự động kiểm tra bản cập nhật mới mỗi khi mở lại.
                </li>
              </ol>
            )}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 transition-colors cursor-pointer"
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

export const PWAUpdateBanner: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let activeRegistration: ServiceWorkerRegistration | null = null;
    let refreshing = false;

    const handleControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    const monitorRegistration = (registration: ServiceWorkerRegistration) => {
      activeRegistration = registration;
      if (registration.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(registration.waiting);
        setUpdateAvailable(true);
      }

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(newWorker);
            setUpdateAvailable(true);
          }
        });
      });
    };

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg) {
          monitorRegistration(reg);
          void reg.update().catch(() => {});
        }
      })
      .catch(() => {});

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    // Re-check for fresh PWA build whenever user returns to the mobile app
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && activeRegistration) {
        void activeRegistration.update().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  if (!updateAvailable) return null;

  const handleApplyUpdate = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  };

  return (
    <div
      role="status"
      data-testid="pwa-update-banner"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5 left-3 right-3 sm:left-auto sm:right-4 z-[85] sm:max-w-sm rounded-xl bg-emerald-950 text-white px-4 py-3 text-xs shadow-xl border border-emerald-800 flex items-center gap-3"
    >
      <RefreshCw className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold">Đã có phiên bản Đinh Xuân Tộc Phả mới</p>
        <p className="text-emerald-200/90 text-[11px]">
          Chạm Tải lại để đồng bộ tính năng mới nhất.
        </p>
      </div>
      <button
        type="button"
        onClick={handleApplyUpdate}
        className="shrink-0 px-3 py-1.5 rounded-lg bg-white text-emerald-950 font-semibold hover:bg-emerald-50 cursor-pointer"
      >
        Tải lại
      </button>
    </div>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5 left-3 right-3 sm:right-auto sm:left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-900 text-amber-50 px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Đang ở chế độ ngoại tuyến — hiển thị dữ liệu gia phả đã lưu.</span>
    </div>
  );
};
