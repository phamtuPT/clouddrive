// Sinh định nghĩa API Gateway (OpenAPI 3.0 + phần mở rộng x-amazon-apigateway-*) từ packages/contracts/openapi.yaml.
// Kết quả: infra/modules/api/apigw.openapi.json — Terraform nạp bằng templatefile() và thay:
//   ${<module>_invoke_arn}  invoke ARN của hàm clouddrive-{env}-<module>
//   ${user_pool_arn}        ARN Cognito User Pool
// Chạy: pnpm build:apigw   (không sửa tay file sinh ra)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { ErrorCode } from "@clouddrive/contracts";
import { gatewayPath, listOperations, type Channel } from "@clouddrive/contracts/operations";

const OUT =
  process.argv[2] ?? fileURLToPath(new URL("../modules/api/apigw.openapi.json", import.meta.url));

const CORS = {
  "Access-Control-Allow-Origin": "'*'",
  // X-CloudDrive-Project: cổng developer thao tác trên kho của một dự án (core/auth.ts)
  "Access-Control-Allow-Headers": "'Content-Type,Authorization,x-api-key,X-CloudDrive-Project'",
  "Access-Control-Allow-Methods": "'GET,POST,PATCH,DELETE,OPTIONS'",
};

const SECURITY: Record<Channel, unknown[] | undefined> = {
  web: [{ cognito: [] }],
  ext: [{ api_key: [] }],
  public: undefined,
};

const pathParams = (path: string) =>
  [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({
    name: m[1],
    in: "path",
    required: true,
    schema: { type: "string" },
  }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const paths: Record<string, Record<string, any>> = {};

for (const op of listOperations()) {
  for (const channel of op.channels) {
    const path = gatewayPath(op, channel);
    paths[path] ??= {};
    paths[path][op.method.toLowerCase()] = {
      operationId: `${op.operationId}_${channel}`,
      parameters: pathParams(path),
      ...(SECURITY[channel] ? { security: SECURITY[channel] } : {}),
      responses: { default: { description: "Lambda proxy" } },
      "x-amazon-apigateway-integration": {
        type: "aws_proxy",
        httpMethod: "POST",
        uri: `\${${op.module.replace(/-/g, "_")}_invoke_arn}`,
        passthroughBehavior: "when_no_match",
      },
    };
  }
}

// Preflight CORS cho mọi đường dẫn (mock integration, không gọi Lambda)
for (const path of Object.keys(paths)) {
  paths[path]!.options = {
    parameters: pathParams(path),
    responses: {
      "200": {
        description: "CORS",
        headers: Object.fromEntries(
          Object.keys(CORS).map((h) => [h, { schema: { type: "string" } }]),
        ),
      },
    },
    "x-amazon-apigateway-integration": {
      type: "mock",
      requestTemplates: { "application/json": '{"statusCode": 200}' },
      responses: {
        default: {
          statusCode: "200",
          responseParameters: Object.fromEntries(
            Object.entries(CORS).map(([h, v]) => [`method.response.header.${h}`, v]),
          ),
        },
      },
    },
  };
}

// Lỗi do chính API Gateway trả (chưa tới Lambda) cũng dùng vỏ { success: false, error } + CORS
const gatewayResponse = (code: ErrorCode, statusCode?: number) => ({
  ...(statusCode ? { statusCode } : {}),
  responseParameters: Object.fromEntries(
    Object.entries(CORS).map(([h, v]) => [`gatewayresponse.header.${h}`, v]),
  ),
  responseTemplates: {
    "application/json": `{"success":false,"error":{"code":"${code}","message":$context.error.messageString,"requestId":"$context.requestId"}}`,
  },
});

const doc = {
  openapi: "3.0.1",
  info: { title: "clouddrive", version: "generated" },
  "x-amazon-apigateway-api-key-source": "HEADER",
  paths,
  components: {
    securitySchemes: {
      cognito: {
        type: "apiKey",
        name: "Authorization",
        in: "header",
        "x-amazon-apigateway-authtype": "cognito_user_pools",
        "x-amazon-apigateway-authorizer": {
          type: "cognito_user_pools",
          providerARNs: ["${user_pool_arn}"],
        },
      },
      api_key: { type: "apiKey", name: "x-api-key", in: "header" },
    },
  },
  "x-amazon-apigateway-gateway-responses": {
    DEFAULT_4XX: gatewayResponse("VALIDATION_ERROR"),
    DEFAULT_5XX: gatewayResponse("INTERNAL_ERROR"),
    UNAUTHORIZED: gatewayResponse("UNAUTHORIZED", 401),
    ACCESS_DENIED: gatewayResponse("FORBIDDEN", 403),
    INVALID_API_KEY: gatewayResponse("UNAUTHORIZED", 401),
    MISSING_AUTHENTICATION_TOKEN: gatewayResponse("NOT_FOUND", 404),
    THROTTLED: gatewayResponse("RATE_LIMITED", 429),
    QUOTA_EXCEEDED: gatewayResponse("API_QUOTA_EXCEEDED", 429),
  },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(doc, null, 2)}\n`);
const count = Object.values(paths).reduce((n, p) => n + Object.keys(p).length - 1, 0);
console.log(`Đã sinh ${count} method trên ${Object.keys(paths).length} đường dẫn → ${OUT}`);
