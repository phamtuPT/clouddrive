import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { configureAuth } from "./auth/amplify";
import { config } from "./config";
import { ThemeProvider } from "./lib/theme";
import { I18nProvider } from "./lib/i18n";
import "./index.css";
import { router } from "./routes";

async function enableMocking() {
  // import.meta.env.DEV đứng đầu để bản build loại bỏ hẳn MSW
  if (!import.meta.env.DEV || !config.useMock) return;
  const { network } = await import("virtual:msw");
  const { handlers } = await import("./mocks/handlers");
  network.configure({ handlers });
  await network.enable();
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 10_000 } },
});

configureAuth();
await enableMocking();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nProvider>
          <RouterProvider router={router} />
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
);
