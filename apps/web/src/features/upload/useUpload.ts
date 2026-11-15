// Import hook useState, useCallback và useRef từ thư viện React
import { useState, useCallback, useRef } from "react";
// Import hàm upload lõi và các kiểu từ thư viện clouddrive-sdk/upload
import {
  uploadFile,
  type UploadProgress,
  type UploadTransport,
  type UploadVisibility,
} from "clouddrive-sdk/upload";
// Import client gọi API và hàm unwrap bóc tách dữ liệu
import { ApiError, api, unwrap } from "../../api/client";
import { MULTIPART_THRESHOLD, PENDING_UPLOAD_TTL_HOURS } from "@clouddrive/contracts";
// Import kiểu đối tượng Node chuẩn
import type { Node } from "@clouddrive/contracts";
// Import hàm phát âm thanh thông báo hoàn tất tải lên
import { playUploadNotificationSound } from "../../lib/notificationSound";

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
  resumed?: boolean; // Đang tải tiếp phần còn thiếu của lần trước
  parentId: string | null; // Thư mục đích (để bấm "Thử lại")
  visibility: UploadVisibility;
  onSuccess?: (node: Node) => void;
};

// Khoá lưu trữ danh sách tệp tải dở vào bộ nhớ trình duyệt localStorage
const STORAGE_KEY = "clouddrive_pending_uploads";

/**
 * Số tệp tải lên cùng lúc. Chọn nhiều tệp hơn thì các tệp còn lại chờ ở trạng thái "pending":
 * mỗi lượt tải đều ghi vào bộ đếm dung lượng của tài khoản, chạy hàng chục lượt song song chỉ làm
 * các request tranh nhau (và chia nhỏ băng thông) chứ không nhanh hơn.
 */
export const MAX_PARALLEL_UPLOADS = 3;

/**
 * Tải tiếp (F4): chỉ upload multipart (> 100 MB) tải tiếp được. fileId được lưu theo "dấu vân tay" của tệp
 * (thư mục đích, chế độ, tên, kích thước, thời điểm sửa) nên chọn lại đúng tệp đó sau khi tải lại trang
 * hoặc mất mạng sẽ chỉ tải các phần còn thiếu. Quá 24 giờ thì máy chủ đã dọn upload dở nên bỏ bản ghi.
 */
type SavedUpload = { fileId: string; savedAt: number };
const fingerprint = (file: File, parentId: string | null, visibility: UploadVisibility) =>
  [parentId ?? "root", visibility, file.name, file.size, file.lastModified].join("|");

function readSaved(): Record<string, SavedUpload> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Record<
      string,
      SavedUpload
    >;
    const cutoff = Date.now() - PENDING_UPLOAD_TTL_HOURS * 3600_000;
    // Bỏ bản ghi quá hạn (kể cả dạng cũ chưa có savedAt)
    return Object.fromEntries(
      Object.entries(saved).filter(([, v]) => v?.fileId && (v.savedAt ?? 0) > cutoff),
    );
  } catch {
    return {};
  }
}

function writeSaved(update: (saved: Record<string, SavedUpload>) => void) {
  try {
    const saved = readSaved();
    update(saved);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Trình duyệt chặn localStorage: chỉ mất khả năng tải tiếp sau khi tải lại trang
  }
}

/**
 * Hook tuỳ biến quản lý hàng đợi và quá trình tải lên tệp cho giao diện Web
 */
export function useUpload() {
  // Trạng thái danh sách các tệp đang hoặc đã đưa vào hàng đợi tải lên
  const [items, setItems] = useState<UploadItem[]>([]);

  // Hàng đợi: số lượt đang tải và các lượt đang chờ chỗ trống
  const activeCount = useRef(0);
  const waiting = useRef<Array<() => void>>([]);

  /** Chờ tới lượt; trả false nếu người dùng huỷ khi còn đang chờ. */
  const acquireSlot = useCallback((signal: AbortSignal): Promise<boolean> => {
    if (signal.aborted) return Promise.resolve(false);
    if (activeCount.current < MAX_PARALLEL_UPLOADS) {
      activeCount.current += 1;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const take = () => {
        signal.removeEventListener("abort", onAbort);
        activeCount.current += 1;
        resolve(true);
      };
      const onAbort = () => {
        waiting.current = waiting.current.filter((w) => w !== take);
        resolve(false);
      };
      waiting.current.push(take);
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }, []);

  const releaseSlot = useCallback(() => {
    activeCount.current -= 1;
    waiting.current.shift()?.();
  }, []);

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
      resumeFileId?: string, // Mã tệp muốn tải tiếp (mặc định: tự tìm lượt tải dở của chính tệp này)
      onSuccess?: (node: Node) => void, // Callback khi tải xong thành công
    ) => {
      // Tạo mã định danh duy nhất cho hàng đợi cục bộ
      const queueId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      // Tạo AbortController để cho phép người dùng bấm huỷ bất kỳ lúc nào
      const abortController = new AbortController();
      const key = fingerprint(file, parentId, visibility);
      const multipart = file.size > MULTIPART_THRESHOLD;
      const savedId = resumeFileId ?? (multipart ? readSaved()[key]?.fileId : undefined);

      // Tạo mục mới trong hàng đợi
      const newItem: UploadItem = {
        id: queueId,
        file,
        name: file.name,
        size: file.size,
        progress: 0,
        status: "pending",
        abortController,
        remoteFileId: savedId,
        resumed: Boolean(savedId),
        parentId,
        visibility,
        onSuccess,
      };

      // Đưa mục mới vào danh sách hàng đợi trên màn hình
      setItems((prev) => [newItem, ...prev]);
      const patch = (changes: Partial<UploadItem>) =>
        setItems((prev) => prev.map((it) => (it.id === queueId ? { ...it, ...changes } : it)));

      const run = (resumeId: string | undefined) =>
        uploadFile(file, createWebTransport(), {
          parentId,
          visibility,
          name: file.name,
          resumeFileId: resumeId,
          signal: abortController.signal,
          // Khi nhận được fileId từ server thì lưu vào localStorage để phòng khi F5 tải lại
          onFileIdCreated: (fileId) => {
            if (multipart)
              writeSaved((saved) => {
                saved[key] = { fileId, savedAt: Date.now() };
              });
            patch({ remoteFileId: fileId });
          },
          // Cập nhật phần trăm tiến độ lên màn hình
          onProgress: (progress: UploadProgress) => patch({ progress: progress.percent }),
        });

      // Chờ tới lượt (tối đa MAX_PARALLEL_UPLOADS tệp tải cùng lúc)
      if (!(await acquireSlot(abortController.signal))) {
        patch({ status: "cancelled", errorMessage: "Đã huỷ tải lên" });
        return;
      }
      patch({ status: "uploading" });

      try {
        let completedNode: Node;
        try {
          completedNode = await run(savedId);
        } catch (err) {
          // Lượt tải dở không còn trên máy chủ (đã huỷ, đã xong, bị dọn sau 24 giờ): tải lại từ đầu
          const stale =
            Boolean(savedId) &&
            !abortController.signal.aborted &&
            err instanceof ApiError &&
            (err.status === 404 || err.status === 409);
          if (!stale) throw err;
          writeSaved((saved) => {
            delete saved[key];
          });
          patch({ resumed: false, progress: 0, remoteFileId: undefined });
          completedNode = await run(undefined);
        }

        // Xoá tệp khỏi localStorage sau khi đã hoàn tất tải lên
        writeSaved((saved) => {
          delete saved[key];
        });
        patch({ status: "completed", progress: 100 });

        // Phát chuông thông báo hoàn tất tải lên (nếu người dùng bật trong Cài đặt)
        playUploadNotificationSound();

        // Gọi hàm callback thông báo thành công cho bên ngoài
        if (onSuccess) onSuccess(completedNode);
      } catch (err: unknown) {
        // Kiểm tra xem có phải do người dùng chủ động huỷ không
        const isCancelled = abortController.signal.aborted;
        // Huỷ thì máy chủ đã xoá lượt tải; lỗi mạng thì giữ lại để tải tiếp
        if (isCancelled)
          writeSaved((saved) => {
            delete saved[key];
          });
        patch({
          status: isCancelled ? "cancelled" : "error",
          errorMessage: isCancelled ? "Đã huỷ tải lên" : (err as Error)?.message || "Lỗi tải lên",
        });
      } finally {
        releaseSlot();
      }
    },
    [createWebTransport, acquireSlot, releaseSlot],
  );

  // Thử lại một lượt tải lỗi (vd. mất mạng): tệp multipart sẽ tải tiếp phần còn thiếu
  const retryUpload = useCallback(
    (queueId: string) => {
      const target = items.find((it) => it.id === queueId);
      if (!target) return;
      setItems((prev) => prev.filter((it) => it.id !== queueId));
      void startUpload(
        target.file,
        target.parentId,
        target.visibility,
        undefined,
        target.onSuccess,
      );
    },
    [items, startUpload],
  );

  // Hàm huỷ bỏ quá trình tải lên của một mục
  const cancelUpload = useCallback((queueId: string) => {
    setItems((prev) => {
      // Tìm mục cần huỷ
      const target = prev.find((it) => it.id === queueId);
      if (target && (target.status === "uploading" || target.status === "pending")) {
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
    retryUpload,
    cancelUpload,
    removeItem,
  };
}
