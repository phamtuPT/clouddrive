// Import React và các hook cần thiết
import React, { useState, useRef } from "react";
// Import hook useUpload vừa tạo
import { useUpload } from "./useUpload";
// Import hàm định dạng kích thước byte thành chuỗi dễ đọc
import { formatBytes } from "../../lib/format";
// Import kiểu phạm vi hiển thị
import type { UploadVisibility } from "clouddrive-sdk/upload";

// Kiểu thuộc tính đầu vào của hộp thoại tải lên
export type UploadModalProps = {
  isOpen: boolean; // Trạng thái mở/đóng của modal
  onClose: () => void; // Hàm đóng modal
  parentId: string | null; // ID thư mục hiện tại đang đứng
  onUploadSuccess?: () => void; // Callback khi có tệp tải xong để reload danh sách
};

/**
 * Giao diện hộp thoại tải lên tệp tin: hỗ trợ kéo thả, chọn chế độ Public/Private và theo dõi tiến độ
 */
export function UploadModal({ isOpen, onClose, parentId, onUploadSuccess }: UploadModalProps) {
  // Trạng thái chế độ hiển thị mặc định: tệp riêng tư (private)
  const [visibility, setVisibility] = useState<UploadVisibility>("private");
  // Trạng thái đang kéo tệp qua vùng thả (drag over)
  const [isDragging, setIsDragging] = useState(false);
  // Tham chiếu tới thẻ input file ẩn
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lấy các hàm và danh sách tiến trình từ hook useUpload
  const { items, startUpload, cancelUpload, removeItem } = useUpload();

  // Nếu modal không ở trạng thái mở thì không hiển thị gì
  if (!isOpen) return null;

  // Xử lý khi người dùng chọn tệp từ cửa sổ máy tính hoặc thả tệp vào
  const handleFiles = (files: FileList | null) => {
    // Nếu không có tệp nào thì dừng
    if (!files || files.length === 0) return;

    // Lặp qua từng tệp được chọn
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file) continue;
      // Bắt đầu đưa tệp vào luồng tải lên
      startUpload(file, parentId, visibility, undefined, () => {
        // Thông báo tải thành công để màn hình bên ngoài làm mới danh sách
        if (onUploadSuccess) onUploadSuccess();
      });
    }
  };

  // Xử lý sự kiện kéo tệp vào vùng dropzone
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // Ngăn chặn hành vi mở tệp mặc định của trình duyệt
    setIsDragging(true); // Đổi màu vùng thả để báo hiệu
  };

  // Xử lý sự kiện kéo tệp ra khỏi vùng dropzone
  const onDragLeave = () => {
    setIsDragging(false); // Trả lại màu viền bình thường
  };

  // Xử lý sự kiện khi buông chuột thả tệp vào vùng dropzone
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); // Ngăn chặn hành vi mặc định
    setIsDragging(false); // Tắt hiệu ứng kéo
    handleFiles(e.dataTransfer.files); // Xử lý các tệp được thả vào
  };

  return (
    // Lớp phủ nền mờ cố định toàn màn hình
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      {/* Khung nội dung chính của Modal */}
      <div className="w-full max-w-2xl rounded-2xl bg-white p-8 shadow-2xl">
        {/* Tiêu đề và nút đóng */}
        <div className="mb-5 flex items-center justify-between border-b pb-4">
          <h3 className="text-2xl font-bold text-gray-800">Tải tệp lên CloudDrive</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-2xl font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Lựa chọn chế độ lưu trữ: Công khai (R2) hoặc Riêng tư (S3) */}
        <div className="mb-5">
          <label className="mb-2 block text-base font-semibold text-gray-700">
            Chế độ lưu trữ:
          </label>
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setVisibility("private")}
              className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                visibility === "private"
                  ? "border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-500/20"
                  : "border-gray-200 hover:bg-gray-50"
              }`}
            >
              <div className="font-semibold text-base">🔒 Riêng tư (Amazon S3)</div>
              <div className="text-sm text-gray-500 mt-1">
                Mã hoá bảo mật, chỉ bạn hoặc người có link chia sẻ mới tải được.
              </div>
            </button>
            <button
              type="button"
              onClick={() => setVisibility("public")}
              className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                visibility === "public"
                  ? "border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-500/20"
                  : "border-gray-200 hover:bg-gray-50"
              }`}
            >
              <div className="font-semibold text-base">🌐 Công khai (Cloudflare R2)</div>
              <div className="text-sm text-gray-500 mt-1">
                Không tốn phí băng thông, có URL tĩnh vĩnh viễn để nhúng web, blog.
              </div>
            </button>
          </div>
        </div>

        {/* Khu vực kéo thả tệp (Dropzone) */}
        <div
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition ${
            isDragging
              ? "border-blue-500 bg-blue-50"
              : "border-gray-300 hover:border-gray-400 bg-gray-50"
          }`}
        >
          {/* Thẻ input chọn tệp được ẩn đi */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="mb-3 text-5xl">📤</div>
          <p className="text-base font-medium text-gray-700">
            Kéo thả tệp vào đây, hoặc{" "}
            <span className="text-blue-600 underline font-semibold">chọn từ máy tính</span>
          </p>
          <p className="mt-1.5 text-sm text-gray-400">
            Hỗ trợ tải tệp đơn hoặc tệp lớn tới 1 GB (tự động chia mảnh 10 MB)
          </p>
        </div>

        {/* Danh sách các tệp đang hoặc đã tải lên */}
        {items.length > 0 && (
          <div className="mt-5 max-h-60 overflow-y-auto space-y-2.5 border-t pt-4">
            <h4 className="text-sm font-semibold uppercase tracking-wider text-gray-500 mb-2">
              Danh sách tải lên ({items.length})
            </h4>
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-3.5 text-sm"
              >
                <div className="flex-1 pr-3">
                  <div className="flex justify-between font-medium text-gray-700">
                    <span className="truncate max-w-[280px]">{item.name}</span>
                    <span className="text-gray-400">{formatBytes(item.size)}</span>
                  </div>
                  {/* Thanh tiến trình % */}
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                    <div
                      className={`h-full transition-all duration-200 ${
                        item.status === "completed"
                          ? "bg-green-500"
                          : item.status === "error" || item.status === "cancelled"
                            ? "bg-red-400"
                            : "bg-blue-600"
                      }`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                  {/* Thông báo trạng thái hoặc lỗi */}
                  <div className="mt-1.5 flex justify-between text-xs">
                    <span
                      className={
                        item.status === "completed"
                          ? "text-green-600 font-medium"
                          : item.status === "error"
                            ? "text-red-500"
                            : "text-gray-500"
                      }
                    >
                      {item.status === "uploading" && `Đang tải... ${item.progress}%`}
                      {item.status === "completed" && "✓ Hoàn thành"}
                      {item.status === "error" && `Lỗi: ${item.errorMessage}`}
                      {item.status === "cancelled" && "Đã huỷ"}
                    </span>
                  </div>
                </div>
                {/* Nút huỷ hoặc xoá */}
                <div>
                  {item.status === "uploading" ? (
                    <button
                      onClick={() => cancelUpload(item.id)}
                      className="text-red-500 hover:text-red-700 px-2 py-1 text-sm font-medium cursor-pointer"
                    >
                      Huỷ
                    </button>
                  ) : (
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-gray-400 hover:text-gray-600 px-2 py-1 text-sm cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Nút đóng hộp thoại ở chân modal */}
        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="rounded-lg bg-gray-100 px-5 py-2.5 text-base font-semibold text-gray-700 hover:bg-gray-200 transition cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
