// Import React và các hook cần thiết
import React, { useState } from "react";
// Import hook lấy tham số URL từ React Router
import { useParams } from "react-router";
// Import hook useQuery và useMutation từ TanStack Query
import { useQuery, useMutation } from "@tanstack/react-query";
// Import các hàm định dạng dung lượng và ngày tháng
import { formatBytes, formatDate } from "../../lib/format";
// Import địa chỉ base API
import { config } from "../../config";
import { Icon, nodeIcon } from "../../components/Icon";
import { useI18n } from "../../lib/i18n";
import { SettingsDropdown } from "../../components/SettingsDropdown";

// Kiểu dữ liệu phản hồi từ endpoint công khai GET /v1/public/shares/:id
type PublicShareMeta = {
  fileName: string; // Tên tệp
  sizeBytes: number; // Kích thước tệp (byte)
  mimeType: string; // Định dạng MIME
  expiresAt: string | null; // Thời điểm hết hạn (null nếu không hạn)
  remainingDownloads: number | null; // Số lượt tải còn lại (null nếu không giới hạn)
  requiresPassword: boolean; // Có yêu cầu nhập mật khẩu hay không
};

/**
 * Trang tải tệp công khai cho người nhận liên kết /s/:id (Không yêu cầu đăng nhập) - Phụ trách: Lợi (T09w)
 */
export function PublicSharePage() {
  const { lang } = useI18n();
  // Lấy mã chia sẻ shareId từ đường dẫn URL
  const { id } = useParams<{ id: string }>();

  // Trạng thái mật khẩu người nhận nhập vào
  const [password, setPassword] = useState("");
  // Trạng thái thông báo lỗi cụ thể
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Truy vấn thông tin metadata của liên kết chia sẻ (không cần token JWT)
  const {
    data: shareMeta,
    isLoading,
    error: queryError,
  } = useQuery<PublicShareMeta>({
    queryKey: ["public-share", id],
    queryFn: async () => {
      // Gọi trực tiếp endpoint công khai /v1/public/shares/:id
      const res = await fetch(`${config.apiUrl}/public/shares/${id}`);
      const json = await res.json();

      // Nếu server trả về lỗi
      if (!res.ok || json.success === false) {
        const code = json?.error?.code;
        if (code === "SHARE_EXPIRED")
          throw new Error(
            lang === "vi"
              ? "Liên kết chia sẻ này đã hết hạn."
              : "This share link has expired.",
          );
        if (code === "SHARE_EXHAUSTED")
          throw new Error(
            lang === "vi"
              ? "Liên kết đã hết số lượt tải cho phép."
              : "This link has reached its download limit.",
          );
        if (code === "SHARE_REVOKED")
          throw new Error(
            lang === "vi"
              ? "Liên kết này đã bị thu hồi hoặc tệp gốc đã bị xoá."
              : "This link was revoked or original file was deleted.",
          );
        if (res.status === 404)
          throw new Error(
            lang === "vi" ? "Liên kết chia sẻ không tồn tại." : "Share link does not exist.",
          );
        throw new Error(
          json?.error?.message ||
            (lang === "vi"
              ? "Không thể tải thông tin liên kết"
              : "Failed to load share link info"),
        );
      }

      return json.data;
    },
    retry: false, // Không tự thử lại nếu đã gặp lỗi 410/404
  });

  // Mutation: Gửi yêu cầu tải tệp (gửi kèm mật khẩu nếu có)
  const downloadMutation = useMutation({
    mutationFn: async () => {
      setErrorMessage(null);

      // Gửi yêu cầu POST tới /v1/public/shares/:id/download
      const res = await fetch(`${config.apiUrl}/public/shares/${id}/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: password.trim() ? password.trim() : undefined }),
      });

      const json = await res.json();

      // Xử lý các mã lỗi theo đặc tả hợp đồng
      if (!res.ok || json.success === false) {
        const code = json?.error?.code;
        if (code === "SHARE_PASSWORD_INVALID")
          throw new Error(
            lang === "vi"
              ? "Mật khẩu không chính xác, vui lòng thử lại."
              : "Incorrect password, please try again.",
          );
        if (code === "SHARE_LOCKED")
          throw new Error(
            lang === "vi"
              ? "Bạn đã nhập sai mật khẩu 10 lần. Liên kết đã bị khoá tạm thời trong 15 phút."
              : "Incorrect password entered 10 times. Link locked temporarily for 15 minutes.",
          );
        if (code === "SHARE_EXHAUSTED")
          throw new Error(
            lang === "vi"
              ? "Liên kết vừa hết số lượt tải."
              : "Link just reached download limit.",
          );
        if (code === "SHARE_EXPIRED")
          throw new Error(lang === "vi" ? "Liên kết vừa hết hạn." : "Link just expired.");
        if (code === "SHARE_REVOKED")
          throw new Error(
            lang === "vi" ? "Liên kết đã bị thu hồi." : "Link has been revoked.",
          );
        throw new Error(
          json?.error?.message ||
            (lang === "vi"
              ? "Không thể tạo liên kết tải xuống"
              : "Failed to generate download link"),
        );
      }

      // Trả về URL tải xuống đã ký
      return json.data as { url: string; expiresAt: string };
    },
    onSuccess: (data) => {
      // Chuyển hướng trình duyệt tới URL tải xuống để bắt đầu tải tệp về máy
      window.location.href = data.url;
    },
    onError: (err: Error) => {
      setErrorMessage(err.message);
    },
  });

  // Xử lý khi người dùng bấm nút "Tải xuống"
  const handleDownload = (e: React.FormEvent) => {
    e.preventDefault();
    downloadMutation.mutate();
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-canvas p-4">
      <div className="absolute top-4 right-4 z-20">
        <SettingsDropdown />
      </div>
      {/* Khung thẻ chính giữa màn hình */}
      <div className="card w-full max-w-md p-8 shadow-sm">
        {/* Biểu tượng logo dịch vụ */}
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink text-inverse">
            <Icon name="cloud" size={18} strokeWidth={2} />
          </div>
          <div className="leading-tight">
            <h1 className="text-[15px] font-semibold tracking-tight text-ink">CloudDrive</h1>
            <p className="text-xs text-ink-3">
              {lang === "vi" ? "Tệp được chia sẻ với bạn" : "File shared with you"}
            </p>
          </div>
        </div>

        {/* Trạng thái đang tải dữ liệu */}
        {isLoading && (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-ink-3">
            <Icon name="loader" />{" "}
            {lang === "vi"
              ? "Đang kiểm tra thông tin liên kết..."
              : "Checking share link details..."}
          </p>
        )}

        {/* Trạng thái lỗi không tải được link (hết hạn, bị xoá, 404) */}
        {queryError && (
          <div className="rounded-xl border border-ink p-6 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center bg-ink text-inverse">
              <Icon name="ban" size={20} />
            </div>
            <p className="text-sm font-semibold text-ink">{queryError.message}</p>
            <p className="mt-1 text-sm text-ink-2">
              {lang === "vi"
                ? "Vui lòng liên hệ người gửi để nhận liên kết mới."
                : "Please contact the sender for a new link."}
            </p>
          </div>
        )}

        {/* Hiển thị thông tin tệp khi link hợp lệ */}
        {shareMeta && (
          <div>
            {/* Thẻ hiển thị thông tin tệp */}
            <div className="mb-6 rounded-xl border border-line bg-muted/50 p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-2">
                  <Icon
                    name={nodeIcon({
                      type: "file",
                      name: shareMeta.fileName,
                      mimeType: shareMeta.mimeType,
                    })}
                    size={20}
                  />
                </span>
                <div className="min-w-0">
                  <h3
                    className="truncate text-sm font-semibold text-ink"
                    title={shareMeta.fileName}
                  >
                    {shareMeta.fileName}
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-3">{formatBytes(shareMeta.sizeBytes)}</p>
                </div>
              </div>

              {/* Thông tin thời hạn và lượt tải còn lại */}
              {(shareMeta.expiresAt || shareMeta.remainingDownloads !== null) && (
                <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">
                  {shareMeta.expiresAt && (
                    <div className="flex justify-between">
                      <dt className="text-ink-3">{lang === "vi" ? "Hạn sử dụng" : "Expires"}</dt>
                      <dd className="font-medium text-ink">{formatDate(shareMeta.expiresAt)}</dd>
                    </div>
                  )}
                  {shareMeta.remainingDownloads !== null && (
                    <div className="flex justify-between">
                      <dt className="text-ink-3">
                        {lang === "vi" ? "Lượt tải còn lại" : "Remaining downloads"}
                      </dt>
                      <dd className="font-medium text-ink">
                        {shareMeta.remainingDownloads} {lang === "vi" ? "lượt" : "downloads"}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </div>

            {/* Thông báo lỗi khi nhập sai mật khẩu hoặc bị khoá */}
            {errorMessage && (
              <div className="alert alert-error mb-4">
                <Icon name="alert" className="mt-0.5" />
                {errorMessage}
              </div>
            )}

            {/* Form tải tệp */}
            <form onSubmit={handleDownload} className="space-y-4">
              {/* Nếu tệp yêu cầu mật khẩu bảo vệ */}
              {shareMeta.requiresPassword && (
                <div>
                  <label className="label flex items-center gap-1.5" htmlFor="share-password">
                    <Icon name="lock" size={12} />{" "}
                    {lang === "vi" ? "Mật khẩu để tải tệp" : "Password to unlock file"}
                  </label>
                  <input
                    id="share-password"
                    type="password"
                    required
                    placeholder={
                      lang === "vi"
                        ? "Mật khẩu do người gửi cung cấp"
                        : "Password provided by sender"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="field py-2.5"
                  />
                  <p className="mt-1 text-xs text-ink-3">
                    {lang === "vi"
                      ? "Lưu ý: Nhập sai quá 10 lần liên kết sẽ bị khoá 15 phút."
                      : "Note: Incorrect password entered 10 times locks the link for 15 minutes."}
                  </p>
                </div>
              )}

              {/* Nút Bắt đầu tải */}
              <button
                type="submit"
                disabled={downloadMutation.isPending}
                className="btn btn-primary w-full py-2.5"
              >
                <Icon name={downloadMutation.isPending ? "loader" : "download"} />
                {downloadMutation.isPending
                  ? lang === "vi"
                    ? "Đang xử lý tải xuống..."
                    : "Preparing download..."
                  : lang === "vi"
                    ? "Tải xuống tệp"
                    : "Download File"}
              </button>
            </form>
          </div>
        )}
      </div>
      <p className="mt-6 text-xs text-ink-3">
        {lang === "vi" ? "Được chia sẻ an toàn qua CloudDrive" : "Securely shared via CloudDrive"}
      </p>
    </div>
  );
}
