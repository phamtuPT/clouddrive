import { Readable } from "node:stream";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { StorageAdapter } from "@clouddrive/storage";
import type { SQSEvent } from "aws-lambda";
import { mockClient } from "aws-sdk-client-mock";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Kho giả trong bộ nhớ, mỗi location một Map
const stores = new Map<string, Map<string, Buffer>>();
const store = (location: string) => {
  if (!stores.has(location)) stores.set(location, new Map());
  return stores.get(location)!;
};

vi.mock("@clouddrive/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@clouddrive/storage")>();
  return {
    ...actual,
    getAdapter: (location: string) =>
      ({
        location,
        getStream: async (key: string) => {
          const data = store(location).get(key);
          if (!data) throw new Error(`không có ${key}`);
          return Readable.from([data]);
        },
        putStream: async (key: string, body: Readable) => {
          const chunks: Buffer[] = [];
          for await (const c of body) chunks.push(Buffer.from(c as Uint8Array));
          store(location).set(key, Buffer.concat(chunks));
        },
        delete: async (key: string) => {
          store(location).delete(key);
        },
      }) as unknown as StorageAdapter,
  };
});

const { handler, readLimited, renderThumbnail } =
  await import("../src/functions/thumbnail/handler");

const ddb = mockClient(DynamoDBDocumentClient);

const message = {
  type: "GENERATE_THUMBNAIL",
  nodeId: "n1",
  userId: "u1",
  location: "s3",
  storageKey: "f/n1/anh.jpg",
  mimeType: "image/jpeg",
  requestedAt: "2026-10-27T00:00:00.000Z",
};
const event = (body: unknown = message): SQSEvent =>
  ({ Records: [{ messageId: "m1", body: JSON.stringify(body) }] }) as SQSEvent;

const node = (extra: Record<string, unknown> = {}) => ({
  PK: "USER#u1",
  SK: "NODE#n1",
  status: "ready",
  location: "s3",
  storageKey: "f/n1/anh.jpg",
  sizeBytes: 1000,
  ...extra,
});

let photo: Buffer;

beforeAll(async () => {
  vi.stubEnv("TABLE_NAME", "clouddrive-test");
  photo = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: "#3366ff" },
  })
    .jpeg()
    .toBuffer();
});
afterAll(() => vi.unstubAllEnvs());

beforeEach(() => {
  ddb.reset();
  stores.clear();
  store("s3").set("f/n1/anh.jpg", photo);
});

describe("renderThumbnail", () => {
  it("WebP rộng 200 px, giữ tỉ lệ", async () => {
    const meta = await sharp(await renderThumbnail(photo)).metadata();
    expect(meta).toMatchObject({ format: "webp", width: 200, height: 133 });
  });

  it("không phóng to ảnh nhỏ hơn 200 px", async () => {
    const small = await sharp({
      create: { width: 50, height: 40, channels: 3, background: "#000" },
    })
      .png()
      .toBuffer();
    expect((await sharp(await renderThumbnail(small)).metadata()).width).toBe(50);
  });

  it("ảnh hỏng thì ném lỗi", async () => {
    await expect(renderThumbnail(Buffer.from("not an image"))).rejects.toThrow();
  });
});

describe("readLimited", () => {
  it("dừng khi vượt giới hạn", async () => {
    await expect(readLimited(Readable.from([Buffer.alloc(10)]), 5)).rejects.toThrow(/lớn hơn/);
  });
});

describe("handler", () => {
  it("tạo t/{nodeId}.webp cùng kho và ghi thumbnailKey có điều kiện", async () => {
    ddb.on(GetCommand).resolves({ Item: node() });
    ddb.on(UpdateCommand).resolves({});

    const res = await handler(event());

    expect(res.batchItemFailures).toEqual([]);
    const thumb = store("s3").get("t/n1.webp")!;
    expect((await sharp(thumb).metadata()).format).toBe("webp");

    const update = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(update.Key).toEqual({ PK: "USER#u1", SK: "NODE#n1" });
    expect(update.UpdateExpression).toBe("SET thumbnailKey = :thumb");
    expect(update.ConditionExpression).toContain("storageKey = :key");
    expect(update.ExpressionAttributeValues).toMatchObject({
      ":thumb": "t/n1.webp",
      ":key": "f/n1/anh.jpg",
      ":loc": "s3",
    });
  });

  it("dùng vị trí hiện tại của node, không tin message", async () => {
    store("r2-public").set("f/n1/anh.jpg", photo);
    ddb.on(GetCommand).resolves({ Item: node({ location: "r2-public" }) });
    ddb.on(UpdateCommand).resolves({});

    await handler(event());

    expect(store("r2-public").has("t/n1.webp")).toBe(true);
    expect(store("s3").has("t/n1.webp")).toBe(false);
  });

  it("điều kiện sai (vừa chuyển kho) → dọn kho cũ, đọc lại node, làm lại ở kho mới", async () => {
    store("r2-public").set("f/n1/anh.jpg", photo);
    ddb
      .on(GetCommand)
      .resolvesOnce({ Item: node() })
      .resolves({ Item: node({ location: "r2-public" }) });
    ddb
      .on(UpdateCommand)
      .rejectsOnce(Object.assign(new Error("cond"), { name: "ConditionalCheckFailedException" }))
      .resolves({});

    const res = await handler(event());

    expect(res.batchItemFailures).toEqual([]);
    expect(store("s3").has("t/n1.webp")).toBe(false);
    expect(store("r2-public").has("t/n1.webp")).toBe(true);
    expect(
      ddb.commandCalls(UpdateCommand)[1]!.args[0].input.ExpressionAttributeValues,
    ).toMatchObject({ ":loc": "r2-public" });
  });

  it("đã có thumbnail thì không làm lại", async () => {
    ddb.on(GetCommand).resolves({ Item: node({ thumbnailKey: "t/n1.webp" }) });
    const res = await handler(event());
    expect(res.batchItemFailures).toEqual([]);
    expect(ddb.commandCalls(UpdateCommand)).toHaveLength(0);
  });

  it("node đã bị xoá thì bỏ qua, không báo lỗi", async () => {
    ddb.on(GetCommand).resolves({});
    const res = await handler(event());
    expect(res.batchItemFailures).toEqual([]);
  });

  it("ảnh > 20 MB thì bỏ qua", async () => {
    ddb.on(GetCommand).resolves({ Item: node({ sizeBytes: 21 * 1024 * 1024 }) });
    const res = await handler(event());
    expect(res.batchItemFailures).toEqual([]);
    expect(store("s3").has("t/n1.webp")).toBe(false);
  });

  it("đang chuyển kho → báo lỗi để SQS gửi lại", async () => {
    ddb.on(GetCommand).resolves({ Item: node({ moving: true }) });
    const res = await handler(event());
    expect(res.batchItemFailures).toEqual([{ itemIdentifier: "m1" }]);
  });

  it("ảnh hỏng → báo lỗi (quá 3 lần thì SQS đưa vào DLQ)", async () => {
    store("s3").set("f/n1/anh.jpg", Buffer.from("rác"));
    ddb.on(GetCommand).resolves({ Item: node() });
    const res = await handler(event());
    expect(res.batchItemFailures).toEqual([{ itemIdentifier: "m1" }]);
    expect(ddb.commandCalls(UpdateCommand)).toHaveLength(0);
  });
});
