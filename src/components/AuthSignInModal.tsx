import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { auth, formatFriendlyCloudError } from '../lib/firebase';
import {
  buildPhonePinSecret,
  buildSyntheticPhoneEmail,
  formatVietnamPhoneDisplay,
  isValidSixDigitPin,
  normalizeVietnamesePhone,
  toE164VietnamPhone,
} from '../utils/rbacTools';
import { ClanEmblem } from './ClanEmblem';

interface AuthSignInModalProps {
  open: boolean;
  clanName: string;
  onClose: () => void;
  onSignInGoogle: () => Promise<void>;
  onPhoneSignInSuccess?: (user: User) => void;
}

type AuthTabMode = 'phone' | 'google';
type PhoneFlowMode = 'login' | 'register';

export const AuthSignInModal: React.FC<AuthSignInModalProps> = ({
  open,
  clanName,
  onClose,
  onSignInGoogle,
  onPhoneSignInSuccess,
}) => {
  const [mode, setMode] = useState<AuthTabMode>('phone');
  const [phoneFlow, setPhoneFlow] = useState<PhoneFlowMode>('login');
  const [phoneInput, setPhoneInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [fullNameInput, setFullNameInput] = useState('');
  const [showPin, setShowPin] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setBusy(false);
    const timer = window.setTimeout(() => {
      if (mode === 'phone') {
        phoneInputRef.current?.focus();
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [open, mode, phoneFlow]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  const normalizedPhone = useMemo(() => normalizeVietnamesePhone(phoneInput), [phoneInput]);
  const isPhoneValid = useMemo(() => Boolean(toE164VietnamPhone(phoneInput)), [phoneInput]);
  const displayPhone = useMemo(
    () => formatVietnamPhoneDisplay(phoneInput) || normalizedPhone,
    [phoneInput, normalizedPhone]
  );

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isPhoneValid) {
      setErrorMsg(
        'Vui lòng nhập số điện thoại di động hợp lệ (ví dụ: 0944 274 008).'
      );
      phoneInputRef.current?.focus();
      return;
    }

    const cleanPin = pinInput.replace(/\D/g, '');
    if (!isValidSixDigitPin(cleanPin)) {
      setErrorMsg('Vui lòng nhập đủ 6 chữ số Mã PIN (ví dụ: 195601).');
      return;
    }

    if (phoneFlow === 'register') {
      const cleanConfirm = confirmPinInput.replace(/\D/g, '');
      if (cleanConfirm !== cleanPin) {
        setErrorMsg('Mã PIN nhập lại chưa khớp. Cô/bác vui lòng kiểm tra lại 6 chữ số.');
        return;
      }
    }

    const syntheticEmail = buildSyntheticPhoneEmail(normalizedPhone);
    const secret = buildPhonePinSecret(cleanPin);
    if (!syntheticEmail || !secret) {
      setErrorMsg('Số điện thoại hoặc Mã PIN 6 số chưa hợp lệ.');
      return;
    }

    setBusy(true);
    try {
      if (phoneFlow === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, secret);
        const cleanName = fullNameInput.trim().slice(0, 80);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        }
        onPhoneSignInSuccess?.(cred.user);
        onClose();
      } else {
        const cred = await signInWithEmailAndPassword(auth, syntheticEmail, secret);
        onPhoneSignInSuccess?.(cred.user);
        onClose();
      }
    } catch (err) {
      const errCode = String((err as { code?: string } | null)?.code ?? '').toLowerCase();
      if (errCode === 'auth/email-already-in-use') {
        setPhoneFlow('login');
      }
      setErrorMsg(
        formatFriendlyCloudError(
          err,
          phoneFlow === 'register'
            ? 'Không thể tạo tài khoản bằng số điện thoại lúc này. Vui lòng thử lại.'
            : 'Đăng nhập chưa thành công. Vui lòng kiểm tra lại Số điện thoại và Mã PIN 6 số.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await onSignInGoogle();
      onClose();
    } catch (err) {
      setErrorMsg(formatFriendlyCloudError(err, 'Đăng nhập Google không thành công.'));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-stone-950/55 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-signin-modal-title"
      data-testid="auth-signin-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-2xl bg-[#FAF8F4] border border-[#DCD6CA] shadow-2xl overflow-hidden my-auto">
        {/* Top Heritage Header */}
        <div className="bg-emerald-950 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ClanEmblem size="md" className="shrink-0" />
            <div className="min-w-0">
              <h2
                id="auth-signin-modal-title"
                className="font-serif text-lg font-semibold leading-tight truncate"
              >
                Đăng nhập {clanName}
              </h2>
              <p className="text-xs text-emerald-100/85 mt-0.5">
                Số điện thoại (Mã PIN 6 số) &amp; Tài khoản Google
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng hộp thoại đăng nhập"
            className="min-h-[40px] min-w-[40px] rounded-full text-emerald-100 hover:bg-white/10 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Method Switcher Tabs (Large touch targets for seniors) */}
        <div className="px-5 pt-4">
          <div
            role="tablist"
            aria-label="Chọn hình thức đăng nhập"
            className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#EFECE4] border border-[#E2DDD1]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'phone'}
              data-testid="auth-tab-phone"
              disabled={busy}
              onClick={() => {
                setMode('phone');
                setErrorMsg(null);
              }}
              className={`min-h-[46px] px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === 'phone'
                  ? 'bg-emerald-900 text-white shadow-sm'
                  : 'text-stone-700 hover:text-stone-950 hover:bg-white/60'
              }`}
            >
              <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Số điện thoại</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'google'}
              data-testid="auth-tab-google"
              disabled={busy}
              onClick={() => {
                setMode('google');
                setErrorMsg(null);
              }}
              className={`min-h-[46px] px-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === 'google'
                  ? 'bg-emerald-900 text-white shadow-sm'
                  : 'text-stone-700 hover:text-stone-950 hover:bg-white/60'
              }`}
            >
              <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Tài khoản Google</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-900 flex items-start gap-2.5 leading-relaxed"
            >
              <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'phone' ? (
            <form onSubmit={handlePhoneSubmit} className="space-y-3.5">
              {/* Friendly intro card */}
              <div className="rounded-xl bg-amber-50/85 border border-amber-900/15 px-3.5 py-2.5 text-sm text-amber-950 leading-relaxed flex items-start gap-2.5">
                <Smartphone className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Dành cho cô/bác không dùng Gmail</p>
                  <p className="text-xs text-amber-900/90 mt-0.5">
                    Chỉ cần nhập <strong>Số điện thoại</strong> và <strong>Mã PIN 6 số</strong> dễ nhớ (ví dụ ngày tháng năm sinh). Không cần chờ tin nhắn SMS, đăng nhập 1 lần là máy tự nhớ.
                  </p>
                </div>
              </div>

              {/* Login vs First-Time Register Sub-toggle */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  data-testid="phone-flow-login-btn"
                  onClick={() => {
                    setPhoneFlow('login');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    phoneFlow === 'login'
                      ? 'bg-emerald-50 border-emerald-900/35 text-emerald-950'
                      : 'bg-white border-[#DFD9CC] text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  Đã có mã PIN — Đăng nhập
                </button>
                <button
                  type="button"
                  disabled={busy}
                  data-testid="phone-flow-register-btn"
                  onClick={() => {
                    setPhoneFlow('register');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    phoneFlow === 'register'
                      ? 'bg-emerald-50 border-emerald-900/35 text-emerald-950'
                      : 'bg-white border-[#DFD9CC] text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  Đăng ký lần đầu
                </button>
              </div>

              {/* Optional Name field when registering for the first time */}
              {phoneFlow === 'register' && (
                <div className="space-y-1">
                  <label
                    htmlFor="phone-auth-name-input"
                    className="block text-sm font-semibold text-stone-800"
                  >
                    Họ và tên cô/bác
                  </label>
                  <div className="relative">
                    <UserIcon
                      className="w-5 h-5 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="phone-auth-name-input"
                      type="text"
                      value={fullNameInput}
                      onChange={(e) => setFullNameInput(e.target.value)}
                      placeholder="Ví dụ: Đinh Xuân Minh"
                      disabled={busy}
                      className="w-full min-h-[48px] pl-11 pr-4 rounded-xl border-2 border-[#D4CEC0] bg-white text-base text-stone-950 placeholder:text-stone-400 focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-900/15"
                    />
                  </div>
                </div>
              )}

              {/* Phone input */}
              <div className="space-y-1">
                <label
                  htmlFor="phone-auth-number-input"
                  className="block text-sm font-semibold text-stone-800"
                >
                  Số điện thoại
                </label>
                <div className="relative">
                  <Phone
                    className="w-5 h-5 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={phoneInputRef}
                    id="phone-auth-number-input"
                    data-testid="phone-auth-input"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Ví dụ: 0944 274 008"
                    disabled={busy}
                    className="w-full min-h-[50px] pl-11 pr-4 rounded-xl border-2 border-[#D4CEC0] bg-white text-lg font-mono tracking-wide text-stone-950 placeholder:text-stone-400 placeholder:font-sans focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-900/15"
                  />
                </div>
                {isPhoneValid && (
                  <p className="text-xs text-emerald-900 font-medium px-0.5 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Số hợp lệ: {displayPhone}</span>
                  </p>
                )}
              </div>

              {/* 6-digit PIN input */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="phone-auth-pin-input"
                    className="block text-sm font-semibold text-stone-800"
                  >
                    {phoneFlow === 'register' ? 'Đặt Mã PIN 6 số dễ nhớ' : 'Mã PIN 6 số'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-900 hover:underline cursor-pointer"
                  >
                    {showPin ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Ẩn số</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Hiện số</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="relative">
                  <KeyRound
                    className="w-5 h-5 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="phone-auth-pin-input"
                    data-testid="phone-auth-pin-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete={phoneFlow === 'register' ? 'new-password' : 'current-password'}
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Nhập 6 chữ số (vd: 195601)"
                    disabled={busy}
                    className="w-full min-h-[50px] pl-11 pr-4 rounded-xl border-2 border-[#D4CEC0] bg-white text-xl font-mono font-bold tracking-[0.28em] text-stone-950 placeholder:text-stone-400 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-900/15"
                  />
                </div>
              </div>

              {/* Confirm PIN on first-time registration */}
              {phoneFlow === 'register' && (
                <div className="space-y-1">
                  <label
                    htmlFor="phone-auth-pin-confirm-input"
                    className="block text-sm font-semibold text-stone-800"
                  >
                    Nhập lại Mã PIN 6 số
                  </label>
                  <input
                    id="phone-auth-pin-confirm-input"
                    data-testid="phone-auth-pin-confirm-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="new-password"
                    maxLength={6}
                    value={confirmPinInput}
                    onChange={(e) => {
                      setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Gõ lại đúng 6 chữ số ở trên"
                    disabled={busy}
                    className="w-full min-h-[48px] px-4 rounded-xl border-2 border-[#D4CEC0] bg-white text-xl font-mono font-bold tracking-[0.28em] text-stone-950 placeholder:text-stone-400 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-900/15"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !isPhoneValid || pinInput.replace(/\D/g, '').length !== 6}
                data-testid="phone-auth-submit-btn"
                className="w-full min-h-[52px] px-5 rounded-xl bg-emerald-900 text-white text-base font-semibold hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
              >
                {busy ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>
                      {phoneFlow === 'register' ? 'Đang tạo tài khoản...' : 'Đang đăng nhập...'}
                    </span>
                  </>
                ) : phoneFlow === 'register' ? (
                  <>
                    <UserPlus className="w-5 h-5" aria-hidden="true" />
                    <span>Tạo tài khoản &amp; Đăng nhập</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" aria-hidden="true" />
                    <span>Đăng nhập bằng Số điện thoại</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-[#E6E1D6] p-4 space-y-2 text-sm text-stone-700 leading-relaxed">
                <p className="font-semibold text-stone-900">
                  Đăng nhập nhanh với Gmail / Google
                </p>
                <p className="text-xs text-stone-600">
                  Phù hợp với con cháu đã có Gmail hoặc thành viên Ban Quản lý / Quản trị viên để chỉnh sửa gia phả, đồng bộ ảnh và phê duyệt hồ sơ.
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleLogin()}
                data-testid="modal-google-signin-btn"
                className="w-full min-h-[52px] px-5 rounded-xl bg-emerald-900 text-white text-base font-semibold hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer shadow-sm"
              >
                {busy ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>Đang kết nối Google...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" aria-hidden="true" />
                    <span>Tiếp tục với tài khoản Google</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Privacy & Identity Assurance Footer */}
          <div className="pt-3 border-t border-[#E8E3D8] flex items-start gap-2 text-[11px] text-stone-500 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Có thể đăng nhập bằng <strong>Số điện thoại</strong> hoặc <strong>Gmail</strong>. Nếu cùng định danh một thành viên gia phả, hệ thống tự động <strong>gộp thành một tài khoản</strong> với quyền hạn, hồ sơ và hộp thư giống hệt nhau.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
