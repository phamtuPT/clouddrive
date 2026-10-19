import type { SQSEvent } from "aws-lambda";
import { describe, expect, it } from "vitest";
import { sqsHandler } from "../src/lib/sqs";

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
