// Đọc biến môi trường. Danh sách và ý nghĩa: packages/contracts/env.md

export type EnvName =
  | "STAGE"
  | "TABLE_NAME"
  | "WEB_ORIGIN"
  | "S3_PRIVATE_BUCKET"
  | "R2_ENABLED"
  | "R2_ACCOUNT_ID"
  | "R2_PUBLIC_BUCKET"
  | "R2_TRASH_BUCKET"
  | "R2_PUBLIC_BASE_URL"
  | "R2_CREDENTIALS_PARAM"
  | "THUMBNAIL_QUEUE_URL"
  | "MOVE_QUEUE_URL"
  | "PURGE_FUNCTION_NAME"
  | "SHARE_BASE_URL"
  | "USAGE_PLAN_ID"
  | "USER_POOL_ID";

/** Đọc một biến bắt buộc; thiếu thì ném lỗi ngay để dễ phát hiện cấu hình sai. */
export function env(name: EnvName): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`Thiếu biến môi trường ${name} (xem packages/contracts/env.md)`);
  }
  return value;
}

/** Đọc một biến không bắt buộc. */
export function optionalEnv(name: EnvName): string | undefined {
  const value = process.env[name];
  return value === "" ? undefined : value;
}

export function flag(name: EnvName, fallback = false): boolean {
  const value = optionalEnv(name);
  return value === undefined ? fallback : value === "true";
}
