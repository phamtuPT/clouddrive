import { createHttp, type Http } from "./http";

export type CloudDriveOptions = {
  apiKey: string;
  /** Mặc định: URL API dev; đổi khi dùng prod. */
  baseUrl?: string;
  fetch?: typeof fetch;
};

export type Visibility = "public" | "private";

export type FileItem = {
  id: string;
  type: "folder" | "file";
  name: string;
  sizeBytes?: number;
  visibility?: Visibility;
  url: string | null;
  createdAt: string;
};

export type UploadResult = {
  id: string;
  name: string;
  sizeBytes: number;
  visibility: Visibility;
  /** null nếu riêng tư. */
  url: string | null;
};

export type ShareOptions = {
  expiresIn: "1h" | "1d" | "7d" | null;
  password?: string;
  maxDownloads?: number;
};

export type ShareResult = { id: string; link: string; expiresAt: string | null };

const DEFAULT_BASE_URL = "https://xxxxxxxxxx.execute-api.ap-southeast-1.amazonaws.com/dev/ext/v1";

/**
 * Client CloudDrive cho developer (mục 5.5 của đặc tả).
 * TODO(Lợi, T15): cài đặt các hàm bên dưới.
 */
export class CloudDrive {
  private readonly http: Http;

  constructor(opts: CloudDriveOptions) {
    if (!opts.apiKey) throw new Error("Thiếu apiKey");
    this.http = createHttp({
      baseUrl: opts.baseUrl ?? DEFAULT_BASE_URL,
      headers: { "x-api-key": opts.apiKey },
      fetch: opts.fetch,
    });
  }

  /** file: File | Blob | Uint8Array. Trên Node dùng `await fs.openAsBlob(path)`. */
  async upload(
    file: Blob | Uint8Array,
    opts: {
      folder?: string;
      visibility: Visibility;
      name?: string;
      onProgress?: (percent: number) => void;
      signal?: AbortSignal;
    },
  ): Promise<UploadResult> {
    void file;
    void opts;
    throw new Error("upload() chưa được cài đặt (T15)");
  }

  async list(folder = "/"): Promise<FileItem[]> {
    void folder;
    void this.http;
    throw new Error("list() chưa được cài đặt (T15)");
  }

  /** Đưa vào thùng rác; tự xoá hẳn sau 30 ngày. */
  async delete(id: string): Promise<true> {
    void id;
    throw new Error("delete() chưa được cài đặt (T15)");
  }

  async share(id: string, opts: ShareOptions): Promise<ShareResult> {
    void id;
    void opts;
    throw new Error("share() chưa được cài đặt (T15)");
  }

  /** Link công khai, hoặc link tải 5 phút nếu riêng tư. */
  async getUrl(id: string): Promise<string> {
    void id;
    throw new Error("getUrl() chưa được cài đặt (T15)");
  }
}
