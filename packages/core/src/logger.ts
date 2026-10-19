import { Logger } from "@aws-lambda-powertools/logger";

/** Logger JSON dùng chung (tên service lấy từ POWERTOOLS_SERVICE_NAME). */
export const logger = new Logger({
  serviceName: process.env.POWERTOOLS_SERVICE_NAME ?? "clouddrive",
});
