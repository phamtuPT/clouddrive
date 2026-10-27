import type { QueueMessage } from "@clouddrive/contracts";
import type {
  Context,
  SQSBatchItemFailure,
  SQSBatchResponse,
  SQSEvent,
  SQSRecord,
} from "aws-lambda";
import { logger } from "@clouddrive/core";

type MessageOf<T extends QueueMessage["type"]> = Extract<QueueMessage, { type: T }>;

/**
 * Xử lý từng message trong batch; message nào lỗi thì báo lại (ReportBatchItemFailures)
 * để SQS gửi lại, quá 3 lần thì vào DLQ.
 */
export function sqsHandler<T extends QueueMessage["type"]>(
  type: T,
  process: (message: MessageOf<T>, record: SQSRecord, context?: Context) => Promise<void>,
) {
  return async (event: SQSEvent, context?: Context): Promise<SQSBatchResponse> => {
    const batchItemFailures: SQSBatchItemFailure[] = [];
    for (const record of event.Records) {
      try {
        const message = JSON.parse(record.body) as QueueMessage;
        if (message.type !== type)
          throw new Error(`Sai loại message: ${message.type}, cần ${type}`);
        await process(message as MessageOf<T>, record, context);
      } catch (err) {
        logger.error("Xử lý message thất bại", {
          messageId: record.messageId,
          error: err as Error,
        });
        batchItemFailures.push({ itemIdentifier: record.messageId });
      }
    }
    return { batchItemFailures };
  };
}
