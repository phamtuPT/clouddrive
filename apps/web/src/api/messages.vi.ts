import type { ErrorCode } from "@clouddrive/contracts";

/** Mã lỗi API → câu tiếng Việt hiển thị cho người dùng (mục 5.4). Thiếu mã nào TypeScript sẽ báo lỗi. */
export const errorMessages: Record<ErrorCode, string> = {
  VALIDATION_ERROR: "Dữ liệu nhập chưa hợp lệ.",
  UNAUTHORIZED: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.",
  SHARE_PASSWORD_REQUIRED: "Link này cần mật khẩu.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  SHARE_PASSWORD_INVALID: "Mật khẩu không đúng.",
  NOT_FOUND: "Không tìm thấy tệp hoặc thư mục.",
  INVALID_MOVE: "Không thể di chuyển thư mục vào chính nó hoặc thư mục con.",
  NODE_BUSY: "Tệp đang được chuyển kho, vui lòng thử lại sau ít phút.",
  UPLOAD_INCOMPLETE: "Tệp chưa tải lên xong.",
  API_KEY_LIMIT: "Dự án đã có 5 khoá API đang hoạt động. Hãy thu hồi bớt trước khi tạo khoá mới.",
  PROJECT_LIMIT: "Bạn đã có 5 dự án. Hãy xoá bớt dự án không dùng trước khi tạo dự án mới.",
  PROJECT_NOT_EMPTY:
    "Dự án vẫn còn tệp. Hãy xoá hết tệp (kể cả trong thùng rác) trước khi xoá dự án.",
  SHARE_EXPIRED: "Link đã hết hạn.",
  SHARE_EXHAUSTED: "Link đã hết lượt tải.",
  SHARE_REVOKED: "Link đã bị thu hồi hoặc tệp đã bị xoá.",
  STORAGE_QUOTA_EXCEEDED: "Không đủ dung lượng. Hãy xoá bớt tệp hoặc dọn thùng rác.",
  FILE_TOO_LARGE: "Tệp vượt quá 1 GB.",
  SIZE_MISMATCH: "Kích thước tệp không khớp, vui lòng tải lại.",
  VISIBILITY_SIZE_LIMIT: "Chỉ đổi chế độ được với tệp nhỏ hơn 200 MB.",
  TREE_TOO_LARGE: "Thư mục quá lớn (hơn 1.000 mục), hãy xoá từng phần.",
  RATE_LIMITED: "Bạn thao tác quá nhanh, vui lòng thử lại sau giây lát.",
  API_QUOTA_EXCEEDED: "Đã hết hạn mức gọi API của tháng này.",
  SHARE_LOCKED: "Nhập sai mật khẩu quá nhiều lần, thử lại sau 15 phút.",
  INTERNAL_ERROR: "Hệ thống gặp lỗi, vui lòng thử lại.",
  NOT_IMPLEMENTED: "Tính năng này đang được phát triển.",
};
