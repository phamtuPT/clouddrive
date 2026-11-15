// Con số dùng chung cho backend, web và SDK.
// Không ai được tự viết lại các giá trị này ở chỗ khác.

const MB = 1024 * 1024;
const GB = 1024 * MB;

/** Kích thước mỗi phần multipart. R2 bắt buộc mọi phần (trừ phần cuối) cùng kích thước. */
export const PART_SIZE = 10 * MB;
/** Tệp lớn hơn ngưỡng này thì dùng multipart. */
export const MULTIPART_THRESHOLD = 100 * MB;
/** Kích thước tối đa một tệp. */
export const MAX_FILE_SIZE = 1 * GB;
/** Hạn mức dung lượng mặc định mỗi tài khoản (tính cả thùng rác). */
export const DEFAULT_QUOTA_BYTES = 1 * GB;
/** Ngưỡng cảnh báo dung lượng trên giao diện (%). */
export const QUOTA_WARNING_PERCENT = 90;
/** Đổi chế độ công khai ↔ riêng tư chỉ cho tệp nhỏ hơn hoặc bằng ngưỡng này. */
export const VISIBILITY_MOVE_LIMIT = 200 * MB;
/** Chỉ tạo thumbnail cho ảnh nhỏ hơn hoặc bằng ngưỡng này. */
export const THUMBNAIL_MAX_SOURCE = 20 * MB;
export const THUMBNAIL_WIDTH = 200;

/** Số phần upload song song và số lần thử lại mỗi phần. */
export const UPLOAD_CONCURRENCY = 3;
export const UPLOAD_PART_RETRIES = 3;

/** Ảnh đại diện tự tải lên (JPEG/PNG/WebP). */
export const AVATAR_MAX_BYTES = 2 * MB;

/** Thời hạn URL đã ký (giây). */
export const PUT_URL_TTL_SECONDS = 60 * 60;
export const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;
export const THUMBNAIL_URL_TTL_SECONDS = 60 * 60;

/** Phân trang. */
export const PAGE_SIZE = 50;
/** Duyệt cây thư mục (xoá/khôi phục thư mục) tối đa bao nhiêu node. */
export const MAX_TREE_NODES = 1000;
/** Breadcrumb / kiểm tra tổ tiên đi ngược tối đa bao nhiêu cấp. */
export const MAX_DEPTH = 20;

/** Thùng rác tự xoá sau bao nhiêu ngày; upload pending bị dọn sau bao nhiêu giờ. */
export const TRASH_RETENTION_DAYS = 30;
export const PENDING_UPLOAD_TTL_HOURS = 24;

/** Link chia sẻ: TTL DynamoDB = hạn link + chừng này ngày; khoá sau N lần sai mật khẩu. */
export const SHARE_TTL_GRACE_DAYS = 7;
export const SHARE_MAX_FAILED_ATTEMPTS = 10;
export const SHARE_LOCK_MINUTES = 15;

/** Khoá API. */
export const API_KEY_PREFIX = "cd_live_";
export const MAX_ACTIVE_API_KEYS = 5;

/**
 * Dự án của developer: kho tệp, hạn mức (DEFAULT_QUOTA_BYTES) và khoá API riêng.
 * Kênh web gửi header PROJECT_HEADER để thao tác trên kho của một dự án.
 */
export const PROJECT_ID_PREFIX = "prj_";
export const MAX_PROJECTS = 5;
export const PROJECT_HEADER = "X-CloudDrive-Project";
