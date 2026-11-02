// Luồng nghiệp vụ nodes / transfer / shares / trash / purge-job trên một bảng DynamoDB giả trong bộ nhớ.
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { keys } from "@clouddrive/core";
import { apiEvent } from "@clouddrive/core/testing";
import type { StorageAdapter } from "@clouddrive/storage";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it, vi } from "vitest";

// ---------- Bảng giả: hiểu đúng những biểu thức mà repo dùng
type Item = Record<string, unknown>;
const table = new Map<string, Item>();
const idOf = (key: Item) => `${String(key.PK)}|${String(key.SK)}`;
const conditionFailed = () =>
  Object.assign(new Error("condition"), { name: "ConditionalCheckFailedException" });

/** Tách theo dấu phẩy ở mức ngoài cùng (bỏ qua dấu phẩy trong if_not_exists(...)). */
function splitTop(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function evaluate(expr: string, item: Item, names: Item, values: Item): unknown {
  const operand = (token: string): unknown => {
    const ifNotExists = /^if_not_exists\((\S+),\s*(\S+)\)$/.exec(token);
    if (ifNotExists) return operand(ifNotExists[1]!) ?? (values[ifNotExists[2]!] as unknown);
    if (token.startsWith(":")) return values[token];
    return item[token.startsWith("#") ? String(names[token]) : token];
  };
  const tokens = expr.match(/if_not_exists\([^)]*\)|[^\s]+/g)!;
  let result = operand(tokens[0]!);
  for (let i = 1; i < tokens.length; i += 2) {
    const right = Number(operand(tokens[i + 1]!) ?? 0);
    result = tokens[i] === "+" ? Number(result ?? 0) + right : Number(result ?? 0) - right;
  }
  return result;
}

function checkCondition(condition: string | undefined, item: Item | undefined, input: Item) {
  if (!condition) return;
  // Như DynamoDB thật: ConditionExpression không có phép tính
  if (/[+]|\s-\s/.test(condition))
    throw Object.assign(new Error(`Invalid ConditionExpression: ${condition}`), {
      name: "ValidationException",
    });
  const names = (input.ExpressionAttributeNames ?? {}) as Item;
  const values = (input.ExpressionAttributeValues ?? {}) as Item;
  if (condition.startsWith("revoked = :false")) {
    const max = item?.maxDownloads;
    if (item?.revoked || (typeof max === "number" && Number(item?.downloadCount) >= max))
      throw conditionFailed();
    return;
  }
  const field = (token: string) => (token.startsWith("#") ? String(names[token]) : token);
  for (const clause of condition.split(" AND ")) {
    const notExists = /^attribute_not_exists\((\S+)\)$/.exec(clause);
    const exists = /^attribute_exists\((\S+)\)$/.exec(clause);
    const compare = /^(\S+) (=|>=) (:\w+)$/.exec(clause);
    const ok = notExists
      ? item?.[field(notExists[1]!)] === undefined
      : exists
        ? item?.[field(exists[1]!)] !== undefined
        : compare
          ? compare[2] === "="
            ? item?.[field(compare[1]!)] === values[compare[3]!]
            : Number(item?.[field(compare[1]!)] ?? -1) >= Number(values[compare[3]!])
          : (() => {
              throw new Error(`bảng giả chưa hiểu điều kiện: ${clause}`);
            })();
    if (!ok) throw conditionFailed();
  }
}

function applyUpdate(input: Item): Item {
  const key = input.Key as Item;
  const existing = table.get(idOf(key));
  checkCondition(input.ConditionExpression as string | undefined, existing, input);
  const names = (input.ExpressionAttributeNames ?? {}) as Item;
  const values = (input.ExpressionAttributeValues ?? {}) as Item;
  const item: Item = { ...(existing ?? key) };
  const expression = String(input.UpdateExpression);
  const set = /SET (.*?)(?= REMOVE |$)/.exec(expression)?.[1];
  const remove = /REMOVE (.*)$/.exec(expression)?.[1];
  for (const clause of set ? splitTop(set) : []) {
    const [target, expr] = clause.split(/ = (.*)/s) as [string, string];
    const field = target.startsWith("#") ? String(names[target]) : target;
    item[field] = evaluate(expr, existing ?? {}, names, values);
  }
  for (const target of remove ? splitTop(remove) : [])
    delete item[target.startsWith("#") ? String(names[target]) : target];
  table.set(idOf(key), item);
  return item;
}

function query(input: Item): Item {
  const values = input.ExpressionAttributeValues as Item;
  const index = String(input.IndexName);
  const condition = String(input.KeyConditionExpression);
  const sk = `${index}SK`;
  let items = [...table.values()].filter((item) => item[`${index}PK`] === values[":pk"]);
  if (condition.includes("begins_with"))
    items = items.filter((item) => String(item[sk]).startsWith(String(values[":prefix"])));
  if (condition.includes("<= :before"))
    items = items.filter((item) => String(item[sk]) <= String(values[":before"]));
  items.sort((a, b) => String(a[sk]).localeCompare(String(b[sk])));
  const start = input.ExclusiveStartKey as Item | undefined;
  if (start) items = items.filter((item) => String(item[sk]) > String(start[sk]));
  const limit = (input.Limit as number | undefined) ?? items.length;
  const page = items.slice(0, limit);
  const last = page.at(-1);
  return {
    Items: page,
    LastEvaluatedKey:
      items.length > limit && last ? { PK: last.PK, SK: last.SK, [sk]: last[sk] } : undefined,
  };
}

const ddbMock = mockClient(DynamoDBDocumentClient);
const lambdaMock = mockClient(LambdaClient);

// ---------- Hàng đợi giả
const sentMessages: unknown[] = [];
vi.mock("@clouddrive/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@clouddrive/core")>()),
  sendMessage: async (_url: string, message: unknown) => void sentMessages.push(message),
}));

// ---------- Kho giả: chỉ ghi lại thao tác
const storageCalls: string[] = [];
const objects = new Map<string, number>();
const objectTypes = new Map<string, string>();
vi.mock("@clouddrive/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@clouddrive/storage")>();
  return {
    ...actual,
    getAdapter: (location: string) =>
      ({
        location,
        presignPut: async (key: string) => `https://put/${key}`,
        head: async (key: string) =>
          objects.has(key) ? { size: objects.get(key)!, contentType: objectTypes.get(key) } : null,
        presignGet: async (key: string) => `https://get/${key}`,
        publicUrl: (key: string) => (location === "r2-public" ? `https://pub/${key}` : null),
        delete: async (key: string) => void storageCalls.push(`delete ${key}`),
        abortMultipart: async (key: string) => void storageCalls.push(`abort ${key}`),
      }) as unknown as StorageAdapter,
  };
});

const { handler: nodes } = await import("../src/functions/nodes/handler");
const { handler: transfer } = await import("../src/functions/transfer/handler");
const { handler: shares } = await import("../src/functions/shares/handler");
const { handler: trash } = await import("../src/functions/trash/handler");
const { handler: purgeJob } = await import("../src/functions/purge-job/handler");

const USER = "u1";
type Router = (event: ReturnType<typeof apiEvent>) => Promise<{ statusCode: number; body: string }>;
async function call(
  router: Router,
  method: string,
  path: string,
  opts: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: unknown;
    /** Claim thêm của ID token (email, name, picture). */
    claims?: Record<string, string>;
  } = {},
) {
  const event = apiEvent({
    method,
    resource: `/v1${path}`,
    pathParameters: opts.params,
    query: opts.query,
    body: opts.body,
    sub: path.startsWith("/public/") ? undefined : USER,
  });
  if (opts.claims) Object.assign(event.requestContext.authorizer!.claims, opts.claims);
  const res = await router(event);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- data có dạng tuỳ route
  const parsed = JSON.parse(res.body) as { data?: any; error?: { code: string } };
  return { status: res.statusCode, data: parsed.data, code: parsed.error?.code };
}
const node = (id: string) => table.get(`${keys.userPk(USER)}|${keys.nodeSk(id)}`);
const usage = () => table.get(`${keys.userPk(USER)}|${keys.profileSk()}`);
const mkdir = async (name: string, parentId: string | null = null) =>
  (await call(nodes, "POST", "/folders", { body: { name, parentId } })).data.id as string;
const children = async (parentId?: string) =>
  (
    await call(nodes, "GET", "/nodes", { query: parentId ? { parentId } : undefined })
  ).data.items.map((n: { name: string }) => n.name);
/** Tải lên một tệp nhỏ tới khi ready (HEAD giả qua S3 không có: ghi thẳng trạng thái). */
async function readyFile(
  name: string,
  parentId: string | null,
  sizeBytes = 100,
  visibility: "public" | "private" = "private",
) {
  const { data } = await call(transfer, "POST", "/files/upload-url", {
    body: { name, sizeBytes, mimeType: "text/plain", parentId, visibility },
  });
  const id = data.fileId as string;
  applyUpdate({
    Key: { PK: keys.userPk(USER), SK: keys.nodeSk(id) },
    UpdateExpression: "SET #s = :ready, #r = :zero REMOVE GSI2PK, GSI2SK",
    ExpressionAttributeNames: { "#s": "status", "#r": "reservedBytes" },
    ExpressionAttributeValues: { ":ready": "ready", ":zero": 0 },
  });
  applyUpdate({
    Key: { PK: keys.userPk(USER), SK: keys.profileSk() },
    UpdateExpression: "SET reservedBytes = reservedBytes - :n, usedBytes = usedBytes + :n",
    ExpressionAttributeValues: { ":n": sizeBytes },
  });
  return id;
}

beforeEach(() => {
  table.clear();
  storageCalls.length = 0;
  objects.clear();
  objectTypes.clear();
  sentMessages.length = 0;
  ddbMock.reset();
  lambdaMock.reset();
  ddbMock.on(GetCommand).callsFake((input: Item) => ({ Item: table.get(idOf(input.Key as Item)) }));
  ddbMock.on(PutCommand).callsFake((input: Item) => {
    const item = input.Item as Item;
    checkCondition(input.ConditionExpression as string | undefined, table.get(idOf(item)), input);
    table.set(idOf(item), item);
    return {};
  });
  ddbMock.on(DeleteCommand).callsFake((input: Item) => {
    table.delete(idOf(input.Key as Item));
    return {};
  });
  ddbMock.on(UpdateCommand).callsFake((input: Item) => ({ Attributes: applyUpdate(input) }));
  ddbMock.on(QueryCommand).callsFake(query);
  process.env.TABLE_NAME = "t";
  process.env.SHARE_BASE_URL = "https://web.example/s";
  process.env.PURGE_FUNCTION_NAME = "purge";
  process.env.MOVE_QUEUE_URL = "move-queue";
  process.env.THUMBNAIL_QUEUE_URL = "thumbnail-queue";
});

describe("nodes", () => {
  it("di chuyển: node rời thư mục cũ và hiện ở thư mục mới", async () => {
    const a = await mkdir("A");
    const b = await mkdir("B");
    const file = await readyFile("x.txt", a);
    const moved = await call(nodes, "PATCH", "/nodes/{id}", {
      params: { id: file },
      body: { parentId: b },
    });
    expect(moved.data.parentId).toBe(b);
    expect(await children(a)).toEqual([]);
    expect(await children(b)).toEqual(["x.txt"]);
  });

  it("đổi tên cập nhật khoá sắp xếp", async () => {
    const id = await mkdir("Zeta");
    await mkdir("Beta");
    await call(nodes, "PATCH", "/nodes/{id}", { params: { id }, body: { name: "Alpha" } });
    expect(await children()).toEqual(["Alpha", "Beta"]);
  });

  it("không cho thư mục trùng tên (bỏ dấu, không phân biệt hoa thường)", async () => {
    await mkdir("Đà Nẵng");
    const dup = await call(nodes, "POST", "/folders", {
      body: { name: "da nang", parentId: null },
    });
    expect(dup.code).toBe("INVALID_MOVE");
  });

  it("không cho đưa thư mục vào thư mục con của nó", async () => {
    const a = await mkdir("A");
    const child = await mkdir("C", a);
    const res = await call(nodes, "PATCH", "/nodes/{id}", {
      params: { id: a },
      body: { parentId: child },
    });
    expect(res.code).toBe("INVALID_MOVE");
  });

  it("cursor / limit sai trả 400", async () => {
    expect((await call(nodes, "GET", "/nodes", { query: { cursor: "rác" } })).status).toBe(400);
    expect((await call(nodes, "GET", "/nodes", { query: { limit: "abc" } })).status).toBe(400);
  });
});

describe("transfer", () => {
  it("huỷ upload trả quota đúng một lần, purge-job không trả lại lần nữa", async () => {
    const { data } = await call(transfer, "POST", "/files/upload-url", {
      body: { name: "a.bin", sizeBytes: 500, mimeType: "x", parentId: null, visibility: "private" },
    });
    expect(usage()?.reservedBytes).toBe(500);
    await call(transfer, "DELETE", "/files/{id}/upload", { params: { id: data.fileId } });
    expect(usage()?.reservedBytes).toBe(0);
    expect(node(data.fileId)).toBeUndefined();
    expect(storageCalls).toContain(`delete f/${data.fileId}/a.bin`);
    await purgeJob({ now: new Date(Date.now() + 2 * 86400000).toISOString() });
    expect(usage()?.reservedBytes).toBe(0);
  });

  it("upload → complete: chuyển phần giữ chỗ sang usedBytes", async () => {
    const { data } = await call(transfer, "POST", "/files/upload-url", {
      body: { name: "a.txt", sizeBytes: 100, mimeType: "x", parentId: null, visibility: "private" },
    });
    objects.set(`f/${data.fileId}/a.txt`, 100);
    const done = await call(transfer, "POST", "/files/{id}/complete", {
      params: { id: data.fileId },
    });
    expect(done.data.status).toBe("ready");
    expect(usage()).toMatchObject({ usedBytes: 100, reservedBytes: 0 });
    expect((await call(trash, "GET", "/me/usage")).data).toMatchObject({ usedBytes: 100 });
  });

  it("bấm complete hai lần cùng lúc chỉ cộng quota một lần", async () => {
    const { data } = await call(transfer, "POST", "/files/upload-url", {
      body: { name: "x.txt", sizeBytes: 100, mimeType: "x", parentId: null, visibility: "private" },
    });
    objects.set(`f/${data.fileId}/x.txt`, 100);
    const complete = () =>
      call(transfer, "POST", "/files/{id}/complete", { params: { id: data.fileId } });
    const [a, b] = await Promise.all([complete(), complete()]);
    expect([a.data.status, b.data.status]).toEqual(["ready", "ready"]);
    expect(usage()).toMatchObject({ usedBytes: 100, reservedBytes: 0 });
  });

  it("vượt quota → STORAGE_QUOTA_EXCEEDED, không giữ chỗ", async () => {
    const upload = (sizeBytes: number) =>
      call(transfer, "POST", "/files/upload-url", {
        body: { name: "big", sizeBytes, mimeType: "x", parentId: null, visibility: "private" },
      });
    table.set(`${keys.userPk(USER)}|${keys.profileSk()}`, {
      PK: keys.userPk(USER),
      SK: keys.profileSk(),
      quotaBytes: 1000,
      usedBytes: 600,
      reservedBytes: 300,
    });
    expect((await upload(101)).code).toBe("STORAGE_QUOTA_EXCEEDED");
    expect(usage()?.reservedBytes).toBe(300);
    expect((await upload(100)).status).toBe(200);
    expect(usage()?.reservedBytes).toBe(400);
  });

  it("không tạo upload trong thư mục không tồn tại", async () => {
    const res = await call(transfer, "POST", "/files/upload-url", {
      body: { name: "a", sizeBytes: 1, mimeType: "x", parentId: "nope", visibility: "private" },
    });
    expect(res.code).toBe("NOT_FOUND");
    expect(usage()?.reservedBytes ?? 0).toBe(0);
  });
});

describe("shares", () => {
  it("link có hạn ghi ttl = hết hạn + 7 ngày; link không hạn thì không có ttl", async () => {
    const file = await readyFile("x.txt", null);
    const timed = await call(shares, "POST", "/files/{id}/shares", {
      params: { id: file },
      body: { expiresIn: "1d" },
    });
    const forever = await call(shares, "POST", "/files/{id}/shares", {
      params: { id: file },
      body: { expiresIn: null },
    });
    const item = (id: string) => table.get(`SHARE#${id}|META`);
    expect(item(timed.data.id)?.ttl).toBe(
      Math.floor(Date.parse(timed.data.expiresAt) / 1000) + 7 * 86400,
    );
    expect(item(forever.data.id)).not.toHaveProperty("ttl");
  });

  it("link có đường dẫn /s/<id>", async () => {
    const file = await readyFile("x.txt", null);
    const { data } = await call(shares, "POST", "/files/{id}/shares", {
      params: { id: file },
      body: { expiresIn: null },
    });
    expect(data.link).toBe(`https://web.example/s/${data.id}`);
  });

  it("không tải được tệp nằm trong thư mục đã vào thùng rác", async () => {
    const folder = await mkdir("A");
    const file = await readyFile("x.txt", folder);
    const share = await call(shares, "POST", "/files/{id}/shares", {
      params: { id: file },
      body: { expiresIn: null },
    });
    const download = () =>
      call(shares, "POST", "/public/shares/{id}/download", { params: { id: share.data.id } });
    expect((await download()).status).toBe(200);
    await call(nodes, "DELETE", "/nodes/{id}", { params: { id: folder } });
    expect((await download()).code).toBe("NOT_FOUND");
  });

  it("thiếu mật khẩu → SHARE_PASSWORD_REQUIRED, hết lượt → SHARE_EXHAUSTED", async () => {
    const file = await readyFile("x.txt", null);
    const share = await call(shares, "POST", "/files/{id}/shares", {
      params: { id: file },
      body: { expiresIn: null, maxDownloads: 1 },
    });
    const locked = await call(shares, "POST", "/files/{id}/shares", {
      params: { id: file },
      body: { expiresIn: null, password: "pw" },
    });
    const download = (id: string, body?: unknown) =>
      call(shares, "POST", "/public/shares/{id}/download", { params: { id }, body });
    expect((await download(locked.data.id)).code).toBe("SHARE_PASSWORD_REQUIRED");
    expect((await download(locked.data.id, { password: "pw" })).status).toBe(200);
    expect((await download(share.data.id)).status).toBe(200);
    expect((await download(share.data.id)).code).toBe("SHARE_EXHAUSTED");
  });

  it("đổi chế độ không trả các trường nội bộ", async () => {
    const file = await readyFile("x.txt", null);
    const res = await call(shares, "PATCH", "/files/{id}/visibility", {
      params: { id: file },
      body: { visibility: "public" },
    });
    expect(res.data.moving).toBe(true);
    expect(sentMessages).toEqual([
      expect.objectContaining({ type: "MOVE_STORAGE", to: "r2-public" }),
    ]);
    expect(res.data).not.toHaveProperty("storageKey");
    expect(res.data).not.toHaveProperty("PK");
  });
});

describe("worker: thumbnail và chuyển kho", () => {
  const moves = () =>
    (sentMessages as { type: string; nodeId: string; from: string; to: string; reason: string }[])
      .filter((m) => m.type === "MOVE_STORAGE")
      .map(({ nodeId, from, to, reason }) => ({ nodeId, from, to, reason }));

  it("complete ảnh thì gửi GENERATE_THUMBNAIL; tệp khác thì không", async () => {
    for (const [name, mimeType] of [
      ["a.png", "image/png"],
      ["b.txt", "text/plain"],
    ]) {
      const { data } = await call(transfer, "POST", "/files/upload-url", {
        body: { name, sizeBytes: 10, mimeType, parentId: null, visibility: "private" },
      });
      objects.set(`f/${data.fileId}/${name}`, 10);
      await call(transfer, "POST", "/files/{id}/complete", { params: { id: data.fileId } });
    }
    expect(sentMessages).toEqual([
      expect.objectContaining({ type: "GENERATE_THUMBNAIL", mimeType: "image/png" }),
    ]);
  });

  it("tệp công khai có publicUrl, thumbnail đổi thành thumbnailUrl", async () => {
    const id = await readyFile("pic.png", null, 10, "public");
    const key = `f/${id}/pic.png`;
    table.get(`${keys.userPk(USER)}|${keys.nodeSk(id)}`)!.thumbnailKey = `t/${id}.webp`;
    const { data } = await call(nodes, "GET", "/nodes/{id}", { params: { id } });
    expect(data.publicUrl).toMatch(new RegExp(`^https://pub/${key}\\?v=\\d+$`));
    expect(data.thumbnailUrl).toMatch(new RegExp(`^https://pub/t/${id}\\.webp\\?v=\\d+$`));
    const priv = await readyFile("p.png", null, 10);
    table.get(`${keys.userPk(USER)}|${keys.nodeSk(priv)}`)!.thumbnailKey = `t/${priv}.webp`;
    const res = await call(nodes, "GET", "/nodes/{id}", { params: { id: priv } });
    expect(res.data.publicUrl).toBeNull();
    expect(res.data.thumbnailUrl).toBe(`https://get/t/${priv}.webp`);
  });

  it("xoá thư mục: mọi tệp công khai trong cây sang r2-trash; khôi phục thì về r2-public", async () => {
    const folder = await mkdir("A");
    const sub = await mkdir("B", folder);
    const pub = await readyFile("pub.txt", sub, 10, "public");
    await readyFile("priv.txt", folder, 10);
    await call(nodes, "DELETE", "/nodes/{id}", { params: { id: folder } });
    expect(moves()).toEqual([{ nodeId: pub, from: "r2-public", to: "r2-trash", reason: "TRASH" }]);
    expect(node(pub)?.moving).toBe(true);

    // Đang chuyển thì không khôi phục được
    expect(
      (await call(trash, "POST", "/trash/{id}/restore", { params: { id: folder } })).code,
    ).toBe("NODE_BUSY");
    // Worker xong: tệp nằm ở r2-trash
    Object.assign(node(pub)!, { moving: false, location: "r2-trash" });
    sentMessages.length = 0;
    await call(trash, "POST", "/trash/{id}/restore", { params: { id: folder } });
    expect(moves()).toEqual([
      { nodeId: pub, from: "r2-trash", to: "r2-public", reason: "RESTORE" },
    ]);
  });

  it("link công khai đổi phiên bản sau khi chuyển kho, để CDN không trả 404 đã lưu", async () => {
    const id = await readyFile("v.png", null, 10, "public");
    const before = (await call(nodes, "GET", "/nodes/{id}", { params: { id } })).data.publicUrl;
    // Worker chuyển xong (vào thùng rác rồi khôi phục): updatedAt mới
    Object.assign(node(id)!, { updatedAt: new Date(Date.now() + 5000).toISOString() });
    const after = (await call(nodes, "GET", "/nodes/{id}", { params: { id } })).data.publicUrl;
    expect(after).not.toBe(before);
    expect(after.split("?")[0]).toBe(before.split("?")[0]);
  });

  it("xoá tệp công khai đơn lẻ thì trả moving = true", async () => {
    const id = await readyFile("one.txt", null, 10, "public");
    const res = await call(nodes, "DELETE", "/nodes/{id}", { params: { id } });
    expect(res.data).toMatchObject({ status: "trashed", moving: true });
    expect(moves()).toEqual([{ nodeId: id, from: "r2-public", to: "r2-trash", reason: "TRASH" }]);
  });

  it("thư mục quá MAX_TREE_NODES → TREE_TOO_LARGE, không đổi gì", async () => {
    const folder = await mkdir("Big");
    for (let i = 0; i < 1001; i += 1)
      table.set(`${keys.userPk(USER)}|${keys.nodeSk(`n${i}`)}`, {
        PK: keys.userPk(USER),
        SK: keys.nodeSk(`n${i}`),
        id: `n${i}`,
        type: "folder",
        name: `f${i}`,
        parentId: folder,
        status: "ready",
        GSI1PK: keys.childrenGsi1Pk(USER, folder),
        GSI1SK: keys.childrenGsi1Sk("folder", `f${String(i).padStart(4, "0")}`, `n${i}`),
      });
    const res = await call(nodes, "DELETE", "/nodes/{id}", { params: { id: folder } });
    expect(res.code).toBe("TREE_TOO_LARGE");
    expect(node(folder)?.status).toBe("ready");
  });
});

describe("hồ sơ (/me)", () => {
  const google = {
    email: "minh@example.com",
    name: "Nguyễn Nhật Minh",
    picture: "https://g/p.jpg",
  };
  /** Xin URL với kích thước khai báo, rồi giả lập ảnh thật đã PUT lên (có thể lớn hơn khai báo). */
  const uploadAvatar = async (mimeType = "image/png", actualSize = 1000) => {
    const { data } = await call(trash, "POST", "/me/avatar-url", {
      body: { mimeType, sizeBytes: 1000 },
    });
    objects.set(data.avatarKey, actualSize);
    objectTypes.set(data.avatarKey, mimeType);
    return data.avatarKey as string;
  };

  it("lần đầu tạo hồ sơ từ claim Google; email đăng ký thường thì lấy phần trước @", async () => {
    const res = await call(trash, "GET", "/me", { claims: google });
    expect(res.data).toMatchObject({
      userId: USER,
      email: "minh@example.com",
      displayName: "Nguyễn Nhật Minh",
      avatarUrl: "https://g/p.jpg",
      quotaBytes: 1024 ** 3,
      usedBytes: 0,
    });
    table.clear();
    const plain = await call(trash, "GET", "/me", { claims: { email: "loi.doan@example.com" } });
    expect(plain.data).toMatchObject({ displayName: "loi.doan", avatarUrl: null });
  });

  it("đổi tên lưu vào DynamoDB, lần sau đọc lại vẫn còn (không bị claim ghi đè)", async () => {
    await call(trash, "PATCH", "/me", { body: { displayName: "  Minh  " }, claims: google });
    expect(usage()?.displayName).toBe("Minh");
    expect((await call(trash, "GET", "/me", { claims: google })).data.displayName).toBe("Minh");
  });

  it("hồ sơ dùng chung item PROFILE với bộ đếm dung lượng", async () => {
    await call(trash, "PATCH", "/me", { body: { displayName: "Minh" }, claims: google });
    await readyFile("x.txt", null, 100);
    expect((await call(trash, "GET", "/me", { claims: google })).data).toMatchObject({
      displayName: "Minh",
      usedBytes: 100,
    });
  });

  it("ảnh đại diện: tải lên S3 rồi gắn; đổi ảnh thì xoá ảnh cũ; null thì về ảnh Google", async () => {
    const first = await uploadAvatar();
    expect(first).toMatch(new RegExp(`^a/${USER}/[0-9a-f-]{36}\\.png$`));
    const res = await call(trash, "PATCH", "/me", { body: { avatarKey: first }, claims: google });
    expect(res.data.avatarUrl).toBe(`https://get/${first}`);

    const second = await uploadAvatar("image/webp");
    await call(trash, "PATCH", "/me", { body: { avatarKey: second }, claims: google });
    expect(storageCalls).toContain(`delete ${first}`);

    const cleared = await call(trash, "PATCH", "/me", {
      body: { avatarKey: null },
      claims: google,
    });
    expect(cleared.data.avatarUrl).toBe("https://g/p.jpg");
    expect(storageCalls).toContain(`delete ${second}`);
    expect(usage()).not.toHaveProperty("avatarKey");
  });

  it("từ chối ảnh của người khác, ảnh chưa tải, ảnh quá 2 MB hoặc sai loại", async () => {
    const patch = (avatarKey: string) =>
      call(trash, "PATCH", "/me", { body: { avatarKey }, claims: google });
    expect((await patch("a/other-user/x.png")).code).toBe("VALIDATION_ERROR");
    expect((await patch(`a/${USER}/chua-tai.png`)).code).toBe("UPLOAD_INCOMPLETE");

    const big = await uploadAvatar("image/png", 3 * 1024 * 1024);
    expect((await patch(big)).code).toBe("FILE_TOO_LARGE");
    expect(storageCalls).toContain(`delete ${big}`);

    const key = await uploadAvatar();
    objectTypes.set(key, "text/html");
    expect((await patch(key)).code).toBe("VALIDATION_ERROR");

    const tooBig = await call(trash, "POST", "/me/avatar-url", {
      body: { mimeType: "image/png", sizeBytes: 3 * 1024 * 1024 },
    });
    expect(tooBig.code).toBe("FILE_TOO_LARGE");
  });
});

describe("trash + purge-job", () => {
  it("xoá vĩnh viễn trả 202 và giao cho purge-job", async () => {
    const id = await mkdir("A");
    await call(nodes, "DELETE", "/nodes/{id}", { params: { id } });
    lambdaMock.on(InvokeCommand).resolves({});
    const res = await call(trash, "DELETE", "/trash/{id}", { params: { id } });
    expect(res.status).toBe(202);
    const sent = lambdaMock.commandCalls(InvokeCommand)[0]!.args[0].input;
    expect(sent.InvocationType).toBe("Event");
    expect(JSON.parse(Buffer.from(sent.Payload as Uint8Array).toString())).toEqual({
      userId: USER,
      nodeId: id,
    });
  });

  it("purge thư mục xoá cả cây con, trả dung lượng và xoá link chia sẻ", async () => {
    const folder = await mkdir("A");
    const sub = await mkdir("B", folder);
    const f1 = await readyFile("1.txt", folder, 100);
    const f2 = await readyFile("2.txt", sub, 200);
    await call(shares, "POST", "/files/{id}/shares", {
      params: { id: f2 },
      body: { expiresIn: null },
    });
    expect(usage()?.usedBytes).toBe(300);
    await call(nodes, "DELETE", "/nodes/{id}", { params: { id: folder } });

    const { purged } = await purgeJob({ userId: USER, nodeId: folder });
    expect(purged).toBe(4);
    expect([folder, sub, f1, f2].map(node)).toEqual([undefined, undefined, undefined, undefined]);
    expect(usage()?.usedBytes).toBe(0);
    expect([...table.keys()].filter((k) => k.startsWith("SHARE#"))).toEqual([]);
    expect(storageCalls).toEqual(
      expect.arrayContaining([`delete f/${f1}/1.txt`, `delete f/${f2}/2.txt`]),
    );
  });

  it("purge theo nodeId bỏ qua mục đã được khôi phục", async () => {
    const id = await mkdir("A");
    await call(nodes, "DELETE", "/nodes/{id}", { params: { id } });
    await call(trash, "POST", "/trash/{id}/restore", { params: { id } });
    expect(await purgeJob({ userId: USER, nodeId: id })).toEqual({ purged: 0 });
    expect(node(id)).toBeDefined();
  });

  it("khôi phục khi thư mục cha đã vào thùng rác thì về gốc, parentId = null", async () => {
    const parent = await mkdir("P");
    const file = await readyFile("x.txt", parent);
    await call(nodes, "DELETE", "/nodes/{id}", { params: { id: file } });
    await call(nodes, "DELETE", "/nodes/{id}", { params: { id: parent } });
    const res = await call(trash, "POST", "/trash/{id}/restore", { params: { id: file } });
    expect(res.data.parentId).toBeNull();
    expect(await children()).toEqual(["x.txt"]);
  });
});
