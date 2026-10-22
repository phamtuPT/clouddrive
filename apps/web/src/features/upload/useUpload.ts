// Import hook useState và useCallback từ thư viện React
import { useState, useCallback } from "react";
// Import hàm upload lõi và các kiểu từ thư viện clouddrive-sdk/upload
import {
  uploadFile,
  type UploadProgress,
  type UploadTransport,
  type UploadVisibility,
} from "clouddrive-sdk/upload";
// Import client gọi API và hàm unwrap bóc tách dữ liệu
import { api, unwrap } from "../../api/client";
// Import kiểu đối tượng Node chuẩn
import type { Node } from "@clouddrive/contracts";

// Kiểu dữ liệu lưu thông tin một mục tải lên trên giao diện
export type UploadItem = {
  id: string; // Mã định danh cục bộ của lượt tải
  file: File; // Đối tượng tệp tin được chọn từ máy
  name: string; // Tên tệp
  size: number; // Kích thước tệp (byte)
  progress: number; // Tiến độ tải lên từ 0 đến 100%
  status: "pending" | "uploading" | "completed" | "error" | "cancelled"; // Trạng thái tải
  errorMessage?: string; // Thông báo lỗi nếu gặp sự cố
  abortController: AbortController; // Bộ điều khiển cho phép huỷ tiến trình tải
  remoteFileId?: string; // Mã fileId từ máy chủ cấp (dùng để khôi phục tải tiếp)
};

// Khoá lưu trữ danh sách tệp tải dở vào bộ nhớ trình duyệt localStorage
const STORAGE_KEY = "clouddrive_pending_uploads";

/**
 * Hook tuỳ biến quản lý hàng đợi và quá trình tải lên tệp cho giao diện Web
 */
export function useUpload() {
  // Trạng thái danh sách các tệp đang hoặc đã đưa vào hàng đợi tải lên
  const [items, setItems] = useState<UploadItem[]>([]);

  // Hàm tạo đối tượng transport kết nối với API backend qua mã JWT của người dùng
  const createWebTransport = useCallback((): UploadTransport<Node> => {
    return {
      // Gọi API xin cấp URL tải lên
      createUploadUrl: async (req) => {
        return unwrap(api.POST("/files/upload-url", { body: req }));
      },
      // Gọi API xin cấp lại presigned URL cho các phần tải multipart
      signParts: async (fileId, partNumbers) => {
        return unwrap(
          api.POST("/files/{id}/parts", {
            params: { path: { id: fileId } },
            body: { partNumbers },
          }),
        );
      },
      // Gọi API báo hoàn tất tệp
      complete: async (fileId) => {
        return unwrap(
          api.POST("/files/{id}/complete", {
            params: { path: { id: fileId } },
          }),
        );
      },
      // Gọi API huỷ bỏ lượt tải
      abort: async (fileId) => {
        await unwrap(
          api.DELETE("/files/{id}/upload", {
            params: { path: { id: fileId } },
          }),
        );
      },
    };
  }, []);

  // Hàm thực hiện tải một tệp cụ thể
  const startUpload = useCallback(
    async (
      file: File, // Tệp cần tải
      parentId: string | null, // Thư mục lưu trữ
      visibility: UploadVisibility, // Chế độ: công khai hay riêng tư
      resumeFileId?: string, // Mã tệp nếu muốn tải tiếp
      onSuccess?: (node: Node) => void, // Callback khi tải xong thành công
    ) => {
      // Tạo mã định danh duy nhất cho hàng đợi cục bộ
      const queueId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      // Tạo AbortController để cho phép người dùng bấm huỷ bất kỳ lúc nào
      const abortController = new AbortController();

      // Tạo mục mới trong hàng đợi
      const newItem: UploadItem = {
        id: queueId,
        file,
        name: file.name,
        size: file.size,
        progress: 0,
        status: "uploading",
        abortController,
        remoteFileId: resumeFileId,
      };

      // Đưa mục mới vào danh sách hàng đợi trên màn hình
      setItems((prev) => [newItem, ...prev]);

      try {
        // Khởi tạo bộ transport kết nối API
        const transport = createWebTransport();

        // Gọi hàm tải tệp cốt lõi
        const completedNode = await uploadFile(file, transport, {
          parentId,
          visibility,
          name: file.name,
          resumeFileId,
          signal: abortController.signal,
          // Khi nhận được fileId từ server thì lưu vào localStorage để phòng khi F5 tải lại
          onFileIdCreated: (fileId) => {
            try {
              // Đọc danh sách cũ từ localStorage
              const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
              // Lưu tệp này vào bộ nhớ tạm
              saved[file.name] = { fileId, parentId, visibility, size: file.size };
              localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
            } catch {
              // Bỏ qua lỗi nếu trình duyệt chặn localStorage
            }
            // Cập nhật remoteFileId vào mục hiển thị
            setItems((prev) =>
              prev.map((it) => (it.id === queueId ? { ...it, remoteFileId: fileId } : it)),
            );
          },
          // Cập nhật phần trăm tiến độ lên màn hình
          onProgress: (progress: UploadProgress) => {
            setItems((prev) =>
              prev.map((it) => (it.id === queueId ? { ...it, progress: progress.percent } : it)),
            );
          },
        });

        // Xoá tệp khỏi localStorage sau khi đã hoàn tất tải lên
        try {
          const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
          delete saved[file.name];
          localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
        } catch {
          // Bỏ qua
        }

        // Cập nhật trạng thái mục này là đã hoàn thành
        setItems((prev) =>
          prev.map((it) =>
            it.id === queueId ? { ...it, status: "completed", progress: 100 } : it,
          ),
        );

        // Gọi hàm callback thông báo thành công cho bên ngoài
        if (onSuccess) onSuccess(completedNode);
      } catch (err: unknown) {
        // Kiểm tra xem có phải do người dùng chủ động huỷ không
        const isCancelled = abortController.signal.aborted;
        // Cập nhật trạng thái thất bại hoặc đã huỷ lên giao diện
        setItems((prev) =>
          prev.map((it) =>
            it.id === queueId
              ? {
                  ...it,
                  status: isCancelled ? "cancelled" : "error",
                  errorMessage: isCancelled
                    ? "Đã huỷ tải lên"
                    : (err as Error)?.message || "Lỗi tải lên",
                }
              : it,
          ),
        );
      }
    },
    [createWebTransport],
  );

  // Hàm huỷ bỏ quá trình tải lên của một mục
  const cancelUpload = useCallback((queueId: string) => {
    setItems((prev) => {
      // Tìm mục cần huỷ
      const target = prev.find((it) => it.id === queueId);
      if (target && target.status === "uploading") {
        // Kích hoạt tín hiệu huỷ
        target.abortController.abort();
      }
      return prev.map((it) => (it.id === queueId ? { ...it, status: "cancelled" } : it));
    });
  }, []);

  // Hàm xoá một mục khỏi danh sách hiển thị
  const removeItem = useCallback((queueId: string) => {
    setItems((prev) => prev.filter((it) => it.id !== queueId));
  }, []);

  // Trả về các trạng thái và hàm điều khiển
  return {
    items,
    startUpload,
    cancelUpload,
    removeItem,
  };
}
