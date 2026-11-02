import type { SQSEvent } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { queueUrlFromArn, retryDelaySeconds, sqsHandler } from "../src/lib/sqs";

const event = (...bodies: unknown[]): SQSEvent =>
  ({
    Records: bodies.map((body, i) => ({ messageId: `m${i}`, body: JSON.stringify(body) })),
  }) as SQSEvent;

describe("sqsHandler", () => {
  it("chỉ báo lại message bị lỗi", async () => {
    const seen: string[] = [];
    const handler = sqsHandler("GENERATE_THUMBNAIL", async (msg) => {
      if (msg.nodeId === "bad") throw new Error("boom");
      seen.push(msg.nodeId);
    });
    const res = await handler(
      event(
        { type: "GENERATE_THUMBNAIL", nodeId: "ok" },
        { type: "GENERATE_THUMBNAIL", nodeId: "bad" },
        { type: "MOVE_STORAGE", nodeId: "wrong-type" },
      ),
    );
    expect(seen).toEqual(["ok"]);
    expect(res.batchItemFailures.map((f) => f.itemIdentifier)).toEqual(["m1", "m2"]);
  });
});

describe("thử lại", () => {
  it("30 s, 60 s, 120 s… tối đa 5 phút", () => {
    expect([1, 2, 3, 4, 5, 9].map(retryDelaySeconds)).toEqual([30, 60, 120, 240, 300, 300]);
  });

  it("đổi ARN hàng đợi thành URL", () => {
    expect(
      queueUrlFromArn("arn:aws:sqs:ap-southeast-1:123456789012:clouddrive-dev-thumbnail"),
    ).toBe("https://sqs.ap-southeast-1.amazonaws.com/123456789012/clouddrive-dev-thumbnail");
  });
});
