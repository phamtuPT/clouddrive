// Import React và hook useState
import React, { useEffect, useState } from "react";
// Import hook điều hướng từ React Router
import { useLocation, useNavigate } from "react-router";
import { Hub } from "aws-amplify/utils";
// Import các hàm xác thực từ thư viện AWS Amplify Auth v6
import {
  signIn,
  signUp,
  confirmSignUp,
  resendSignUpCode,
  resetPassword,
  confirmResetPassword,
  signInWithRedirect,
} from "aws-amplify/auth";
// Import cấu hình môi trường
import { config } from "../../config";
import { getIdToken } from "../../auth/amplify";
import { Icon, type IconName } from "../../components/Icon";
import { SettingsDropdown } from "../../components/SettingsDropdown";
import { useI18n } from "../../lib/i18n";

/** Lần đầu đăng nhập Google sau khi gộp với tài khoản email, Cognito báo lỗi này: chỉ cần thử lại (mục 4.3). */
const LINKED_ACCOUNT_ERROR = "Already found an entry for username";
const RETRIED_KEY = "cd_google_retried";
const isAlreadySignedIn = (err: unknown) =>
  (err as { name?: string })?.name === "UserAlreadyAuthenticatedException";

// Các bước trong quy trình xác thực email
type AuthStep = "login" | "signup" | "confirm_code" | "forgot" | "reset_password";

/**
 * Trang Đăng nhập và Đăng ký tài khoản CloudDrive (Tính năng F1 - T04) - Phụ trách: Lợi
 * Hỗ trợ đăng nhập email/mật khẩu, xác thực mã OTP và đăng nhập liên kết Google OAuth.
 */
export function LoginPage() {
  const { lang } = useI18n();
  // Khởi tạo hàm điều hướng
  const navigate = useNavigate();

  // Trạng thái bước hiện tại: "login", "signup" hoặc "confirm_code"
  const [step, setStep] = useState<AuthStep>("login");
  // Trạng thái email
  const [email, setEmail] = useState("");
  // Tên hiển thị khi đăng ký (thuộc tính name của Cognito, làm tên mặc định của hồ sơ)
  const [name, setName] = useState("");
  // Trạng thái mật khẩu
  const [password, setPassword] = useState("");
  // Trạng thái mã xác nhận OTP được gửi về email khi đăng ký
  const [otpCode, setOtpCode] = useState("");
  // Trạng thái đang gửi yêu cầu mạng
  const [isLoading, setIsLoading] = useState(false);
  // Trạng thái thông báo lỗi
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Trạng thái thông báo thành công
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const location = useLocation();
  const redirectError = (location.state as { authError?: string | null } | null)?.authError;

  // Đã đăng nhập (vd. vừa quay về từ Google) thì vào thẳng Drive; đăng nhập xong ở tab khác cũng vậy
  useEffect(() => {
    if (config.useMock) return;
    let active = true;
    getIdToken().then((token) => active && token && navigate("/", { replace: true }));
    const stop = Hub.listen("auth", ({ payload }) => {
      if (payload.event === "signedIn" || payload.event === "signInWithRedirect")
        navigate("/", { replace: true });
    });
    return () => {
      active = false;
      stop();
    };
  }, [navigate]);

  // Lỗi khi quay về từ Google: lần đầu gộp tài khoản thì tự thử lại một lần, lỗi khác thì hiện ra
  useEffect(() => {
    if (!redirectError) return;
    // Đánh dấu đã thử lại để không lặp vô hạn; không đọc/ghi được storage thì coi như đã thử
    const retried = (() => {
      try {
        const done = sessionStorage.getItem(RETRIED_KEY) === "1";
        sessionStorage.setItem(RETRIED_KEY, "1");
        return done;
      } catch {
        return true;
      }
    })();
    if (redirectError.includes(LINKED_ACCOUNT_ERROR) && !retried) {
      void signInWithRedirect({ provider: "Google" });
      return;
    }
    setErrorMessage(redirectError);
  }, [redirectError]);

  // 1. Xử lý đăng nhập bằng Email và Mật khẩu
  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);

    // Nếu đang ở chế độ mock dữ liệu cục bộ
    if (config.useMock) {
      setTimeout(() => {
        setIsLoading(false);
        navigate("/");
      }, 500);
      return;
    }

    try {
      // Gọi hàm signIn của AWS Amplify Cognito
      const res = await signIn({ username: email.trim(), password });
      if (res.isSignedIn) {
        // Chuyển hướng vào trang chính khi đăng nhập thành công
        navigate("/");
      } else if (res.nextStep.signInStep === "CONFIRM_SIGN_UP") {
        // Đã đăng ký nhưng chưa nhập mã: gửi lại mã rồi chuyển sang bước xác thực
        await resendSignUpCode({ username: email.trim() });
        setSuccessMessage(
          "Tài khoản chưa xác thực email. Đã gửi lại mã xác nhận tới hộp thư của bạn.",
        );
        setStep("confirm_code");
      } else {
        setErrorMessage("Tài khoản chưa hoàn tất xác thực hoặc cần đổi mật khẩu");
      }
    } catch (err: unknown) {
      if (isAlreadySignedIn(err)) {
        navigate("/", { replace: true });
        return;
      }
      setErrorMessage(
        (err as Error)?.message || "Đăng nhập thất bại. Vui lòng kiểm tra lại email và mật khẩu.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Xử lý đăng ký tài khoản mới bằng Email
  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);

    // Nếu đang ở chế độ mock dữ liệu cục bộ
    if (config.useMock) {
      setTimeout(() => {
        setIsLoading(false);
        setSuccessMessage("Đã gửi mã xác nhận giả lập tới email của bạn (mã thử nghiệm: 123456)!");
        setStep("confirm_code");
      }, 500);
      return;
    }

    try {
      // Gọi hàm signUp của AWS Amplify Cognito
      await signUp({
        username: email.trim(),
        password,
        options: {
          userAttributes: { email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) },
        },
      });
      setSuccessMessage("Đã gửi mã xác nhận tới email của bạn. Vui lòng kiểm tra hộp thư!");
      // Chuyển sang bước nhập mã OTP xác thực
      setStep("confirm_code");
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || "Đăng ký thất bại. Vui lòng thử lại.");
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Xử lý xác nhận mã OTP sau khi đăng ký
  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);

    // Nếu đang ở chế độ mock dữ liệu cục bộ
    if (config.useMock) {
      setTimeout(() => {
        setIsLoading(false);
        setSuccessMessage("Xác thực tài khoản thành công! Bây giờ bạn có thể đăng nhập.");
        setStep("login");
      }, 500);
      return;
    }

    try {
      // Gọi hàm confirmSignUp của AWS Amplify
      await confirmSignUp({
        username: email.trim(),
        confirmationCode: otpCode.trim(),
      });
      setSuccessMessage("Xác thực tài khoản thành công! Bây giờ bạn có thể đăng nhập.");
      // Chuyển lại màn hình đăng nhập
      setStep("login");
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || "Mã xác nhận không đúng hoặc đã hết hạn.");
    } finally {
      setIsLoading(false);
    }
  };

  // 3b. Gửi lại mã xác nhận đăng ký
  const handleResendCode = async () => {
    setErrorMessage(null);
    if (config.useMock) {
      setSuccessMessage("Đã gửi lại mã giả lập (mã thử nghiệm: 123456).");
      return;
    }
    try {
      await resendSignUpCode({ username: email.trim() });
      setSuccessMessage("Đã gửi lại mã xác nhận. Vui lòng kiểm tra hộp thư (kể cả mục Spam).");
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || "Không gửi lại được mã, vui lòng thử lại sau.");
    }
  };

  // 3c. Quên mật khẩu: gửi mã đặt lại tới email
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);
    if (config.useMock) {
      setIsLoading(false);
      setSuccessMessage("Đã gửi mã đặt lại mật khẩu giả lập (mã thử nghiệm: 123456).");
      setStep("reset_password");
      return;
    }
    try {
      await resetPassword({ username: email.trim() });
      setSuccessMessage(
        "Nếu email đã đăng ký, mã đặt lại mật khẩu đã được gửi tới hộp thư của bạn.",
      );
      setStep("reset_password");
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || "Không gửi được mã đặt lại mật khẩu.");
    } finally {
      setIsLoading(false);
    }
  };

  // 3d. Nhập mã và mật khẩu mới
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);
    try {
      if (!config.useMock)
        await confirmResetPassword({
          username: email.trim(),
          confirmationCode: otpCode.trim(),
          newPassword: password,
        });
      setSuccessMessage("Đã đặt lại mật khẩu. Bây giờ bạn có thể đăng nhập bằng mật khẩu mới.");
      setPassword("");
      setOtpCode("");
      setStep("login");
    } catch (err: unknown) {
      setErrorMessage((err as Error)?.message || "Mã không đúng hoặc mật khẩu chưa đủ mạnh.");
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Xử lý đăng nhập bằng tài khoản Google (OAuth 2.0 / Hosted UI)
  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setErrorMessage(null);

    // Nếu đang chạy mock
    if (config.useMock) {
      navigate("/");
      return;
    }

    try {
      try {
        sessionStorage.removeItem(RETRIED_KEY);
      } catch {
        // bỏ qua
      }
      // Gọi hàm chuyển hướng sang màn hình đăng nhập của Google qua Cognito
      await signInWithRedirect({ provider: "Google" });
    } catch (err: unknown) {
      // Phiên đăng nhập đã có (quay về từ Google nhưng còn đứng ở trang này): vào Drive
      if (isAlreadySignedIn(err)) {
        navigate("/", { replace: true });
        return;
      }
      setErrorMessage((err as Error)?.message || "Không thể kết nối với dịch vụ đăng nhập Google.");
      setIsLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen bg-canvas">
      <div className="absolute top-4 right-4 z-20">
        <SettingsDropdown />
      </div>

      {/* Cột giới thiệu bên trái (ẩn trên màn hình nhỏ), phong cách vibe.j2team.org */}
      <aside className="dot-grid relative hidden w-[52%] flex-col justify-between overflow-hidden border-r border-line p-12 lg:flex">
        <span className="font-display text-base font-extrabold tracking-tight text-ink">
          CloudDrive<span className="text-ink-3">.</span>
        </span>

        <div>
          <h2 className="font-display text-[clamp(3rem,6.5vw,6rem)] leading-[0.9] font-extrabold tracking-tighter text-ink">
            cloud
            <span className="text-ink-3">.</span>
            <br />
            drive
            <span className="text-ink-3">.</span>
          </h2>
          <p className="mt-8 max-w-md border-l-2 border-ink pl-4 text-base text-ink">
            {lang === "vi"
              ? "Lưu trữ đám mây cho cá nhân và lập trình viên."
              : "Cloud storage for developers and teams."}
            <span className="mt-1 block text-sm text-ink-3">
              {lang === "vi"
                ? "Serverless trên AWS, tệp công khai qua Cloudflare R2, kèm REST API & SDK."
                : "Serverless on AWS, public files via Cloudflare R2, with REST API & SDK."}
            </span>
          </p>
          <div className="dotted-rule mt-8 max-w-md" />
          <ul className="mt-6 grid max-w-md grid-cols-2 gap-2 text-sm text-ink-2">
            {[
              ["lock", lang === "vi" ? "Riêng tư · S3" : "Private · S3"],
              ["globe", lang === "vi" ? "Công khai · R2" : "Public · R2"],
              ["link", lang === "vi" ? "Link có thời hạn" : "Expiring links"],
              ["code", "REST API & SDK"],
            ].map(([icon, text]) => (
              <li
                key={text}
                className="flex items-center gap-2.5 border border-line bg-surface px-3 py-2.5"
              >
                <Icon name={icon as IconName} size={14} className="text-ink" />
                {text}
              </li>
            ))}
          </ul>
        </div>

        {/* Giữ phần giữa nằm chính giữa cột (justify-between cần 3 phần tử) */}
        <div aria-hidden="true" />
      </aside>

      {/* Cột biểu mẫu */}
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          {/* Logo và tiêu đề thương hiệu */}
          <div className="mb-8">
            <div className="mb-6 flex h-11 w-11 items-center justify-center bg-ink text-inverse lg:hidden">
              <Icon name="cloud" size={22} strokeWidth={2} />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-ink">
              {step === "signup"
                ? lang === "vi"
                  ? "Tạo tài khoản"
                  : "Create Account"
                : step === "confirm_code"
                  ? lang === "vi"
                    ? "Xác thực email"
                    : "Verify Email"
                  : step === "forgot" || step === "reset_password"
                    ? lang === "vi"
                      ? "Đặt lại mật khẩu"
                      : "Reset Password"
                    : lang === "vi"
                      ? "Chào mừng trở lại"
                      : "Welcome Back"}
            </h1>
            <p className="mt-1.5 text-sm text-ink-2">
              {lang === "vi"
                ? "Dịch vụ lưu trữ đám mây thông minh cho cá nhân và lập trình viên"
                : "Smart cloud storage for individuals and developers"}
            </p>
          </div>

          {/* Thông báo thành công */}
          {successMessage && (
            <div className="alert mb-4">
              <Icon name="check" className="mt-0.5" />
              {successMessage}
            </div>
          )}

          {/* Thông báo lỗi */}
          {errorMessage && (
            <div className="alert alert-error mb-4">
              <Icon name="alert" className="mt-0.5" />
              {errorMessage}
            </div>
          )}

          {/* Chuyển đổi giữa 2 tab: Đăng nhập và Đăng ký */}
          {(step === "login" || step === "signup") && (
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              {(
                [
                  ["login", lang === "vi" ? "Đăng nhập" : "Sign In"],
                  ["signup", lang === "vi" ? "Đăng ký" : "Sign Up"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => {
                    setStep(value);
                    setErrorMessage(null);
                  }}
                  className={`cursor-pointer rounded-md py-2 text-sm font-medium transition ${
                    step === value ? "bg-surface text-ink shadow-sm" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* FORM 1 & 2: ĐĂNG NHẬP / ĐĂNG KÝ (cùng trường email + mật khẩu) */}
          {(step === "login" || step === "signup") && (
            <form
              onSubmit={step === "login" ? handleEmailLogin : handleEmailSignUp}
              className="space-y-4"
            >
              {step === "signup" && (
                <div>
                  <label className="label" htmlFor="signup-name">
                    {lang === "vi" ? "Tên hiển thị" : "Display Name"}
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    maxLength={80}
                    placeholder={lang === "vi" ? "Nguyễn Văn A" : "John Doe"}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="field py-2.5"
                  />
                </div>
              )}

              <div>
                <label className="label" htmlFor="login-email">
                  {lang === "vi" ? "Địa chỉ Email" : "Email Address"}
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field py-2.5"
                />
              </div>

              <div>
                <label className="label" htmlFor="login-password">
                  {lang === "vi" ? "Mật khẩu" : "Password"}
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  minLength={step === "signup" ? 8 : undefined}
                  autoComplete={step === "signup" ? "new-password" : "current-password"}
                  placeholder={
                    step === "signup"
                      ? lang === "vi"
                        ? "Tối thiểu 8 ký tự, có số và ký tự đặc biệt"
                        : "Min 8 chars, with numbers & symbols"
                      : "••••••••"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field py-2.5"
                />
                {step === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setStep("forgot");
                      setErrorMessage(null);
                      setSuccessMessage(null);
                    }}
                    className="mt-1.5 cursor-pointer text-xs text-ink-3 underline-offset-2 hover:text-ink hover:underline"
                  >
                    {lang === "vi" ? "Quên mật khẩu?" : "Forgot password?"}
                  </button>
                )}
              </div>

              <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-2.5">
                {isLoading && <Icon name="loader" />}
                {step === "login"
                  ? isLoading
                    ? lang === "vi"
                      ? "Đang xử lý..."
                      : "Processing..."
                    : lang === "vi"
                      ? "Đăng nhập"
                      : "Sign In"
                  : isLoading
                    ? lang === "vi"
                      ? "Đang gửi mã..."
                      : "Sending code..."
                    : lang === "vi"
                      ? "Tạo tài khoản"
                      : "Create Account"}
              </button>
            </form>
          )}

          {/* FORM 3: NHẬP MÃ XÁC NHẬN OTP */}
          {step === "confirm_code" && (
            <form onSubmit={handleConfirmOtp} className="space-y-4">
              <div>
                <label className="label" htmlFor="login-otp">
                  {lang === "vi"
                    ? `Mã 6 chữ số gửi tới ${email}`
                    : `6-digit code sent to ${email}`}
                </label>
                <input
                  id="login-otp"
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="field py-3 text-center font-mono text-lg tracking-[0.5em]"
                />
              </div>

              <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-2.5">
                {isLoading && <Icon name="loader" />}
                {isLoading
                  ? lang === "vi"
                    ? "Đang xác thực..."
                    : "Verifying..."
                  : lang === "vi"
                    ? "Xác nhận kích hoạt tài khoản"
                    : "Confirm Account Activation"}
              </button>

              <button type="button" onClick={handleResendCode} className="btn btn-secondary w-full">
                {lang === "vi" ? "Gửi lại mã" : "Resend Code"}
              </button>

              <button
                type="button"
                onClick={() => setStep("login")}
                className="btn btn-ghost w-full"
              >
                <Icon name="arrowLeft" />{" "}
                {lang === "vi" ? "Quay lại Đăng nhập" : "Back to Sign In"}
              </button>
            </form>
          )}

          {/* FORM 4: QUÊN MẬT KHẨU — nhập email để nhận mã */}
          {step === "forgot" && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label className="label" htmlFor="forgot-email">
                  {lang === "vi" ? "Email đã đăng ký" : "Registered Email"}
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field py-2.5"
                />
              </div>
              <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-2.5">
                {isLoading && <Icon name="loader" />}
                {isLoading
                  ? lang === "vi"
                    ? "Đang gửi mã..."
                    : "Sending code..."
                  : lang === "vi"
                    ? "Gửi mã đặt lại mật khẩu"
                    : "Send Password Reset Code"}
              </button>
              <button
                type="button"
                onClick={() => setStep("login")}
                className="btn btn-ghost w-full"
              >
                <Icon name="arrowLeft" />{" "}
                {lang === "vi" ? "Quay lại Đăng nhập" : "Back to Sign In"}
              </button>
            </form>
          )}

          {/* FORM 5: NHẬP MÃ + MẬT KHẨU MỚI */}
          {step === "reset_password" && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="label" htmlFor="reset-code">
                  {lang === "vi"
                    ? `Mã 6 chữ số gửi tới ${email}`
                    : `6-digit code sent to ${email}`}
                </label>
                <input
                  id="reset-code"
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="field py-3 text-center font-mono text-lg tracking-[0.5em]"
                />
              </div>
              <div>
                <label className="label" htmlFor="reset-password">
                  {lang === "vi" ? "Mật khẩu mới" : "New Password"}
                </label>
                <input
                  id="reset-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder={
                    lang === "vi"
                      ? "Tối thiểu 8 ký tự, có chữ hoa, chữ thường và số"
                      : "Min 8 chars, with uppercase, lowercase & number"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field py-2.5"
                />
              </div>
              <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-2.5">
                {isLoading && <Icon name="loader" />}
                {isLoading
                  ? lang === "vi"
                    ? "Đang đặt lại..."
                    : "Resetting..."
                  : lang === "vi"
                    ? "Đặt lại mật khẩu"
                    : "Reset Password"}
              </button>
              <button
                type="button"
                onClick={() => setStep("forgot")}
                className="btn btn-ghost w-full"
              >
                <Icon name="arrowLeft" /> {lang === "vi" ? "Gửi lại mã" : "Resend Code"}
              </button>
            </form>
          )}

          {/* ĐƯỜNG KẺ NGĂN CÁCH VÀ NÚT ĐĂNG NHẬP GOOGLE */}
          {(step === "login" || step === "signup") && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-ink-3">
                <span className="h-px flex-1 bg-line" />
                {lang === "vi" ? "HOẶC" : "OR"}
                <span className="h-px flex-1 bg-line" />
              </div>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading}
                className="btn btn-secondary w-full py-2.5"
              >
                {/* Logo Google đơn sắc */}
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                {lang === "vi" ? "Tiếp tục với Google" : "Continue with Google"}
              </button>
              <p className="mt-3 text-center text-xs text-ink-3">
                {lang === "vi"
                  ? "Hệ thống tự động gộp tài khoản nếu cùng địa chỉ email."
                  : "Accounts with matching email addresses are automatically merged."}
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
