// Tiện ích cho unit test: dựng event API Gateway giả. Không dùng trong code chạy thật.
import type { APIGatewayProxyEvent } from "aws-lambda";

export function apiEvent(opts: {
  method: string;
  /** Resource đầy đủ như API Gateway gửi, ví dụ "/v1/nodes/{id}" hoặc "/ext/v1/nodes". */
  resource: string;
  pathParameters?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
  /** Kênh web: sub trong JWT. */
  sub?: string;
  /** Kênh ext: apiKeyId do API Gateway điền. */
  apiKeyId?: string;
  headers?: Record<string, string>;
}): APIGatewayProxyEvent {
  return {
    resource: opts.resource,
    path: opts.resource,
    httpMethod: opts.method,
    headers: opts.headers ?? {},
    multiValueHeaders: {},
    queryStringParameters: opts.query ?? null,
    multiValueQueryStringParameters: null,
    pathParameters: opts.pathParameters ?? null,
    stageVariables: null,
    body: opts.body === undefined ? null : JSON.stringify(opts.body),
    isBase64Encoded: false,
    requestContext: {
      requestId: "test-request",
      authorizer: opts.sub ? { claims: { sub: opts.sub } } : undefined,
      identity: { apiKeyId: opts.apiKeyId },
    } as unknown as APIGatewayProxyEvent["requestContext"],
  };
}
