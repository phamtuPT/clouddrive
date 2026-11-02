import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router";
import { Hub } from "aws-amplify/utils";
import { config } from "../config";
import { getIdToken } from "./amplify";

/**
 * Chặn trang khi chưa đăng nhập. Chạy mock thì cho qua luôn.
 * Quay về từ Google (?code=…): chờ Amplify đổi mã lấy token xong (sự kiện Hub) rồi mới quyết định,
 * nếu không sẽ đẩy nhầm về /login trong khi phiên đăng nhập vừa được tạo.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "in" | "out">(config.useMock ? "in" : "checking");
  // Lỗi khi quay về từ Google (vd. lần đầu gộp tài khoản) — chuyển cho trang đăng nhập xử lý
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (config.useMock) return;
    let active = true;
    const check = () => getIdToken().then((token) => active && setState(token ? "in" : "out"));
    const stop = Hub.listen("auth", ({ payload }) => {
      if (payload.event === "signInWithRedirect" || payload.event === "signedIn") void check();
      if (payload.event === "signInWithRedirect_failure") {
        setAuthError((payload.data?.error as Error | undefined)?.message ?? null);
        setState("out");
      }
      if (payload.event === "signedOut") setState("out");
    });
    const params = new URLSearchParams(window.location.search);
    const isOAuthCallback = params.has("code") || params.has("error");
    if (!isOAuthCallback) void check();
    // Lưới an toàn: sự kiện không tới (mã hết hạn, đã dùng) thì vẫn kiểm tra sau ít giây
    const fallback = isOAuthCallback ? setTimeout(() => void check(), 8000) : undefined;
    return () => {
      active = false;
      stop();
      clearTimeout(fallback);
    };
  }, []);

  if (state === "checking") {
    const isEn = typeof window !== "undefined" && localStorage.getItem("cd_lang") === "en";
    return (
      <p className="p-8 text-sm text-ink-3">
        {isEn ? "Checking authentication…" : "Đang kiểm tra đăng nhập…"}
      </p>
    );
  }
  if (state === "out") return <Navigate to="/login" replace state={{ authError }} />;
  return <>{children}</>;
}
