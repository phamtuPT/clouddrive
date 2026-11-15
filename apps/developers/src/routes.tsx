import { Navigate, createBrowserRouter } from "react-router";
import { Shell } from "./components/Shell";
import { ChangelogPage } from "./pages/Changelog";
import { DocsPage } from "./pages/Docs";
import { HomePage } from "./pages/Home";
import { NotFoundPage } from "./pages/NotFound";
import { ReferencePage } from "./pages/Reference";
import { SdkPage } from "./pages/Sdk";

export const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/docs", element: <DocsPage /> },
      { path: "/reference", element: <ReferencePage /> },
      { path: "/sdk", element: <SdkPage /> },
      { path: "/changelog", element: <ChangelogPage /> },
      // Developer Console: dự án, khoá API, tệp của dự án. Cần đăng nhập, tải riêng để các trang tài liệu
      // không kéo theo Amplify
      {
        path: "/console/*",
        lazy: async () => ({ Component: (await import("./console/ConsoleApp")).ConsoleApp }),
      },
      // Đường dẫn cũ của trang khoá API
      { path: "/keys", element: <Navigate to="/console" replace /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
