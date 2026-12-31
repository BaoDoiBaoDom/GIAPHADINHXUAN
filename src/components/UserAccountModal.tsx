import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  LogOut,
  Phone,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  EditRequest,
  Member,
  UserRoleTier,
  VerificationRequest,
} from '../types/genealogy';
import {
  formatVietnamPhoneDisplay,
  getUserAuthPhone,
  isSyntheticPhoneEmail,
} from '../utils/rbacTools';
import { formatRoleTierLabel } from '../utils/syncEngine';

interface UserAccountModalProps {
  open: boolean;
  user: User | null;
  roleTier: UserRoleTier;
  verifiedMemberId?: string;
  ownPhone: string;
  members: Member[];
  verificationRequests: VerificationRequest[];
  editRequests: EditRequest[];
  onClose: () => void;
  onSignOut: () => Promise<void>;
  onUpdateOwnPhone?: (phone: string) => Promise<void>;
  onSubmitVerificationRequest?: (member: Member, note: string) => Promise<void>;
}

export const UserAccountModal: React.FC<UserAccountModalProps> = ({
  open,
  user,
  roleTier,
  verifiedMemberId,
  ownPhone,
  members,
  verificationRequests,
  editRequests,
  onClose,
  onSignOut,
  onUpdateOwnPhone,
  onSubmitVerificationRequest,
}) => {
  const [ownPhoneDraft, setOwnPhoneDraft] = useState(ownPhone);
  const [verifyMemberId, setVerifyMemberId] = useState(verifiedMemberId ?? '');
  const [verifyNote, setVerifyNote] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setOwnPhoneDraft(ownPhone);
  }, [ownPhone]);

  useEffect(() => {
    if (verifiedMemberId) setVerifyMemberId(verifiedMemberId);
  }, [verifiedMemberId]);

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => !m.isDeleted)
        .sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi')),
    [members]
  );

  const verifiedMember = useMemo(
    () => (verifiedMemberId ? activeMembers.find((m) => m.id === verifiedMemberId) ?? null : null),
    [activeMembers, verifiedMemberId]
  );

  const myLatestVerification = useMemo(() => {
    if (!user) return null;
    const mine = verificationRequests.filter((r) => r.uid === user.uid);
    return mine.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0] ?? null;
  }, [user, verificationRequests]);

  const myEditRequests = useMemo(() => {
    if (!user) return [];
    return editRequests.filter((r) => r.requesterId === user.uid);
  }, [user, editRequests]);

  if (!open || !user) return null;

  const authPhone = getUserAuthPhone(user);
  const accountIdentifier =
    user.email && !isSyntheticPhoneEmail(user.email)
      ? user.email
      : authPhone
        ? `SĐT: ${formatVietnamPhoneDisplay(authPhone)}`
        : 'Tài khoản đã xác thực';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-account-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#F9F7F2] border border-[#E6E1D6] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-white border-b border-[#E6E1D6]">
          <div>
            <h2
              id="user-account-modal-title"
              className="font-serif text-xl font-semibold text-stone-900"
            >
              Tài khoản &amp; Xác thực Thành viên
            </h2>
            <p className="text-xs text-stone-500">
              Quản lý thông tin liên hệ cá nhân, liên kết hồ sơ chính chủ và lịch sử đề xuất chỉnh sửa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ Tài khoản"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {statusMessage && (
            <div
              role="status"
              className="rounded-xl border border-emerald-900/25 bg-emerald-50/70 px-4 py-3 text-xs sm:text-sm text-emerald-950 font-medium"
            >
              {statusMessage}
            </div>
          )}

          {/* Account Summary */}
          <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif text-lg font-semibold text-stone-900 truncate">
                    {verifiedMember?.fullName || user.displayName || accountIdentifier}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${
                      roleTier === 'verified_member'
                        ? 'bg-amber-50 border-amber-900/25 text-amber-950'
                        : 'bg-stone-100 border-stone-300 text-stone-700'
                    }`}
                  >
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    <span>{formatRoleTierLabel(roleTier)}</span>
                  </span>
                </div>
                <p className="text-xs font-mono text-stone-500">{accountIdentifier}</p>
                <p className="text-xs text-stone-600 pt-0.5">
                  {verifiedMember
                    ? `Đã định danh chính chủ với hồ sơ ${verifiedMember.fullName} (${verifiedMember.id} · Đời ${verifiedMember.generation}). Bạn có thể tự cập nhật hồ sơ cá nhân, người thân trong phạm vi 5 đời và xem tư liệu nội bộ dòng họ.`
                    : 'Tài khoản của bạn chưa gắn hồ sơ gia phả chính chủ. Hãy gửi yêu cầu xác thực bên dưới để Ban Liên lạc phê duyệt.'}
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onSignOut();
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-white text-xs font-medium text-rose-800 hover:bg-rose-50 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đăng xuất</span>
              </button>
            </div>

            {onUpdateOwnPhone && (
              <div className="pt-4 border-t border-[#EFECE4] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-stone-800 inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-900" aria-hidden="true" />
                    <span>Số điện thoại liên hệ tài khoản</span>
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Dùng để Ban Liên lạc xác minh chính chủ và liên hệ nội bộ dòng họ.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="tel"
                    value={ownPhoneDraft}
                    onChange={(e) => setOwnPhoneDraft(e.target.value)}
                    placeholder="VD: 0912345678"
                    className="w-40 min-h-[36px] px-3 rounded-lg border border-[#D8D1C4] bg-[#FAF8F4] text-xs font-mono text-stone-900"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const digits = ownPhoneDraft.replace(/[^0-9+]/g, '').trim();
                      if (ownPhoneDraft.trim() && (digits.length < 8 || digits.length > 15)) {
                        setStatusMessage(
                          'Số điện thoại không hợp lệ (cần 8–15 chữ số, ví dụ 0912345678).'
                        );
                        return;
                      }
                      setBusy(true);
                      try {
                        await onUpdateOwnPhone(digits);
                        setStatusMessage('Đã cập nhật số điện thoại tài khoản thành công.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-lg border border-emerald-900/25 bg-emerald-50 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                  >
                    Lưu SĐT
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Self-Service Member Verification */}
          {onSubmitVerificationRequest && (
            <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="font-serif text-base font-semibold text-stone-900 inline-flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-900" aria-hidden="true" />
                    <span>Xác thực Thành viên chính chủ</span>
                  </h3>
                  <p className="text-xs text-stone-500">
                    Liên kết tài khoản của bạn với đúng hồ sơ trong gia phả để mở quyền chỉnh sửa trong phạm vi 5 đời.
                  </p>
                </div>
                {myLatestVerification && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-900/20 text-[11px] font-semibold text-amber-950">
                    {myLatestVerification.status === 'approved' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-800" aria-hidden="true" />
                    )}
                    <span>
                      {myLatestVerification.status === 'pending'
                        ? 'Đang chờ Ban Liên lạc duyệt'
                        : myLatestVerification.status === 'approved'
                          ? 'Đã xác thực chính chủ'
                          : myLatestVerification.status === 'revoked'
                            ? 'Đã thu hồi'
                            : 'Đã từ chối'}
                    </span>
                  </span>
                )}
              </div>

              {verifiedMember ? (
                <div className="rounded-xl border border-emerald-900/20 bg-emerald-50/50 px-4 py-3 text-xs text-emerald-950">
                  Hồ sơ đã liên kết:{' '}
                  <strong>
                    {verifiedMember.fullName} (Đời {verifiedMember.generation} · {verifiedMember.id})
                  </strong>
                  . Nếu có nhầm lẫn hồ sơ, vui lòng liên hệ Ban Liên lạc để điều chỉnh.
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const target = activeMembers.find((m) => m.id === verifyMemberId);
                    if (!target || verifyNote.trim().length < 5) return;
                    setBusy(true);
                    try {
                      await onSubmitVerificationRequest(target, verifyNote.trim());
                      setVerifyNote('');
                      setStatusMessage(
                        `Đã gửi yêu cầu xác thực hồ sơ "${target.fullName}" tới Ban Liên lạc.`
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
                >
                  <select
                    aria-label="Chọn hồ sơ của bạn trong gia phả"
                    required
                    value={verifyMemberId}
                    onChange={(e) => setVerifyMemberId(e.target.value)}
                    className="sm:col-span-5 min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] bg-white text-xs text-stone-900"
                  >
                    <option value="">-- Chọn hồ sơ của bạn --</option>
                    {activeMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        Đời {m.generation} · {m.fullName} ({m.id})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    minLength={5}
                    maxLength={400}
                    value={verifyNote}
                    onChange={(e) => setVerifyNote(e.target.value)}
                    placeholder="Ghi chú xác minh (vd: Con ông Đinh Xuân..., SĐT liên hệ)"
                    className="sm:col-span-5 min-h-[40px] px-3 rounded-lg border border-[#D8D1C4] text-xs text-stone-900"
                  />
                  <button
                    type="submit"
                    disabled={busy || !verifyMemberId || verifyNote.trim().length < 5}
                    className="sm:col-span-2 min-h-[40px] px-3 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                  >
                    Gửi duyệt
                  </button>
                </form>
              )}
            </section>
          )}

          {/* Own Edit Requests History */}
          {myEditRequests.length > 0 && (
            <section className="bg-white border border-[#E6E1D6] rounded-xl p-5 space-y-3">
              <h3 className="font-serif text-base font-semibold text-stone-900">
                Đề xuất chỉnh sửa của tôi ({myEditRequests.length})
              </h3>
              <ul className="divide-y divide-[#EFECE4]">
                {myEditRequests.slice(0, 10).map((req) => (
                  <li key={req.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-semibold text-stone-900 truncate">
                        {req.memberName} ({req.memberId})
                      </p>
                      <p className="text-stone-600 line-clamp-2">{req.note}</p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold ${
                        req.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-900'
                          : req.status === 'rejected'
                            ? 'bg-rose-50 text-rose-800'
                            : 'bg-amber-50 text-amber-900'
                      }`}
                    >
                      {req.status === 'approved'
                        ? 'Đã duyệt'
                        : req.status === 'rejected'
                          ? 'Từ chối'
                          : 'Chờ duyệt'}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
