// Import React và hook useState
import { useState } from "react";
// Import hook truy vấn và mutation từ TanStack Query
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { TrashItem, Usage } from "@clouddrive/contracts";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import hàm định dạng ngày tháng và dung lượng byte
import { formatDate, formatBytes } from "../../lib/format";
import { Icon, nodeIcon } from "../../components/Icon";
import { EmptyState, PageHeader, StatusLine, Toast, useDialog } from "../../components/ui";
import { useI18n } from "../../lib/i18n";

type TrashData = {
  items: TrashItem[];
  nextCursor?: string | null;
};

/**
 * Trang quản lý Thùng rác ("Thùng rác") - Phụ trách: Lợi (T09w)
 * Tự động dọn sạch các mục sau 30 ngày. Cho phép khôi phục hoặc xoá vĩnh viễn.
 */
export function TrashPage() {
  const { t, lang } = useI18n();
  // Lấy client quản lý cache
  const queryClient = useQueryClient();
  const dialog = useDialog();
  // Trạng thái thông báo Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Hàm hiển thị thông báo toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Truy vấn danh sách các mục trong thùng rác qua GET /trash
  const {
    data: trashItems,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["trash"],
    queryFn: () => unwrap(api.GET("/trash")),
  });

  // Mutation: Khôi phục mục đã xoá qua POST /trash/:id/restore với Optimistic Update
  const restoreMutation = useMutation({
    mutationFn: async ({ id }: { id: string; name: string }) => {
      return unwrap(
        api.POST("/trash/{id}/restore", {
          params: { path: { id } },
        }),
      );
    },
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: ["trash"] });
      await queryClient.cancelQueries({ queryKey: ["nodes"] });

      const previousTrash = queryClient.getQueryData<TrashData>(["trash"]);

      queryClient.setQueryData<TrashData>(["trash"], (old) => {
        if (!old?.items) return old;
        return {
          ...old,
          items: old.items.filter((item) => item.id !== id),
        };
      });

      return { previousTrash };
    },
    onError: (err: Error, _vars, context) => {
      if (context?.previousTrash) queryClient.setQueryData(["trash"], context.previousTrash);
      showToast(`${t("common.error")}: ${err.message}`);
    },
    onSuccess: () => {
      showToast(t("trash.restoreSuccess"));
      queryClient.invalidateQueries({ queryKey: ["trash"] });
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
  });

  // Mutation: Xoá vĩnh viễn mục qua DELETE /trash/:id với Optimistic Update
  const purgeMutation = useMutation({
    mutationFn: async ({ id }: { id: string; sizeBytes?: number }) => {
      return unwrap(
        api.DELETE("/trash/{id}", {
          params: { path: { id } },
        }),
      );
    },
    onMutate: async ({ id, sizeBytes }) => {
      // 1. Huỷ các refetch dở dang để tránh ghi đè dữ liệu lạc quan
      await queryClient.cancelQueries({ queryKey: ["trash"] });
      await queryClient.cancelQueries({ queryKey: ["usage"] });

      // 2. Snapshot dữ liệu hiện tại để rollback nếu gặp lỗi
      const previousTrash = queryClient.getQueryData<TrashData>(["trash"]);
      const previousUsage = queryClient.getQueryData<Usage>(["usage"]);

      // 3. Cập nhật lạc quan: Xoá ngay mục khỏi danh sách thùng rác trên UI
      queryClient.setQueryData<TrashData>(["trash"], (old) => {
        if (!old?.items) return old;
        return {
          ...old,
          items: old.items.filter((item) => item.id !== id),
        };
      });

      // 4. Cập nhật lạc quan: Trừ dung lượng trên QuotaBar ở góc trái dưới
      if (typeof sizeBytes === "number" && sizeBytes > 0) {
        queryClient.setQueryData<Usage>(["usage"], (old) => {
          if (!old) return old;
          const nextUsed = Math.max(0, (old.usedBytes ?? 0) - sizeBytes);
          const percent = old.quotaBytes ? Math.round((nextUsed / old.quotaBytes) * 100) : 0;
          return {
            ...old,
            usedBytes: nextUsed,
            percent,
          };
        });
      }

      return { previousTrash, previousUsage };
    },
    onError: (err: Error, _vars, context) => {
      // Rollback lại dữ liệu nếu API bị lỗi
      if (context?.previousTrash) queryClient.setQueryData(["trash"], context.previousTrash);
      if (context?.previousUsage) queryClient.setQueryData(["usage"], context.previousUsage);
      showToast(`${t("common.error")}: ${err.message}`);
    },
    onSuccess: () => {
      showToast(t("trash.purgeSuccess"));
      // Đợi background Lambda purge-job dọn dẹp hoàn tất rồi mới đồng bộ dữ liệu chính thức từ server
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["trash"] });
        queryClient.invalidateQueries({ queryKey: ["usage"] });
      }, 2000);
    },
  });

  // Xử lý xác nhận trước khi khôi phục
  const handleRestore = async (id: string, name: string) => {
    const ok = await dialog.confirm({
      title: `${t("common.restore")}?`,
      icon: "restore",
      message: (
        <>
          "{name}"{" "}
          {lang === "vi"
            ? "sẽ trở về thư mục cũ của nó."
            : "will be restored to its original folder."}
        </>
      ),
      confirmLabel: t("common.restore"),
    });
    if (ok) restoreMutation.mutate({ id, name });
  };

  // Xử lý xác nhận trước khi xoá vĩnh viễn
  const handlePurge = async (item: { id: string; name: string; sizeBytes?: number }) => {
    const ok = await dialog.confirm({
      title: `${t("common.permanentDelete")}?`,
      icon: "trash",
      message: (
        <>
          "{item.name}" {lang === "vi" ? "sẽ bị xoá vĩnh viễn." : "will be permanently deleted."}{" "}
          <b>{lang === "vi" ? "Không thể hoàn tác." : "This action cannot be undone."}</b>
        </>
      ),
      confirmLabel: t("common.permanentDelete"),
      danger: true,
    });
    if (ok) purgeMutation.mutate({ id: item.id, sizeBytes: item.sizeBytes });
  };

  return (
    <div>
      {dialog.element}
      {/* Thông báo Toast dạng popup nổi */}
      <Toast message={toastMessage} />

      {/* Tiêu đề trang */}
      <PageHeader title={t("trash.title")} description={t("trash.subtitle")} />

      {/* Trạng thái tải dữ liệu */}
      <StatusLine loading={isLoading && t("common.loading")} error={error} />

      {/* Khi thùng rác rỗng */}
      {trashItems?.items && trashItems.items.length === 0 && (
        <EmptyState icon="trash" title={t("trash.emptyTitle")} hint={t("trash.emptyDesc")} />
      )}

      {/* Danh sách các mục trong thùng rác */}
      {trashItems?.items && trashItems.items.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-3">{t("common.name")}</th>
                <th className="hidden px-4 py-3 sm:table-cell">{t("common.size")}</th>
                <th className="hidden px-4 py-3 md:table-cell">
                  {lang === "vi" ? "Thời điểm xoá" : "Deleted at"}
                </th>
                <th className="hidden px-4 py-3 sm:table-cell">
                  {lang === "vi" ? "Xoá hẳn vào" : "Purge after"}
                </th>
                <th className="px-4 py-3 text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {trashItems.items.map((item) => (
                <tr key={item.id} className="transition hover:bg-muted/50">
                  {/* Tên và biểu tượng */}
                  <td className="w-full max-w-0 px-4 py-3 sm:w-auto sm:max-w-none">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-dashed border-line-strong text-ink-3">
                        <Icon name={nodeIcon(item)} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink-2" title={item.name}>
                          {item.name}
                        </span>
                        {/* Điện thoại: dung lượng và ngày xoá hẳn hiện dưới tên */}
                        <span className="block text-xs text-ink-3 tabular-nums sm:hidden">
                          {item.sizeBytes !== undefined ? `${formatBytes(item.sizeBytes)} · ` : ""}
                          {lang === "vi" ? "xoá hẳn " : "purged "}
                          {formatDate(item.purgeAfter)}
                        </span>
                      </span>
                    </div>
                  </td>

                  {/* Kích thước */}
                  <td className="hidden px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums sm:table-cell">
                    {item.sizeBytes !== undefined ? formatBytes(item.sizeBytes) : "—"}
                  </td>

                  {/* Thời điểm đưa vào thùng rác */}
                  <td className="hidden px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums md:table-cell">
                    {formatDate(item.trashedAt)}
                  </td>

                  {/* Thời điểm bị dọn vĩnh viễn */}
                  <td className="hidden px-4 py-3 whitespace-nowrap text-ink-3 tabular-nums sm:table-cell">
                    {formatDate(item.purgeAfter)}
                  </td>

                  {/* Các nút Khôi phục và Xoá vĩnh viễn */}
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      {/* Nút Khôi phục (chỉ icon, tên hiện khi rê chuột) */}
                      <button
                        onClick={() => handleRestore(item.id, item.name)}
                        disabled={restoreMutation.isPending || purgeMutation.isPending}
                        className="icon-btn"
                        title={t("common.restore")}
                        aria-label={`${t("common.restore")} ${item.name}`}
                      >
                        <Icon name="restore" size={16} />
                      </button>

                      {/* Nút Xoá vĩnh viễn */}
                      <button
                        onClick={() => handlePurge(item)}
                        disabled={restoreMutation.isPending || purgeMutation.isPending}
                        className="icon-btn"
                        title={t("common.permanentDelete")}
                        aria-label={`${t("common.permanentDelete")} ${item.name}`}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
