// Import React và hook useState
import { useState } from "react";
// Import hook truy vấn và mutation từ TanStack Query
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import hàm định dạng ngày tháng và dung lượng byte
import { formatDate, formatBytes } from "../../lib/format";
import { Icon, nodeIcon } from "../../components/Icon";
import { EmptyState, PageHeader, StatusLine, Toast, useDialog } from "../../components/ui";
import { useI18n } from "../../lib/i18n";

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

  // Mutation: Khôi phục mục đã xoá qua POST /trash/:id/restore
  const restoreMutation = useMutation({
    mutationFn: async (nodeId: string) => {
      return unwrap(
        api.POST("/trash/{id}/restore", {
          params: { path: { id: nodeId } },
        }),
      );
    },
    onSuccess: () => {
      showToast(t("trash.restoreSuccess"));
      queryClient.invalidateQueries({ queryKey: ["trash"] });
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`${t("common.error")}: ${err.message}`),
  });

  // Mutation: Xoá vĩnh viễn mục qua DELETE /trash/:id
  const purgeMutation = useMutation({
    mutationFn: async (nodeId: string) => {
      return unwrap(
        api.DELETE("/trash/{id}", {
          params: { path: { id: nodeId } },
        }),
      );
    },
    onSuccess: () => {
      showToast(t("trash.purgeSuccess"));
      queryClient.invalidateQueries({ queryKey: ["trash"] });
      queryClient.invalidateQueries({ queryKey: ["usage"] }); // Giảm dung lượng đã dùng
    },
    onError: (err: Error) => showToast(`${t("common.error")}: ${err.message}`),
  });

  // Xử lý xác nhận trước khi khôi phục
  const handleRestore = async (id: string, name: string) => {
    const ok = await dialog.confirm({
      title: `${t("common.restore")}?`,
      icon: "restore",
      message: (
        <>
          "{name}" {lang === "vi" ? "sẽ trở về thư mục cũ của nó." : "will be restored to its original folder."}
        </>
      ),
      confirmLabel: t("common.restore"),
    });
    if (ok) restoreMutation.mutate(id);
  };

  // Xử lý xác nhận trước khi xoá vĩnh viễn
  const handlePurge = async (id: string, name: string) => {
    const ok = await dialog.confirm({
      title: `${t("common.permanentDelete")}?`,
      icon: "trash",
      message: (
        <>
          "{name}" {lang === "vi" ? "sẽ bị xoá vĩnh viễn." : "will be permanently deleted."} <b>{lang === "vi" ? "Không thể hoàn tác." : "This action cannot be undone."}</b>
        </>
      ),
      confirmLabel: t("common.permanentDelete"),
      danger: true,
    });
    if (ok) purgeMutation.mutate(id);
  };

  return (
    <div>
      {dialog.element}
      {/* Thông báo Toast dạng popup nổi */}
      <Toast message={toastMessage} />

      {/* Tiêu đề trang */}
      <PageHeader
        title={t("trash.title")}
        description={t("trash.subtitle")}
      />

      {/* Trạng thái tải dữ liệu */}
      <StatusLine loading={isLoading && t("common.loading")} error={error} />

      {/* Khi thùng rác rỗng */}
      {trashItems?.items && trashItems.items.length === 0 && (
        <EmptyState
          icon="trash"
          title={t("trash.emptyTitle")}
          hint={t("trash.emptyDesc")}
        />
      )}

      {/* Danh sách các mục trong thùng rác */}
      {trashItems?.items && trashItems.items.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-3">{t("common.name")}</th>
                <th className="px-4 py-3">{t("common.size")}</th>
                <th className="px-4 py-3">{lang === "vi" ? "Thời điểm xoá" : "Deleted at"}</th>
                <th className="px-4 py-3">{lang === "vi" ? "Xoá hẳn vào" : "Purge after"}</th>
                <th className="px-4 py-3 text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {trashItems.items.map((item) => (
                <tr key={item.id} className="transition hover:bg-muted/50">
                  {/* Tên và biểu tượng */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-dashed border-line-strong text-ink-3">
                        <Icon name={nodeIcon(item)} />
                      </span>
                      <span className="font-medium text-ink-2">{item.name}</span>
                    </div>
                  </td>

                  {/* Kích thước */}
                  <td className="px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums">
                    {item.sizeBytes !== undefined ? formatBytes(item.sizeBytes) : "—"}
                  </td>

                  {/* Thời điểm đưa vào thùng rác */}
                  <td className="px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums">
                    {formatDate(item.trashedAt)}
                  </td>

                  {/* Thời điểm bị dọn vĩnh viễn */}
                  <td className="px-4 py-3 whitespace-nowrap text-ink-3 tabular-nums">
                    {formatDate(item.purgeAfter)}
                  </td>

                  {/* Các nút Khôi phục và Xoá vĩnh viễn */}
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      {/* Nút Khôi phục */}
                      <button
                        onClick={() => handleRestore(item.id, item.name)}
                        className="btn btn-secondary btn-sm"
                      >
                        <Icon name="restore" size={14} /> {t("common.restore")}
                      </button>

                      {/* Nút Xoá vĩnh viễn */}
                      <button
                        onClick={() => handlePurge(item.id, item.name)}
                        className="btn btn-danger btn-sm"
                      >
                        <Icon name="trash" size={14} /> {t("common.permanentDelete")}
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
