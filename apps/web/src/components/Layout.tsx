// Import các component điều hướng từ thư viện React Router
import { NavLink, Outlet, useNavigate } from "react-router";
// Import hàm đăng xuất từ AWS Amplify Auth
import { signOut } from "aws-amplify/auth";
// Import thanh hiển thị hạn mức dung lượng
import { QuotaBar } from "../features/quota/QuotaBar";
// Import cấu hình hệ thống
import { config } from "../config";

import { UserProfileSection } from "./UserProfileSection";

// Danh sách các mục điều hướng trên thanh menu bên trái (Sidebar)
const NAV = [
  { to: "/", label: "📁 Drive của tôi" },
  { to: "/shared", label: "🔗 Đã chia sẻ" },
  { to: "/trash", label: "🗑️ Thùng rác" },
  { to: "/developer", label: "⚡ Developer" },
];

/**
 * Bố cục tổng thể (Layout) phong cách Google Drive:
 * - Bên trái: Thanh điều hướng (Sidebar), thông tin hạn mức dung lượng (Quota) và nút Đăng xuất
 * - Bên phải: Khu vực hiển thị nội dung của từng trang thông qua thẻ <Outlet />
 */
export function Layout() {
  // Khởi tạo hàm điều hướng
  const navigate = useNavigate();

  // Hàm xử lý khi người dùng bấm nút Đăng xuất
  const handleSignOut = async () => {
    // Nếu chạy chế độ mock dữ liệu
    if (config.useMock) {
      navigate("/login");
      return;
    }
    try {
      // Gọi hàm đăng xuất của AWS Cognito
      await signOut();
      // Chuyển về màn hình đăng nhập
      navigate("/login");
    } catch {
      navigate("/login");
    }
  };

  return (
    // Khung chứa toàn bộ ứng dụng trải dài tối thiểu bằng chiều cao màn hình
    <div className="flex min-h-screen bg-gray-50">
      {/* 1. THANH ĐIỀU HƯỚNG BÊN TRÁI (SIDEBAR) */}
      <aside className="flex w-64 flex-col gap-1 border-r border-gray-200 bg-white p-4 select-none">
        {/* Logo và thương hiệu CloudDrive */}
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white font-bold shadow-sm">
            ☁️
          </div>
          <div>
            <h1 className="text-base font-bold text-gray-800 leading-tight">CloudDrive</h1>
            <p className="text-[10px] text-gray-400">Serverless Cloud Storage</p>
          </div>
        </div>

        {/* Danh sách các liên kết trang */}
        <nav className="space-y-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `flex items-center rounded-xl px-3.5 py-2.5 text-lg font-medium transition ${
                  isActive
                    ? "bg-blue-50 font-semibold text-blue-700 shadow-xs"
                    : "text-gray-600 hover:bg-gray-100"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Khu vực chân thanh bên: Hiển thị thanh dung lượng Quota, Avatar tài khoản và nút Đăng xuất */}
        <div className="mt-auto border-t border-gray-100 pt-4 space-y-3">
          {/* Thanh hiển thị dung lượng tài khoản */}
          <QuotaBar />

          {/* Avatar và thông tin tài khoản người dùng (khoanh đỏ) */}
          <UserProfileSection />

          {/* Nút đăng xuất */}
          <button
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-gray-200 py-2 text-sm font-medium text-gray-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition cursor-pointer"
          >
            Đăng xuất ↩
          </button>
        </div>
      </aside>

      {/* 2. KHU VỰC NỘI DUNG CHÍNH (MAIN CONTENT) */}
      <main className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
