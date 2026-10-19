import { QUOTA_WARNING_PERCENT } from "@clouddrive/contracts";
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "../../api/client";
import { formatBytes } from "../../lib/format";

/** Thanh dung lượng ở góc dưới thanh bên (T09w). */
export function QuotaBar() {
  const { data } = useQuery({ queryKey: ["usage"], queryFn: () => unwrap(api.GET("/me/usage")) });
  if (!data) return null;

  const warn = data.percent >= QUOTA_WARNING_PERCENT;
  return (
    <div className="text-xs text-gray-600">
      <div className="mb-1 h-2 overflow-hidden rounded bg-gray-200">
        <div
          className={`h-full ${warn ? "bg-red-500" : "bg-blue-500"}`}
          style={{ width: `${Math.min(100, data.percent)}%` }}
        />
      </div>
      Đã dùng {formatBytes(data.usedBytes)} / {formatBytes(data.quotaBytes)}
    </div>
  );
}
