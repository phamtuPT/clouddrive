// Import hook useState từ React
import { useState } from "react";
// Import hook truy vấn và mutation từ TanStack Query
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import hàm định dạng ngày tháng
import { formatDate } from "../../lib/format";
import { Icon } from "../../components/Icon";
import { EmptyState, PageHeader, StatusLine, Toast, useDialog } from "../../components/ui";

/**
 * Trang quản lý các liên kết chia sẻ của người dùng ("Đã chia sẻ") - Phụ trách: Lợi (T09w)
 */
export function SharedPage() {
  // Lấy client quản lý cache của TanStack Query
  const queryClient = useQueryClient();
  const dialog = useDialog();
  // Trạng thái thông báo tạm thời (Toast)
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Hàm hiển thị thông báo toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Truy vấn danh sách các liên kết chia sẻ của tôi qua GET /shares
  const {
    data: shares,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["my-shares"],
    queryFn: () => unwrap(api.GET("/shares")),
  });

  // Mutation: Thu hồi liên kết chia sẻ qua DELETE /shares/:id
  const revokeMutation = useMutation({
    mutationFn: async (shareId: string) => {
      return unwrap(
        api.DELETE("/shares/{id}", {
          params: { path: { id: shareId } },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đã thu hồi liên kết chia sẻ thành công");
      // Làm mới danh sách chia sẻ
      queryClient.invalidateQueries({ queryKey: ["my-shares"] });
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // Hàm sao chép liên kết vào clipboard
  const handleCopy = (shareId: string) => {
    const fullLink = `${window.location.origin}/s/${shareId}`;
    navigator.clipboard.writeText(fullLink);
    showToast("Đã sao chép liên kết chia sẻ!");
  };

  // Hàm xác nhận trước khi thu hồi link
  const handleRevoke = async (shareId: string) => {
    const ok = await dialog.confirm({
      title: "Thu hồi liên kết?",
      icon: "link",
      message: "Người nhận sẽ không thể mở hoặc tải tệp qua liên kết này nữa.",
      confirmLabel: "Thu hồi",
      danger: true,
    });
    if (ok) revokeMutation.mutate(shareId);
  };

  return (
    <div>
      {dialog.element}
      {/* Thông báo Toast dạng popup nổi */}
      <Toast message={toastMessage} />

      {/* Tiêu đề trang */}
      <PageHeader
        title="Đã chia sẻ"
        description="Quản lý toàn bộ liên kết bạn đã tạo, theo dõi số lượt tải và thu hồi quyền truy cập bất kỳ lúc nào."
      />

      {/* Trạng thái tải dữ liệu */}
      <StatusLine loading={isLoading && "Đang tải danh sách chia sẻ..."} error={error} />

      {/* Khi chưa có link nào */}
      {shares?.items && shares.items.length === 0 && (
        <EmptyState
          icon="link"
          title="Bạn chưa tạo liên kết chia sẻ nào"
          hint='Vào "Drive của tôi", bấm biểu tượng liên kết trên bất kỳ tệp nào để chia sẻ'
        />
      )}

      {/* Danh sách bảng hiển thị các liên kết */}
      {shares?.items && shares.items.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-3">Tệp / Mã liên kết</th>
                <th className="px-4 py-3">Thời hạn</th>
                <th className="px-4 py-3">Lượt tải</th>
                <th className="px-4 py-3">Bảo vệ</th>
                <th className="px-4 py-3">Ngày tạo</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shares.items.map((share) => (
                <tr key={share.id} className="transition hover:bg-muted/50">
                  {/* Tên tệp, mã link và nút copy */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line text-ink-2">
                        <Icon name="link" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{share.fileName}</p>
                        <p className="font-mono text-xs text-ink-3">{share.id}</p>
                      </div>
                    </div>
                  </td>

                  {/* Thời hạn */}
                  <td className="px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums">
                    {share.expiresAt ? formatDate(share.expiresAt) : "Vĩnh viễn"}
                  </td>

                  {/* Số lượt tải */}
                  <td className="px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums">
                    <span className="font-semibold text-ink">{share.downloadCount}</span>
                    {share.maxDownloads != null ? ` / ${share.maxDownloads}` : " / ∞"}
                  </td>

                  {/* Có mật khẩu không */}
                  <td className="px-4 py-3">
                    {share.hasPassword ? (
                      <span className="badge badge-solid">
                        <Icon name="lock" size={11} /> Mật khẩu
                      </span>
                    ) : (
                      <span className="text-ink-3">Không</span>
                    )}
                  </td>

                  {/* Ngày tạo */}
                  <td className="px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums">
                    {formatDate(share.createdAt)}
                  </td>

                  {/* Nút sao chép và thu hồi */}
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleCopy(share.id)}
                        className="btn btn-secondary btn-sm"
                        title="Sao chép link"
                      >
                        <Icon name="copy" size={14} /> Sao chép
                      </button>
                      <button
                        onClick={() => handleRevoke(share.id)}
                        className="btn btn-danger btn-sm"
                      >
                        <Icon name="ban" size={14} /> Thu hồi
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
