// Import React hook
import { useEffect, useState } from "react";
// Import các component điều hướng từ thư viện React Router
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
// Import hàm đăng xuất từ AWS Amplify Auth
import { signOut } from "aws-amplify/auth";
// Import thanh hiển thị hạn mức dung lượng
import { QuotaBanner, QuotaBar } from "../features/quota/QuotaBar";
// Import cấu hình hệ thống
import { config } from "../config";

import { Icon, type IconName } from "./Icon";
import { SettingsDropdown } from "./SettingsDropdown";
import { UserProfileSection } from "./UserProfileSection";

// Danh sách các mục điều hướng trên thanh menu bên trái (Sidebar)
const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Drive của tôi", icon: "harddrive" },
  { to: "/shared", label: "Đã chia sẻ", icon: "link" },
  { to: "/trash", label: "Thùng rác", icon: "trash" },
  // Developer nằm trong menu tài khoản (UserProfileSection), dẫn sang cổng developer
];

/** Nhãn môi trường (DEV / LOCAL) cạnh logo; prod không hiện */
export function StageBadge() {
  return <span className="badge badge-solid">{config.stage}</span>;
}

/** Logo đơn sắc: ô vuông đen chứa đám mây trắng */
export function Logo({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center bg-ink text-inverse">
        <Icon name="cloud" size={18} strokeWidth={2} />
      </div>
      <div className="leading-tight">
        <p className="flex items-center gap-1.5 font-display text-base font-extrabold tracking-tight text-ink">
          <span>
            CloudDrive<span className="text-ink-3">.</span>
          </span>
          {/* Dev và prod là hai hệ thống riêng (dữ liệu, tài khoản, API key) nên đánh dấu rõ */}
          {config.stage !== "prod" && <StageBadge />}
        </p>
        {subtitle && (
          <p className="font-mono text-[10px] tracking-wider text-ink-3 uppercase">
            serverless storage
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Bố cục tổng thể (Layout) phong cách Google Drive:
 * - Bên trái: Thanh điều hướng (Sidebar), thông tin hạn mức dung lượng (Quota)
 * - Bên phải: Thanh trên cùng (nút Cài đặt, avatar tài khoản + Đăng xuất) và khu vực nội dung từng trang qua thẻ <Outlet />
 * Trên màn hình nhỏ, sidebar thu thành ngăn kéo mở bằng nút ☰.
 */
export function Layout() {
  // Khởi tạo hàm điều hướng
  const navigate = useNavigate();
  const location = useLocation();
  // Trạng thái mở ngăn kéo sidebar trên điện thoại
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Đóng ngăn kéo mỗi khi chuyển trang
  useEffect(() => setDrawerOpen(false), [location.pathname]);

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
    <div className="flex min-h-screen bg-canvas">
      {/* Lớp phủ khi mở ngăn kéo trên điện thoại */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* 1. THANH ĐIỀU HƯỚNG BÊN TRÁI (SIDEBAR) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface px-3 py-4 transition-transform select-none md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Logo và thương hiệu CloudDrive */}
        <div className="mb-6 px-2">
          <Logo />
        </div>

        {/* Danh sách các liên kết trang */}
        <p className="mb-2 px-3 font-mono text-[10px] tracking-widest text-ink-3 uppercase">
          {"// Điều hướng"}
        </p>
        <nav className="space-y-0.5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `flex items-center gap-3 border-l-2 px-3 py-2 text-sm transition ${
                  isActive
                    ? "border-ink bg-muted font-semibold text-ink"
                    : "border-transparent text-ink-2 hover:border-line-strong hover:bg-muted/50 hover:text-ink"
                }`
              }
            >
              <Icon name={item.icon} size={17} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Khu vực chân thanh bên: thanh dung lượng Quota (tài khoản + Đăng xuất nằm ở góc trên phải) */}
        <div className="mt-auto px-1 pt-4">
          <QuotaBar />
        </div>
      </aside>

      {/* 2. KHU VỰC NỘI DUNG CHÍNH (MAIN CONTENT) */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Thanh trên cùng: nút mở menu (điện thoại) và nút Cài đặt */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur md:justify-end md:px-8">
          <button
            className="icon-btn md:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label="Mở menu"
          >
            <Icon name="menu" size={18} />
          </button>
          <div className="md:hidden">
            <Logo subtitle={false} />
          </div>
          <div className="flex items-center gap-2">
            <SettingsDropdown />
            {/* Avatar tài khoản: menu Chỉnh sửa hồ sơ / Đăng xuất */}
            <UserProfileSection onSignOut={handleSignOut} />
          </div>
        </header>

        <main className="dot-grid flex-1 px-4 py-6 md:px-8 md:py-8">
          {/* Nội dung trải hết chiều rộng (không căn giữa) để không thừa khoảng trống hai bên trên màn rộng */}
          <div className="w-full">
            {/* Cảnh báo khi dung lượng vượt 90% */}
            <QuotaBanner />
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
