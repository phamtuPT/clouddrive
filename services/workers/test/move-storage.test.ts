import { Readable } from "node:stream";
import {
  DeleteItemCommand,
  DynamoDBClient,
  PutItemCommand,
  UpdateItemCommand,
} from "@aws-sdk/client-dynamodb";
import { ChangeMessageVisibilityCommand, SQSClient } from "@aws-sdk/client-sqs";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { MoveStorage } from "@clouddrive/contracts";
import type { StorageAdapter } from "@clouddrive/storage";
import type { SQSEvent } from "aws-lambda";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Kho giả trong bộ nhớ theo kho vật lý (R2 tắt thì r2-* dùng chung kho "s3", như factory.ts)
const stores = new Map<string, Map<string, Buffer>>();
const physical = (location: string) =>
  location === "s3" || process.env.R2_ENABLED !== "true" ? "s3" : location;
const store = (location: string) => {
  const name = physical(location);
  if (!stores.has(name)) stores.set(name, new Map());
  return stores.get(name)!;
};
const calls: string[] = [];

vi.mock("@clouddrive/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@clouddrive/storage")>();
  return {
    ...actual,
    getAdapter: (location: string) =>
      ({
        location,
        head: async (key: string) => {
          const data = store(location).get(key);
          return data ? { size: data.length } : null;
        },
        getStream: async (key: string) => Readable.from([store(location).get(key)!]),
        putStream: async (key: string, body: Readable) => {
          calls.push(`putStream ${location} ${key}`);
          const chunks: Buffer[] = [];
          for await (const c of body) chunks.push(Buffer.from(c as Uint8Array));
          store(location).set(key, Buffer.concat(chunks));
        },
        copyFrom: async (src: { location: string; key: string }, key: string) => {
          calls.push(`copyFrom ${src.location}→${location} ${key}`);
          store(location).set(key, store(src.location).get(src.key)!);
        },
        delete: async (key: string) => {
          calls.push(`delete ${location} ${key}`);
          store(location).delete(key);
        },
      }) as unknown as StorageAdapter,
  };
});

const { handler, moveStorage, visibilityAfter } =
  await import("../src/functions/move-storage/handler");

const doc = mockClient(DynamoDBDocumentClient);
const raw = mockClient(DynamoDBClient);

const FILE = "f/n1/anh.png";
const THUMB = "t/n1.webp";

const message = (from: string, to: string, reason = "VISIBILITY"): MoveStorage =>
  ({
    type: "MOVE_STORAGE",
    nodeId: "n1",
    userId: "u1",
    from,
    to,
    reason,
    requestedAt: "2026-10-27T00:00:00.000Z",
  }) as MoveStorage;

const node = (extra: Record<string, unknown> = {}) => ({
  PK: "USER#u1",
  SK: "NODE#n1",
  moving: true,
  location: "s3",
  storageKey: FILE,
  thumbnailKey: THUMB,
  mimeType: "image/png",
  visibility: "private",
  ...extra,
});

beforeEach(() => {
  vi.stubEnv("TABLE_NAME", "clouddrive-test");
  vi.stubEnv("R2_ENABLED", "true");
  doc.reset();
  raw.reset();
  stores.clear();
  calls.length = 0;
  doc.on(UpdateCommand).resolves({});
});
afterEach(() => vi.unstubAllEnvs());

describe("visibilityAfter", () => {
  it("S3 → private, R2 public → public, thùng rác giữ nguyên", () => {
    expect(visibilityAfter("s3", "public")).toBe("private");
    expect(visibilityAfter("r2-public", "private")).toBe("public");
    expect(visibilityAfter("r2-trash", "public")).toBe("public");
  });
});

describe("moveStorage", () => {
  it("riêng tư → công khai: stream S3 → R2, cập nhật có điều kiện, xoá bản cũ", async () => {
    store("s3").set(FILE, Buffer.from("file"));
    store("s3").set(THUMB, Buffer.from("thumb"));
    doc.on(GetCommand).resolves({ Item: node() });

    await moveStorage(message("s3", "r2-public"));

    expect(store("r2-public").get(FILE)?.toString()).toBe("file");
    expect(store("r2-public").get(THUMB)?.toString()).toBe("thumb");
    expect(store("s3").size).toBe(0);
    expect(calls).toContain(`putStream r2-public ${FILE}`);

    const update = doc.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(update.ConditionExpression).toBe("moving = :true AND #loc = :from");
    expect(update.UpdateExpression).toContain("visibility = :vis");
    expect(update.UpdateExpression).not.toContain("REMOVE");
    expect(update.ExpressionAttributeValues).toMatchObject({
      ":to": "r2-public",
      ":from": "s3",
      ":vis": "public",
      ":false": false,
    });
  });

  it("vào thùng rác: R2 public → R2 trash bằng copyFrom, giữ visibility", async () => {
    store("r2-public").set(FILE, Buffer.from("file"));
    doc.on(GetCommand).resolves({
      Item: node({ location: "r2-public", visibility: "public", thumbnailKey: undefined }),
    });

    await moveStorage(message("r2-public", "r2-trash", "TRASH"));

    expect(calls).toEqual([`copyFrom r2-public→r2-trash ${FILE}`, `delete r2-public ${FILE}`]);
    const values = doc.commandCalls(UpdateCommand)[0]!.args[0].input.ExpressionAttributeValues;
    expect(values).toMatchObject({ ":to": "r2-trash", ":vis": "public" });
  });

  it("chạy lại sau khi đã xong (location ≠ from, moving = false): chỉ dọn bản cũ", async () => {
    store("s3").set(FILE, Buffer.from("old"));
    doc.on(GetCommand).resolves({ Item: node({ moving: false, location: "r2-public" }) });

    await moveStorage(message("s3", "r2-public"));

    expect(store("s3").has(FILE)).toBe(false);
    expect(doc.commandCalls(UpdateCommand)).toHaveLength(0);
    expect(calls.filter((c) => c.startsWith("putStream"))).toHaveLength(0);
  });

  it("message cũ khi node đã quay về kho nguồn (xoá rồi khôi phục): không xoá gì", async () => {
    store("r2-public").set(FILE, Buffer.from("file"));
    doc.on(GetCommand).resolves({ Item: node({ moving: false, location: "r2-public" }) });

    await moveStorage(message("r2-public", "r2-trash", "TRASH"));

    expect(store("r2-public").has(FILE)).toBe(true);
    expect(calls).toEqual([]);
  });

  it("đang có lượt chuyển khác (moving, location ≠ from): không đụng vào", async () => {
    store("r2-public").set(FILE, Buffer.from("file"));
    doc.on(GetCommand).resolves({ Item: node({ moving: true, location: "r2-trash" }) });

    await moveStorage(message("r2-public", "r2-trash", "TRASH"));

    expect(calls).toEqual([]);
  });

  it("điều kiện sai (lượt khác vừa xong): không xoá bản cũ", async () => {
    store("s3").set(FILE, Buffer.from("file"));
    doc.on(GetCommand).resolves({ Item: node({ thumbnailKey: undefined }) });
    doc
      .on(UpdateCommand)
      .rejects(Object.assign(new Error("cond"), { name: "ConditionalCheckFailedException" }));

    await moveStorage(message("s3", "r2-public"));

    expect(store("s3").has(FILE)).toBe(true);
    expect(calls.some((c) => c.startsWith("delete"))).toBe(false);
  });

  it("thumbnail không còn ở kho nguồn: vẫn chuyển tệp và bỏ thumbnailKey", async () => {
    store("s3").set(FILE, Buffer.from("file"));
    doc.on(GetCommand).resolves({ Item: node() });

    await moveStorage(message("s3", "r2-public"));

    const update = doc.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(update.UpdateExpression).toContain("REMOVE thumbnailKey");
  });

  it("tệp nguồn mất → ném lỗi (SQS gửi lại, quá 3 lần vào DLQ), không cập nhật", async () => {
    doc.on(GetCommand).resolves({ Item: node() });
    await expect(moveStorage(message("s3", "r2-public"))).rejects.toThrow(/Không thấy tệp/);
    expect(doc.commandCalls(UpdateCommand)).toHaveLength(0);
  });

  it("R2 chưa bật: r2-* nằm chung S3 → chỉ đổi metadata, không copy, không xoá tệp", async () => {
    vi.stubEnv("R2_ENABLED", "false");
    store("s3").set(FILE, Buffer.from("file"));
    doc.on(GetCommand).resolves({ Item: node() });

    await moveStorage(message("s3", "r2-public"));

    expect(calls).toEqual([]);
    expect(store("s3").has(FILE)).toBe(true);
    expect(
      doc.commandCalls(UpdateCommand)[0]!.args[0].input.ExpressionAttributeValues,
    ).toMatchObject({ ":to": "r2-public", ":vis": "public" });
  });

  it("node đã bị xoá vĩnh viễn: bỏ qua", async () => {
    doc.on(GetCommand).resolves({});
    await expect(moveStorage(message("s3", "r2-public"))).resolves.toBeUndefined();
    expect(calls).toEqual([]);
  });
});

describe("handler (Idempotency)", () => {
  const event = (body: unknown, receiveCount = 1): SQSEvent =>
    ({
      Records: [
        {
          messageId: "m1",
          body: JSON.stringify(body),
          receiptHandle: "rh-1",
          eventSourceARN: "arn:aws:sqs:ap-southeast-1:123456789012:clouddrive-test-move-storage",
          attributes: { ApproximateReceiveCount: String(receiveCount) },
        },
      ],
    }) as unknown as SQSEvent;
  const sqs = mockClient(SQSClient);
  beforeEach(() => {
    sqs.reset();
    sqs.on(ChangeMessageVisibilityCommand).resolves({});
    raw.on(PutItemCommand).resolves({});
    raw.on(UpdateItemCommand).resolves({});
    raw.on(DeleteItemCommand).resolves({});
  });
  const releaseCalls = () =>
    doc
      .commandCalls(UpdateCommand)
      .map((c) => c.args[0].input)
      .filter((input) => !String(input.UpdateExpression).includes("#loc = :to"));

  it("lỗi (vd. 403 từ R2): thử lại sau 30 s thay vì chờ visibility timeout 90 phút", async () => {
    doc.on(GetCommand).resolves({ Item: node({ thumbnailKey: undefined }) });
    const res = await handler(event(message("s3", "r2-public")));
    expect(res.batchItemFailures).toEqual([{ itemIdentifier: "m1" }]);
    expect(sqs.commandCalls(ChangeMessageVisibilityCommand)[0]!.args[0].input).toEqual({
      QueueUrl:
        "https://sqs.ap-southeast-1.amazonaws.com/123456789012/clouddrive-test-move-storage",
      ReceiptHandle: "rh-1",
      VisibilityTimeout: 30,
    });
    expect(releaseCalls()).toEqual([]);
  });

  it("lần thử cuối vẫn lỗi: trả node về kho cũ (moving = false, chế độ theo kho cũ)", async () => {
    doc.on(GetCommand).resolves({ Item: node({ thumbnailKey: undefined }) });
    const res = await handler(event(message("s3", "r2-public"), 3));
    expect(res.batchItemFailures).toHaveLength(1);
    const [release] = releaseCalls();
    expect(release?.ConditionExpression).toBe("moving = :true AND #loc = :from");
    expect(release?.ExpressionAttributeValues).toMatchObject({
      ":false": false,
      ":from": "s3",
      ":vis": "private",
    });
  });

  it("ghi bản ghi idempotency vào bảng chính (PK cố định, TTL ở cột ttl) rồi chuyển kho", async () => {
    store("s3").set(FILE, Buffer.from("file"));
    doc.on(GetCommand).resolves({ Item: node({ thumbnailKey: undefined }) });
    raw.on(PutItemCommand).resolves({});
    raw.on(UpdateItemCommand).resolves({});

    const res = await handler(event(message("s3", "r2-public")));

    expect(res.batchItemFailures).toEqual([]);
    expect(store("r2-public").has(FILE)).toBe(true);
    const put = raw.commandCalls(PutItemCommand)[0]!.args[0].input;
    expect(put.TableName).toBe("clouddrive-test");
    expect(put.Item?.PK).toEqual({ S: "IDEMPOTENCY#move-storage" });
    expect(put.Item?.SK?.S).toBeTruthy();
    expect(put.Item?.ttl?.N).toBeTruthy();
  });
});
