import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  ExternalLink,
  GitBranch,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import { formatLunarShort } from '../utils/alerts';
import { getChildren, getMemberById, getSpouses } from '../utils/genealogy';
import { analyzeKinshipV6 } from '../utils/kinship';
import { getDisplayBranchLabel, hasIdentifiedDinhXuanClan } from '../utils/lineage';
import { classifyAllMembersKinship } from '../utils/statsAnalytics';
import { formatCleanLocationLabel } from '../utils/clanMapGeo';
import { MemberAvatar } from './MemberAvatar';

function formatMemberYears(member: Member): string {
  if (member.birthYear) {
    return member.isLiving
      ? `Sinh ${member.birthYear}`
      : `${member.birthYear} – ${member.deathYear ?? '?'}`;
  }
  return member.isLiving ? 'Còn sống' : 'Tiên tổ';
}

interface QuickProfileDrawerProps {
  memberId: string | null;
  members: Member[];
  marriages: Marriage[];
  lineageMap: Record<string, LineageInfo>;
  myMemberId?: string;
  onSelectQuickMember: (memberId: string) => void;
  onOpenFullProfile: (memberId: string) => void;
  onOpenTree: (memberId: string) => void;
  onOpenKinshipWith: (memberId: string) => void;
  onClose: () => void;
}

export const QuickProfileDrawer: React.FC<QuickProfileDrawerProps> = ({
  memberId,
  members,
  marriages,
  lineageMap,
  myMemberId,
  onSelectQuickMember,
  onOpenFullProfile,
  onOpenTree,
  onOpenKinshipWith,
  onClose,
}) => {
  const [historyStack, setHistoryStack] = useState<string[]>([]);
  const prevMemberIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!memberId) {
      setHistoryStack([]);
      prevMemberIdRef.current = null;
      return;
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (window.scrollX !== 0) {
      window.scrollTo(0, window.scrollY);
    }
    prevMemberIdRef.current = memberId;
  }, [memberId]);

  const navigateRelative = (nextId: string) => {
    if (!nextId || nextId === memberId) return;
    if (memberId) {
      setHistoryStack((prev) => [...prev.slice(-12), memberId]);
    }
    onSelectQuickMember(nextId);
  };

  const handleStepBack = () => {
    setHistoryStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      onSelectQuickMember(target);
      return prev.slice(0, -1);
    });
  };

  const member = useMemo(
    () => (memberId ? getMemberById(members, memberId) : undefined),
    [members, memberId]
  );

  useEffect(() => {
    if (!member) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [member, onClose]);

  const father = useMemo(
    () => (member?.fatherId ? getMemberById(members, member.fatherId) : undefined),
    [members, member]
  );
  const mother = useMemo(
    () => (member?.motherId ? getMemberById(members, member.motherId) : undefined),
    [members, member]
  );
  const spouses = useMemo(
    () => (member ? getSpouses(member, members, marriages) : []),
    [members, member, marriages]
  );
  const children = useMemo(
    () => (member ? getChildren(member.id, members) : []),
    [members, member]
  );

  const kinshipToMe = useMemo(() => {
    if (!member || !myMemberId) return null;
    if (member.id === myMemberId) {
      return { isSelf: true, aCallsB: 'Chính là bạn', bCallsA: '' };
    }
    const res = analyzeKinshipV6(myMemberId, member.id, members, marriages);
    if (!res?.connected) return null;
    return { isSelf: false, aCallsB: res.aCallsB, bCallsA: res.bCallsA };
  }, [members, marriages, member, myMemberId]);

  const hasDinhXuanClan = useMemo(() => hasIdentifiedDinhXuanClan(lineageMap), [lineageMap]);
  const kinshipMap = useMemo(
    () => classifyAllMembersKinship(members, marriages, lineageMap),
    [members, marriages, lineageMap]
  );

  if (!member) return null;

  const info = lineageMap[member.id];
  const kInfo = kinshipMap[member.id];
  const doiLabel = kInfo?.safeDoiLabel ?? info?.doiLabel ?? `Đời ${member.generation}`;
  const displayBranch =
    kInfo?.safeBranchLabel?.trim() || getDisplayBranchLabel(member, info, hasDinhXuanClan);
  const lifespan = formatMemberYears(member);
  const cleanProvince = formatCleanLocationLabel(member.province);
  const locationParts = (() => {
    const hometown = (member.hometown || '').trim();
    const prov = cleanProvince.trim();
    if (hometown && prov && hometown.toLowerCase().includes(prov.toLowerCase())) {
      return [hometown];
    }
    return [hometown, prov].filter(Boolean);
  })();
  const locationLabel = locationParts.join(' / ');
  const hasBasicFacts = Boolean(
    member.birthDate ||
      (!member.isLiving && member.lunarMemorialDate) ||
      locationLabel ||
      member.occupation
  );
  const hasCoreFamily = Boolean(father || mother || spouses.length > 0 || children.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/45 backdrop-blur-[2px] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-profile-title"
      onClick={onClose}
    >
      <div
        className="animate-slide-in-right w-full min-w-0 max-w-full sm:max-w-md h-full bg-[#FAF8F4] sm:border-l border-[#E7E2D8] shadow-2xl flex flex-col overflow-hidden box-border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar: Back History & Close Only */}
        <div className="pt-safe bg-white border-b border-[#E7E2D8] shrink-0">
          <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {historyStack.length > 0 && (
                <button
                  type="button"
                  onClick={handleStepBack}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DFD8CA] bg-[#FAF8F4] text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Trước đó</span>
                </button>
              )}
              <span className="text-xs font-medium text-stone-500 truncate">
                Thông tin nhanh · <span className="font-mono text-stone-700">{member.id}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng ngăn xem nhanh hồ sơ"
              className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-stone-600 bg-[#FAF8F4] sm:bg-transparent border border-[#E7E2D8] sm:border-transparent hover:bg-stone-100 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Basic Info Body (overflow-x-hidden + overscroll-contain prevent horizontal spill & background scroll) */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3.5 py-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
          {/* Compact Portrait & Identity Card */}
          <div className="bg-white border border-[#E7E2D8] rounded-2xl p-3.5 sm:p-4 flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 overflow-hidden">
            <div className="w-14 h-14 sm:w-[72px] sm:h-[72px] rounded-full overflow-hidden ring-2 ring-[#E7E2D8] bg-[#FAF8F4] shrink-0">
              <MemberAvatar member={member} size="fill" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs min-w-0">
                <span
                  className={`font-semibold break-words ${
                    kInfo?.role === 'former_in_law'
                      ? 'text-stone-500'
                      : kInfo?.role === 'in_law'
                        ? 'text-amber-900'
                        : 'text-emerald-900'
                  }`}
                >
                  {doiLabel}
                </span>
                {displayBranch && (
                  <span className="text-stone-600 break-words min-w-0">
                    <span className="text-stone-300 mr-1.5" aria-hidden="true">·</span>
                    {displayBranch}
                  </span>
                )}
                {kInfo?.isMarriedOutDaughter && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-950/[0.08] text-emerald-900 text-[10.5px] font-semibold shrink-0">
                    Xuất giá
                  </span>
                )}
              </div>
              <h2
                id="quick-profile-title"
                className="font-serif text-lg sm:text-2xl font-semibold text-stone-900 leading-tight break-words"
              >
                {member.fullName}
              </h2>
              {kInfo && kInfo.role !== 'blood' && kInfo.relationNote && (
                <p className="text-[11.5px] text-stone-500 break-words leading-snug">
                  {kInfo.relationNote}
                </p>
              )}
              {member.otherName && (
                <p className="text-xs text-stone-500 break-words">
                  Tên húy / Tự: {member.otherName}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-xs text-stone-600">
                <span
                  className={`font-medium ${
                    member.isLiving ? 'text-emerald-900' : 'text-amber-900'
                  }`}
                >
                  {member.isLiving ? 'Còn sống' : 'Đã mất'}
                </span>
                <span className="text-stone-300">·</span>
                <span>{member.gender === 'male' ? 'Nam' : 'Nữ'}</span>
                {lifespan && (
                  <>
                    <span className="text-stone-300">·</span>
                    <span className="tabular-nums">{lifespan}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Automatic Kinship Strip with "Tôi" */}
          {kinshipToMe && (
            <div className="rounded-xl bg-emerald-950/[0.05] border border-emerald-900/15 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-950 break-words">
              {kinshipToMe.isSelf ? (
                <p className="font-medium">Hồ sơ đang được gắn làm định danh của bạn.</p>
              ) : (
                <p className="leading-relaxed">
                  Bạn gọi là{' '}
                  <strong className="font-semibold text-emerald-900">{kinshipToMe.aCallsB}</strong>
                  {kinshipToMe.bCallsA ? (
                    <span className="text-stone-600">
                      {' '}
                      · Gọi lại là <strong className="text-stone-800">{kinshipToMe.bCallsA}</strong>
                    </span>
                  ) : null}
                </p>
              )}
            </div>
          )}

          {/* Essential Basic Facts Only */}
          {hasBasicFacts && (
            <dl className="bg-white border border-[#E7E2D8] rounded-xl divide-y divide-[#EFECE4] text-xs sm:text-sm overflow-hidden">
              {member.birthDate && (
                <div className="px-3.5 py-2.5 grid grid-cols-[minmax(96px,40%)_minmax(0,1fr)] sm:grid-cols-[132px_minmax(0,1fr)] items-start gap-x-3">
                  <dt className="text-stone-500 inline-flex items-start gap-1.5 min-w-0 leading-snug">
                    <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0 break-words">Ngày sinh</span>
                  </dt>
                  <dd className="font-medium text-stone-800 tabular-nums text-right break-words min-w-0 leading-snug">
                    {member.birthDate}
                  </dd>
                </div>
              )}
              {!member.isLiving && member.lunarMemorialDate && (
                <div className="px-3.5 py-2.5 grid grid-cols-[minmax(96px,40%)_minmax(0,1fr)] sm:grid-cols-[132px_minmax(0,1fr)] items-start gap-x-3">
                  <dt className="text-stone-500 inline-flex items-start gap-1.5 min-w-0 leading-snug">
                    <Calendar className="w-3.5 h-3.5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0 break-words">Ngày giỗ ÂL</span>
                  </dt>
                  <dd className="font-medium text-amber-950 tabular-nums text-right break-words min-w-0 leading-snug">
                    {formatLunarShort(member.lunarMemorialDate, member.isLunarLeapDeath)}
                  </dd>
                </div>
              )}
              {locationLabel && (
                <div className="px-3.5 py-2.5 grid grid-cols-[minmax(96px,40%)_minmax(0,1fr)] sm:grid-cols-[132px_minmax(0,1fr)] items-start gap-x-3">
                  <dt className="text-stone-500 inline-flex items-start gap-1.5 min-w-0 leading-snug">
                    <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0 break-words">Quê quán / Nơi ở</span>
                  </dt>
                  <dd className="font-medium text-stone-800 text-right break-words min-w-0 leading-snug">
                    {locationParts.map((part, idx) => (
                      <React.Fragment key={`${part}-${idx}`}>
                        {idx > 0 && (
                          <span className="mx-1.5 text-stone-400 font-normal" aria-hidden="true">
                            /
                          </span>
                        )}
                        <span>{part}</span>
                      </React.Fragment>
                    ))}
                  </dd>
                </div>
              )}
              {member.occupation && (
                <div className="px-3.5 py-2.5 grid grid-cols-[minmax(96px,40%)_minmax(0,1fr)] sm:grid-cols-[132px_minmax(0,1fr)] items-start gap-x-3">
                  <dt className="text-stone-500 inline-flex items-start gap-1.5 min-w-0 leading-snug">
                    <Briefcase className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="min-w-0 break-words">Nghề nghiệp</span>
                  </dt>
                  <dd className="font-medium text-stone-800 text-right break-words min-w-0 leading-snug">
                    {member.occupation}
                  </dd>
                </div>
              )}
            </dl>
          )}

          {/* Compact Core Family Links (Cha mẹ, Vợ/Chồng, Con cái) */}
          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Gia đình trực hệ
            </p>

            {!hasCoreFamily ? (
              <p className="text-xs text-stone-500 italic">
                Chưa có liên kết gia đình trực hệ trong hồ sơ.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(father || mother) && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-stone-500">Cha mẹ</p>
                    <div className="flex flex-wrap gap-1.5 min-w-0">
                      {father && (
                        <button
                          type="button"
                          onClick={() => navigateRelative(father.id)}
                          className="max-w-full text-left break-words whitespace-normal leading-snug px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
                        >
                          Cha: {father.fullName}
                        </button>
                      )}
                      {mother && (
                        <button
                          type="button"
                          onClick={() => navigateRelative(mother.id)}
                          className="max-w-full text-left break-words whitespace-normal leading-snug px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
                        >
                          Mẹ: {mother.fullName}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {spouses.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-stone-500">Vợ / Chồng</p>
                    <div className="flex flex-wrap gap-1.5 min-w-0">
                      {spouses.map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => navigateRelative(sp.id)}
                          className="max-w-full text-left break-words whitespace-normal leading-snug px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
                        >
                          {sp.fullName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {children.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-stone-500">Con cái ({children.length})</p>
                    <div className="flex flex-wrap gap-1.5 min-w-0">
                      {children.map((child) => (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => navigateRelative(child.id)}
                          className="max-w-full text-left break-words whitespace-normal leading-snug px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
                        >
                          {child.fullName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-3.5 sm:px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] bg-white border-t border-[#E7E2D8] space-y-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              if (window.scrollX !== 0) {
                window.scrollTo(0, window.scrollY);
              }
              onOpenFullProfile(member.id);
              onClose();
            }}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Mở hồ sơ đầy đủ &amp; In A4</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenTree(member.id);
                onClose();
              }}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 inline-flex items-center justify-center gap-1.5 cursor-pointer min-w-0"
            >
              <GitBranch className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
              <span className="truncate">Cây gia phả</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenKinshipWith(member.id);
                onClose();
              }}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 inline-flex items-center justify-center gap-1.5 cursor-pointer min-w-0"
            >
              <Users className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />
              <span className="truncate">Tra xưng hô</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
