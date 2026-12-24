import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  GitBranch,
  Search,
  X,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import { calculateKinship, normalizeVietnamese } from '../utils/genealogy';
import { MemberAvatar } from './MemberAvatar';

interface KinshipViewProps {
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  personAId: string;
  personBId: string;
  onChangeA: (id: string) => void;
  onChangeB: (id: string) => void;
  onSelectProfile: (id: string) => void;
  onOpenTree?: (id: string) => void;
}

export const KinshipView: React.FC<KinshipViewProps> = ({
  members,
  marriages = [],
  lineageMap,
  personAId,
  personBId,
  onChangeA,
  onChangeB,
  onSelectProfile,
  onOpenTree,
}) => {
  const [filterA, setFilterA] = useState('');
  const [filterB, setFilterB] = useState('');

  const filteredMembersA = useMemo(() => {
    const q = normalizeVietnamese(filterA.trim());
    if (!q) return members;
    const list = members.filter((m) =>
      normalizeVietnamese(`${m.fullName} ${m.id} ${m.branch} ${m.birthYear ?? ''}`).includes(q)
    );
    // Keep currently selected option always reachable
    if (personAId && !list.some((m) => m.id === personAId)) {
      const current = members.find((m) => m.id === personAId);
      if (current) return [current, ...list];
    }
    return list;
  }, [members, filterA, personAId]);

  const filteredMembersB = useMemo(() => {
    const q = normalizeVietnamese(filterB.trim());
    if (!q) return members;
    const list = members.filter((m) =>
      normalizeVietnamese(`${m.fullName} ${m.id} ${m.branch} ${m.birthYear ?? ''}`).includes(q)
    );
    if (personBId && !list.some((m) => m.id === personBId)) {
      const current = members.find((m) => m.id === personBId);
      if (current) return [current, ...list];
    }
    return list;
  }, [members, filterB, personBId]);

  const result = useMemo(
    () => calculateKinship(personAId, personBId, members, marriages, lineageMap),
    [personAId, personBId, members, marriages, lineageMap]
  );

  const handleSwap = () => {
    const a = personAId;
    onChangeA(personBId);
    onChangeB(a);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E6E1D6] pb-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900">
            Tra cứu Xưng hô dòng họ
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Tra cứu cách gọi hai chiều chuẩn phong tục Việt Nam & Nghệ An: trực hệ, bàng hệ theo chi
            nhánh, dâu rể, thông gia và cột chèo.
          </p>
        </div>
      </div>

      {/* Selector Row with Quick Inline Search (Scales to 500+ members) */}
      <section className="bg-white border border-[#E6E1D6] rounded-2xl p-5 sm:p-7">
        <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-end">
          <div className="md:col-span-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="kinship-person-a" className="text-sm font-medium text-stone-800">
                Người thứ nhất (A)
              </label>
              <span className="text-[11px] text-stone-500 tabular-nums">
                {filteredMembersA.length}/{members.length} hồ sơ
              </span>
            </div>
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={filterA}
                onChange={(e) => setFilterA(e.target.value)}
                placeholder="Lọc nhanh tên / mã người A..."
                aria-label="Lọc nhanh danh sách người A"
                className="w-full min-h-[36px] pl-8 pr-8 py-1.5 rounded-lg border border-[#E6E1D6] bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-emerald-800"
              />
              {filterA && (
                <button
                  type="button"
                  onClick={() => setFilterA('')}
                  aria-label="Xóa lọc người A"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              id="kinship-person-a"
              value={personAId}
              onChange={(e) => onChangeA(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-sm text-stone-900 focus:outline-none focus:border-emerald-800"
            >
              {filteredMembersA.map((m) => (
                <option key={m.id} value={m.id}>
                  {lineageMap?.[m.id]?.doiLabel ?? `Đời ${m.generation}`} · {m.fullName} ({m.branch})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Đảo chiều người A và người B"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[#D8D1C4] bg-white text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="kinship-person-b" className="text-sm font-medium text-stone-800">
                Người thứ hai (B)
              </label>
              <span className="text-[11px] text-stone-500 tabular-nums">
                {filteredMembersB.length}/{members.length} hồ sơ
              </span>
            </div>
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={filterB}
                onChange={(e) => setFilterB(e.target.value)}
                placeholder="Lọc nhanh tên / mã người B..."
                aria-label="Lọc nhanh danh sách người B"
                className="w-full min-h-[36px] pl-8 pr-8 py-1.5 rounded-lg border border-[#E6E1D6] bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-emerald-800"
              />
              {filterB && (
                <button
                  type="button"
                  onClick={() => setFilterB('')}
                  aria-label="Xóa lọc người B"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              id="kinship-person-b"
              value={personBId}
              onChange={(e) => onChangeB(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#FAF8F4] border border-[#D8D1C4] text-sm text-stone-900 focus:outline-none focus:border-emerald-800"
            >
              {filteredMembersB.map((m) => (
                <option key={m.id} value={m.id}>
                  {lineageMap?.[m.id]?.doiLabel ?? `Đời ${m.generation}`} · {m.fullName} ({m.branch})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Result Card */}
      {result && (
        <section
          aria-live="polite"
          data-testid="kinship-result-card"
          className="bg-white border border-[#E6E1D6] rounded-2xl p-6 sm:p-8 space-y-6"
        >
          {!result.connected ? (
            <div className="py-4 text-center space-y-2">
              <p className="font-serif text-2xl font-semibold text-stone-800">
                Chưa tìm thấy liên kết trên cây gia phả
              </p>
              <p className="text-sm text-stone-600 max-w-xl mx-auto">
                {result.summary} Hãy bổ sung thông tin Cha/Mẹ hoặc Hôn nhân cho một trong hai hồ sơ để nối nhánh vào cây chính.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 divide-y md:divide-y-0 md:divide-x divide-[#E6E1D6]">
              <div className="space-y-2">
                <p className="text-xs text-stone-500">
                  {result.personA.fullName} gọi {result.personB.fullName} là
                </p>
                <p className="font-serif text-3xl sm:text-4xl font-semibold text-emerald-900">
                  {result.aCallsB}
                </p>
              </div>
              <div className="pt-4 md:pt-0 md:pl-6 space-y-2">
                <p className="text-xs text-stone-500">
                  {result.personB.fullName} gọi {result.personA.fullName} là
                </p>
                <p className="font-serif text-3xl sm:text-4xl font-semibold text-amber-900">
                  {result.bCallsA}
                </p>
              </div>
            </div>
          )}

          <div className="pt-5 border-t border-[#E6E1D6] space-y-2">
            {result.stepSummary && (
              <p className="text-xs font-medium text-emerald-900">{result.stepSummary}</p>
            )}
            <p className="text-sm sm:text-base text-stone-800 leading-relaxed">
              {result.summary}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {result.commonAncestor ? (
                <p className="text-xs text-stone-500">
                  Bậc tổ tiên chung gần nhất:{' '}
                  <button
                    type="button"
                    onClick={() => onSelectProfile(result.commonAncestor!.id)}
                    className="font-semibold text-emerald-900 hover:underline cursor-pointer"
                  >
                    {result.commonAncestor.fullName} (
                    {lineageMap?.[result.commonAncestor.id]?.doiLabel ??
                      `Đời ${result.commonAncestor.generation}`}
                    )
                  </button>
                </p>
              ) : (
                <span />
              )}

              {onOpenTree && result.connected && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenTree(result.commonAncestor?.id ?? result.personA.id)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                  <span>
                    {result.commonAncestor
                      ? `Xem cây từ ${result.commonAncestor.fullName}`
                      : 'Xem trên Cây gia phả'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Missing Birth Year Advisory */}
          {result.missingYearMembers.length > 0 && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50/80 border border-amber-900/20 text-xs sm:text-sm text-stone-800">
              <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-medium text-amber-950">
                  Chưa đủ năm sinh để phân định vai anh / em (Bác / Chú)
                </p>
                <p className="text-xs text-stone-700">
                  Bổ sung năm sinh cho:{' '}
                  {result.missingYearMembers.map((m, i) => (
                    <React.Fragment key={m.id}>
                      {i > 0 && ', '}
                      <button
                        type="button"
                        onClick={() => onSelectProfile(m.id)}
                        className="font-semibold text-emerald-900 hover:underline cursor-pointer"
                      >
                        {m.fullName}
                      </button>
                    </React.Fragment>
                  ))}
                </p>
              </div>
            </div>
          )}

          {/* Unified Labeled Path Chain (A -> B) */}
          {result.pathSteps.length > 1 && (
            <div className="pt-5 border-t border-[#E6E1D6] space-y-3">
              <h2 className="text-xs font-semibold text-stone-500">
                Chuỗi liên kết từ {result.personA.fullName} đến {result.personB.fullName}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {result.pathSteps.map((step, idx) => (
                  <React.Fragment key={`step-${idx}-${step.member.id}`}>
                    <button
                      type="button"
                      onClick={() => onSelectProfile(step.member.id)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] hover:border-emerald-800 text-xs font-medium text-stone-900 cursor-pointer"
                    >
                      <MemberAvatar member={step.member} size="sm" />
                      <span>
                        {step.member.fullName}{' '}
                        <span className="text-stone-500">
                          ({lineageMap?.[step.member.id]?.doiLabel ?? `Đời ${step.member.generation}`})
                        </span>
                      </span>
                    </button>
                    {idx < result.pathSteps.length - 1 && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                        <ArrowRight className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                        {step.edgeToNext && <span>{step.edgeToNext}</span>}
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
