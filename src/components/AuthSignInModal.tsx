import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  LogIn,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { auth, formatFriendlyCloudError } from '../lib/firebase';
import {
  formatVietnamPhoneDisplay,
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
type PhoneStep = 'enter_phone' | 'enter_otp';

export const AuthSignInModal: React.FC<AuthSignInModalProps> = ({
  open,
  clanName,
  onClose,
  onSignInGoogle,
  onPhoneSignInSuccess,
}) => {
  const [mode, setMode] = useState<AuthTabMode>('phone');
  const [phoneStep, setPhoneStep] = useState<PhoneStep>('enter_phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaHostRef = useRef<HTMLDivElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);

  const clearRecaptcha = useCallback(() => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore if already cleared by Firebase SDK
      }
      recaptchaRef.current = null;
    }
    if (recaptchaHostRef.current) {
      recaptchaHostRef.current.innerHTML = '';
    }
  }, []);

  const resetPhoneFlow = useCallback(() => {
    confirmationRef.current = null;
    setPhoneStep('enter_phone');
    setOtpInput('');
    setErrorMsg(null);
    setInfoMsg(null);
    setResendCooldown(0);
    clearRecaptcha();
  }, [clearRecaptcha]);

  // Reset state cleanly whenever modal opens/closes
  useEffect(() => {
    if (!open) {
      clearRecaptcha();
      confirmationRef.current = null;
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(false);
    const timer = window.setTimeout(() => {
      if (mode === 'phone') {
        if (phoneStep === 'enter_phone') phoneInputRef.current?.focus();
        else otpInputRef.current?.focus();
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [open, mode, phoneStep, clearRecaptcha]);

  // Cleanup reCAPTCHA on unmount
  useEffect(() => {
    return () => {
      clearRecaptcha();
    };
  }, [clearRecaptcha]);

  // ESC key closes modal when not actively submitting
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

  // Countdown for OTP resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const e164Phone = useMemo(() => toE164VietnamPhone(phoneInput), [phoneInput]);
  const displayPhone = useMemo(
    () => formatVietnamPhoneDisplay(phoneInput) || normalizeVietnamesePhone(phoneInput),
    [phoneInput]
  );

  const ensureRecaptcha = useCallback(async (): Promise<RecaptchaVerifier> => {
    clearRecaptcha();
    const host = recaptchaHostRef.current;
    if (!host) {
      throw new Error('Không tìm thấy khung xác minh reCAPTCHA.');
    }
    // Create a fresh child container each attempt to prevent "reCAPTCHA has already been rendered"
    const mountNode = document.createElement('div');
    mountNode.id = `recaptcha-phone-${Date.now().toString(36)}`;
    host.appendChild(mountNode);

    const verifier = new RecaptchaVerifier(auth, mountNode, {
      size: 'invisible',
      callback: () => {
        // reCAPTCHA solved automatically
      },
      'expired-callback': () => {
        setErrorMsg('Phiên xác minh bảo mật đã hết hạn. Vui lòng bấm gửi mã lại.');
      },
    });
    await verifier.render();
    recaptchaRef.current = verifier;
    return verifier;
  }, [clearRecaptcha]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const targetE164 = toE164VietnamPhone(phoneInput);
    if (!targetE164) {
      setErrorMsg(
        'Vui lòng nhập số điện thoại di động hợp lệ (ví dụ: 0912 345 678 hoặc +84912345678).'
      );
      phoneInputRef.current?.focus();
      return;
    }

    setBusy(true);
    try {
      const verifier = await ensureRecaptcha();
      const confirmation = await signInWithPhoneNumber(auth, targetE164, verifier);
      confirmationRef.current = confirmation;
      setPhoneStep('enter_otp');
      setOtpInput('');
      setResendCooldown(60);
      setInfoMsg(
        `Đã gửi mã xác nhận 6 số qua tin nhắn SMS tới số ${formatVietnamPhoneDisplay(targetE164) || targetE164}.`
      );
    } catch (err) {
      clearRecaptcha();
      setErrorMsg(
        formatFriendlyCloudError(
          err,
          'Không thể gửi mã SMS lúc này. Vui lòng kiểm tra lại số điện thoại và kết nối mạng.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanCode = otpInput.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setErrorMsg('Vui lòng nhập đủ 6 chữ số trong tin nhắn SMS vừa nhận.');
      otpInputRef.current?.focus();
      return;
    }
    if (!confirmationRef.current) {
      setErrorMsg('Phiên gửi mã đã hết hiệu lực. Vui lòng quay lại gửi mã mới.');
      setPhoneStep('enter_phone');
      return;
    }

    setBusy(true);
    try {
      const cred = await confirmationRef.current.confirm(cleanCode);
      clearRecaptcha();
      confirmationRef.current = null;
      onPhoneSignInSuccess?.(cred.user);
      onClose();
    } catch (err) {
      setErrorMsg(
        formatFriendlyCloudError(
          err,
          'Mã xác nhận chưa đúng hoặc đã hết hạn. Vui lòng kiểm tra lại tin nhắn SMS.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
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
                Hỗ trợ Số điện thoại (SMS) &amp; Tài khoản Google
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

          {infoMsg && !errorMsg && (
            <div
              role="status"
              className="rounded-xl border border-emerald-900/20 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-950 flex items-start gap-2.5 leading-relaxed"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === 'phone' ? (
            phoneStep === 'enter_phone' ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div className="rounded-xl bg-amber-50/80 border border-amber-900/15 px-3.5 py-3 text-sm text-amber-950 leading-relaxed flex items-start gap-2.5">
                  <Smartphone className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Dành cho cô/bác không dùng Gmail</p>
                    <p className="text-xs text-amber-900/90 mt-0.5">
                      Chỉ cần nhập số điện thoại di động đang dùng, hệ thống sẽ gửi tin nhắn SMS chứa mã 6 chữ số để vào xem gia phả và lịch giỗ 5 đời.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="phone-auth-number-input"
                    className="block text-sm font-semibold text-stone-800"
                  >
                    Bước 1: Nhập số điện thoại của cô/bác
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
                      placeholder="Ví dụ: 0912 345 678"
                      disabled={busy}
                      className="w-full min-h-[52px] pl-11 pr-4 rounded-xl border-2 border-[#D4CEC0] bg-white text-lg font-mono tracking-wide text-stone-950 placeholder:text-stone-400 placeholder:font-sans focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-900/15"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-600 px-0.5">
                    <span>Tự động nhận diện đầu số Việt Nam (+84)</span>
                    {e164Phone && (
                      <span className="font-mono font-semibold text-emerald-900">
                        {displayPhone} ({e164Phone})
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || !e164Phone}
                  data-testid="phone-auth-send-otp-btn"
                  className="w-full min-h-[52px] px-5 rounded-xl bg-emerald-900 text-white text-base font-semibold hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                >
                  {busy ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                      <span>Đang gửi tin nhắn SMS...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-5 h-5" aria-hidden="true" />
                      <span>Gửi mã xác nhận SMS</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={resetPhoneFlow}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-900 hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Đổi số điện thoại</span>
                  </button>
                  <span className="text-xs font-mono font-semibold text-stone-700 bg-[#EFECE4] px-2.5 py-1 rounded-md">
                    {displayPhone}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="phone-auth-otp-input"
                    className="block text-sm font-semibold text-stone-800"
                  >
                    Bước 2: Nhập mã 6 số từ tin nhắn SMS
                  </label>
                  <input
                    ref={otpInputRef}
                    id="phone-auth-otp-input"
                    data-testid="phone-auth-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setOtpInput(digitsOnly);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="• • • • • •"
                    disabled={busy}
                    className="w-full min-h-[56px] px-4 rounded-xl border-2 border-emerald-900/40 bg-white text-center text-2xl font-mono font-bold tracking-[0.45em] text-stone-950 placeholder:text-stone-300 focus:outline-none focus:border-emerald-800 focus:ring-2 focus:ring-emerald-900/15"
                  />
                  <p className="text-xs text-stone-600 text-center">
                    Mở ứng dụng <strong>Tin nhắn (SMS)</strong> trên điện thoại để xem mã gồm 6 chữ số.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={busy || otpInput.replace(/\D/g, '').length !== 6}
                  data-testid="phone-auth-verify-otp-btn"
                  className="w-full min-h-[52px] px-5 rounded-xl bg-emerald-900 text-white text-base font-semibold hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                >
                  {busy ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                      <span>Đang xác nhận mã...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                      <span>Xác nhận đăng nhập</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center pt-1">
                  <button
                    type="button"
                    disabled={busy || resendCooldown > 0}
                    onClick={() => void handleSendOtp()}
                    className="text-sm font-medium text-emerald-900 hover:underline disabled:text-stone-400 disabled:no-underline cursor-pointer"
                  >
                    {resendCooldown > 0
                      ? `Chưa nhận được tin nhắn? Gửi lại sau ${resendCooldown} giây`
                      : 'Gửi lại mã xác nhận SMS'}
                  </button>
                </div>
              </form>
            )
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
              Sau khi đăng nhập, nếu số điện thoại hoặc Gmail đã được Ban Quản trị gắn với hồ sơ gia phả, hệ thống sẽ tự động nhận diện trang cá nhân và lịch nhắc 5 đời của cô/bác.
            </span>
          </div>
        </div>

        {/* Dedicated invisible reCAPTCHA mount host */}
        <div ref={recaptchaHostRef} className="sr-only" aria-hidden="true" />
      </div>
    </div>
  );
};
