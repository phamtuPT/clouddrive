// Client gọi API kênh web (/v1) cho Developer Console, có kiểu sinh từ openapi.yaml.
// Dùng token Cognito của người đăng nhập cổng. projectApi(id) gửi thêm header X-CloudDrive-Project để mọi
// thao tác tệp, thư mục, upload, thùng rác chạy trên kho của dự án (server kiểm tra người gọi là chủ dự án).
import {
  PROJECT_HEADER,
  type ErrorCode,
  type ErrorEnvelope,
  type paths,
} from "@clouddrive/contracts";
import { getErrorMessage } from "@web/api/messages";
import createClient, { type Client, type Middleware } from "openapi-fetch";
import { getIdToken } from "./auth";
import { config } from "./config";

const baseUrl = `${config.apiUrl}/v1`;

const withToken: Middleware = {
  async onRequest({ request }) {
    const token = await getIdToken();
    if (token) request.headers.set("Authorization", `Bearer ${token}`);
    return request;
  },
};

/** Thao tác của tài khoản: dự án, khoá API, thống kê */
export const api = createClient<paths>({ baseUrl });
api.use(withToken);

const projectClients = new Map<string, Client<paths>>();

/** Thao tác trên kho tệp của một dự án */
export function projectApi(projectId: string): Client<paths> {
  let client = projectClients.get(projectId);
  if (!client) {
    client = createClient<paths>({ baseUrl });
    client.use(withToken, {
      onRequest({ request }) {
        request.headers.set(PROJECT_HEADER, projectId);
        return request;
      },
    });
    projectClients.set(projectId, client);
  }
  return client;
}

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, status: number) {
    super(getErrorMessage(code));
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

type FetchResult<D> = { data?: D; error?: unknown; response: Response };

/** Bóc vỏ { success, data }: trả data, hoặc ném ApiError với thông điệp theo ngôn ngữ đang chọn. */
export async function unwrap<D>(
  promise: Promise<FetchResult<D>>,
): Promise<D extends { data: infer T } ? T : D> {
  const { data, error, response } = await promise;
  if (response.ok && (data !== undefined || response.status === 204)) {
    if (typeof data === "object" && data !== null && "data" in data) {
      return (data as { data: unknown }).data as D extends { data: infer T } ? T : D;
    }
    return data as D extends { data: infer T } ? T : D;
  }
  const code = (error as ErrorEnvelope | undefined)?.error?.code ?? "INTERNAL_ERROR";
  throw new ApiError(code, response.status);
}
