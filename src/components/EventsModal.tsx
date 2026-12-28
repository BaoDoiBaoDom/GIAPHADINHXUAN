import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Layers,
  List,
  MapPin,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ClanEvent,
  EventCategory,
  EventRepeat,
  LineageInfo,
  Marriage,
  Member,
} from '../types/genealogy';
import { getActiveMembers } from '../utils/genealogy';
import {
  classifyAllMembersKinship,
  matchesKinshipScope,
  type TimelineKinshipScope,
} from '../utils/statsAnalytics';
import {
  applyBurialStandardization,
  buildBurialDirectory,
  buildBurialDirectoryZaloSummary,
  computeBurialStandardizeDryRun,
  formatLunarDateLabel,
  getBurialPlaceVariants,
  groupBurialsByCemetery,
  summarizeBurialDirectory,
} from '../utils/x4Tools';
import { sanitizeId, validateEventInput } from '../utils/validation';

export type EventsModalTab = 'yearly' | 'burial';

interface EventsModalProps {
  events: ClanEvent[];
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  initialTab?: EventsModalTab;
  isAdmin?: boolean;
  asPage?: boolean;
  onClose?: () => void;
  onSelectProfile: (memberId: string) => void;
  onSaveEvent: (event: ClanEvent) => Promise<void>;
  onDeleteEvent?: (eventId: string) => Promise<void>;
  onBatchUpdateMembers?: (updatedMembers: Member[], changedMembers: Member[]) => Promise<void>;
}

const CATEGORY_LABELS: Record<'ALL' | EventCategory, string> = {
  ALL: 'Tất cả',
  CLAN_MEMORIAL: 'Giỗ Dòng họ',
  MEMORIAL: 'Ngày giỗ',
  EVENT: 'Sự kiện',
  BIRTHDAY: 'Mừng thọ / Sinh nhật',
};

export const EventsModal: React.FC<EventsModalProps> = ({
  events,
  members,
  marriages = [],
  lineageMap = {},
  initialTab = 'yearly',
  isAdmin = false,
  asPage = false,
  onClose = () => {},
  onSelectProfile,
  onSaveEvent,
  onDeleteEvent,
  onBatchUpdateMembers,
}) => {
  const [activeTab, setActiveTab] = useState<EventsModalTab>(initialTab);
  const [kinshipScope, setKinshipScope] = useState<TimelineKinshipScope>('clan_family');

  // Tab 1: Yearly Memorials & Events state
  const [filter, setFilter] = useState<'ALL' | EventCategory>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('MEMORIAL');
  const [lunarDate, setLunarDate] = useState('');
  const [solarDate, setSolarDate] = useState('');
  const [isLunarLeap, setIsLunarLeap] = useState(false);
  const [repeat, setRepeat] = useState<EventRepeat>('HangNam');
  const [remindDaysBefore, setRemindDaysBefore] = useState('7');
  const [month, setMonth] = useState('3');
  const [day, setDay] = useState('15');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [relatedMemberId, setRelatedMemberId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);

  // Tab 2: Burial Directory & Maps state
  const [burialSearch, setBurialSearch] = useState('');
  const [burialPinFilter, setBurialPinFilter] = useState<'all' | 'pinned' | 'unpinned'>('all');
  const [burialView, setBurialView] = useState<'list' | 'grouped'>('list');
  const [zaloCopied, setZaloCopied] = useState(false);

  // Y2b Admin Dry-run Cemetery Standardization state
  const [showStandardize, setShowStandardize] = useState(false);
  const [selectedVariants, setSelectedVariants] = useState<string[]>([]);
  const [targetCemeteryName, setTargetCemeteryName] = useState('');
  const [attachSharedPin, setAttachSharedPin] = useState(false);
  const [sharedMapUrl, setSharedMapUrl] = useState('');
  const [confirmCommitStd, setConfirmCommitStd] = useState(false);
  const [standardizeBusy, setStandardizeBusy] = useState(false);
  const [standardizeStatus, setStandardizeStatus] = useState<string | null>(null);

  const activeMembers = useMemo(() => getActiveMembers(members), [members]);

  const kinshipMap = useMemo(
    () => classifyAllMembersKinship(activeMembers, marriages, lineageMap),
    [activeMembers, marriages, lineageMap]
  );

  const scopedMembers = useMemo(() => {
    if (kinshipScope === 'all_records') return activeMembers;
    return activeMembers.filter((m) => {
      const k = kinshipMap[m.id];
      return k ? matchesKinshipScope(k.role, kinshipScope) : true;
    });
  }, [activeMembers, kinshipMap, kinshipScope]);

  // Auto-surface clan memorials from ThanhVien where ToChucGioDongHo = true if not already in SuKien
  const mergedEvents = useMemo(() => {
    const existingRelatedIds = new Set(events.map((e) => e.relatedMemberId).filter(Boolean));
    const autoMemorials: ClanEvent[] = scopedMembers
      .filter(
        (m) =>
          !m.isLiving &&
          m.isClanMemorial &&
          m.lunarMemorialDate &&
          !existingRelatedIds.has(m.id)
      )
      .map((m) => {
        const match = m.lunarMemorialDate?.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})/);
        const kInfo = kinshipMap[m.id];
        return {
          id: `AUTO_GIO_${m.id}`,
          title: `Giỗ dòng họ: ${m.fullName} (${kInfo?.safeDoiLabel ?? lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`})`,
          category: 'CLAN_MEMORIAL',
          calendarType: 'lunar',
          lunarDate: m.lunarMemorialDate,
          isLunarLeap: Boolean(m.isLunarLeapDeath),
          repeat: 'HangNam',
          remindDaysBefore: 7,
          day: match ? Number(match[1]) : 1,
          month: match ? Number(match[2]) : 1,
          location: m.burialPlace,
          description: kInfo?.relationNote,
          relatedMemberId: m.id,
          visibility: 'public',
        };
      });
    const scopedCustomEvents = events.filter((ev) => {
      if (!ev.relatedMemberId || kinshipScope === 'all_records') return true;
      const k = kinshipMap[ev.relatedMemberId];
      return k ? matchesKinshipScope(k.role, kinshipScope) : true;
    });
    return [...scopedCustomEvents, ...autoMemorials];
  }, [events, scopedMembers, kinshipMap, kinshipScope, lineageMap]);

  const visibleEvents = useMemo(() => {
    return mergedEvents
      .filter((e) => filter === 'ALL' || e.category === filter)
      .sort((a, b) => a.month - b.month || a.day - b.day);
  }, [mergedEvents, filter]);

  // Burial directory computations (scoped by Nội tộc / Cháu ngoại / Thông gia / Toàn sổ)
  const allBurials = useMemo(
    () => buildBurialDirectory(scopedMembers, lineageMap),
    [scopedMembers, lineageMap]
  );
  const burialSummary = useMemo(() => summarizeBurialDirectory(allBurials), [allBurials]);

  const filteredBurials = useMemo(
    () =>
      buildBurialDirectory(scopedMembers, lineageMap, {
        search: burialSearch,
        pinFilter: burialPinFilter,
      }),
    [scopedMembers, lineageMap, burialSearch, burialPinFilter]
  );

  const cemeteryGroups = useMemo(
    () => groupBurialsByCemetery(filteredBurials),
    [filteredBurials]
  );

  const placeVariants = useMemo(
    () => getBurialPlaceVariants(activeMembers),
    [activeMembers]
  );

  const dryRun = useMemo(
    () =>
      computeBurialStandardizeDryRun(
        activeMembers,
        selectedVariants,
        targetCemeteryName,
        attachSharedPin,
        sharedMapUrl,
        lineageMap
      ),
    [
      activeMembers,
      selectedVariants,
      targetCemeteryName,
      attachSharedPin,
      sharedMapUrl,
      lineageMap,
    ]
  );

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate: ClanEvent = {
      id: sanitizeId(`SK_${Date.now().toString(36)}`),
      title: title.trim(),
      category,
      calendarType: lunarDate.trim() ? 'lunar' : 'solar',
      lunarDate: lunarDate.trim() || undefined,
      solarDate: solarDate.trim() || undefined,
      isLunarLeap,
      repeat,
      remindDaysBefore: Number(remindDaysBefore) || 7,
      month: Number(month),
      day: Number(day),
      location: location.trim() || undefined,
      description: description.trim() || undefined,
      relatedMemberId: relatedMemberId || undefined,
      visibility: 'public',
    };
    const check = validateEventInput(candidate);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSaveEvent(candidate);
      setTitle('');
      setLunarDate('');
      setSolarDate('');
      setIsLunarLeap(false);
      setLocation('');
      setDescription('');
      setRelatedMemberId('');
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyBurialsZalo = async () => {
    const text = buildBurialDirectoryZaloSummary(filteredBurials);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setZaloCopied(true);
        window.setTimeout(() => setZaloCopied(false), 2500);
      }
    } catch {
      setZaloCopied(false);
    }
  };

  const toggleVariantSelection = (placeName: string) => {
    setConfirmCommitStd(false);
    setSelectedVariants((prev) => {
      const next = prev.includes(placeName)
        ? prev.filter((p) => p !== placeName)
        : [...prev, placeName];
      if (!targetCemeteryName && next.length === 1) {
        setTargetCemeteryName(next[0]);
      }
      return next;
    });
  };

  const handleCommitStandardize = async () => {
    if (!onBatchUpdateMembers || dryRun.totalAffected === 0) return;
    setStandardizeBusy(true);
    try {
      const { updatedMembers, changedMembers } = applyBurialStandardization(members, dryRun);
      await onBatchUpdateMembers(updatedMembers, changedMembers);
      setStandardizeStatus(
        `Đã chuẩn hóa tên nghĩa trang cho ${changedMembers.length} hồ sơ (${dryRun.preservedPinsCount} tọa độ riêng được giữ nguyên).`
      );
      setSelectedVariants([]);
      setTargetCemeteryName('');
      setSharedMapUrl('');
      setAttachSharedPin(false);
      setConfirmCommitStd(false);
    } finally {
      setStandardizeBusy(false);
    }
  };

  return (
    <div
      className={
        asPage
          ? 'w-full'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 backdrop-blur-xs p-3 sm:p-6'
      }
      role={asPage ? undefined : 'dialog'}
      aria-modal={asPage ? undefined : true}
      aria-labelledby="events-modal-title"
    >
      <div
        className={
          asPage
            ? 'w-full flex flex-col rounded-2xl bg-white border border-[#E7E2D8] overflow-hidden'
            : 'w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#FAF8F4] border border-[#E7E2D8] shadow-2xl overflow-hidden'
        }
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 bg-white border-b border-[#EFECE4]">
          <div>
            <h2
              id="events-modal-title"
              className="font-serif text-xl sm:text-2xl font-semibold text-stone-900"
            >
              {activeTab === 'yearly'
                ? 'Lịch Giỗ & Sự kiện dòng họ'
                : 'Danh bạ Mộ phần & Chỉ đường Maps'}
            </h2>
            <p className="text-xs text-stone-500 tabular-nums mt-0.5">
              {activeTab === 'yearly'
                ? `${mergedEvents.length} mốc lễ giỗ & sự kiện hằng năm của dòng họ`
                : `${burialSummary.total} phần mộ · ${burialSummary.pinned} đã gắn vị trí bản đồ · ${burialSummary.cemeteryCount} nghĩa trang`}
            </p>
          </div>
          {!asPage && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ Lịch Giỗ và Mộ phần"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Top Modal Tab Switch: Lịch Giỗ vs Danh bạ Mộ phần & Maps */}
        <div
          role="tablist"
          aria-label="Chuyển giữa Lịch Giỗ và Danh bạ Mộ phần"
          className="px-5 sm:px-6 py-2.5 bg-white border-b border-[#E6E1D6] flex items-center gap-2 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'yearly'}
            onClick={() => setActiveTab('yearly')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'yearly'
                ? 'bg-emerald-900 text-white'
                : 'bg-[#EFECE4] text-stone-700 hover:bg-stone-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lịch Giỗ & Sự kiện ({mergedEvents.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'burial'}
            onClick={() => setActiveTab('burial')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'burial'
                ? 'bg-emerald-900 text-white'
                : 'bg-[#EFECE4] text-stone-700 hover:bg-stone-200'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Danh bạ Mộ phần & Maps ({burialSummary.total})</span>
          </button>
        </div>

        {/* ==================== TAB 1: LỊCH GIỖ & SỰ KIỆN ==================== */}
        {activeTab === 'yearly' && (
          <>
            <div className="px-5 sm:px-6 py-3 bg-white/80 border-b border-[#E6E1D6] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Lọc loại sự kiện"
                >
                  {(['ALL', 'CLAN_MEMORIAL', 'MEMORIAL', 'EVENT'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        filter === cat
                          ? 'bg-emerald-900 text-white'
                          : 'bg-[#EFECE4] text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAdd((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showAdd ? 'Ẩn biểu mẫu' : 'Thêm sự kiện'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Phạm vi dòng họ trong lịch giỗ">
                <span className="text-[11px] font-medium text-stone-500 mr-1">Phạm vi:</span>
                {(
                  [
                    { id: 'clan_family', label: 'Nội tộc & Dâu/Rể' },
                    { id: 'clan_plus_maternal', label: '+ Cháu ngoại' },
                    { id: 'clan_plus_close_ext', label: '+ Thông gia' },
                    { id: 'all_records', label: 'Toàn sổ' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setKinshipScope(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      kinshipScope === opt.id
                        ? 'bg-amber-900 text-white'
                        : 'bg-white border border-[#E7E2D8] text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {showAdd && (
                <form
                  onSubmit={handleSubmitEvent}
                  className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4"
                >
                  <h3 className="font-serif text-lg font-semibold text-stone-900">
                    Ghi nhận ngày giỗ hoặc sự kiện mới
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2 space-y-1">
                      <label htmlFor="ev-title" className="block text-xs font-medium text-stone-700">
                        Tên sự kiện / Ngày giỗ *
                      </label>
                      <input
                        id="ev-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Ví dụ: Giỗ Tổ đại gia đình Đinh Xuân..."
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                      {errors.title && <p className="text-xs text-red-700">{errors.title}</p>}
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="ev-category" className="block text-xs font-medium text-stone-700">
                        Phân loại
                      </label>
                      <select
                        id="ev-category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value as EventCategory)}
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                      >
                        <option value="CLAN_MEMORIAL">Giỗ Dòng họ</option>
                        <option value="MEMORIAL">Ngày giỗ gia đình</option>
                        <option value="EVENT">Sự kiện dòng họ</option>
                        <option value="BIRTHDAY">Mừng thọ / Sinh nhật</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="ev-lunar" className="block text-xs font-medium text-stone-700">
                        Ngày Âm lịch
                      </label>
                      <input
                        id="ev-lunar"
                        type="text"
                        value={lunarDate}
                        onChange={(e) => setLunarDate(e.target.value)}
                        placeholder="Ví dụ: 20/07 ÂL"
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label htmlFor="ev-day" className="block text-xs font-medium text-stone-700">
                          Ngày (1–31)
                        </label>
                        <input
                          id="ev-day"
                          type="number"
                          min={1}
                          max={31}
                          value={day}
                          onChange={(e) => setDay(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="ev-month" className="block text-xs font-medium text-stone-700">
                          Tháng (1–12)
                        </label>
                        <input
                          id="ev-month"
                          type="number"
                          min={1}
                          max={12}
                          value={month}
                          onChange={(e) => setMonth(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label htmlFor="ev-repeat" className="block text-xs font-medium text-stone-700">
                          Chu kỳ lặp lại
                        </label>
                        <select
                          id="ev-repeat"
                          value={repeat}
                          onChange={(e) => setRepeat(e.target.value as EventRepeat)}
                          className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                        >
                          <option value="HangNam">Hằng năm</option>
                          <option value="MotLan">Một lần</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="ev-remind" className="block text-xs font-medium text-stone-700">
                          Nhắc trước (ngày)
                        </label>
                        <input
                          id="ev-remind"
                          type="number"
                          min={0}
                          max={90}
                          value={remindDaysBefore}
                          onChange={(e) => setRemindDaysBefore(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-sm"
                        />
                      </div>
                    </div>

                    <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isLunarLeap}
                        onChange={(e) => setIsLunarLeap(e.target.checked)}
                        className="w-4 h-4 accent-emerald-900"
                      />
                      <span>Rơi vào tháng nhuận âm lịch</span>
                    </label>

                    <div className="space-y-1">
                      <label htmlFor="ev-member" className="block text-xs font-medium text-stone-700">
                        Gắn với thành viên (nếu có)
                      </label>
                      <select
                        id="ev-member"
                        value={relatedMemberId}
                        onChange={(e) => setRelatedMemberId(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                      >
                        <option value="">Không gắn cụ thể</option>
                        {activeMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {lineageMap[m.id]?.doiLabel ?? `Đời ${m.generation}`} · {m.fullName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="ev-loc" className="block text-xs font-medium text-stone-700">
                        Địa điểm tổ chức
                      </label>
                      <input
                        id="ev-loc"
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Nhà thờ họ Đinh Xuân..."
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D8D1C4] text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAdd(false)}
                      className="px-4 py-2 rounded-lg border border-[#D8D1C4] text-xs font-medium text-stone-700 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                    >
                      {saving ? 'Đang lưu...' : 'Lưu sự kiện'}
                    </button>
                  </div>
                </form>
              )}

              {visibleEvents.length === 0 ? (
                <p className="text-center text-sm text-stone-500 py-8">
                  Chưa có sự kiện nào trong mục này.
                </p>
              ) : (
                <div className="space-y-3">
                  {visibleEvents.map((ev) => {
                    const isAutoMemorial = ev.id.startsWith('AUTO_GIO_');
                    return (
                      <article
                        key={ev.id}
                        className="bg-white border border-[#E6E1D6] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-amber-900 tabular-nums">
                            {CATEGORY_LABELS[ev.category]} ·{' '}
                            {ev.lunarDate || `Ngày ${ev.day}/${ev.month}`}
                            {ev.isLunarLeap ? ' (Tháng nhuận)' : ''}
                            {ev.solarDate ? ` · Dương lịch ${ev.solarDate}` : ''}
                          </p>
                          <h3 className="font-serif text-lg font-semibold text-stone-900">
                            {ev.title}
                          </h3>
                          {ev.description && (
                            <p className="text-sm text-stone-600 leading-relaxed">
                              {ev.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-stone-500">
                            {ev.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>{ev.location}</span>
                              </span>
                            )}
                            {ev.remindDaysBefore !== undefined && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  Nhắc trước {ev.remindDaysBefore} ngày ·{' '}
                                  {ev.repeat === 'MotLan' ? 'Một lần' : 'Hằng năm'}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap sm:flex-col items-end gap-2 shrink-0">
                          {ev.relatedMemberId && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectProfile(ev.relatedMemberId!);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-900 hover:underline whitespace-nowrap py-1 cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Xem hồ sơ →</span>
                            </button>
                          )}

                          {isAdmin && onDeleteEvent && !isAutoMemorial && (
                            confirmDeleteEventId === ev.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteEvent(ev.id);
                                    setConfirmDeleteEventId(null);
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-red-700 text-white text-xs font-medium cursor-pointer"
                                >
                                  Xác nhận xóa
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEventId(null)}
                                  className="px-2 py-1 rounded-md border border-[#D8D1C4] text-xs text-stone-600 cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEventId(ev.id)}
                                className="inline-flex items-center gap-1 text-xs text-stone-400 hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Xóa</span>
                              </button>
                            )
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* ==================== TAB 2: DANH BẠ MỘ PHẦN & MAPS ==================== */}
        {activeTab === 'burial' && (
          <>
            {/* Controls Bar */}
            <div className="px-5 sm:px-6 py-3 bg-white/85 border-b border-[#E6E1D6] space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1 max-w-md">
                  <label htmlFor="burial-search" className="sr-only">
                    Tìm theo tên tiền nhân hoặc tên nghĩa trang
                  </label>
                  <Search
                    className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="burial-search"
                    type="text"
                    value={burialSearch}
                    onChange={(e) => setBurialSearch(e.target.value)}
                    placeholder="Tìm tiền nhân, nghĩa trang, ngày giỗ..."
                    className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-sm text-stone-900 focus:outline-none focus:border-emerald-800"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* List vs Grouped Cemetery Switch */}
                  <div
                    role="group"
                    aria-label="Chế độ xem danh bạ mộ phần"
                    className="inline-flex items-center rounded-lg border border-[#D8D1C4] bg-[#F5F2EB] p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setBurialView('list')}
                      aria-pressed={burialView === 'list'}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                        burialView === 'list'
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-700 hover:text-stone-950'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Danh sách</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBurialView('grouped')}
                      aria-pressed={burialView === 'grouped'}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                        burialView === 'grouped'
                          ? 'bg-emerald-900 text-white'
                          : 'text-stone-700 hover:text-stone-950'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Gom Nghĩa trang</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyBurialsZalo}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                  >
                    {zaloCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-800" />
                        <span className="text-emerald-900">Đã chép Zalo</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Sao chép Zalo</span>
                      </>
                    )}
                  </button>

                  {onBatchUpdateMembers && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowStandardize((s) => !s);
                        setStandardizeStatus(null);
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                        showStandardize
                          ? 'bg-amber-900 text-white border-amber-950'
                          : 'bg-white border-[#D8D1C4] text-stone-800 hover:bg-stone-50'
                      }`}
                    >
                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chuẩn hóa Nghĩa trang</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Pin & Kinship Scope Filter Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc trạng thái tọa độ GPS">
                  {(
                    [
                      { id: 'all', label: `Tất cả (${burialSummary.total})` },
                      { id: 'pinned', label: `Đã gắn GPS/Maps (${burialSummary.pinned})` },
                      { id: 'unpinned', label: `Chưa gắn tọa độ (${burialSummary.unpinned})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBurialPinFilter(opt.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        burialPinFilter === opt.id
                          ? 'bg-emerald-900 text-white'
                          : 'bg-[#EFECE4] text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Phạm vi dòng họ trong danh bạ mộ phần">
                  {(
                    [
                      { id: 'clan_family', label: 'Nội tộc & Dâu/Rể' },
                      { id: 'clan_plus_maternal', label: '+ Cháu ngoại' },
                      { id: 'clan_plus_close_ext', label: '+ Thông gia' },
                      { id: 'all_records', label: 'Toàn sổ' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setKinshipScope(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        kinshipScope === opt.id
                          ? 'bg-amber-900 text-white'
                          : 'bg-white border border-[#E7E2D8] text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Burial Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {standardizeStatus && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-900/25 bg-emerald-50/70 px-4 py-3 text-xs sm:text-sm text-emerald-950 font-medium"
                >
                  {standardizeStatus}
                </div>
              )}

              {/* Y2b Cemetery Name Standardization (Dry-Run -> Confirm) */}
              {showStandardize && (
                <section className="bg-white border border-amber-900/30 rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3 border-b border-[#EFECE4] pb-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-stone-900">
                        Chuẩn hóa & Gộp trùng tên Nghĩa trang
                      </h3>
                      <p className="text-xs text-stone-600 mt-0.5">
                        Gộp các cách ghi khác nhau (VD: &ldquo;NT Xuân Hòa&rdquo;, &ldquo;Nghĩa trang xã Xuân
                        Hòa&rdquo;) về 1 tên chuẩn. <strong>Tuyệt đối giữ nguyên</strong> tọa độ GPS/link Maps
                        riêng của từng phần mộ.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowStandardize(false)}
                      aria-label="Đóng công cụ chuẩn hóa nghĩa trang"
                      className="p-1.5 rounded-lg text-stone-400 hover:bg-stone-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {placeVariants.length === 0 ? (
                    <p className="text-xs text-stone-500">Chưa có tên nghĩa trang nào trong dữ liệu.</p>
                  ) : (
                    <>
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-stone-700">
                          1. Chọn các biến thể tên nghĩa trang muốn gộp ({selectedVariants.length} đã chọn):
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                          {placeVariants.map((v) => {
                            const checked = selectedVariants.includes(v.placeName);
                            return (
                              <label
                                key={v.placeName}
                                className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-emerald-50/60 border-emerald-800/40 text-stone-900'
                                    : 'bg-[#FAF8F4] border-[#E6E1D6] text-stone-700 hover:bg-white'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleVariantSelection(v.placeName)}
                                  className="mt-0.5 accent-emerald-900"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="font-medium truncate">{v.placeName}</p>
                                  <p className="text-[11px] text-stone-500 tabular-nums">
                                    {v.count} phần mộ · {v.pinnedCount} có GPS riêng
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="std-target-name"
                            className="block text-xs font-semibold text-stone-700"
                          >
                            2. Tên Nghĩa trang chuẩn mới *
                          </label>
                          <input
                            id="std-target-name"
                            type="text"
                            value={targetCemeteryName}
                            onChange={(e) => {
                              setTargetCemeteryName(e.target.value);
                              setConfirmCommitStd(false);
                            }}
                            placeholder="VD: Nghĩa trang xã Xuân Hòa, Nam Đàn"
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-sm"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={attachSharedPin}
                              onChange={(e) => {
                                setAttachSharedPin(e.target.checked);
                                setConfirmCommitStd(false);
                              }}
                              className="accent-emerald-900"
                            />
                            <span>Gắn link Maps chung cho mộ CHƯA có tọa độ</span>
                          </label>
                          <input
                            type="text"
                            disabled={!attachSharedPin}
                            value={sharedMapUrl}
                            onChange={(e) => {
                              setSharedMapUrl(e.target.value);
                              setConfirmCommitStd(false);
                            }}
                            placeholder="https://maps.app.goo.gl/... hoặc 18.7123, 105.5123"
                            className="w-full min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-xs font-mono disabled:bg-stone-100"
                          />
                        </div>
                      </div>

                      {/* Dry-Run Preview */}
                      {dryRun.totalAffected > 0 && (
                        <div className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-stone-900">
                              Xem trước Dry-run: {dryRun.totalAffected} hồ sơ sẽ cập nhật
                            </span>
                            <span className="text-stone-600 tabular-nums">
                              Giữ nguyên {dryRun.preservedPinsCount} tọa độ riêng · Gắn mới{' '}
                              {dryRun.attachedSharedPinsCount} link chung
                            </span>
                          </div>
                          <div className="max-h-40 overflow-y-auto divide-y divide-[#E6E1D6] text-xs">
                            {dryRun.rows.map((r) => (
                              <div key={r.memberId} className="py-2 space-y-0.5">
                                <p className="font-semibold text-stone-900">
                                  {r.memberName}{' '}
                                  <span className="font-normal text-stone-500">({r.doiLabel})</span>
                                </p>
                                <p className="text-stone-500 line-through truncate">{r.oldValue}</p>
                                <p className="text-emerald-900 font-medium truncate">
                                  → {r.newValue}
                                </p>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E6E1D6]">
                            {!confirmCommitStd ? (
                              <button
                                type="button"
                                onClick={() => setConfirmCommitStd(true)}
                                className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                              >
                                Áp dụng chuẩn hóa ({dryRun.totalAffected} hồ sơ)
                              </button>
                            ) : (
                              <>
                                <span className="text-xs text-amber-900 font-medium mr-1">
                                  Xác nhận ghi {dryRun.totalAffected} hồ sơ?
                                </span>
                                <button
                                  type="button"
                                  disabled={standardizeBusy}
                                  onClick={handleCommitStandardize}
                                  className="px-4 py-2 rounded-lg bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
                                >
                                  {standardizeBusy ? 'Đang cập nhật...' : 'Xác nhận ngay'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCommitStd(false)}
                                  className="px-3 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-700 cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {/* Empty state */}
              {filteredBurials.length === 0 ? (
                <p className="text-center text-sm text-stone-500 py-8">
                  Không tìm thấy phần mộ nào khớp bộ lọc hiện tại.
                </p>
              ) : burialView === 'list' ? (
                /* View 1: Flat List */
                <div className="space-y-3">
                  {filteredBurials.map((item) => {
                    const doi = item.lineage?.doiLabel ?? `Đời ${item.member.generation}`;
                    return (
                      <article
                        key={item.member.id}
                        className="bg-white border border-[#E6E1D6] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 tabular-nums">
                            <span className="font-medium text-emerald-900">{doi}</span>
                            {item.member.lunarMemorialDate && (
                              <span>
                                · Giỗ{' '}
                                {formatLunarDateLabel(
                                  item.member.lunarMemorialDate,
                                  Boolean(item.member.isLunarLeapDeath)
                                )}
                              </span>
                            )}
                            {item.member.isClanMemorial && (
                              <span className="text-amber-900 font-medium">· Giỗ chung họ</span>
                            )}
                          </div>
                          <h3 className="font-serif text-base sm:text-lg font-semibold text-stone-900">
                            {item.member.fullName}
                          </h3>
                          <p className="text-xs sm:text-sm text-stone-700 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-amber-900 shrink-0" />
                              <span>{item.burial.placeName}</span>
                            </span>
                            {item.burial.hasDirectPin && (
                              <span className="text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-900/20 rounded px-1.5 py-0.5">
                                Đã gắn GPS
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.burial.mapsUrl && (
                            <a
                              href={item.burial.mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 whitespace-nowrap"
                            >
                              <span>Chỉ đường Maps</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onSelectProfile(item.member.id);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                          >
                            Hồ sơ →
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                /* View 2: Grouped by Normalized Cemetery */
                <div className="space-y-4">
                  {cemeteryGroups.map((group) => (
                    <section
                      key={group.groupKey}
                      className="bg-white border border-[#E6E1D6] rounded-xl overflow-hidden"
                    >
                      <div className="px-4 py-3.5 bg-[#FAF8F4] border-b border-[#E6E1D6] flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-serif text-base sm:text-lg font-semibold text-stone-900">
                            {group.displayName}
                          </h3>
                          <p className="text-xs text-stone-500 tabular-nums mt-0.5">
                            {group.items.length} phần mộ · {group.pinnedCount} có tọa độ riêng
                            {group.variants.length > 1
                              ? ` · Gồm ${group.variants.length} cách viết (${group.variants.join('; ')})`
                              : ''}
                          </p>
                        </div>
                        <a
                          href={group.sharedMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mở Nghĩa trang trên Maps</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                      <ul className="divide-y divide-[#F0ECE3]">
                        {group.items.map((item) => (
                          <li
                            key={item.member.id}
                            className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                          >
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectProfile(item.member.id);
                                  onClose();
                                }}
                                className="font-medium text-stone-900 hover:text-emerald-900 hover:underline cursor-pointer"
                              >
                                {item.member.fullName}
                              </button>
                              <span className="text-xs text-stone-500 ml-2 tabular-nums">
                                {item.lineage?.doiLabel ?? `Đời ${item.member.generation}`}
                                {item.member.lunarMemorialDate
                                  ? ` · Giỗ ${formatLunarDateLabel(
                                      item.member.lunarMemorialDate,
                                      Boolean(item.member.isLunarLeapDeath)
                                    )}`
                                  : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {item.burial.hasDirectPin && (
                                <a
                                  href={item.burial.mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-medium text-emerald-900 hover:underline inline-flex items-center gap-1"
                                >
                                  <span>GPS riêng</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
