// Cấu hình đọc từ biến môi trường Vite (xem .env.example).
const env = import.meta.env;

export const config = {
  /** Chỉ bật mock khi chạy dev; bản build luôn gọi API thật. */
  useMock: env.DEV && env.VITE_USE_MOCK === "true",
  apiUrl: env.VITE_API_URL ?? "http://localhost:5173/mock-api/v1",
  /** Môi trường đang chạy (CI đặt "dev" hoặc "prod"); khác "prod" thì hiện nhãn cạnh logo */
  stage: env.VITE_STAGE ?? "local",
  /** Cổng tài liệu cho developer (apps/developers) */
  developersUrl: (env.VITE_DEVELOPERS_URL ?? "http://localhost:5175").replace(/\/$/, ""),
  cognito: {
    userPoolId: env.VITE_COGNITO_USER_POOL_ID ?? "",
    clientId: env.VITE_COGNITO_CLIENT_ID ?? "",
    domain: env.VITE_COGNITO_DOMAIN ?? "",
    redirectUrl: env.VITE_REDIRECT_URL ?? `${window.location.origin}/`,
  },
};
