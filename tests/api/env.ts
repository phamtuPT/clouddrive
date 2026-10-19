// Cấu hình test tích hợp, đọc từ biến môi trường (.env.test KHÔNG commit):
//   API_URL=https://xxxx.execute-api.ap-southeast-1.amazonaws.com/dev   (không có /v1)
//   TEST_ID_TOKEN=...   ID token của tài khoản test (kênh web)
//   TEST_API_KEY=cd_live_...   (kênh ext)
export const API_URL = process.env.API_URL?.replace(/\/$/, "");
export const TEST_ID_TOKEN = process.env.TEST_ID_TOKEN;
export const TEST_API_KEY = process.env.TEST_API_KEY;

export async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, init);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}
