import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowRight,
  GitMerge,
  History,
  Image as ImageIcon,
  RotateCcw,
  Search,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type {
  Album,
  AuditLogEntry,
  AuditTable,
  ClanEvent,
  Marriage,
  MediaItem,
  Member,
  TagAssignment,
} from '../types/genealogy';
import {
  diffMemberSnapshots,
  findDuplicateMemberCandidates,
  formatAuditActionLabel,
  getTrashEntries,
  planMemberMerge,
  planMemberRollback,
  type MergePlanResult,
} from '../utils/phase4Tools';

interface AdminTrashAuditPanelProps {
  allMembers: Member[];
  allMedia: MediaItem[];
  marriages: Marriage[];
  tagAssignments: TagAssignment[];
  albums: Album[];
  events: ClanEvent[];
  auditLogs: AuditLogEntry[];
  retentionDays: number;
  isAdmin: boolean;
  canManage?: boolean;
  onRestoreMember: (memberId: string) => Promise<void>;
  onPurgeMember: (memberId: string) => Promise<void>;
  onRestoreMedia: (mediaId: string) => Promise<void>;
  onPurgeMedia: (mediaId: string) => Promise<void>;
  onRollbackMember: (entry: AuditLogEntry, force?: boolean) => Promise<{ ok: boolean; conflict?: boolean; message: string }>;
  onExecuteMerge: (plan: MergePlanResult) => Promise<void>;
  onNotify: (message: string) => void;
}

type SubView = 'trash' | 'audit' | 'merge';

function formatTimestamp(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminTrashAuditPanel: React.FC<AdminTrashAuditPanelProps> = ({
  allMembers,
  allMedia,
  marriages,
  tagAssignments,
  albums,
  events,
  auditLogs,
  retentionDays,
  isAdmin,
  canManage = isAdmin,
  onRestoreMember,
  onPurgeMember,
  onRestoreMedia,
  onPurgeMedia,
  onRollbackMember,
  onExecuteMerge,
  onNotify,
}) => {
  const [subView, setSubView] = useState<SubView>('trash');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmPurgeKey, setConfirmPurgeKey] = useState<string | null>(null);

  // Audit filter & rollback state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditTableFilter, setAuditTableFilter] = useState<AuditTable | 'ALL'>('ALL');
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);
  const [conflictAuditId, setConflictAuditId] = useState<string | null>(null);
  const [conflictReason, setConflictReason] = useState<string | null>(null);

  // Duplicate merge state
  const [primaryId, setPrimaryId] = useState('');
  const [duplicateId, setDuplicateId] = useState('');
  const [confirmMerge, setConfirmMerge] = useState(false);

  const activeMembers = useMemo(
    () =>
      allMembers
        .filter((m) => !m.isDeleted)
        .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi')),
    [allMembers]
  );

  const trash = useMemo(
    () => getTrashEntries(allMembers, allMedia, retentionDays),
    [allMembers, allMedia, retentionDays]
  );

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (auditTableFilter !== 'ALL' && entry.table !== auditTableFilter) return false;
      if (!q) return true;
      return (
        entry.targetId.toLowerCase().includes(q) ||
        (entry.targetLabel ?? '').toLowerCase().includes(q) ||
        entry.actorEmail.toLowerCase().includes(q) ||
        (entry.note ?? '').toLowerCase().includes(q) ||
        formatAuditActionLabel(entry.action).toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditTableFilter]);

  const duplicateCandidates = useMemo(
    () => findDuplicateMemberCandidates(allMembers),
    [allMembers]
  );

  const mergePlan = useMemo(() => {
    if (!primaryId || !duplicateId) return null;
    return planMemberMerge({
      primaryId,
      duplicateId,
      members: allMembers,
      marriages,
      tagAssignments,
      media: allMedia,
      events,
      albums,
    });
  }, [primaryId, duplicateId, allMembers, marriages, tagAssignments, allMedia, events, albums]);

  const handleTriggerRollback = async (entry: AuditLogEntry, force = false) => {
    setBusyId(entry.id);
    try {
      const preview = planMemberRollback(entry, allMembers, { force });
      if (!preview.ok && preview.conflict && !force) {
        setConflictAuditId(entry.id);
        setConflictReason(preview.reason ?? 'Phát hiện xung đột phiên bản.');
        return;
      }
      const res = await onRollbackMember(entry, force);
      if (!res.ok && res.conflict) {
        setConflictAuditId(entry.id);
        setConflictReason(res.message);
      } else {
        setConflictAuditId(null);
        setConflictReason(null);
        onNotify(res.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmMerge = async () => {
    if (!mergePlan || !mergePlan.ok) return;
    setBusyId('merge');
    try {
      await onExecuteMerge(mergePlan);
      onNotify(
        `Đã gộp hồ sơ thành công vào ${mergePlan.mergedPrimary?.fullName ?? primaryId}. Hồ sơ trùng đã được chuyển vào Thùng rác ${retentionDays} ngày.`
      );
      setPrimaryId('');
      setDuplicateId('');
      setConfirmMerge(false);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-white border border-[#E6E1D6] rounded-xl p-2">
        <button
          type="button"
          onClick={() => setSubView('trash')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            subView === 'trash'
              ? 'bg-emerald-900 text-white'
              : 'text-stone-700 hover:bg-[#FAF8F4]'
          }`}
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Thùng rác {retentionDays} ngày</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
              subView === 'trash'
                ? 'bg-emerald-800 text-emerald-100'
                : 'bg-[#EFECE4] text-stone-700'
            }`}
          >
            {trash.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('audit')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            subView === 'audit'
              ? 'bg-emerald-900 text-white'
              : 'text-stone-700 hover:bg-[#FAF8F4]'
          }`}
        >
          <History className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Nhật ký & Rollback (NhatKy)</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
              subView === 'audit'
                ? 'bg-emerald-800 text-emerald-100'
                : 'bg-[#EFECE4] text-stone-700'
            }`}
          >
            {auditLogs.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('merge')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            subView === 'merge'
              ? 'bg-emerald-900 text-white'
              : 'text-stone-700 hover:bg-[#FAF8F4]'
          }`}
        >
          <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Quét & Gộp hồ sơ trùng</span>
          {duplicateCandidates.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                subView === 'merge'
                  ? 'bg-amber-700 text-white'
                  : 'bg-amber-100 text-amber-950'
              }`}
            >
              {duplicateCandidates.length}
            </span>
          )}
        </button>
      </div>

      {/* SUBVIEW 1: 30-DAY TRASH */}
      {subView === 'trash' && (
        <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
          <div className="space-y-1">
            <h3 className="font-serif text-lg font-semibold text-stone-900">
              Thùng rác an toàn ({trash.retentionDays} ngày)
            </h3>
            <p className="text-xs text-stone-600">
              Hồ sơ thành viên và ảnh/video khi xóa sẽ được chuyển tạm vào đây thay vì xóa ngay lập tức. Bạn có thể khôi phục bất cứ lúc nào hoặc xóa vĩnh viễn.
            </p>
          </div>

          {trash.total === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D8D1C4] bg-[#FAF8F4] px-5 py-8 text-center space-y-1">
              <p className="text-sm font-medium text-stone-800">Thùng rác hiện đang trống</p>
              <p className="text-xs text-stone-500">
                Mọi hồ sơ thành viên và tư liệu ảnh/video đang hoạt động bình thường.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {trash.members.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hồ sơ thành viên đã xóa mềm ({trash.members.length})</span>
                  </h4>
                  <ul className="divide-y divide-[#EFECE4] border border-[#E6E1D6] rounded-xl overflow-hidden">
                    {trash.members.map((entry) => {
                      const purgeKey = `m:${entry.item.id}`;
                      return (
                        <li
                          key={entry.item.id}
                          className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-stone-900">
                              {entry.item.fullName}{' '}
                              <span className="font-mono text-xs font-normal text-stone-500">
                                ({entry.item.id})
                              </span>
                            </p>
                            <p className="text-xs text-stone-600 mt-0.5">
                              Đời {entry.item.generation} · {entry.item.branch} · Xóa bởi{' '}
                              {entry.deletedBy}
                              {entry.deletedAt ? ` lúc ${formatTimestamp(entry.deletedAt)}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-mono tabular-nums ${
                                entry.isExpired
                                  ? 'bg-red-50 text-red-800 border border-red-200'
                                  : 'bg-amber-50 text-amber-950 border border-amber-900/20'
                              }`}
                            >
                              {entry.isExpired
                                ? 'Đã hết hạn'
                                : `Còn ${entry.daysRemaining} ngày`}
                            </span>

                            {canManage && (
                              <button
                                type="button"
                                disabled={busyId === entry.item.id}
                                onClick={async () => {
                                  setBusyId(entry.item.id);
                                  try {
                                    await onRestoreMember(entry.item.id);
                                    onNotify(`Đã khôi phục hồ sơ ${entry.item.fullName}.`);
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                              >
                                <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Khôi phục</span>
                              </button>
                            )}

                            {isAdmin ? (
                              confirmPurgeKey === purgeKey ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busyId === entry.item.id}
                                    onClick={async () => {
                                      setBusyId(entry.item.id);
                                      try {
                                        await onPurgeMember(entry.item.id);
                                        setConfirmPurgeKey(null);
                                        onNotify(`Đã xóa vĩnh viễn hồ sơ ${entry.item.fullName}.`);
                                      } finally {
                                        setBusyId(null);
                                      }
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-red-700 text-white text-xs font-medium hover:bg-red-800 cursor-pointer"
                                  >
                                    Xóa hẳn
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmPurgeKey(null)}
                                    className="px-2 py-1.5 rounded-lg border border-[#D8D1C4] text-xs text-stone-700 cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmPurgeKey(purgeKey)}
                                  className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer"
                                >
                                  Xóa vĩnh viễn
                                </button>
                              )
                            ) : (
                              <span className="px-2 py-1 rounded text-[11px] bg-stone-100 text-stone-500 border border-stone-200">
                                Chỉ Admin xóa hẳn
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {trash.media.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ảnh & Video đã xóa mềm ({trash.media.length})</span>
                  </h4>
                  <ul className="divide-y divide-[#EFECE4] border border-[#E6E1D6] rounded-xl overflow-hidden">
                    {trash.media.map((entry) => {
                      const purgeKey = `media:${entry.item.id}`;
                      return (
                        <li
                          key={entry.item.id}
                          className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-stone-900">
                              {entry.item.title || entry.item.id}{' '}
                              <span className="font-mono text-xs font-normal text-stone-500">
                                ({entry.item.mediaType === 'video' ? 'Video' : 'Ảnh'})
                              </span>
                            </p>
                            <p className="text-xs text-stone-600 mt-0.5">
                              Xóa bởi {entry.deletedBy}
                              {entry.deletedAt ? ` lúc ${formatTimestamp(entry.deletedAt)}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[11px] font-mono tabular-nums bg-amber-50 text-amber-950 border border-amber-900/20">
                              {entry.isExpired
                                ? 'Đã hết hạn'
                                : `Còn ${entry.daysRemaining} ngày`}
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                disabled={busyId === entry.item.id}
                                onClick={async () => {
                                  setBusyId(entry.item.id);
                                  try {
                                    await onRestoreMedia(entry.item.id);
                                    onNotify(`Đã khôi phục tư liệu "${entry.item.title}".`);
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                              >
                                <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Khôi phục</span>
                              </button>
                            )}

                            {isAdmin ? (
                              confirmPurgeKey === purgeKey ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      setBusyId(entry.item.id);
                                      try {
                                        await onPurgeMedia(entry.item.id);
                                        setConfirmPurgeKey(null);
                                        onNotify(`Đã xóa vĩnh viễn tư liệu "${entry.item.title}".`);
                                      } finally {
                                        setBusyId(null);
                                      }
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-red-700 text-white text-xs font-medium cursor-pointer"
                                  >
                                    Xóa hẳn
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmPurgeKey(null)}
                                    className="px-2 py-1.5 rounded-lg border border-[#D8D1C4] text-xs text-stone-700 cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmPurgeKey(purgeKey)}
                                  className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer"
                                >
                                  Xóa vĩnh viễn
                                </button>
                              )
                            ) : (
                              <span className="px-2 py-1 rounded text-[11px] bg-stone-100 text-stone-500 border border-stone-200">
                                Chỉ Admin xóa hẳn
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* SUBVIEW 2: AUDIT LOG & ROLLBACK */}
      {subView === 'audit' && (
        <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="font-serif text-lg font-semibold text-stone-900">
                Nhật ký Kiểm toán & Hoàn tác Phiên bản (NhatKy v4.2)
              </h3>
              <p className="text-xs text-stone-600">
                Ghi nhận tự động mọi thao tác thêm, sửa, xóa mềm, gộp hồ sơ, chuẩn hóa mộ phần và nhập dữ liệu. Hỗ trợ đối chiếu Trước/Sau và Hoàn tác (Rollback) có kiểm tra xung đột Phiên bản.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Tìm theo mã hồ sơ, tên thành viên, thao tác..."
                aria-label="Tìm kiếm nhật ký kiểm toán"
                className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-[#D8D1C4] text-xs bg-white"
              />
            </div>

            <select
              value={auditTableFilter}
              onChange={(e) => setAuditTableFilter(e.target.value as AuditTable | 'ALL')}
              aria-label="Lọc theo bảng dữ liệu"
              className="min-h-[38px] px-3 rounded-lg border border-[#D8D1C4] text-xs bg-white"
            >
              <option value="ALL">Tất cả bảng</option>
              <option value="ThanhVien">ThanhVien</option>
              <option value="KhoAnh">KhoAnh</option>
              <option value="HonNhan">HonNhan</option>
              <option value="HeThong">HeThong</option>
            </select>
          </div>

          {filteredAuditLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D8D1C4] bg-[#FAF8F4] px-5 py-8 text-center space-y-1">
              <p className="text-sm font-medium text-stone-800">
                Chưa có bản ghi nhật ký nào phù hợp
              </p>
              <p className="text-xs text-stone-500">
                Mọi thao tác sửa hồ sơ, chuyển thùng rác, gộp trùng hoặc nạp dữ liệu từ lúc này sẽ được lưu vết đầy đủ tại đây.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#EFECE4] border border-[#E6E1D6] rounded-xl overflow-hidden">
              {filteredAuditLogs.slice(0, 60).map((entry) => {
                const diffs =
                  entry.table === 'ThanhVien'
                    ? diffMemberSnapshots(entry.oldValueJson, entry.newValueJson)
                    : [];
                const isExpanded = expandedAuditId === entry.id;
                const canRollback = entry.table === 'ThanhVien' && Boolean(entry.oldValueJson);
                const isConflict = conflictAuditId === entry.id;

                return (
                  <li key={entry.id} className="p-3.5 space-y-2.5 bg-white">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EFECE4] text-stone-800">
                            {formatAuditActionLabel(entry.action)}
                          </span>
                          <span className="font-mono text-[11px] text-emerald-900">
                            {entry.table} · {entry.targetId}
                          </span>
                          {entry.targetLabel && (
                            <span className="text-xs font-semibold text-stone-900">
                              {entry.targetLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500">
                          {formatTimestamp(entry.timestamp)} · {entry.actorEmail}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {diffs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedAuditId(isExpanded ? null : entry.id)}
                            className="px-2.5 py-1 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                          >
                            {isExpanded ? 'Ẩn thay đổi' : `Xem ${diffs.length} thay đổi`}
                          </button>
                        )}
                        {canManage && canRollback && (
                          <button
                            type="button"
                            disabled={busyId === entry.id}
                            onClick={() => handleTriggerRollback(entry, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-900 text-white text-xs font-medium hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Hoàn tác</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isConflict && conflictReason && (
                      <div className="rounded-lg border border-amber-900/30 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                          <span>{conflictReason}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTriggerRollback(entry, true)}
                            className="px-3 py-1 rounded-md bg-amber-900 text-white font-medium cursor-pointer"
                          >
                            Ghi đè & Hoàn tác
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConflictAuditId(null);
                              setConflictReason(null);
                            }}
                            className="px-2.5 py-1 rounded-md border border-amber-900/30 text-amber-950 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    )}

                    {isExpanded && diffs.length > 0 && (
                      <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3 overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead>
                            <tr className="text-stone-500 border-b border-[#E6E1D6]">
                              <th className="py-1 pr-3 font-medium">Trường thông tin</th>
                              <th className="py-1 pr-3 font-medium">Giá trị cũ</th>
                              <th className="py-1 font-medium">Giá trị mới</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EFECE4]">
                            {diffs.map((d) => (
                              <tr key={d.field}>
                                <td className="py-1.5 pr-3 font-medium text-stone-800 whitespace-nowrap">
                                  {d.label}
                                </td>
                                <td className="py-1.5 pr-3 text-stone-500 line-through">
                                  {d.before}
                                </td>
                                <td className="py-1.5 text-emerald-900 font-medium">{d.after}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* SUBVIEW 3: DUPLICATE SCANNER & ATOMIC MERGE */}
      {subView === 'merge' && (
        <div className="space-y-4">
          {/* Auto-detected candidates */}
          <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-3">
            <div className="space-y-0.5">
              <h3 className="font-serif text-lg font-semibold text-stone-900">
                Quét tự động Hồ sơ nghi trùng lặp ({duplicateCandidates.length})
              </h3>
              <p className="text-xs text-stone-600">
                Hệ thống đối chiếu Họ tên, Giới tính, Năm sinh, Cha/Mẹ và Chi nhánh để phát hiện các cặp hồ sơ có khả năng bị nhập trùng.
              </p>
            </div>

            {duplicateCandidates.length === 0 ? (
              <p className="text-xs text-emerald-900 bg-emerald-50/70 border border-emerald-900/20 rounded-lg px-3.5 py-2.5">
                Tuyệt vời: Không phát hiện cặp hồ sơ nào bị trùng lặp rõ rệt trong toàn bộ gia phả hiện tại. Bạn vẫn có thể chọn thủ công 2 hồ sơ bên dưới nếu cần gộp.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE4] border border-[#E6E1D6] rounded-xl overflow-hidden">
                {duplicateCandidates.map((cand) => (
                  <li
                    key={`${cand.primary.id}-${cand.duplicate.id}`}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-stone-900">
                        {cand.primary.fullName}{' '}
                        <span className="font-mono text-xs text-stone-500">({cand.primary.id})</span>{' '}
                        <ArrowRight className="w-3.5 h-3.5 inline mx-1 text-stone-400" />{' '}
                        {cand.duplicate.fullName}{' '}
                        <span className="font-mono text-xs text-stone-500">
                          ({cand.duplicate.id})
                        </span>
                      </p>
                      <p className="text-xs text-stone-600">
                        Độ khớp {cand.score} điểm · {cand.reasons.join(' · ')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPrimaryId(cand.primary.id);
                        setDuplicateId(cand.duplicate.id);
                        setConfirmMerge(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                    >
                      Chọn cặp này
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Manual merge picker & atomic preview */}
          <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
            <div className="space-y-0.5">
              <h3 className="font-serif text-lg font-semibold text-stone-900">
                Gộp 2 Hồ sơ thành viên (Kế thừa mergeDuplicateMembers)
              </h3>
              <p className="text-xs text-stone-600">
                Tự động điền bổ sung các trường còn trống sang Hồ sơ chính, chuyển toàn bộ con cái, hôn nhân, thẻ, ảnh và sự kiện liên quan, sau đó chuyển hồ sơ trùng vào Thùng rác 30 ngày.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="merge-primary" className="block text-xs font-medium text-emerald-950">
                  1. Hồ sơ GIỮ LẠI (Chính)
                </label>
                <select
                  id="merge-primary"
                  value={primaryId}
                  onChange={(e) => {
                    setPrimaryId(e.target.value);
                    setConfirmMerge(false);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                >
                  <option value="">-- Chọn hồ sơ giữ lại --</option>
                  {activeMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      Đời {m.generation} · {m.fullName} ({m.id}
                      {m.birthYear ? `, ${m.birthYear}` : ''})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="merge-duplicate" className="block text-xs font-medium text-amber-950">
                  2. Hồ sơ BỊ GỘP (Sẽ chuyển Thùng rác)
                </label>
                <select
                  id="merge-duplicate"
                  value={duplicateId}
                  onChange={(e) => {
                    setDuplicateId(e.target.value);
                    setConfirmMerge(false);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-sm bg-white"
                >
                  <option value="">-- Chọn hồ sơ trùng cần gộp --</option>
                  {activeMembers
                    .filter((m) => m.id !== primaryId)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        Đời {m.generation} · {m.fullName} ({m.id}
                        {m.birthYear ? `, ${m.birthYear}` : ''})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {mergePlan && !mergePlan.ok && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {mergePlan.error}
              </p>
            )}

            {mergePlan && mergePlan.ok && mergePlan.mergedPrimary && mergePlan.softDeletedDuplicate && (
              <div className="rounded-xl border border-[#DFD8CA] bg-[#FAF8F4] p-4 space-y-3">
                <p className="text-sm font-semibold text-stone-900">
                  Bản xem trước kế hoạch gộp: {mergePlan.softDeletedDuplicate.fullName} →{' '}
                  {mergePlan.mergedPrimary.fullName}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs tabular-nums">
                  <div className="bg-white border border-[#E6E1D6] rounded-lg p-2.5">
                    <p className="text-stone-500">Trường điền thêm</p>
                    <p className="font-serif text-lg font-semibold text-emerald-900">
                      {mergePlan.summary.filledFields.length}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E1D6] rounded-lg p-2.5">
                    <p className="text-stone-500">Con / Phối ngẫu</p>
                    <p className="font-serif text-lg font-semibold text-stone-900">
                      {mergePlan.summary.repointedChildren}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E1D6] rounded-lg p-2.5">
                    <p className="text-stone-500">Hôn nhân</p>
                    <p className="font-serif text-lg font-semibold text-stone-900">
                      {mergePlan.summary.repointedMarriages}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E1D6] rounded-lg p-2.5">
                    <p className="text-stone-500">Thẻ / Ảnh</p>
                    <p className="font-serif text-lg font-semibold text-stone-900">
                      {mergePlan.summary.repointedTags} / {mergePlan.summary.repointedMedia}
                    </p>
                  </div>
                  <div className="bg-white border border-[#E6E1D6] rounded-lg p-2.5">
                    <p className="text-stone-500">Sự kiện</p>
                    <p className="font-serif text-lg font-semibold text-stone-900">
                      {mergePlan.summary.repointedEvents}
                    </p>
                  </div>
                </div>

                {mergePlan.summary.filledFields.length > 0 && (
                  <p className="text-xs text-stone-700">
                    Các thông tin được kế thừa bổ sung:{' '}
                    <strong>{mergePlan.summary.filledFields.join(', ')}</strong>.
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-stone-500">
                    {canManage
                      ? 'Sẽ đồng bộ trực tiếp lên Cloud Firestore và ghi Nhật ký.'
                      : 'Cần quyền Quản lý hoặc Quản trị viên để thực hiện gộp hồ sơ.'}
                  </span>

                  {canManage && (confirmMerge ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === 'merge'}
                        onClick={handleConfirmMerge}
                        className="px-4 py-2 rounded-lg bg-amber-900 text-white text-xs font-medium hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
                      >
                        {busyId === 'merge' ? 'Đang gộp...' : 'Xác nhận gộp ngay'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmMerge(false)}
                        className="px-3 py-2 rounded-lg border border-[#D8D1C4] bg-white text-xs font-medium text-stone-700 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmMerge(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
                    >
                      <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tiến hành gộp hồ sơ</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
