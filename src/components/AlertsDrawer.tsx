import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar,
  CheckCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { AlertItem, AlertsBundle, AlertScope } from '../utils/alerts';

export type AlertsDrawerTab = 'fresh' | 'upcoming' | 'missing';

interface AlertsDrawerProps {
  open: boolean;
  bundle: AlertsBundle;
  scope: AlertScope;
  hasIdentity: boolean;
  identityName?: string;
  onChangeScope: (scope: AlertScope) => void;
  onMarkAllSeen: (ids: string[]) => void;
  onSelectMember: (memberId: string) => void;
  onOpenEventsPage: () => void;
  onClose: () => void;
}

export const AlertsDrawer: React.FC<AlertsDrawerProps> = ({
  open,
  bundle,
  scope,
  hasIdentity,
  identityName,
  onChangeScope,
  onMarkAllSeen,
  onSelectMember,
  onOpenEventsPage,
  onClose,
}) => {
  const [tab, setTab] = useState<AlertsDrawerTab>(() =>
    bundle.fresh.length > 0 ? 'fresh' : 'upcoming'
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const items: AlertItem[] =
    tab === 'fresh' ? bundle.fresh : tab === 'upcoming' ? bundle.upcoming : bundle.missing;

  const handleItemClick = (item: AlertItem) => {
    if (item.memberId) {
      onSelectMember(item.memberId);
      onClose();
    } else {
      onOpenEventsPage();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alerts-drawer-title"
      onClick={onClose}
    >
      <div
        className="animate-slide-in-right w-full max-w-md h-full bg-[#FAF8F4] border-l border-[#E7E2D8] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="pt-safe bg-white border-b border-[#E7E2D8]">
        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="alerts-drawer-title"
              className="font-serif text-xl font-semibold text-stone-900 truncate"
            >
              Thông báo & Lịch gia tộc
            </h2>
            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
              {bundle.unreadCount > 0
                ? `${bundle.unreadCount} thông báo chưa xem`
                : 'Đã xem hết thông báo mới'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn kéo thông báo"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        </div>

        {/* 3 Legacy-Inspired Tabs: Mới | Sắp tới | Cần bổ sung */}
        <div
          role="tablist"
          aria-label="Phân loại thông báo"
          className="px-4 pt-3 pb-2 bg-white border-b border-[#E7E2D8] grid grid-cols-3 gap-1.5"
        >
          {(
            [
              {
                id: 'fresh',
                label: 'Mới',
                count: bundle.fresh.length,
                accent: bundle.fresh.length > 0,
              },
              { id: 'upcoming', label: 'Sắp tới', count: bundle.upcoming.length, accent: false },
              { id: 'missing', label: 'Bổ sung', count: bundle.missing.length, accent: false },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-900 text-white'
                    : 'bg-[#F5F2EB] text-stone-700 hover:bg-[#ECE7DC]'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : t.accent
                        ? 'bg-red-600 text-white'
                        : 'bg-white text-stone-600'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Scope Indicator (shows 5-gen switch only when user has a verified account profile) */}
        {hasIdentity ? (
          <div className="px-4 py-2.5 bg-white/80 border-b border-[#E7E2D8] flex items-center justify-between gap-2 text-xs">
            <span className="text-stone-500 truncate">
              Phạm vi{identityName ? ` (${identityName})` : ''}:
            </span>
            <div
              className="inline-flex rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] p-0.5 shrink-0"
              role="group"
              aria-label="Phạm vi hiển thị thông báo"
            >
              <button
                type="button"
                onClick={() => onChangeScope('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  scope === 'all' ? 'bg-emerald-900 text-white' : 'text-stone-600'
                }`}
              >
                Toàn họ
              </button>
              <button
                type="button"
                onClick={() => onChangeScope('five_gen')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  scope === 'five_gen' ? 'bg-emerald-900 text-white' : 'text-stone-600'
                }`}
              >
                Nhánh 5 đời
              </button>
            </div>
          </div>
        ) : (
          <div className="px-4 py-2 bg-white/80 border-b border-[#E7E2D8] flex items-center justify-between gap-2 text-xs text-stone-500">
            <span>Phạm vi thông báo: Toàn dòng họ</span>
            <span className="tabular-nums font-medium text-emerald-900">
              {bundle.scopeMemberCount} hồ sơ
            </span>
          </div>
        )}

        {/* Action Strip for Fresh Tab */}
        {tab === 'fresh' && bundle.fresh.length > 0 && (
          <div className="px-4 py-2 bg-[#F5F2EB]/80 border-b border-[#E7E2D8] flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500">
              Hiển thị giỗ sắp tới & mừng thọ đáng chú ý
            </span>
            <button
              type="button"
              onClick={() => onMarkAllSeen(bundle.fresh.map((i) => i.id))}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đánh dấu đã xem</span>
            </button>
          </div>
        )}

        {/* Alert Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="bg-white border border-[#E7E2D8] rounded-xl py-10 px-5 text-center space-y-2">
              <Bell className="w-7 h-7 text-stone-300 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-stone-700">
                {tab === 'fresh'
                  ? 'Không có thông báo mới chưa xem'
                  : tab === 'upcoming'
                    ? 'Chưa có lịch giỗ hoặc mừng thọ trong phạm vi này'
                    : 'Dữ liệu hồ sơ trong phạm vi này đã khá đầy đủ'}
              </p>
              {tab === 'fresh' && bundle.upcoming.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('upcoming')}
                  className="text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
                >
                  Xem tất cả lịch sắp tới ({bundle.upcoming.length})
                </button>
              )}
            </div>
          ) : (
            items.map((item) => {
              const Icon =
                item.kind === 'longevity'
                  ? Sparkles
                  : item.kind === 'missing'
                    ? AlertCircle
                    : Calendar;
              const badgeStyle =
                item.kind === 'memorial'
                  ? 'bg-amber-950/[0.08] text-amber-950'
                  : item.kind === 'longevity'
                    ? 'bg-emerald-950/[0.08] text-emerald-900'
                    : item.kind === 'missing'
                      ? 'bg-stone-100 text-stone-700'
                      : 'bg-stone-100 text-stone-700';

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className="w-full text-left bg-white border border-[#E7E2D8] hover:border-emerald-900/40 rounded-xl p-3.5 flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      item.kind === 'memorial'
                        ? 'bg-amber-950/[0.06] text-amber-900'
                        : item.kind === 'longevity'
                          ? 'bg-emerald-950/[0.06] text-emerald-900'
                          : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-stone-900 leading-snug">
                        {item.title}
                      </p>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 tabular-nums ${badgeStyle}`}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 leading-relaxed">{item.subtitle}</p>
                    {item.missingFields && item.missingFields.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {item.missingFields.map((f) => (
                          <span
                            key={f}
                            className="text-[10px] font-medium px-2 py-0.5 rounded bg-[#FAF8F4] border border-[#E7E2D8] text-stone-600"
                          >
                            Thiếu {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 pt-3 pb-safe bg-white border-t border-[#E7E2D8] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onOpenEventsPage();
              onClose();
            }}
            className="text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
          >
            Mở toàn bộ Lịch Giỗ & Mộ phần →
          </button>
          <span className="text-[11px] text-stone-400 tabular-nums">
            {bundle.scopeMemberCount} hồ sơ
          </span>
        </div>
      </div>
    </div>
  );
};
