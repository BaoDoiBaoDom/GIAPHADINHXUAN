import React, { useMemo, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  GitBranch,
  Users,
} from 'lucide-react';
import type { LineageInfo, Marriage, Member } from '../types/genealogy';
import { getChildren, getMemberById, getSpouses } from '../utils/genealogy';
import { getAncestorChain } from '../utils/treeV2';
import { MemberAvatar } from './MemberAvatar';

interface MobileTreeDrilldownViewProps {
  focusId: string;
  members: Member[];
  marriages: Marriage[];
  lineageMap: Record<string, LineageInfo>;
  isGoldTheme: boolean;
  onChangeFocus: (memberId: string) => void;
  onOpenQuickProfile: (memberId: string) => void;
  onCompareWithMember: (memberId: string) => void;
  onSwitchToCanvas: () => void;
}

function formatShortYears(m: Member): string {
  if (!m.birthYear && !m.deathYear) return m.isLiving ? '' : 'Tiên tổ';
  if (!m.isLiving) return `${m.birthYear ?? '?'}–${m.deathYear ?? '?'}`;
  return `SN ${m.birthYear}`;
}

/**
 * Touch-First Mobile Tier Browser (Drill-down Tree):
 * Designed for phones and older family members so they can navigate generations
 * effortlessly with large 44px+ tap targets and zero pinch-zooming.
 */
export const MobileTreeDrilldownView: React.FC<MobileTreeDrilldownViewProps> = ({
  focusId,
  members,
  marriages,
  lineageMap,
  isGoldTheme,
  onChangeFocus,
  onOpenQuickProfile,
  onCompareWithMember,
  onSwitchToCanvas,
}) => {
  const [showSiblings, setShowSiblings] = useState(false);

  const activeMembers = useMemo(() => members.filter((m) => !m.isDeleted), [members]);
  const focus = useMemo(() => getMemberById(activeMembers, focusId), [activeMembers, focusId]);

  const ancestors = useMemo(
    () => (focus ? getAncestorChain(focus.id, activeMembers, 12) : []),
    [focus, activeMembers]
  );

  const spouses = useMemo(
    () => (focus ? getSpouses(focus, activeMembers, marriages) : []),
    [focus, activeMembers, marriages]
  );

  const children = useMemo(
    () => (focus ? getChildren(focus.id, activeMembers) : []),
    [focus, activeMembers]
  );

  const siblings = useMemo(() => {
    if (!focus) return [];
    const pid = focus.fatherId || focus.motherId;
    if (!pid) return [];
    return getChildren(pid, activeMembers).filter((m) => m.id !== focus.id);
  }, [focus, activeMembers]);

  // Precompute quick direct child count for each child row
  const childCountById = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of activeMembers) {
      if (m.fatherId) map.set(m.fatherId, (map.get(m.fatherId) ?? 0) + 1);
      if (m.motherId && m.motherId !== m.fatherId) {
        map.set(m.motherId, (map.get(m.motherId) ?? 0) + 1);
      }
    }
    return map;
  }, [activeMembers]);

  if (!focus) {
    return (
      <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 text-center text-sm text-stone-500">
        Chưa chọn thành viên để duyệt phả đồ theo tầng.
      </div>
    );
  }

  const parentId = focus.fatherId || focus.motherId;
  const focusDoi = lineageMap[focus.id]?.doi;

  const surfaceCls = isGoldTheme
    ? 'bg-[#14100C] border-[#4A3B27] text-[#F5EDE0]'
    : 'bg-white border-[#E5DFD3] text-stone-900';

  const rowCls = isGoldTheme
    ? 'bg-[#1D1712] border-[#463825] hover:bg-[#271F17]'
    : 'bg-[#FAF8F4] border-[#ECE6DA] hover:bg-emerald-50/60';

  return (
    <div className={`rounded-2xl border overflow-hidden shadow-xs ${surfaceCls}`}>
      {/* Header Bar + Switch Back to Visual SVG Tree */}
      <div
        className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
          isGoldTheme ? 'bg-[#1C1611] border-[#3F3222]' : 'bg-[#FAF8F4] border-[#ECE6DA]'
        }`}
      >
        <div className="min-w-0">
          <p className="text-xs font-bold truncate">Duyệt Phả đồ theo tầng</p>
          <p className="text-[11px] opacity-70 truncate">
            Chạm vào từng người con để mở xuống đời kế tiếp
          </p>
        </div>
        <button
          type="button"
          onClick={onSwitchToCanvas}
          className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
            isGoldTheme
              ? 'border-[#634E31] bg-[#292017] text-[#F5C76B]'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sơ đồ cây</span>
        </button>
      </div>

      {/* Clickable Ancestor Breadcrumb Trail */}
      {ancestors.length > 1 && (
        <div
          className={`px-3.5 py-2 border-b overflow-x-auto flex items-center gap-1 text-xs ${
            isGoldTheme ? 'border-[#33281C] text-[#C9B38C]' : 'border-[#F0EBE1] text-stone-600'
          }`}
        >
          {ancestors.map((anc, idx) => {
            const isLast = idx === ancestors.length - 1;
            return (
              <React.Fragment key={anc.id}>
                <button
                  type="button"
                  disabled={isLast}
                  onClick={() => onChangeFocus(anc.id)}
                  className={`whitespace-nowrap px-1.5 py-1 rounded-md cursor-pointer ${
                    isLast
                      ? isGoldTheme
                        ? 'font-bold text-[#F5C76B]'
                        : 'font-bold text-emerald-950'
                      : 'hover:underline opacity-85'
                  }`}
                >
                  {anc.fullName}
                </button>
                {!isLast && (
                  <ChevronRight className="w-3.5 h-3.5 opacity-45 shrink-0" aria-hidden="true" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Current Focused Member Hero Card */}
      <div className="p-3.5 space-y-3">
        <div
          className={`rounded-2xl border p-3.5 space-y-3 ${
            isGoldTheme
              ? 'bg-[#211A12] border-[#6A5332]'
              : 'bg-emerald-950 text-white border-emerald-900'
          }`}
        >
          <div className="flex items-start gap-3">
            <MemberAvatar member={focus} size="md" />
            <div className="min-w-0 flex-1">
              <p
                className={`text-[11px] font-semibold ${
                  isGoldTheme ? 'text-[#F5C76B]' : 'text-emerald-200'
                }`}
              >
                {focusDoi ? `Đời ${focusDoi}` : focus.gender === 'female' ? 'Nữ' : 'Nam'}
                {formatShortYears(focus) ? ` · ${formatShortYears(focus)}` : ''}
              </p>
              <h3 className="text-base font-bold leading-snug mt-0.5">{focus.fullName}</h3>
              {spouses.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {spouses.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onOpenQuickProfile(sp.id)}
                      className={`text-xs font-medium underline decoration-dotted underline-offset-2 cursor-pointer ${
                        isGoldTheme ? 'text-[#E6CE9D]' : 'text-amber-200'
                      }`}
                    >
                      {sp.gender === 'female' ? 'Vợ' : 'Chồng'}: {sp.fullName}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              disabled={!parentId}
              onClick={() => parentId && onChangeFocus(parentId)}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-35 cursor-pointer ${
                isGoldTheme
                  ? 'bg-[#2E2418] text-[#F5EDE0] border border-[#5C482C]'
                  : 'bg-white/12 hover:bg-white/20 text-white'
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lên đời</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenQuickProfile(focus.id)}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                isGoldTheme
                  ? 'bg-[#D99B26] text-[#140F0A]'
                  : 'bg-white text-emerald-950'
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xem nhanh</span>
            </button>
            <button
              type="button"
              onClick={() => onCompareWithMember(focus.id)}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                isGoldTheme
                  ? 'bg-[#2E2418] text-[#F5C76B] border border-[#6A5332]'
                  : 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
              }`}
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Quan hệ</span>
            </button>
          </div>
        </div>

        {/* Collapsible Siblings Section */}
        {siblings.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowSiblings((v) => !v)}
              className="w-full min-h-[38px] px-2 flex items-center justify-between text-xs font-semibold opacity-80 cursor-pointer"
            >
              <span>Anh chị em cùng đời ({siblings.length})</span>
              {showSiblings ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            {showSiblings && (
              <div className="mt-1.5 space-y-1.5">
                {siblings.map((sib) => {
                  const cnt = childCountById.get(sib.id) ?? 0;
                  return (
                    <button
                      key={sib.id}
                      type="button"
                      onClick={() => onChangeFocus(sib.id)}
                      className={`w-full min-h-[52px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left cursor-pointer ${rowCls}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MemberAvatar member={sib} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{sib.fullName}</p>
                          <p className="text-[11px] opacity-70 truncate">
                            {formatShortYears(sib) || 'Cùng đời'}
                            {cnt > 0 ? ` · ${cnt} con` : ''}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 opacity-50 shrink-0" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Children Tier List (Primary Drill-Down) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold opacity-80">
              Đời kế tiếp · Các con ({children.length})
            </span>
          </div>

          {children.length === 0 ? (
            <div
              className={`rounded-xl border border-dashed p-4 text-center text-xs opacity-65 ${
                isGoldTheme ? 'border-[#4A3B27]' : 'border-[#DDD6C8]'
              }`}
            >
              Chưa ghi nhận thông tin con của {focus.fullName}.
            </div>
          ) : (
            <div className="space-y-2">
              {children.map((child) => {
                const grandCount = childCountById.get(child.id) ?? 0;
                const childSpouses = getSpouses(child, activeMembers, marriages);
                const childDoi = lineageMap[child.id]?.doi;
                return (
                  <div
                    key={child.id}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${rowCls}`}
                  >
                    <button
                      type="button"
                      onClick={() => onChangeFocus(child.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <MemberAvatar member={child} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold truncate">{child.fullName}</p>
                        <p className="text-[11px] opacity-75 truncate">
                          {childDoi ? `Đời ${childDoi}` : child.gender === 'female' ? 'Con gái' : 'Con trai'}
                          {formatShortYears(child) ? ` · ${formatShortYears(child)}` : ''}
                          {childSpouses[0] ? ` · ${childSpouses[0].fullName}` : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenQuickProfile(child.id)}
                        aria-label={`Xem nhanh ${child.fullName}`}
                        className={`w-9 h-9 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
                          isGoldTheme
                            ? 'border-[#54422A] bg-[#261E15] text-[#E6CE9D]'
                            : 'border-[#E2DCD0] bg-white text-stone-700'
                        }`}
                      >
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onChangeFocus(child.id)}
                        className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          grandCount > 0
                            ? isGoldTheme
                              ? 'bg-[#D99B26] text-[#140F0A]'
                              : 'bg-emerald-950 text-white'
                            : isGoldTheme
                              ? 'bg-[#2B2218] text-[#C8B28B]'
                              : 'bg-stone-200/70 text-stone-700'
                        }`}
                      >
                        <span>{grandCount > 0 ? `+${grandCount}` : 'Mở'}</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
