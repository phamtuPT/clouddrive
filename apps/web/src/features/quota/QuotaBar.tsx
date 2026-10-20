// Import hằng số ngưỡng cảnh báo dung lượng (90%) từ contracts
import { QUOTA_WARNING_PERCENT } from "@clouddrive/contracts";
// Import hook useQuery từ TanStack Query để truy vấn dữ liệu từ máy chủ
import { useQuery } from "@tanstack/react-query";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import hàm định dạng byte thành chuỗi KB, MB, GB dễ đọc
import { formatBytes } from "../../lib/format";

/**
 * Thành phần hiển thị thanh tiến trình hạn mức lưu trữ (Quota) ở góc dưới thanh Sidebar (Tính năng F12 - T09w)
 */
export function QuotaBar() {
  // Gửi yêu cầu GET /me/usage để lấy thông tin dung lượng đã dùng của tài khoản
  const { data } = useQuery({
    queryKey: ["usage"],
    queryFn: () => unwrap(api.GET("/me/usage")),
  });

  // Nếu dữ liệu chưa tải xong thì không hiển thị gì
  if (!data) return null;

  // Kiểm tra xem dung lượng đã đạt ngưỡng cảnh báo >= 90% hay chưa
  const warn = data.percent >= QUOTA_WARNING_PERCENT;

  return (
    <div className="text-xs text-gray-600">
      {/* Khung thanh tiến trình dung lượng */}
      <div className="mb-1 h-2 overflow-hidden rounded-full bg-gray-200">
        <div
          // Nếu vượt quá 90% thì đổi thành màu đỏ cảnh báo, ngược lại màu xanh dương
          className={`h-full transition-all duration-300 ${warn ? "bg-red-500" : "bg-blue-600"}`}
          // Thiết lập chiều rộng thanh theo tỉ lệ phần trăm (tối đa 100%)
          style={{ width: `${Math.min(100, data.percent)}%` }}
        />
      </div>

      {/* Dòng chữ mô tả chi tiết số byte đã dùng trên tổng hạn mức (ví dụ: 120 MB / 1 GB) */}
      <div className="flex justify-between text-[11px] text-gray-500">
        <span>Đã dùng {formatBytes(data.usedBytes)}</span>
        <span>/ {formatBytes(data.quotaBytes)}</span>
      </div>

      {/* Cảnh báo khi dung lượng sắp đầy */}
      {warn && (
        <p className="mt-1 text-[10px] text-red-500 font-medium">
          ⚠️ Dung lượng đã sử dụng hơn 90%!
        </p>
      )}
    </div>
  );
}
