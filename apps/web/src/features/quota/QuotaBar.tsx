import { useState } from "react";
import { Link } from "react-router";
// Import hằng số ngưỡng cảnh báo dung lượng (90%) từ contracts
import { QUOTA_WARNING_PERCENT } from "@clouddrive/contracts";
// Import hook useQuery từ TanStack Query để truy vấn dữ liệu từ máy chủ
import { useQuery } from "@tanstack/react-query";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import hàm định dạng byte thành chuỗi KB, MB, GB dễ đọc
import { formatBytes } from "../../lib/format";
import { Icon } from "../../components/Icon";
import { useI18n } from "../../lib/i18n";

/**
 * Thành phần hiển thị thanh tiến trình hạn mức lưu trữ (Quota) ở góc dưới thanh Sidebar (Tính năng F12 - T09w)
 */
export function QuotaBar() {
  const { t, lang } = useI18n();
  // Gửi yêu cầu GET /me/usage để lấy thông tin dung lượng đã dùng của tài khoản
  const { data, isLoading, error } = useQuery({
    queryKey: ["usage"],
    queryFn: () => unwrap(api.GET("/me/usage")),
  });

  // Kiểm tra xem dung lượng đã đạt ngưỡng cảnh báo >= 90% hay chưa
  const warn = data ? data.percent >= QUOTA_WARNING_PERCENT : false;

  // Luôn hiển thị khung thanh: khi đang tải hoặc API lỗi thì để trống và ghi rõ trạng thái
  return (
    <div className="border border-line bg-canvas p-3 text-xs text-ink-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-display text-[11px] font-semibold tracking-[0.12em] text-ink uppercase">
          <Icon name="harddrive" size={14} /> {t("quota.storageTitle")}
        </span>
        <span className="font-mono text-[11px]">
          {data ? `${data.percent.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}%` : "—"}
        </span>
      </div>

      {/* Khung thanh tiến trình dung lượng */}
      <div className="mb-1.5 h-2 overflow-hidden border border-line bg-muted">
        {data ? (
          <div
            // Vượt ngưỡng 90% thì thanh chuyển sang vạch chéo để cảnh báo (thay cho màu đỏ)
            className={`h-full transition-all duration-300 ${warn ? "stripes" : "bg-ink"}`}
            // Thiết lập chiều rộng thanh theo tỉ lệ phần trăm (tối thiểu 2% để luôn thấy vạch, tối đa 100%)
            style={{ width: `${Math.max(2, Math.min(100, data.percent))}%` }}
          />
        ) : (
          isLoading && <div className="h-full w-1/3 animate-pulse bg-line-strong" />
        )}
      </div>

      {/* Dòng chữ mô tả chi tiết số byte đã dùng trên tổng hạn mức (ví dụ: 120 MB / 1 GB) */}
      <p className="text-[11px] text-ink-3" title={error?.message}>
        {data
          ? `${t("quota.used")} ${formatBytes(data.usedBytes)} / ${formatBytes(data.quotaBytes)}`
          : isLoading
            ? t("common.loading")
            : "—"}
      </p>

      {/* Cảnh báo khi dung lượng sắp đầy */}
      {warn && (
        <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-ink">
          <Icon name="alert" size={12} /> {t("quota.almostFull")}!
        </p>
      )}
    </div>
  );
}

/** Banner đầu trang khi dung lượng vượt ngưỡng cảnh báo; có thể ẩn trong phiên làm việc */
export function QuotaBanner() {
  const { t, lang } = useI18n();
  const [dismissed, setDismissed] = useState(false);
  const { data } = useQuery({
    queryKey: ["usage"],
    queryFn: () => unwrap(api.GET("/me/usage")),
  });

  if (!data || dismissed || data.percent < QUOTA_WARNING_PERCENT) return null;

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-ink bg-surface px-4 py-3 text-sm">
      <span className="flex h-8 w-8 items-center justify-center bg-ink text-inverse">
        <Icon name="alert" size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">
          {t("quota.almostFull")} ({data.percent.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}
          %)
        </p>
        <p className="text-ink-2">{t("quota.almostFullDesc")}</p>
      </div>
      <Link to="/trash" className="btn btn-primary btn-sm">
        {t("quota.manageTrash")}
      </Link>
      <button
        onClick={() => setDismissed(true)}
        className="icon-btn"
        aria-label={t("common.close")}
      >
        <Icon name="x" />
      </button>
    </div>
  );
}
