import { env, flag } from "@clouddrive/core";
import type { Location, StorageAdapter } from "./adapter";
import { createR2Adapter } from "./r2";
import { createS3Adapter } from "./s3";

const cache = new Map<Location, StorageAdapter>();

/**
 * Lấy adapter theo nơi lưu. Code nghiệp vụ chỉ gọi hàm này, không tự tạo client S3/R2.
 * R2_ENABLED=false (trước khi có R2): "r2-*" tạm trỏ về S3 để hệ thống vẫn chạy đủ.
 */
export function getAdapter(location: Location): StorageAdapter {
  const cached = cache.get(location);
  if (cached) return cached;

  const useS3 = location === "s3" || !flag("R2_ENABLED");
  const adapter = useS3
    ? createS3Adapter({ bucket: env("S3_PRIVATE_BUCKET") })
    : createR2Adapter({
        location: location as "r2-public" | "r2-trash",
        accountId: env("R2_ACCOUNT_ID"),
        bucket: env(location === "r2-public" ? "R2_PUBLIC_BUCKET" : "R2_TRASH_BUCKET"),
        publicBaseUrl: location === "r2-public" ? env("R2_PUBLIC_BASE_URL") : undefined,
        credentialsParam: env("R2_CREDENTIALS_PARAM"),
      });

  cache.set(location, adapter);
  return adapter;
}

/** Nơi lưu của tệp mới tải lên theo chế độ. */
export function locationFor(visibility: "public" | "private"): Location {
  return visibility === "public" ? "r2-public" : "s3";
}
