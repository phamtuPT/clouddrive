import type { components } from "./generated/api";

/** Danh sách mã lỗi lấy từ openapi.yaml (components.schemas.ErrorCode). */
export type ErrorCode = components["schemas"]["ErrorCode"];

/**
 * Mã lỗi → HTTP status (mục 5.4 của đặc tả).
 * `satisfies` bắt lỗi biên dịch nếu openapi.yaml thêm/bớt mã mà bảng này chưa sửa theo.
 */
export const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  SHARE_PASSWORD_REQUIRED: 401,
  FORBIDDEN: 403,
  SHARE_PASSWORD_INVALID: 403,
  NOT_FOUND: 404,
  INVALID_MOVE: 409,
  NODE_BUSY: 409,
  UPLOAD_INCOMPLETE: 409,
  API_KEY_LIMIT: 409,
  PROJECT_LIMIT: 409,
  PROJECT_NOT_EMPTY: 409,
  SHARE_EXPIRED: 410,
  SHARE_EXHAUSTED: 410,
  SHARE_REVOKED: 410,
  STORAGE_QUOTA_EXCEEDED: 413,
  FILE_TOO_LARGE: 413,
  SIZE_MISMATCH: 422,
  VISIBILITY_SIZE_LIMIT: 422,
  TREE_TOO_LARGE: 422,
  RATE_LIMITED: 429,
  API_QUOTA_EXCEEDED: 429,
  SHARE_LOCKED: 429,
  INTERNAL_ERROR: 500,
  NOT_IMPLEMENTED: 501,
} as const satisfies Record<ErrorCode, number>;

export const ERROR_CODES = Object.keys(ERROR_STATUS) as ErrorCode[];
