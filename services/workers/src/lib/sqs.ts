import { ChangeMessageVisibilityCommand, SQSClient } from "@aws-sdk/client-sqs";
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

/** Thử lại sau 30 s, 60 s, 120 s… tối đa 5 phút (thay vì chờ hết visibility timeout của hàng đợi). */
export function retryDelaySeconds(receiveCount: number): number {
  return Math.min(30 * 2 ** Math.max(0, receiveCount - 1), 300);
}

/** Lần nhận thứ mấy của message (1 = lần đầu). */
export const receiveCountOf = (record: SQSRecord) =>
  Number(record.attributes?.ApproximateReceiveCount ?? "1") || 1;

/** arn:aws:sqs:{region}:{account}:{name} → URL hàng đợi */
export function queueUrlFromArn(arn: string): string {
  const [, , , region, account, name] = arn.split(":");
  return `https://sqs.${region}.amazonaws.com/${account}/${name}`;
}

let sqs: SQSClient | undefined;

/**
 * Visibility timeout của hàng đợi move-storage là 90 phút (Lambda chạy tối đa 15 phút), nên message lỗi
 * mặc định phải chờ 90 phút mới được thử lại. Rút ngắn lại cho message vừa lỗi; lỗi khi đổi thì chỉ ghi log.
 */
async function scheduleRetry(record: SQSRecord): Promise<void> {
  if (!record.eventSourceARN || !record.receiptHandle) return;
  sqs ??= new SQSClient({});
  try {
    await sqs.send(
      new ChangeMessageVisibilityCommand({
        QueueUrl: queueUrlFromArn(record.eventSourceARN),
        ReceiptHandle: record.receiptHandle,
        VisibilityTimeout: retryDelaySeconds(receiveCountOf(record)),
      }),
    );
  } catch (err) {
    logger.warn("Không rút ngắn được thời gian chờ thử lại", {
      messageId: record.messageId,
      error: err as Error,
    });
  }
}

/**
 * Xử lý từng message trong batch; message nào lỗi thì báo lại (ReportBatchItemFailures)
 * để SQS gửi lại sau ít phút, quá 3 lần thì vào DLQ.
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
          receiveCount: receiveCountOf(record),
          error: err as Error,
        });
        await scheduleRetry(record);
        batchItemFailures.push({ itemIdentifier: record.messageId });
      }
    }
    return { batchItemFailures };
  };
}
