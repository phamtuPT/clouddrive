// Cấu hình đọc từ biến môi trường Vite (xem .env.example); CI điền theo output Terraform.
const env = import.meta.env;
const trim = (url: string) => url.replace(/\/$/, "");

export const config = {
  /** Gốc API, vd. https://api.clouddrive.io.vn */
  apiUrl: trim(env.VITE_API_URL ?? "https://api-dev.clouddrive.io.vn"),
  /** Môi trường đang chạy (CI đặt "dev" hoặc "prod"); khác "prod" thì hiện nhãn cạnh logo */
  stage: env.VITE_STAGE ?? "local",
  /** Web CloudDrive cho người dùng (Drive) */
  appUrl: trim(env.VITE_APP_URL ?? "http://localhost:5173"),
  /**
   * Cognito dùng chung user pool với web: developer đăng nhập bằng chính tài khoản CloudDrive
   * (Hosted UI: email hoặc Google) để quản lý API key ngay trong cổng.
   */
  cognito: {
    userPoolId: env.VITE_COGNITO_USER_POOL_ID ?? "",
    clientId: env.VITE_COGNITO_CLIENT_ID ?? "",
    domain: env.VITE_COGNITO_DOMAIN ?? "",
    /** Phải nằm trong callback URL của app client (Terraform: <developers_url>/console) */
    redirectUrl: env.VITE_REDIRECT_URL ?? `${window.location.origin}/console`,
  },
};

/** Gốc của Developer API */
export const EXT_BASE = `${config.apiUrl}/ext/v1`;
/** Trang quản lý API key trong cổng developer */
export const CONSOLE_URL = "/console";
