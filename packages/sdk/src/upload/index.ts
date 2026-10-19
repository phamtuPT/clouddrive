// Bộ máy upload dùng chung cho SDK và web (export qua "clouddrive-sdk/upload").
// Không tự biết cách xác thực: SDK truyền transport gọi bằng API key, web truyền transport gọi bằng JWT.
// Lợi viết phần này trong T07 và dùng lại ở T15.

export type UploadVisibility = "public" | "private";

/** Khớp với UploadUrlRequest trong openapi.yaml (kiểm tra ở test/contract-types.test.ts). */
export type UploadRequest = {
  name: string;
  sizeBytes: number;
  mimeType: string;
  parentId: string | null;
  visibility: UploadVisibility;
};

export type PartUrl = { partNumber: number; url: string };

export type UploadTicket =
  | {
      fileId: string;
      mode: "single";
      url: string;
      headers: Record<string, string>;
      expiresAt: string;
    }
  | {
      fileId: string;
      mode: "multipart";
      partSize: number;
      partCount: number;
      parts: PartUrl[];
      headers: Record<string, string>;
      expiresAt: string;
    };

export type SignedParts = {
  uploaded: { partNumber: number; etag: string; size: number }[];
  parts: PartUrl[];
  expiresAt: string;
};

/** Các lệnh gọi API mà bộ máy upload cần. */
export interface UploadTransport<TNode = unknown> {
  createUploadUrl(req: UploadRequest): Promise<UploadTicket>;
  signParts(fileId: string, partNumbers?: number[]): Promise<SignedParts>;
  complete(fileId: string): Promise<TNode>;
  abort(fileId: string): Promise<void>;
}

export type UploadProgress = { loaded: number; total: number; percent: number };

export type UploadOptions = {
  parentId: string | null;
  visibility: UploadVisibility;
  name?: string;
  onProgress?: (p: UploadProgress) => void;
  signal?: AbortSignal;
  /** Tải tiếp một upload dở (web lưu fileId vào localStorage). */
  resumeFileId?: string;
};

/**
 * Tải một tệp lên: tự chọn single (≤ 100 MB) hoặc multipart (10 MB/phần, 3 song song, thử lại 3 lần).
 * TODO(Lợi, T07): cài đặt.
 */
export async function uploadFile<TNode>(
  file: Blob,
  transport: UploadTransport<TNode>,
  opts: UploadOptions,
): Promise<TNode> {
  void file;
  void transport;
  void opts;
  throw new Error("uploadFile chưa được cài đặt (T07)");
}
