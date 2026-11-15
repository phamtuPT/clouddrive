// Import React và các hook cần thiết
import React, { useEffect, useState, useRef } from "react";
// Import hook useUpload vừa tạo
import { useUpload } from "./useUpload";
// Import hàm định dạng kích thước byte thành chuỗi dễ đọc
import { formatBytes } from "../../lib/format";
// Import kiểu phạm vi hiển thị
import type { UploadVisibility } from "clouddrive-sdk/upload";
import { Icon, nodeIcon } from "../../components/Icon";
import { Modal } from "../../components/ui";
import { useI18n } from "../../lib/i18n";

// Kiểu thuộc tính đầu vào của hộp thoại tải lên
export type UploadModalProps = {
  isOpen: boolean; // Trạng thái mở/đóng của modal
  onClose: () => void; // Hàm đóng modal
  parentId: string | null; // ID thư mục hiện tại đang đứng
  onUploadSuccess?: () => void; // Callback khi có tệp tải xong để reload danh sách
  initialFiles?: File[] | null; // Tệp được thả thẳng vào trang: tải lên ngay khi mở hộp thoại
  onInitialFilesTaken?: () => void;
};

/**
 * Giao diện hộp thoại tải lên tệp tin: hỗ trợ kéo thả, chọn chế độ Public/Private và theo dõi tiến độ
 */
export function UploadModal({
  isOpen,
  onClose,
  parentId,
  onUploadSuccess,
  initialFiles,
  onInitialFilesTaken,
}: UploadModalProps) {
  const { t, lang } = useI18n();
  // Trạng thái chế độ hiển thị mặc định: tệp riêng tư (private)
  const [visibility, setVisibility] = useState<UploadVisibility>("private");
  // Trạng thái đang kéo tệp qua vùng thả (drag over)
  const [isDragging, setIsDragging] = useState(false);
  // Tham chiếu tới thẻ input file ẩn
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lấy các hàm và danh sách tiến trình từ hook useUpload
  const { items, startUpload, retryUpload, cancelUpload, removeItem } = useUpload();

  // Tệp thả vào trang (ngoài hộp thoại): bắt đầu tải lên ngay với chế độ đang chọn
  useEffect(() => {
    if (!isOpen || !initialFiles?.length) return;
    for (const file of initialFiles)
      startUpload(file, parentId, visibility, undefined, () => onUploadSuccess?.());
    onInitialFilesTaken?.();
  }, [isOpen, initialFiles]);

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
    <Modal
      title={t("upload.title")}
      icon="upload"
      size="lg"
      onClose={onClose}
      footer={
        <button onClick={onClose} className="btn btn-secondary">
          {t("common.close")}
        </button>
      }
    >
      {/* Ai được xem tệp: Riêng tư hoặc Công khai. Nơi lưu (S3/R2) do hệ thống tự chọn, không hiện cho người dùng */}
      <div className="mb-5">
        <span className="label">{t("upload.storageMode")}</span>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              {
                value: "private",
                icon: "lock",
                title: t("upload.privateTitle"),
                hint: t("upload.privateDesc"),
              },
              {
                value: "public",
                icon: "globe",
                title: t("upload.publicTitle"),
                hint: t("upload.publicDesc"),
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setVisibility(opt.value)}
              aria-pressed={visibility === opt.value}
              className={`relative cursor-pointer rounded-xl border p-4 text-left transition ${
                visibility === opt.value
                  ? "border-ink bg-surface ring-1 ring-ink"
                  : "border-line hover:border-line-strong hover:bg-muted/50"
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Icon name={opt.icon} /> {opt.title}
                {visibility === opt.value && (
                  <span className="ml-auto flex h-5 w-5 items-center justify-center bg-ink text-inverse">
                    <Icon name="check" size={12} strokeWidth={2.5} />
                  </span>
                )}
              </div>
              <div className="mt-1.5 text-xs leading-relaxed text-ink-2">{opt.hint}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Khu vực kéo thả tệp (Dropzone) */}
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition ${
          isDragging ? "border-ink bg-muted" : "border-line-strong hover:border-ink"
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
        <div className="mb-3 flex h-12 w-12 items-center justify-center bg-ink text-inverse">
          <Icon name="upload" size={20} />
        </div>
        <p className="text-sm font-medium text-ink">
          {t("upload.dragDropText")}{" "}
          <span className="font-semibold underline underline-offset-2">
            {t("upload.chooseFile")}
          </span>
        </p>
        <p className="mt-1.5 text-xs text-ink-3">
          {lang === "vi"
            ? "Hỗ trợ tải tệp đơn hoặc tệp lớn tới 1 GB (tự động chia mảnh 10 MB)"
            : "Supports single or large files up to 1 GB (automatic 10 MB chunking)"}
        </p>
      </div>

      {/* Danh sách các tệp đang hoặc đã tải lên */}
      {items.length > 0 && (
        <div className="mt-5 space-y-2 border-t border-line pt-4">
          <h4 className="label">
            {lang === "vi"
              ? `Danh sách tải lên (${items.length})`
              : `Upload list (${items.length})`}
          </h4>
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-3 rounded-lg border border-line p-3 text-sm"
            >
              <Icon name={nodeIcon({ type: "file", name: item.name })} className="text-ink-2" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3 font-medium text-ink">
                  <span className="truncate">{item.name}</span>
                  <span className="shrink-0 font-normal text-ink-3">{formatBytes(item.size)}</span>
                </div>
                {/* Thanh tiến trình %: lỗi/huỷ hiển thị vạch chéo */}
                <div className="mt-2 h-1.5 w-full overflow-hidden bg-muted">
                  <div
                    className={`h-full transition-all duration-200 ${
                      item.status === "error" || item.status === "cancelled" ? "stripes" : "bg-ink"
                    }`}
                    style={{ width: `${item.status === "error" ? 100 : item.progress}%` }}
                  />
                </div>
                {/* Thông báo trạng thái hoặc lỗi */}
                <div
                  className={`mt-1.5 flex items-center gap-1 text-xs ${
                    item.status === "completed" || item.status === "error"
                      ? "font-medium text-ink"
                      : "text-ink-3"
                  }`}
                >
                  {item.status === "pending" &&
                    (lang === "vi" ? "Đang chờ tới lượt..." : "Waiting in queue...")}
                  {item.status === "uploading" &&
                    (item.resumed
                      ? lang === "vi"
                        ? `Đang tải tiếp phần còn thiếu... ${item.progress}%`
                        : `Resuming missing parts... ${item.progress}%`
                      : lang === "vi"
                        ? `Đang tải... ${item.progress}%`
                        : `Uploading... ${item.progress}%`)}
                  {item.status === "completed" && (
                    <>
                      <Icon name="check" size={12} /> {t("upload.completed")}
                    </>
                  )}
                  {item.status === "error" && (
                    <>
                      <Icon name="alert" size={12} /> {lang === "vi" ? "Lỗi: " : "Error: "}
                      {item.errorMessage}
                    </>
                  )}
                  {item.status === "cancelled" && (lang === "vi" ? "Đã huỷ" : "Cancelled")}
                </div>
              </div>
              {/* Nút huỷ hoặc xoá */}
              {item.status === "uploading" || item.status === "pending" ? (
                <button onClick={() => cancelUpload(item.id)} className="btn btn-danger btn-sm">
                  {t("common.cancel")}
                </button>
              ) : item.status === "error" ? (
                <button onClick={() => retryUpload(item.id)} className="btn btn-secondary btn-sm">
                  {t("common.retry")}
                </button>
              ) : (
                <button
                  onClick={() => removeItem(item.id)}
                  className="icon-btn"
                  aria-label={lang === "vi" ? "Xoá khỏi danh sách" : "Remove from list"}
                >
                  <Icon name="x" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
