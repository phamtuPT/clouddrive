/** Lỗi trả về từ API CloudDrive (mã lỗi xem mục 5.4 của đặc tả). */
export class CloudDriveError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(opts: {
    code: string;
    status: number;
    message: string;
    requestId?: string;
    details?: unknown;
  }) {
    super(opts.message);
    this.name = "CloudDriveError";
    this.code = opts.code;
    this.status = opts.status;
    this.requestId = opts.requestId;
    this.details = opts.details;
  }
}
