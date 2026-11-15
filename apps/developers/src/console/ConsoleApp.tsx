// Developer Console (/console): đăng nhập bằng tài khoản CloudDrive, quản lý dự án, khoá API, tệp của dự án.
// Tải riêng (lazy) để các trang tài liệu của cổng không kéo theo Amplify và React Query.
import { useCallback, useRef, useState } from "react";
import { Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toast } from "@web/components/ui";
import { I18nProvider } from "@web/lib/i18n";
import { configureAuth } from "../auth";
import { ProjectPage } from "./ProjectPage";
import { ProjectsPage } from "./ProjectsPage";
import { AccountSync, RequireSignIn, SyncLanguage } from "./session";

// Cognito chỉ cần cho console; cấu hình ngay khi module được tải để Amplify bắt ?code=… khi quay về từ
// Hosted UI
configureAuth();

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 3500);
  }, []);
  return { message, show };
}

export function ConsoleApp() {
  const toast = useToast();
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <SyncLanguage />
        <Toast message={toast.message} />
        <div className="mx-auto max-w-6xl px-4 py-8">
          <RequireSignIn>
            {(email) => (
              <>
                <AccountSync email={email} />
                <Routes>
                  <Route index element={<ProjectsPage onToast={toast.show} />} />
                  <Route path=":projectId" element={<ProjectPage onToast={toast.show} />} />
                </Routes>
              </>
            )}
          </RequireSignIn>
        </div>
      </I18nProvider>
    </QueryClientProvider>
  );
}
