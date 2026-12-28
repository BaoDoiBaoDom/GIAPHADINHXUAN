import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  Camera,
  Check,
  Clock,
  CloudUpload,
  CornerDownLeft,
  EyeOff,
  Frame,
  GitBranch,
  History,
  Image as ImageIcon,
  Mail,
  MapPin,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Users,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  ChronicleChapter,
  ClanEvent,
  ClanStatsSummary,
  HomeCustomizationConfig,
  HomeEventPreset,
  LineageInfo,
  Marriage,
  MediaItem,
  Member,
  MemberPrivatePii,
} from '../types/genealogy';
import type { ChronicleCalligraphyFontId } from '../types/chronicleTheme';
import {
  CHRONICLE_BORDER_OPTIONS,
  CHRONICLE_CALLIGRAPHY_FONT_OPTIONS,
  CHRONICLE_CALLIGRAPHY_FONT_STACKS,
  CHRONICLE_WATERMARK_OPTIONS,
} from '../constants/themePresets';
import { formatLunarShort, type AlertItem } from '../utils/alerts';
import { getMemberById, normalizeVietnamese } from '../utils/genealogy';
import { analyzeKinshipV6 } from '../utils/kinship';
import { getDisplayBranchLabel, hasIdentifiedDinhXuanClan } from '../utils/lineage';
import { classifyAllMembersKinship } from '../utils/statsAnalytics';
import {
  buildFamilyRelationIndex,
  buildSmartQuickChips,
  clearRecentSearches,
  evaluateMemberSmartMatch,
  formatParentSummaryLine,
  getRecentSearches,
  parseSmartSearchQuery,
  removeRecentSearch,
  saveRecentSearch,
} from '../utils/smartSearch';
import type { MediaStorageConfig } from '../utils/mediaTools';
import {
  buildChronicleQuotePool,
  HOME_BACKGROUND_PRESETS,
  HOME_EVENT_PRESETS,
  sanitizeSafeImageUrl,
} from '../utils/rbacTools';
import { ClanEmblem } from './ClanEmblem';
import { ChroniclePaperTexture } from './ChronicleDecorations';
import {
  BorderCornerPreview,
  ChronicleBorderOverlay,
  computeBorderSafePadding,
} from './decorations/ChronicleBorderOverlay';
import {
  ChronicleWatermarkLayer,
  WatermarkMedallionArt,
} from './decorations/ChronicleWatermarkLayer';
import { HighlightedText } from './HighlightedText';
import { MemberAvatar } from './MemberAvatar';
import { PhotoPickerModal } from './PhotoPickerModal';

function formatMemberYears(member: Member): string {
  if (member.birthYear) {
    return member.isLiving
      ? `Sinh ${member.birthYear}`
      : `${member.birthYear} – ${member.deathYear ?? '?'}`;
  }
  return member.isLiving ? 'Còn sống' : 'Tiên tổ';
}

interface SearchHomeViewProps {
  members: Member[];
  marriages: Marriage[];
  events: ClanEvent[];
  chronicles?: ChronicleChapter[];
  allMedia?: MediaItem[];
  storageConfig?: MediaStorageConfig;
  lineageMap: Record<string, LineageInfo>;
  clanStatsSummary?: ClanStatsSummary;
  verifiedMemberId?: string;
  privatePiiMap?: Record<string, MemberPrivatePii>;
  memberEmailsMap?: Record<string, string[]>;
  clanName?: string;
  motto?: string;
  chronicleQuote?: string;
  upcomingAlerts?: AlertItem[];
  homeConfig: HomeCustomizationConfig;
  isAdmin?: boolean;
  canManage?: boolean;
  onChangeHomeConfig: (next: HomeCustomizationConfig) => void;
  onResetHomeConfig: () => void;
  onSaveHomeConfigToCloud?: (next: HomeCustomizationConfig) => Promise<void>;
  onSaveClanIdentity?: (name: string, motto: string) => Promise<void>;
  onQuickViewProfile: (memberId: string) => void;
  onOpenTree: (memberId: string) => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenAlerts: () => void;
}

type SearchQuickFilter = 'all' | 'living' | 'deceased' | 'dinhxuan';
type StudioTab = 'event' | 'background' | 'art' | 'banner' | 'features';

const HOME_BORDER_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#9A7B3E', label: 'Vàng đồng cổ' },
  { hex: '#8B1E1E', label: 'Đỏ son lễ hội' },
  { hex: '#0F4C3A', label: 'Xanh ngọc gia tộc' },
  { hex: '#4A3222', label: 'Nâu gỗ trầm' },
  { hex: '#3F3D39', label: 'Mực tàu cổ điển' },
];

const TOGGLEABLE_FEATURES: Array<{ id: ActiveTab; label: string }> = [
  { id: 'directory', label: 'Danh bạ toàn họ' },
  { id: 'tree', label: 'Cây gia phả' },
  { id: 'relationship', label: 'Tra cứu xưng hô' },
  { id: 'stats', label: 'Thống kê & Biên niên' },
  { id: 'events', label: 'Lịch giỗ & Mộ phần' },
  { id: 'gallery', label: 'Thư viện Ảnh & Video' },
  { id: 'chronicle', label: 'Lịch sử & Sử tộc' },
  { id: 'timeline', label: 'Dòng thời gian & Lịch năm' },
  { id: 'community', label: 'Giao lưu & Hộp thư BQT' },
  { id: 'funds', label: 'Quỹ & Khuyến học' },
  { id: 'map', label: 'Bản đồ & Mộ phần' },
  { id: 'studio', label: 'Thiệp QR, Sách PDF & AI' },
];

export const SearchHomeView: React.FC<SearchHomeViewProps> = ({
  members,
  marriages,
  events,
  chronicles = [],
  allMedia = [],
  storageConfig,
  lineageMap,
  clanStatsSummary,
  verifiedMemberId,
  privatePiiMap,
  memberEmailsMap,
  clanName = 'Đinh Xuân Tộc Phả',
  motto = 'Cây có gốc, nước có nguồn — Lưu truyền thế thứ muôn đời',
  chronicleQuote,
  upcomingAlerts = [],
  homeConfig,
  isAdmin = false,
  canManage,
  onChangeHomeConfig,
  onResetHomeConfig,
  onSaveHomeConfigToCloud,
  onSaveClanIdentity,
  onQuickViewProfile,
  onOpenTree,
  onNavigateTab,
  onOpenAlerts,
}) => {
  const canSaveGlobal = canManage ?? isAdmin;
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeResultIdx, setActiveResultIdx] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => getRecentSearches());
  const [quickFilter, setQuickFilter] = useState<SearchQuickFilter>('all');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<StudioTab>('event');
  const [draftClanName, setDraftClanName] = useState(clanName);
  const [draftMotto, setDraftMotto] = useState(motto);
  const [studioPickerTarget, setStudioPickerTarget] = useState<
    null | 'doodle' | 'background' | 'featured'
  >(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [savingCloud, setSavingCloud] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Build rotating chronicle quote pool and pick a fresh quote on every Home mount
  const quotePool = useMemo(
    () => buildChronicleQuotePool(chronicles, motto),
    [chronicles, motto]
  );
  const [quoteIdx, setQuoteIdx] = useState<number>(() => Math.floor(Math.random() * 100));
  const activeQuote = quotePool.length > 0
    ? quotePool[quoteIdx % quotePool.length]
    : { text: chronicleQuote || motto, source: 'Tộc ước & Sử tộc' };

  // Close Home Studio automatically if user loses Manager/Admin privilege
  useEffect(() => {
    if (!canSaveGlobal && customizeOpen) {
      setCustomizeOpen(false);
    }
  }, [canSaveGlobal, customizeOpen]);

  useEffect(() => {
    setDraftClanName(clanName);
  }, [clanName]);

  useEffect(() => {
    setDraftMotto(motto);
  }, [motto]);

  useEffect(() => {
    setActiveResultIdx(-1);
  }, [query, quickFilter]);

  const deferredQuery = useDeferredValue(query);
  const trimmed = deferredQuery.trim();
  const isSearching = trimmed.length > 0;
  const nextAlert = upcomingAlerts[0];

  const hiddenSet = useMemo(() => new Set(homeConfig.hiddenFeatures ?? []), [homeConfig.hiddenFeatures]);

  const verifiedMember = useMemo(
    () => (verifiedMemberId ? getMemberById(members, verifiedMemberId) : undefined),
    [members, verifiedMemberId]
  );

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const familyRelations = useMemo(
    () => buildFamilyRelationIndex(members, marriages),
    [members, marriages]
  );
  const kinshipMap = useMemo(
    () => classifyAllMembersKinship(members, marriages, lineageMap),
    [members, marriages, lineageMap]
  );
  const hasDinhXuanClan = useMemo(() => hasIdentifiedDinhXuanClan(lineageMap), [lineageMap]);
  const parsedQuery = useMemo(() => parseSmartSearchQuery(trimmed), [trimmed]);
  const quickChips = useMemo(() => buildSmartQuickChips(members), [members]);

  const applyQuickQuery = (nextQ: string) => {
    setQuery(nextQ);
    setRecentSearches(saveRecentSearch(nextQ));
    setSearchFocused(false);
  };

  const commitRecentAndOpen = (memberId: string) => {
    if (query.trim()) {
      setRecentSearches(saveRecentSearch(query));
    }
    onQuickViewProfile(memberId);
  };

  const memberMatches = useMemo(() => {
    if (!trimmed) return [];
    const hits: Array<{
      member: Member;
      matchReason: string;
      highlightTerms: string[];
      score: number;
    }> = [];
    for (const m of members) {
      if (quickFilter === 'living' && !m.isLiving) continue;
      if (quickFilter === 'deceased' && m.isLiving) continue;
      if (quickFilter === 'dinhxuan' && !lineageMap[m.id]?.isBloodDinhXuan) continue;

      const match = evaluateMemberSmartMatch(
        m,
        parsedQuery,
        memberById,
        lineageMap,
        privatePiiMap?.[m.id] ?? null,
        memberEmailsMap?.[m.id],
        familyRelations
      );
      if (!match.matched) continue;
      hits.push({
        member: m,
        matchReason: match.matchReason,
        highlightTerms: match.highlightTerms,
        score: match.score,
      });
    }
    return hits.sort(
      (a, b) =>
        b.score - a.score ||
        (lineageMap[a.member.id]?.effectiveDoi ?? a.member.generation) -
          (lineageMap[b.member.id]?.effectiveDoi ?? b.member.generation) ||
        a.member.fullName.localeCompare(b.member.fullName, 'vi')
    );
  }, [
    members,
    memberById,
    lineageMap,
    privatePiiMap,
    memberEmailsMap,
    familyRelations,
    parsedQuery,
    trimmed,
    quickFilter,
  ]);

  const eventMatches = useMemo(() => {
    if (!trimmed) return [];
    const q = normalizeVietnamese(trimmed);
    const tokens = q.split(/\s+/).filter(Boolean);
    return events
      .filter((ev) => {
        const hay = normalizeVietnamese(
          `${ev.title} ${ev.lunarDate ?? ''} ${ev.location ?? ''} ${ev.description ?? ''}`
        );
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 4);
  }, [events, trimmed]);

  const visibleMembers = memberMatches.slice(0, 24);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (searchFocused) {
        setSearchFocused(false);
        e.currentTarget.blur();
      } else if (query) {
        setQuery('');
      }
      return;
    }
    if (!isSearching || visibleMembers.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveResultIdx((idx) => (idx + 1) % visibleMembers.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveResultIdx((idx) => (idx <= 0 ? visibleMembers.length - 1 : idx - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = visibleMembers[activeResultIdx >= 0 ? activeResultIdx : 0];
      if (target) {
        commitRecentAndOpen(target.member.id);
      }
    }
  };

  const kinshipLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!verifiedMember || visibleMembers.length === 0) return map;
    for (const { member: target } of visibleMembers) {
      if (target.id === verifiedMember.id) {
        map.set(target.id, 'Hồ sơ của bạn');
        continue;
      }
      const res = analyzeKinshipV6(verifiedMember.id, target.id, members, marriages);
      if (res?.connected && res.aCallsB) {
        map.set(target.id, res.aCallsB);
      }
    }
    return map;
  }, [members, marriages, verifiedMember, visibleMembers]);

  const quickStats = useMemo(() => {
    const gens = new Set(members.map((m) => m.generation));
    if (clanStatsSummary) {
      return {
        total: clanStatsSummary.totalProfiles,
        livingBlood: clanStatsSummary.dxBloodLiving.length,
        generations: gens.size,
        inLaws: clanStatsSummary.dxInLawLiving.length + clanStatsSummary.dxInLawDeceased.length,
      };
    }
    return {
      total: members.length,
      livingBlood: members.filter((m) => m.isLiving && lineageMap[m.id]?.isBloodDinhXuan).length,
      generations: gens.size,
      inLaws: members.filter((m) => !lineageMap[m.id]?.isBloodDinhXuan).length,
    };
  }, [clanStatsSummary, members, lineageMap]);

  const isDashboardMode = homeConfig.layoutMode === 'dashboard';
  const showExtendedBlocks =
    isDashboardMode ||
    homeConfig.showHeroBanner ||
    homeConfig.showQuickStats ||
    homeConfig.showChronicleQuote ||
    Boolean(homeConfig.showFeaturedGallery && (homeConfig.featuredImages?.length ?? 0) > 0);

  const densityPadding =
    homeConfig.density === 'compact'
      ? 'py-4 sm:py-5 space-y-4'
      : homeConfig.density === 'balanced'
      ? 'py-5 sm:py-7 space-y-5'
      : 'py-7 sm:py-10 space-y-6';

  const handleSelectLayoutPreset = (mode: HomeCustomizationConfig['layoutMode']) => {
    if (mode === 'dashboard') {
      onChangeHomeConfig({
        ...homeConfig,
        layoutMode: 'dashboard',
        showHeroBanner: true,
        showQuickStats: true,
        showUpcomingAlerts: true,
        showShortcuts: true,
        showChronicleQuote: true,
      });
    } else {
      onChangeHomeConfig({
        ...homeConfig,
        layoutMode: 'minimal',
        showHeroBanner: false,
        showQuickStats: false,
        showUpcomingAlerts: true,
        showShortcuts: true,
        showChronicleQuote: false,
      });
    }
  };

  const handleApplyEventPreset = (presetId: HomeEventPreset) => {
    const preset = HOME_EVENT_PRESETS[presetId];
    if (!preset) return;
    onChangeHomeConfig({
      ...homeConfig,
      eventPreset: preset.id,
      eventDoodleUrl: preset.doodleUrl,
      eventDoodleTitle: preset.doodleTitle,
      bannerText: preset.bannerText,
      bannerSubtext: preset.bannerSubtext,
      bannerTone: preset.bannerTone,
    });
    setSaveNotice(`Đã áp dụng chủ đề sự kiện "${preset.label}".`);
  };

  const handleToggleBlock = (
    key:
      | 'showHeroBanner'
      | 'showQuickStats'
      | 'showUpcomingAlerts'
      | 'showShortcuts'
      | 'showChronicleQuote'
      | 'showFeaturedGallery'
  ) => {
    onChangeHomeConfig({
      ...homeConfig,
      [key]: !homeConfig[key],
    });
  };

  const handleToggleHiddenFeature = (tabId: ActiveTab) => {
    const current = new Set(homeConfig.hiddenFeatures ?? []);
    if (current.has(tabId)) current.delete(tabId);
    else current.add(tabId);
    onChangeHomeConfig({
      ...homeConfig,
      hiddenFeatures: [...current],
    });
  };

  const handleApplyPickedStudioImage = (url: string) => {
    const safe = sanitizeSafeImageUrl(url);
    if (!safe) {
      setSaveNotice('Ảnh được chọn chưa hợp lệ.');
      return;
    }
    if (studioPickerTarget === 'doodle') {
      onChangeHomeConfig({
        ...homeConfig,
        eventPreset: 'custom',
        eventDoodleUrl: safe,
      });
      setSaveNotice('Đã cập nhật ảnh sự kiện Doodle cho Trang chủ.');
    } else if (studioPickerTarget === 'background') {
      onChangeHomeConfig({
        ...homeConfig,
        backgroundImageUrl: safe,
      });
      setSaveNotice('Đã cập nhật ảnh nền cho Trang chủ.');
    } else if (studioPickerTarget === 'featured') {
      const existing = homeConfig.featuredImages ?? [];
      if (!existing.some((item) => item.url === safe)) {
        onChangeHomeConfig({
          ...homeConfig,
          showFeaturedGallery: true,
          featuredImages: [...existing, { url: safe }].slice(0, 6),
        });
        setSaveNotice('Đã thêm ảnh vào dải ảnh nổi bật Trang chủ.');
      }
    }
  };

  const handleRemoveFeaturedImage = (url: string) => {
    onChangeHomeConfig({
      ...homeConfig,
      featuredImages: (homeConfig.featuredImages ?? []).filter((item) => item.url !== url),
    });
  };

  const handleSaveCloudDefaults = async () => {
    if (!canSaveGlobal) return;
    setSavingCloud(true);
    setSaveNotice(null);
    try {
      if (onSaveHomeConfigToCloud) {
        await onSaveHomeConfigToCloud(homeConfig);
      }
      if (
        onSaveClanIdentity &&
        (draftClanName.trim() !== clanName || draftMotto.trim() !== motto)
      ) {
        await onSaveClanIdentity(
          draftClanName.trim() || clanName,
          draftMotto.trim() || motto
        );
      }
      setSaveNotice('Đã lưu cấu hình trang chủ làm mặc định toàn dòng họ.');
    } catch {
      setSaveNotice('Không thể lưu lên máy chủ, cấu hình vẫn được lưu cục bộ trên máy này.');
    } finally {
      setSavingCloud(false);
    }
  };

  const safeBgUrl = sanitizeSafeImageUrl(homeConfig.backgroundImageUrl);
  const bgOpacity = Math.max(0, Math.min(65, homeConfig.backgroundOpacity ?? 18));
  const safeDoodleUrl = sanitizeSafeImageUrl(homeConfig.eventDoodleUrl);
  const homeBorderStyle = homeConfig.borderStyle ?? 'none';
  const homeBorderColor = homeConfig.borderColor ?? '#9A7B3E';
  const homeBorderOpacity = Math.max(15, Math.min(100, homeConfig.borderOpacity ?? 75));
  const homeBorderThickness = Math.max(75, Math.min(140, homeConfig.borderThickness ?? 95));
  const homeWatermarkType = homeConfig.watermarkType ?? 'none';
  const homeWatermarkOpacity = Math.max(2, Math.min(30, homeConfig.watermarkOpacity ?? 8));
  const homeWatermarkScale = Math.max(55, Math.min(140, homeConfig.watermarkScale ?? 95));
  const homePaperTexture = Boolean(homeConfig.paperTexture);

  const resolveCalligraphyStack = (fontId?: ChronicleCalligraphyFontId) => {
    if (!fontId || fontId === 'inherit') return null;
    return CHRONICLE_CALLIGRAPHY_FONT_STACKS[fontId] ?? null;
  };
  const titleFontResolved = resolveCalligraphyStack(homeConfig.titleFont);
  const mottoFontResolved = resolveCalligraphyStack(homeConfig.mottoFont);
  const bannerFontResolved = resolveCalligraphyStack(homeConfig.bannerFont);

  const homeBorderSafePadding = useMemo(
    () => computeBorderSafePadding(homeBorderStyle, homeBorderThickness, isMobileViewport),
    [homeBorderStyle, homeBorderThickness, isMobileViewport]
  );

  const bannerToneCls =
    homeConfig.bannerTone === 'crimson'
      ? 'bg-rose-950 text-amber-50 border-rose-900'
      : homeConfig.bannerTone === 'amber'
        ? 'bg-amber-900/10 text-amber-950 border-amber-900/25'
        : homeConfig.bannerTone === 'stone'
          ? 'bg-[#F3EFE6] text-stone-900 border-[#DCD6CA]'
          : 'bg-emerald-950 text-emerald-50 border-emerald-900';

  const watercolorBgPresets = HOME_BACKGROUND_PRESETS.filter((b) => b.category !== 'heritage');
  const heritagePhotoBgPresets = HOME_BACKGROUND_PRESETS.filter((b) => b.category === 'heritage');

  return (
    <div className="relative w-full">
      {/* Optional Custom Background Image Canvas (Fine-art Lotus Watercolor / Heritage) */}
      {safeBgUrl && (
        <>
          <div
            aria-hidden="true"
            data-testid="home-custom-background"
            className="pointer-events-none fixed inset-0 z-0 bg-bottom sm:bg-center bg-cover transition-opacity duration-300"
            style={{
              backgroundImage: `url("${safeBgUrl}")`,
              opacity: bgOpacity / 100,
            }}
          />
          {bgOpacity > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-0"
              style={{
                background:
                  'radial-gradient(ellipse 78% 72% at 50% 44%, rgba(var(--home-scrim-rgb, 250, 248, 244), 0.78) 0%, rgba(var(--home-scrim-rgb, 250, 248, 244), 0.36) 58%, rgba(var(--home-scrim-rgb, 250, 248, 244), 0.06) 100%)',
              }}
            />
          )}
        </>
      )}

      {/* Optional Inherited Archival Paper Grain & Center Watermark Medallion */}
      {homePaperTexture && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <ChroniclePaperTexture enabled />
        </div>
      )}
      {homeWatermarkType !== 'none' && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <ChronicleWatermarkLayer
            styleId={homeWatermarkType}
            opacity={homeWatermarkOpacity}
            scale={homeWatermarkScale}
            color={homeBorderColor}
          />
        </div>
      )}

      <div
        className={`relative z-10 w-full transition-all ${
          isSearching
            ? 'max-w-3xl mx-auto pt-2 sm:pt-4 pb-10 space-y-6'
            : showExtendedBlocks
            ? `max-w-5xl mx-auto px-1 ${densityPadding}`
            : 'min-h-[calc(100vh-11rem)] max-w-2xl mx-auto flex flex-col items-center justify-center py-5 sm:py-8 px-1'
        } ${
          !isSearching && homeBorderStyle !== 'none'
            ? 'rounded-2xl bg-[#FAF8F4]/72 backdrop-blur-[1px] shadow-[0_8px_30px_rgba(44,26,17,0.06)] my-1 sm:my-2'
            : ''
        }`}
        style={
          !isSearching && homeBorderStyle !== 'none'
            ? {
                paddingLeft: `${homeBorderSafePadding.paddingX}px`,
                paddingRight: `${homeBorderSafePadding.paddingX}px`,
                paddingTop: `${Math.max(20, homeBorderSafePadding.paddingY - 4)}px`,
                paddingBottom: `${Math.max(24, homeBorderSafePadding.paddingY)}px`,
              }
            : undefined
        }
      >
        {/* Optional Inherited Heritage SVG Page Border around Home Canvas */}
        {!isSearching && homeBorderStyle !== 'none' && (
          <ChronicleBorderOverlay
            styleId={homeBorderStyle}
            cornerScale={homeBorderThickness}
            opacity={homeBorderOpacity}
            color={homeBorderColor}
          />
        )}

        {/* Top Utility Row: Home Customization Studio Trigger (Manager / Admin ONLY) */}
        {canSaveGlobal && (
          <div className="relative z-20 w-full flex items-center justify-end gap-2 mb-2">
            <button
              type="button"
              data-testid="home-customize-btn"
              onClick={() => setCustomizeOpen((prev) => !prev)}
              aria-expanded={customizeOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                customizeOpen
                  ? 'bg-emerald-950 text-white border-emerald-950'
                  : 'bg-white/95 border-[#E7E2D8] text-stone-700 hover:border-emerald-900/40 hover:text-emerald-950'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tùy chỉnh trang chủ</span>
            </button>
          </div>
        )}

        {/* RICH HOME CUSTOMIZATION STUDIO (Manager / Admin ONLY) */}
        {canSaveGlobal && customizeOpen && (
          <section
            data-testid="home-customize-panel"
            aria-label="Studio Tùy chỉnh Trang chủ"
            className="relative z-20 w-full bg-white/98 backdrop-blur-xs border border-[#DCD6CA] rounded-2xl p-4 sm:p-5 shadow-md mb-5 space-y-4 text-left"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
              <div>
                <h2 className="font-serif text-lg font-semibold text-stone-900">
                  Studio Tùy chỉnh Trang chủ
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Chọn tranh thủy mặc hoa sen, sự kiện Doodle, khung viền di sản, nền chìm, thư pháp và ẩn/hiện chức năng.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetHomeConfig();
                    setSaveNotice('Đã khôi phục bố cục mặc định.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E2D8] text-xs font-medium text-stone-600 hover:bg-stone-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mặc định</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  aria-label="Đóng bảng tùy chỉnh"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Studio Sub-Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#EFECE4] pb-3">
              {(
                [
                  { id: 'event' as StudioTab, label: 'Sự kiện & Doodle', icon: Sparkles },
                  { id: 'background' as StudioTab, label: 'Tranh nền & Ảnh nổi bật', icon: ImageIcon },
                  { id: 'art' as StudioTab, label: 'Khung, Nền chìm & Thư pháp', icon: Frame },
                  { id: 'banner' as StudioTab, label: 'Banner chữ & Bố cục', icon: Megaphone },
                  { id: 'features' as StudioTab, label: 'Ẩn / Hiện chức năng', icon: EyeOff },
                ]
              ).map((t) => {
                const Icon = t.icon;
                const active = studioTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`studio-tab-${t.id}`}
                    onClick={() => setStudioTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-emerald-900 text-white'
                        : 'bg-[#FAF8F4] text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* STUDIO TAB 1: GOOGLE DOODLE EVENT PRESETS */}
            {studioTab === 'event' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {Object.values(HOME_EVENT_PRESETS).map((preset) => {
                    const active = (homeConfig.eventPreset ?? 'default') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`event-preset-${preset.id}`}
                        onClick={() => handleApplyEventPreset(preset.id)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                          active
                            ? 'border-emerald-900 bg-emerald-950/[0.06] text-emerald-950'
                            : 'border-[#E7E2D8] bg-[#FAF8F4] text-stone-800 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold truncate">{preset.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-emerald-900 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-stone-500 line-clamp-2">
                          {preset.bannerSubtext || preset.doodleTitle || 'Giao diện chuẩn gọn nhẹ'}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EFECE4] items-end">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-stone-700 block">
                      Ảnh sự kiện Doodle tùy chọn
                    </span>
                    <div className="flex items-center gap-2.5">
                      {safeDoodleUrl ? (
                        <img
                          src={safeDoodleUrl}
                          alt="Xem trước ảnh sự kiện"
                          className="w-16 h-10 rounded-lg object-cover border border-[#DCD6CA] shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-10 rounded-lg border border-dashed border-[#DCD6CA] bg-[#FAF8F4] flex items-center justify-center text-[10px] text-stone-400 shrink-0">
                          Huy hiệu
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setStudioPickerTarget('doodle')}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Chọn kho / Tải ảnh</span>
                      </button>
                      {safeDoodleUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeHomeConfig({
                              ...homeConfig,
                              eventPreset: 'custom',
                              eventDoodleUrl: '',
                            })
                          }
                          className="px-2.5 min-h-[36px] rounded-lg border border-[#DCD6CA] text-xs text-stone-600 hover:text-rose-700 cursor-pointer"
                        >
                          Gỡ ảnh
                        </button>
                      )}
                    </div>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-stone-700">
                      Chú thích bên dưới ảnh sự kiện
                    </span>
                    <input
                      type="text"
                      value={homeConfig.eventDoodleTitle ?? ''}
                      onChange={(e) =>
                        onChangeHomeConfig({
                          ...homeConfig,
                          eventDoodleTitle: e.target.value,
                        })
                      }
                      placeholder="vd: Kính chúc Xuân An Khang · Đại lễ Giỗ Tổ"
                      className="w-full min-h-[36px] px-3 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* STUDIO TAB 2: FINE-ART WATERCOLOR BACKGROUNDS & FEATURED PHOTO STRIP */}
            {studioTab === 'background' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
                      Tranh nền Thủy mặc &amp; Hoa sen nghệ thuật (Ưu tiên thanh thoát)
                    </p>
                    <span className="text-[10.5px] text-stone-500">
                      Tự cân sáng giữa trang cho chữ rõ nét
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {watercolorBgPresets.map((bg) => {
                      const active = (homeConfig.backgroundImageUrl ?? '') === bg.url;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          data-testid={`bg-preset-${bg.id}`}
                          onClick={() =>
                            onChangeHomeConfig({
                              ...homeConfig,
                              backgroundImageUrl: bg.url,
                              backgroundOpacity:
                                bg.url && bg.recommendedOpacity
                                  ? bg.recommendedOpacity
                                  : homeConfig.backgroundOpacity ?? 18,
                            })
                          }
                          className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-emerald-900 bg-emerald-950/[0.06] ring-1 ring-emerald-900/20'
                              : 'border-[#E7E2D8] bg-[#FAF8F4] hover:bg-white'
                          }`}
                        >
                          <div className="h-14 rounded-lg overflow-hidden bg-[#EFECE4] border border-[#E6E1D6] flex items-center justify-center">
                            {bg.url ? (
                              <img src={bg.url} alt={bg.label} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-[10px] text-stone-400">Giấy trơn</span>
                            )}
                          </div>
                          <p className="text-[10.5px] font-medium text-stone-800 leading-tight line-clamp-2">
                            {bg.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    Ảnh di sản Từ đường &amp; Gia phả
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {heritagePhotoBgPresets.map((bg) => {
                      const active = (homeConfig.backgroundImageUrl ?? '') === bg.url;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          data-testid={`bg-preset-${bg.id}`}
                          onClick={() =>
                            onChangeHomeConfig({
                              ...homeConfig,
                              backgroundImageUrl: bg.url,
                              backgroundOpacity: bg.recommendedOpacity ?? 18,
                            })
                          }
                          className={`p-1.5 rounded-xl border text-left transition-colors cursor-pointer space-y-1.5 ${
                            active
                              ? 'border-emerald-900 bg-emerald-950/[0.06]'
                              : 'border-[#E7E2D8] bg-[#FAF8F4] hover:bg-white'
                          }`}
                        >
                          <div className="h-12 rounded-lg overflow-hidden bg-[#EFECE4] border border-[#E6E1D6] flex items-center justify-center">
                            <img src={bg.url} alt={bg.label} className="w-full h-full object-cover" />
                          </div>
                          <p className="text-[10.5px] font-medium text-stone-800 truncate">{bg.label}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center pt-1">
                  <div className="sm:col-span-7 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStudioPickerTarget('background')}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tải ảnh nền từ máy / Kho ảnh</span>
                    </button>
                    {safeBgUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onChangeHomeConfig({
                            ...homeConfig,
                            backgroundImageUrl: '',
                          })
                        }
                        className="px-3 min-h-[36px] rounded-lg border border-[#DCD6CA] text-xs text-stone-600 hover:text-rose-700 cursor-pointer"
                      >
                        Dùng nền giấy trơn
                      </button>
                    )}
                  </div>
                  <label className="sm:col-span-5 block space-y-1">
                    <span className="text-xs font-medium text-stone-700">
                      Độ hiện rõ tranh nền: {bgOpacity}%
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={65}
                      value={bgOpacity}
                      onChange={(e) =>
                        onChangeHomeConfig({
                          ...homeConfig,
                          backgroundOpacity: Number(e.target.value),
                        })
                      }
                      className="w-full accent-emerald-900"
                    />
                  </label>
                </div>

                {/* Featured Images Strip Manager */}
                <div className="pt-3 border-t border-[#EFECE4] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-stone-800">
                      Dải ảnh nổi bật trên Trang chủ (tối đa 6 ảnh)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={(homeConfig.featuredImages?.length ?? 0) >= 6}
                        onClick={() => setStudioPickerTarget('featured')}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Chọn từ kho / Tải ảnh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleBlock('showFeaturedGallery')}
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer ${
                          homeConfig.showFeaturedGallery
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-white text-stone-600 border-[#DCD6CA]'
                        }`}
                      >
                        {homeConfig.showFeaturedGallery ? 'Đang hiển thị' : 'Đang ẩn'}
                      </button>
                    </div>
                  </div>
                  {(homeConfig.featuredImages?.length ?? 0) > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {(homeConfig.featuredImages ?? []).map((img) => (
                        <div
                          key={img.url}
                          className="relative aspect-[4/3] rounded-lg overflow-hidden border border-[#E6E1D6] group"
                        >
                          <img
                            src={img.url}
                            alt={img.caption || 'Ảnh nổi bật'}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label="Xóa ảnh nổi bật"
                            onClick={() => handleRemoveFeaturedImage(img.url)}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-stone-950/75 text-white flex items-center justify-center opacity-90 hover:bg-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STUDIO TAB 3 (INHERITED FROM CHRONICLE): BORDERS, WATERMARK & CALLIGRAPHY */}
            {studioTab === 'art' && (
              <div className="space-y-4">
                {/* 1-click Curated Heritage Combos */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
                    Bộ phong cách đồng bộ nhanh (Kế thừa từ Sách Sử tộc)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        {
                          id: 'lotus-serenity',
                          label: 'Sen Thủy mặc',
                          desc: 'Tranh hoa sen + Viền Đài Sen',
                          patch: {
                            backgroundImageUrl: '/images/bg_lotus_pink_watercolor.jpg',
                            backgroundOpacity: 44,
                            borderStyle: 'lotus-four-seasons' as const,
                            borderColor: '#9A7B3E',
                            borderOpacity: 74,
                            borderThickness: 92,
                            watermarkType: 'none' as const,
                            paperTexture: true,
                            titleFont: 'utm-thuphap-thien-an' as const,
                          },
                        },
                        {
                          id: 'heritage-drum',
                          label: 'Di Sản Trống đồng',
                          desc: 'Khung Triện + Trống đồng chìm',
                          patch: {
                            backgroundImageUrl: '/images/bg_truc_mai_do_paper.jpg',
                            backgroundOpacity: 32,
                            borderStyle: 'meander-seal' as const,
                            borderColor: '#9A7B3E',
                            borderOpacity: 80,
                            borderThickness: 92,
                            watermarkType: 'dong-son-drum' as const,
                            watermarkOpacity: 7,
                            watermarkScale: 100,
                            paperTexture: true,
                            titleFont: 'utm-ong-do-gia' as const,
                          },
                        },
                        {
                          id: 'imperial-cranes',
                          label: 'Hoàng Triều Song Hạc',
                          desc: 'Sơn thủy + Rồng Phượng & Châu',
                          patch: {
                            backgroundImageUrl: '/images/bg_son_thuy_cranes.jpg',
                            backgroundOpacity: 40,
                            borderStyle: 'dragon-phoenix' as const,
                            borderColor: '#8B1E1E',
                            borderOpacity: 76,
                            borderThickness: 95,
                            watermarkType: 'longevity-five-bats' as const,
                            watermarkOpacity: 6,
                            paperTexture: true,
                            titleFont: 'charm' as const,
                          },
                        },
                        {
                          id: 'clean-minimal',
                          label: 'Tối giản Thanh lịch',
                          desc: 'Không khung, chữ chuẩn gọn nhẹ',
                          patch: {
                            borderStyle: 'none' as const,
                            watermarkType: 'none' as const,
                            paperTexture: false,
                            titleFont: 'inherit' as const,
                            mottoFont: 'inherit' as const,
                            bannerFont: 'inherit' as const,
                          },
                        },
                      ] as const
                    ).map((combo) => (
                      <button
                        key={combo.id}
                        type="button"
                        onClick={() => {
                          onChangeHomeConfig({ ...homeConfig, ...combo.patch });
                          setSaveNotice(`Đã áp dụng bộ giao diện "${combo.label}" cho Trang chủ.`);
                        }}
                        className="p-2.5 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-white hover:border-emerald-900/50 text-left transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-stone-900">{combo.label}</p>
                        <p className="text-[10.5px] text-stone-500 mt-0.5 line-clamp-1">{combo.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Border Picker */}
                <div className="space-y-2.5 pt-2 border-t border-[#EFECE4]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                      Khung họa tiết Trang chủ (7 mẫu chi tiết)
                    </p>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-stone-500">Màu khung:</span>
                      {HOME_BORDER_COLORS.map((c) => {
                        const active = homeBorderColor.toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={c.hex}
                            type="button"
                            title={c.label}
                            onClick={() => onChangeHomeConfig({ ...homeConfig, borderColor: c.hex })}
                            className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                              active ? 'border-stone-900 scale-110' : 'border-white shadow-xs'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {CHRONICLE_BORDER_OPTIONS.map((opt) => {
                      const active = homeBorderStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`home-border-${opt.id}`}
                          onClick={() => onChangeHomeConfig({ ...homeConfig, borderStyle: opt.id })}
                          className={`p-2 rounded-xl border text-left transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                            active
                              ? 'border-emerald-900 bg-emerald-950/[0.06] text-emerald-950'
                              : 'border-[#E7E2D8] bg-[#FAF8F4] text-stone-700 hover:bg-white'
                          }`}
                        >
                          <div
                            className="w-11 h-11 rounded-lg bg-white border border-[#EAE4D8] flex items-center justify-center p-1"
                            style={{ color: homeBorderColor }}
                          >
                            {opt.id === 'none' ? (
                              <span className="text-[10px] text-stone-400">Trống</span>
                            ) : (
                              <BorderCornerPreview styleId={opt.id} className="w-full h-full" />
                            )}
                          </div>
                          <span className="text-[10.5px] font-medium text-center leading-tight line-clamp-2">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {homeBorderStyle !== 'none' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="block space-y-1">
                        <span className="text-xs text-stone-700">
                          Cỡ hoa văn góc khung: {homeBorderThickness}%
                        </span>
                        <input
                          type="range"
                          min={75}
                          max={135}
                          value={homeBorderThickness}
                          onChange={(e) =>
                            onChangeHomeConfig({
                              ...homeConfig,
                              borderThickness: Number(e.target.value),
                            })
                          }
                          className="w-full accent-emerald-900"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs text-stone-700">
                          Độ đậm nhạt khung: {homeBorderOpacity}%
                        </span>
                        <input
                          type="range"
                          min={20}
                          max={100}
                          value={homeBorderOpacity}
                          onChange={(e) =>
                            onChangeHomeConfig({
                              ...homeConfig,
                              borderOpacity: Number(e.target.value),
                            })
                          }
                          className="w-full accent-emerald-900"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Watermark Picker */}
                <div className="space-y-2.5 pt-2 border-t border-[#EFECE4]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                      Họa tiết nền chìm giữa Trang chủ (8 mẫu)
                    </p>
                    <label className="inline-flex items-center gap-1.5 text-xs text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={homePaperTexture}
                        onChange={(e) =>
                          onChangeHomeConfig({ ...homeConfig, paperTexture: e.target.checked })
                        }
                        className="accent-emerald-900"
                      />
                      <span>Vân giấy dó cổ</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                    {CHRONICLE_WATERMARK_OPTIONS.map((opt) => {
                      const active = homeWatermarkType === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`home-watermark-${opt.id}`}
                          onClick={() => onChangeHomeConfig({ ...homeConfig, watermarkType: opt.id })}
                          className={`p-1.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                            active
                              ? 'border-emerald-900 bg-emerald-950/[0.06] text-emerald-950'
                              : 'border-[#E7E2D8] bg-[#FAF8F4] text-stone-700 hover:bg-white'
                          }`}
                        >
                          <div
                            className="w-10 h-10 rounded-full bg-white border border-[#EAE4D8] flex items-center justify-center p-1"
                            style={{ color: homeBorderColor }}
                          >
                            {opt.id === 'none' ? (
                              <span className="text-[10px] text-stone-400">Không</span>
                            ) : (
                              <WatermarkMedallionArt styleId={opt.id} className="w-full h-full" />
                            )}
                          </div>
                          <span className="text-[10px] font-medium text-center leading-tight line-clamp-2">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {homeWatermarkType !== 'none' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="block space-y-1">
                        <span className="text-xs text-stone-700">
                          Độ mờ nền chìm: {homeWatermarkOpacity}%
                        </span>
                        <input
                          type="range"
                          min={2}
                          max={25}
                          value={homeWatermarkOpacity}
                          onChange={(e) =>
                            onChangeHomeConfig({
                              ...homeConfig,
                              watermarkOpacity: Number(e.target.value),
                            })
                          }
                          className="w-full accent-emerald-900"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs text-stone-700">
                          Kích thước họa tiết: {homeWatermarkScale}%
                        </span>
                        <input
                          type="range"
                          min={55}
                          max={135}
                          value={homeWatermarkScale}
                          onChange={(e) =>
                            onChangeHomeConfig({
                              ...homeConfig,
                              watermarkScale: Number(e.target.value),
                            })
                          }
                          className="w-full accent-emerald-900"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Calligraphy Fonts for Home Title, Motto & Banner */}
                <div className="space-y-2.5 pt-2 border-t border-[#EFECE4]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                      <Type className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                      <span>Kiểu chữ Thư pháp Trang chủ</span>
                    </span>
                    {homeConfig.titleFont && homeConfig.titleFont !== 'inherit' && (
                      <button
                        type="button"
                        onClick={() =>
                          onChangeHomeConfig({
                            ...homeConfig,
                            mottoFont: homeConfig.titleFont,
                            bannerFont: homeConfig.titleFont,
                          })
                        }
                        className="text-[11px] font-medium text-emerald-900 hover:underline cursor-pointer"
                      >
                        Áp kiểu tên dòng họ cho cả 3 mục
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        { field: 'titleFont' as const, label: 'Tên Dòng họ (Tiêu đề lớn)' },
                        { field: 'mottoFont' as const, label: 'Khẩu hiệu / Gia huấn' },
                        { field: 'bannerFont' as const, label: 'Chữ Banner thông báo' },
                      ]
                    ).map(({ field, label }) => {
                      const val = (homeConfig[field] ?? 'inherit') as ChronicleCalligraphyFontId;
                      return (
                        <label key={field} className="block space-y-1">
                          <span className="text-xs font-medium text-stone-700">{label}</span>
                          <select
                            data-testid={`home-font-${field}`}
                            value={val}
                            onChange={(e) =>
                              onChangeHomeConfig({
                                ...homeConfig,
                                [field]: e.target.value as ChronicleCalligraphyFontId,
                              })
                            }
                            className="w-full min-h-[36px] px-2.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                          >
                            {CHRONICLE_CALLIGRAPHY_FONT_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.id === 'inherit' ? 'Mặc định hệ thống (Serif chuẩn)' : opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STUDIO TAB 4: BANNER TEXT & LAYOUT */}
            {studioTab === 'banner' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-stone-700">
                      Nội dung Banner chữ thông báo (để trống để ẩn)
                    </span>
                    <input
                      type="text"
                      data-testid="home-banner-text-input"
                      value={homeConfig.bannerText ?? ''}
                      onChange={(e) =>
                        onChangeHomeConfig({ ...homeConfig, bannerText: e.target.value })
                      }
                      placeholder="vd: Thông báo Họp họ & Lễ Giỗ Tổ ngày 14/2 Âm lịch"
                      className="w-full min-h-[38px] px-3 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-stone-700">Dòng phụ Banner</span>
                    <input
                      type="text"
                      value={homeConfig.bannerSubtext ?? ''}
                      onChange={(e) =>
                        onChangeHomeConfig({ ...homeConfig, bannerSubtext: e.target.value })
                      }
                      placeholder="vd: Địa điểm: Nhà thờ họ Đinh Xuân · Đón tiếp từ 07:30"
                      className="w-full min-h-[38px] px-3 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs text-stone-900"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-stone-600">Tông màu Banner:</span>
                  {(
                    [
                      { id: 'emerald', label: 'Xanh Gia tộc' },
                      { id: 'amber', label: 'Vàng Truyền thống' },
                      { id: 'crimson', label: 'Son Lễ hội / Tết' },
                      { id: 'stone', label: 'Giấy Dó Trang nhã' },
                    ] as const
                  ).map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => onChangeHomeConfig({ ...homeConfig, bannerTone: tone.id })}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                        (homeConfig.bannerTone ?? 'emerald') === tone.id
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : 'bg-[#FAF8F4] text-stone-700 border-[#E7E2D8]'
                      }`}
                    >
                      {tone.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#EFECE4]">
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Chế độ bố cục
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="home-layout-minimal"
                        onClick={() => handleSelectLayoutPreset('minimal')}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          homeConfig.layoutMode === 'minimal'
                            ? 'bg-emerald-950/[0.06] border-emerald-900 text-emerald-950'
                            : 'bg-[#FAF8F4] border-[#E7E2D8] text-stone-700 hover:bg-white'
                        }`}
                      >
                        <p className="text-xs font-semibold">Tối giản tra cứu</p>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          Gọn nhẹ như trang chủ Google
                        </p>
                      </button>
                      <button
                        type="button"
                        data-testid="home-layout-dashboard"
                        onClick={() => handleSelectLayoutPreset('dashboard')}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          homeConfig.layoutMode === 'dashboard'
                            ? 'bg-emerald-950/[0.06] border-emerald-900 text-emerald-950'
                            : 'bg-[#FAF8F4] border-[#E7E2D8] text-stone-700 hover:bg-white'
                        }`}
                      >
                        <p className="text-xs font-semibold">Tổng quan đầy đủ</p>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          Ảnh từ đường, thống kê &amp; lịch giỗ
                        </p>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Mật độ &amp; Các khối nội dung
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { key: 'showHeroBanner', label: 'Ảnh bìa Từ đường' },
                          { key: 'showQuickStats', label: 'Thẻ thống kê nhanh' },
                          { key: 'showUpcomingAlerts', label: 'Lịch giỗ & Mừng thọ' },
                          { key: 'showShortcuts', label: 'Lối tắt nghiệp vụ' },
                          { key: 'showChronicleQuote', label: 'Trích dẫn Gia huấn' },
                        ] as const
                      ).map((item) => {
                        const active = homeConfig[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            data-testid={`home-toggle-${item.key}`}
                            onClick={() => handleToggleBlock(item.key)}
                            aria-pressed={active}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium cursor-pointer ${
                              active
                                ? 'bg-emerald-950/[0.08] border-emerald-900/50 text-emerald-950'
                                : 'bg-white border-[#E7E2D8] text-stone-500'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 text-emerald-900" />}
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STUDIO TAB 4: HIDE / SHOW APP FEATURES */}
            {studioTab === 'features' && (
              <div className="space-y-3">
                <p className="text-xs text-stone-600">
                  Chọn bật hoặc ẩn các mục chức năng trên thanh điều hướng bên trái và thanh lối tắt Trang chủ cho gọn gàng theo nhu cầu sử dụng.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {TOGGLEABLE_FEATURES.map((feat) => {
                    const isVisible = !hiddenSet.has(feat.id);
                    return (
                      <button
                        key={feat.id}
                        type="button"
                        data-testid={`feature-toggle-${feat.id}`}
                        onClick={() => handleToggleHiddenFeature(feat.id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                          isVisible
                            ? 'border-emerald-900/35 bg-emerald-950/[0.05] text-emerald-950'
                            : 'border-[#E7E2D8] bg-[#FAF8F4] text-stone-400 line-through'
                        }`}
                      >
                        <span>{feat.label}</span>
                        <span className="text-[10px] font-semibold no-underline">
                          {isVisible ? 'Đang hiện' : 'Đã ẩn'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Global Defaults Save (Manager / Admin) */}
            {canSaveGlobal && (
              <div className="pt-3 border-t border-[#EFECE4] space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">
                  Thiết lập mặc định toàn dòng họ (Quản lý / Quản trị viên)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-stone-700">Tên hiển thị dòng họ</span>
                    <input
                      type="text"
                      value={draftClanName}
                      onChange={(e) => setDraftClanName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-stone-700">Khẩu hiệu / Gia huấn</span>
                    <input
                      type="text"
                      value={draftMotto}
                      onChange={(e) => setDraftMotto(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-sm text-stone-900 focus:bg-white focus:border-emerald-900 focus:outline-none"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-stone-500">
                    Mọi tùy chỉnh cá nhân tự lưu trên máy bạn. Nhấn nút bên phải để áp dụng chung cho toàn dòng họ.
                  </p>
                  <button
                    type="button"
                    disabled={savingCloud}
                    onClick={handleSaveCloudDefaults}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{savingCloud ? 'Đang lưu...' : 'Lưu làm mặc định toàn họ'}</span>
                  </button>
                </div>
              </div>
            )}

            {saveNotice && (
              <p className="text-xs text-emerald-900 bg-emerald-950/[0.05] border border-emerald-900/15 rounded-lg px-3 py-2">
                {saveNotice}
              </p>
            )}
          </section>
        )}

        {/* Optional Announcement Text Banner */}
        {!isSearching && homeConfig.bannerText && homeConfig.bannerText.trim() && (
          <div
            data-testid="home-announcement-banner"
            className={`relative z-20 w-full rounded-2xl border px-4 sm:px-5 py-3 mb-4 flex items-center justify-between gap-3 ${bannerToneCls}`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Megaphone className="w-4 h-4 shrink-0 mt-0.5 opacity-90" aria-hidden="true" />
              <div className="min-w-0">
                <p
                  className={`${
                    bannerFontResolved?.isCalligraphy
                      ? 'text-base sm:text-lg font-normal leading-snug'
                      : 'text-xs sm:text-sm font-semibold leading-snug'
                  }`}
                  style={
                    bannerFontResolved ? { fontFamily: bannerFontResolved.fontFamily } : undefined
                  }
                >
                  {homeConfig.bannerText}
                </p>
                {homeConfig.bannerSubtext && (
                  <p className="text-[11px] sm:text-xs opacity-85 mt-0.5 leading-snug">
                    {homeConfig.bannerSubtext}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Optional Ancestral Hall Hero Banner */}
        {!isSearching && homeConfig.showHeroBanner && (
          <div
            data-testid="home-hero-banner"
            className="relative z-20 w-full overflow-hidden rounded-2xl border border-[#DCD6CA] bg-emerald-950 text-white shadow-sm mb-2"
          >
            <img
              src="/images/hero_ancestral_hall_1797943271920.jpg"
              alt="Nhà thờ họ Đinh Xuân"
              className="w-full h-44 sm:h-56 object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/90 via-emerald-950/45 to-emerald-950/20" />
            <div className="absolute inset-0 p-5 sm:p-7 flex flex-col justify-end">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1.5 max-w-2xl">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200/90">
                    Lưu giữ gia phả &amp; truyền thống dòng họ
                  </p>
                  <h1
                    className={`font-serif tracking-tight text-white ${
                      titleFontResolved?.isCalligraphy
                        ? 'text-3xl sm:text-5xl font-normal leading-[1.2]'
                        : 'text-2xl sm:text-4xl font-semibold'
                    }`}
                    style={
                      titleFontResolved ? { fontFamily: titleFontResolved.fontFamily } : undefined
                    }
                  >
                    {clanName}
                  </h1>
                  <p
                    className={`${
                      mottoFontResolved?.isCalligraphy
                        ? 'text-base sm:text-lg text-amber-100/95 leading-snug'
                        : 'text-xs sm:text-sm text-stone-200/95 leading-relaxed'
                    }`}
                    style={
                      mottoFontResolved ? { fontFamily: mottoFontResolved.fontFamily } : undefined
                    }
                  >
                    {motto}
                  </p>
                </div>
                <div className="hidden sm:flex items-center gap-4 text-xs text-stone-200 tabular-nums">
                  <div>
                    <p className="text-lg font-serif font-semibold text-white">
                      {quickStats.total}
                    </p>
                    <p className="text-[11px] text-stone-300">Hồ sơ thành viên</p>
                  </div>
                  <div className="w-px h-8 bg-white/20" />
                  <div>
                    <p className="text-lg font-serif font-semibold text-white">
                      {quickStats.generations} đời
                    </p>
                    <p className="text-[11px] text-stone-300">Thế thứ liên tục</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Google-Doodle Event Showcase OR Calm Heritage Wordmark */}
        {!isSearching && !homeConfig.showHeroBanner && (
          <div className="relative z-20 text-center space-y-3 mb-6 sm:mb-7 w-full">
            {safeDoodleUrl ? (
              <div
                data-testid="home-event-doodle"
                className="mx-auto max-w-lg rounded-2xl overflow-hidden border border-[#E6E1D6] bg-white shadow-xs"
              >
                <img
                  src={safeDoodleUrl}
                  alt={homeConfig.eventDoodleTitle || clanName}
                  className="w-full h-36 sm:h-44 object-cover"
                />
                {homeConfig.eventDoodleTitle && (
                  <p className="px-4 py-2 text-xs font-medium text-emerald-950 bg-[#FAF8F4] border-t border-[#EFECE4]">
                    {homeConfig.eventDoodleTitle}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex justify-center">
                <ClanEmblem size="lg" className="shadow-md" />
              </div>
            )}
            <h1
              className={`font-serif tracking-tight text-stone-950 ${
                titleFontResolved?.isCalligraphy
                  ? 'text-[34px] sm:text-[54px] font-normal leading-[1.22]'
                  : 'text-3xl sm:text-5xl font-semibold'
              }`}
              style={titleFontResolved ? { fontFamily: titleFontResolved.fontFamily } : undefined}
            >
              {clanName}
            </h1>
            <p
              className={`max-w-md mx-auto font-medium ${
                mottoFontResolved?.isCalligraphy
                  ? 'text-lg sm:text-[22px] text-stone-900 leading-snug'
                  : 'text-sm sm:text-[15.5px] text-stone-800 leading-relaxed'
              }`}
              style={mottoFontResolved ? { fontFamily: mottoFontResolved.fontFamily } : undefined}
            >
              {motto}
            </p>
          </div>
        )}

        {/* Prominent Smart Universal Search Input (GAS Parity + Structured Query & History) */}
        <div
          className={`w-full space-y-2.5 ${showExtendedBlocks && !isSearching ? 'max-w-3xl mx-auto' : ''}`}
        >
          <div className="relative group z-20">
            <label htmlFor="home-universal-search" className="sr-only">
              Tra cứu thông minh thành viên theo họ tên, cha mẹ, vợ chồng, SĐT, Gmail, ngày giỗ, đời, năm sinh
            </label>
            <Search
              className="w-5 h-5 text-stone-700 group-focus-within:text-emerald-900 absolute left-5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors"
              aria-hidden="true"
            />
            <input
              id="home-universal-search"
              data-testid="home-search-input"
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onKeyDown={handleSearchKeyDown}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder={
                canSaveGlobal
                  ? 'Tìm tên, viết tắt, SĐT, Gmail, "đời 5", "vợ...", "giỗ 15/8"...'
                  : 'Tìm tên, viết tắt, năm sinh, "đời 5", "con ông...", "giỗ 15/8"...'
              }
              className="w-full h-13 sm:h-14 pl-12 sm:pl-13 pr-11 sm:pr-24 rounded-full bg-white/98 border border-[#B8B0A2] text-sm sm:text-[15.5px] font-medium text-stone-950 placeholder:text-stone-600 shadow-[0_3px_14px_rgba(28,25,23,0.08)] hover:border-stone-600 focus:border-emerald-900 focus:shadow-[0_4px_20px_rgba(6,78,59,0.12)] focus:outline-none transition-all"
            />
            <div className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveResultIdx(-1);
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-stone-600 hover:text-stone-950 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {!query && (
                <kbd className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[#F5F2EB] border border-[#CFC8B9] font-mono text-[11px] font-semibold text-stone-700">
                  Ctrl+K
                </kbd>
              )}
            </div>

            {/* Empty-focus Smart Panel: Recent Searches + Contextual Quick Chips */}
            {searchFocused && !query.trim() && (
              <div
                data-testid="home-search-suggestions"
                className="absolute left-0 right-0 top-full mt-2 bg-white border border-[#DCD6CA] rounded-2xl shadow-xl p-4 space-y-3.5 text-left z-30"
              >
                {recentSearches.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                        <History className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tìm gần đây</span>
                      </span>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          clearRecentSearches();
                          setRecentSearches([]);
                        }}
                        className="text-[11.5px] font-medium text-stone-500 hover:text-rose-700 cursor-pointer"
                      >
                        Xóa lịch sử
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {recentSearches.map((item) => (
                        <div
                          key={item}
                          className="inline-flex items-center rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] text-xs text-stone-800 hover:border-emerald-900/40"
                        >
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyQuickQuery(item);
                            }}
                            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 cursor-pointer"
                          >
                            <Clock className="w-3 h-3 text-stone-400" aria-hidden="true" />
                            <span>{item}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Xóa "${item}" khỏi lịch sử`}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setRecentSearches(removeRecentSearch(item));
                            }}
                            className="pr-2 pl-0.5 py-1.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                    <span>Gợi ý tra cứu thông minh</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {quickChips.map((chip) => (
                      <button
                        key={chip.query}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applyQuickQuery(chip.query);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] bg-white hover:bg-emerald-950/[0.04] hover:border-emerald-900/40 text-xs font-medium text-stone-700 hover:text-emerald-950 transition-colors cursor-pointer"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="pt-2 border-t border-[#EFECE4] text-[11.5px] text-stone-500 leading-relaxed">
                  Mẹo: gõ không dấu, tên viết tắt (<strong className="text-stone-700">dxt</strong>), lọc{' '}
                  <strong className="text-stone-700">đời 5</strong>, khoảng năm{' '}
                  <strong className="text-stone-700">1980-1990</strong>, thân nhân{' '}
                  <strong className="text-stone-700">con ông...</strong> /{' '}
                  <strong className="text-stone-700">vợ...</strong> hoặc{' '}
                  <strong className="text-stone-700">giỗ 15/8</strong>.
                </p>
              </div>
            )}
          </div>

          {/* Live Parsed Smart Filter Understanding Strip */}
          {isSearching && parsedQuery.chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-2 text-[11.5px] text-stone-600">
              <span className="text-stone-500">Hiểu tự động:</span>
              {parsedQuery.chips.map((chip, idx) => (
                <span
                  key={`${chip.kind}-${idx}`}
                  className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-950/[0.06] border border-emerald-900/15 text-emerald-950 font-medium"
                >
                  {chip.label}
                </span>
              ))}
            </div>
          )}

          {/* Shortcut Bar (respects hiddenFeatures; symmetrical 2-col grid on mobile, inline pills on desktop) */}
          {!isSearching && homeConfig.showShortcuts && (
            <div className="pt-2 grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center gap-2 sm:gap-2.5">
              {!hiddenSet.has('directory') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('directory')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-white/95 border border-[#CFC8B9] shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:border-emerald-900/50 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Danh bạ ({members.length})</span>
                </button>
              )}
              {!hiddenSet.has('tree') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('tree')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-white/95 border border-[#CFC8B9] shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:border-emerald-900/50 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Cây gia phả</span>
                </button>
              )}
              {!hiddenSet.has('relationship') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('relationship')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-white/95 border border-[#CFC8B9] shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:border-emerald-900/50 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Tra xưng hô</span>
                </button>
              )}
              {!hiddenSet.has('events') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('events')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-white/95 border border-[#CFC8B9] shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:border-emerald-900/50 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-amber-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Lịch giỗ &amp; Mộ phần</span>
                </button>
              )}
              {isDashboardMode && !hiddenSet.has('gallery') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('gallery')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-white/95 border border-[#CFC8B9] shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:border-emerald-900/50 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Thư viện ảnh</span>
                </button>
              )}
              {isDashboardMode && !hiddenSet.has('stats') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('stats')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-white/95 border border-[#CFC8B9] shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:border-emerald-900/50 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Thống kê</span>
                </button>
              )}
            </div>
          )}

          {/* Quiet Next Memorial Whisper in Minimal Mode */}
          {!isSearching && !isDashboardMode && homeConfig.showUpcomingAlerts && nextAlert && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={onOpenAlerts}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 border border-amber-900/35 shadow-2xs text-xs font-medium text-amber-950 hover:bg-amber-50 transition-colors max-w-full min-w-0 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-amber-800 shrink-0" aria-hidden="true" />
                <span className="truncate min-w-0">
                  <span className="font-semibold">{nextAlert.badge}</span> · {nextAlert.title}
                </span>
                <ArrowRight className="w-3 h-3 shrink-0 opacity-85" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Optional Featured Photo Strip */}
        {!isSearching &&
          homeConfig.showFeaturedGallery &&
          (homeConfig.featuredImages?.length ?? 0) > 0 && (
            <section
              data-testid="home-featured-gallery"
              aria-label="Ảnh nổi bật dòng họ"
              className="w-full pt-3"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(homeConfig.featuredImages ?? []).map((img, idx) => (
                  <div
                    key={`${img.url}-${idx}`}
                    className="aspect-[16/10] rounded-xl overflow-hidden border border-[#E6E1D6] bg-white shadow-xs"
                  >
                    <img
                      src={img.url}
                      alt={img.caption || `Ảnh nổi bật dòng họ ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

        {/* Optional Quick Stats Strip */}
        {!isSearching && homeConfig.showQuickStats && (
          <section
            data-testid="home-quick-stats"
            aria-label="Thống kê nhanh dòng họ"
            className="w-full grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1"
          >
            <button
              type="button"
              onClick={() => onNavigateTab('directory')}
              className="text-left bg-white/95 border border-[#CFC8B9] shadow-2xs rounded-xl p-4 hover:border-emerald-900/50 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700">
                Tổng hồ sơ
              </p>
              <p className="font-serif text-2xl sm:text-3xl font-bold text-stone-950 mt-1 tabular-nums">
                {quickStats.total}
              </p>
              <p className="text-xs font-medium text-stone-700 mt-1">Chính tộc &amp; Dâu / Rể</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('directory')}
              className="text-left bg-white/95 border border-[#CFC8B9] shadow-2xs rounded-xl p-4 hover:border-emerald-900/50 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700">
                Chính tộc hiện tại
              </p>
              <p className="font-serif text-2xl sm:text-3xl font-bold text-emerald-900 mt-1 tabular-nums">
                {quickStats.livingBlood}
              </p>
              <p className="text-xs font-medium text-stone-700 mt-1">Con cháu đang sinh sống</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('tree')}
              className="text-left bg-white/95 border border-[#CFC8B9] shadow-2xs rounded-xl p-4 hover:border-emerald-900/50 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700">
                Số đời ghi nhận
              </p>
              <p className="font-serif text-2xl sm:text-3xl font-bold text-stone-950 mt-1 tabular-nums">
                {quickStats.generations}
              </p>
              <p className="text-xs font-medium text-stone-700 mt-1">Xem cây gia phả 5 đời &amp; toàn họ</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('stats')}
              className="text-left bg-white/95 border border-[#CFC8B9] shadow-2xs rounded-xl p-4 hover:border-emerald-900/50 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700">
                Dâu &amp; Rể
              </p>
              <p className="font-serif text-2xl sm:text-3xl font-bold text-amber-900 mt-1 tabular-nums">
                {quickStats.inLaws}
              </p>
              <p className="text-xs font-medium text-stone-700 mt-1">Xem chi tiết cơ cấu thế hệ</p>
            </button>
          </section>
        )}

        {/* Upcoming Memorials & Longevity Card */}
        {!isSearching &&
          isDashboardMode &&
          homeConfig.showUpcomingAlerts &&
          upcomingAlerts.length > 0 && (
            <section
              aria-label="Lịch giỗ sắp tới và mừng thọ"
              className="w-full bg-white/95 border border-[#CFC8B9] shadow-2xs rounded-2xl overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E1D6] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-800" aria-hidden="true" />
                  <h2 className="font-serif text-base font-bold text-stone-950">
                    Ngày giỗ sắp tới &amp; Mừng thọ
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onOpenAlerts}
                  className="text-xs font-semibold text-emerald-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Mở tất cả thông báo</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E6E1D6]">
                {upcomingAlerts.slice(0, 4).map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() =>
                      alert.memberId ? onQuickViewProfile(alert.memberId) : onOpenAlerts()
                    }
                    className="text-left px-4 sm:px-5 py-3 hover:bg-[#FAF8F4] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-950 truncate">{alert.title}</p>
                      {alert.subtitle && (
                        <p className="text-xs font-medium text-stone-700 truncate mt-0.5">{alert.subtitle}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-950/[0.08] text-amber-950">
                      {alert.badge}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

        {/* Rotating Chronicle Quote (refreshes every visit + 1-click next quote) */}
        {!isSearching && homeConfig.showChronicleQuote && (
          <section
            aria-label="Trích dẫn Gia huấn và Sử tộc"
            className="w-full bg-white/95 border border-[#CFC8B9] shadow-2xs rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                  {activeQuote.source}
                </p>
                {quotePool.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setQuoteIdx((prev) => (prev + 1) % quotePool.length)}
                    title="Đổi trích dẫn Sử tộc khác"
                    aria-label="Đổi trích dẫn Sử tộc khác"
                    className="p-1 rounded-full text-stone-600 hover:text-emerald-900 hover:bg-stone-100 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              <p className="font-serif italic text-sm sm:text-base font-medium text-stone-900 leading-relaxed">
                “{activeQuote.text}”
              </p>
            </div>
            <button
              type="button"
              data-testid="home-read-chronicle-btn"
              onClick={() => onNavigateTab('chronicle')}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FAF8F4] border border-[#CFC8B9] text-xs font-semibold text-emerald-950 hover:border-emerald-900/50 hover:bg-emerald-950/[0.06] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
              <span>Đọc Sử tộc</span>
            </button>
          </section>
        )}

        {/* Live Instant Search Results */}
        {isSearching && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E7E2D8] pb-3">
              <p className="text-xs sm:text-sm text-stone-500 tabular-nums">
                Tìm thấy{' '}
                <strong className="font-semibold text-stone-900">{memberMatches.length}</strong> hồ sơ
                {eventMatches.length > 0 ? ` và ${eventMatches.length} sự kiện` : ''} cho “{trimmed}”
              </p>
              <div className="flex items-center gap-1" role="group" aria-label="Lọc nhanh kết quả">
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'dinhxuan', label: 'Chính tộc' },
                    { id: 'living', label: 'Còn sống' },
                    { id: 'deceased', label: 'Đã mất' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setQuickFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      quickFilter === opt.id
                        ? 'bg-emerald-900 text-white'
                        : 'text-stone-600 hover:bg-stone-200/70'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {eventMatches.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  Ngày giỗ &amp; Sự kiện khớp từ khóa
                </p>
                <div className="bg-white border border-[#E7E2D8] rounded-xl divide-y divide-[#EFECE4]">
                  {eventMatches.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() =>
                        ev.relatedMemberId
                          ? onQuickViewProfile(ev.relatedMemberId)
                          : onNavigateTab('events')
                      }
                      className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-stone-900 truncate">{ev.title}</p>
                        <p className="text-xs text-stone-500 truncate mt-0.5">
                          {ev.lunarDate
                            ? formatLunarShort(ev.lunarDate, ev.isLunarLeap)
                            : `${ev.day}/${ev.month}`}
                          {ev.location ? ` · ${ev.location}` : ''}
                        </p>
                      </div>
                      <Calendar className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {visibleMembers.length === 0 ? (
              <div className="bg-white border border-[#E7E2D8] rounded-2xl py-12 px-6 text-center space-y-3">
                <p className="font-serif text-xl text-stone-800">
                  Không tìm thấy thành viên khớp “{trimmed}”
                </p>
                <p className="text-sm text-stone-500 max-w-md mx-auto">
                  Thử tìm bằng tên không dấu, Gmail đã định danh, năm sinh, chi nhánh, hoặc mở Danh bạ
                  toàn họ để lọc chi tiết hơn.
                </p>
                <div className="pt-1 flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setQuickFilter('all');
                    }}
                    className="px-4 py-2 rounded-full border border-[#DCD6CA] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Xóa từ khóa
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('directory')}
                    className="px-4 py-2 rounded-full bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                  >
                    Mở Danh bạ toàn họ
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-[#E7E2D8] rounded-2xl divide-y divide-[#EFECE4] overflow-hidden">
                {visibleMembers.map(({ member, matchReason, highlightTerms }, idx) => {
                  const info = lineageMap[member.id];
                  const kInfo = kinshipMap[member.id];
                  const doiLabel = kInfo?.safeDoiLabel ?? info?.doiLabel ?? `Đời ${member.generation}`;
                  const safeBranch =
                    kInfo?.safeBranchLabel || getDisplayBranchLabel(member, info, hasDinhXuanClan);
                  const kinshipLabel = kinshipLabelMap.get(member.id);
                  const lifespan = formatMemberYears(member);
                  const parentSummary = formatParentSummaryLine(member, memberById);
                  const isActiveRow = idx === activeResultIdx;
                  const isEmailMatch = Boolean(matchReason?.startsWith('Khớp Gmail:'));
                  const isPhoneMatch = Boolean(matchReason?.startsWith('Khớp SĐT:'));
                  return (
                    <div
                      key={member.id}
                      onMouseEnter={() => setActiveResultIdx(idx)}
                      className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                        isActiveRow ? 'bg-emerald-50/75' : 'hover:bg-[#FAF8F4]/90'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => commitRecentAndOpen(member.id)}
                        className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <MemberAvatar member={member} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-serif text-base sm:text-[17px] font-semibold text-stone-900 truncate">
                              <HighlightedText
                                text={member.fullName}
                                query={highlightTerms.length > 0 ? highlightTerms : parsedQuery.textTokens}
                              />
                            </span>
                            {kInfo?.isMarriedOutDaughter && (
                              <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-emerald-950/[0.06] text-emerald-900 whitespace-nowrap">
                                Xuất giá
                              </span>
                            )}
                            {kInfo &&
                              (kInfo.role === 'maternal' ||
                                kInfo.role === 'in_law_parent' ||
                                kInfo.role === 'former_in_law') && (
                                <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 whitespace-nowrap">
                                  {kInfo.badgeLabel}
                                </span>
                              )}
                            {kinshipLabel && (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-950/[0.06] text-emerald-900 whitespace-nowrap">
                                {kinshipLabel}
                              </span>
                            )}
                            {matchReason && (
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md whitespace-nowrap max-w-full truncate ${
                                  isEmailMatch || isPhoneMatch
                                    ? 'bg-amber-950/[0.08] text-amber-950'
                                    : 'bg-sky-50 text-sky-900 border border-sky-200/70'
                                }`}
                              >
                                {isEmailMatch && <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />}
                                <span className="truncate">{matchReason}</span>
                              </span>
                            )}
                          </div>
                          <p className="text-[12.5px] text-stone-600 mt-0.5 truncate tabular-nums">
                            <span className="font-medium text-stone-800">{doiLabel}</span>
                            {safeBranch ? ` · ${safeBranch}` : ''}
                            {lifespan ? ` · ${lifespan}` : ''}
                            {!member.isLiving && member.lunarMemorialDate
                              ? ` · Giỗ ${formatLunarShort(member.lunarMemorialDate, member.isLunarLeapDeath)}`
                              : ''}
                            {member.id ? ` · ${member.id}` : ''}
                          </p>
                          {parentSummary && (
                            <p className="text-[11.5px] text-stone-500 mt-0.5 truncate">
                              <HighlightedText
                                text={parentSummary}
                                query={highlightTerms.length > 0 ? highlightTerms : parsedQuery.textTokens}
                              />
                            </p>
                          )}
                          {(member.burialPlace || member.occupation || member.province || member.hometown) && (
                            <p className="text-[11.5px] text-stone-400 mt-0.5 truncate flex items-center gap-1">
                              {member.burialPlace && !member.isLiving ? (
                                <>
                                  <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{member.burialPlace}</span>
                                </>
                              ) : (
                                <span className="truncate">
                                  {[member.occupation, member.province || member.hometown]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isActiveRow && (
                          <span className="hidden sm:inline-flex items-center gap-0.5 text-[10.5px] font-mono text-emerald-900/80 pr-1">
                            <CornerDownLeft className="w-3 h-3" aria-hidden="true" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenTree(member.id)}
                          aria-label={`Xem cây gia phả của ${member.fullName}`}
                          title="Xem trên Cây gia phả"
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-transparent hover:border-[#E7E2D8] hover:bg-white flex items-center justify-center text-stone-400 hover:text-emerald-900 transition-colors shrink-0 cursor-pointer"
                        >
                          <GitBranch className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {memberMatches.length > visibleMembers.length && (
                  <div className="px-4 py-3 bg-[#FAF8F4] flex items-center justify-between gap-2 text-xs text-stone-500">
                    <span className="tabular-nums">
                      Đang hiện {visibleMembers.length} / {memberMatches.length} kết quả phù hợp nhất
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('directory')}
                      className="font-medium text-emerald-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Xem đầy đủ trong Danh bạ</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Unified Photo Picker Modal for Home Studio (Device Upload or Kho ảnh — ZERO raw URL inputs) */}
      <PhotoPickerModal
        open={studioPickerTarget !== null}
        target={studioPickerTarget === 'featured' ? 'illustration' : 'cover'}
        currentUrl={
          studioPickerTarget === 'doodle'
            ? safeDoodleUrl
            : studioPickerTarget === 'background'
              ? safeBgUrl
              : ''
        }
        allMedia={allMedia}
        storageConfig={storageConfig}
        canSaveToGallery={false}
        onSelectUrl={(url) => handleApplyPickedStudioImage(url)}
        onClose={() => setStudioPickerTarget(null)}
      />
    </div>
  );
};
