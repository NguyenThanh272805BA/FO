import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  PackageCheck,
  ShieldCheck,
  UserCheck,
  UserRound,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { EmeraldAmbientBackdrop } from '@/components/layout/EmeraldAmbientBackdrop';
import { Modal } from '@/components/ui/DialogPrimitives';
import { HeroSupply3DScene } from '@/components/ui/Motion3D';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AuthenticatedUser } from '@/types/role';

interface LoginPageProps {
  onAuthenticated: (user: AuthenticatedUser) => void;
}

const TRUST_HIGHLIGHTS = [
  {
    icon: PackageCheck,
    title: 'Truy xuất nguồn gốc theo lô',
    description: 'Theo dõi hành trình thực phẩm từ nhà cung cấp đến bếp ăn bán trú.',
  },
  {
    icon: ClipboardCheck,
    title: 'Kiểm thực 3 bước & lưu mẫu 24h',
    description: 'Đối soát chứng từ, giám sát nhiệt độ kho lạnh và lịch sử giao nhận.',
  },
  {
    icon: UserCheck,
    title: 'Minh bạch với phụ huynh',
    description: 'Công khai thực đơn hằng ngày, nguồn gốc nguyên liệu và phản hồi.',
  },
] as const;

export function LoginPage({ onAuthenticated }: LoginPageProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState(0);
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotDoneMsg, setForgotDoneMsg] = useState<string | null>(null);

  const handleForgotSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = forgotIdentifier.trim();
    if (!cleaned) return;
    setForgotBusy(true);
    try {
      const res = await foodSupplyService.requestPasswordReset(
        cleaned,
        forgotReason.trim() || undefined,
      );
      setForgotDoneMsg(res.message);
    } catch {
      setForgotDoneMsg(
        'Nếu thông tin phù hợp, yêu cầu hỗ trợ đã được chuyển tới quản trị viên đơn vị.',
      );
    } finally {
      setForgotBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const trimmedIdentifier = identifier.trim();
    const nextIdentifierError = trimmedIdentifier
      ? null
      : 'Vui lòng nhập tên đăng nhập hoặc email.';
    const nextPasswordError = password ? null : 'Vui lòng nhập mật khẩu.';

    setIdentifierError(nextIdentifierError);
    setPasswordError(nextPasswordError);

    if (nextIdentifierError || nextPasswordError) {
      return;
    }

    setSubmitting(true);
    try {
      const user = await foodSupplyService.login(
        trimmedIdentifier,
        password,
        rememberMe,
      );
      onAuthenticated(user);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      );
      setErrorSeq((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="font-soft relative flex min-h-dvh flex-col justify-center overflow-hidden text-slate-950">
      <EmeraldAmbientBackdrop fixed={false} />

      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        {/* Mobile/Tablet compact frosted brand header */}
        <div
          className="animate-fo-fade-up fo-glass-chrome mx-auto mb-5 flex max-w-[430px] items-center gap-3 rounded-[22px] border px-4 py-3 lg:hidden"
          style={{ animationDelay: '0ms' }}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-b from-[#22C55E] to-[#15803D] text-white shadow-[0_8px_20px_-6px_rgba(21,128,61,0.55),inset_0_1px_0_rgba(255,255,255,0.35)]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="break-words text-[15px] font-semibold leading-snug tracking-[-0.01em] text-slate-950">
              FO Traceability
            </p>
            <p className="break-words text-xs leading-snug text-slate-700">
              An toàn Thực phẩm Trường học
            </p>
          </div>
        </div>

        {/* Desktop unified translucent light frosted frame wrapping both sides harmoniously */}
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Brand Summary on light frosted sheet (Desktop) */}
          <div className="hidden lg:col-span-6 lg:block xl:col-span-7">
            <div
              className="animate-fo-fade-up fo-glass-light relative overflow-hidden rounded-[32px] p-8 xl:p-10"
              style={{ animationDelay: '40ms' }}
            >
              <div className="relative z-10 flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-b from-[#22C55E] to-[#15803D] text-white shadow-[0_8px_22px_-6px_rgba(21,128,61,0.55),inset_0_1px_0_rgba(255,255,255,0.35)]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[15px] font-semibold tracking-[-0.01em] text-slate-950">
                    FO Traceability
                  </p>
                  <p className="text-xs font-medium text-slate-700">
                    An toàn Thực phẩm Trường học
                  </p>
                </div>
              </div>

              <h1 className="relative z-10 mt-6 text-3xl font-semibold leading-[1.2] tracking-[-0.025em] text-slate-950 xl:text-[34px]">
                Minh bạch từng bữa ăn, an tâm từng nguồn gốc.
              </h1>
              <p className="relative z-10 mt-2.5 max-w-lg text-[14.5px] leading-relaxed text-slate-800">
                Nền tảng quản lý, giám sát và truy xuất nguồn gốc thực phẩm dành cho cơ
                quan quản lý, nhà trường, bếp ăn bán trú, đơn vị cung ứng và phụ huynh
                học sinh.
              </p>

              <div className="relative z-10 mt-5">
                <HeroSupply3DScene />
              </div>

              <ul className="relative z-10 mt-5 space-y-3 border-t border-slate-900/10 pt-5">
                {TRUST_HIGHLIGHTS.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <li
                      key={item.title}
                      className="animate-fo-fade-up flex items-start gap-3"
                      style={{ animationDelay: `${160 + idx * 70}ms` }}
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-[#15803D]/12 text-[#15803D] ring-1 ring-[#15803D]/15">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-950">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[12.5px] leading-snug text-slate-700">
                          {item.description}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* iOS Light Frosted Glass Login Sheet — crisp black text */}
          <div
            className="animate-fo-fade-up mx-auto w-full max-w-[430px] lg:col-span-6 lg:mr-0 xl:col-span-5"
            style={{ animationDelay: '110ms' }}
          >
            <section className="fo-glass-light relative overflow-hidden rounded-[32px] p-6 text-slate-950 sm:p-9">
              {/* Gentle sheen sweeping across frosted glass */}
              <div
                aria-hidden="true"
                className="animate-fo-bezel-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent"
              />

              {/* iOS-style sheet handle pill */}
              <div
                aria-hidden="true"
                className="mx-auto mb-5 h-1.5 w-11 rounded-full bg-slate-900/15"
              />

              <header className="relative text-center">
                <h2 className="text-[26px] font-semibold tracking-[-0.02em] text-slate-950">
                  Đăng nhập
                </h2>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-700">
                  Sử dụng tài khoản được đơn vị hoặc nhà trường cấp
                </p>
              </header>

              <form onSubmit={handleSubmit} noValidate className="relative mt-7 space-y-4">
                {formError ? (
                  <div
                    key={errorSeq}
                    role="alert"
                    className="animate-fo-shake flex items-start gap-2.5 rounded-[16px] border border-red-300 bg-red-50/90 px-4 py-3 text-[13px] font-medium text-[#991B1B]"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]"
                      aria-hidden="true"
                    />
                    <span>{formError}</span>
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="login-identifier"
                    className="mb-1.5 ml-1 block text-[13px] font-semibold text-slate-900"
                  >
                    Tên đăng nhập hoặc Email
                  </label>
                  <div className="relative">
                    <UserRound
                      className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500"
                      aria-hidden="true"
                    />
                    <input
                      id="login-identifier"
                      name="identifier"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={identifier}
                      aria-invalid={identifierError !== null}
                      aria-describedby={
                        identifierError ? 'login-identifier-error' : undefined
                      }
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (identifierError) setIdentifierError(null);
                      }}
                      placeholder="ten.dang.nhap@donvi.vn"
                      className="h-12 w-full rounded-[16px] border border-slate-900/12 bg-white/75 pl-11 pr-4 text-[16px] text-slate-950 placeholder:text-slate-500 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)] transition-all hover:bg-white/90 focus:border-[#15803D] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#15803D]/15 sm:text-[15px]"
                    />
                  </div>
                  {identifierError ? (
                    <p
                      id="login-identifier-error"
                      className="ml-1 mt-1.5 text-xs font-medium text-[#B91C1C]"
                    >
                      {identifierError}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 ml-1 block text-[13px] font-semibold text-slate-900"
                  >
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      aria-invalid={passwordError !== null}
                      aria-describedby={
                        passwordError ? 'login-password-error' : undefined
                      }
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (passwordError) setPasswordError(null);
                      }}
                      placeholder="Nhập mật khẩu"
                      className="h-12 w-full rounded-[16px] border border-slate-900/12 bg-white/75 pl-11 pr-12 text-[16px] text-slate-950 placeholder:text-slate-500 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)] transition-all hover:bg-white/90 focus:border-[#15803D] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#15803D]/15 sm:text-[15px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-[16px] text-slate-600 hover:text-slate-950"
                    >
                      {showPassword ? (
                        <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                      ) : (
                        <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {passwordError ? (
                    <p
                      id="login-password-error"
                      className="ml-1 mt-1.5 text-xs font-medium text-[#B91C1C]"
                    >
                      {passwordError}
                    </p>
                  ) : null}
                </div>

                {/* iOS-style switch toggle */}
                <div className="flex items-center justify-between px-1 py-1">
                  <span
                    id="remember-me-label"
                    className="text-[13.5px] font-medium text-slate-900"
                  >
                    Ghi nhớ đăng nhập
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rememberMe}
                    aria-labelledby="remember-me-label"
                    onClick={() => setRememberMe((prev) => !prev)}
                    className={`relative inline-flex h-[28px] w-[48px] shrink-0 cursor-pointer items-center rounded-full p-[3px] shadow-inner transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                      rememberMe ? 'bg-[#16A34A]' : 'bg-slate-900/20'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-[22px] w-[22px] rounded-full bg-white shadow-md transition-transform duration-200 ease-out ${
                        rememberMe ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="fo-press-fx mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[16px] bg-gradient-to-b from-[#1EA853] to-[#15803D] px-4 text-[15px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(21,128,61,0.58),inset_0_1px_0_rgba(255,255,255,0.3)] hover:from-[#22B95B] hover:to-[#166534] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Đang xác thực...</span>
                    </>
                  ) : (
                    <span>Đăng nhập</span>
                  )}
                </button>
              </form>

              <footer className="relative mt-7 border-t border-slate-900/10 pt-5 text-center text-[12.5px] leading-relaxed text-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setForgotIdentifier(identifier.trim());
                    setForgotReason('');
                    setForgotDoneMsg(null);
                    setForgotOpen(true);
                  }}
                  className="font-semibold text-[#15803D] hover:underline"
                >
                  Quên mật khẩu? Gửi yêu cầu hỗ trợ đặt lại
                </button>
                <p className="mt-1 text-[12px] text-slate-600">
                  Cần cấp tài khoản mới? Liên hệ quản trị viên đơn vị.
                </p>
              </footer>
            </section>
          </div>
        </div>

        <p
          className="animate-fo-fade-up mx-auto mt-6 w-fit rounded-full bg-white/55 px-4 py-1.5 text-center text-[11.5px] font-medium text-slate-900 backdrop-blur-md sm:mt-10 sm:text-xs"
          style={{ animationDelay: '320ms' }}
        >
          Hệ thống Quản lý, Giám sát & Truy xuất Nguồn gốc Thực phẩm Trường học
        </p>
      </main>

      <Modal
        open={forgotOpen}
        onOpenChange={setForgotOpen}
        title="Yêu cầu hỗ trợ đặt lại mật khẩu"
        description="Thông tin sẽ được chuyển đến hàng đợi xử lý của quản trị viên hệ thống."
        maxWidthClass="max-w-md"
      >
        {forgotDoneMsg ? (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-[#14532D]">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" aria-hidden="true" />
              <p className="leading-relaxed">{forgotDoneMsg}</p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="forgot-identifier"
                className="block text-xs font-semibold text-slate-700"
              >
                Tên đăng nhập hoặc Email <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="forgot-identifier"
                type="text"
                required
                value={forgotIdentifier}
                onChange={(e) => setForgotIdentifier(e.target.value)}
                placeholder="ten.dang.nhap@donvi.vn"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="forgot-reason"
                className="block text-xs font-semibold text-slate-700"
              >
                Ghi chú / Thông tin liên hệ (tùy chọn)
              </label>
              <textarea
                id="forgot-reason"
                rows={2}
                value={forgotReason}
                onChange={(e) => setForgotReason(e.target.value)}
                placeholder="VD: Không nhớ mật khẩu đăng nhập..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={forgotBusy || !forgotIdentifier.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
              >
                {forgotBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                <span>Gửi yêu cầu</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
