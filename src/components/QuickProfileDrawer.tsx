import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  Edit3,
  ExternalLink,
  GitBranch,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import { formatLunarShort } from '../utils/alerts';
import { getChildren, getMemberById, getSiblings, getSpouses } from '../utils/genealogy';
import { analyzeKinshipV6 } from '../utils/kinship';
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
  canEdit?: boolean;
  onEditMember?: (member: Member) => void;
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
  canEdit = false,
  onEditMember,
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
    return () => window.removeEventListener('keydown', onKey);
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
  const siblings = useMemo(
    () => (member ? getSiblings(member, members) : []),
    [members, member]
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

  if (!member) return null;

  const info = lineageMap[member.id];
  const doiLabel = info?.doiLabel ?? `Đời ${member.generation}`;
  const lifespan = formatMemberYears(member);
  const hasAnyRelatives = Boolean(
    father || mother || spouses.length > 0 || siblings.length > 0 || children.length > 0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-profile-title"
      onClick={onClose}
    >
      <div
        className="animate-slide-in-right w-full max-w-md h-full bg-[#FAF8F4] border-l border-[#E7E2D8] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar with Back-Navigation History & Direct Edit */}
        <div className="px-4 sm:px-5 py-3 bg-white border-b border-[#E7E2D8] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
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
              Xem nhanh · <span className="font-mono text-stone-700">{member.id}</span>
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {canEdit && onEditMember && (
              <button
                type="button"
                onClick={() => {
                  onEditMember(member);
                  onClose();
                }}
                title="Chỉnh sửa hồ sơ này"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-900/25 bg-emerald-50 text-xs font-semibold text-emerald-900 hover:bg-emerald-900 hover:text-white transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sửa</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng ngăn xem nhanh hồ sơ"
              className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Portrait & Identity Header */}
          <div className="flex items-start gap-4">
            <MemberAvatar member={member} size="lg" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-emerald-900">{doiLabel}</span>
                {member.branch && (
                  <>
                    <span className="text-stone-300">·</span>
                    <span className="text-stone-600">{member.branch}</span>
                  </>
                )}
              </div>
              <h2
                id="quick-profile-title"
                className="font-serif text-2xl font-semibold text-stone-900 leading-tight"
              >
                {member.fullName}
              </h2>
              {member.otherName && (
                <p className="text-xs text-stone-500">Tên húy / Tự: {member.otherName}</p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span
                  className={`px-2 py-0.5 rounded font-medium border ${
                    member.isLiving
                      ? 'bg-emerald-950/[0.06] border-emerald-900/15 text-emerald-900'
                      : 'bg-amber-950/[0.06] border-amber-900/15 text-amber-950'
                  }`}
                >
                  {member.isLiving ? 'Còn sống' : 'Đã mất'}
                </span>
                <span className="text-stone-500">{member.gender === 'male' ? 'Nam' : 'Nữ'}</span>
                {lifespan && (
                  <>
                    <span className="text-stone-300">·</span>
                    <span className="text-stone-600 tabular-nums">{lifespan}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Automatic Kinship Banner with "Tôi" */}
          {kinshipToMe && (
            <div className="rounded-xl bg-emerald-950/[0.05] border border-emerald-900/15 px-4 py-3 text-xs sm:text-sm text-emerald-950">
              {kinshipToMe.isSelf ? (
                <p className="font-medium">Hồ sơ đang được gắn làm định danh của bạn.</p>
              ) : (
                <p>
                  Bạn gọi người này là{' '}
                  <strong className="font-semibold text-emerald-900">{kinshipToMe.aCallsB}</strong>
                  {kinshipToMe.bCallsA ? (
                    <span className="text-stone-600">
                      {' '}
                      (gọi lại là <strong className="text-stone-800">{kinshipToMe.bCallsA}</strong>)
                    </span>
                  ) : null}
                </p>
              )}
            </div>
          )}

          {/* Key Archival Facts */}
          {(member.birthDate ||
            (!member.isLiving && (member.lunarMemorialDate || member.burialPlace)) ||
            member.hometown ||
            member.province ||
            member.occupation) && (
            <div className="bg-white border border-[#E7E2D8] rounded-xl divide-y divide-[#EFECE4] text-xs sm:text-sm">
              {member.birthDate && (
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-stone-500 inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                    Ngày sinh
                  </span>
                  <span className="font-medium text-stone-800 tabular-nums">{member.birthDate}</span>
                </div>
              )}
              {!member.isLiving && member.lunarMemorialDate && (
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-stone-500 inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-800" aria-hidden="true" />
                    Ngày giỗ âm lịch
                  </span>
                  <span className="font-medium text-amber-950 tabular-nums">
                    {formatLunarShort(member.lunarMemorialDate, member.isLunarLeapDeath)}
                  </span>
                </div>
              )}
              {member.burialPlace && !member.isLiving && (
                <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                  <span className="text-stone-500 inline-flex items-center gap-1.5 shrink-0">
                    <MapPin className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                    Nơi an táng
                  </span>
                  <span className="font-medium text-stone-800 text-right">{member.burialPlace}</span>
                </div>
              )}
              {(member.hometown || member.province) && (
                <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                  <span className="text-stone-500 inline-flex items-center gap-1.5 shrink-0">
                    <MapPin className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                    Quê quán / Nơi ở
                  </span>
                  <span className="font-medium text-stone-800 text-right">
                    {member.hometown &&
                    member.province &&
                    member.hometown.toLowerCase().includes(member.province.toLowerCase())
                      ? member.hometown
                      : [member.hometown, member.province].filter(Boolean).join(', ')}
                  </span>
                </div>
              )}
              {member.occupation && (
                <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                  <span className="text-stone-500 inline-flex items-center gap-1.5 shrink-0">
                    <Briefcase className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                    Nghề nghiệp
                  </span>
                  <span className="font-medium text-stone-800 text-right">{member.occupation}</span>
                </div>
              )}
            </div>
          )}

          {member.biography && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                Tiểu sử &amp; Ghi chú
              </p>
              <p className="text-sm text-stone-700 leading-relaxed line-clamp-5">
                {member.biography}
              </p>
            </div>
          )}

          {/* Immediate Family (Clickable to browse right inside drawer with history) */}
          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Gia đình trực hệ
            </p>

            {!hasAnyRelatives ? (
              <p className="text-xs text-stone-500 italic">
                Chưa có liên kết thân nhân trực hệ. Mở hồ sơ đầy đủ để gắn quan hệ.
              </p>
            ) : (
              <>
                {(father || mother) && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-stone-500">Cha mẹ</p>
                    <div className="flex flex-wrap gap-1.5">
                      {father && (
                        <button
                          type="button"
                          onClick={() => navigateRelative(father.id)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
                        >
                          Cha: {father.fullName}
                        </button>
                      )}
                      {mother && (
                        <button
                          type="button"
                          onClick={() => navigateRelative(mother.id)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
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
                    <div className="flex flex-wrap gap-1.5">
                      {spouses.map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => navigateRelative(sp.id)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
                        >
                          {sp.fullName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {siblings.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-stone-500">Anh / Chị / Em ({siblings.length})</p>
                    <div className="flex flex-wrap gap-1.5">
                      {siblings.map((sb) => (
                        <button
                          key={sb.id}
                          type="button"
                          onClick={() => navigateRelative(sb.id)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
                        >
                          {sb.fullName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {children.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-stone-500">Con cái ({children.length})</p>
                    <div className="flex flex-wrap gap-1.5">
                      {children.map((child) => (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => navigateRelative(child.id)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E2D8] hover:border-emerald-900/50 text-xs font-medium text-stone-800 cursor-pointer"
                        >
                          {child.fullName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="p-4 bg-white border-t border-[#E7E2D8] space-y-2">
          <button
            type="button"
            onClick={() => {
              onOpenFullProfile(member.id);
              onClose();
            }}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-800 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
            <span>Mở hồ sơ đầy đủ &amp; In A4</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenTree(member.id);
                onClose();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
              <span>Xem Cây gia phả</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenKinshipWith(member.id);
                onClose();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DCD6CA] bg-[#FAF8F4] text-xs font-medium text-stone-800 hover:bg-stone-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
              <span>Tra xưng hô</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
