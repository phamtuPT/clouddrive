// Import React và hook useState
import { useState, useEffect } from "react";
// Import kiểu đối tượng Node
import type { Node } from "@clouddrive/contracts";
// Import các hàm định dạng dung lượng và ngày tháng
import { formatBytes, formatDate } from "../../lib/format";
// Import client gọi API và unwrap
import { api, unwrap } from "../../api/client";
import { Icon, nodeIcon } from "../../components/Icon";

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      {/* Khung nội dung chính của Modal với kích thước lớn */}
      <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        {/* Thanh tiêu đề Modal */}
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Icon name={nodeIcon(node)} size={18} />
            <span className="truncate font-semibold text-ink">{node.name}</span>
            <span className="text-sm whitespace-nowrap text-ink-3">
              {formatBytes(node.sizeBytes ?? 0)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* Nút tải xuống tệp */}
            {fileUrl && (
              <a
                href={fileUrl}
                download={node.name}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <Icon name="download" size={14} /> Tải về
              </a>
            )}
            {/* Nút đóng modal */}
            <button onClick={onClose} className="icon-btn" aria-label="Đóng">
              <Icon name="x" />
            </button>
          </div>
        </div>

        {/* Khu vực hiển thị nội dung xem trước */}
        <div className="flex flex-1 items-center justify-center overflow-auto bg-muted p-4">
          {isLoading ? (
            <p className="flex items-center gap-2 text-sm text-ink-3">
              <Icon name="loader" /> Đang tải bản xem trước...
            </p>
          ) : errorMsg ? (
            <div className="alert alert-error">
              <Icon name="alert" className="mt-0.5" />
              {errorMsg}
            </div>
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
              className="h-full w-full rounded border border-line bg-white"
            />
          ) : (
            // Trường hợp tệp không hỗ trợ xem trực tiếp
            <div className="p-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center border border-line-strong bg-surface text-ink-2">
                <Icon name="file" size={24} />
              </div>
              <p className="text-sm font-medium text-ink">
                Định dạng tệp này không hỗ trợ xem trước trên trình duyệt
              </p>
              <p className="mt-1 text-sm text-ink-3">
                Vui lòng tải tệp về máy tính để mở bằng ứng dụng tương ứng
              </p>
              {fileUrl && (
                <a href={fileUrl} download={node.name} className="btn btn-primary mt-5">
                  <Icon name="download" /> Tải xuống ngay
                </a>
              )}
            </div>
          )}
        </div>

        {/* Thanh chân trang hiển thị metadata của tệp */}
        <div className="flex justify-between gap-4 border-t border-line px-5 py-2.5 text-xs text-ink-2">
          <span className="flex items-center gap-1.5">
            <Icon name={node.visibility === "public" ? "globe" : "lock"} size={13} />
            {node.visibility === "public" ? "Công khai" : "Riêng tư"}
          </span>
          <span>Cập nhật lần cuối: {formatDate(node.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
}
