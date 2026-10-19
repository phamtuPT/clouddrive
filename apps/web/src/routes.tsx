import { createBrowserRouter } from "react-router";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/Layout";
import { FilesPage } from "./features/files/FilesPage";
import {
  ApiDocsPage,
  DeveloperPage,
  LoginPage,
  NotFoundPage,
  PublicSharePage,
  SharedPage,
  TrashPage,
} from "./features/pages";

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  // Trang người nhận link: không cần đăng nhập
  { path: "/s/:id", element: <PublicSharePage /> },
  {
    element: (
      <RequireAuth>
        <Layout />
      </RequireAuth>
    ),
    children: [
      { path: "/", element: <FilesPage /> },
      { path: "/folders/:id", element: <FilesPage /> },
      { path: "/shared", element: <SharedPage /> },
      { path: "/trash", element: <TrashPage /> },
      { path: "/developer", element: <DeveloperPage /> },
      { path: "/developer/docs", element: <ApiDocsPage /> },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);
