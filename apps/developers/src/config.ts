// Cấu hình đọc từ biến môi trường Vite (xem .env.example); CI điền theo output Terraform.
const env = import.meta.env;
const trim = (url: string) => url.replace(/\/$/, "");

export const config = {
  /** Gốc API, vd. https://api.clouddrive.io.vn */
  apiUrl: trim(env.VITE_API_URL ?? "https://api-dev.clouddrive.io.vn"),
  /** Môi trường đang chạy (CI đặt "dev" hoặc "prod"); khác "prod" thì hiện nhãn cạnh logo */
  stage: env.VITE_STAGE ?? "local",
  /** Web CloudDrive, nơi tạo và quản lý API key */
  appUrl: trim(env.VITE_APP_URL ?? "http://localhost:5173"),
};

/** Gốc của Developer API */
export const EXT_BASE = `${config.apiUrl}/ext/v1`;
/** Trang tạo API key trong web */
export const CONSOLE_URL = `${config.appUrl}/developer`;
