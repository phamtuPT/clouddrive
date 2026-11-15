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
import { useI18n } from "../../lib/i18n";

/**
 * Trang quản lý các liên kết chia sẻ của người dùng ("Đã chia sẻ") - Phụ trách: Lợi (T09w)
 */
export function SharedPage() {
  const { t, lang } = useI18n();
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
      showToast(t("share.revoked"));
      // Làm mới danh sách chia sẻ
      queryClient.invalidateQueries({ queryKey: ["my-shares"] });
    },
    onError: (err: Error) => showToast(`${t("common.error")}: ${err.message}`),
  });

  // Hàm sao chép liên kết vào clipboard
  const handleCopy = (shareId: string) => {
    const fullLink = `${window.location.origin}/s/${shareId}`;
    navigator.clipboard.writeText(fullLink);
    showToast(t("share.copied"));
  };

  // Hàm xác nhận trước khi thu hồi link
  const handleRevoke = async (shareId: string) => {
    const ok = await dialog.confirm({
      title: `${t("share.revoke")}?`,
      icon: "link",
      message:
        lang === "vi"
          ? "Người nhận sẽ không thể mở hoặc tải tệp qua liên kết này nữa."
          : "Recipients will no longer be able to open or download the file via this link.",
      confirmLabel: t("share.revoke"),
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
        title={t("share.sharedLinksTitle")}
        description={t("share.sharedLinksSubtitle")}
      />

      {/* Trạng thái tải dữ liệu */}
      <StatusLine loading={isLoading && t("common.loading")} error={error} />

      {/* Khi chưa có link nào */}
      {shares?.items && shares.items.length === 0 && (
        <EmptyState
          icon="link"
          title={t("share.noSharedLinks")}
          hint={
            lang === "vi"
              ? 'Vào "Drive của tôi", bấm biểu tượng liên kết trên bất kỳ tệp nào để chia sẻ'
              : 'Go to "My Drive" and click the share icon on any file to share it'
          }
        />
      )}

      {/* Danh sách bảng hiển thị các liên kết */}
      {shares?.items && shares.items.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-3">
                  {lang === "vi" ? "Tệp / Mã liên kết" : "File / Link ID"}
                </th>
                <th className="hidden px-4 py-3 sm:table-cell">
                  {lang === "vi" ? "Thời hạn" : "Expiration"}
                </th>
                <th className="hidden px-4 py-3 sm:table-cell">
                  {lang === "vi" ? "Lượt tải" : "Downloads"}
                </th>
                <th className="hidden px-4 py-3 md:table-cell">
                  {lang === "vi" ? "Bảo vệ" : "Security"}
                </th>
                <th className="hidden px-4 py-3 lg:table-cell">
                  {lang === "vi" ? "Ngày tạo" : "Created at"}
                </th>
                <th className="px-4 py-3 text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shares.items.map((share) => (
                <tr key={share.id} className="transition hover:bg-muted/50">
                  {/* Tên tệp, mã link và nút copy */}
                  <td className="w-full max-w-0 px-4 py-3 sm:w-auto sm:max-w-none">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line text-ink-2">
                        <Icon name="link" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{share.fileName}</p>
                        <p className="font-mono text-xs text-ink-3">{share.id}</p>
                        {/* Điện thoại: thời hạn, lượt tải, mật khẩu hiện dưới tên */}
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-3 tabular-nums sm:hidden">
                          <span>
                            {share.expiresAt ? formatDate(share.expiresAt) : t("share.unlimited")}
                          </span>
                          <span>
                            {share.downloadCount}
                            {share.maxDownloads != null ? `/${share.maxDownloads}` : ""}{" "}
                            {lang === "vi" ? "lượt" : "downloads"}
                          </span>
                          {share.hasPassword && <Icon name="lock" size={11} />}
                        </p>
                      </div>
                    </div>
                  </td>

                  {/* Thời hạn */}
                  <td className="hidden px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums sm:table-cell">
                    {share.expiresAt ? formatDate(share.expiresAt) : t("share.unlimited")}
                  </td>

                  {/* Số lượt tải */}
                  <td className="hidden px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums sm:table-cell">
                    <span className="font-semibold text-ink">{share.downloadCount}</span>
                    {share.maxDownloads != null ? ` / ${share.maxDownloads}` : " / ∞"}
                  </td>

                  {/* Có mật khẩu không */}
                  <td className="hidden px-4 py-3 md:table-cell">
                    {share.hasPassword ? (
                      <span className="badge badge-solid">
                        <Icon name="lock" size={11} /> {lang === "vi" ? "Mật khẩu" : "Password"}
                      </span>
                    ) : (
                      <span className="text-ink-3">{lang === "vi" ? "Không" : "None"}</span>
                    )}
                  </td>

                  {/* Ngày tạo */}
                  <td className="hidden px-4 py-3 whitespace-nowrap text-ink-2 tabular-nums lg:table-cell">
                    {formatDate(share.createdAt)}
                  </td>

                  {/* Nút sao chép và thu hồi */}
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleCopy(share.id)}
                        className="btn btn-secondary btn-sm"
                        title={t("share.copyLink")}
                        aria-label={t("share.copyLink")}
                      >
                        <Icon name="copy" size={14} />
                        <span className="hidden sm:inline">{t("common.copy")}</span>
                      </button>
                      <button
                        onClick={() => handleRevoke(share.id)}
                        className="btn btn-danger btn-sm"
                        title={t("share.revoke")}
                        aria-label={t("share.revoke")}
                      >
                        <Icon name="ban" size={14} />
                        <span className="hidden sm:inline">{t("share.revoke")}</span>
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
