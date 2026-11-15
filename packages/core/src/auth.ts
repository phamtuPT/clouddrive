import { PROJECT_HEADER } from "@clouddrive/contracts";
import type { APIGatewayProxyEvent } from "aws-lambda";
import { AppError } from "./errors";
import { getApiKeyPrincipal } from "./repos/apiKeys";
import { getProjectOwner } from "./repos/projects";

export type Channel = "web" | "ext" | "public";

/**
 * Người gọi đã xác thực. Kênh public không có người gọi.
 * - userId: chủ dữ liệu mà request thao tác — userId Cognito (Drive cá nhân) hoặc projectId (kho dự án).
 *   Mọi repo tệp/chia sẻ/thùng rác/dung lượng dùng giá trị này.
 * - accountId: tài khoản Cognito đứng sau request (người đăng nhập, hoặc người tạo khoá API). Dùng cho
 *   những gì thuộc về con người: dự án, khoá API, hồ sơ.
 */
export type Caller = {
  userId: string;
  accountId: string;
  channel: Exclude<Channel, "public">;
};

export type CallerResolver = (
  event: APIGatewayProxyEvent,
  channel: Channel,
) => Promise<Caller | null>;

function header(event: APIGatewayProxyEvent, name: string): string | undefined {
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(event.headers ?? {}))
    if (key.toLowerCase() === wanted && value) return value.trim();
  return undefined;
}

/**
 * Header dự án chỉ đổi kho cho các operation về tệp. Các operation thuộc về con người (dự án, khoá API,
 * hồ sơ, ảnh đại diện) luôn chạy trên tài khoản đăng nhập.
 */
const ACCOUNT_RESOURCES = /^\/v1\/(developer(\/|$)|me$|me\/avatar-url$)/;

/**
 * Xác định người gọi (mục 4.3):
 * - web: Cognito authorizer đã kiểm tra JWT, lấy claims.sub; có header X-CloudDrive-Project thì
 *   thao tác trên kho dự án, sau khi kiểm tra người gọi là chủ dự án (không phải thì 404 như không tồn tại)
 * - ext: API Gateway đã kiểm tra x-api-key, tra apiKeyId → kho của dự án (hoặc Drive cá nhân với khoá cũ)
 * - public: không có
 */
export const resolveCaller: CallerResolver = async (event, channel) => {
  if (channel === "public") return null;

  if (channel === "web") {
    const sub = event.requestContext.authorizer?.claims?.sub as string | undefined;
    if (!sub) throw new AppError("UNAUTHORIZED", "Thiếu JWT hợp lệ");
    const projectId = header(event, PROJECT_HEADER);
    if (!projectId || ACCOUNT_RESOURCES.test(event.resource ?? event.path ?? ""))
      return { userId: sub, accountId: sub, channel };
    if ((await getProjectOwner(projectId)) !== sub)
      throw new AppError("NOT_FOUND", "Không tìm thấy dự án");
    return { userId: projectId, accountId: sub, channel };
  }

  const apiKeyId = event.requestContext.identity?.apiKeyId;
  const principal = apiKeyId ? await getApiKeyPrincipal(apiKeyId) : null;
  if (!principal) throw new AppError("UNAUTHORIZED", "API key không hợp lệ hoặc đã bị thu hồi");
  return { userId: principal.dataOwner, accountId: principal.accountId, channel };
};
