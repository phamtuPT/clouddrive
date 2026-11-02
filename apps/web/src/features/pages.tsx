import { Icon } from "../components/Icon";
import { useI18n } from "../lib/i18n";

// Xuất khẩu trang Đã chia sẻ từ thư mục shares
export { SharedPage } from "./shares/SharedPage";

// Xuất khẩu trang Thùng rác từ thư mục trash
export { TrashPage } from "./trash/TrashPage";

// Xuất khẩu trang Developer Console từ thư mục developer
export { DeveloperPage } from "./developer/DeveloperPage";

// /developer/docs cũ: tài liệu đã chuyển sang cổng developers.clouddrive.io.vn
export { DeveloperDocsRedirect } from "./developer/DeveloperDocsRedirect";

// Xuất khẩu trang Đăng nhập từ thư mục auth
export { LoginPage } from "./auth/LoginPage";

// Xuất khẩu trang Tải tệp công khai cho người nhận link /s/:id
export { PublicSharePage } from "./public-share/PublicSharePage";

// Component thông báo khi người dùng truy cập vào đường dẫn không tồn tại (Lỗi 404)
export function NotFoundPage() {
  const { lang, t } = useI18n();
  return (
    <div className="dot-grid flex min-h-screen flex-col items-center justify-center bg-canvas p-8 text-center">
      <p className="font-mono text-[120px] leading-none font-bold tracking-tighter text-ink">404</p>
      <h2 className="mt-4 text-xl font-semibold text-ink">
        {lang === "vi" ? "Không tìm thấy trang" : "Page not found"}
      </h2>
      <p className="mt-2 max-w-sm text-sm text-ink-2">
        {lang === "vi"
          ? "Đường dẫn bạn yêu cầu không tồn tại hoặc đã được chuyển sang vị trí khác."
          : "The requested page does not exist or has been moved to another location."}
      </p>
      <a href="/" className="btn btn-primary mt-6">
        <Icon name="arrowLeft" />{" "}
        {lang === "vi" ? "Về Drive của tôi" : `Back to ${t("nav.myDrive")}`}
      </a>
    </div>
  );
}
