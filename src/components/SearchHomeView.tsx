import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  Clock,
  CornerDownLeft,
  GitBranch,
  History,
  Image as ImageIcon,
  Mail,
  MapPin,
  Megaphone,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  ChronicleChapter,
  ClanEvent,
  ClanStatsSummary,
  HomeCustomizationConfig,
  LineageInfo,
  Marriage,
  MediaItem,
  Member,
  MemberPrivatePii,
} from '../types/genealogy';
import type { ChronicleCalligraphyFontId } from '../types/chronicleTheme';
import { CHRONICLE_CALLIGRAPHY_FONT_STACKS } from '../constants/themePresets';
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
import { buildChronicleQuotePool, sanitizeSafeImageUrl } from '../utils/rbacTools';
import { formatCleanLocationLabel } from '../utils/clanMapGeo';
import { ClanEmblem } from './ClanEmblem';
import { ChroniclePaperTexture } from './ChronicleDecorations';
import { HighlightedText } from './HighlightedText';
import { HomeStudioDrawer } from './HomeStudioDrawer';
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

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const clamped = Math.max(0, Math.min(1, alpha));
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${clamped})`;
    }
  } else if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${clamped})`;
    }
  }
  return `rgba(207, 200, 185, ${clamped})`;
}

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const FESTIVE_PARTICLES = [
  { left: '7%', delay: '0s', duration: '15s', size: 11, alt: false },
  { left: '19%', delay: '3.2s', duration: '18s', size: 14, alt: true },
  { left: '33%', delay: '6.5s', duration: '16s', size: 10, alt: false },
  { left: '48%', delay: '1.8s', duration: '20s', size: 13, alt: true },
  { left: '62%', delay: '8.4s', duration: '17s', size: 11, alt: false },
  { left: '76%', delay: '4.1s', duration: '19s', size: 14, alt: true },
  { left: '89%', delay: '10.2s', duration: '16s', size: 10, alt: false },
];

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
  const [draftClanName, setDraftClanName] = useState(clanName);
  const [draftMotto, setDraftMotto] = useState(motto);
  const [studioPickerTarget, setStudioPickerTarget] = useState<
    null | 'doodle' | 'background' | 'featured'
  >(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [savingCloud, setSavingCloud] = useState(false);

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
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (window.scrollX !== 0) {
      window.scrollTo(0, window.scrollY);
    }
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
      setSaveNotice('Đã cập nhật ảnh đầu trang cho Trang chủ.');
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

  // Live preview of Clan Name & Motto while editing in Studio
  const displayClanName = (customizeOpen ? draftClanName : clanName).trim() || clanName;
  const displayMotto = (customizeOpen ? draftMotto : motto).trim() || motto;

  // Background & Surface parameters
  const safeBgUrl = sanitizeSafeImageUrl(homeConfig.backgroundImageUrl);
  const bgOpacity = Math.max(0, Math.min(80, homeConfig.backgroundOpacity ?? 18));
  const bgScrim = Math.max(0, Math.min(90, homeConfig.backgroundScrim ?? 55));
  const bgBlur = Math.max(0, Math.min(12, homeConfig.backgroundBlur ?? 0));
  const bgPositionClass =
    homeConfig.backgroundPosition === 'top'
      ? 'bg-top'
      : homeConfig.backgroundPosition === 'bottom'
        ? 'bg-bottom'
        : 'bg-center';
  const homePaperTexture = Boolean(homeConfig.paperTexture);

  // Event expiry & Doodle parameters
  const isEventExpired = Boolean(
    homeConfig.eventEndDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(homeConfig.eventEndDate) &&
      getLocalTodayIso() > homeConfig.eventEndDate
  );
  const showActiveEventContent = !isEventExpired || customizeOpen;
  const safeDoodleUrl = showActiveEventContent
    ? sanitizeSafeImageUrl(homeConfig.eventDoodleUrl)
    : '';
  const doodleFit = homeConfig.doodleFit ?? 'cover';
  const doodleAspect = homeConfig.doodleAspect ?? '16/9';
  const doodleFocalY = Math.max(0, Math.min(100, homeConfig.doodleFocalY ?? 50));
  const doodleFrameStyle = homeConfig.doodleFrameStyle ?? 'soft';
  const festiveEffect = showActiveEventContent ? (homeConfig.festiveEffect ?? 'none') : 'none';

  // Typography parameters
  const resolveCalligraphyStack = (fontId?: ChronicleCalligraphyFontId) => {
    if (!fontId || fontId === 'inherit') return null;
    return CHRONICLE_CALLIGRAPHY_FONT_STACKS[fontId] ?? null;
  };
  const titleFontResolved = resolveCalligraphyStack(homeConfig.titleFont);
  const mottoFontResolved = resolveCalligraphyStack(homeConfig.mottoFont);
  const bannerFontResolved = resolveCalligraphyStack(homeConfig.bannerFont);

  const titleScale = homeConfig.titleScale ?? 'md';
  const titleFontSizeCss = titleFontResolved?.isCalligraphy
    ? titleScale === 'sm'
      ? 'clamp(1.75rem, 5vw, 2.75rem)'
      : titleScale === 'lg'
        ? 'clamp(2.4rem, 7vw, 4.35rem)'
        : 'clamp(2.05rem, 6vw, 3.55rem)'
    : titleScale === 'sm'
      ? 'clamp(1.5rem, 4.2vw, 2.35rem)'
      : titleScale === 'lg'
        ? 'clamp(2.15rem, 5.8vw, 3.65rem)'
        : 'clamp(1.85rem, 4.9vw, 3rem)';

  const textHalo = homeConfig.textHalo ?? 'soft';
  const textHaloShadow =
    textHalo === 'strong'
      ? '0 2px 18px rgba(var(--home-scrim-rgb, 250, 248, 244), 1), 0 0 6px rgba(var(--home-scrim-rgb, 250, 248, 244), 1), 0 0 2px rgba(var(--home-scrim-rgb, 250, 248, 244), 1)'
      : textHalo === 'soft'
        ? '0 1px 12px rgba(var(--home-scrim-rgb, 250, 248, 244), 0.92), 0 0 2px rgba(var(--home-scrim-rgb, 250, 248, 244), 0.95)'
        : undefined;

  // Granular Card / Frame Opacity & Border Studio styles
  const cardOpacity = Math.max(0, Math.min(100, homeConfig.cardOpacity ?? 88));
  const cardBlur = homeConfig.cardBlur ?? 'sm';
  const cardBlurClass =
    cardBlur === 'md' ? 'backdrop-blur-md' : cardBlur === 'sm' ? 'backdrop-blur-xs' : '';
  const cardBorderStyle = homeConfig.cardBorderStyle ?? 'hairline';
  const cardBorderColor = homeConfig.cardBorderColor ?? '#CFC8B9';
  const cardBorderAlpha = Math.max(0, Math.min(100, homeConfig.cardBorderOpacity ?? 75)) / 100;

  const cardSurfaceStyle: React.CSSProperties = useMemo(() => {
    const base: React.CSSProperties = {
      backgroundColor: `rgba(var(--home-card-rgb, 255, 255, 255), ${cardOpacity / 100})`,
    };
    if (cardBorderStyle === 'none') {
      base.border = '1px solid transparent';
    } else if (cardBorderStyle === 'double') {
      base.border = `3px double ${hexToRgba(cardBorderColor, Math.min(1, cardBorderAlpha * 1.1))}`;
    } else if (cardBorderStyle === 'gold') {
      base.border = `1px solid ${hexToRgba('#9A7B3E', cardBorderAlpha)}`;
      base.boxShadow = `inset 0 0 0 1px ${hexToRgba('#D4AF37', cardBorderAlpha * 0.42)}`;
    } else {
      base.border = `1px solid ${hexToRgba(cardBorderColor, cardBorderAlpha)}`;
    }
    return base;
  }, [cardOpacity, cardBorderStyle, cardBorderColor, cardBorderAlpha]);

  const searchBoxOpacity = Math.max(25, Math.min(100, homeConfig.searchBoxOpacity ?? 92));
  const searchInputStyle: React.CSSProperties = useMemo(
    () => ({
      backgroundColor: `rgba(var(--home-card-rgb, 255, 255, 255), ${searchBoxOpacity / 100})`,
      borderColor:
        cardBorderStyle === 'none'
          ? 'rgba(184, 176, 162, 0.55)'
          : hexToRgba(cardBorderColor, Math.max(0.35, cardBorderAlpha)),
    }),
    [searchBoxOpacity, cardBorderStyle, cardBorderColor, cardBorderAlpha]
  );

  const titleBoxMode = homeConfig.titleBoxMode ?? 'floating';
  const titleBoxOpacity = Math.max(0, Math.min(95, homeConfig.titleBoxOpacity ?? 0));
  const titleBoxStyle: React.CSSProperties | undefined = useMemo(() => {
    if (titleBoxMode === 'floating') return undefined;
    if (titleBoxMode === 'framed') {
      return {
        backgroundColor: `rgba(var(--home-card-rgb, 255, 255, 255), ${titleBoxOpacity / 100})`,
        border: `3px double ${hexToRgba(cardBorderColor, Math.max(0.35, cardBorderAlpha))}`,
      };
    }
    return {
      backgroundColor: `rgba(var(--home-card-rgb, 255, 255, 255), ${titleBoxOpacity / 100})`,
      border: `1px solid ${hexToRgba(cardBorderColor, Math.max(0.2, cardBorderAlpha * 0.65))}`,
    };
  }, [titleBoxMode, titleBoxOpacity, cardBorderColor, cardBorderAlpha]);

  const bannerOpacity = Math.max(20, Math.min(100, homeConfig.bannerOpacity ?? 94));
  const bannerTone = homeConfig.bannerTone ?? 'emerald';
  const bannerPresentation = useMemo((): { className: string; style: React.CSSProperties } => {
    const alpha = bannerOpacity / 100;
    if (bannerTone === 'glass') {
      return {
        className: 'text-stone-950 backdrop-blur-md shadow-2xs',
        style: {
          backgroundColor: `rgba(var(--home-card-rgb, 255, 255, 255), ${Math.min(0.88, alpha * 0.82)})`,
          borderColor: hexToRgba(cardBorderColor, Math.max(0.3, cardBorderAlpha)),
        },
      };
    }
    if (bannerTone === 'crimson') {
      return {
        className: 'text-amber-50 backdrop-blur-xs',
        style: {
          backgroundColor: `rgba(116, 20, 26, ${alpha})`,
          borderColor: `rgba(153, 27, 27, ${Math.min(1, alpha)})`,
        },
      };
    }
    if (bannerTone === 'amber') {
      return {
        className: 'text-amber-950 backdrop-blur-xs',
        style: {
          backgroundColor: `rgba(251, 241, 215, ${alpha})`,
          borderColor: `rgba(180, 128, 38, ${Math.min(1, alpha * 0.5)})`,
        },
      };
    }
    if (bannerTone === 'stone') {
      return {
        className: 'text-stone-900 backdrop-blur-xs',
        style: {
          backgroundColor: `rgba(243, 239, 230, ${alpha})`,
          borderColor: `rgba(210, 202, 188, ${Math.min(1, alpha)})`,
        },
      };
    }
    return {
      className: 'text-emerald-50 backdrop-blur-xs',
      style: {
        backgroundColor: `rgba(6, 60, 45, ${alpha})`,
        borderColor: `rgba(6, 78, 59, ${Math.min(1, alpha)})`,
      },
    };
  }, [bannerTone, bannerOpacity, cardBorderColor, cardBorderAlpha]);

  const doodleAspectClass =
    doodleAspect === '21/9'
      ? 'aspect-[21/9]'
      : doodleAspect === '4/3'
        ? 'aspect-[4/3]'
        : doodleAspect === 'auto'
          ? ''
          : 'aspect-video';

  const doodleFrameClass =
    doodleFrameStyle === 'gold'
      ? 'rounded-2xl border-2 border-[#B89242]/75 ring-1 ring-[#D4AF37]/30 shadow-md overflow-hidden'
      : doodleFrameStyle === 'fade'
        ? 'rounded-2xl overflow-hidden'
        : doodleFrameStyle === 'none'
          ? 'rounded-xl overflow-hidden'
          : 'rounded-2xl border border-[#E6E1D6]/90 shadow-xs overflow-hidden';

  const featuredLayout = homeConfig.featuredLayout ?? 'carousel';

  return (
    <div className="relative w-full">
      {/* Optional Custom Background Image Canvas (4-Category Fine-Art & Heritage) */}
      {safeBgUrl && (
        <>
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <div
              data-testid="home-custom-background"
              className={`w-full h-full ${bgPositionClass} bg-cover transition-all duration-300`}
              style={{
                backgroundImage: `url("${safeBgUrl}")`,
                opacity: bgOpacity / 100,
                filter: bgBlur > 0 ? `blur(${bgBlur}px)` : undefined,
                transform: bgBlur > 0 ? 'scale(1.03)' : undefined,
              }}
            />
          </div>
          {bgOpacity > 0 && bgScrim > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-0"
              style={{
                background: `radial-gradient(ellipse 78% 72% at 50% 44%, rgba(var(--home-scrim-rgb, 250, 248, 244), ${(bgScrim / 100).toFixed(2)}) 0%, rgba(var(--home-scrim-rgb, 250, 248, 244), ${((bgScrim * 0.45) / 100).toFixed(2)}) 58%, rgba(var(--home-scrim-rgb, 250, 248, 244), ${((bgScrim * 0.08) / 100).toFixed(2)}) 100%)`,
              }}
            />
          )}
        </>
      )}

      {/* Optional Subtle Archival Paper Grain */}
      {homePaperTexture && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <ChroniclePaperTexture enabled />
        </div>
      )}

      {/* Optional Reduced-Motion-Safe Subtle Festive Ambiance */}
      {!isSearching && festiveEffect !== 'none' && (
        <div
          aria-hidden="true"
          className="home-festive-layer pointer-events-none fixed inset-0 z-[1] overflow-hidden"
        >
          {FESTIVE_PARTICLES.map((p, idx) =>
            festiveEffect === 'petals' ? (
              <span
                key={`petal-${idx}`}
                className="home-festive-petal absolute -top-6 rounded-tl-full rounded-br-full"
                style={{
                  left: p.left,
                  width: `${p.size}px`,
                  height: `${Math.round(p.size * 0.72)}px`,
                  animationDelay: p.delay,
                  animationDuration: p.duration,
                  background: p.alt
                    ? 'linear-gradient(135deg, #FDE68A, #F59E0B)'
                    : 'linear-gradient(135deg, #FBCFE8, #F43F5E)',
                }}
              />
            ) : (
              <span
                key={`lantern-${idx}`}
                className="home-festive-lantern absolute -bottom-8 rounded-full"
                style={{
                  left: p.left,
                  width: `${p.size + 4}px`,
                  height: `${p.size + 8}px`,
                  animationDelay: p.delay,
                  animationDuration: p.duration,
                  background:
                    'radial-gradient(circle at 50% 42%, rgba(254, 240, 138, 0.9), rgba(217, 119, 6, 0.55) 62%, rgba(180, 83, 9, 0) 100%)',
                }}
              />
            )
          )}
        </div>
      )}

      <div
        className={`relative z-10 w-full transition-all ${
          isSearching
            ? 'max-w-3xl mx-auto pt-2 sm:pt-4 pb-10 space-y-6'
            : showExtendedBlocks
            ? `max-w-5xl mx-auto px-1 ${densityPadding}`
            : 'min-h-[calc(100vh-11rem)] max-w-2xl mx-auto flex flex-col items-center justify-center py-5 sm:py-8 px-1'
        }`}
      >
        {/* Top Utility Row: Home Customization Studio Trigger (Manager / Admin ONLY) */}
        {canSaveGlobal && (
          <div className="relative z-20 w-full flex items-center justify-end gap-2 mb-2">
            <button
              type="button"
              data-testid="home-customize-btn"
              onClick={() => setCustomizeOpen((prev) => !prev)}
              aria-expanded={customizeOpen}
              style={customizeOpen ? undefined : cardSurfaceStyle}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                customizeOpen
                  ? 'bg-emerald-950 text-white border border-emerald-950'
                  : `${cardBlurClass} text-stone-700 hover:text-emerald-950`
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tùy chỉnh trang chủ</span>
            </button>
          </div>
        )}

        {/* 4-TAB LIVE-PREVIEW HOME CUSTOMIZATION DRAWER (Desktop Slide-Over / Mobile Bottom Sheet) */}
        {canSaveGlobal && (
          <HomeStudioDrawer
            open={customizeOpen}
            onClose={() => setCustomizeOpen(false)}
            homeConfig={homeConfig}
            onChangeHomeConfig={onChangeHomeConfig}
            onResetHomeConfig={onResetHomeConfig}
            draftClanName={draftClanName}
            draftMotto={draftMotto}
            onChangeDraftClanName={setDraftClanName}
            onChangeDraftMotto={setDraftMotto}
            onOpenPhotoPicker={(target) => setStudioPickerTarget(target)}
            onSaveCloudDefaults={handleSaveCloudDefaults}
            savingCloud={savingCloud}
            saveNotice={saveNotice}
            onNotify={(msg) => setSaveNotice(msg)}
          />
        )}

        {/* Optional Announcement Text Banner (Honors opacity, glass tone, auto-expiry & countdown) */}
        {!isSearching &&
          showActiveEventContent &&
          homeConfig.bannerText &&
          homeConfig.bannerText.trim() && (
            <div
              data-testid="home-announcement-banner"
              style={bannerPresentation.style}
              className={`relative z-20 w-full rounded-2xl border px-4 sm:px-5 py-3 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${bannerPresentation.className}`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Megaphone className="w-4 h-4 shrink-0 mt-0.5 opacity-90" aria-hidden="true" />
                <div className="min-w-0">
                  <p
                    className={`${
                      bannerFontResolved?.isCalligraphy
                        ? 'text-lg sm:text-xl font-normal leading-snug'
                        : 'text-xs sm:text-sm font-semibold leading-snug'
                    }`}
                    style={
                      bannerFontResolved
                        ? { fontFamily: bannerFontResolved.fontFamily }
                        : undefined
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
              {homeConfig.showEventCountdown && nextAlert && (
                <button
                  type="button"
                  onClick={onOpenAlerts}
                  className="self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/10 hover:bg-black/15 text-[11px] font-semibold transition-colors cursor-pointer max-w-full"
                >
                  <Bell className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {nextAlert.badge} · {nextAlert.title}
                  </span>
                </button>
              )}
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
                        ? 'font-normal leading-[1.28]'
                        : 'font-semibold leading-tight'
                    }`}
                    style={{
                      fontFamily: titleFontResolved?.fontFamily,
                      fontSize: titleFontSizeCss,
                    }}
                  >
                    {displayClanName}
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
                    {displayMotto}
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

        {/* Google-Doodle Event Showcase OR Calm Heritage Wordmark (with Floating/Glass/Framed Title Box & Family Photo Framing) */}
        {!isSearching && !homeConfig.showHeroBanner && (
          <div className="relative z-20 text-center space-y-3 mb-5 sm:mb-7 w-full">
            {safeDoodleUrl ? (
              <div
                data-testid="home-event-doodle"
                style={
                  doodleFrameStyle === 'fade'
                    ? {
                        maskImage:
                          'radial-gradient(ellipse 92% 88% at 50% 50%, #000 72%, transparent 100%)',
                        WebkitMaskImage:
                          'radial-gradient(ellipse 92% 88% at 50% 50%, #000 72%, transparent 100%)',
                      }
                    : undefined
                }
                className={`mx-auto max-w-lg ${doodleFrameClass}`}
              >
                <div className={`w-full ${doodleAspectClass} overflow-hidden bg-stone-950/[0.03]`}>
                  <img
                    src={safeDoodleUrl}
                    alt={homeConfig.eventDoodleTitle || displayClanName}
                    className={`w-full ${
                      doodleAspect === 'auto' ? 'max-h-72 mx-auto' : 'h-full'
                    } ${doodleFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                    style={
                      doodleFit === 'cover'
                        ? { objectPosition: `50% ${doodleFocalY}%` }
                        : undefined
                    }
                  />
                </div>
                {homeConfig.eventDoodleTitle && doodleFrameStyle !== 'fade' && (
                  <p
                    style={{
                      backgroundColor: `rgba(var(--home-card-rgb, 255, 255, 255), ${Math.max(0.75, cardOpacity / 100)})`,
                    }}
                    className="px-4 py-2 text-xs font-medium text-emerald-950 border-t border-[#EFECE4]/80"
                  >
                    {homeConfig.eventDoodleTitle}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex justify-center">
                <ClanEmblem size="lg" className="shadow-md" />
              </div>
            )}

            <div
              style={titleBoxStyle}
              className={`mx-auto max-w-2xl transition-all ${
                titleBoxMode !== 'floating'
                  ? `rounded-2xl px-4 sm:px-8 py-3.5 sm:py-5 ${
                      titleBoxMode === 'glass' ? 'backdrop-blur-md' : 'backdrop-blur-xs shadow-xs'
                    }`
                  : 'px-1'
              }`}
            >
              <h1
                className={`font-serif tracking-tight break-words ${
                  homeConfig.titleColor ? '' : 'text-stone-950'
                } ${
                  titleFontResolved?.isCalligraphy
                    ? 'font-normal leading-[1.3] py-[0.08em]'
                    : 'font-semibold leading-[1.2]'
                }`}
                style={{
                  fontFamily: titleFontResolved?.fontFamily,
                  fontSize: titleFontSizeCss,
                  color: homeConfig.titleColor || undefined,
                  textShadow: textHaloShadow,
                }}
              >
                {displayClanName}
              </h1>
              <p
                className={`max-w-lg mx-auto font-medium mt-1.5 ${
                  homeConfig.mottoColor ? '' : 'text-stone-800'
                } ${
                  mottoFontResolved?.isCalligraphy
                    ? 'text-lg sm:text-[22px] leading-relaxed'
                    : 'text-sm sm:text-[15.5px] leading-relaxed'
                }`}
                style={{
                  fontFamily: mottoFontResolved?.fontFamily,
                  color: homeConfig.mottoColor || undefined,
                  textShadow: textHaloShadow,
                }}
              >
                {displayMotto}
              </p>
            </div>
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
              style={searchInputStyle}
              className={`w-full h-13 sm:h-14 pl-12 sm:pl-13 pr-11 sm:pr-24 rounded-full border text-base sm:text-[15.5px] font-medium text-stone-950 placeholder:text-stone-600 shadow-[0_3px_14px_rgba(28,25,23,0.08)] hover:border-stone-600 focus:border-emerald-900 focus:shadow-[0_4px_20px_rgba(6,78,59,0.12)] focus:outline-none transition-all ${cardBlurClass}`}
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
                className="absolute left-0 right-0 top-full mt-2 bg-white border border-[#DCD6CA] rounded-2xl shadow-xl p-4 space-y-3.5 text-left z-30 max-h-[65dvh] overflow-y-auto"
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
            <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur-xs border border-[#E7E2D8] text-[11.5px] text-stone-600">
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

          {/* Shortcut Bar (respects hiddenFeatures & granular card opacity/border) */}
          {!isSearching && homeConfig.showShortcuts && (
            <div className="pt-2 grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center gap-2 sm:gap-2.5">
              {!hiddenSet.has('directory') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('directory')}
                  style={cardSurfaceStyle}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer ${cardBlurClass}`}
                >
                  <Users className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Danh bạ ({members.length})</span>
                </button>
              )}
              {!hiddenSet.has('tree') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('tree')}
                  style={cardSurfaceStyle}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer ${cardBlurClass}`}
                >
                  <GitBranch className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Cây gia phả</span>
                </button>
              )}
              {!hiddenSet.has('relationship') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('relationship')}
                  style={cardSurfaceStyle}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer ${cardBlurClass}`}
                >
                  <Users className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Tra xưng hô</span>
                </button>
              )}
              {!hiddenSet.has('events') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('events')}
                  style={cardSurfaceStyle}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer ${cardBlurClass}`}
                >
                  <Calendar className="w-3.5 h-3.5 text-amber-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Lịch giỗ &amp; Mộ phần</span>
                </button>
              )}
              {isDashboardMode && !hiddenSet.has('gallery') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('gallery')}
                  style={cardSurfaceStyle}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer ${cardBlurClass}`}
                >
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
                  <span className="truncate">Thư viện ảnh</span>
                </button>
              )}
              {isDashboardMode && !hiddenSet.has('stats') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('stats')}
                  style={cardSurfaceStyle}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-full shadow-2xs text-xs sm:text-sm font-semibold text-stone-900 hover:text-emerald-950 transition-colors min-h-[40px] cursor-pointer ${cardBlurClass}`}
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
                style={cardSurfaceStyle}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full shadow-2xs text-xs font-medium text-amber-950 transition-colors max-w-full min-w-0 cursor-pointer ${cardBlurClass}`}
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

        {/* Optional Featured Photo Strip (Mobile-smooth Carousel OR Grid + per-image caption) */}
        {!isSearching &&
          homeConfig.showFeaturedGallery &&
          (homeConfig.featuredImages?.length ?? 0) > 0 && (
            <section
              data-testid="home-featured-gallery"
              aria-label="Ảnh nổi bật dòng họ"
              className="w-full pt-3"
            >
              <div
                className={
                  featuredLayout === 'carousel'
                    ? 'flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 -mx-1 px-1 no-scrollbar sm:grid sm:grid-cols-3 sm:overflow-visible sm:mx-0 sm:px-0'
                    : 'grid grid-cols-2 sm:grid-cols-3 gap-3'
                }
              >
                {(homeConfig.featuredImages ?? []).map((img, idx) => (
                  <figure
                    key={`${img.url}-${idx}`}
                    style={cardSurfaceStyle}
                    className={`rounded-xl overflow-hidden shadow-xs flex flex-col ${cardBlurClass} ${
                      featuredLayout === 'carousel' ? 'min-w-[76%] sm:min-w-0 snap-center' : ''
                    }`}
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden">
                      <img
                        src={img.url}
                        alt={img.caption || `Ảnh nổi bật dòng họ ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {img.caption && (
                      <figcaption className="px-3 py-1.5 text-[11.5px] font-medium text-stone-800 truncate">
                        {img.caption}
                      </figcaption>
                    )}
                  </figure>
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
              style={cardSurfaceStyle}
              className={`text-left shadow-2xs rounded-xl p-4 transition-colors cursor-pointer ${cardBlurClass}`}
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
              style={cardSurfaceStyle}
              className={`text-left shadow-2xs rounded-xl p-4 transition-colors cursor-pointer ${cardBlurClass}`}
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
              style={cardSurfaceStyle}
              className={`text-left shadow-2xs rounded-xl p-4 transition-colors cursor-pointer ${cardBlurClass}`}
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
              style={cardSurfaceStyle}
              className={`text-left shadow-2xs rounded-xl p-4 transition-colors cursor-pointer ${cardBlurClass}`}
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
              style={cardSurfaceStyle}
              className={`w-full shadow-2xs rounded-2xl overflow-hidden ${cardBlurClass}`}
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E6E1D6]/70 flex items-center justify-between gap-2">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E6E1D6]/70">
                {upcomingAlerts.slice(0, 4).map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() =>
                      alert.memberId ? onQuickViewProfile(alert.memberId) : onOpenAlerts()
                    }
                    className="text-left px-4 sm:px-5 py-3 hover:bg-black/[0.03] transition-colors flex items-center justify-between gap-3 cursor-pointer"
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
            style={cardSurfaceStyle}
            className={`w-full shadow-2xs rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${cardBlurClass}`}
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
                    className="p-1 rounded-full text-stone-600 hover:text-emerald-900 hover:bg-stone-100/70 transition-colors cursor-pointer"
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
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FAF8F4]/90 border border-[#CFC8B9] text-xs font-semibold text-emerald-950 hover:border-emerald-900/50 hover:bg-emerald-950/[0.06] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
              <span>Đọc Sử tộc</span>
            </button>
          </section>
        )}

        {/* Live Instant Search Results */}
        {isSearching && (
          <div className="space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white/95 backdrop-blur-xs border border-[#E7E2D8] rounded-xl px-3.5 py-2.5 shadow-2xs">
              <p className="text-xs sm:text-sm text-stone-600 tabular-nums min-w-0 break-words">
                Tìm thấy{' '}
                <strong className="font-semibold text-stone-900">{memberMatches.length}</strong> hồ sơ
                {eventMatches.length > 0 ? ` và ${eventMatches.length} sự kiện` : ''} cho “{trimmed}”
              </p>
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Lọc nhanh kết quả">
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
                <p className="inline-block px-2 py-0.5 rounded bg-white/85 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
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
                  const memberSpouses = familyRelations.spousesById.get(member.id) ?? [];
                  const spouseSummary =
                    memberSpouses.length > 0
                      ? `${member.gender === 'female' ? 'Chồng' : 'Vợ'}: ${memberSpouses
                          .slice(0, 2)
                          .map((s) => s.fullName)
                          .join(', ')}${memberSpouses.length > 2 ? ` (+${memberSpouses.length - 2})` : ''}`
                      : '';
                  const familyDisambigLine = [parentSummary, spouseSummary]
                    .filter(Boolean)
                    .join(' · ');
                  const isActiveRow = idx === activeResultIdx;
                  const isEmailMatch = Boolean(matchReason?.startsWith('Khớp Gmail:'));
                  const isPhoneMatch = Boolean(matchReason?.startsWith('Khớp SĐT:'));
                  return (
                    <div
                      key={member.id}
                      onMouseEnter={() => setActiveResultIdx(idx)}
                      className={`flex items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-4 py-3 transition-colors overflow-hidden ${
                        isActiveRow ? 'bg-emerald-50/75' : 'hover:bg-[#FAF8F4]/90'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => commitRecentAndOpen(member.id)}
                        className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <MemberAvatar member={member} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                            <span className="font-serif text-base sm:text-[17px] font-semibold text-stone-900 truncate max-w-full min-w-0">
                              <HighlightedText
                                text={member.fullName}
                                query={highlightTerms.length > 0 ? highlightTerms : parsedQuery.textTokens}
                              />
                            </span>
                            {member.otherName && (
                              <span className="text-[11px] text-stone-500 truncate max-w-[180px]">
                                ({member.otherName})
                              </span>
                            )}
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
                                className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md max-w-full min-w-0 truncate ${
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
                            {member.birthOrder ? ` · Con thứ ${member.birthOrder}` : ''}
                            {lifespan ? ` · ${lifespan}` : ''}
                            {!member.isLiving && member.lunarMemorialDate
                              ? ` · Giỗ ${formatLunarShort(member.lunarMemorialDate, member.isLunarLeapDeath)}`
                              : ''}
                            {member.id ? ` · ${member.id}` : ''}
                          </p>
                          {familyDisambigLine && (
                            <p className="text-[11.5px] text-stone-500 mt-0.5 truncate">
                              <HighlightedText
                                text={familyDisambigLine}
                                query={highlightTerms.length > 0 ? highlightTerms : parsedQuery.textTokens}
                              />
                            </p>
                          )}
                          {(member.burialPlace || member.occupation || member.province || member.hometown) && (
                            <p className="text-[11.5px] text-stone-400 mt-0.5 truncate flex items-center gap-1">
                              {member.burialPlace && !member.isLiving ? (
                                <>
                                  <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{formatCleanLocationLabel(member.burialPlace)}</span>
                                </>
                              ) : (
                                <span className="truncate">
                                  {[member.occupation, formatCleanLocationLabel(member.province) || member.hometown]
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
