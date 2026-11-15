// Đăng nhập Developer Console bằng tài khoản CloudDrive (Hosted UI của Cognito, cùng user pool với web).
import { useEffect, useState, type ReactNode } from "react";
import { Hub } from "aws-amplify/utils";
import { Icon } from "@web/components/Icon";
import { useI18n } from "@web/lib/i18n";
import {
  authConfigured,
  currentEmail,
  getIdToken,
  signIn,
  signInWithGoogle,
  signOut,
} from "../auth";
import { config } from "../config";
import { useI18n as usePortalI18n } from "../lib/i18n";

/** Thành phần dùng chung từ web (Modal, useDialog, chuỗi developer.*) đọc ngôn ngữ đang chọn ở cổng */
export function SyncLanguage() {
  const { lang } = usePortalI18n();
  const { lang: webLang, setLang } = useI18n();
  useEffect(() => {
    if (webLang !== lang) setLang(lang);
  }, [lang, webLang, setLang]);
  return null;
}

function SignInCard({ error }: { error: string | null }) {
  const { lang } = usePortalI18n();
  const vi = lang === "vi";
  return (
    <div className="mx-auto max-w-md py-10">
      <div className="card p-6">
        <span className="mb-4 flex h-10 w-10 items-center justify-center bg-ink text-inverse">
          <Icon name="key" size={18} />
        </span>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
          {vi ? "Đăng nhập Developer Console" : "Sign in to Developer Console"}
        </h1>
        <p className="mt-2 text-sm text-ink-2">
          {vi
            ? "Dùng tài khoản CloudDrive của bạn để tạo dự án, lấy API key và quản lý tệp của ứng dụng. Tệp của dự án tách riêng khỏi Drive cá nhân."
            : "Use your CloudDrive account to create projects, get API keys and manage your app's files. Project files are kept apart from your personal Drive."}
        </p>
        {error && (
          <p className="alert alert-error mt-4 text-sm">
            <Icon name="alert" className="mt-0.5" /> {error}
          </p>
        )}
        <div className="mt-6 space-y-2">
          <button type="button" onClick={() => void signIn()} className="btn btn-primary w-full">
            <Icon name="lock" /> {vi ? "Đăng nhập bằng email" : "Sign in with email"}
          </button>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="btn btn-secondary w-full"
          >
            <Icon name="globe" /> {vi ? "Tiếp tục với Google" : "Continue with Google"}
          </button>
        </div>
        <p className="mt-5 text-xs text-ink-3">
          {vi ? "Chưa có tài khoản? " : "No account yet? "}
          <a href={`${config.appUrl}/login`} className="text-ink underline underline-offset-2">
            {vi ? "Đăng ký CloudDrive" : "Sign up for CloudDrive"}
          </a>
        </p>
      </div>
    </div>
  );
}

/** Chặn console khi chưa đăng nhập; quay về từ Hosted UI (?code=…) thì chờ Amplify đổi mã lấy token. */
export function RequireSignIn({ children }: { children: (email: string | null) => ReactNode }) {
  const { lang } = usePortalI18n();
  const [state, setState] = useState<"checking" | "in" | "out">(
    authConfigured ? "checking" : "out",
  );
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authConfigured) return;
    let active = true;
    const check = async () => {
      const token = await getIdToken();
      if (!active) return;
      setState(token ? "in" : "out");
      if (token) setEmail(await currentEmail());
    };
    const stop = Hub.listen("auth", ({ payload }) => {
      if (payload.event === "signInWithRedirect" || payload.event === "signedIn") void check();
      if (payload.event === "signInWithRedirect_failure") {
        setError((payload.data?.error as Error | undefined)?.message ?? null);
        setState("out");
      }
      if (payload.event === "signedOut") setState("out");
    });
    const params = new URLSearchParams(window.location.search);
    const isCallback = params.has("code") || params.has("error");
    if (!isCallback) void check();
    const fallback = isCallback ? setTimeout(() => void check(), 8000) : undefined;
    return () => {
      active = false;
      stop();
      clearTimeout(fallback);
    };
  }, []);

  if (state === "checking")
    return (
      <p className="py-10 text-sm text-ink-3">
        {lang === "vi" ? "Đang kiểm tra đăng nhập…" : "Checking sign-in…"}
      </p>
    );
  if (state === "out")
    return (
      <SignInCard
        error={
          error ??
          (authConfigured
            ? null
            : lang === "vi"
              ? "Cổng chưa được cấu hình Cognito (VITE_COGNITO_*)."
              : "Cognito is not configured for this portal (VITE_COGNITO_*).")
        }
      />
    );
  return <>{children(email)}</>;
}

/** Dòng tài khoản ở đầu console: email và nút đăng xuất */
export function AccountBar({ email }: { email: string | null }) {
  const { lang } = usePortalI18n();
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3 text-sm text-ink-2">
      <span className="font-mono text-xs tracking-wider text-ink-3 uppercase">
        Developer Console
      </span>
      <span className="flex min-w-0 items-center gap-3">
        <span className="truncate">{email}</span>
        <button type="button" onClick={() => void signOut()} className="btn btn-secondary btn-sm">
          <Icon name="logout" size={14} /> {lang === "vi" ? "Đăng xuất" : "Sign out"}
        </button>
      </span>
    </div>
  );
}
