import type { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from "aws-lambda";
import { ZodError } from "zod";
import {
  resolveCaller as defaultResolveCaller,
  type Caller,
  type CallerResolver,
  type Channel,
} from "./auth";
import { optionalEnv } from "./config";
import { AppError } from "./errors";
import { logger } from "./logger";
import { failure, success, type Headers } from "./response";

export type RequestContext = {
  event: APIGatewayProxyEvent;
  channel: Channel;
  /** null ở kênh public. */
  caller: Caller | null;
  requestId: string;
  params: Record<string, string>;
  query: Record<string, string>;
  /** Body đã parse JSON (chưa kiểm tra — dùng zod trong handler). */
  body: unknown;
};

/** Handler trả về `data` (200) hoặc `reply(data, status)` để đổi mã HTTP. */
export type RouteHandler = (ctx: RequestContext) => Promise<unknown>;

/** Khoá route: "METHOD /đường-dẫn-logic", ví dụ "GET /nodes/{id}" (không có /v1, /ext/v1). */
export type Routes = Record<
  `${"GET" | "POST" | "PUT" | "PATCH" | "DELETE"} /${string}`,
  RouteHandler
>;

const REPLY = Symbol("reply");
type Reply = { [REPLY]: true; status: number; data: unknown };

export function reply(data: unknown, status = 200): Reply {
  return { [REPLY]: true, status, data };
}

const isReply = (value: unknown): value is Reply =>
  typeof value === "object" && value !== null && REPLY in value;

/** Tách kênh và đường dẫn logic từ event.resource của API Gateway. */
export function parseResource(resource: string): { channel: Channel; path: string } {
  if (resource.startsWith("/ext/v1/"))
    return { channel: "ext", path: resource.slice("/ext/v1".length) };
  if (resource.startsWith("/v1/public/"))
    return { channel: "public", path: resource.slice("/v1".length) };
  if (resource.startsWith("/v1/")) return { channel: "web", path: resource.slice("/v1".length) };
  return { channel: "public", path: resource };
}

/**
 * Kênh web chỉ cho các origin trong WEB_ORIGIN (có thể nhiều, cách nhau dấu phẩy: tên miền chính và
 * http://localhost:5173 khi chạy web ở máy với API dev). Origin của request nằm trong danh sách thì trả lại
 * đúng origin đó, không thì trả origin đầu tiên (trình duyệt sẽ chặn).
 */
export function corsHeaders(channel: Channel, requestOrigin?: string): Headers {
  if (channel !== "web") return { "Access-Control-Allow-Origin": "*", Vary: "Origin" };
  const allowed = (optionalEnv("WEB_ORIGIN") ?? "*")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  const origin =
    allowed.includes("*") || !allowed.length
      ? "*"
      : requestOrigin && allowed.includes(requestOrigin)
        ? requestOrigin
        : allowed[0]!;
  return { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
}

function parseBody(event: APIGatewayProxyEvent): unknown {
  if (!event.body) return undefined;
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("VALIDATION_ERROR", "Body không phải JSON hợp lệ");
  }
}

const compact = (record: Record<string, string | undefined> | null): Record<string, string> =>
  Object.fromEntries(
    Object.entries(record ?? {}).filter((e): e is [string, string] => e[1] !== undefined),
  );

/**
 * Tạo handler Lambda cho một hàm phục vụ nhiều route.
 * Router lo: xác định kênh + người gọi, parse body, đổi AppError/ZodError thành vỏ lỗi, header CORS.
 */
export function createRouter(routes: Routes, opts: { resolveCaller?: CallerResolver } = {}) {
  const resolveCaller = opts.resolveCaller ?? defaultResolveCaller;

  const handler = async (
    event: APIGatewayProxyEvent,
    context?: Context,
  ): Promise<APIGatewayProxyResult> => {
    const requestId = event.requestContext?.requestId ?? context?.awsRequestId ?? "local";
    const { channel, path } = parseResource(event.resource);
    const requestOrigin = event.headers?.origin ?? event.headers?.Origin;
    const headers = corsHeaders(channel, requestOrigin);
    if (context) logger.addContext(context);
    logger.appendKeys({ requestId, channel });

    try {
      const route = routes[`${event.httpMethod.toUpperCase()} ${path}` as keyof Routes];
      if (!route) throw new AppError("NOT_FOUND", `Không có route ${event.httpMethod} ${path}`);

      const caller = await resolveCaller(event, channel);
      if (caller) logger.appendKeys({ userId: caller.userId });

      const result = await route({
        event,
        channel,
        caller,
        requestId,
        params: compact(event.pathParameters),
        query: compact(event.queryStringParameters),
        body: parseBody(event),
      });
      return isReply(result)
        ? success(result.data, result.status, headers)
        : success(result, 200, headers);
    } catch (err) {
      if (err instanceof AppError) {
        if (err.status >= 500) logger.error(err.message, { code: err.code });
        return failure(err.code, err.message, { details: err.details, requestId, headers });
      }
      if (err instanceof ZodError) {
        return failure("VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ", {
          details: err.issues,
          requestId,
          headers,
        });
      }
      logger.error("Lỗi không lường trước", err as Error);
      return failure("INTERNAL_ERROR", "Lỗi hệ thống", { requestId, headers });
    }
  };

  return Object.assign(handler, { routes });
}
