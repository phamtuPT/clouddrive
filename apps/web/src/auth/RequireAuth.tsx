import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router";
import { config } from "../config";
import { getIdToken } from "./amplify";

/** Chặn trang khi chưa đăng nhập. Chạy mock thì cho qua luôn. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "in" | "out">(config.useMock ? "in" : "checking");

  useEffect(() => {
    if (config.useMock) return;
    getIdToken().then((token) => setState(token ? "in" : "out"));
  }, []);

  if (state === "checking")
    return <p className="p-8 text-sm text-ink-3">Đang kiểm tra đăng nhập…</p>;
  if (state === "out") return <Navigate to="/login" replace />;
  return <>{children}</>;
}
