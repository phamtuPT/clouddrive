// Client gọi API kênh web (/v1) có kiểu sinh từ openapi.yaml.
import type { ErrorCode, ErrorEnvelope, paths } from "@clouddrive/contracts";
import createClient from "openapi-fetch";
import { getIdToken } from "../auth/amplify";
import { config } from "../config";
import { errorMessages } from "./messages.vi";

export const api = createClient<paths>({ baseUrl: config.apiUrl });

// Gắn JWT Cognito vào mọi request (bỏ qua khi chạy mock).
api.use({
  async onRequest({ request }) {
    if (!config.useMock) {
      const token = await getIdToken();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
    }
    return request;
  },
});

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, status: number) {
    super(errorMessages[code] ?? errorMessages.INTERNAL_ERROR);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

type FetchResult<D> = { data?: D; error?: unknown; response: Response };

/**
 * Bóc vỏ { success, data }: trả data, hoặc ném ApiError với câu tiếng Việt.
 * Ví dụ: const page = await unwrap(api.GET("/nodes", { params: { query: { parentId } } }));
 */
export async function unwrap<D>(
  promise: Promise<FetchResult<D>>,
): Promise<D extends { data: infer T } ? T : D> {
  const { data, error, response } = await promise;
  if (data) {
    if (typeof data === "object" && data !== null && "data" in data) {
      return (data as { data: unknown }).data as D extends { data: infer T } ? T : D;
    }
    return data as D extends { data: infer T } ? T : D;
  }
  const code = (error as ErrorEnvelope | undefined)?.error?.code ?? "INTERNAL_ERROR";
  throw new ApiError(code, response.status);
}
