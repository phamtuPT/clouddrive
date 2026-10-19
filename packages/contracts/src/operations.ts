// Đọc openapi.yaml lúc chạy. CHỈ dùng trong Node (test, script build), không bundle vào Lambda hay web.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export type Channel = "web" | "ext" | "public";
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type Operation = {
  operationId: string;
  method: HttpMethod;
  /** Đường dẫn logic, chưa có tiền tố kênh, ví dụ "/nodes/{id}". */
  path: string;
  /** Tên hàm Lambda xử lý (x-cd-module). */
  module: string;
  channels: Channel[];
  /** Mã 2xx đầu tiên khai báo trong responses. */
  successStatus: number;
  /** JSON Schema của phản hồi thành công (còn chứa $ref tới #/components). */
  successSchema: unknown;
};

const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const CHANNEL_PREFIX: Record<Channel, string> = { web: "/v1", ext: "/ext/v1", public: "/v1" };

export const OPENAPI_PATH = fileURLToPath(new URL("../openapi.yaml", import.meta.url));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function loadOpenApi(): any {
  return parse(readFileSync(OPENAPI_PATH, "utf8"));
}

export function listOperations(doc = loadOpenApi()): Operation[] {
  const ops: Operation[] = [];
  for (const [path, item] of Object.entries<Record<string, unknown>>(doc.paths ?? {})) {
    for (const method of METHODS) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const op = item[method.toLowerCase()] as any;
      if (!op) continue;
      const [status, response] =
        Object.entries<{ content?: Record<string, { schema?: unknown }> }>(op.responses ?? {}).find(
          ([code]) => /^2\d\d$/.test(code),
        ) ?? [];
      ops.push({
        operationId: op.operationId,
        method,
        path,
        module: op["x-cd-module"],
        channels: op["x-cd-channels"] ?? [],
        successStatus: Number(status ?? 200),
        successSchema: response?.content?.["application/json"]?.schema,
      });
    }
  }
  return ops;
}

/** Đường dẫn thật trên API Gateway của một operation ở một kênh, ví dụ "/ext/v1/nodes/{id}". */
export function gatewayPath(op: Pick<Operation, "path">, channel: Channel): string {
  return `${CHANNEL_PREFIX[channel]}${op.path}`;
}

/** Khoá route dùng trong router của Lambda, ví dụ "GET /nodes/{id}". */
export function routeKey(op: Pick<Operation, "method" | "path">): string {
  return `${op.method} ${op.path}`;
}
