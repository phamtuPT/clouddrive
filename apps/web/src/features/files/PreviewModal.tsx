// Import React và hook useState
import { useState, useEffect } from "react";
// Import kiểu đối tượng Node
import type { Node } from "@clouddrive/contracts";
// Import các hàm định dạng dung lượng và ngày tháng
import { formatBytes, formatDate } from "../../lib/format";
// Import client gọi API và unwrap
import { api, unwrap } from "../../api/client";

// Kiểu thuộc tính đầu vào của Modal Xem Trước
export type PreviewModalProps = {
  node: Node | null; // Tệp cần xem trước
  isOpen: boolean; // Trạng thái mở/đóng modal
  onClose: () => void; // Hàm đóng modal
};

/**
 * Hộp thoại xem trước ảnh (JPEG, PNG, WebP) và tài liệu PDF trực tiếp trên trình duyệt (Tính năng F5 - T07)
 */
export function PreviewModal({ node, isOpen, onClose }: PreviewModalProps) {
  // Trạng thái lưu đường dẫn xem tệp (nếu là riêng tư thì cần xin presigned download URL)
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  // Trạng thái đang tải URL
  const [isLoading, setIsLoading] = useState(false);
  // Trạng thái lỗi nếu không lấy được URL
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Effect chạy mỗi khi mở modal hoặc thay đổi tệp được chọn
  useEffect(() => {
    // Nếu modal đóng hoặc không có tệp thì thoát
    if (!isOpen || !node) {
      setFileUrl(null);
      return;
    }

    // Nếu là tệp công khai đã có sẵn URL R2
    if (node.publicUrl) {
      setFileUrl(node.publicUrl);
      return;
    }

    // Nếu là tệp riêng tư, gửi yêu cầu GET /files/:id/download-url để xin link xem tạm thời 5 phút
    setIsLoading(true);
    setErrorMsg(null);
    unwrap(
      api.GET("/files/{id}/download-url", {
        params: { path: { id: node.id } },
      }),
    )
      .then((res) => setFileUrl(res.url))
      .catch((err: unknown) =>
        setErrorMsg((err as Error)?.message || "Không thể tải nội dung xem trước"),
      )
      .finally(() => setIsLoading(false));
  }, [isOpen, node]);

  // Nếu modal không mở hoặc không có tệp thì không vẽ gì
  if (!isOpen || !node) return null;

  // Kiểm tra định dạng có phải là ảnh không
  const isImage =
    node.mimeType?.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/i.test(node.name);
  // Kiểm tra định dạng có phải là PDF không
  const isPdf = node.mimeType === "application/pdf" || /\.pdf$/i.test(node.name);

  return (
    // Lớp phủ nền mờ cố định
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      {/* Khung nội dung chính của Modal với kích thước lớn */}
      <div className="flex h-[85vh] w-full max-w-4xl flex-col rounded-xl bg-white shadow-2xl overflow-hidden">
        {/* Thanh tiêu đề Modal */}
        <div className="flex items-center justify-between border-b px-5 py-3">
          <div className="flex items-center gap-2 truncate">
            <span className="text-xl">{isImage ? "🖼️" : isPdf ? "📕" : "📄"}</span>
            <span className="font-semibold text-gray-800 truncate">{node.name}</span>
            <span className="text-lg text-gray-400">({formatBytes(node.sizeBytes ?? 0)})</span>
          </div>
          <div className="flex items-center gap-3">
            {/* Nút tải xuống tệp */}
            {fileUrl && (
              <a
                href={fileUrl}
                download={node.name}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-blue-50 px-3 py-1.5 text-lg font-medium text-blue-700 hover:bg-blue-100 transition"
              >
                Tải về ⬇
              </a>
            )}
            {/* Nút đóng modal */}
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 text-xl font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Khu vực hiển thị nội dung xem trước */}
        <div className="flex-1 overflow-auto bg-gray-100 p-4 flex items-center justify-center">
          {isLoading ? (
            <p className="text-sm text-gray-500">Đang tải bản xem trước...</p>
          ) : errorMsg ? (
            <p className="text-sm text-red-500">{errorMsg}</p>
          ) : isImage && fileUrl ? (
            // Hiển thị ảnh
            <img
              src={fileUrl}
              alt={node.name}
              className="max-h-full max-w-full rounded object-contain shadow-sm"
            />
          ) : isPdf && fileUrl ? (
            // Hiển thị tệp PDF qua thẻ iframe
            <iframe
              src={fileUrl}
              title={node.name}
              className="h-full w-full rounded border bg-white"
            />
          ) : (
            // Trường hợp tệp không hỗ trợ xem trực tiếp
            <div className="text-center p-8">
              <div className="text-5xl mb-3">📁</div>
              <p className="text-sm font-medium text-gray-700">
                Định dạng tệp này không hỗ trợ xem trước trên trình duyệt
              </p>
              <p className="text-lg text-gray-400 mt-1">
                Vui lòng tải tệp về máy tính để mở bằng ứng dụng tương ứng
              </p>
              {fileUrl && (
                <a
                  href={fileUrl}
                  download={node.name}
                  className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 text-lg font-medium text-white hover:bg-blue-700 transition"
                >
                  Tải xuống ngay
                </a>
              )}
            </div>
          )}
        </div>

        {/* Thanh chân trang hiển thị metadata của tệp */}
        <div className="border-t bg-gray-50 px-5 py-2.5 text-lg text-gray-500 flex justify-between">
          <span>Chế độ: {node.visibility === "public" ? "🌐 Công khai" : "🔒 Riêng tư"}</span>
          <span>Cập nhật lần cuối: {formatDate(node.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
}
