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
        if (code === "SHARE_EXPIRED") throw new Error("Liên kết chia sẻ này đã hết hạn.");
        if (code === "SHARE_EXHAUSTED") throw new Error("Liên kết đã hết số lượt tải cho phép.");
        if (code === "SHARE_REVOKED")
          throw new Error("Liên kết này đã bị thu hồi hoặc tệp gốc đã bị xoá.");
        if (res.status === 404) throw new Error("Liên kết chia sẻ không tồn tại.");
        throw new Error(json?.error?.message || "Không thể tải thông tin liên kết");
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
          throw new Error("Mật khẩu không chính xác, vui lòng thử lại.");
        if (code === "SHARE_LOCKED")
          throw new Error(
            "Bạn đã nhập sai mật khẩu 10 lần. Liên kết đã bị khoá tạm thời trong 15 phút.",
          );
        if (code === "SHARE_EXHAUSTED") throw new Error("Liên kết vừa hết số lượt tải.");
        if (code === "SHARE_EXPIRED") throw new Error("Liên kết vừa hết hạn.");
        if (code === "SHARE_REVOKED") throw new Error("Liên kết đã bị thu hồi.");
        throw new Error(json?.error?.message || "Không thể tạo liên kết tải xuống");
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
    <div className="flex min-h-screen items-center justify-center bg-gray-100 p-4">
      {/* Khung thẻ chính giữa màn hình */}
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        {/* Biểu tượng logo dịch vụ */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-3xl">
            ☁️
          </div>
          <h1 className="text-xl font-bold text-gray-800">CloudDrive File Share</h1>
          <p className="text-lg text-gray-400 mt-0.5">Tệp được chia sẻ công khai</p>
        </div>

        {/* Trạng thái đang tải dữ liệu */}
        {isLoading && (
          <div className="py-8 text-center text-sm text-gray-500">
            Đang kiểm tra thông tin liên kết...
          </div>
        )}

        {/* Trạng thái lỗi không tải được link (hết hạn, bị xoá, 404) */}
        {queryError && (
          <div className="rounded-xl bg-red-50 p-4 text-center">
            <div className="text-3xl mb-2">🚫</div>
            <p className="text-sm font-semibold text-red-700">{queryError.message}</p>
            <p className="mt-1 text-lg text-red-500">
              Vui lòng liên hệ người gửi để nhận liên kết mới.
            </p>
          </div>
        )}

        {/* Hiển thị thông tin tệp khi link hợp lệ */}
        {shareMeta && (
          <div>
            {/* Thẻ hiển thị thông tin tệp */}
            <div className="mb-6 rounded-xl border border-gray-100 bg-gray-50 p-4">
              <div className="flex items-center gap-3">
                <span className="text-3xl">📄</span>
                <div className="truncate">
                  <h3
                    className="font-semibold text-gray-800 truncate text-sm"
                    title={shareMeta.fileName}
                  >
                    {shareMeta.fileName}
                  </h3>
                  <p className="text-lg text-gray-400 mt-0.5">{formatBytes(shareMeta.sizeBytes)}</p>
                </div>
              </div>

              {/* Thông tin thời hạn và lượt tải còn lại */}
              <div className="mt-4 border-t border-gray-200/60 pt-3 space-y-1 text-lg text-gray-500">
                {shareMeta.expiresAt && (
                  <div className="flex justify-between">
                    <span>Hạn sử dụng:</span>
                    <span className="font-medium text-gray-700">
                      {formatDate(shareMeta.expiresAt)}
                    </span>
                  </div>
                )}
                {shareMeta.remainingDownloads !== null && (
                  <div className="flex justify-between">
                    <span>Lượt tải còn lại:</span>
                    <span className="font-medium text-gray-700">
                      {shareMeta.remainingDownloads} lượt
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Thông báo lỗi khi nhập sai mật khẩu hoặc bị khoá */}
            {errorMessage && (
              <div className="mb-4 rounded-lg bg-red-50 p-3 text-lg text-red-600 font-medium">
                {errorMessage}
              </div>
            )}

            {/* Form tải tệp */}
            <form onSubmit={handleDownload} className="space-y-4">
              {/* Nếu tệp yêu cầu mật khẩu bảo vệ */}
              {shareMeta.requiresPassword && (
                <div>
                  <label className="mb-1 block text-lg font-semibold text-gray-700">
                    Nhập mật khẩu để tải tệp 🔒:
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Mật khẩu do người gửi cung cấp"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-lg text-gray-800 focus:border-blue-500 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-gray-400">
                    Lưu ý: Nhập sai quá 10 lần liên kết sẽ bị khoá 15 phút.
                  </p>
                </div>
              )}

              {/* Nút Bắt đầu tải */}
              <button
                type="submit"
                disabled={downloadMutation.isPending}
                className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-md hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"
              >
                {downloadMutation.isPending ? "Đang xử lý tải xuống..." : "Tải xuống tệp ⬇"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
