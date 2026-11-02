// Giao diện chung che đi khác biệt giữa S3 và R2 (mục 4.2 của đặc tả).
// Chỉ dùng tính năng mà CẢ HAI nhà cung cấp đều hỗ trợ.
import type { Readable } from "node:stream";
import type { Location } from "@clouddrive/contracts";

export type { Location };

/**
 * Cache-Control cho mọi đối tượng trong bucket R2 công khai. Tên miền riêng (files.*) đi qua CDN của
 * Cloudflare: không có header này thì bản sao ở edge còn tải được sau khi tệp vào thùng rác / đổi sang
 * riêng tư. "no-cache" vẫn cho edge giữ bản sao nhưng buộc hỏi lại R2 mỗi lần (tệp đã gỡ → 404 ngay).
 */
export const PUBLIC_CACHE_CONTROL = "public, no-cache";

export type PresignPutOptions = {
  contentType: string;
  /** Ký thêm Content-Disposition (tệp HTML/SVG/JS công khai). */
  contentDisposition?: string;
  expiresIn: number;
};

export type PartInfo = { partNumber: number; etag: string; size: number };

export interface StorageAdapter {
  readonly location: Location;

  presignPut(key: string, opts: PresignPutOptions): Promise<string>;

  /** Trả uploadId. */
  createMultipart(key: string, contentType: string): Promise<string>;
  presignPart(
    key: string,
    uploadId: string,
    partNumber: number,
    expiresIn: number,
  ): Promise<string>;
  listParts(key: string, uploadId: string): Promise<PartInfo[]>;
  completeMultipart(key: string, uploadId: string, parts: Omit<PartInfo, "size">[]): Promise<void>;
  abortMultipart(key: string, uploadId: string): Promise<void>;

  /** null nếu đối tượng không tồn tại. */
  head(key: string): Promise<{ size: number; contentType?: string } | null>;
  presignGet(key: string, opts: { expiresIn: number; downloadName?: string }): Promise<string>;
  /** URL công khai vĩnh viễn; null nếu kho không public. */
  publicUrl(key: string): string | null;

  getStream(key: string): Promise<Readable>;
  putStream(key: string, body: Readable, contentType: string): Promise<void>;
  /** Copy phía server — chỉ khi nguồn và đích cùng nhà cung cấp. */
  copyFrom(src: { location: Location; key: string }, destKey: string): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Khoá đối tượng: f/{nodeId}/{tên đã làm sạch}; thumbnail: t/{nodeId}.webp */
export const objectKeys = {
  file: (nodeId: string, name: string) => `f/${nodeId}/${safeObjectName(name)}`,
  thumbnail: (nodeId: string) => `t/${nodeId}.webp`,
};

/** Tên an toàn cho URL: bỏ dấu, chỉ giữ a-z 0-9 . _ -, tối đa 100 ký tự. */
export function safeObjectName(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|-+$/g, "")
    .slice(0, 100);
  return cleaned || "file";
}
