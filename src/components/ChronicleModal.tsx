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
  Pencil,
  Plus,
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
import { sanitizeId } from '../utils/validation';
import { PhotoPickerModal } from './PhotoPickerModal';
import {
  AntiqueLotusDivider,
  CraneCornerMotif,
  DongSonDrumWatermark,
  VermilionSealMark,
} from './HeritageOrnaments';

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
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [fontFamily, setFontFamily] = useState<'serif' | 'sans'>('serif');
  const [chapterPageIdx, setChapterPageIdx] = useState(0);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [copiedZalo, setCopiedZalo] = useState(false);
  const articleTopRef = useRef<HTMLDivElement | null>(null);

  // Rich editor illustration picker & live preview state
  const [draftCoverRef, setDraftCoverRef] = useState('');
  const [editorPreview, setEditorPreview] = useState(false);
  const [imagePickerTarget, setImagePickerTarget] = useState<null | 'cover' | 'inline'>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Timeline (Biên niên sử) state
  const [tlKind, setTlKind] = useState<'all' | TimelineEntryKind>('all');
  const [tlBranch, setTlBranch] = useState<string>('all');
  const [tlOrder, setTlOrder] = useState<'asc' | 'desc'>('asc');
  const [tlSearch, setTlSearch] = useState('');

  // Yearly 12-Month Calendar state
  const [calKind, setCalKind] = useState<'ALL' | YearlyCalendarEntryKind>('ALL');
  const [calSystem, setCalSystem] = useState<'ALL' | 'lunar' | 'solar'>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>('ALL');
  const currentSolarMonth = new Date().getMonth() + 1;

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
  const proseSize =
    fontSize === 'sm' ? 'text-sm' : fontSize === 'lg' ? 'text-lg' : 'text-base';
  const proseFontClass = fontFamily === 'serif' ? 'font-serif' : 'font-sans';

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
          <strong key={sIdx} className="font-semibold text-[#2A190F]">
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
            className="font-semibold text-[#8C1D18] underline decoration-[#9A6F26]/55 underline-offset-2 hover:decoration-[#8C1D18] cursor-pointer"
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
            className={`font-serif font-bold text-[#3D2618] pt-3 border-b border-[#D8C5A2] pb-1.5 flex items-baseline gap-2 ${
              block.level === 2 ? 'text-xl sm:text-2xl' : 'text-lg'
            }`}
          >
            <span aria-hidden="true" className="text-[#8C1D18] text-sm">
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
            className="my-4 bg-[#F3E9D6] border-y border-[#C9B38C] px-5 py-4 text-[#3D2618] italic relative"
          >
            <span
              aria-hidden="true"
              className="font-serif text-3xl leading-none text-[#8C1D18]/75 mr-1.5 align-top"
            >
              “
            </span>
            <span>{renderInlineRich(block.text)}</span>
            <span
              aria-hidden="true"
              className="font-serif text-3xl leading-none text-[#8C1D18]/75 ml-1 align-bottom"
            >
              ”
            </span>
          </blockquote>
        );
      }
      if (block.type === 'list') {
        return (
          <ul key={idx} className="space-y-2 pl-1 text-[#261810]">
            {block.items.map((item, i) => (
              <li key={i} className="leading-[1.82] flex items-start gap-2.5">
                <span aria-hidden="true" className="text-[#8C1D18] font-bold mt-0.5 shrink-0">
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
            className="overflow-x-auto rounded-lg border border-[#C9B38C] bg-[#FBF6EC] my-4"
          >
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#EFE3CC] border-b border-[#C9B38C]">
                  {block.headers.map((head, hIdx) => (
                    <th
                      key={hIdx}
                      className="px-3.5 py-2.5 font-serif font-bold text-[#3D2618] whitespace-nowrap"
                    >
                      {renderInlineRich(head)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4D5B7]">
                {block.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#F4EBDA]/80">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3.5 py-2.5 text-[#261810] align-top">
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
            className="my-5 rounded-lg overflow-hidden border border-[#C9B38C] bg-[#FBF6EC] p-1.5"
          >
            {block.url ? (
              <img
                src={block.url}
                alt={block.alt || 'Hình ảnh minh họa Sử tộc'}
                referrerPolicy="no-referrer"
                className="w-full max-h-[420px] object-cover rounded-[4px] bg-[#EFE3CC]"
              />
            ) : (
              <div className="py-10 text-center text-xs text-[#6D5442] bg-[#F4EBDA]">
                Hình minh họa chưa tải được ({block.alt || 'ảnh sử tộc'})
              </div>
            )}
            {block.alt && (
              <figcaption className="px-4 py-2 text-xs italic text-[#5B4433] bg-[#F6EFE2] border-t border-[#DFCFAF] text-center">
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
          className={`leading-[1.85] text-[#261810] ${
            isDropCap
              ? 'first-letter:font-serif first-letter:text-5xl first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:leading-[0.82] first-letter:text-[#8C1D18]'
              : ''
          }`}
        >
          {renderInlineRich(block.text)}
        </p>
      );
    });
  };

  // GAS-style chronological timeline entries grouped by decade
  const timelineEntries = useMemo(() => {
    const raw = buildClanTimeline(members, marriages, chapters, {
      kindFilter: tlKind,
      branchFilter: tlBranch,
      order: tlOrder,
    });
    const q = normalizeVietnamese(tlSearch.trim());
    if (!q) return raw;
    return raw.filter((item) =>
      normalizeVietnamese(
        `${item.year} ${item.title} ${item.subtitle} ${item.detail ?? ''} ${item.branch ?? ''}`
      ).includes(q)
    );
  }, [members, marriages, chapters, tlKind, tlBranch, tlOrder, tlSearch]);

  const timelineByDecade = useMemo(() => {
    const map = new Map<string, typeof timelineEntries>();
    for (const item of timelineEntries) {
      const list = map.get(item.decade) ?? [];
      list.push(item);
      map.set(item.decade, list);
    }
    return [...map.entries()];
  }, [timelineEntries]);

  // GAS-style 12-month yearly clan calendar
  const yearlyMonths = useMemo(
    () =>
      buildYearlyCalendarMonths(events, members, lineageMap, {
        kindFilter: calKind,
        calendarFilter: calSystem,
      }),
    [events, members, lineageMap, calKind, calSystem]
  );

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
            ? `w-full flex flex-col rounded-2xl overflow-hidden border ${
                activeView === 'chronicle'
                  ? 'bg-[#F4EBDA] border-[#C9B38C]'
                  : 'bg-white border-[#E7E2D8]'
              }`
            : `w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden border ${
                activeView === 'chronicle'
                  ? 'bg-[#F4EBDA] border-[#C9B38C]'
                  : 'bg-[#FAF8F4] border-[#E7E2D8]'
              }`
        }
      >
        {/* Header + Mode-Aware Tab Switcher */}
        <div
          className={`px-4 sm:px-6 pt-4 pb-3.5 border-b space-y-3 relative overflow-hidden ${
            activeView === 'chronicle'
              ? 'bg-[#3D2618] text-[#FBF6EC] border-[#8A6220]/60'
              : 'bg-white border-[#EFECE4]'
          }`}
        >
          {activeView === 'chronicle' && (
            <>
              <DongSonDrumWatermark className="w-56 h-56 text-[#D8B46E] opacity-[0.08] absolute -right-10 -top-16" />
              <CraneCornerMotif className="w-28 h-14 text-[#D8B46E] opacity-[0.14] absolute left-2 bottom-0 hidden sm:block" />
            </>
          )}
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              {activeView === 'chronicle' && (
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#E2C282] mb-0.5">
                  Gia Phả Lưu Truyền · Đinh Xuân Tộc
                </p>
              )}
              <h2
                id="chronicle-modal-title"
                className={`font-serif text-xl sm:text-2xl font-semibold truncate ${
                  activeView === 'chronicle' ? 'text-[#FBF6EC]' : 'text-stone-900'
                }`}
              >
                {mode === 'chronicle'
                  ? 'Lịch sử & Sử tộc Dòng họ'
                  : mode === 'timeline'
                    ? 'Dòng thời gian · Lịch năm & Biên niên sử'
                    : 'Dòng thời gian · Lịch năm & Sử tộc'}
              </h2>
              <p
                className={`text-xs mt-0.5 tabular-nums ${
                  activeView === 'chronicle' ? 'text-[#DFCFAF]' : 'text-stone-500'
                }`}
              >
                {mode === 'chronicle'
                  ? `${chapters.length} chương Sử tộc · Tộc ước & Gia phong lưu truyền hậu thế`
                  : mode === 'timeline'
                    ? `${timelineEntries.length} dấu mốc biên niên · ${totalYearlyEntries} sự kiện lịch năm 12 tháng`
                    : `${timelineEntries.length} dấu mốc biên niên · ${totalYearlyEntries} sự kiện lịch năm · ${chapters.length} chương Sử tộc`}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {canManage && onSaveChapter && activeView === 'chronicle' && (
                <button
                  type="button"
                  onClick={() =>
                    editorMode === 'create' ? setEditorMode('none') : openCreateForm()
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#8C1D18] text-[#FBF6EC] border border-[#C9A258]/40 text-xs font-semibold hover:bg-[#751713] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Thêm chương</span>
                  <span className="sm:hidden">Thêm</span>
                </button>
              )}
              {!asPage && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng cửa sổ"
                  className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg cursor-pointer ${
                    activeView === 'chronicle'
                      ? 'text-[#DFCFAF] hover:bg-white/10'
                      : 'text-stone-500 hover:bg-stone-100'
                  }`}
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
            <div className="px-4 sm:px-6 py-3 bg-white border-b border-[#EFECE4] flex flex-wrap items-center gap-2.5">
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

              {branches.length > 1 && (
                <select
                  aria-label="Lọc dòng thời gian theo chi nhánh"
                  value={tlBranch}
                  onChange={(e) => setTlBranch(e.target.value)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-xs text-stone-800"
                >
                  <option value="all">Tất cả Chi</option>
                  {branches.map((b) => (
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
                  <section key={decade} className="space-y-2.5">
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
                                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                                  <span className="font-mono font-bold text-emerald-950 tabular-nums">
                                    {item.year}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{TIMELINE_KIND_LABELS[item.kind]}</span>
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

                              {item.memberId && onSelectProfile && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectProfile(item.memberId!);
                                    if (!asPage) onClose();
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-medium text-emerald-950 hover:bg-emerald-950 hover:text-white transition-colors shrink-0 cursor-pointer"
                                >
                                  Xem hồ sơ
                                </button>
                              )}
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
            <div className="px-4 sm:px-6 py-3 bg-white border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-2.5">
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

              <div className="flex items-center gap-1.5">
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
                    onClick={() => setCalSystem(sys.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      calSystem === sys.id
                        ? 'border-emerald-900 bg-emerald-950/[0.08] text-emerald-950'
                        : 'border-[#DCD6CA] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {sys.label}
                  </button>
                ))}
              </div>
            </div>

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
                        : grp.month === currentSolarMonth
                          ? 'bg-amber-100/80 border border-amber-900/25 text-amber-950'
                          : 'bg-white border border-[#E6E1D6] text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    T{grp.month} ({grp.entries.length})
                  </button>
                ))}
              </div>
            </div>

            {/* 12-Month Calendar Grid */}
            <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {yearlyMonths
                .filter((grp) => selectedMonth === 'ALL' || grp.month === selectedMonth)
                .map((grp) => {
                  const isCurrent = grp.month === currentSolarMonth;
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
                          {isCurrent ? ' · Hiện tại' : ''}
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
                              <div className="flex items-center justify-between gap-2 text-[11px]">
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
                                <span className="text-stone-500">
                                  {YEARLY_KIND_LABELS[entry.kind]}
                                </span>
                              </div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-stone-900 leading-snug">
                                    {entry.title}
                                  </p>
                                  <p className="text-[11px] text-stone-500 mt-0.5">
                                    {entry.subtitle}
                                  </p>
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
            {/* Solemn Traditional Search, Section Filter & Reading Typography Bar */}
            <div className="px-4 sm:px-6 py-3 bg-[#EFE4CE] border-b border-[#C9B38C] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative flex-1 min-w-[190px] max-w-xs">
                  <Search
                    className="w-3.5 h-3.5 text-[#7A5B3E] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Tìm trong lịch sử dòng họ"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm theo từ khóa, giai đoạn..."
                    className="w-full min-h-[36px] pl-8 pr-3 rounded-lg bg-[#FBF6EC] border border-[#C9B38C] text-xs text-[#261810] placeholder:text-[#8A715B] focus:outline-none focus:border-[#8C1D18]"
                  />
                </div>

                {sections.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setSectionFilter('ALL')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        sectionFilter === 'ALL'
                          ? 'bg-[#8C1D18] text-[#FBF6EC]'
                          : 'bg-[#FBF6EC] border border-[#D4C09B] text-[#3D2618] hover:bg-[#F5EBDA]'
                      }`}
                    >
                      Tất cả phân mục
                    </button>
                    {sections.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setSectionFilter(sec)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          sectionFilter === sec
                            ? 'bg-[#8C1D18] text-[#FBF6EC]'
                            : 'bg-[#FBF6EC] border border-[#D4C09B] text-[#3D2618] hover:bg-[#F5EBDA]'
                        }`}
                      >
                        {formatSectionLabel(sec)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="flex items-center p-0.5 rounded-lg bg-[#E6D6B8] border border-[#C9B38C]"
                  role="group"
                  aria-label="Kiểu chữ đọc Sử tộc"
                >
                  {(
                    [
                      { id: 'serif', label: 'Chữ sách cổ' },
                      { id: 'sans', label: 'Nét thẳng' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFontFamily(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        fontFamily === opt.id
                          ? 'bg-[#FBF6EC] text-[#8C1D18] font-semibold shadow-2xs'
                          : 'text-[#5B4433]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div
                  className="flex items-center p-0.5 rounded-lg bg-[#E6D6B8] border border-[#C9B38C]"
                  role="group"
                  aria-label="Cỡ chữ đọc lịch sử"
                >
                  {(
                    [
                      { id: 'sm', label: 'A-' },
                      { id: 'md', label: 'A' },
                      { id: 'lg', label: 'A+' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFontSize(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        fontSize === opt.id
                          ? 'bg-[#FBF6EC] text-[#8C1D18] font-semibold shadow-2xs'
                          : 'text-[#5B4433]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {statusMsg && (
              <div
                role="status"
                className="mx-4 sm:mx-6 mt-3 rounded-lg border border-[#9A6F26]/40 bg-[#FBF6EC] px-4 py-2 text-xs font-medium text-[#3D2618]"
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
              <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12 bg-[#F4EBDA]">
                {/* Collapsible Mobile Table of Contents + Fixed Antique Parchment TOC on Desktop */}
                <nav
                  aria-label="Mục lục lịch sử dòng họ"
                  className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#C9B38C] bg-[#EFE5D1] p-3.5 sm:p-5 space-y-2.5"
                >
                  <button
                    type="button"
                    onClick={() => setMobileTocOpen((o) => !o)}
                    aria-expanded={mobileTocOpen}
                    className="w-full md:cursor-default flex items-center justify-between gap-2 text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <BookOpen className="w-4 h-4 text-[#8C1D18] shrink-0" aria-hidden="true" />
                      <span className="font-serif text-sm font-bold text-[#3D2618] uppercase tracking-wider truncate">
                        Mục lục Sử tộc ({visibleChapters.length})
                      </span>
                    </div>
                    <span className="md:hidden inline-flex items-center gap-1 text-xs font-medium text-[#8C1D18] shrink-0">
                      <span>{mobileTocOpen ? 'Thu gọn' : 'Chọn chương'}</span>
                      {mobileTocOpen ? (
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {/* Current chapter summary pill on mobile when TOC is collapsed */}
                  {!mobileTocOpen && activeChapter && (
                    <p className="md:hidden text-xs text-[#5B4433] truncate pl-6">
                      Đang đọc: <strong className="text-[#3D2618]">{activeChapter.title}</strong>
                    </p>
                  )}

                  <div className={`${mobileTocOpen ? 'block' : 'hidden'} md:block space-y-1.5 pt-1`}>
                    {visibleChapters.length === 0 ? (
                      <p className="text-xs text-[#6D5442] py-4">
                        Không tìm thấy mục nào khớp từ khóa &ldquo;{search}&rdquo;.
                      </p>
                    ) : (
                      visibleChapters.map((ch) => {
                        const isSelected = activeChapter?.id === ch.id;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(ch.id);
                              setChapterPageIdx(0);
                              setConfirmDeleteId(null);
                              setMobileTocOpen(false);
                              articleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#FBF6EC] border-[#8C1D18]/65 shadow-2xs text-[#261810]'
                                : 'bg-[#F6EFE2]/65 border-[#D8C5A2]/70 hover:bg-[#FBF6EC] text-[#4E3929]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                              <span
                                className={`font-semibold uppercase tracking-wide ${
                                  isSelected ? 'text-[#8C1D18]' : 'text-[#8A6220]'
                                }`}
                              >
                                Chương {String(ch.order).padStart(2, '0')} ·{' '}
                                {ch.section ? formatSectionLabel(ch.section) : ch.period ?? ''}
                              </span>
                            </div>
                            <p
                              className={`font-serif text-[15px] mt-0.5 leading-snug ${
                                isSelected ? 'font-bold text-[#2A190F]' : 'font-semibold text-[#3D2618]'
                              }`}
                            >
                              {ch.title}
                            </p>
                          </button>
                        );
                      })
                    )}
                  </div>
                </nav>

                {/* Solemn Archival Book Page Canvas with Subtle Dong Son / Lotus / Crane Watermarks */}
                <article
                  ref={articleTopRef}
                  className="md:col-span-8 p-3.5 sm:p-6 lg:p-8 bg-[#F4EBDA]"
                >
                  <div className="relative rounded-xl border-2 border-[#C9B38C] bg-[#FBF6EC] p-1.5 sm:p-2 shadow-sm overflow-hidden">
                    {/* Inner Double-Hairline Traditional Book Frame */}
                    <div className="relative rounded-lg border border-[#DFCFAF] px-4 py-5 sm:px-8 sm:py-7 space-y-6 overflow-hidden">
                      {/* Static Subtle Watermarks (3%–5% opacity, zero animation) */}
                      <DongSonDrumWatermark className="w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] text-[#8A6220] opacity-[0.045] absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
                      <CraneCornerMotif className="w-24 h-12 text-[#8A6220] opacity-[0.12] absolute top-2 left-2 hidden sm:block" />
                      <CraneCornerMotif
                        flip
                        className="w-24 h-12 text-[#8A6220] opacity-[0.12] absolute top-2 right-2 hidden sm:block"
                      />

                      {/* Cover Scroll Illustration framed in antique bronze */}
                      <div className="relative rounded-lg overflow-hidden border border-[#C9B38C] aspect-16/7 bg-[#E8DBC2] shadow-2xs">
                        <img
                          src={activeCoverAndBody.coverUrl || CHRONICLE_IMG}
                          alt={
                            activeChapter
                              ? `Minh họa chương ${activeChapter.title}`
                              : 'Tư liệu gia phả cổ giấy dó và ấn triện dòng họ Đinh Xuân'
                          }
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover sepia-[0.12]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#2A190F]/35 via-transparent to-transparent pointer-events-none" />
                      </div>

                      {activeChapter && (
                        <div className="relative space-y-5 max-w-[68ch] mx-auto">
                          {/* Chapter Header Metadata & Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <VermilionSealMark
                                label={`Chương ${String(activeChapter.order).padStart(2, '0')}`}
                              />
                              <p className="text-xs font-medium text-[#7C5720]">
                                {[
                                  activeChapter.section
                                    ? formatSectionLabel(activeChapter.section)
                                    : null,
                                  activeChapter.period,
                                  activeChapter.updatedLabel,
                                  activePages.length > 1
                                    ? `Trang ${safePageIdx + 1}/${activePages.length}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleCopyZalo}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#C9B38C] bg-[#F6EFE2] text-xs font-medium text-[#3D2618] hover:bg-[#EFE4CE] cursor-pointer"
                              >
                                {copiedZalo ? (
                                  <Check className="w-3.5 h-3.5 text-[#8C1D18]" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5 text-[#8C1D18]" aria-hidden="true" />
                                )}
                                <span>{copiedZalo ? 'Đã sao chép Zalo' : 'Sao chép Zalo'}</span>
                              </button>

                              {canManage && onSaveChapter && (
                                <button
                                  type="button"
                                  onClick={() => openEditForm(activeChapter)}
                                  aria-label={`Sửa chương ${activeChapter.title}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#C9B38C] bg-[#F6EFE2] text-xs font-medium text-[#3D2618] hover:bg-[#EFE4CE] cursor-pointer"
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

                          {/* Solemn Chapter Title */}
                          <header className="text-center space-y-2.5 pt-1">
                            <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#2A190F] leading-snug tracking-tight">
                              {activeChapter.title}
                            </h3>
                            <AntiqueLotusDivider className="max-w-xs mx-auto" />
                          </header>

                          {activeChapter.summary && safePageIdx === 0 && (
                            <p className="text-sm italic text-[#5B4433] bg-[#F4EBDA]/80 border-y border-[#D8C5A2] px-4 py-3 text-center leading-relaxed">
                              {activeChapter.summary}
                            </p>
                          )}

                          {/* Book Page Prose Body */}
                          <div
                            className={`space-y-4 text-[#261810] ${proseFontClass} ${proseSize}`}
                          >
                            {renderChronicleBlocks(currentPageBlocks, safePageIdx === 0)}
                          </div>

                          <AntiqueLotusDivider className="pt-2" />

                          {/* Book-Page Pagination inside Chapter */}
                          {activePages.length > 1 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F4EBDA] px-3.5 py-2.5 rounded-lg border border-[#C9B38C]">
                              <button
                                type="button"
                                disabled={safePageIdx <= 0}
                                onClick={() => {
                                  setChapterPageIdx((p) => Math.max(0, p - 1));
                                  articleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#C9B38C] bg-[#FBF6EC] text-xs font-semibold text-[#3D2618] hover:bg-[#EFE4CE] disabled:opacity-40 cursor-pointer"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Trang trước</span>
                              </button>

                              <div className="flex items-center gap-1">
                                {activePages.map((_, pIdx) => (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    onClick={() => {
                                      setChapterPageIdx(pIdx);
                                      articleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                    }}
                                    className={`min-w-[30px] h-[30px] rounded-md text-xs font-mono font-semibold cursor-pointer ${
                                      pIdx === safePageIdx
                                        ? 'bg-[#8C1D18] text-[#FBF6EC]'
                                        : 'bg-[#FBF6EC] border border-[#C9B38C] text-[#3D2618] hover:bg-[#EFE4CE]'
                                    }`}
                                  >
                                    {pIdx + 1}
                                  </button>
                                ))}
                              </div>

                              <button
                                type="button"
                                disabled={safePageIdx >= activePages.length - 1}
                                onClick={() => {
                                  setChapterPageIdx((p) => Math.min(activePages.length - 1, p + 1));
                                  articleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#C9B38C] bg-[#FBF6EC] text-xs font-semibold text-[#3D2618] hover:bg-[#EFE4CE] disabled:opacity-40 cursor-pointer"
                              >
                                <span>Trang sau</span>
                                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}

                          {/* Previous / Next Chapter Navigation */}
                          {visibleChapters.length > 1 && (
                            <div className="pt-2 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                disabled={activeIndex <= 0}
                                onClick={() => {
                                  const prev = visibleChapters[activeIndex - 1];
                                  if (prev) {
                                    setSelectedId(prev.id);
                                    setChapterPageIdx(0);
                                    articleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C9B38C] bg-[#F6EFE2] text-xs font-semibold text-[#3D2618] hover:bg-[#EFE4CE] disabled:opacity-40 cursor-pointer"
                              >
                                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                                <span>Chương trước</span>
                              </button>
                              <span className="font-serif text-xs font-semibold text-[#7C5720] tabular-nums">
                                Chương {activeIndex + 1} / {visibleChapters.length}
                              </span>
                              <button
                                type="button"
                                disabled={activeIndex >= visibleChapters.length - 1}
                                onClick={() => {
                                  const next = visibleChapters[activeIndex + 1];
                                  if (next) {
                                    setSelectedId(next.id);
                                    setChapterPageIdx(0);
                                    articleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C9B38C] bg-[#F6EFE2] text-xs font-semibold text-[#3D2618] hover:bg-[#EFE4CE] disabled:opacity-40 cursor-pointer"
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
