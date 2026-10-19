import { ERROR_STATUS, type ErrorCode } from "@clouddrive/contracts";

/** Ném AppError ở bất kỳ đâu; router đổi thành phản hồi { success: false, error } đúng mã HTTP. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message?: string, details?: unknown) {
    super(message ?? code);
    this.name = "AppError";
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
  }
}

/** Dùng trong khung: route nào chưa làm thì trả 501 NOT_IMPLEMENTED. */
export function notImplemented(what: string): never {
  throw new AppError("NOT_IMPLEMENTED", `${what} chưa được cài đặt`);
}
