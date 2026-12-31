import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  ChevronDown,
  Clock,
  Compass,
  ExternalLink,
  GitBranch,
  Image as ImageIcon,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  Sparkles,
  Type,
  UserCheck,
  UserCircle2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { ActiveTab, Member, UserRoleTier } from '../types/genealogy';
import { formatRoleTierLabel } from '../utils/syncEngine';
import {
  formatVietnamPhoneDisplay,
  getUserAuthPhone,
  isSyntheticPhoneEmail,
} from '../utils/rbacTools';
import { isA11yModified, type A11yConfig } from './AccessibilityModal';
import { ClanEmblem } from './ClanEmblem';
import { PWAInstallButton } from './PWAControls';

interface AppShellProps {
  activeTab: ActiveTab;
  clanName?: string;
  showAlertsBell?: boolean;
  unreadAlertsCount: number;
  communityBadgeCount?: number;
  a11y: A11yConfig;
  user: User | null;
  roleTier: UserRoleTier;
  verifiedMember?: Member;
  isSignedIn: boolean;
  canManage: boolean;
  hiddenFeatures?: ActiveTab[];
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenCommandPalette: () => void;
  onOpenAlerts: () => void;
  onOpenA11y: () => void;
  onOpenAdmin: () => void;
  onOpenMyProfile: () => void;
  onOpenTimeline: () => void;
  onOpenYearlyCalendar: () => void;
  onOpenBurials: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  legacyGasUrl?: string;
  children: React.ReactNode;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  home: 'Tra cứu',
  directory: 'Danh bạ dòng họ',
  profile: 'Trang Hồ sơ thành viên',
  tree: 'Cây gia phả',
  relationship: 'Tra cứu xưng hô',
  stats: 'Thống kê & Biên niên',
  events: 'Lịch giỗ & Mộ phần',
  gallery: 'Thư viện Ảnh & Video',
  chronicle: 'Lịch sử & Sử tộc',
  timeline: 'Dòng thời gian & Lịch năm',
  community: 'Giao lưu & Hộp thư',
  funds: 'Quỹ & Khuyến học',
  map: 'Bản đồ & Mộ phần',
  studio: 'Thiệp QR, Sách PDF & AI',
};

const ROLE_PILL_STYLE: Record<UserRoleTier, string> = {
  admin: 'bg-emerald-900 text-white border-emerald-900',
  manager: 'bg-sky-900 text-white border-sky-900',
  verified_member: 'bg-amber-900/10 text-amber-950 border-amber-900/25',
  guest: 'bg-stone-100 text-stone-700 border-stone-300',
};

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  clanName = 'Đinh Xuân Tộc Phả',
  showAlertsBell = false,
  unreadAlertsCount,
  communityBadgeCount = 0,
  a11y,
  user,
  roleTier,
  verifiedMember,
  isSignedIn,
  canManage,
  hiddenFeatures = [],
  sidebarCollapsed,
  onToggleSidebar,
  onNavigateTab,
  onOpenCommandPalette,
  onOpenAlerts,
  onOpenA11y,
  onOpenAdmin,
  onOpenMyProfile,
  onOpenTimeline,
  onOpenYearlyCalendar,
  onOpenBurials,
  onSignIn,
  onSignOut,
  legacyGasUrl,
  children,
}) => {
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  const hiddenSet = new Set(hiddenFeatures);

  const primaryNav: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = (
    [
      { id: 'home' as ActiveTab, label: 'Tra cứu', icon: Search },
      { id: 'profile' as ActiveTab, label: 'Hồ sơ', icon: UserCircle2 },
      { id: 'directory' as ActiveTab, label: 'Danh bạ toàn họ', icon: Users },
      { id: 'tree' as ActiveTab, label: 'Cây gia phả', icon: GitBranch },
      { id: 'relationship' as ActiveTab, label: 'Xưng hô', icon: UserCheck },
      { id: 'stats' as ActiveTab, label: 'Thống kê', icon: BarChart3 },
    ]
  ).filter((item) => item.id === 'home' || item.id === 'profile' || !hiddenSet.has(item.id));

  const heritageNav: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = (
    [
      { id: 'events' as ActiveTab, label: 'Lịch giỗ & Mộ phần', icon: Calendar },
      { id: 'gallery' as ActiveTab, label: 'Thư viện Ảnh & Video', icon: ImageIcon },
      { id: 'chronicle' as ActiveTab, label: 'Lịch sử & Sử tộc', icon: BookOpen },
      { id: 'timeline' as ActiveTab, label: 'Dòng thời gian & Lịch năm', icon: Clock },
    ]
  ).filter((item) => !hiddenSet.has(item.id));

  const communityToolsNav: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = (
    [
      {
        id: 'community' as ActiveTab,
        label: 'Giao lưu & Hộp thư',
        icon: MessageSquare,
        badge: communityBadgeCount,
      },
      { id: 'funds' as ActiveTab, label: 'Quỹ & Khuyến học', icon: Wallet },
      { id: 'map' as ActiveTab, label: 'Bản đồ & Mộ phần', icon: MapPin },
      { id: 'studio' as ActiveTab, label: 'Thiệp QR, PDF & AI', icon: Sparkles },
    ]
  ).filter((item) => !hiddenSet.has(item.id));

  const isHeritageMobileActive =
    activeTab === 'events' ||
    activeTab === 'gallery' ||
    activeTab === 'chronicle' ||
    activeTab === 'timeline' ||
    activeTab === 'stats' ||
    activeTab === 'relationship' ||
    activeTab === 'community' ||
    activeTab === 'funds' ||
    activeTab === 'map' ||
    activeTab === 'studio';

  const isTreeFullCanvas = activeTab === 'tree';

  const userInitials = (() => {
    const src = user?.displayName || user?.email || 'ĐX';
    const parts = src.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
  })();

  const handleSignInClick = async () => {
    setAuthBusy(true);
    try {
      await onSignIn();
      setAccountMenuOpen(false);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutClick = async () => {
    setAuthBusy(true);
    try {
      await onSignOut();
      setAccountMenuOpen(false);
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#FAF8F4] text-[#1C1917]">
      {/* Desktop Left Sidebar (Collapsible 248px / 72px rail) — z-30 keeps it cleanly above Home background artwork */}
      <aside
        aria-label="Điều hướng ứng dụng"
        className={`relative z-30 hidden md:flex flex-col shrink-0 sticky top-0 h-screen bg-white border-r border-[#DCD6CA] shadow-[1px_0_12px_rgba(28,25,23,0.04)] transition-all duration-200 no-print ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        {/* Brand Header */}
        <div
          className={`h-14 border-b border-[#E7E2D8] flex items-center ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => onNavigateTab('home')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
            title="Về trang chủ Tra cứu"
          >
            <ClanEmblem size="sm" />
            {!sidebarCollapsed && (
              <div className="text-left min-w-0">
                <p className="font-serif text-[16px] font-bold text-emerald-950 leading-none truncate">
                  {clanName}
                </p>
                <p className="text-[11px] font-medium text-stone-600 mt-0.5 truncate">Phiên bản v5.4</p>
              </div>
            )}
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
          <div className="space-y-0.5">
            {!sidebarCollapsed && (
              <p className="px-3 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-stone-600">
                Tra cứu &amp; Phả hệ
              </p>
            )}
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-item-${item.id}`}
                  onClick={() => (item.id === 'profile' ? onOpenMyProfile() : onNavigateTab(item.id))}
                  aria-current={active ? 'page' : undefined}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full min-h-[40px] flex items-center gap-3 rounded-xl text-[13.5px] transition-colors cursor-pointer ${
                    sidebarCollapsed ? 'justify-center px-0' : 'px-3'
                  } ${
                    active
                      ? 'bg-emerald-950/[0.09] text-emerald-950 font-bold border border-emerald-900/15'
                      : 'text-stone-800 font-medium hover:bg-[#F4F0E8] hover:text-stone-950'
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      active ? 'text-emerald-900' : 'text-stone-600'
                    }`}
                    aria-hidden="true"
                  />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>

          {heritageNav.length > 0 && (
            <div className="space-y-0.5">
              {!sidebarCollapsed ? (
                <p className="px-3 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-stone-600">
                  Di sản &amp; Sinh hoạt
                </p>
              ) : (
                <div className="mx-3 border-t border-[#E7E2D8] my-2" />
              )}
              {heritageNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`nav-item-${item.id}`}
                    onClick={() => onNavigateTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`w-full min-h-[40px] flex items-center gap-3 rounded-xl text-[13.5px] transition-colors cursor-pointer ${
                      sidebarCollapsed ? 'justify-center px-0' : 'px-3'
                    } ${
                      active
                        ? 'bg-emerald-950/[0.09] text-emerald-950 font-bold border border-emerald-900/15'
                        : 'text-stone-800 font-medium hover:bg-[#F4F0E8] hover:text-stone-950'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        active ? 'text-emerald-900' : 'text-stone-600'
                      }`}
                      aria-hidden="true"
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {communityToolsNav.length > 0 && (
            <div className="space-y-0.5">
              {!sidebarCollapsed ? (
                <p className="px-3 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-stone-600">
                  Cộng đồng &amp; Tiện ích
                </p>
              ) : (
                <div className="mx-3 border-t border-[#E7E2D8] my-2" />
              )}
              {communityToolsNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const badge = item.badge ?? 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`nav-item-${item.id}`}
                    onClick={() => onNavigateTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`relative w-full min-h-[40px] flex items-center gap-3 rounded-xl text-[13.5px] transition-colors cursor-pointer ${
                      sidebarCollapsed ? 'justify-center px-0' : 'px-3'
                    } ${
                      active
                        ? 'bg-emerald-950/[0.09] text-emerald-950 font-bold border border-emerald-900/15'
                        : 'text-stone-800 font-medium hover:bg-[#F4F0E8] hover:text-stone-950'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        active ? 'text-emerald-900' : 'text-stone-600'
                      }`}
                      aria-hidden="true"
                    />
                    {!sidebarCollapsed && (
                      <span className="truncate flex-1 text-left">{item.label}</span>
                    )}
                    {badge > 0 && (
                      <span
                        className={`${
                          sidebarCollapsed
                            ? 'absolute top-1 right-2 min-w-[16px] h-[16px] text-[9px]'
                            : 'min-w-[18px] h-[18px] text-[10px]'
                        } px-1 rounded-full bg-amber-700 text-white font-bold flex items-center justify-center tabular-nums leading-none`}
                      >
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        {/* Sidebar Footer: Admin + Live GAS Backup Link + Collapse Toggle (No Classic v4) */}
        <div className="p-2.5 border-t border-[#E7E2D8] space-y-1">
          {isSignedIn ? (
            <button
              type="button"
              onClick={onOpenAdmin}
              data-testid="sidebar-admin-btn"
              title={
                sidebarCollapsed
                  ? canManage
                    ? 'Quản trị & Phân quyền'
                    : 'Tài khoản & Xác thực'
                  : undefined
              }
              className={`w-full min-h-[40px] flex items-center gap-3 rounded-xl text-[13.5px] font-medium text-stone-800 hover:bg-[#F4F0E8] hover:text-stone-950 transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-0' : 'px-3'
              }`}
            >
              {canManage ? (
                <Settings className="w-[18px] h-[18px] text-stone-600 shrink-0" aria-hidden="true" />
              ) : (
                <UserCircle2
                  className="w-[18px] h-[18px] text-emerald-900 shrink-0"
                  aria-hidden="true"
                />
              )}
              {!sidebarCollapsed && (
                <span className="truncate">
                  {canManage ? 'Quản trị & Phân quyền' : 'Tài khoản & Xác thực'}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignInClick}
              data-testid="sidebar-signin-btn"
              title={sidebarCollapsed ? 'Đăng nhập Thành viên' : undefined}
              className={`w-full min-h-[40px] flex items-center gap-3 rounded-xl text-[13.5px] font-semibold text-emerald-950 bg-emerald-950/[0.06] hover:bg-emerald-950/[0.12] transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-0' : 'px-3'
              }`}
            >
              <LogIn className="w-[18px] h-[18px] text-emerald-900 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate">Đăng nhập</span>}
            </button>
          )}

          {legacyGasUrl && (
            <a
              href={legacyGasUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="open-legacy-gas-link"
              title="Mở trực tiếp Bản cũ đang chạy dự phòng trên Google Apps Script"
              className={`w-full min-h-[36px] flex items-center gap-3 rounded-xl text-xs font-semibold text-emerald-900 hover:bg-emerald-50 hover:text-emerald-950 transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-0' : 'px-3'
              }`}
            >
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate">Mở Bản cũ (GAS)</span>}
            </a>
          )}

          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? 'Mở rộng thanh bên trái' : 'Thu gọn thanh bên trái'}
            className={`w-full min-h-[36px] flex items-center gap-3 rounded-xl text-xs font-medium text-stone-600 hover:text-stone-950 hover:bg-[#F4F0E8] transition-colors cursor-pointer ${
              sidebarCollapsed ? 'justify-center px-0' : 'px-3'
            }`}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Thu gọn thanh bên</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Single-Tier Top Header Bar with iOS Dynamic Island / Notch Safe-Area Clearance */}
        <header className="a11y-chrome-clamp sticky top-0 z-40 pt-safe px-safe bg-[#FAF8F4]/98 backdrop-blur-md border-b border-[#DCD6CA] no-print">
          <div className="min-h-[52px] md:min-h-[56px] px-3 sm:px-5 py-1.5 flex items-center justify-between gap-2">
            {/* Left: Mobile Brand / Active Page Label or Desktop Contextual Page Title */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onNavigateTab('home')}
                aria-label={clanName}
                className="md:hidden inline-flex items-center gap-2 font-serif text-[15px] font-semibold text-emerald-950 min-w-0 max-w-full cursor-pointer"
              >
                <ClanEmblem size="sm" />
                <span className="truncate max-w-[175px] min-[400px]:max-w-[215px] sm:max-w-none">
                  {activeTab === 'home' ? clanName : TAB_TITLES[activeTab]}
                </span>
              </button>
              <span className="hidden md:inline-block text-sm font-semibold text-stone-800 truncate">
                {activeTab === 'home' ? '' : TAB_TITLES[activeTab]}
              </span>
            </div>

            {/* Right: Decluttered Mobile Header (<=4 comfortable actions) & Complete Desktop Utilities */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {activeTab !== 'home' && (
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  data-testid="open-command-palette-btn"
                  aria-label="Mở tìm kiếm nhanh toàn phả hệ"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] min-w-[38px] sm:px-2.5 rounded-full border border-[#DCD6CA] bg-white text-xs text-stone-600 hover:border-emerald-900/50 hover:text-stone-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline">Tìm nhanh</span>
                </button>
              )}

              {/* Quick Community & Inbox Icon */}
              {!hiddenSet.has('community') && (
                <button
                  type="button"
                  data-testid="header-quick-community"
                  onClick={() => onNavigateTab('community')}
                  title="Phòng giao lưu & Hộp thư"
                  aria-label={
                    communityBadgeCount > 0
                      ? `Phòng giao lưu và Hộp thư (${communityBadgeCount} tin chưa đọc)`
                      : 'Phòng giao lưu và Hộp thư'
                  }
                  className={`relative min-h-[38px] min-w-[38px] rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    activeTab === 'community'
                      ? 'border-emerald-900/35 bg-emerald-950/[0.08] text-emerald-950'
                      : 'border-transparent hover:bg-white hover:border-[#E7E2D8] text-stone-600 hover:text-emerald-950'
                  }`}
                >
                  <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
                  {communityBadgeCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-amber-700 ring-2 ring-[#FAF8F4] text-white text-[9px] font-bold flex items-center justify-center tabular-nums leading-none">
                      {communityBadgeCount > 99 ? '99+' : communityBadgeCount}
                    </span>
                  )}
                </button>
              )}

              {/* Timeline shortcut: visible on sm+ (on mobile, lives cleanly inside Di sản sheet to avoid cramped header) */}
              <button
                type="button"
                data-testid="header-quick-timeline"
                onClick={onOpenTimeline}
                title="Dòng thời gian · Lịch năm & Biên niên sử dòng họ"
                aria-label="Dòng thời gian, Lịch năm và Biên niên sử"
                className={`hidden sm:flex min-h-[38px] min-w-[38px] rounded-full border items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'timeline'
                    ? 'border-emerald-900/35 bg-emerald-950/[0.08] text-emerald-950'
                    : 'border-transparent hover:bg-white hover:border-[#E7E2D8] text-stone-600 hover:text-emerald-950'
                }`}
              >
                <Clock className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>

              {/* Font Size / Accessibility: visible on sm+ (on mobile, quick 1-tap in Account menu & Di sản sheet) */}
              <button
                type="button"
                data-testid="header-font-size-btn"
                onClick={onOpenA11y}
                aria-label="Tùy chỉnh cỡ chữ và độ tương phản"
                title="Cỡ chữ & Trợ năng hiển thị"
                className={`hidden sm:flex min-h-[38px] min-w-[38px] px-2 rounded-full border text-xs font-medium items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isA11yModified(a11y)
                    ? 'border-emerald-900/30 bg-emerald-950/[0.08] text-emerald-950'
                    : 'border-transparent hover:bg-white hover:border-[#E7E2D8] text-stone-600 hover:text-emerald-950'
                }`}
              >
                <Type className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                {isA11yModified(a11y) && (
                  <span className="font-mono text-[10px] font-semibold">A+</span>
                )}
              </button>

              {/* Notification Bell — Chỉ hiển thị cho tài khoản đã đăng nhập & xác minh trở lên */}
              {showAlertsBell && (
                <button
                  type="button"
                  onClick={onOpenAlerts}
                  data-testid="open-alerts-drawer-btn"
                  aria-label={
                    unreadAlertsCount > 0
                      ? `Thông báo 5 đời (${unreadAlertsCount} mới)`
                      : 'Thông báo và lịch 5 đời'
                  }
                  title="Cảnh báo 5 đời · Giỗ, sinh nhật & mừng thọ"
                  className="relative min-h-[38px] min-w-[38px] rounded-full border border-transparent hover:bg-white hover:border-[#E7E2D8] flex items-center justify-center text-stone-600 hover:text-emerald-950 shrink-0 transition-colors cursor-pointer"
                >
                  <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
                  {unreadAlertsCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 ring-2 ring-[#FAF8F4] text-white text-[9px] font-bold flex items-center justify-center tabular-nums leading-none">
                      {unreadAlertsCount > 99 ? '99+' : unreadAlertsCount}
                    </span>
                  )}
                </button>
              )}

              {/* PWA Install Button (visible on desktop & tablet when not yet installed) */}
              <div className="hidden md:block shrink-0">
                <PWAInstallButton compact />
              </div>

              {/* Login / Signed-In Account Info Button & Popover */}
              <div ref={accountMenuRef} className="relative shrink-0">
                {!isSignedIn ? (
                  <button
                    type="button"
                    data-testid="header-login-btn"
                    onClick={() => setAccountMenuOpen((o) => !o)}
                    aria-expanded={accountMenuOpen}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Đăng nhập</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="header-account-btn"
                    onClick={() => setAccountMenuOpen((o) => !o)}
                    aria-expanded={accountMenuOpen}
                    aria-label="Thông tin tài khoản đang đăng nhập"
                    className="inline-flex items-center gap-2 min-h-[36px] pl-1.5 pr-2.5 rounded-full border border-[#DCD6CA] bg-white hover:border-emerald-900/50 text-xs text-stone-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    {user?.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'Tài khoản'}
                        className="w-6 h-6 rounded-full object-cover border border-emerald-900/20 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-emerald-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {userInitials}
                      </span>
                    )}
                    <span className="hidden sm:inline font-medium max-w-[125px] truncate">
                      {verifiedMember?.fullName ||
                        user?.displayName ||
                        (getUserAuthPhone(user)
                          ? formatVietnamPhoneDisplay(getUserAuthPhone(user))
                          : undefined) ||
                        (user?.email && !isSyntheticPhoneEmail(user.email)
                          ? user.email.split('@')[0]
                          : 'Thành viên')}
                    </span>
                    <span
                      className={`hidden md:inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border ${ROLE_PILL_STYLE[roleTier]}`}
                    >
                      {formatRoleTierLabel(roleTier)}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
                  </button>
                )}

                {/* Account Info Popover */}
                {accountMenuOpen && (
                  <div
                    role="dialog"
                    aria-label="Thông tin đăng nhập và phân quyền"
                    data-testid="header-account-popover"
                    className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-white border border-[#DCD6CA] shadow-lg p-4 space-y-3 z-50"
                  >
                    {!isSignedIn ? (
                      <>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-serif text-base font-semibold text-stone-900">
                              Chế độ Khách xem
                            </p>
                            <span className="px-2 py-0.5 rounded border text-[10px] font-semibold bg-stone-100 border-stone-300 text-stone-700">
                              Khách
                            </span>
                          </div>
                          <p className="text-xs text-stone-600 leading-relaxed">
                            Đăng nhập bằng <strong>Số điện thoại (Mã PIN 6 số)</strong> hoặc{' '}
                            <strong>tài khoản Google</strong> để xem Trang Hồ sơ cá nhân, lịch giỗ 5 đời và tư liệu nội bộ dòng họ.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={handleSignInClick}
                          data-testid="popover-google-signin-btn"
                          className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <LogIn className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {authBusy ? 'Đang mở đăng nhập...' : 'Đăng nhập bằng SĐT hoặc Google'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            onOpenA11y();
                          }}
                          className="w-full min-h-[38px] px-3 rounded-xl border border-[#E7E2D8] text-xs font-medium text-stone-700 hover:bg-[#FAF8F4] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Type className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                          <span>Cỡ chữ &amp; Trợ năng hiển thị</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex items-start gap-3 pb-3 border-b border-[#EFECE4]">
                          {user?.photoURL ? (
                            <img
                              src={user.photoURL}
                              alt={user.displayName || 'Tài khoản'}
                              className="w-10 h-10 rounded-full object-cover border border-emerald-900/20 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <span className="w-10 h-10 rounded-full bg-emerald-900 text-white text-sm font-bold flex items-center justify-center shrink-0">
                              {userInitials}
                            </span>
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-sm font-semibold text-stone-900 truncate">
                              {verifiedMember?.fullName ||
                                user?.displayName ||
                                (getUserAuthPhone(user)
                                  ? formatVietnamPhoneDisplay(getUserAuthPhone(user))
                                  : 'Thành viên dòng họ')}
                            </p>
                            <p className="text-[11px] font-mono text-stone-500 truncate">
                              {user?.email && !isSyntheticPhoneEmail(user.email)
                                ? user.email
                                : getUserAuthPhone(user)
                                  ? `SĐT: ${formatVietnamPhoneDisplay(getUserAuthPhone(user))}`
                                  : 'Đã xác thực'}
                            </p>
                            <div className="pt-1 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${ROLE_PILL_STYLE[roleTier]}`}
                              >
                                <Shield className="w-3 h-3" aria-hidden="true" />
                                <span>{formatRoleTierLabel(roleTier)}</span>
                              </span>
                              {verifiedMember && (
                                <span className="text-[10px] text-emerald-900 font-medium truncate">
                                  Đã định danh: {verifiedMember.fullName}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              onOpenMyProfile();
                            }}
                            className="w-full min-h-[38px] px-3 rounded-xl bg-[#FAF8F4] hover:bg-emerald-950/[0.06] text-left text-xs font-medium text-stone-800 inline-flex items-center gap-2 cursor-pointer"
                          >
                            <UserCircle2 className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                            <span>
                              {verifiedMember
                                ? `Trang Hồ sơ của tôi (${verifiedMember.fullName})`
                                : 'Trang Hồ sơ & Xác thực tài khoản'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              onOpenA11y();
                            }}
                            className="w-full min-h-[38px] px-3 rounded-xl bg-[#FAF8F4] hover:bg-emerald-950/[0.06] text-left text-xs font-medium text-stone-800 inline-flex items-center gap-2 cursor-pointer"
                          >
                            <Type className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                            <span>Cỡ chữ &amp; Trợ năng hiển thị</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              onOpenAdmin();
                            }}
                            className="w-full min-h-[38px] px-3 rounded-xl bg-[#FAF8F4] hover:bg-emerald-950/[0.06] text-left text-xs font-medium text-stone-800 inline-flex items-center gap-2 cursor-pointer"
                          >
                            <Settings className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                            <span>
                              {canManage
                                ? 'Cổng Quản trị & Phân quyền'
                                : 'Thông tin tài khoản & Xác thực'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={handleSignOutClick}
                            className="w-full min-h-[38px] px-3 rounded-xl border border-rose-200 text-rose-800 hover:bg-rose-50 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{authBusy ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main
          className={`flex-1 w-full min-w-0 ${
            isTreeFullCanvas
              ? 'px-1 sm:px-2.5 pt-1.5 sm:pt-2 pb-[calc(62px+env(safe-area-inset-bottom,0px))] md:pb-2 flex flex-col'
              : activeTab === 'chronicle'
                ? 'max-w-6xl mx-auto px-0 sm:px-6 lg:px-8 py-0 sm:py-6 pb-mobile-nav md:pb-10'
                : 'max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-7 pb-mobile-nav md:pb-10'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (5 thumb-zone items) */}
      <nav
        aria-label="Điều hướng di động"
        className="a11y-chrome-clamp md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E7E2D8] pb-safe no-print"
      >
        <div className="grid grid-cols-5 min-h-[58px]">
          {(
            [
              { id: 'home', label: 'Tra cứu', icon: Search },
              { id: 'profile', label: 'Hồ sơ', icon: UserCircle2 },
              { id: 'directory', label: 'Danh bạ', icon: Users },
              { id: 'tree', label: 'Cây phả', icon: GitBranch },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  if (item.id === 'profile') onOpenMyProfile();
                  else onNavigateTab(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
                  active ? 'text-emerald-950 font-bold' : 'text-stone-700 font-medium'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-4 right-4 h-0.5 rounded-full bg-emerald-900" />
                )}
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[10px] leading-none">{item.label}</span>
              </button>
            );
          })}

          {/* 5th Tab: Di sản & Khám phá */}
          <button
            type="button"
            onClick={() => setMobileMoreOpen((o) => !o)}
            aria-expanded={mobileMoreOpen}
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
              isHeritageMobileActive || mobileMoreOpen
                ? 'text-emerald-950 font-semibold'
                : 'text-stone-500'
            }`}
          >
            {(isHeritageMobileActive || mobileMoreOpen) && (
              <span className="absolute top-0 left-4 right-4 h-0.5 rounded-full bg-emerald-900" />
            )}
            <Compass className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] leading-none">Di sản</span>
          </button>
        </div>
      </nav>

      {/* Mobile "Di sản & Tiện ích" Bottom Sheet */}
      {mobileMoreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-[2px] flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Di sản và tiện ích dòng họ"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="animate-slide-up w-full rounded-t-3xl bg-white border-t border-[#E7E2D8] px-5 pt-3 pb-safe max-h-[85dvh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto" />
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-stone-900">
                Di sản &amp; Tiện ích
              </h2>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Đóng thực đơn Di sản"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-stone-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  id: 'community' as ActiveTab,
                  label: 'Giao lưu & Hộp thư',
                  icon: MessageSquare,
                  badge: communityBadgeCount,
                },
                { id: 'funds' as ActiveTab, label: 'Quỹ & Khuyến học', icon: Wallet },
                { id: 'map' as ActiveTab, label: 'Bản đồ & Mộ phần', icon: MapPin },
                { id: 'studio' as ActiveTab, label: 'Thiệp QR, PDF & AI', icon: Sparkles },
                { id: 'relationship' as ActiveTab, label: 'Tra cứu Xưng hô', icon: UserCheck },
                { id: 'events' as ActiveTab, label: 'Lịch giỗ & Mộ phần', icon: Calendar },
                { id: 'gallery' as ActiveTab, label: 'Thư viện Ảnh & Video', icon: ImageIcon },
                { id: 'chronicle' as ActiveTab, label: 'Lịch sử & Sử tộc', icon: BookOpen },
                { id: 'timeline' as ActiveTab, label: 'Dòng thời gian & Lịch năm', icon: Clock },
                { id: 'stats' as ActiveTab, label: 'Thống kê dòng họ', icon: BarChart3 },
              ]
                .filter((item) => !hiddenSet.has(item.id))
                .map((item) => {
                  const Icon = item.icon;
                  const badge = 'badge' in item ? item.badge ?? 0 : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigateTab(item.id);
                        setMobileMoreOpen(false);
                      }}
                      className={`relative flex items-center gap-2.5 p-3.5 rounded-xl border text-left text-xs font-medium min-h-[52px] cursor-pointer ${
                        activeTab === item.id
                          ? 'border-emerald-900/40 bg-emerald-950/[0.06] text-emerald-950'
                          : 'border-[#E7E2D8] bg-[#FAF8F4] text-stone-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-emerald-900 shrink-0" aria-hidden="true" />
                      <span className="flex-1 leading-snug">{item.label}</span>
                      {badge > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-700 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {badge > 99 ? '99+' : badge}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
            <div className="pt-1 flex flex-wrap items-center gap-2 border-t border-[#EFECE4]">
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  onOpenA11y();
                }}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-semibold text-stone-800 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Type className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                <span>
                  Cỡ chữ &amp; Trợ năng hiển thị
                  {isA11yModified(a11y) ? ' (Đang bật)' : ''}
                </span>
              </button>
              <PWAInstallButton fullWidth />
              {legacyGasUrl && (
                <a
                  href={legacyGasUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMoreOpen(false)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-emerald-900/25 bg-emerald-50/80 text-xs font-medium text-emerald-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                  <span className="truncate">Mở trực tiếp Bản cũ (Google Apps Script)</span>
                </a>
              )}
              {isSignedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    onOpenAdmin();
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-900 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {canManage ? (
                    <Settings className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <UserCircle2 className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{canManage ? 'Quản trị & Phân quyền' : 'Tài khoản & Xác thực'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => {
                    setMobileMoreOpen(false);
                    void handleSignInClick();
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-900 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Đăng nhập bằng SĐT hoặc Google</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
