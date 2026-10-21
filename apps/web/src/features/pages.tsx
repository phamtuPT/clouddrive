// Xuất khẩu trang Đã chia sẻ từ thư mục shares
export { SharedPage } from "./shares/SharedPage";

// Xuất khẩu trang Thùng rác từ thư mục trash
export { TrashPage } from "./trash/TrashPage";

// Xuất khẩu trang Developer Console từ thư mục developer
export { DeveloperPage } from "./developer/DeveloperPage";

// Xuất khẩu trang Tài liệu Swagger API từ thư mục docs
export { ApiDocsPage } from "./docs/ApiDocsPage";

// Xuất khẩu trang Đăng nhập từ thư mục auth
export { LoginPage } from "./auth/LoginPage";

// Xuất khẩu trang Tải tệp công khai cho người nhận link /s/:id
export { PublicSharePage } from "./public-share/PublicSharePage";

// Component thông báo khi người dùng truy cập vào đường dẫn không tồn tại (Lỗi 404)
export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-8 text-center">
      <div className="text-6xl mb-4">🔍</div>
      <h2 className="text-xl font-bold text-gray-800">Không tìm thấy trang (404)</h2>
      <p className="mt-2 text-lg text-gray-500 max-w-sm">
        Đường dẫn bạn yêu cầu không tồn tại hoặc đã được chuyển sang vị trí khác.
      </p>
      <a
        href="/"
        className="mt-6 rounded-lg bg-blue-600 px-4 py-2 text-lg font-semibold text-white hover:bg-blue-700 transition"
      >
        Về trang chủ Drive của tôi
      </a>
    </div>
  );
}
