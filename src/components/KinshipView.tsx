import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  GitBranch,
  Info,
  Search,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import { calculateKinship } from '../utils/genealogy';
import { normalizeTextVi } from '../utils/lineage';
import { MemberAvatar } from './MemberAvatar';

function getMemberDoiLabel(
  member: Member,
  lineageMap?: Record<string, LineageInfo>
): string {
  return lineageMap?.[member.id]?.doiLabel || `Đời ${member.generation}`;
}

function formatMemberLifespan(member: Member): string {
  const birth = member.birthYear ? String(member.birthYear) : '?';
  if (member.isLiving) return member.birthYear ? `SN ${member.birthYear}` : 'Còn sống';
  const death = member.deathYear ? String(member.deathYear) : '?';
  return `${birth} – ${death}`;
}

interface KinshipViewProps {
  members: Member[];
  marriages?: Marriage[];
  lineageMap?: Record<string, LineageInfo>;
  myMemberId?: string;
  personAId: string;
  personBId: string;
  onChangeA: (id: string) => void;
  onChangeB: (id: string) => void;
  onSelectProfile: (id: string) => void;
  onOpenTree: (id: string) => void;
}

interface MemberComboboxProps {
  id: string;
  label: string;
  members: Member[];
  lineageMap?: Record<string, LineageInfo>;
  valueId: string;
  myMemberId?: string;
  onChange: (id: string) => void;
}

const MemberCombobox: React.FC<MemberComboboxProps> = ({
  id,
  label,
  members,
  lineageMap,
  valueId,
  myMemberId,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected = useMemo(
    () => members.find((m) => m.id === valueId) ?? null,
    [members, valueId]
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const qNorm = normalizeTextVi(query);
    const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
    const list = tokens.length
      ? members.filter((m) => {
          const hay = normalizeTextVi(
            `${m.fullName} ${m.otherName ?? ''} ${m.id} ${m.branch} doi ${m.generation} ${m.birthYear ?? ''}`
          );
          return tokens.every((t) => hay.includes(t));
        })
      : members;
    return list.slice(0, 60);
  }, [members, query]);

  const myMember = useMemo(
    () => (myMemberId ? members.find((m) => m.id === myMemberId) : undefined),
    [members, myMemberId]
  );

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-stone-600">
          {label}
        </label>
        {myMember && valueId !== myMember.id && (
          <button
            type="button"
            onClick={() => {
              onChange(myMember.id);
              setQuery('');
              setOpen(false);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-900 hover:underline cursor-pointer"
          >
            <UserCheck className="w-3 h-3" aria-hidden="true" />
            <span>Chọn tôi ({myMember.fullName})</span>
          </button>
        )}
      </div>

      {/* Selected Trigger / Searchable Input */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          value={
            open
              ? query
              : selected
                ? `${selected.fullName} · ${getMemberDoiLabel(selected, lineageMap)}${
                    selected.birthYear ? ` (${selected.birthYear})` : ''
                  }`
                : ''
          }
          placeholder="Gõ tên, mã TV hoặc đời để tìm..."
          onFocus={() => {
            setQuery('');
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          className="w-full min-h-[44px] pl-9 pr-9 rounded-lg border border-[#D8D1C4] bg-[#FCFBF8] text-sm font-medium text-stone-900 focus:outline-none focus:border-emerald-800 focus:bg-white transition-colors"
        />
        {open && query && (
          <button
            type="button"
            aria-label="Xóa từ khóa tìm kiếm"
            onClick={() => setQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Dropdown List */}
      {open && (
        <div
          role="listbox"
          className="absolute z-40 left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-xl border border-[#D8D1C4] bg-white shadow-xl divide-y divide-[#F2EFE8]"
        >
          {filtered.length === 0 ? (
            <p className="px-3.5 py-4 text-xs text-stone-500 text-center">
              Không tìm thấy thành viên nào khớp &ldquo;{query}&rdquo;.
            </p>
          ) : (
            filtered.map((m) => {
              const doiLabel = getMemberDoiLabel(m, lineageMap);
              const isSelected = m.id === valueId;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(m.id);
                    setQuery('');
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-950/[0.06] text-emerald-950'
                      : 'hover:bg-[#FAF8F4] text-stone-900'
                  }`}
                >
                  <MemberAvatar member={m} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">
                      {m.fullName}
                      {m.otherName ? (
                        <span className="text-xs font-normal text-stone-500"> ({m.otherName})</span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-stone-500 truncate">
                      {doiLabel}
                      {m.birthYear ? ` · SN ${m.birthYear}` : ''}
                      {m.branch ? ` · ${m.branch}` : ''}
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-stone-400 shrink-0">{m.id}</span>
                </button>
              );
            })
          )}
          {members.length > 60 && !query.trim() && (
            <p className="px-3 py-2 text-[11px] text-stone-400 bg-[#FAF8F4] text-center">
              Hiển thị 60/{members.length} thành viên đầu tiên — hãy gõ tên để lọc chính xác.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export const KinshipView: React.FC<KinshipViewProps> = ({
  members,
  marriages = [],
  lineageMap,
  myMemberId,
  personAId,
  personBId,
  onChangeA,
  onChangeB,
  onSelectProfile,
  onOpenTree,
}) => {
  const sortedMembers = useMemo(
    () =>
      [...members]
        .filter((m) => !m.isDeleted)
        .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi')),
    [members]
  );

  // Guarantee valid IDs even after importing real GAS data (fixes stale seed IDs like DX-05-001!)
  const validIdSet = useMemo(() => new Set(sortedMembers.map((m) => m.id)), [sortedMembers]);

  const effectiveAId = useMemo(() => {
    if (personAId && validIdSet.has(personAId)) return personAId;
    if (myMemberId && validIdSet.has(myMemberId)) return myMemberId;
    return sortedMembers[0]?.id ?? '';
  }, [personAId, validIdSet, myMemberId, sortedMembers]);

  const effectiveBId = useMemo(() => {
    if (personBId && validIdSet.has(personBId)) return personBId;
    const distinct = sortedMembers.find((m) => m.id !== effectiveAId);
    return distinct?.id ?? sortedMembers[0]?.id ?? '';
  }, [personBId, validIdSet, sortedMembers, effectiveAId]);

  useEffect(() => {
    if (effectiveAId && effectiveAId !== personAId) {
      onChangeA(effectiveAId);
    }
  }, [effectiveAId, personAId, onChangeA]);

  useEffect(() => {
    if (effectiveBId && effectiveBId !== personBId) {
      onChangeB(effectiveBId);
    }
  }, [effectiveBId, personBId, onChangeB]);

  const result = useMemo(
    () =>
      effectiveAId && effectiveBId
        ? calculateKinship(effectiveAId, effectiveBId, sortedMembers, marriages, lineageMap)
        : null,
    [sortedMembers, effectiveAId, effectiveBId, marriages, lineageMap]
  );

  const quickPresets = useMemo(() => {
    const first = myMemberId && validIdSet.has(myMemberId)
      ? sortedMembers.find((m) => m.id === myMemberId)
      : sortedMembers.find((m) => m.fatherId || m.motherId) ?? sortedMembers[0];
    if (!first) return [];

    const presets: Array<{ label: string; a: string; b: string }> = [];
    if (first.fatherId && validIdSet.has(first.fatherId)) {
      const father = sortedMembers.find((m) => m.id === first.fatherId);
      if (father) {
        presets.push({ label: `${first.fullName} ↔ Cha (${father.fullName})`, a: first.id, b: father.id });
        if (father.fatherId && validIdSet.has(father.fatherId)) {
          const gp = sortedMembers.find((m) => m.id === father.fatherId);
          if (gp) {
            presets.push({ label: `${first.fullName} ↔ Ông nội (${gp.fullName})`, a: first.id, b: gp.id });
          }
        }
      }
    }
    const sibling = sortedMembers.find(
      (m) => m.id !== first.id && ((first.fatherId && m.fatherId === first.fatherId) || (first.motherId && m.motherId === first.motherId))
    );
    if (sibling) {
      presets.push({ label: `${first.fullName} ↔ Anh/Chị/Em (${sibling.fullName})`, a: first.id, b: sibling.id });
    }
    const rootAnc = sortedMembers[0];
    if (rootAnc && rootAnc.id !== first.id && !presets.some((p) => p.b === rootAnc.id)) {
      presets.push({ label: `${first.fullName} ↔ ${rootAnc.fullName}`, a: first.id, b: rootAnc.id });
    }
    return presets.slice(0, 3);
  }, [sortedMembers, myMemberId, validIdSet]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-emerald-900 uppercase tracking-wider">
          Chuẩn hóa vai vế Việt Nam
        </p>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-stone-900">
          Tra cứu Xưng hô hai chiều
        </h1>
        <p className="text-sm text-stone-600 max-w-2xl">
          Gõ tên để chọn hai thành viên bất kỳ. Hệ thống tự động dò tổ tiên chung gần nhất, hôn phối (dâu/rể/thông gia),
          nhánh nội – ngoại và so sánh thứ bậc năm sinh để suy luận cách gọi hai chiều.
        </p>
      </div>

      {/* Selector Box */}
      <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-end">
          <MemberCombobox
            id="kinship-person-a"
            label="Người thứ nhất (A)"
            members={sortedMembers}
            lineageMap={lineageMap}
            valueId={effectiveAId}
            myMemberId={myMemberId}
            onChange={onChangeA}
          />

          <button
            type="button"
            onClick={() => {
              onChangeA(effectiveBId);
              onChangeB(effectiveAId);
            }}
            aria-label="Đổi vị trí A và B"
            title="Đảo chiều A ↔ B"
            className="min-h-[44px] min-w-[44px] mx-auto md:mx-0 flex items-center justify-center rounded-lg border border-[#D8D1C4] bg-white hover:bg-[#FAF8F4] text-stone-700 cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <MemberCombobox
            id="kinship-person-b"
            label="Người thứ hai (B)"
            members={sortedMembers}
            lineageMap={lineageMap}
            valueId={effectiveBId}
            myMemberId={myMemberId}
            onChange={onChangeB}
          />
        </div>

        {/* Helpful quick-try suggestions */}
        {quickPresets.length > 0 && (
          <div className="pt-3 border-t border-[#F0ECE3] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
            <span className="text-stone-400 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Gợi ý nhanh:
            </span>
            {quickPresets.map((p) => (
              <button
                key={`${p.a}-${p.b}`}
                type="button"
                onClick={() => {
                  onChangeA(p.a);
                  onChangeB(p.b);
                }}
                className="text-emerald-900 hover:underline font-medium cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Result Panel */}
      {sortedMembers.length < 2 ? (
        <div className="bg-white border border-[#E6E1D6] rounded-xl p-8 text-center space-y-2">
          <Users className="w-8 h-8 text-stone-300 mx-auto" aria-hidden="true" />
          <p className="text-sm font-medium text-stone-700">
            Cần ít nhất 2 hồ sơ thành viên trong dòng họ để tra cứu xưng hô.
          </p>
        </div>
      ) : result ? (
        <section className="bg-white border border-[#E6E1D6] rounded-xl overflow-hidden">
          {result.relationType === 'same' ? (
            <div className="p-6 text-center space-y-2">
              <p className="font-serif text-xl font-semibold text-stone-900">
                Cùng một thành viên: {result.personA.fullName}
              </p>
              <p className="text-sm text-stone-600">
                Hãy chọn hai thành viên khác nhau ở khung A và khung B phía trên để phân tích xưng hô.
              </p>
            </div>
          ) : (
            <>
              <div className="p-5 sm:p-6 bg-[#FAF7F0] border-b border-[#E6E1D6]">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* A calls B */}
                  <div className="bg-white border border-[#E6E1D6] rounded-xl p-4 sm:p-5 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <MemberAvatar member={result.personA} size="sm" />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(result.personA.id)}
                          className="text-sm font-semibold text-stone-900 hover:text-emerald-900 truncate block cursor-pointer"
                        >
                          {result.personA.fullName}
                        </button>
                        <p className="text-xs text-stone-500">
                          {getMemberDoiLabel(result.personA, lineageMap)} · gọi{' '}
                          {result.personB.fullName} là:
                        </p>
                      </div>
                    </div>
                    <p
                      data-testid="kinship-a-calls-b"
                      className="font-serif text-2xl sm:text-3xl font-semibold text-emerald-950 pt-1"
                    >
                      {result.aCallsB}
                    </p>
                  </div>

                  {/* B calls A */}
                  <div className="bg-white border border-[#E6E1D6] rounded-xl p-4 sm:p-5 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <MemberAvatar member={result.personB} size="sm" />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(result.personB.id)}
                          className="text-sm font-semibold text-stone-900 hover:text-emerald-900 truncate block cursor-pointer"
                        >
                          {result.personB.fullName}
                        </button>
                        <p className="text-xs text-stone-500">
                          {getMemberDoiLabel(result.personB, lineageMap)} · gọi{' '}
                          {result.personA.fullName} là:
                        </p>
                      </div>
                    </div>
                    <p
                      data-testid="kinship-b-calls-a"
                      className="font-serif text-2xl sm:text-3xl font-semibold text-amber-950 pt-1"
                    >
                      {result.bCallsA}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-stone-700">
                  <div className="space-y-0.5">
                    <p className="font-medium text-stone-900">{result.summary}</p>
                    {result.stepSummary && (
                      <p className="text-xs text-stone-600">{result.stepSummary}</p>
                    )}
                    {result.commonAncestor && (
                      <p className="text-xs text-stone-600">
                        Tổ tiên chung gần nhất:{' '}
                        <button
                          type="button"
                          onClick={() => onSelectProfile(result.commonAncestor!.id)}
                          className="font-semibold text-emerald-900 hover:underline cursor-pointer"
                        >
                          {result.commonAncestor.fullName} (
                          {getMemberDoiLabel(result.commonAncestor, lineageMap)})
                        </button>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenTree(result.commonAncestor?.id ?? result.personA.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xem trên cây phả hệ</span>
                  </button>
                </div>

                {/* Missing birth year advisory */}
                {result.missingYearMembers.length > 0 && (
                  <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
                    <Info className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                    <p>
                      Lưu ý thứ bậc tuổi: Chưa có năm sinh của{' '}
                      <strong>
                        {result.missingYearMembers.map((m) => m.fullName).join(', ')}
                      </strong>
                      . Nếu cập nhật năm sinh, hệ thống sẽ phân biệt chính xác hơn Bác/Chú hoặc Anh/Chị/Em.
                    </p>
                  </div>
                )}
              </div>

              {/* Path Steps Visualization */}
              {result.pathSteps.length > 0 && (
                <div className="p-5 sm:p-6 space-y-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Chuỗi quan hệ kết nối ({result.pathSteps.length} nút · {result.pathSteps.length - 1} bước)
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {result.pathSteps.map((step, idx) => (
                      <React.Fragment key={`${step.member.id}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => onSelectProfile(step.member.id)}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            step.member.id === result.commonAncestor?.id
                              ? 'border-amber-900/40 bg-amber-50/70'
                              : step.member.id === result.personA.id ||
                                  step.member.id === result.personB.id
                                ? 'border-emerald-900/40 bg-emerald-950/[0.04]'
                                : 'border-[#E6E1D6] bg-white hover:bg-[#FAF8F4]'
                          }`}
                        >
                          <MemberAvatar member={step.member} size="sm" />
                          <div>
                            <p className="text-xs font-semibold text-stone-900">
                              {step.member.fullName}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {getMemberDoiLabel(step.member, lineageMap)} ·{' '}
                              {formatMemberLifespan(step.member)}
                            </p>
                          </div>
                        </button>
                        {step.edgeToNext && idx < result.pathSteps.length - 1 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 px-1">
                            <span>{step.edgeToNext}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                          </span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <div className="bg-white border border-[#E6E1D6] rounded-xl p-6 text-center space-y-1.5">
          <p className="text-sm font-semibold text-stone-800">
            Chưa thể xác định xưng hô cho cặp thành viên này.
          </p>
          <p className="text-xs text-stone-500">
            Hãy kiểm tra xem hai thành viên đã được nối liên kết Cha/Mẹ hoặc Vợ/Chồng trong phả hệ chưa.
          </p>
        </div>
      )}
    </div>
  );
};
