import type { APIGatewayProxyEvent } from "aws-lambda";
import { AppError } from "./errors";
import { getApiKeyOwner } from "./repos/apiKeys";

export type Channel = "web" | "ext" | "public";

/** Người gọi đã xác thực. Kênh public không có người gọi. */
export type Caller = { userId: string; channel: Exclude<Channel, "public"> };

export type CallerResolver = (
  event: APIGatewayProxyEvent,
  channel: Channel,
) => Promise<Caller | null>;

/**
 * Xác định người gọi (mục 4.3):
 * - web: Cognito authorizer đã kiểm tra JWT, lấy claims.sub
 * - ext: API Gateway đã kiểm tra x-api-key, tra apiKeyId → userId
 * - public: không có
 */
export const resolveCaller: CallerResolver = async (event, channel) => {
  if (channel === "public") return null;

  if (channel === "web") {
    const sub = event.requestContext.authorizer?.claims?.sub as string | undefined;
    if (!sub) throw new AppError("UNAUTHORIZED", "Thiếu JWT hợp lệ");
    return { userId: sub, channel };
  }

  const apiKeyId = event.requestContext.identity?.apiKeyId;
  const userId = apiKeyId ? await getApiKeyOwner(apiKeyId) : null;
  if (!userId) throw new AppError("UNAUTHORIZED", "API key không hợp lệ hoặc đã bị thu hồi");
  return { userId, channel };
};
