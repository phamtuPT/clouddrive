// Import hàm tải đơn từ file single.ts
import { uploadSingle } from "./single";
// Import hàm tải nhiều phần từ file multipart.ts
import { uploadMultipart } from "./multipart";

// Kiểu phạm vi hiển thị tệp: công khai hoặc riêng tư
export type UploadVisibility = "public" | "private";

/** Khớp với UploadUrlRequest trong openapi.yaml (kiểm tra ở test/contract-types.test.ts). */
export type UploadRequest = {
  name: string; // Tên tệp
  sizeBytes: number; // Kích thước tệp tính theo byte
  mimeType: string; // Định dạng MIME của tệp (ví dụ image/png)
  parentId: string | null; // ID thư mục chứa tệp, null nếu ở thư mục gốc
  visibility: UploadVisibility; // Chế độ hiển thị: công khai hay riêng tư
};

// Kiểu dữ liệu chứa số thứ tự phần và presigned URL tương ứng
export type PartUrl = { partNumber: number; url: string };

// Kiểu dữ liệu vé tải lên do server trả về sau khi đăng ký upload-url
export type UploadTicket =
  | {
      fileId: string; // Mã định danh tệp được cấp
      mode: "single"; // Chế độ tải đơn (cho tệp <= 100 MB)
      url: string; // URL presigned PUT để tải trực tiếp
      headers: Record<string, string>; // Tiêu đề HTTP bắt buộc gửi kèm
      expiresAt: string; // Thời gian hết hạn của URL
    }
  | {
      fileId: string; // Mã định danh tệp được cấp
      mode: "multipart"; // Chế độ tải nhiều phần (cho tệp > 100 MB)
      partSize: number; // Kích thước mỗi phần (mặc định 10 MB)
      partCount: number; // Tổng số phần cần chia
      parts: PartUrl[]; // Danh sách URL cho từng phần
      headers: Record<string, string>; // Tiêu đề HTTP gửi kèm
      expiresAt: string; // Thời hạn của các URL này
    };

// Kiểu dữ liệu phản hồi khi xin cấp lại URL hoặc kiểm tra tiến độ các phần đã tải
export type SignedParts = {
  uploaded: { partNumber: number; etag: string; size: number }[]; // Danh sách các phần đã có trên kho
  parts: PartUrl[]; // Danh sách các phần còn thiếu kèm URL mới
  expiresAt: string; // Thời hạn của URL mới
};

/** Các lệnh gọi API mà bộ máy upload cần để tương tác với backend. */
export interface UploadTransport<TNode = unknown> {
  createUploadUrl(req: UploadRequest): Promise<UploadTicket>; // Gọi POST /files/upload-url
  signParts(fileId: string, partNumbers?: number[]): Promise<SignedParts>; // Gọi POST /files/{id}/parts
  complete(fileId: string): Promise<TNode>; // Gọi POST /files/{id}/complete
  abort(fileId: string): Promise<void>; // Gọi DELETE /files/{id}/upload
}

// Kiểu dữ liệu cập nhật tiến độ tải lên cho giao diện
export type UploadProgress = { loaded: number; total: number; percent: number };

// Kiểu dữ liệu các tùy chọn khi gọi upload
export type UploadOptions = {
  parentId: string | null; // ID thư mục cha
  visibility: UploadVisibility; // Chế độ hiển thị
  name?: string; // Tên tệp tùy chọn
  onProgress?: (p: UploadProgress) => void; // Hàm nhận cập nhật tiến độ
  signal?: AbortSignal; // Tín hiệu hủy bỏ
  /** Tải tiếp một upload dở (web lưu fileId vào localStorage). */
  resumeFileId?: string;
  /** Callback nhận fileId ngay khi tạo vé thành công (để web kịp lưu vào localStorage) */
  onFileIdCreated?: (fileId: string) => void;
  /** Hàm fetch tuỳ biến (nếu dùng trong môi trường Node/test) */
  fetch?: typeof fetch;
};

/**
 * Tải một tệp lên: tự chọn single (<= 100 MB) hoặc multipart (10 MB/phần, 3 song song, thử lại 3 lần).
 * Được dùng chung cho cả Web App (React) và Thư viện SDK.
 */
export async function uploadFile<TNode>(
  file: Blob, // Đối tượng tệp cần tải lên (Blob hoặc File)
  transport: UploadTransport<TNode>, // Bộ điều khiển các API mạng
  opts: UploadOptions, // Các thiết lập đính kèm
): Promise<TNode> {
  // Lấy kích thước tệp theo byte
  const sizeBytes = file.size;

  // Xác định tên tệp: ưu tiên opts.name, sau đó là file.name nếu có, hoặc tên mặc định
  const name =
    opts.name || (typeof File !== "undefined" && file instanceof File ? file.name : "unnamed_file");

  // Xác định định dạng tệp, nếu rỗng thì dùng application/octet-stream
  const mimeType = file.type || "application/octet-stream";

  // Biến lưu mã tệp để dọn dẹp nếu người dùng huỷ
  let activeFileId: string | null = opts.resumeFileId ?? null;

  try {
    // Trường hợp 1: Người dùng muốn tải tiếp một tệp bị dở (Resume)
    if (opts.resumeFileId) {
      // Gán mã tệp đang khôi phục
      const fileId = opts.resumeFileId;
      // Gọi API lấy danh sách các phần đã tải lên kho lưu trữ và các phần còn thiếu
      const signedParts = await transport.signParts(fileId);

      // Tạo tập hợp các số thứ tự phần đã tải thành công để bỏ qua không tải lại
      const alreadyUploaded = new Set<number>(signedParts.uploaded.map((p) => p.partNumber));

      // Thực hiện tải tiếp các phần còn lại
      await uploadMultipart(
        file,
        fileId,
        10 * 1024 * 1024, // Kích thước phần cố định 10 MB theo chuẩn
        signedParts.parts,
        transport,
        {},
        alreadyUploaded,
        opts.onProgress,
        opts.signal,
        opts.fetch,
      );

      // Sau khi tải đủ các phần, gọi complete để chốt tệp và nhận đối tượng Node hoàn tất
      return await transport.complete(fileId);
    }

    // Trường hợp 2: Bắt đầu tải tệp mới từ đầu
    // Gửi yêu cầu lên backend xin cấp vé tải lên và presigned URL
    const ticket = await transport.createUploadUrl({
      name,
      sizeBytes,
      mimeType,
      parentId: opts.parentId,
      visibility: opts.visibility,
    });

    // Lưu mã tệp vừa tạo
    activeFileId = ticket.fileId;
    // Báo mã fileId cho giao diện lưu vào localStorage để phòng khi F5 tải lại
    if (opts.onFileIdCreated) {
      opts.onFileIdCreated(ticket.fileId);
    }

    // Nếu kích thước tệp <= 100 MB, server sẽ trả về mode "single"
    if (ticket.mode === "single") {
      // Thực hiện tải một lần toàn bộ tệp thẳng lên S3 hoặc R2
      await uploadSingle(
        ticket.url,
        ticket.headers,
        file,
        opts.onProgress,
        opts.signal,
        opts.fetch,
      );
      // Gọi complete báo server kiểm tra kích thước thật và hoàn tất tệp
      return await transport.complete(ticket.fileId);
    }

    // Nếu kích thước tệp > 100 MB, server sẽ trả về mode "multipart"
    if (ticket.mode === "multipart") {
      // Thực hiện chia mảnh và tải nhiều phần song song 3 luồng
      await uploadMultipart(
        file,
        ticket.fileId,
        ticket.partSize,
        ticket.parts,
        transport,
        ticket.headers,
        new Set<number>(), // Chưa có phần nào tải trước đó
        opts.onProgress,
        opts.signal,
        opts.fetch,
      );

      // Gọi complete để server ghép các mảnh tệp lại và tạo node hoàn chỉnh
      return await transport.complete(ticket.fileId);
    }

    // Ném lỗi nếu kiểu vé không xác định
    throw new Error("Chế độ tải lên không hợp lệ");
  } catch (error) {
    // Nếu bị huỷ bởi người dùng và đã có fileId được tạo
    if (opts.signal?.aborted && activeFileId) {
      try {
        // Gửi lệnh huỷ tải lên để server giải phóng dung lượng đã tạm giữ
        await transport.abort(activeFileId);
      } catch {
        // Bỏ qua lỗi huỷ nền để tránh che lấp lỗi huỷ chính
      }
    }
    // Ném lỗi ra ngoài cho phía gọi xử lý
    throw error;
  }
}
