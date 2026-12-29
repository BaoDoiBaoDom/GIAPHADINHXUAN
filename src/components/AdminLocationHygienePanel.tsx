import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  MapPin,
  Sparkles,
} from 'lucide-react';
import type { Member } from '../types/genealogy';
import {
  type LocationStandardizationSuggestion,
  buildBatchLocationHygieneReport,
} from '../utils/vnAdmin2025';
import { LivingLocationInput } from './LivingLocationInput';

interface AdminLocationHygienePanelProps {
  members: Member[];
  canManage: boolean;
  onUpdateMember: (updated: Member) => Promise<void>;
  onNotify: (message: string) => void;
}

export const AdminLocationHygienePanel: React.FC<AdminLocationHygienePanelProps> = ({
  members,
  canManage,
  onUpdateMember,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'auto' | 'enrich' | 'unrecognized'>('auto');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [inlineDraftValue, setInlineDraftValue] = useState('');

  const report = useMemo(() => buildBatchLocationHygieneReport(members), [members]);

  const handleApplyOne = async (item: LocationStandardizationSuggestion) => {
    if (!canManage || busyId || batchRunning) return;
    setBusyId(item.member.id);
    try {
      await onUpdateMember({
        ...item.member,
        province: item.suggestedValue,
      });
      onNotify(`Đã chuẩn hóa địa danh của ${item.member.fullName} → ${item.suggestedClean}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyAllAuto = async () => {
    if (!canManage || batchRunning || report.autoUpgradeItems.length === 0) return;
    const queue = [...report.autoUpgradeItems];
    setBatchRunning(true);
    setBatchProgress({ done: 0, total: queue.length });
    let successCount = 0;
    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        await onUpdateMember({
          ...item.member,
          province: item.suggestedValue,
        });
        successCount += 1;
        setBatchProgress({ done: i + 1, total: queue.length });
      }
      onNotify(`Đã chuẩn hóa hàng loạt ${successCount} hồ sơ sang chuẩn 34 Tỉnh/TP & 3.321 Phường/Xã 2025.`);
    } finally {
      setBatchRunning(false);
      setBatchProgress(null);
    }
  };

  const handleStartInlineEdit = (member: Member) => {
    setEditingMemberId(member.id);
    setInlineDraftValue(member.province ?? '');
  };

  const handleSaveInlineEdit = async (member: Member) => {
    if (!canManage || busyId || batchRunning) return;
    setBusyId(member.id);
    try {
      await onUpdateMember({
        ...member,
        province: inlineDraftValue.trim(),
      });
      setEditingMemberId(null);
      onNotify(`Đã cập nhật vị trí 2 cấp cho ${member.fullName}.`);
    } finally {
      setBusyId(null);
    }
  };

  const activeList =
    subTab === 'auto'
      ? report.autoUpgradeItems
      : subTab === 'enrich'
      ? report.missingWardItems
      : report.unrecognizedItems;

  return (
    <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-900" aria-hidden="true" />
            <h3 className="font-serif text-lg font-semibold text-stone-900">
              Chuẩn hóa Địa danh 2 cấp (34 Tỉnh/TP &amp; 3.321 Phường/Xã 2025)
            </h3>
          </div>
          <p className="text-xs text-stone-500 mt-1 leading-relaxed">
            Rà soát nơi ở hiện tại của thành viên còn sống để gộp thống kê chính xác và bảo toàn tọa độ bản đồ đã ghim.
          </p>
        </div>

        {canManage && report.autoUpgradeItems.length > 0 && (
          <button
            type="button"
            disabled={batchRunning || Boolean(busyId)}
            onClick={() => void handleApplyAllAuto()}
            className="min-h-[38px] px-3.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
          >
            {batchRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>
                  Đang chuẩn hóa ({batchProgress?.done ?? 0}/{batchProgress?.total ?? 0})...
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chuẩn hóa nhanh tất cả ({report.autoUpgradeItems.length})</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] px-3 py-2">
          <p className="text-[11px] text-stone-500">Đã chuẩn 2 cấp / Hải ngoại</p>
          <p className="font-mono text-base font-semibold text-emerald-900 tabular-nums mt-0.5">
            {report.alreadyStandard2Tier}
          </p>
        </div>
        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] px-3 py-2">
          <p className="text-[11px] text-stone-500">Quy đổi tự động được</p>
          <p className="font-mono text-base font-semibold text-amber-900 tabular-nums mt-0.5">
            {report.autoUpgradeItems.length}
          </p>
        </div>
        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] px-3 py-2">
          <p className="text-[11px] text-stone-500">Chỉ có Tỉnh (chưa có Xã)</p>
          <p className="font-mono text-base font-semibold text-stone-800 tabular-nums mt-0.5">
            {report.missingWardItems.length}
          </p>
        </div>
        <div className="rounded-lg border border-[#EFECE4] bg-[#FAF8F4] px-3 py-2">
          <p className="text-[11px] text-stone-500">Chưa nhận diện được</p>
          <p className="font-mono text-base font-semibold text-rose-800 tabular-nums mt-0.5">
            {report.unrecognizedItems.length}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#EFECE4] pb-2.5">
        {(
          [
            { id: 'auto', label: `Quy đổi tự động (${report.autoUpgradeItems.length})` },
            { id: 'enrich', label: `Bổ sung Phường/Xã (${report.missingWardItems.length})` },
            { id: 'unrecognized', label: `Cần sửa tay (${report.unrecognizedItems.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSubTab(t.id);
              setEditingMemberId(null);
            }}
            className={`min-h-[32px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
              subTab === t.id
                ? 'bg-stone-900 text-white'
                : 'bg-[#FAF8F4] border border-[#E7E2D8] text-stone-700 hover:bg-stone-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Actionable List */}
      {activeList.length === 0 ? (
        <div className="py-6 text-center text-xs text-emerald-900 flex flex-col items-center gap-1.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
          <p className="font-medium">
            {subTab === 'auto'
              ? 'Không còn địa danh cũ hoặc viết tắt nào cần quy đổi tự động.'
              : subTab === 'enrich'
              ? 'Tất cả hồ sơ có địa danh đã đầy đủ 2 cấp.'
              : 'Không có địa danh nào bị lỗi nhận diện.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#EFECE4] border border-[#EFECE4] rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
          {activeList.slice(0, 60).map((item) => {
            const isEditing = editingMemberId === item.member.id;
            const isSaving = busyId === item.member.id;

            return (
              <div key={item.member.id} className="p-3 bg-white space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900 truncate">
                      {item.member.fullName}{' '}
                      <span className="font-normal text-stone-500">· Đời {item.member.generation}</span>
                    </p>

                    {subTab === 'auto' ? (
                      <p className="text-xs text-stone-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="line-through text-stone-400">{item.currentClean}</span>
                        <ArrowRight className="w-3 h-3 text-emerald-800 shrink-0" aria-hidden="true" />
                        <span className="font-semibold text-emerald-900">{item.suggestedClean}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-stone-600 mt-0.5 flex items-center gap-1">
                        {subTab === 'unrecognized' && (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-700 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">
                          Hiện tại: <strong>{item.currentClean}</strong> · {item.reason}
                        </span>
                      </p>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {subTab === 'auto' && (
                        <button
                          type="button"
                          disabled={isSaving || batchRunning}
                          onClick={() => void handleApplyOne(item)}
                          className="min-h-[32px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          {isSaving ? (
                            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>Áp dụng</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSaving || batchRunning}
                        onClick={() =>
                          isEditing
                            ? setEditingMemberId(null)
                            : handleStartInlineEdit(item.member)
                        }
                        className="min-h-[32px] px-2.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer whitespace-nowrap"
                      >
                        {isEditing ? 'Đóng' : 'Chọn 2 cấp'}
                      </button>
                    </div>
                  )}
                </div>

                {isEditing && (
                  <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#E7E2D8] space-y-2.5">
                    <LivingLocationInput
                      id={`hygiene-${item.member.id}`}
                      label="Chọn địa danh 2 cấp mới"
                      value={inlineDraftValue}
                      onChange={setInlineDraftValue}
                      hideMapButton
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMemberId(null)}
                        className="min-h-[34px] px-3 rounded-lg border border-[#DCD6CA] bg-white text-xs text-stone-600 cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveInlineEdit(item.member)}
                        className="min-h-[34px] px-3.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {isSaving && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />}
                        <span>Lưu địa danh</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {activeList.length > 60 && (
            <p className="p-2.5 text-center text-[11px] text-stone-500 bg-[#FAF8F4]">
              Đang hiển thị 60/{activeList.length} hồ sơ đầu tiên. Dùng nút “Chuẩn hóa nhanh tất cả” để xử lý toàn bộ.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
