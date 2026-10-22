// Import React và hook useState
import React, { useState } from "react";
// Import hook điều hướng từ React Router
import { useNavigate } from "react-router";
// Import các hàm xác thực từ thư viện AWS Amplify Auth v6
import { signIn, signUp, confirmSignUp, signInWithRedirect } from "aws-amplify/auth";
// Import cấu hình môi trường
import { config } from "../../config";

// Các bước trong quy trình xác thực email
type AuthStep = "login" | "signup" | "confirm_code";

/**
 * Trang Đăng nhập và Đăng ký tài khoản CloudDrive (Tính năng F1 - T04) - Phụ trách: Lợi
 * Hỗ trợ đăng nhập email/mật khẩu, xác thực mã OTP và đăng nhập liên kết Google OAuth.
 */
export function LoginPage() {
  // Khởi tạo hàm điều hướng
  const navigate = useNavigate();

  // Trạng thái bước hiện tại: "login", "signup" hoặc "confirm_code"
  const [step, setStep] = useState<AuthStep>("login");
  // Trạng thái email
  const [email, setEmail] = useState("");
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
      } else {
        setErrorMessage("Tài khoản chưa hoàn tất xác thực hoặc cần đổi mật khẩu");
      }
    } catch (err: unknown) {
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
          userAttributes: { email: email.trim() },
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
      // Gọi hàm chuyển hướng sang màn hình đăng nhập của Google qua Cognito
      await signInWithRedirect({ provider: "Google" });
    } catch (err: unknown) {
      const msg = (err as Error)?.message || "";
      // Xử lý trường hợp đặc biệt: lần đăng nhập Google đầu tiên sau khi gộp tài khoản
      if (msg.includes("Already found an entry for username")) {
        // Tự động gọi lại một lần như chỉ dẫn ở mục 4.3 trong tài liệu đặc tả
        try {
          await signInWithRedirect({ provider: "Google" });
          return;
        } catch {
          // Bỏ qua lỗi lần hai
        }
      }
      setErrorMessage(msg || "Không thể kết nối với dịch vụ đăng nhập Google.");
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 p-4">
      {/* Khung thẻ chính giữa màn hình */}
      <div className="w-full max-w-lg rounded-2xl bg-white p-12 shadow-xl">
        {/* Logo và tiêu đề thương hiệu */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white text-3xl font-bold shadow-md">
            ☁️
          </div>
          <h1 className="text-2xl font-bold text-gray-800">CloudDrive</h1>
          <p className="text-lg text-gray-400 mt-1">
            Dịch vụ lưu trữ đám mây thông minh cho cá nhân và lập trình viên
          </p>
        </div>

        {/* Thông báo thành công */}
        {successMessage && (
          <div className="mb-4 rounded-xl bg-green-50 p-3 text-lg text-green-700">
            {successMessage}
          </div>
        )}

        {/* Thông báo lỗi */}
        {errorMessage && (
          <div className="mb-4 rounded-xl bg-red-50 p-3 text-lg text-red-600">{errorMessage}</div>
        )}

        {/* Chuyển đổi giữa 2 tab: Đăng nhập và Đăng ký */}
        {step !== "confirm_code" && (
          <div className="mb-6 flex rounded-xl bg-gray-100 p-1">
            <button
              onClick={() => {
                setStep("login");
                setErrorMessage(null);
              }}
              className={`flex-1 rounded-lg py-2 text-lg font-semibold transition cursor-pointer ${
                step === "login"
                  ? "bg-white text-gray-800 shadow-sm"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              Đăng nhập
            </button>
            <button
              onClick={() => {
                setStep("signup");
                setErrorMessage(null);
              }}
              className={`flex-1 rounded-lg py-2 text-lg font-semibold transition cursor-pointer ${
                step === "signup"
                  ? "bg-white text-gray-800 shadow-sm"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              Đăng ký tài khoản
            </button>
          </div>
        )}

        {/* FORM 1: ĐĂNG NHẬP */}
        {step === "login" && (
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-lg font-semibold text-gray-700">
                Địa chỉ Email:
              </label>
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-gray-300 p-2.5 text-lg text-gray-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-lg font-semibold text-gray-700">Mật khẩu:</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-gray-300 p-2.5 text-lg text-gray-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-xl bg-blue-600 py-3 text-lg font-semibold text-white shadow-md hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"
            >
              {isLoading ? "Đang xử lý..." : "Đăng nhập ngay"}
            </button>
          </form>
        )}

        {/* FORM 2: ĐĂNG KÝ */}
        {step === "signup" && (
          <form onSubmit={handleEmailSignUp} className="space-y-4">
            <div>
              <label className="mb-1 block text-lg font-semibold text-gray-700">
                Địa chỉ Email:
              </label>
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-gray-300 p-2.5 text-lg text-gray-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-lg font-semibold text-gray-700">Mật khẩu:</label>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Tối thiểu 8 ký tự, có số và ký tự đặc biệt"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-gray-300 p-2.5 text-lg text-gray-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-xl bg-blue-600 py-3 text-lg font-semibold text-white shadow-md hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"
            >
              {isLoading ? "Đang gửi mã..." : "Tạo tài khoản"}
            </button>
          </form>
        )}

        {/* FORM 3: NHẬP MÃ XÁC NHẬN OTP */}
        {step === "confirm_code" && (
          <form onSubmit={handleConfirmOtp} className="space-y-4">
            <div>
              <label className="mb-1 block text-lg font-semibold text-gray-700">
                Nhập mã 6 chữ số gửi tới {email}:
              </label>
              <input
                type="text"
                required
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="w-full rounded-xl border border-gray-300 p-2.5 text-center text-lg font-mono tracking-widest text-gray-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-xl bg-green-600 py-3 text-lg font-semibold text-white shadow-md hover:bg-green-700 disabled:opacity-50 transition cursor-pointer"
            >
              {isLoading ? "Đang xác thực..." : "Xác nhận kích hoạt tài khoản"}
            </button>

            <button
              type="button"
              onClick={() => setStep("login")}
              className="w-full text-center text-lg text-gray-500 hover:underline"
            >
              ← Quay lại Đăng nhập
            </button>
          </form>
        )}

        {/* ĐƯỜNG KẺ NGĂN CÁCH VÀ NÚT ĐĂNG NHẬP GOOGLE */}
        {step !== "confirm_code" && (
          <div className="mt-6 border-t border-gray-200 pt-6">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-gray-300 bg-white py-2.5 text-lg font-semibold text-gray-700 shadow-sm hover:bg-gray-50 transition cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              Đăng nhập bằng tài khoản Google
            </button>
            <p className="mt-2 text-center text-[11px] text-gray-400">
              Hệ thống tự động gộp tài khoản nếu cùng địa chỉ email.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
