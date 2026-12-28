import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Cake,
  Calendar,
  Check,
  CheckCheck,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { AlertItem, AlertKind, AlertsBundle, AlertScope } from '../utils/alerts';

export type AlertsDrawerTab = 'fresh' | 'upcoming' | 'missing';
type UpcomingFilter = 'all' | Exclude<AlertKind, 'missing'>;

interface AlertsDrawerProps {
  open: boolean;
  bundle: AlertsBundle;
  scope: AlertScope;
  hasIdentity: boolean;
  identityName?: string;
  /** Chỉ Quản lý / Admin (có hồ sơ xác minh) mới được chuyển sang xem Toàn họ để rà soát */
  canToggleAllScope?: boolean;
  onChangeScope: (scope: AlertScope) => void;
  onMarkAllSeen: (ids: string[]) => void;
  onMarkOneSeen?: (id: string) => void;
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
  canToggleAllScope = false,
  onChangeScope,
  onMarkAllSeen,
  onMarkOneSeen,
  onSelectMember,
  onOpenEventsPage,
  onClose,
}) => {
  const [tab, setTab] = useState<AlertsDrawerTab>(() =>
    bundle.fresh.length > 0 ? 'fresh' : 'upcoming'
  );
  const [upcomingFilter, setUpcomingFilter] = useState<UpcomingFilter>('all');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredUpcoming = useMemo(() => {
    if (upcomingFilter === 'all') return bundle.upcoming;
    return bundle.upcoming.filter((item) => item.kind === upcomingFilter);
  }, [bundle.upcoming, upcomingFilter]);

  const upcomingCounts = useMemo(() => {
    const counts: Record<UpcomingFilter, number> = {
      all: bundle.upcoming.length,
      memorial: 0,
      birthday: 0,
      longevity: 0,
      event: 0,
    };
    for (const item of bundle.upcoming) {
      if (item.kind !== 'missing') {
        counts[item.kind] += 1;
      }
    }
    return counts;
  }, [bundle.upcoming]);

  if (!open) return null;

  const items: AlertItem[] =
    tab === 'fresh'
      ? bundle.fresh
      : tab === 'upcoming'
        ? filteredUpcoming
        : bundle.missing;

  const handleItemClick = (item: AlertItem) => {
    if (tab === 'fresh' && onMarkOneSeen) {
      onMarkOneSeen(item.id);
    }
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
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/35 backdrop-blur-[2px] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alerts-drawer-title"
      onClick={onClose}
    >
      <div
        className="animate-slide-in-right w-full min-w-0 max-w-full sm:max-w-md h-full bg-[#FAF8F4] sm:border-l border-[#E7E2D8] shadow-2xl flex flex-col overflow-x-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="pt-safe bg-white border-b border-[#E7E2D8]">
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <h2
                id="alerts-drawer-title"
                className="font-serif text-lg sm:text-xl font-semibold text-stone-900 leading-tight truncate"
              >
                Cảnh báo & Lịch 5 đời
              </h2>
              <p className="text-xs text-stone-500 mt-0.5 tabular-nums leading-snug">
                {bundle.unreadCount > 0
                  ? `${bundle.unreadCount} thông báo quan trọng chưa xem`
                  : 'Đã xem hết thông báo mới trong phạm vi'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng ngăn kéo thông báo"
              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-stone-500 hover:bg-stone-100 shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 3 Legacy-Inspired Tabs: Mới | Sắp tới | Bổ sung */}
        <div
          role="tablist"
          aria-label="Phân loại thông báo"
          className="px-3.5 sm:px-4 pt-2.5 pb-2 bg-white border-b border-[#E7E2D8] grid grid-cols-3 gap-1.5"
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
                className={`min-w-0 min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-900 text-white'
                    : 'bg-[#F5F2EB] text-stone-700 hover:bg-[#ECE7DC]'
                }`}
              >
                <span className="truncate">{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0 ${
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

        {/* Scope Indicator: Mặc định gọn trong phạm vi 5 đời quanh tài khoản xác minh */}
        {hasIdentity && canToggleAllScope ? (
          <div className="px-3.5 sm:px-4 py-2.5 bg-white/85 border-b border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-stone-600 inline-flex items-center gap-1.5 min-w-0 flex-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {scope === 'five_gen'
                  ? `5 đời quanh ${identityName || 'bạn'}`
                  : 'Rà soát toàn dòng họ'}
              </span>
              <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
                ({bundle.scopeMemberCount})
              </span>
            </span>
            <div
              className="inline-flex rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] p-0.5 shrink-0"
              role="group"
              aria-label="Phạm vi hiển thị thông báo"
            >
              <button
                type="button"
                onClick={() => onChangeScope('five_gen')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  scope === 'five_gen' ? 'bg-emerald-900 text-white' : 'text-stone-600'
                }`}
              >
                5 đời
              </button>
              <button
                type="button"
                onClick={() => onChangeScope('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  scope === 'all' ? 'bg-emerald-900 text-white' : 'text-stone-600'
                }`}
              >
                Toàn họ
              </button>
            </div>
          </div>
        ) : hasIdentity ? (
          <div className="px-3.5 sm:px-4 py-2.5 bg-emerald-950/[0.04] border-b border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1.5 min-w-0 flex-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Phạm vi <strong>5 đời</strong> quanh {identityName || 'tài khoản của bạn'}
              </span>
            </span>
            <span className="tabular-nums font-semibold text-emerald-900 shrink-0">
              {bundle.scopeMemberCount} người thân
            </span>
          </div>
        ) : (
          <div className="px-3.5 sm:px-4 py-2 bg-white/80 border-b border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
            <span>Phạm vi quản trị: Toàn dòng họ</span>
            <span className="tabular-nums font-medium text-emerald-900">
              {bundle.scopeMemberCount} hồ sơ
            </span>
          </div>
        )}

        {/* Category Filter Strip for Upcoming Tab */}
        {tab === 'upcoming' && bundle.upcoming.length > 0 && (
          <div className="px-3.5 sm:px-4 py-2 bg-white border-b border-[#E7E2D8] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'memorial', label: 'Ngày giỗ' },
                { id: 'birthday', label: 'Sinh nhật' },
                { id: 'longevity', label: 'Mừng thọ' },
                { id: 'event', label: 'Sự kiện' },
              ] as Array<{ id: UpcomingFilter; label: string }>
            ).map((chip) => {
              const count = upcomingCounts[chip.id];
              if (chip.id !== 'all' && count === 0) return null;
              const isSelected = upcomingFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setUpcomingFilter(chip.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-900 text-white'
                      : 'bg-[#F5F2EB] text-stone-700 hover:bg-[#ECE7DC]'
                  }`}
                >
                  {chip.label} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* Action Strip for Fresh Tab */}
        {tab === 'fresh' && bundle.fresh.length > 0 && (
          <div className="px-3.5 sm:px-4 py-2 bg-[#F5F2EB]/80 border-b border-[#E7E2D8] flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="text-[11px] text-stone-500 leading-snug min-w-0 flex-1">
              Giỗ 30 ngày, sinh nhật 14 ngày & mốc mừng thọ chẵn
            </span>
            <button
              type="button"
              onClick={() => onMarkAllSeen(bundle.fresh.map((i) => i.id))}
              className="min-h-[30px] inline-flex items-center gap-1 text-xs font-semibold text-emerald-900 hover:underline shrink-0 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đã xem hết</span>
            </button>
          </div>
        )}

        {/* Alert Items List */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="bg-white border border-[#E7E2D8] rounded-xl py-10 px-5 text-center space-y-2">
              <Bell className="w-7 h-7 text-stone-300 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-stone-700">
                {tab === 'fresh'
                  ? scope === 'five_gen'
                    ? 'Không có cảnh báo mới trong phạm vi 5 đời'
                    : 'Không có cảnh báo mới trong toàn dòng họ'
                  : tab === 'upcoming'
                    ? 'Chưa có lịch giỗ, sinh nhật hoặc mừng thọ phù hợp'
                    : 'Hồ sơ trong phạm vi này đã khá đầy đủ'}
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
                  : item.kind === 'birthday'
                    ? Cake
                    : item.kind === 'missing'
                      ? AlertCircle
                      : Calendar;
              const badgeStyle =
                item.kind === 'memorial'
                  ? 'bg-amber-950/[0.08] text-amber-950'
                  : item.kind === 'birthday'
                    ? 'bg-rose-950/[0.08] text-rose-900'
                    : item.kind === 'longevity'
                      ? 'bg-emerald-950/[0.08] text-emerald-900'
                      : 'bg-stone-100 text-stone-700';

              const iconBoxStyle =
                item.kind === 'memorial'
                  ? 'bg-amber-950/[0.06] text-amber-900'
                  : item.kind === 'birthday'
                    ? 'bg-rose-950/[0.06] text-rose-800'
                    : item.kind === 'longevity'
                      ? 'bg-emerald-950/[0.06] text-emerald-900'
                      : 'bg-stone-100 text-stone-600';

              return (
                <div
                  key={item.id}
                  className="bg-white border border-[#E7E2D8] hover:border-emerald-900/40 rounded-xl p-3 sm:p-3.5 flex items-start gap-2.5 sm:gap-3 transition-colors overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className="flex items-start gap-2.5 sm:gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div
                      className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconBoxStyle}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-md leading-tight max-w-full break-words tabular-nums ${badgeStyle}`}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <p className="text-[13.5px] sm:text-sm font-semibold text-stone-900 leading-snug break-words">
                        {item.title}
                      </p>
                      <p className="text-xs text-stone-500 leading-relaxed break-words">
                        {item.subtitle}
                      </p>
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

                  {tab === 'fresh' && onMarkOneSeen && (
                    <button
                      type="button"
                      onClick={() => onMarkOneSeen(item.id)}
                      title="Đánh dấu đã xem"
                      aria-label={`Đánh dấu đã xem: ${item.title}`}
                      className="w-8 h-8 rounded-lg border border-[#E7E2D8] text-stone-400 hover:text-emerald-900 hover:border-emerald-900/40 hover:bg-emerald-950/[0.04] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-3.5 sm:px-4 pt-3 pb-safe bg-white border-t border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2">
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
          <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
            {bundle.scopeMemberCount} hồ sơ
          </span>
        </div>
      </div>
    </div>
  );
};
