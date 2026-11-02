// Import hàm tạo kết nối HTTP từ http.ts
import { createHttp, type Http } from "./http";
// Import bộ máy upload chung từ thư mục upload
import {
  uploadFile,
  type UploadRequest,
  type UploadTicket,
  type SignedParts,
  type UploadTransport,
} from "./upload";

// Kiểu dữ liệu cấu hình khi khởi tạo đối tượng CloudDrive
export type CloudDriveOptions = {
  apiKey: string; // Khoá API bí mật của nhà phát triển (bắt đầu bằng cd_live_...)
  baseUrl?: string; // Địa chỉ API cơ sở (tuỳ chọn, mặc định là prod: https://api.clouddrive.io.vn/ext/v1)
  fetch?: typeof fetch; // Hàm fetch tuỳ biến nếu cần
};

// Kiểu phạm vi truy cập: công khai hoặc riêng tư
export type Visibility = "public" | "private";

// Kiểu dữ liệu biểu diễn một tệp hoặc thư mục trả về cho developer
export type FileItem = {
  id: string; // Mã định danh duy nhất của tệp/thư mục
  type: "folder" | "file"; // Phân loại: thư mục hoặc tệp tin
  name: string; // Tên hiển thị của tệp/thư mục
  sizeBytes?: number; // Dung lượng tệp tính theo byte (thư mục không có)
  visibility?: Visibility; // Chế độ: công khai hay riêng tư
  url: string | null; // Đường dẫn tải/xem trực tiếp (nếu là tệp công khai)
  createdAt: string; // Ngày giờ tạo định dạng chuẩn ISO
};

// Kiểu kết quả trả về sau khi hoàn tất tải lên tệp
export type UploadResult = {
  id: string; // Mã tệp sau khi tạo thành công
  name: string; // Tên tệp
  sizeBytes: number; // Dung lượng tệp
  visibility: Visibility; // Chế độ hiển thị
  url: string | null; // URL xem ảnh/tệp trực tiếp (null nếu là tệp riêng tư)
};

// Kiểu dữ liệu tuỳ chọn khi tạo liên kết chia sẻ tệp
export type ShareOptions = {
  expiresIn: "1h" | "1d" | "7d" | null; // Thời hạn của link: 1 giờ, 1 ngày, 7 ngày, hoặc không thời hạn (null)
  password?: string; // Mật khẩu bảo vệ liên kết (tuỳ chọn)
  maxDownloads?: number; // Giới hạn số lượt tải tối đa (tuỳ chọn)
};

// Kiểu dữ liệu kết quả sau khi tạo link chia sẻ
export type ShareResult = {
  id: string; // Mã định danh liên kết chia sẻ (shareId)
  link: string; // Đường link đầy đủ gửi cho người nhận (dạng /s/:id)
  expiresAt: string | null; // Thời điểm hết hạn (null nếu vĩnh viễn)
};

// Địa chỉ cổng API Gateway mặc định cho kênh developer (/ext/v1)
const DEFAULT_BASE_URL = "https://api.clouddrive.io.vn/ext/v1";

/**
 * Lớp điều khiển SDK CloudDrive dành cho lập trình viên (Tuân thủ mục 5.5 của tài liệu đặc tả)
 */
export class CloudDrive {
  // Biến thành viên riêng tư để gửi các yêu cầu HTTP đã kèm sẵn header x-api-key
  private readonly http: Http;
  // Lưu lại baseUrl để tạo link chia sẻ
  private readonly baseUrl: string;
  // Lưu hàm fetch tuỳ biến (nếu có)
  private readonly fetchFn?: typeof fetch;

  /**
   * Hàm khởi tạo đối tượng CloudDrive với API key
   */
  constructor(opts: CloudDriveOptions) {
    // Kiểm tra bắt buộc phải có apiKey
    if (!opts.apiKey) {
      throw new Error("Thiếu apiKey: Vui lòng cung cấp API key để sử dụng CloudDrive SDK");
    }

    // Gán đường dẫn API cơ sở
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.fetchFn = opts.fetch;

    // Khởi tạo phương thức gọi HTTP kèm header x-api-key
    this.http = createHttp({
      baseUrl: this.baseUrl,
      headers: { "x-api-key": opts.apiKey },
      fetch: opts.fetch,
    });
  }

  /**
   * Tải tệp lên hệ thống: tự động chọn tải đơn (<= 100MB) hoặc tải nhiều phần (> 100MB)
   * Chạy được trên cả Trình duyệt (File/Blob) và Node.js (Uint8Array hoặc Blob qua fs.openAsBlob)
   */
  async upload(
    file: Blob | Uint8Array, // Dữ liệu tệp
    opts: {
      folder?: string; // Đường dẫn thư mục lưu trữ (ví dụ "/products", mặc định gốc)
      visibility: Visibility; // Chế độ tệp (bắt buộc: "public" hoặc "private")
      name?: string; // Tên tệp tuỳ chọn
      onProgress?: (percent: number) => void; // Hàm callback nhận tiến độ (0-100%)
      signal?: AbortSignal; // Tín hiệu cho phép huỷ thao tác
    },
  ): Promise<UploadResult> {
    // Chuyển đổi Uint8Array thành Blob nếu người dùng truyền mảng byte
    const blob: Blob =
      file instanceof Uint8Array
        ? new Blob([file as BlobPart], { type: "application/octet-stream" })
        : file;

    // Xác định ID của thư mục cha nếu có truyền đường dẫn thư mục
    let parentId: string | null = null;
    if (opts.folder && opts.folder !== "/" && opts.folder !== "") {
      // Gọi API giải quyết đường dẫn thư mục (tự động tạo nếu chưa có)
      const folderRes = await this.http<{ folderId: string | null }>("POST", "/folders/resolve", {
        path: opts.folder,
        create: true,
      });
      parentId = folderRes.folderId;
    }

    // Xây dựng bộ điều hợp giao tiếp mạng (UploadTransport) nối với các endpoint /ext/v1 của API Gateway
    const transport: UploadTransport<{
      id: string;
      name: string;
      sizeBytes?: number;
      visibility?: Visibility;
      publicUrl: string | null;
    }> = {
      // Gọi API xin cấp URL tải lên
      createUploadUrl: async (req: UploadRequest): Promise<UploadTicket> => {
        return this.http<UploadTicket>("POST", "/files/upload-url", req);
      },
      // Gọi API xin cấp lại presigned URL cho các phần tải multipart
      signParts: async (fileId: string, partNumbers?: number[]): Promise<SignedParts> => {
        return this.http<SignedParts>("POST", `/files/${fileId}/parts`, { partNumbers });
      },
      // Gọi API báo tải xong để ghép tệp và lưu vào cơ sở dữ liệu
      complete: async (fileId: string) => {
        return this.http<{
          id: string;
          name: string;
          sizeBytes?: number;
          visibility?: Visibility;
          publicUrl: string | null;
        }>("POST", `/files/${fileId}/complete`);
      },
      // Gọi API huỷ bỏ tệp tải dở
      abort: async (fileId: string): Promise<void> => {
        await this.http<void>("DELETE", `/files/${fileId}/upload`);
      },
    };

    // Gọi hàm uploadFile cốt lõi dùng chung
    const node = await uploadFile(blob, transport, {
      parentId,
      visibility: opts.visibility,
      name: opts.name,
      onProgress: (p) => opts.onProgress?.(p.percent),
      signal: opts.signal,
      fetch: this.fetchFn,
    });

    // Chuẩn hoá và trả về kết quả cho developer
    return {
      id: node.id,
      name: node.name,
      sizeBytes: node.sizeBytes ?? blob.size,
      visibility: node.visibility ?? opts.visibility,
      url: node.publicUrl ?? null,
    };
  }

  /**
   * Lấy danh sách toàn bộ tệp và thư mục trong một đường dẫn cụ thể (tự động phân trang lấy hết)
   */
  async list(folder = "/"): Promise<FileItem[]> {
    // Xác định parentId của thư mục cần duyệt
    let parentId: string | null = null;
    if (folder !== "/" && folder !== "") {
      const folderRes = await this.http<{ folderId: string | null }>("POST", "/folders/resolve", {
        path: folder,
        create: false,
      });
      // Thư mục không tồn tại: trả rỗng. (folderId null nghĩa là "không thấy", không phải thư mục gốc —
      // trước đây SDK liệt kê nhầm toàn bộ thư mục gốc.)
      if (!folderRes.folderId) return [];
      parentId = folderRes.folderId;
    }

    // Mảng gom toàn bộ kết quả của các trang
    const allItems: FileItem[] = [];
    // Con trỏ phân trang (cursor) bắt đầu từ rỗng
    let cursor: string | null = null;

    // Vòng lặp tải từng trang danh sách tệp cho đến khi hết
    do {
      // Xây dựng các tham số truy vấn URL
      const params = new URLSearchParams();
      if (parentId) params.set("parentId", parentId);
      params.set("limit", "50");
      if (cursor) params.set("cursor", cursor);

      // Gửi yêu cầu GET /nodes
      const pageData = await this.http<{
        items: Array<{
          id: string;
          type: "folder" | "file";
          name: string;
          sizeBytes?: number;
          visibility?: Visibility;
          publicUrl: string | null;
          createdAt: string;
        }>;
        nextCursor: string | null;
      }>("GET", `/nodes?${params.toString()}`);

      // Chuyển đổi và thêm các mục của trang này vào danh sách chung
      for (const item of pageData.items) {
        allItems.push({
          id: item.id,
          type: item.type,
          name: item.name,
          sizeBytes: item.sizeBytes,
          visibility: item.visibility,
          url: item.publicUrl,
          createdAt: item.createdAt,
        });
      }

      // Cập nhật con trỏ cho trang kế tiếp
      cursor = pageData.nextCursor;
    } while (cursor); // Lặp lại nếu vẫn còn trang tiếp theo

    // Trả về toàn bộ danh sách tệp/thư mục
    return allItems;
  }

  /**
   * Xoá một tệp hoặc thư mục (chuyển vào thùng rác, tự động xoá vĩnh viễn sau 30 ngày)
   */
  async delete(id: string): Promise<true> {
    // Gửi yêu cầu DELETE tới /nodes/:id
    await this.http<void>("DELETE", `/nodes/${id}`);
    // Trả về true khi thao tác xoá hoàn tất
    return true;
  }

  /**
   * Tạo liên kết chia sẻ tệp có thời hạn hoặc mật khẩu
   */
  async share(id: string, opts: ShareOptions): Promise<ShareResult> {
    // Gửi yêu cầu POST tạo liên kết chia sẻ
    const data = await this.http<{
      id: string;
      link?: string;
      expiresAt: string | null;
    }>("POST", `/files/${id}/shares`, {
      expiresIn: opts.expiresIn,
      password: opts.password,
      maxDownloads: opts.maxDownloads,
    });

    // Tạo link đầy đủ nếu máy chủ chưa gửi kèm
    const fullLink = data.link ?? `${this.baseUrl.replace(/\/ext\/v1.*$/, "")}/s/${data.id}`;

    // Trả về thông tin liên kết đã tạo
    return {
      id: data.id,
      link: fullLink,
      expiresAt: data.expiresAt,
    };
  }

  /**
   * Lấy đường link tải tệp: trả về URL công khai R2 nếu là tệp public,
   * hoặc trả về presigned URL tải xuống trong 5 phút nếu là tệp private
   */
  async getUrl(id: string): Promise<string> {
    // Thử gọi lấy presigned URL tải xuống riêng tư từ máy chủ
    const res = await this.http<{ url: string; expiresAt: string }>(
      "GET",
      `/files/${id}/download-url`,
    );
    // Trả về URL dùng để tải tệp
    return res.url;
  }
}
