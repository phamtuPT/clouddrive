import type { QueueMessage } from "@clouddrive/contracts";
import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";

let client: SQSClient | undefined;

/** Gửi một message SQS có kiểu (xem packages/contracts/src/messages.ts). */
export async function sendMessage(queueUrl: string, message: QueueMessage): Promise<void> {
  client ??= new SQSClient({});
  await client.send(
    new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify(message) }),
  );
}
