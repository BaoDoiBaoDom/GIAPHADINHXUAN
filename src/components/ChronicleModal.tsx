import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  Bold,
  BookOpen,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  Heading2,
  Heart,
  Image as ImageIcon,
  List,
  MapPin,
  Palette,
  Pencil,
  Plus,
  Printer,
  Quote,
  Search,
  Sparkles,
  Table2,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type {
  ChronicleChapter,
  ClanEvent,
  LineageInfo,
  Marriage,
  MediaItem,
  Member,
} from '../types/genealogy';
import {
  composeChronicleContentWithCover,
  extractChronicleCoverAndBody,
  paginateChronicleBlocks,
  parseChronicleBlocks,
  type ChronicleBlock,
} from '../utils/chronicleTools';
import { normalizeVietnamese } from '../utils/genealogy';
import {
  buildYearlyCalendarMonths,
  type MediaStorageConfig,
  type YearlyCalendarEntryKind,
} from '../utils/mediaTools';
import {
  buildChronicleZaloSummary,
  searchChronicles,
  validateChronicleInput,
} from '../utils/phase3Tools';
import { parseChronicleRichSegments } from '../utils/phase4Tools';
import { buildClanTimeline, type TimelineEntryKind } from '../utils/phase5Tools';
import { convertSolar2Lunar } from '../utils/lunar';
import type { MemberKinshipRole, TimelineKinshipScope } from '../utils/statsAnalytics';
import { sanitizeId } from '../utils/validation';
import { PhotoPickerModal } from './PhotoPickerModal';
import {
  CraneCornerMotif,
  DongSonDrumWatermark,
  VermilionSealMark,
} from './HeritageOrnaments';
import {
  ChroniclePaperTexture,
  ChronicleThemedDivider,
} from './ChronicleDecorations';
import {
  ChronicleBorderOverlay,
  computeBorderSafePadding,
} from './decorations/ChronicleBorderOverlay';
import { ChronicleWatermarkLayer } from './decorations/ChronicleWatermarkLayer';
import { ThemeCustomizerPanel } from './ThemeCustomizerPanel';
import {
  formatChroniclePageLabel,
  formatChroniclePageNumber,
  useChronicleTheme,
} from '../hooks/useChronicleTheme';

export type TimelineHubView = 'timeline' | 'yearly' | 'chronicle';
export type ChroniclePageMode = 'chronicle' | 'timeline' | 'hub';

interface ChronicleModalProps {
  chapters: ChronicleChapter[];
  members?: Member[];
  marriages?: Marriage[];
  events?: ClanEvent[];
  allMedia?: MediaItem[];
  storageConfig?: MediaStorageConfig;
  lineageMap?: Record<string, LineageInfo>;
  mode?: ChroniclePageMode;
  initialView?: TimelineHubView;
  canManage?: boolean;
  asPage?: boolean;
  onSelectProfile?: (memberId: string) => void;
  onSaveChapter?: (chapter: ChronicleChapter) => Promise<void>;
  onDeleteChapter?: (chapterId: string) => Promise<void>;
  onQuickSaveMedia?: (item: MediaItem) => Promise<void>;
  onClose?: () => void;
}

const CHRONICLE_IMG = '/images/chronicle_scroll_1797943272822.jpg';

const SECTION_LABELS: Record<string, string> = {
  LOI_TUA: 'Lời tựa',
  NGUON_GOC: 'Nguồn gốc',
  CHI_NHANH: 'Các chi nhánh',
  GIA_PHONG: 'Gia phong & Tộc ước',
  SO_HOA: 'Số hóa Tộc phả',
  LICH_SU: 'Biên niên lịch sử',
};

const SECTION_OPTIONS = Object.entries(SECTION_LABELS).map(([value, label]) => ({
  value,
  label,
}));

function formatSectionLabel(section?: string): string {
  if (!section) return 'Biên niên';
  return SECTION_LABELS[section.toUpperCase()] ?? section.replace(/_/g, ' ');
}

const TIMELINE_KIND_LABELS: Record<'all' | TimelineEntryKind, string> = {
  all: 'Tất cả mốc',
  chronicle: 'Sử tộc',
  birth: 'Chào đời',
  marriage: 'Thành hôn',
  memorial: 'Tưởng niệm',
};

const YEARLY_KIND_LABELS: Record<'ALL' | YearlyCalendarEntryKind, string> = {
  ALL: 'Tất cả',
  CLAN_MEMORIAL: 'Giỗ Dòng họ',
  MEMORIAL: 'Ngày giỗ',
  EVENT: 'Sự kiện',
  BIRTHDAY: 'Sinh nhật',
};

const KINSHIP_SCOPE_OPTIONS: Array<{ id: TimelineKinshipScope; label: string; hint: string }> = [
  {
    id: 'clan_family',
    label: 'Nội tộc & Dâu/Rể',
    hint: 'Chỉ Chính tộc Đinh Xuân và Dâu/Rể trực tiếp (gọn sạch, đúng chuẩn dòng họ)',
  },
  {
    id: 'clan_plus_maternal',
    label: '+ Cháu ngoại',
    hint: 'Gộp nhanh Cháu ngoại (hậu duệ mẫu hệ của con gái Đinh Xuân) cùng gia đình Nội tộc',
  },
  {
    id: 'clan_plus_close_ext',
    label: '+ Thông gia',
    hint: 'Thêm Cháu ngoại và Ông bà Thông gia trực tiếp (tự động ẩn ngoại tộc xa & Cựu Dâu/Rể)',
  },
  {
    id: 'all_records',
    label: 'Toàn sổ',
    hint: 'Hiển thị cả Cựu Dâu/Rể, ngoại tộc xa và hồ sơ chưa nối cây để Ban Quản trị đối soát',
  },
];

function getKinshipRoleBadgeClass(role?: MemberKinshipRole): string {
  switch (role) {
    case 'blood':
      return 'bg-emerald-950/[0.08] text-emerald-950 border-emerald-900/20';
    case 'in_law':
      return 'bg-amber-50 text-amber-950 border-amber-900/25';
    case 'former_in_law':
      return 'bg-stone-100 text-stone-600 border-stone-300';
    case 'maternal':
      return 'bg-sky-50 text-sky-950 border-sky-900/25';
    case 'in_law_parent':
      return 'bg-indigo-50 text-indigo-950 border-indigo-900/25';
    case 'maternal_in_law':
    case 'distant_external':
      return 'bg-stone-100 text-stone-700 border-stone-300';
    case 'unlinked':
      return 'bg-rose-50 text-rose-900 border-rose-900/25';
    default:
      return 'bg-stone-100 text-stone-700 border-stone-200';
  }
}

export const ChronicleModal: React.FC<ChronicleModalProps> = ({
  chapters,
  members = [],
  marriages = [],
  events = [],
  allMedia = [],
  storageConfig,
  lineageMap = {},
  mode = 'hub',
  initialView = 'timeline',
  canManage = false,
  asPage = false,
  onSelectProfile,
  onSaveChapter,
  onDeleteChapter,
  onQuickSaveMedia,
  onClose = () => {},
}) => {
  const defaultView: TimelineHubView =
    mode === 'chronicle' ? 'chronicle' : mode === 'timeline' ? (initialView === 'yearly' ? 'yearly' : 'timeline') : initialView;
  const [activeView, setActiveView] = useState<TimelineHubView>(defaultView);
  const [selectedId, setSelectedId] = useState(chapters[0]?.id ?? '');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [chapterPageIdx, setChapterPageIdx] = useState(0);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [copiedZalo, setCopiedZalo] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const articleTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const {
    theme: bookTheme,
    typography: bookTypography,
    bookAppliedNotice,
    applyPreset: applyBookPreset,
    updateTheme: updateBookTheme,
    resetTheme: resetBookTheme,
    applyToWholeBook,
  } = useChronicleTheme();

  // Rich editor illustration picker & live preview state
  const [draftCoverRef, setDraftCoverRef] = useState('');
  const [editorPreview, setEditorPreview] = useState(false);
  const [imagePickerTarget, setImagePickerTarget] = useState<null | 'cover' | 'inline'>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Timeline (Biên niên sử) state — mặc định Nay → Xưa & chỉ Nội tộc + Dâu/Rể
  const [tlKind, setTlKind] = useState<'all' | TimelineEntryKind>('all');
  const [tlScope, setTlScope] = useState<TimelineKinshipScope>('clan_family');
  const [tlBranch, setTlBranch] = useState<string>('all');
  const [tlOrder, setTlOrder] = useState<'asc' | 'desc'>('desc');
  const [tlSearch, setTlSearch] = useState('');

  // Yearly 12-Month Calendar state — mặc định Từ tháng hiện tại & chỉ Nội tộc + Dâu/Rể
  const [calKind, setCalKind] = useState<'ALL' | YearlyCalendarEntryKind>('ALL');
  const [calScope, setCalScope] = useState<TimelineKinshipScope>('clan_family');
  const [calSystem, setCalSystem] = useState<'ALL' | 'lunar' | 'solar'>('ALL');
  const [calSearch, setCalSearch] = useState('');
  const [calMonthOrder, setCalMonthOrder] = useState<'upcoming' | 'jan_to_dec'>('upcoming');
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>('ALL');
  const todayRef = useMemo(() => new Date(), []);
  const currentSolarMonth = todayRef.getMonth() + 1;
  const currentLunarDate = useMemo(
    () =>
      convertSolar2Lunar(
        todayRef.getDate(),
        todayRef.getMonth() + 1,
        todayRef.getFullYear()
      ),
    [todayRef]
  );
  const activeCurrentMonth =
    calSystem === 'lunar' ? currentLunarDate.month : currentSolarMonth;

  // Admin editor state
  const [editorMode, setEditorMode] = useState<'none' | 'create' | 'edit'>('none');
  const [draftId, setDraftId] = useState('');
  const [draftSection, setDraftSection] = useState('LICH_SU');
  const [draftOrder, setDraftOrder] = useState('1');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftPeriod, setDraftPeriod] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setActiveView(defaultView);
  }, [defaultView]);

  const sections = useMemo(() => {
    const unique = [...new Set(chapters.map((c) => c.section).filter(Boolean))] as string[];
    return unique;
  }, [chapters]);

  const branches = useMemo(() => {
    const unique = [
      ...new Set(members.filter((m) => !m.isDeleted).map((m) => m.branch).filter(Boolean)),
    ];
    return unique.sort((a, b) => a.localeCompare(b, 'vi'));
  }, [members]);

  const visibleChapters = useMemo(
    () => searchChronicles(chapters, search, sectionFilter),
    [chapters, search, sectionFilter]
  );

  const activeIndex = useMemo(() => {
    const idx = visibleChapters.findIndex((c) => c.id === selectedId);
    return idx >= 0 ? idx : 0;
  }, [visibleChapters, selectedId]);

  const activeChapter = visibleChapters[activeIndex] ?? chapters[0];
  const proseSize = bookTypography.fontSizeClass;
  const proseFontClass =
    bookTheme.fontPreset === 'modern-sans' ? 'font-sans' : 'font-serif';

  const bookCssVars = useMemo(
    () =>
      ({
        '--chronicle-bg': bookTheme.backgroundColor,
        '--chronicle-surface': bookTheme.surfaceTint,
        '--chronicle-text': bookTheme.textColor,
        '--chronicle-muted': bookTheme.mutedTextColor,
        '--chronicle-primary': bookTheme.primaryColor,
        '--chronicle-accent': bookTheme.accentColor,
        '--chronicle-border': bookTheme.borderColor,
        '--chronicle-heading-font': bookTypography.headingFontFamily,
        '--chronicle-subheading-font': bookTypography.subheadingFontFamily,
        '--chronicle-toc-font': bookTypography.tocFontFamily,
        '--chronicle-body-font': bookTypography.bodyFontFamily,
      }) as React.CSSProperties,
    [bookTheme, bookTypography]
  );

  const bookSafePadding = useMemo(
    () =>
      computeBorderSafePadding(
        bookTheme.borderStyle,
        Math.round(bookTheme.borderThickness * 100),
        isMobileViewport
      ),
    [bookTheme.borderStyle, bookTheme.borderThickness, isMobileViewport]
  );

  // Harmonized outer chrome / TOC / backdrop colors when syncChromeWithTheme is active
  const chromeBg = bookTheme.syncChromeWithTheme ? bookTheme.chromeBg : '#3D2618';
  const chromeText = bookTheme.syncChromeWithTheme ? bookTheme.chromeText : '#FBF6EC';
  const tocBg = bookTheme.syncChromeWithTheme ? bookTheme.tocBg : '#EFE5D1';
  const backdropBg = bookTheme.syncChromeWithTheme ? bookTheme.backdropBg : '#F4EBDA';
  const chromeBorderColor = bookTheme.syncChromeWithTheme ? bookTheme.borderColor : '#C9B38C';

  useEffect(() => {
    setChapterPageIdx(0);
  }, [activeChapter?.id]);

  const activeCoverAndBody = useMemo(
    () =>
      activeChapter
        ? extractChronicleCoverAndBody(activeChapter.content, allMedia)
        : { coverRef: '', coverUrl: '', body: '' },
    [activeChapter, allMedia]
  );

  const activeBlocks = useMemo(
    () => parseChronicleBlocks(activeCoverAndBody.body, allMedia),
    [activeCoverAndBody.body, allMedia]
  );

  const activePages = useMemo(
    () => paginateChronicleBlocks(activeBlocks, 1150),
    [activeBlocks]
  );

  const safePageIdx = Math.min(chapterPageIdx, Math.max(0, activePages.length - 1));
  const currentPageBlocks = activePages[safePageIdx] ?? [];

  const draftPreviewBlocks = useMemo(
    () => parseChronicleBlocks(draftContent, allMedia),
    [draftContent, allMedia]
  );

  const draftCoverResolvedUrl = useMemo(
    () =>
      draftCoverRef
        ? extractChronicleCoverAndBody(`[cover:${draftCoverRef}]`, allMedia).coverUrl
        : '',
    [draftCoverRef, allMedia]
  );

  const renderInlineRich = (text: string) =>
    parseChronicleRichSegments(text).map((seg, sIdx) => {
      if (seg.type === 'bold') {
        return (
          <strong
            key={sIdx}
            className="font-semibold"
            style={{ color: 'var(--chronicle-text, #2A190F)' }}
          >
            {seg.text}
          </strong>
        );
      }
      if (seg.type === 'member' && seg.memberId && onSelectProfile) {
        return (
          <button
            key={sIdx}
            type="button"
            onClick={() => {
              onSelectProfile(seg.memberId!);
              if (!asPage) onClose();
            }}
            className="font-semibold underline underline-offset-2 cursor-pointer"
            style={{
              color: 'var(--chronicle-primary, #8C1D18)',
              textDecorationColor: 'var(--chronicle-accent, #9A6F26)',
            }}
          >
            {seg.text}
          </button>
        );
      }
      return <React.Fragment key={sIdx}>{seg.text}</React.Fragment>;
    });

  const renderChronicleBlocks = (blocks: ChronicleBlock[], enableDropCap: boolean) => {
    let seenFirstParagraph = false;
    return blocks.map((block, idx) => {
      if (block.type === 'heading') {
        const HeadingTag = block.level === 2 ? 'h4' : 'h5';
        return (
          <HeadingTag
            key={idx}
            className={`font-bold pt-3 pb-1.5 flex items-baseline gap-2 border-b ${
              block.level === 2
                ? bookTypography.isCalligraphySubheading
                  ? 'text-[22px] sm:text-[28px] leading-[1.32]'
                  : 'text-lg sm:text-2xl'
                : bookTypography.isCalligraphySubheading
                  ? 'text-[19px] sm:text-xl leading-[1.32]'
                  : 'text-base sm:text-lg'
            }`}
            style={{
              fontFamily: 'var(--chronicle-subheading-font, var(--font-serif))',
              color: 'var(--chronicle-primary, #3D2618)',
              borderColor: 'color-mix(in srgb, var(--chronicle-border, #D8C5A2) 55%, transparent)',
            }}
          >
            <span
              aria-hidden="true"
              className="text-sm not-italic"
              style={{ color: 'var(--chronicle-accent, #8C1D18)' }}
            >
              ❖
            </span>
            <span>{renderInlineRich(block.text)}</span>
          </HeadingTag>
        );
      }
      if (block.type === 'quote') {
        return (
          <blockquote
            key={idx}
            className="my-4 border-y px-5 py-4 italic relative rounded-sm"
            style={{
              backgroundColor: 'var(--chronicle-surface, #F3E9D6)',
              borderColor: 'color-mix(in srgb, var(--chronicle-border, #C9B38C) 65%, transparent)',
              color: 'var(--chronicle-text, #3D2618)',
            }}
          >
            <span
              aria-hidden="true"
              className="font-serif text-3xl leading-none mr-1.5 align-top opacity-75"
              style={{ color: 'var(--chronicle-primary, #8C1D18)' }}
            >
              “
            </span>
            <span>{renderInlineRich(block.text)}</span>
            <span
              aria-hidden="true"
              className="font-serif text-3xl leading-none ml-1 align-bottom opacity-75"
              style={{ color: 'var(--chronicle-primary, #8C1D18)' }}
            >
              ”
            </span>
          </blockquote>
        );
      }
      if (block.type === 'list') {
        return (
          <ul
            key={idx}
            className="space-y-2 pl-1"
            style={{ color: 'var(--chronicle-text, #261810)' }}
          >
            {block.items.map((item, i) => (
              <li key={i} className={`${bookTypography.lineHeightClass} flex items-start gap-2.5`}>
                <span
                  aria-hidden="true"
                  className="font-bold mt-0.5 shrink-0"
                  style={{ color: 'var(--chronicle-primary, #8C1D18)' }}
                >
                  •
                </span>
                <span>{renderInlineRich(item)}</span>
              </li>
            ))}
          </ul>
        );
      }
      if (block.type === 'table') {
        return (
          <div
            key={idx}
            className="overflow-x-auto rounded-lg border my-4"
            style={{
              borderColor: 'color-mix(in srgb, var(--chronicle-border, #C9B38C) 70%, transparent)',
              backgroundColor: 'var(--chronicle-bg, #FBF6EC)',
            }}
          >
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    backgroundColor: 'var(--chronicle-surface, #EFE3CC)',
                    borderColor:
                      'color-mix(in srgb, var(--chronicle-border, #C9B38C) 70%, transparent)',
                  }}
                >
                  {block.headers.map((head, hIdx) => (
                    <th
                      key={hIdx}
                      className="px-3.5 py-2.5 font-bold whitespace-nowrap"
                      style={{
                        fontFamily: 'var(--chronicle-subheading-font, var(--font-serif))',
                        color: 'var(--chronicle-primary, #3D2618)',
                      }}
                    >
                      {renderInlineRich(head)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="border-t"
                    style={{
                      borderColor:
                        'color-mix(in srgb, var(--chronicle-border, #E4D5B7) 40%, transparent)',
                    }}
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-3.5 py-2.5 align-top"
                        style={{ color: 'var(--chronicle-text, #261810)' }}
                      >
                        {renderInlineRich(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      if (block.type === 'image') {
        return (
          <figure
            key={idx}
            className="my-5 rounded-lg overflow-hidden border p-1.5"
            style={{
              borderColor: 'color-mix(in srgb, var(--chronicle-border, #C9B38C) 70%, transparent)',
              backgroundColor: 'var(--chronicle-bg, #FBF6EC)',
            }}
          >
            {block.url ? (
              <img
                src={block.url}
                alt={block.alt || 'Hình ảnh minh họa Sử tộc'}
                referrerPolicy="no-referrer"
                className="w-full max-h-[420px] object-cover rounded-[4px]"
                style={{ backgroundColor: 'var(--chronicle-surface, #EFE3CC)' }}
              />
            ) : (
              <div
                className="py-10 text-center text-xs"
                style={{
                  color: 'var(--chronicle-muted, #6D5442)',
                  backgroundColor: 'var(--chronicle-surface, #F4EBDA)',
                }}
              >
                Hình minh họa chưa tải được ({block.alt || 'ảnh sử tộc'})
              </div>
            )}
            {block.alt && (
              <figcaption
                className="px-4 py-2 text-xs italic border-t text-center"
                style={{
                  color: 'var(--chronicle-muted, #5B4433)',
                  backgroundColor: 'var(--chronicle-surface, #F6EFE2)',
                  borderColor:
                    'color-mix(in srgb, var(--chronicle-border, #DFCFAF) 55%, transparent)',
                }}
              >
                {block.alt}
              </figcaption>
            )}
          </figure>
        );
      }

      const isDropCap = enableDropCap && !seenFirstParagraph;
      seenFirstParagraph = true;
      return (
        <p
          key={idx}
          className={`${bookTypography.lineHeightClass} ${isDropCap ? 'chronicle-dropcap' : ''}`}
          style={{ color: 'var(--chronicle-text, #261810)' }}
        >
          {renderInlineRich(block.text)}
        </p>
      );
    });
  };

  // GAS-style chronological timeline entries grouped by decade (strictly lineage-aware & scope-filtered)
  const timelineUnfilteredByBranch = useMemo(
    () =>
      buildClanTimeline(members, marriages, chapters, {
        kindFilter: tlKind,
        branchFilter: 'all',
        order: tlOrder,
        lineageMap,
        kinshipScope: tlScope,
      }),
    [members, marriages, chapters, tlKind, tlOrder, lineageMap, tlScope]
  );

  const timelineBranchOptions = useMemo(() => {
    const unique = [
      ...new Set(timelineUnfilteredByBranch.map((item) => item.branch).filter(Boolean)),
    ] as string[];
    return unique.sort((a, b) => a.localeCompare(b, 'vi'));
  }, [timelineUnfilteredByBranch]);

  const timelineEntries = useMemo(() => {
    const base =
      tlBranch === 'all'
        ? timelineUnfilteredByBranch
        : timelineUnfilteredByBranch.filter(
            (item) => item.kind === 'chronicle' || item.branch === tlBranch
          );
    const q = normalizeVietnamese(tlSearch.trim());
    if (!q) return base;
    return base.filter((item) =>
      normalizeVietnamese(
        `${item.year} ${item.title} ${item.subtitle} ${item.detail ?? ''} ${item.branch ?? ''} ${item.kinshipBadge ?? ''}`
      ).includes(q)
    );
  }, [timelineUnfilteredByBranch, tlBranch, tlSearch]);

  const timelineByDecade = useMemo(() => {
    const map = new Map<string, typeof timelineEntries>();
    for (const item of timelineEntries) {
      const list = map.get(item.decade) ?? [];
      list.push(item);
      map.set(item.decade, list);
    }
    return [...map.entries()];
  }, [timelineEntries]);

  // GAS-style 12-month yearly clan calendar (strictly lineage-aware & scope-filtered)
  const rawYearlyMonths = useMemo(
    () =>
      buildYearlyCalendarMonths(events, members, lineageMap, {
        kindFilter: calKind,
        calendarFilter: calSystem,
        marriages,
        kinshipScope: calScope,
        referenceDate: todayRef,
      }),
    [events, members, lineageMap, marriages, calKind, calSystem, calScope, todayRef]
  );

  const yearlyMonths = useMemo(() => {
    const q = normalizeVietnamese(calSearch.trim());
    const filteredGroups = q
      ? rawYearlyMonths.map((grp) => ({
          ...grp,
          entries: grp.entries.filter((entry) =>
            normalizeVietnamese(
              `${entry.title} ${entry.subtitle} ${entry.location ?? ''} ${entry.relationNote ?? ''} ${entry.dateLabel} ${entry.nextSolarDateLabel ?? ''} ${entry.kinshipBadge ?? ''}`
            ).includes(q)
          ),
        }))
      : rawYearlyMonths;

    if (calMonthOrder === 'jan_to_dec') return filteredGroups;
    const startIdx = filteredGroups.findIndex((g) => g.month === activeCurrentMonth);
    if (startIdx <= 0) return filteredGroups;
    return [...filteredGroups.slice(startIdx), ...filteredGroups.slice(0, startIdx)];
  }, [rawYearlyMonths, calSearch, calMonthOrder, activeCurrentMonth]);

  const upcoming30Days = useMemo(() => {
    const seen = new Set<string>();
    const list = yearlyMonths
      .flatMap((g) => g.entries)
      .filter((e) => {
        if (seen.has(e.id)) return false;
        seen.add(e.id);
        return typeof e.daysUntil === 'number' && e.daysUntil >= 0 && e.daysUntil <= 30;
      });
    return list.sort((a, b) => (a.daysUntil ?? 999) - (b.daysUntil ?? 999));
  }, [yearlyMonths]);

  const totalYearlyEntries = useMemo(
    () => yearlyMonths.reduce((sum, g) => sum + g.entries.length, 0),
    [yearlyMonths]
  );

  const openCreateForm = () => {
    const nextOrder =
      chapters.length > 0 ? Math.max(...chapters.map((c) => c.order)) + 1 : 1;
    setDraftId('');
    setDraftSection('LICH_SU');
    setDraftOrder(String(nextOrder));
    setDraftTitle('');
    setDraftPeriod('');
    setDraftSummary('');
    setDraftCoverRef('');
    setDraftContent('');
    setEditorPreview(false);
    setFormErrors({});
    setActiveView('chronicle');
    setEditorMode('create');
    setStatusMsg(null);
  };

  const openEditForm = (ch: ChronicleChapter) => {
    const extracted = extractChronicleCoverAndBody(ch.content, allMedia);
    setDraftId(ch.id);
    setDraftSection(ch.section ?? 'LICH_SU');
    setDraftOrder(String(ch.order));
    setDraftTitle(ch.title);
    setDraftPeriod(ch.period ?? '');
    setDraftSummary(ch.summary ?? '');
    setDraftCoverRef(extracted.coverRef);
    setDraftContent(extracted.body);
    setEditorPreview(false);
    setFormErrors({});
    setActiveView('chronicle');
    setEditorMode('edit');
    setStatusMsg(null);
  };

  const insertSnippetAtCursor = (snippet: string, wrapSelection?: [string, string]) => {
    const el = contentTextareaRef.current;
    if (!el) {
      setDraftContent((prev) => (prev ? `${prev}\n\n${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? draftContent.length;
    const end = el.selectionEnd ?? draftContent.length;
    const selected = draftContent.slice(start, end);
    const inserted = wrapSelection
      ? `${wrapSelection[0]}${selected || snippet}${wrapSelection[1]}`
      : snippet;
    const next = draftContent.slice(0, start) + inserted + draftContent.slice(end);
    setDraftContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + inserted.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handlePickedChronicleImage = async (
    url: string,
    _alsoSave?: boolean,
    pickedMediaId?: string
  ) => {
    let refToken = url;
    // If user picked an existing media item, store compact `media:<id>` token
    if (pickedMediaId) {
      refToken = `media:${pickedMediaId}`;
    } else if (url.startsWith('data:image/') && onQuickSaveMedia) {
      // Save uploaded illustration into Kho ảnh so chronicle text stays compact (<6KB) on Firestore!
      const newMediaId = sanitizeId(`LSIMG_${Date.now().toString(36).toUpperCase()}`);
      await onQuickSaveMedia({
        id: newMediaId,
        url,
        thumbUrl: url,
        title: `Minh họa Sử tộc — ${draftTitle.trim() || 'Chương mới'}`,
        mediaType: 'image',
        photoType: 'TuLieu',
        source: 'url',
        order: allMedia.length + 1,
        taggedMemberIds: [],
        visibility: 'public',
      });
      refToken = `media:${newMediaId}`;
    }

    if (imagePickerTarget === 'cover') {
      setDraftCoverRef(refToken);
    } else if (imagePickerTarget === 'inline') {
      insertSnippetAtCursor(`\n\n![Hình ảnh minh họa](${refToken})\n\n`);
    }
  };

  const handleSubmitChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveChapter) return;

    const fullContent = composeChronicleContentWithCover(draftCoverRef, draftContent.trim());

    const candidate: ChronicleChapter = {
      id:
        editorMode === 'edit' && draftId
          ? draftId
          : sanitizeId(`LS_${Date.now().toString(36).toUpperCase()}`),
      section: draftSection || 'LICH_SU',
      order: Number(draftOrder),
      title: draftTitle.trim(),
      period: draftPeriod.trim() || undefined,
      summary: draftSummary.trim() || undefined,
      content: fullContent,
      updatedLabel: `Cập nhật ${new Date().toLocaleDateString('vi-VN')}`,
      visibility: 'public',
    };

    const validation = validateChronicleInput(candidate);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setSaving(true);
    try {
      await onSaveChapter(candidate);
      setSelectedId(candidate.id);
      setChapterPageIdx(0);
      setEditorMode('none');
      setStatusMsg(
        editorMode === 'edit'
          ? `Đã cập nhật mục "${candidate.title}".`
          : `Đã thêm mục lịch sử "${candidate.title}".`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopyZalo = async () => {
    if (!activeChapter) return;
    const text = buildChronicleZaloSummary(activeChapter);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback inline notice still triggers
    }
    setCopiedZalo(true);
    setTimeout(() => setCopiedZalo(false), 2400);
  };

  return (
    <div
      className={
        asPage
          ? 'w-full'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 backdrop-blur-xs p-2.5 sm:p-6'
      }
      role={asPage ? undefined : 'dialog'}
      aria-modal={asPage ? undefined : true}
      aria-labelledby="chronicle-modal-title"
    >
      <div
        className={
          asPage
            ? `chronicle-print-shell w-full flex flex-col overflow-hidden ${
                activeView === 'chronicle'
                  ? 'rounded-none sm:rounded-2xl border-0 sm:border'
                  : 'rounded-2xl border bg-white border-[#E7E2D8]'
              }`
            : `chronicle-print-shell w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden border ${
                activeView === 'chronicle' ? '' : 'bg-[#FAF8F4] border-[#E7E2D8]'
              }`
        }
        style={
          activeView === 'chronicle'
            ? {
                backgroundColor: backdropBg,
                borderColor: `color-mix(in srgb, ${chromeBorderColor} 65%, transparent)`,
              }
            : undefined
        }
      >
        {/* Header + Mode-Aware Tab Switcher (Compact Single-Row on Mobile PWA, Full Banner on PC) */}
        <div
          className={`no-print border-b relative overflow-hidden ${
            activeView === 'chronicle'
              ? 'px-3 sm:px-6 py-2 sm:pt-3.5 sm:pb-3 space-y-2'
              : 'px-3.5 sm:px-6 pt-3.5 pb-3 space-y-2.5 bg-white border-[#EFECE4]'
          }`}
          style={
            activeView === 'chronicle'
              ? {
                  backgroundColor: chromeBg,
                  color: chromeText,
                  borderColor: `color-mix(in srgb, ${chromeBorderColor} 45%, transparent)`,
                }
              : undefined
          }
        >
          {activeView === 'chronicle' && (
            <>
              <DongSonDrumWatermark className="w-56 h-56 opacity-[0.08] absolute -right-10 -top-16 hidden sm:block pointer-events-none" />
              <CraneCornerMotif className="w-28 h-14 opacity-[0.14] absolute left-2 bottom-0 hidden sm:block pointer-events-none" />
            </>
          )}
          <div className="relative flex items-center justify-between gap-2 sm:gap-3">
            <div className="min-w-0">
              {activeView === 'chronicle' && (
                <p
                  className="hidden sm:block text-[10.5px] font-semibold uppercase tracking-[0.18em] mb-0.5 opacity-80 truncate"
                  style={{ color: chromeText }}
                >
                  Gia Phả Lưu Truyền · Đinh Xuân Tộc
                </p>
              )}
              <h2
                id="chronicle-modal-title"
                className={`font-serif font-semibold truncate ${
                  activeView === 'chronicle'
                    ? 'text-[15px] sm:text-2xl leading-tight'
                    : 'text-lg sm:text-2xl text-stone-900'
                }`}
                style={
                  activeView === 'chronicle'
                    ? {
                        color: chromeText,
                        fontFamily: bookTypography.headingFontFamily,
                      }
                    : undefined
                }
              >
                {mode === 'chronicle'
                  ? isMobileViewport && asPage
                    ? `Sử tộc · ${chapters.length} chương`
                    : 'Lịch sử & Sử tộc Dòng họ'
                  : mode === 'timeline'
                    ? 'Dòng thời gian · Lịch năm & Biên niên sử'
                    : 'Dòng thời gian · Lịch năm & Sử tộc'}
              </h2>
              <p
                className={`text-[11px] sm:text-xs mt-0.5 tabular-nums truncate ${
                  activeView === 'chronicle'
                    ? 'hidden sm:block opacity-80'
                    : 'text-stone-500'
                }`}
                style={activeView === 'chronicle' ? { color: chromeText } : undefined}
              >
                {mode === 'chronicle'
                  ? `${chapters.length} chương Sử tộc · Tộc ước & Gia phong`
                  : mode === 'timeline'
                    ? `${timelineEntries.length} dấu mốc biên niên · ${totalYearlyEntries} sự kiện lịch năm`
                    : `${timelineEntries.length} dấu mốc · ${totalYearlyEntries} sự kiện lịch năm · ${chapters.length} chương Sử tộc`}
              </p>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {activeView === 'chronicle' && editorMode === 'none' && (
                <>
                  {/* Mobile-only compact Search & Filter Drawer Toggle */}
                  <button
                    type="button"
                    onClick={() => setMobileSearchOpen((prev) => !prev)}
                    aria-expanded={mobileSearchOpen}
                    aria-label="Tìm kiếm và lọc chương Sử tộc"
                    title="Tìm kiếm & lọc phân mục"
                    className={`sm:hidden relative inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${
                      mobileSearchOpen || search.trim() || sectionFilter !== 'ALL'
                        ? 'bg-white/25 border-white/45'
                        : 'bg-white/10 border-white/20 hover:bg-white/20'
                    }`}
                    style={{ color: chromeText }}
                  >
                    <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {(search.trim() || sectionFilter !== 'ALL') && (
                      <span
                        className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#F6D365]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomizerOpen(true)}
                    title="Tùy chỉnh giao diện, họa tiết, thư pháp, mục lục và phân trang"
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-white/12 border border-white/25 text-xs font-semibold hover:bg-white/20 cursor-pointer"
                    style={{ color: chromeText }}
                  >
                    <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Tùy chỉnh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    title="In trang sách hiện tại (Ctrl+P)"
                    aria-label="In trang sách hiện tại"
                    className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 sm:py-2 rounded-lg bg-white/10 border border-white/20 text-xs font-medium hover:bg-white/20 cursor-pointer"
                    style={{ color: chromeText }}
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">In trang</span>
                  </button>
                </>
              )}
              {canManage && onSaveChapter && activeView === 'chronicle' && (
                <button
                  type="button"
                  onClick={() =>
                    editorMode === 'create' ? setEditorMode('none') : openCreateForm()
                  }
                  aria-label="Thêm chương Sử tộc mới"
                  className="inline-flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-lg bg-[#8C1D18] text-[#FBF6EC] border border-white/20 text-xs font-semibold hover:bg-[#751713] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Thêm chương</span>
                </button>
              )}
              {!asPage && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng cửa sổ"
                  className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg cursor-pointer ${
                    activeView === 'chronicle'
                      ? 'hover:bg-white/10'
                      : 'text-stone-500 hover:bg-stone-100'
                  }`}
                  style={activeView === 'chronicle' ? { color: chromeText } : undefined}
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Only render tab switcher when mode has multiple sub-views */}
          {mode !== 'chronicle' && (
            <div
              role="tablist"
              aria-label="Chế độ xem Dòng thời gian"
              className="inline-flex items-center p-1 rounded-xl bg-[#F3EFE6] border border-[#E7E2D8] gap-1 overflow-x-auto max-w-full"
            >
              {(
                [
                  {
                    id: 'timeline' as TimelineHubView,
                    label: 'Biên niên & Dòng thời gian',
                    icon: Clock,
                  },
                  {
                    id: 'yearly' as TimelineHubView,
                    label: 'Lịch năm (12 Tháng)',
                    icon: Calendar,
                  },
                  ...(mode === 'hub'
                    ? [
                        {
                          id: 'chronicle' as TimelineHubView,
                          label: 'Sử tộc & Tộc ước',
                          icon: BookOpen,
                        },
                      ]
                    : []),
                ]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`timeline-hub-tab-${tab.id}`}
                    onClick={() => {
                      setActiveView(tab.id);
                      setEditorMode('none');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-emerald-950 shadow-xs font-semibold'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* VIEW 1: BIÊN NIÊN & DÒNG THỜI GIAN DÒNG HỌ (GAS TIMELINE)        */}
        {/* ================================================================= */}
        {activeView === 'timeline' && (
          <div className="flex-1 overflow-y-auto bg-[#FAF8F4]">
            {/* Filter Controls */}
            <div className="px-4 sm:px-6 py-3 bg-white border-b border-[#EFECE4] space-y-2.5">
              {/* Kinship Scope Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F3EFE6]">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Phạm vi huyết thống Dòng thời gian">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider mr-1">
                    Phạm vi:
                  </span>
                  {KINSHIP_SCOPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.hint}
                      onClick={() => {
                        setTlScope(opt.id);
                        setTlBranch('all');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        tlScope === opt.id
                          ? 'bg-emerald-900 text-white'
                          : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:border-emerald-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-stone-500">
                  {tlScope === 'clan_family'
                    ? 'Đã tách riêng Cháu ngoại, Thông gia & Cựu Dâu/Rể để tránh nhầm lẫn.'
                    : tlScope === 'clan_plus_maternal'
                      ? 'Gồm Nội tộc, Dâu/Rể và Cháu ngoại (hậu duệ mẫu hệ) · Ẩn Thông gia & ngoại tộc xa.'
                      : tlScope === 'clan_plus_close_ext'
                        ? 'Gồm thêm Cháu ngoại & Ông bà Thông gia · Tự động bỏ qua ngoại tộc xa & Cựu Dâu/Rể.'
                        : 'Đang hiện toàn bộ sổ (gồm cả Cựu Dâu/Rể, ngoại tộc xa & hồ sơ chưa nối cây).'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search
                    className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Tìm dấu mốc theo năm hoặc họ tên"
                    value={tlSearch}
                    onChange={(e) => setTlSearch(e.target.value)}
                    placeholder="Tìm theo năm, họ tên, sự kiện..."
                    className="w-full min-h-[36px] pl-8 pr-3 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {(Object.keys(TIMELINE_KIND_LABELS) as Array<'all' | TimelineEntryKind>).map(
                    (k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setTlKind(k)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                          tlKind === k
                            ? 'bg-emerald-900 text-white'
                            : 'bg-[#F3EFE6] text-stone-700 hover:bg-stone-200'
                        }`}
                      >
                        {TIMELINE_KIND_LABELS[k]}
                      </button>
                    )
                  )}
                </div>

                {timelineBranchOptions.length > 1 && (
                  <select
                    aria-label="Lọc dòng thời gian theo chi nhánh"
                    value={tlBranch}
                    onChange={(e) => setTlBranch(e.target.value)}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-xs text-stone-800"
                  >
                    <option value="all">Tất cả Chi / Họ</option>
                    {timelineBranchOptions.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setTlOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer ml-auto"
                >
                  <ArrowDownUp className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                  <span>{tlOrder === 'asc' ? 'Xưa → Nay' : 'Nay → Xưa'}</span>
                </button>
              </div>
            </div>

            {/* Decade Quick-Jump Strip */}
            {timelineByDecade.length > 2 && (
              <div className="px-4 sm:px-6 pt-3.5 max-w-4xl mx-auto">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider shrink-0 mr-1">
                    Nhảy nhanh:
                  </span>
                  {timelineByDecade.map(([decade, items]) => (
                    <button
                      key={decade}
                      type="button"
                      onClick={() => {
                        const el = document.getElementById(`timeline-decade-${decade}`);
                        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="px-2 py-1 rounded-md border border-[#E6E1D6] bg-white hover:border-emerald-800 text-[11px] font-mono text-stone-700 whitespace-nowrap tabular-nums cursor-pointer shrink-0"
                    >
                      {decade} ({items.length})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Decade-Grouped Chronological Stream */}
            <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
              {timelineByDecade.length === 0 ? (
                <div className="bg-white border border-[#E6E1D6] rounded-xl p-10 text-center space-y-2">
                  <Clock className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
                  <p className="text-sm text-stone-600">
                    Không có dấu mốc biên niên nào khớp bộ lọc hiện tại.
                  </p>
                </div>
              ) : (
                timelineByDecade.map(([decade, items]) => (
                  <section
                    key={decade}
                    id={`timeline-decade-${decade}`}
                    className="space-y-2.5 scroll-mt-4"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-emerald-950 bg-emerald-950/[0.08] px-2.5 py-1 rounded-md tabular-nums">
                        Thập niên {decade}
                      </span>
                      <div className="flex-1 h-px bg-[#E6E1D6]" />
                      <span className="text-[11px] text-stone-500 tabular-nums">
                        {items.length} dấu mốc
                      </span>
                    </div>

                    <ol className="relative pl-5 space-y-2.5 border-l border-[#DCD6CA] ml-3">
                      {items.map((item) => {
                        const KindIcon =
                          item.kind === 'chronicle'
                            ? BookOpen
                            : item.kind === 'marriage'
                              ? Heart
                              : item.kind === 'memorial'
                                ? Sparkles
                                : UserRound;
                        const dotTone =
                          item.kind === 'chronicle'
                            ? 'bg-emerald-900 text-white'
                            : item.kind === 'marriage'
                              ? 'bg-amber-700 text-white'
                              : item.kind === 'memorial'
                                ? 'bg-stone-700 text-white'
                                : 'bg-emerald-700 text-white';

                        return (
                          <li
                            key={item.id}
                            className="relative bg-white border border-[#E6E1D6] rounded-xl p-3.5 sm:p-4 hover:border-emerald-900/35 transition-colors"
                          >
                            <span
                              aria-hidden="true"
                              className={`absolute -left-[29px] top-4 w-5 h-5 rounded-full flex items-center justify-center ring-4 ring-[#FAF8F4] ${dotTone}`}
                            >
                              <KindIcon className="w-2.5 h-2.5" />
                            </span>

                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                                  <span className="font-mono font-bold text-emerald-950 tabular-nums">
                                    {item.dateLabel || item.year}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{TIMELINE_KIND_LABELS[item.kind]}</span>
                                  {item.kinshipBadge && (
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10.5px] font-semibold leading-none ${getKinshipRoleBadgeClass(item.kinshipRole)}`}
                                    >
                                      {item.kinshipBadge}
                                    </span>
                                  )}
                                  {item.branch && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.branch}</span>
                                    </>
                                  )}
                                </div>
                                <h3 className="font-serif text-base font-semibold text-stone-900 leading-snug">
                                  {item.title}
                                </h3>
                                <p className="text-xs text-stone-600">{item.subtitle}</p>
                                {item.detail && (
                                  <p className="text-xs text-stone-500 leading-relaxed pt-0.5">
                                    {item.detail}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {item.kind === 'chronicle' && item.chronicleId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedId(item.chronicleId!);
                                      setActiveView('chronicle');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg border border-emerald-900/25 bg-emerald-950/[0.06] text-xs font-medium text-emerald-950 hover:bg-emerald-950 hover:text-white transition-colors cursor-pointer"
                                  >
                                    Đọc chương
                                  </button>
                                )}
                                {item.memberId && onSelectProfile && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelectProfile(item.memberId!);
                                      if (!asPage) onClose();
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-medium text-emerald-950 hover:bg-emerald-950 hover:text-white transition-colors cursor-pointer"
                                  >
                                    Xem hồ sơ
                                  </button>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 2: LỊCH NĂM 12 THÁNG DÒNG HỌ (GAS YEARLY CALENDAR)          */}
        {/* ================================================================= */}
        {activeView === 'yearly' && (
          <div className="flex-1 overflow-y-auto bg-[#FAF8F4]">
            {/* Filter Controls */}
            <div className="px-4 sm:px-6 py-3 bg-white border-b border-[#EFECE4] space-y-2.5">
              {/* Kinship Scope Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F3EFE6]">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Phạm vi huyết thống Lịch năm">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider mr-1">
                    Phạm vi:
                  </span>
                  {KINSHIP_SCOPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.hint}
                      onClick={() => setCalScope(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        calScope === opt.id
                          ? 'bg-emerald-900 text-white'
                          : 'bg-[#FAF8F4] border border-[#E6E1D6] text-stone-700 hover:border-emerald-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-stone-500">
                  {calScope === 'clan_family'
                    ? 'Chỉ hiển thị giỗ & sinh nhật Nội tộc + Dâu/Rể trực tiếp.'
                    : calScope === 'clan_plus_maternal'
                      ? 'Gồm Nội tộc, Dâu/Rể và Cháu ngoại (mẫu hệ) · Ẩn Thông gia & ngoại tộc xa.'
                      : calScope === 'clan_plus_close_ext'
                        ? 'Gồm thêm Cháu ngoại & Ông bà Thông gia · Ẩn ngoại tộc xa & Cựu Dâu/Rể.'
                        : 'Đang hiện toàn bộ sổ (gồm Cựu Dâu/Rể, ngoại tộc xa & hồ sơ độc lập).'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[190px] max-w-xs">
                  <Search
                    className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Tìm ngày giỗ, sinh nhật hoặc sự kiện trong lịch năm"
                    value={calSearch}
                    onChange={(e) => setCalSearch(e.target.value)}
                    placeholder="Tìm theo tên, ngày giỗ, địa điểm..."
                    className="w-full min-h-[36px] pl-8 pr-3 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-xs text-stone-900 focus:outline-none focus:border-emerald-800"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {(Object.keys(YEARLY_KIND_LABELS) as Array<'ALL' | YearlyCalendarEntryKind>).map(
                    (k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setCalKind(k)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                          calKind === k
                            ? 'bg-emerald-900 text-white'
                            : 'bg-[#F3EFE6] text-stone-700 hover:bg-stone-200'
                        }`}
                      >
                        {YEARLY_KIND_LABELS[k]}
                      </button>
                    )
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                  {(
                    [
                      { id: 'ALL', label: 'Âm & Dương' },
                      { id: 'lunar', label: 'Âm lịch' },
                      { id: 'solar', label: 'Dương lịch' },
                    ] as const
                  ).map((sys) => (
                    <button
                      key={sys.id}
                      type="button"
                      onClick={() => {
                        setCalSystem(sys.id);
                        setSelectedMonth('ALL');
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                        calSystem === sys.id
                          ? 'border-emerald-900 bg-emerald-950/[0.08] text-emerald-950'
                          : 'border-[#DCD6CA] bg-white text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      {sys.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setCalMonthOrder((prev) =>
                        prev === 'upcoming' ? 'jan_to_dec' : 'upcoming'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    <ArrowDownUp className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                    <span>{calMonthOrder === 'upcoming' ? 'Từ tháng này' : 'Tháng 1 → 12'}</span>
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-stone-500">
                {calSystem === 'lunar'
                  ? `Đang xếp theo 12 tháng Âm lịch (hôm nay: ${String(currentLunarDate.day).padStart(2, '0')}/${String(currentLunarDate.month).padStart(2, '0')} ÂL${currentLunarDate.leap ? ' nhuận' : ''}).`
                  : 'Các ngày giỗ Âm lịch được tự động quy đổi sang tháng Dương lịch sắp tới để dễ theo dõi cùng sinh nhật & sự kiện.'}
              </p>
            </div>

            {/* Upcoming 30 Days Summary Strip */}
            {upcoming30Days.length > 0 && (
              <div className="px-4 sm:px-6 pt-4">
                <div className="rounded-xl border border-amber-900/20 bg-amber-50/70 p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-amber-900 shrink-0" aria-hidden="true" />
                      <h3 className="font-serif text-sm sm:text-base font-semibold text-amber-950">
                        Sắp diễn ra trong 30 ngày tới ({upcoming30Days.length})
                      </h3>
                    </div>
                    {upcoming30Days.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setShowAllUpcoming((v) => !v)}
                        className="text-xs font-medium text-amber-950 hover:underline cursor-pointer"
                      >
                        {showAllUpcoming ? 'Thu gọn' : `Xem cả ${upcoming30Days.length} mục`}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {(showAllUpcoming ? upcoming30Days : upcoming30Days.slice(0, 6)).map((entry) => (
                      <div
                        key={`up-${entry.id}`}
                        className="rounded-lg border border-amber-900/15 bg-white px-3 py-2 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold tabular-nums ${
                                entry.daysUntil === 0
                                  ? 'bg-rose-700 text-white'
                                  : 'bg-amber-100 text-amber-950'
                              }`}
                            >
                              {entry.daysUntil === 0 ? 'Hôm nay' : `Còn ${entry.daysUntil} ngày`}
                            </span>
                            <span className="font-mono text-stone-600 tabular-nums">
                              {entry.dateLabel}
                            </span>
                            {entry.calendarType === 'lunar' && entry.nextSolarDateLabel && (
                              <span className="font-mono text-stone-400 tabular-nums">
                                ({entry.nextSolarDateLabel})
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-stone-900 truncate">
                            {entry.title}
                          </p>
                        </div>
                        {entry.relatedMemberId && onSelectProfile && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectProfile(entry.relatedMemberId!);
                              if (!asPage) onClose();
                            }}
                            className="text-[11px] font-medium text-emerald-900 hover:underline shrink-0 cursor-pointer"
                          >
                            Hồ sơ
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Quick 12-Month Jump Strip */}
            <div className="px-4 sm:px-6 pt-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedMonth('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    selectedMonth === 'ALL'
                      ? 'bg-emerald-900 text-white'
                      : 'bg-white border border-[#E6E1D6] text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  Cả 12 tháng ({totalYearlyEntries})
                </button>
                {yearlyMonths.map((grp) => (
                  <button
                    key={grp.month}
                    type="button"
                    onClick={() =>
                      setSelectedMonth((prev) => (prev === grp.month ? 'ALL' : grp.month))
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium tabular-nums cursor-pointer ${
                      selectedMonth === grp.month
                        ? 'bg-emerald-900 text-white'
                        : grp.month === activeCurrentMonth
                          ? 'bg-amber-100/80 border border-amber-900/25 text-amber-950'
                          : 'bg-white border border-[#E6E1D6] text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    T{grp.month}{calSystem === 'lunar' ? ' ÂL' : ''} ({grp.entries.length})
                  </button>
                ))}
              </div>
            </div>

            {/* 12-Month Calendar Grid */}
            <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {yearlyMonths
                .filter((grp) => selectedMonth === 'ALL' || grp.month === selectedMonth)
                .map((grp) => {
                  const isCurrent = grp.month === activeCurrentMonth;
                  return (
                    <section
                      key={grp.month}
                      data-testid={`yearly-month-${grp.month}`}
                      className={`rounded-xl border bg-white overflow-hidden flex flex-col ${
                        isCurrent ? 'border-emerald-900/45 shadow-xs' : 'border-[#E6E1D6]'
                      }`}
                    >
                      <div
                        className={`px-4 py-2.5 border-b flex items-center justify-between ${
                          isCurrent
                            ? 'bg-emerald-950 text-white border-emerald-900'
                            : 'bg-[#FAF8F4] text-stone-900 border-[#EFECE4]'
                        }`}
                      >
                        <h3 className="font-serif text-base font-semibold">
                          {grp.monthLabel}
                          {isCurrent ? ' · Tháng hiện tại' : ''}
                        </h3>
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            isCurrent ? 'text-emerald-100' : 'text-stone-500'
                          }`}
                        >
                          {grp.entries.length} mục
                        </span>
                      </div>

                      {grp.entries.length === 0 ? (
                        <p className="px-4 py-5 text-xs text-stone-400 italic">
                          Chưa có ngày giỗ hoặc sự kiện trong tháng này.
                        </p>
                      ) : (
                        <ul className="divide-y divide-[#F3EFE6]">
                          {grp.entries.map((entry) => (
                            <li
                              key={entry.id}
                              className="px-4 py-3 hover:bg-[#FAF8F4]/70 transition-colors space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`font-mono font-semibold tabular-nums ${
                                      entry.kind === 'CLAN_MEMORIAL'
                                        ? 'text-rose-800'
                                        : entry.calendarType === 'lunar'
                                          ? 'text-amber-900'
                                          : 'text-emerald-900'
                                    }`}
                                  >
                                    {entry.dateLabel}
                                  </span>
                                  {entry.calendarType === 'lunar' && entry.nextSolarDateLabel && (
                                    <span className="font-mono text-[10.5px] text-stone-500 tabular-nums">
                                      ≈ {entry.nextSolarDateLabel}
                                    </span>
                                  )}
                                  {typeof entry.daysUntil === 'number' &&
                                    entry.daysUntil >= 0 &&
                                    entry.daysUntil <= 30 && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none tabular-nums ${
                                          entry.daysUntil === 0
                                            ? 'bg-rose-700 text-white'
                                            : 'bg-amber-100 text-amber-950'
                                        }`}
                                      >
                                        {entry.daysUntil === 0
                                          ? 'Hôm nay'
                                          : `Còn ${entry.daysUntil} ngày`}
                                      </span>
                                    )}
                                </div>
                                <span className="text-stone-500">
                                  {YEARLY_KIND_LABELS[entry.kind]}
                                </span>
                              </div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="text-xs font-semibold text-stone-900 leading-snug">
                                      {entry.title}
                                    </p>
                                    {entry.kinshipBadge && (
                                      <span
                                        className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold leading-none ${getKinshipRoleBadgeClass(entry.kinshipRole)}`}
                                      >
                                        {entry.kinshipBadge}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-stone-500">
                                    {entry.subtitle}
                                  </p>
                                  {entry.relationNote &&
                                    entry.kinshipRole &&
                                    entry.kinshipRole !== 'blood' && (
                                      <p className="text-[11px] text-stone-600">
                                        {entry.relationNote}
                                      </p>
                                    )}
                                  {entry.location && (
                                    <p className="text-[11px] text-stone-500 flex items-center gap-1 mt-0.5 truncate">
                                      <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span className="truncate">{entry.location}</span>
                                    </p>
                                  )}
                                </div>
                                {entry.relatedMemberId && onSelectProfile && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelectProfile(entry.relatedMemberId!);
                                      if (!asPage) onClose();
                                    }}
                                    className="text-[11px] font-medium text-emerald-900 hover:underline shrink-0 cursor-pointer"
                                  >
                                    Hồ sơ
                                  </button>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* VIEW 3: SỬ TỘC & TỘC ƯỚC (CHRONICLE CHAPTERS READER & EDITOR)    */}
        {/* ================================================================= */}
        {activeView === 'chronicle' && (
          <>
            {/* Compact Search & Section Filter Bar (Collapsible on Mobile PWA, Always Visible on PC) */}
            <div
              className={`no-print px-3 sm:px-6 py-2 sm:py-2.5 border-b flex-wrap items-center gap-2 ${
                mobileSearchOpen ||
                search.trim() !== '' ||
                sectionFilter !== 'ALL' ||
                bookTheme.tocLayout === 'hidden'
                  ? 'flex'
                  : 'hidden sm:flex'
              }`}
              style={{
                backgroundColor: tocBg,
                borderColor: `color-mix(in srgb, ${chromeBorderColor} 55%, transparent)`,
              }}
            >
              <div className="relative flex-1 min-w-[165px] max-w-xs">
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60"
                  style={{ color: bookTheme.textColor }}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Tìm trong lịch sử dòng họ"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm từ khóa, giai đoạn..."
                  className="w-full min-h-[34px] pl-8 pr-3 rounded-lg border text-xs focus:outline-none"
                  style={{
                    backgroundColor: bookTheme.backgroundColor,
                    borderColor: `color-mix(in srgb, ${chromeBorderColor} 65%, transparent)`,
                    color: bookTheme.textColor,
                  }}
                />
              </div>

              {sections.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
                  <button
                    type="button"
                    onClick={() => setSectionFilter('ALL')}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer border"
                    style={
                      sectionFilter === 'ALL'
                        ? {
                            backgroundColor: bookTheme.primaryColor,
                            borderColor: bookTheme.primaryColor,
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: bookTheme.backgroundColor,
                            borderColor: `color-mix(in srgb, ${chromeBorderColor} 60%, transparent)`,
                            color: bookTheme.textColor,
                          }
                    }
                  >
                    Tất cả
                  </button>
                  {sections.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setSectionFilter(sec)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer border"
                      style={
                        sectionFilter === sec
                          ? {
                              backgroundColor: bookTheme.primaryColor,
                              borderColor: bookTheme.primaryColor,
                              color: '#FFFFFF',
                            }
                          : {
                              backgroundColor: bookTheme.backgroundColor,
                              borderColor: `color-mix(in srgb, ${chromeBorderColor} 60%, transparent)`,
                              color: bookTheme.textColor,
                            }
                      }
                    >
                      {formatSectionLabel(sec)}
                    </button>
                  ))}
                </div>
              )}

              {/* Quick chapter dropdown when TOC is hidden so focus-reading mode stays navigable */}
              {bookTheme.tocLayout === 'hidden' && visibleChapters.length > 1 && (
                <select
                  aria-label="Chọn nhanh chương Sử tộc"
                  value={activeChapter?.id ?? ''}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    setChapterPageIdx(0);
                    setConfirmDeleteId(null);
                    articleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="min-h-[34px] px-2.5 rounded-lg border text-xs font-medium max-w-[220px] sm:ml-auto cursor-pointer"
                  style={{
                    backgroundColor: bookTheme.backgroundColor,
                    borderColor: `color-mix(in srgb, ${chromeBorderColor} 65%, transparent)`,
                    color: bookTheme.textColor,
                  }}
                >
                  {visibleChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {bookTheme.showTocChapterNumbers
                        ? `Chương ${String(ch.order).padStart(2, '0')} · ${ch.title}`
                        : ch.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {statusMsg && (
              <div
                role="status"
                className="no-print mx-4 sm:mx-6 mt-3 rounded-lg border border-[#9A6F26]/40 bg-[#FBF6EC] px-4 py-2 text-xs font-medium text-[#3D2618]"
              >
                {statusMsg}
              </div>
            )}

            {canManage && editorMode !== 'none' ? (
              <form
                onSubmit={handleSubmitChapter}
                className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 bg-[#FAF8F4]"
              >
                <div className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4 max-w-4xl mx-auto">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3">
                    <h3 className="font-serif text-lg font-semibold text-stone-900">
                      {editorMode === 'edit'
                        ? 'Chỉnh sửa chương mục Sử tộc'
                        : 'Soạn chương mục Sử tộc mới'}
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditorPreview((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                          editorPreview
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-[#FAF8F4] text-stone-700 border-[#D8D1C4] hover:bg-white'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{editorPreview ? 'Quay lại soạn thảo' : 'Xem trước trang đọc'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditorMode('none')}
                        className="text-xs font-medium text-stone-600 hover:underline cursor-pointer px-2"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label htmlFor="ch-title" className="block text-xs font-medium text-stone-700">
                        Tiêu đề mục *
                      </label>
                      <input
                        id="ch-title"
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        placeholder="VD: Lời tựa & Khởi nguồn họ Đinh Xuân"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                      {formErrors.title && (
                        <p className="text-xs text-red-700">{formErrors.title}</p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="ch-order" className="block text-xs font-medium text-stone-700">
                        Thứ tự *
                      </label>
                      <input
                        id="ch-order"
                        type="number"
                        min={1}
                        max={200}
                        value={draftOrder}
                        onChange={(e) => setDraftOrder(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm tabular-nums"
                      />
                      {formErrors.order && (
                        <p className="text-xs text-red-700">{formErrors.order}</p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="ch-section" className="block text-xs font-medium text-stone-700">
                        Phân mục
                      </label>
                      <select
                        id="ch-section"
                        value={draftSection}
                        onChange={(e) => setDraftSection(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                      >
                        {SECTION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <label htmlFor="ch-period" className="block text-xs font-medium text-stone-700">
                        Niên đại / Giai đoạn
                      </label>
                      <input
                        id="ch-period"
                        type="text"
                        value={draftPeriod}
                        onChange={(e) => setDraftPeriod(e.target.value)}
                        placeholder="VD: Thế kỷ XIX – đầu thế kỷ XX"
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </div>
                  </div>

                  {/* Cover Illustration Selector (Upload / Kho ảnh — no raw URL paste) */}
                  <div className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={draftCoverResolvedUrl || CHRONICLE_IMG}
                        alt="Ảnh bìa chương Sử tộc"
                        className="w-20 h-12 rounded-lg object-cover border border-[#D8D1C4] shrink-0 bg-stone-200"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900">
                          Ảnh minh họa đầu chương
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {draftCoverRef
                            ? 'Đã gắn ảnh minh họa riêng cho chương này'
                            : 'Đang dùng ảnh tư liệu giấy dó mặc định'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setImagePickerTarget('cover')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#D8D1C4] text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                        <span>Chọn kho / Tải ảnh bìa</span>
                      </button>
                      {draftCoverRef && (
                        <button
                          type="button"
                          onClick={() => setDraftCoverRef('')}
                          className="px-2.5 py-1.5 rounded-lg text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Dùng mặc định
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="ch-summary" className="block text-xs font-medium text-stone-700">
                      Tóm lược đầu chương
                    </label>
                    <input
                      id="ch-summary"
                      type="text"
                      value={draftSummary}
                      onChange={(e) => setDraftSummary(e.target.value)}
                      placeholder="Tóm tắt ngắn gọn ý chính của chương"
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="ch-content" className="block text-xs font-medium text-stone-700">
                        Nội dung biên niên (hỗ trợ tiêu đề, bảng cột, trích dẫn, ảnh minh họa) *
                      </label>
                      <span className="text-[11px] text-stone-500 tabular-nums">
                        {draftContent.length} ký tự
                      </span>
                    </div>

                    {/* Rich Formatting Toolbar */}
                    {!editorPreview && (
                      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-[#FAF8F4] border border-[#E6E1D6]">
                        <button
                          type="button"
                          onClick={() => insertSnippetAtCursor('\n\n## Tiêu đề mục nhỏ\n\n')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DFD8CA] text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                        >
                          <Heading2 className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                          <span>Tiêu đề</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => insertSnippetAtCursor('văn bản nhấn mạnh', ['**', '**'])}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DFD8CA] text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                        >
                          <Bold className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                          <span>In đậm</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            insertSnippetAtCursor('\n\n> Trích dẫn lời răn dạy của tiền nhân...\n\n')
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DFD8CA] text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                        >
                          <Quote className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                          <span>Trích dẫn</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            insertSnippetAtCursor('\n\n- Ý thứ nhất\n- Ý thứ hai\n\n')
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DFD8CA] text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                        >
                          <List className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                          <span>Danh sách</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            insertSnippetAtCursor(
                              '\n\n| Thời kỳ | Sự kiện tiêu biểu | Ghi chú |\n| --- | --- | --- |\n| Thế kỷ XIX | Khởi lập từ đường | Chi trưởng |\n\n'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-[#DFD8CA] text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                        >
                          <Table2 className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                          <span>Chèn bảng cột</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setImagePickerTarget('inline')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Chèn ảnh minh họa</span>
                        </button>
                      </div>
                    )}

                    {editorPreview ? (
                      <div
                        className={`rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] p-5 space-y-4 min-h-[240px] leading-relaxed text-stone-800 ${proseFontClass} ${proseSize}`}
                      >
                        <h4 className="font-serif text-2xl font-semibold text-stone-900">
                          {draftTitle || 'Tiêu đề chương'}
                        </h4>
                        {draftSummary && (
                          <p className="text-sm italic text-stone-600 border-y border-[#E6E1D6] py-2.5">
                            {draftSummary}
                          </p>
                        )}
                        {draftPreviewBlocks.length === 0 ? (
                          <p className="text-xs italic text-stone-400">Chưa có nội dung.</p>
                        ) : (
                          renderChronicleBlocks(draftPreviewBlocks, true)
                        )}
                      </div>
                    ) : (
                      <textarea
                        ref={contentTextareaRef}
                        id="ch-content"
                        rows={11}
                        value={draftContent}
                        onChange={(e) => setDraftContent(e.target.value)}
                        placeholder="Nhập nội dung lịch sử, tộc ước, bảng cột (| Cột 1 | Cột 2 |), hoặc nhấn nút trên thanh công cụ để chèn ảnh minh họa..."
                        className="w-full p-3.5 rounded-lg border border-[#D8D1C4] text-sm leading-relaxed font-mono"
                      />
                    )}
                    {formErrors.content && (
                      <p className="text-xs text-red-700">{formErrors.content}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditorMode('none')}
                      className="px-4 py-2 rounded-lg border border-[#D8D1C4] text-xs font-medium text-stone-700 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                    >
                      {saving ? 'Đang lưu...' : 'Lưu chương mục'}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <div
                className={`flex-1 overflow-y-auto ${
                  bookTheme.tocLayout === 'sidebar'
                    ? 'grid grid-cols-1 md:grid-cols-12'
                    : 'flex flex-col'
                }`}
                style={{ backgroundColor: backdropBg }}
              >
                {/* TOC MODE 1: SIDEBAR (Collapsible on Mobile PWA, Side Column on Desktop PC) */}
                {bookTheme.tocLayout === 'sidebar' && (
                  <nav
                    aria-label="Mục lục lịch sử dòng họ"
                    className="no-print md:col-span-4 border-b md:border-b-0 md:border-r px-3 py-2 sm:p-5 space-y-2"
                    style={{
                      backgroundColor: tocBg,
                      borderColor: `color-mix(in srgb, ${chromeBorderColor} 55%, transparent)`,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setMobileTocOpen((o) => !o)}
                      aria-expanded={mobileTocOpen}
                      className="w-full md:cursor-default flex items-center justify-between gap-2 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <BookOpen
                          className="w-4 h-4 shrink-0"
                          style={{ color: bookTheme.primaryColor }}
                          aria-hidden="true"
                        />
                        <span
                          className="hidden md:inline font-serif text-sm font-bold uppercase tracking-wider truncate"
                          style={{
                            color: bookTheme.textColor,
                            fontFamily: bookTypography.tocFontFamily,
                          }}
                        >
                          Mục lục Sử tộc ({visibleChapters.length})
                        </span>
                        {/* Compact single-line mobile TOC bar showing active chapter */}
                        <span
                          className={`md:hidden truncate ${
                            bookTypography.isCalligraphyToc
                              ? 'text-[17px] leading-tight'
                              : 'text-xs font-semibold'
                          }`}
                          style={{
                            color: bookTheme.textColor,
                            fontFamily: bookTypography.tocFontFamily,
                          }}
                        >
                          {activeChapter
                            ? `${
                                bookTheme.showTocChapterNumbers
                                  ? `Ch.${String(activeChapter.order).padStart(2, '0')} · `
                                  : ''
                              }${activeChapter.title}`
                            : `Mục lục Sử tộc (${visibleChapters.length})`}
                        </span>
                      </div>
                      <span
                        className="md:hidden inline-flex items-center gap-1 text-[11.5px] font-semibold shrink-0"
                        style={{ color: bookTheme.primaryColor }}
                      >
                        <span>
                          {mobileTocOpen ? 'Đóng' : `Mục lục (${visibleChapters.length})`}
                        </span>
                        {mobileTocOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>
                    </button>

                    <div
                      className={`${mobileTocOpen ? 'block' : 'hidden'} md:block pt-1 ${
                        bookTheme.tocStyle === 'classic-list' ? 'divide-y' : 'space-y-1.5'
                      }`}
                      style={
                        bookTheme.tocStyle === 'classic-list'
                          ? {
                              borderColor: `color-mix(in srgb, ${chromeBorderColor} 45%, transparent)`,
                            }
                          : undefined
                      }
                    >
                      {visibleChapters.length === 0 ? (
                        <p className="text-xs py-4" style={{ color: bookTheme.mutedTextColor }}>
                          Không tìm thấy mục nào khớp từ khóa &ldquo;{search}&rdquo;.
                        </p>
                      ) : (
                        visibleChapters.map((ch) => {
                          const isSelected = activeChapter?.id === ch.id;
                          const itemClasses =
                            bookTheme.tocStyle === 'cards'
                              ? 'w-full text-left p-3 rounded-lg border transition-colors cursor-pointer'
                              : bookTheme.tocStyle === 'classic-list'
                                ? 'w-full text-left py-2.5 px-2.5 border-l-2 transition-colors cursor-pointer'
                                : 'w-full text-left py-2 px-2.5 rounded-lg transition-colors cursor-pointer';

                          const itemStyle: React.CSSProperties =
                            bookTheme.tocStyle === 'cards'
                              ? isSelected
                                ? {
                                    backgroundColor: bookTheme.backgroundColor,
                                    borderColor: bookTheme.primaryColor,
                                    color: bookTheme.textColor,
                                  }
                                : {
                                    backgroundColor: `color-mix(in srgb, ${bookTheme.backgroundColor} 65%, transparent)`,
                                    borderColor: `color-mix(in srgb, ${chromeBorderColor} 55%, transparent)`,
                                    color: bookTheme.textColor,
                                  }
                              : bookTheme.tocStyle === 'classic-list'
                                ? isSelected
                                  ? {
                                      backgroundColor: `color-mix(in srgb, ${bookTheme.backgroundColor} 80%, transparent)`,
                                      borderLeftColor: bookTheme.primaryColor,
                                      color: bookTheme.textColor,
                                    }
                                  : {
                                      borderLeftColor: 'transparent',
                                      color: bookTheme.textColor,
                                    }
                                : isSelected
                                  ? {
                                      backgroundColor: `color-mix(in srgb, ${bookTheme.primaryColor} 12%, transparent)`,
                                      color: bookTheme.primaryColor,
                                    }
                                  : {
                                      color: bookTheme.textColor,
                                    };

                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => {
                                setSelectedId(ch.id);
                                setChapterPageIdx(0);
                                setConfirmDeleteId(null);
                                setMobileTocOpen(false);
                                articleTopRef.current?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'start',
                                });
                              }}
                              className={itemClasses}
                              style={itemStyle}
                            >
                              {(bookTheme.showTocChapterNumbers || ch.section || ch.period) && (
                                <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                                  <span
                                    className="font-semibold uppercase tracking-wide truncate"
                                    style={{
                                      color: isSelected
                                        ? bookTheme.primaryColor
                                        : bookTheme.mutedTextColor,
                                    }}
                                  >
                                    {[
                                      bookTheme.showTocChapterNumbers
                                        ? `Chương ${String(ch.order).padStart(2, '0')}`
                                        : null,
                                      ch.section ? formatSectionLabel(ch.section) : ch.period ?? null,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                </div>
                              )}
                              <p
                                className={`mt-0.5 leading-snug ${
                                  bookTypography.isCalligraphyToc
                                    ? 'text-[19px] leading-[1.28]'
                                    : 'text-[15px]'
                                } ${isSelected ? 'font-bold' : 'font-semibold'}`}
                                style={{
                                  fontFamily: bookTypography.tocFontFamily,
                                  color:
                                    bookTheme.tocStyle === 'minimal' && isSelected
                                      ? bookTheme.primaryColor
                                      : bookTheme.textColor,
                                }}
                              >
                                {ch.title}
                              </p>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </nav>
                )}

                {/* TOC MODE 2: TOP-BAR (Horizontal Compact Strip above Full-Width Book Page) */}
                {bookTheme.tocLayout === 'top-bar' && visibleChapters.length > 0 && (
                  <nav
                    aria-label="Mục lục ngang Sử tộc"
                    className="no-print px-3.5 sm:px-6 py-2.5 border-b flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0"
                    style={{
                      backgroundColor: tocBg,
                      borderColor: `color-mix(in srgb, ${chromeBorderColor} 55%, transparent)`,
                    }}
                  >
                    {visibleChapters.map((ch) => {
                      const isSelected = activeChapter?.id === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setSelectedId(ch.id);
                            setChapterPageIdx(0);
                            setConfirmDeleteId(null);
                            articleTopRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }}
                          className={`shrink-0 px-3 py-1.5 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            bookTypography.isCalligraphyToc ? 'text-[16px] leading-tight' : 'text-xs'
                          } ${
                            bookTheme.tocStyle === 'classic-list'
                              ? 'border-b-2 rounded-none'
                              : bookTheme.tocStyle === 'minimal'
                                ? 'rounded-md'
                                : 'rounded-lg border'
                          }`}
                          style={{
                            fontFamily: bookTypography.tocFontFamily,
                            ...(isSelected
                              ? bookTheme.tocStyle === 'classic-list'
                                ? {
                                    borderBottomColor: bookTheme.primaryColor,
                                    color: bookTheme.primaryColor,
                                  }
                                : {
                                    backgroundColor: bookTheme.primaryColor,
                                    borderColor: bookTheme.primaryColor,
                                    color: '#FFFFFF',
                                  }
                              : {
                                  backgroundColor:
                                    bookTheme.tocStyle === 'cards'
                                      ? bookTheme.backgroundColor
                                      : 'transparent',
                                  borderColor:
                                    bookTheme.tocStyle === 'cards'
                                      ? `color-mix(in srgb, ${chromeBorderColor} 60%, transparent)`
                                      : 'transparent',
                                  color: bookTheme.textColor,
                                }),
                          }}
                        >
                          {bookTheme.showTocChapterNumbers
                            ? `Ch.${String(ch.order).padStart(2, '0')} · `
                            : ''}
                          {ch.title}
                        </button>
                      );
                    })}
                  </nav>
                )}

                {/* Dynamic Archival Book Page Canvas (Edge-to-Edge Single Frame on Mobile, Framed Sheet on PC) */}
                <article
                  ref={articleTopRef}
                  className={`chronicle-print-article p-0 sm:p-6 lg:p-8 ${
                    bookTheme.tocLayout === 'sidebar'
                      ? 'md:col-span-8'
                      : 'w-full max-w-4xl mx-auto'
                  }`}
                  style={{ backgroundColor: backdropBg }}
                >
                  <div
                    className="chronicle-book-page relative rounded-none sm:rounded-xl shadow-none sm:shadow-sm overflow-hidden transition-colors duration-200"
                    style={{
                      ...bookCssVars,
                      backgroundColor: bookTheme.backgroundColor,
                      color: bookTheme.textColor,
                      fontFamily: bookTypography.bodyFontFamily,
                    }}
                  >
                    {/* Optional Fine-Art Watercolor / Lotus Ink-Wash Background Layer (z-0) */}
                    {bookTheme.backgroundArtUrl && (
                      <>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 z-0 bg-bottom sm:bg-center bg-cover select-none"
                          style={{
                            backgroundImage: `url("${bookTheme.backgroundArtUrl}")`,
                            opacity: bookTheme.backgroundArtOpacity ?? 0.24,
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact',
                          }}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 z-0 select-none"
                          style={{
                            background: `radial-gradient(ellipse 74% 68% at 50% 48%, color-mix(in srgb, ${bookTheme.backgroundColor} 68%, transparent) 0%, color-mix(in srgb, ${bookTheme.backgroundColor} 22%, transparent) 62%, transparent 100%)`,
                          }}
                        />
                      </>
                    )}

                    {/* Procedural Paper Grain Texture (Inline SVG, toggleable) */}
                    <ChroniclePaperTexture enabled={bookTheme.paperTexture} />

                    {/* Center Watermark Layer (100% Inline SVG, z-0, 2%–40% Opacity & Scale) */}
                    <ChronicleWatermarkLayer
                      styleId={bookTheme.watermarkType}
                      opacity={Math.round(bookTheme.watermarkOpacity * 100)}
                      scale={Math.round(bookTheme.watermarkScale * 100)}
                      color={bookTheme.accentColor}
                    />

                    {/* Dynamic Page Border Frame (100% Inline SVG, z-10, pointer-events-none, 7 Styles) */}
                    <ChronicleBorderOverlay
                      styleId={bookTheme.borderStyle}
                      cornerScale={Math.round(bookTheme.borderThickness * 100)}
                      opacity={Math.round(bookTheme.borderOpacity * 100)}
                      color={bookTheme.borderColor}
                    />

                    {/* Inner Book Content Padding (relative z-20, mathematically guaranteed safe border clearance) */}
                    <div
                      className="relative z-20 space-y-5 sm:space-y-6"
                      style={{
                        paddingLeft: `${bookSafePadding.paddingX}px`,
                        paddingRight: `${bookSafePadding.paddingX}px`,
                        paddingTop: `${bookSafePadding.paddingY}px`,
                        paddingBottom: `${bookSafePadding.paddingY}px`,
                      }}
                    >
                      {/* Optional Cover Scroll Illustration framed in current theme border color */}
                      {bookTheme.showCoverBanner && (
                        <div
                          className="relative rounded-lg overflow-hidden border aspect-16/7 shadow-2xs"
                          style={{
                            borderColor:
                              'color-mix(in srgb, var(--chronicle-border, #C9B38C) 75%, transparent)',
                            backgroundColor: 'var(--chronicle-surface, #E8DBC2)',
                          }}
                        >
                          <img
                            src={activeCoverAndBody.coverUrl || CHRONICLE_IMG}
                            alt={
                              activeChapter
                                ? `Minh họa chương ${activeChapter.title}`
                                : 'Tư liệu gia phả cổ giấy dó và ấn triện dòng họ Đinh Xuân'
                            }
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover ${
                              bookTheme.presetId === 'thanh-lich' ? '' : 'sepia-[0.12]'
                            }`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#2A190F]/35 via-transparent to-transparent pointer-events-none" />
                        </div>
                      )}

                      {activeChapter && (
                        <div className="relative space-y-5 max-w-[68ch] mx-auto">
                          {/* Chapter Header Metadata & Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {bookTheme.showSealMark && (
                                <VermilionSealMark
                                  label={`Chương ${String(activeChapter.order).padStart(2, '0')}`}
                                  className="border-current"
                                />
                              )}
                              <p
                                className="text-xs font-medium"
                                style={{ color: 'var(--chronicle-muted, #7C5720)' }}
                              >
                                {[
                                  !bookTheme.showSealMark
                                    ? `Chương ${String(activeChapter.order).padStart(2, '0')}`
                                    : null,
                                  activeChapter.section
                                    ? formatSectionLabel(activeChapter.section)
                                    : null,
                                  activeChapter.period,
                                  activeChapter.updatedLabel,
                                  bookTheme.paginationMode === 'paged' && activePages.length > 1
                                    ? formatChroniclePageLabel(
                                        safePageIdx + 1,
                                        activePages.length,
                                        bookTheme.pageNumberStyle
                                      )
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>

                            <div className="no-print flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleCopyZalo}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:opacity-90"
                                style={{
                                  borderColor:
                                    'color-mix(in srgb, var(--chronicle-border, #C9B38C) 75%, transparent)',
                                  backgroundColor: 'var(--chronicle-surface, #F6EFE2)',
                                  color: 'var(--chronicle-text, #3D2618)',
                                }}
                              >
                                {copiedZalo ? (
                                  <Check
                                    className="w-3.5 h-3.5"
                                    style={{ color: 'var(--chronicle-primary, #8C1D18)' }}
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Copy
                                    className="w-3.5 h-3.5"
                                    style={{ color: 'var(--chronicle-primary, #8C1D18)' }}
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{copiedZalo ? 'Đã sao chép' : 'Zalo'}</span>
                              </button>

                              {canManage && onSaveChapter && (
                                <button
                                  type="button"
                                  onClick={() => openEditForm(activeChapter)}
                                  aria-label={`Sửa chương ${activeChapter.title}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:opacity-90"
                                  style={{
                                    borderColor:
                                      'color-mix(in srgb, var(--chronicle-border, #C9B38C) 75%, transparent)',
                                    backgroundColor: 'var(--chronicle-surface, #F6EFE2)',
                                    color: 'var(--chronicle-text, #3D2618)',
                                  }}
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span className="hidden sm:inline">Sửa</span>
                                </button>
                              )}

                              {canManage && onDeleteChapter && visibleChapters.length > 1 && (
                                confirmDeleteId === activeChapter.id ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteChapter(activeChapter.id);
                                      setConfirmDeleteId(null);
                                      setStatusMsg(`Đã xóa chương "${activeChapter.title}".`);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#8C1D18] text-[#FBF6EC] text-xs font-medium cursor-pointer"
                                  >
                                    Xác nhận xóa
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    aria-label={`Xóa chương ${activeChapter.title}`}
                                    onClick={() => setConfirmDeleteId(activeChapter.id)}
                                    className="p-1.5 rounded-lg border border-[#8C1D18]/35 bg-[#FBF6EC] text-[#8C1D18] hover:bg-[#8C1D18]/10 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )
                              )}
                            </div>
                          </div>

                          {/* Solemn Chapter Title (Align, Scale & Calligraphic Font) */}
                          <header
                            className={`space-y-2.5 pt-1 ${
                              bookTheme.titleAlign === 'left' ? 'text-left' : 'text-center'
                            }`}
                          >
                            <h3
                              className={`font-bold tracking-tight ${bookTypography.titleSizeClass}`}
                              style={{
                                fontFamily: bookTypography.headingFontFamily,
                                color: bookTheme.primaryColor,
                              }}
                            >
                              {activeChapter.title}
                            </h3>
                            <ChronicleThemedDivider
                              borderStyle={bookTheme.borderStyle}
                              accentColor={bookTheme.accentColor}
                              primaryColor={bookTheme.primaryColor}
                              className={`max-w-xs ${
                                bookTheme.titleAlign === 'left' ? 'mr-auto' : 'mx-auto'
                              }`}
                            />
                          </header>

                          {activeChapter.summary &&
                            (bookTheme.paginationMode === 'scroll' || safePageIdx === 0) && (
                              <p
                                className={`text-sm italic border-y px-4 py-3 leading-relaxed ${
                                  bookTheme.titleAlign === 'left' ? 'text-left' : 'text-center'
                                }`}
                                style={{
                                  color: 'var(--chronicle-muted, #5B4433)',
                                  backgroundColor:
                                    'color-mix(in srgb, var(--chronicle-surface, #F4EBDA) 78%, transparent)',
                                  borderColor:
                                    'color-mix(in srgb, var(--chronicle-border, #D8C5A2) 65%, transparent)',
                                }}
                              >
                                {activeChapter.summary}
                              </p>
                            )}

                          {/* Book Page Prose Body (Paged or Continuous Scroll) */}
                          <div
                            className={`space-y-4 ${proseFontClass} ${proseSize}`}
                            style={{
                              fontFamily: bookTypography.bodyFontFamily,
                              color: bookTheme.textColor,
                            }}
                          >
                            {renderChronicleBlocks(
                              bookTheme.paginationMode === 'scroll'
                                ? activeBlocks
                                : currentPageBlocks,
                              bookTheme.showDropCap &&
                                (bookTheme.paginationMode === 'scroll' || safePageIdx === 0)
                            )}
                          </div>

                          <ChronicleThemedDivider
                            borderStyle={bookTheme.borderStyle}
                            accentColor={bookTheme.accentColor}
                            primaryColor={bookTheme.primaryColor}
                            className="pt-2"
                          />

                          {/* Archival Book Page Footer Number (Visible on Screen & Print) */}
                          {bookTheme.showPageFooterNumber && (
                            <div
                              className="text-center text-xs tracking-widest uppercase tabular-nums pt-0.5"
                              style={{
                                fontFamily: bookTypography.headingFontFamily,
                                color: 'var(--chronicle-muted, #7C5720)',
                              }}
                            >
                              —{' '}
                              {bookTheme.paginationMode === 'paged'
                                ? formatChroniclePageLabel(
                                    safePageIdx + 1,
                                    Math.max(1, activePages.length),
                                    bookTheme.pageNumberStyle
                                  )
                                : `Chương ${String(activeChapter.order).padStart(2, '0')} · Toàn văn`}{' '}
                              —
                            </div>
                          )}

                          {/* Book-Page Pagination inside Chapter (Only in 'paged' mode) */}
                          {bookTheme.paginationMode === 'paged' && activePages.length > 1 && (
                            <div
                              className="no-print flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border"
                              style={{
                                backgroundColor: 'var(--chronicle-surface, #F4EBDA)',
                                borderColor:
                                  'color-mix(in srgb, var(--chronicle-border, #C9B38C) 70%, transparent)',
                              }}
                            >
                              <button
                                type="button"
                                disabled={safePageIdx <= 0}
                                onClick={() => {
                                  setChapterPageIdx((p) => Math.max(0, p - 1));
                                  articleTopRef.current?.scrollIntoView({
                                    behavior: 'smooth',
                                    block: 'start',
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-40 cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--chronicle-bg, #FBF6EC)',
                                  borderColor:
                                    'color-mix(in srgb, var(--chronicle-border, #C9B38C) 75%, transparent)',
                                  color: 'var(--chronicle-text, #3D2618)',
                                }}
                              >
                                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">Trang trước</span>
                                <span className="sm:hidden">Trước</span>
                              </button>

                              <div className="flex items-center gap-1 flex-wrap justify-center">
                                {activePages.map((_, pIdx) => (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    onClick={() => {
                                      setChapterPageIdx(pIdx);
                                      articleTopRef.current?.scrollIntoView({
                                        behavior: 'smooth',
                                        block: 'start',
                                      });
                                    }}
                                    className="min-w-[30px] px-2 h-[30px] rounded-md text-xs font-serif font-semibold cursor-pointer border"
                                    style={
                                      pIdx === safePageIdx
                                        ? {
                                            backgroundColor: bookTheme.primaryColor,
                                            borderColor: bookTheme.primaryColor,
                                            color: '#FFFFFF',
                                          }
                                        : {
                                            backgroundColor: bookTheme.backgroundColor,
                                            borderColor:
                                              'color-mix(in srgb, var(--chronicle-border, #C9B38C) 75%, transparent)',
                                            color: bookTheme.textColor,
                                          }
                                    }
                                  >
                                    {formatChroniclePageNumber(pIdx + 1, bookTheme.pageNumberStyle)}
                                  </button>
                                ))}
                              </div>

                              <button
                                type="button"
                                disabled={safePageIdx >= activePages.length - 1}
                                onClick={() => {
                                  setChapterPageIdx((p) => Math.min(activePages.length - 1, p + 1));
                                  articleTopRef.current?.scrollIntoView({
                                    behavior: 'smooth',
                                    block: 'start',
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-40 cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--chronicle-bg, #FBF6EC)',
                                  borderColor:
                                    'color-mix(in srgb, var(--chronicle-border, #C9B38C) 75%, transparent)',
                                  color: 'var(--chronicle-text, #3D2618)',
                                }}
                              >
                                <span className="hidden sm:inline">Trang sau</span>
                                <span className="sm:hidden">Sau</span>
                                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}

                          {/* Previous / Next Chapter Navigation */}
                          {visibleChapters.length > 1 && (
                            <div className="no-print pt-2 flex items-center justify-between gap-2 sm:gap-3">
                              <button
                                type="button"
                                disabled={activeIndex <= 0}
                                onClick={() => {
                                  const prev = visibleChapters[activeIndex - 1];
                                  if (prev) {
                                    setSelectedId(prev.id);
                                    setChapterPageIdx(0);
                                    articleTopRef.current?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'start',
                                    });
                                  }
                                }}
                                className="inline-flex items-center gap-1 sm:gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold disabled:opacity-40 cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--chronicle-surface, #F6EFE2)',
                                  borderColor:
                                    'color-mix(in srgb, var(--chronicle-border, #C9B38C) 75%, transparent)',
                                  color: 'var(--chronicle-text, #3D2618)',
                                }}
                              >
                                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                                <span>Chương trước</span>
                              </button>
                              <span
                                className="font-serif text-xs font-semibold tabular-nums"
                                style={{ color: 'var(--chronicle-muted, #7C5720)' }}
                              >
                                {activeIndex + 1} / {visibleChapters.length}
                              </span>
                              <button
                                type="button"
                                disabled={activeIndex >= visibleChapters.length - 1}
                                onClick={() => {
                                  const next = visibleChapters[activeIndex + 1];
                                  if (next) {
                                    setSelectedId(next.id);
                                    setChapterPageIdx(0);
                                    articleTopRef.current?.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'start',
                                    });
                                  }
                                }}
                                className="inline-flex items-center gap-1 sm:gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold disabled:opacity-40 cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--chronicle-surface, #F6EFE2)',
                                  borderColor:
                                    'color-mix(in srgb, var(--chronicle-border, #C9B38C) 75%, transparent)',
                                  color: 'var(--chronicle-text, #3D2618)',
                                }}
                              >
                                <span>Chương tiếp</span>
                                <ChevronRight className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              </div>
            )}
          </>
        )}
      </div>

      {/* Independent Theme & Layout Customizer Drawer / Bottom Sheet */}
      {activeView === 'chronicle' && (
        <ThemeCustomizerPanel
          open={customizerOpen}
          theme={bookTheme}
          bookAppliedNotice={bookAppliedNotice}
          onClose={() => setCustomizerOpen(false)}
          onApplyPreset={applyBookPreset}
          onUpdateTheme={updateBookTheme}
          onResetTheme={resetBookTheme}
          onApplyToWholeBook={applyToWholeBook}
        />
      )}

      {imagePickerTarget && (
        <PhotoPickerModal
          open={Boolean(imagePickerTarget)}
          target="illustration"
          memberName={
            imagePickerTarget === 'cover'
              ? 'Ảnh minh họa đầu chương Sử tộc'
              : 'Ảnh minh họa nội dung Sử tộc'
          }
          allMedia={allMedia}
          storageConfig={storageConfig}
          onSelectUrl={handlePickedChronicleImage}
          onClose={() => setImagePickerTarget(null)}
        />
      )}
    </div>
  );
};
