import type { ErrorCode } from "@clouddrive/contracts";
import { ERROR_STATUS } from "@clouddrive/contracts";
import type { APIGatewayProxyResult } from "aws-lambda";

export type Headers = Record<string, string>;

export function json(status: number, body: unknown, headers: Headers = {}): APIGatewayProxyResult {
  return {
    statusCode: status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
    body: JSON.stringify(body),
  };
}

/** Vỏ thành công: { success: true, data }. */
export function success(data: unknown, status = 200, headers?: Headers): APIGatewayProxyResult {
  return json(status, { success: true, data: data ?? null }, headers);
}

/** Vỏ lỗi: { success: false, error: { code, message, details?, requestId? } }. */
export function failure(
  code: ErrorCode,
  message: string,
  opts: { details?: unknown; requestId?: string; headers?: Headers } = {},
): APIGatewayProxyResult {
  return json(
    ERROR_STATUS[code],
    {
      success: false,
      error: {
        code,
        message,
        ...(opts.details === undefined ? {} : { details: opts.details }),
        ...(opts.requestId ? { requestId: opts.requestId } : {}),
      },
    },
    opts.headers,
  );
}
