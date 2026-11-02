// Import hàm tạo bộ định tuyến từ thư viện React Router
import { createBrowserRouter } from "react-router";
// Import component bảo vệ trang RequireAuth (bắt buộc đăng nhập mới được vào)
import { RequireAuth } from "./auth/RequireAuth";
// Import khung bố cục chung Layout (có sidebar và thanh quota)
import { Layout } from "./components/Layout";
// Import trang quản lý tệp chính
import { FilesPage } from "./features/files/FilesPage";
// Import các trang tính năng từ thư mục pages
import {
  DeveloperDocsRedirect,
  DeveloperPage,
  LoginPage,
  NotFoundPage,
  PublicSharePage,
  SharedPage,
  TrashPage,
} from "./features/pages";

// Khởi tạo bảng định tuyến các đường dẫn URL cho toàn bộ ứng dụng Web SPA
export const router = createBrowserRouter([
  // Tuyến đường đăng nhập: cho phép truy cập tự do mà không cần đăng nhập trước
  { path: "/login", element: <LoginPage /> },

  // Tuyến đường tải tệp công khai /s/:id dành cho người nhận liên kết: không cần tài khoản
  { path: "/s/:id", element: <PublicSharePage /> },

  // Nhóm các tuyến đường nội bộ bên trong hệ thống: được bảo vệ bởi RequireAuth
  {
    element: (
      <RequireAuth>
        {/* Khung giao diện có thanh điều hướng bên trái và thanh hạn mức dung lượng */}
        <Layout />
      </RequireAuth>
    ),
    children: [
      // Trang chủ: xem danh sách tệp tại thư mục gốc ("Drive của tôi")
      { path: "/", element: <FilesPage /> },

      // Trang thư mục con: xem nội dung bên trong thư mục có id cụ thể
      { path: "/folders/:id", element: <FilesPage /> },

      // Trang quản lý các liên kết đã chia sẻ của người dùng
      { path: "/shared", element: <SharedPage /> },

      // Trang Thùng rác: xem các mục đã xoá và thực hiện khôi phục
      { path: "/trash", element: <TrashPage /> },

      // Trang Developer Console: tạo khoá API và theo dõi biểu đồ 30 ngày
      { path: "/developer", element: <DeveloperPage /> },

      // Đường dẫn cũ của trang tài liệu API: chuyển sang cổng developer
      { path: "/developer/docs", element: <DeveloperDocsRedirect /> },
    ],
  },

  // Tuyến đường bắt tất cả các đường dẫn không hợp lệ khác và hiển thị trang lỗi 404
  { path: "*", element: <NotFoundPage /> },
]);
