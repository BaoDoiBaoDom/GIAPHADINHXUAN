import React from 'react';
import { X } from 'lucide-react';

export interface A11yConfig {
  fontSize: 'normal' | 'large' | 'xlarge';
  highContrast: boolean;
}

interface AccessibilityModalProps {
  config: A11yConfig;
  onChange: (next: A11yConfig) => void;
  onClose: () => void;
}

export const AccessibilityModal: React.FC<AccessibilityModalProps> = ({
  config,
  onChange,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="a11y-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E1D6] p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="a11y-modal-title" className="font-serif text-xl font-semibold text-stone-900">
              Cỡ chữ & Trợ năng hiển thị
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Hỗ trợ các bậc cao niên đọc gia phả rõ ràng, dễ nhìn hơn
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt cỡ chữ"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-medium text-stone-700">Kích thước chữ</p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'normal', label: 'Tiêu chuẩn' },
                { id: 'large', label: 'Chữ lớn' },
                { id: 'xlarge', label: 'Rất lớn' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ ...config, fontSize: item.id })}
                className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  config.fontSize === item.id
                    ? 'bg-emerald-900 text-white border-emerald-900'
                    : 'bg-[#FAF8F4] text-stone-800 border-[#D8D1C4] hover:bg-stone-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 py-3 border-y border-[#EFECE4] cursor-pointer">
          <div>
            <p className="text-sm font-medium text-stone-900">Tăng độ tương phản nền trắng</p>
            <p className="text-xs text-stone-500">Giúp chữ đậm và sắc nét hơn khi xem ngoài trời</p>
          </div>
          <input
            type="checkbox"
            checked={config.highContrast}
            onChange={(e) => onChange({ ...config, highContrast: e.target.checked })}
            className="w-5 h-5 accent-emerald-900"
          />
        </label>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => onChange({ fontSize: 'normal', highContrast: false })}
            className="text-xs font-medium text-amber-900 hover:underline cursor-pointer"
          >
            Đặt lại mặc định
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 cursor-pointer"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );
};
