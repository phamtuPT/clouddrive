#!/usr/bin/env node
// Kiểm thử E2E trên dev (T18): gọi thẳng các Lambda đã deploy bằng event API Gateway giả, dưới một
// userId test riêng (bỏ qua API Gateway + Cognito), tải tệp thật lên S3/R2 rồi kiểm tra worker.
// Cuối cùng xoá mọi dữ liệu của user test.
//
//   eval "$(aws configure export-credentials --profile clouddrive --format env)"
//   AWS_REGION=ap-southeast-1 node scripts/smoke-dev.mjs [env=dev]
//
// Không chạy purge-job theo lịch với ngày giả lập ở đây: job đó quét thùng rác của MỌI người dùng.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fromApi = createRequire(path.join(root, "services/api/package.json"));
const fromCore = createRequire(path.join(root, "packages/core/package.json"));
const fromWorkers = createRequire(path.join(root, "services/workers/package.json"));
const { LambdaClient, InvokeCommand, GetFunctionConfigurationCommand } =
  fromApi("@aws-sdk/client-lambda");
const { DynamoDBClient } = fromCore("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, GetCommand, QueryCommand, DeleteCommand } =
  fromCore("@aws-sdk/lib-dynamodb");
const sharp = fromWorkers("sharp");

const env = process.argv[2] ?? "dev";
const prefix = `clouddrive-${env}`;
const lambda = new LambdaClient({});
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const USER = `smoke-${Date.now()}`;
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
  return ok;
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Chờ tới khi `probe()` trả giá trị truthy, tối đa `seconds` giây. */
async function waitFor(probe, seconds = 60) {
  for (let waited = 0; waited < seconds; waited += 2) {
    const value = await probe();
    if (value) return value;
    await sleep(2000);
  }
  return null;
}

const cfg = await lambda.send(
  new GetFunctionConfigurationCommand({ FunctionName: `${prefix}-nodes` }),
);
const TABLE = cfg.Environment.Variables.TABLE_NAME;
const R2 = cfg.Environment.Variables.R2_ENABLED === "true";
console.log(`env=${env} user=${USER} table=${TABLE} r2=${R2}\n`);

async function api(module, method, resource, { params, query, body, anonymous } = {}) {
  const event = {
    resource: `/v1${resource}`,
    path: `/v1${resource}`,
    httpMethod: method,
    headers: {},
    multiValueHeaders: {},
    queryStringParameters: query ?? null,
    multiValueQueryStringParameters: null,
    pathParameters: params ?? null,
    stageVariables: null,
    body: body === undefined ? null : JSON.stringify(body),
    isBase64Encoded: false,
    requestContext: {
      requestId: `smoke-${Math.random().toString(36).slice(2)}`,
      authorizer: anonymous ? undefined : { claims: { sub: USER } },
      identity: {},
    },
  };
  const out = await lambda.send(
    new InvokeCommand({
      FunctionName: `${prefix}-${module}`,
      Payload: Buffer.from(JSON.stringify(event)),
    }),
  );
  const res = JSON.parse(Buffer.from(out.Payload).toString());
  if (out.FunctionError) throw new Error(`${module} lỗi: ${JSON.stringify(res)}`);
  const parsed = res.body ? JSON.parse(res.body) : {};
  return { status: res.statusCode, data: parsed.data, code: parsed.error?.code };
}
const get = async (Key) => (await ddb.send(new GetCommand({ TableName: TABLE, Key }))).Item;
const profile = async () => (await get({ PK: `USER#${USER}`, SK: "PROFILE" })) ?? {};
const nodeItem = (id) => get({ PK: `USER#${USER}`, SK: `NODE#${id}` });
const names = async (parentId) =>
  (
    await api("nodes", "GET", "/nodes", { query: parentId ? { parentId } : undefined })
  ).data.items.map((n) => n.name);
const httpStatus = async (url) => (await fetch(url, { method: "GET" })).status;
/** Chờ worker chuyển kho xong (moving = false, đúng location). */
const settledAt = (id, location) =>
  waitFor(async () => {
    const item = await nodeItem(id);
    return item && !item.moving && item.location === location ? item : null;
  });

async function upload(
  name,
  parentId,
  bytes,
  { mimeType = "text/plain", visibility = "private" } = {},
) {
  const up = await api("transfer", "POST", "/files/upload-url", {
    body: { name, sizeBytes: bytes.length, mimeType, parentId, visibility },
  });
  if (up.status !== 200) throw new Error(`upload-url ${up.status} ${up.code}`);
  const put = await fetch(up.data.url, { method: "PUT", headers: up.data.headers, body: bytes });
  return { id: up.data.fileId, putStatus: put.status, size: bytes.length };
}
async function uploadReady(name, parentId, bytes, opts) {
  const file = await upload(name, parentId, bytes, opts);
  const done = await api("transfer", "POST", "/files/{id}/complete", { params: { id: file.id } });
  if (done.data?.status !== "ready")
    throw new Error(`complete ${name}: ${done.status} ${done.code}`);
  return { ...file, node: done.data };
}

async function scenarioApi() {
  console.log("— API: thư mục, upload, di chuyển, huỷ upload, chia sẻ, thùng rác, purge");
  const a = (await api("nodes", "POST", "/folders", { body: { name: "Smoke A", parentId: null } }))
    .data.id;
  const b = (await api("nodes", "POST", "/folders", { body: { name: "Smoke B", parentId: null } }))
    .data.id;
  const dup = await api("nodes", "POST", "/folders", { body: { name: "smoke a", parentId: null } });
  check(
    "tạo thư mục trùng tên bị chặn (409 INVALID_MOVE)",
    dup.code === "INVALID_MOVE",
    `${dup.status} ${dup.code}`,
  );

  const content = `smoke ${new Date().toISOString()}`;
  const f = await upload("hello.txt", a, Buffer.from(content));
  check("PUT lên presigned URL S3", f.putStatus === 200, `HTTP ${f.putStatus}`);
  const done = await api("transfer", "POST", "/files/{id}/complete", { params: { id: f.id } });
  check(
    "complete → ready",
    done.data?.status === "ready",
    `${done.status} ${done.code ?? done.data?.status}`,
  );
  const p1 = await profile();
  check(
    "usedBytes tăng đúng, reservedBytes về 0",
    p1.usedBytes === f.size && p1.reservedBytes === 0,
    JSON.stringify({ used: p1.usedBytes, reserved: p1.reservedBytes }),
  );

  await api("nodes", "PATCH", "/nodes/{id}", { params: { id: f.id }, body: { parentId: b } });
  const inA = await names(a);
  const inB = await names(b);
  check(
    "di chuyển: rời thư mục cũ, hiện ở thư mục mới",
    !inA.includes("hello.txt") && inB.includes("hello.txt"),
    `A=${JSON.stringify(inA)} B=${JSON.stringify(inB)}`,
  );

  const g = await upload("abort.txt", null, Buffer.from("abort me"));
  const ab = await api("transfer", "DELETE", "/files/{id}/upload", { params: { id: g.id } });
  const reserved = (await profile()).reservedBytes;
  check(
    "huỷ upload: xoá node, trả quota giữ chỗ",
    ab.status === 200 && !(await nodeItem(g.id)) && reserved === 0,
    `reserved=${reserved}`,
  );

  const share = await api("shares", "POST", "/files/{id}/shares", {
    params: { id: f.id },
    body: { expiresIn: "1h", password: "pw", maxDownloads: 1 },
  });
  check(
    "link chia sẻ dạng .../s/<id>",
    /\/s\/[0-9a-f-]{36}$/.test(share.data?.link ?? "") && !share.data.link.includes("/s/s/"),
    share.data?.link,
  );
  const download = (body) =>
    api("shares", "POST", "/public/shares/{id}/download", {
      params: { id: share.data.id },
      body,
      anonymous: true,
    });
  check(
    "không mật khẩu → SHARE_PASSWORD_REQUIRED",
    (await download()).code === "SHARE_PASSWORD_REQUIRED",
  );
  check(
    "sai mật khẩu → 403 SHARE_PASSWORD_INVALID",
    (await download({ password: "sai" })).status === 403,
  );

  await api("nodes", "DELETE", "/nodes/{id}", { params: { id: b } });
  const blocked = await download({ password: "pw" });
  check(
    "thư mục cha vào thùng rác → link báo NOT_FOUND",
    blocked.code === "NOT_FOUND",
    `${blocked.status} ${blocked.code}`,
  );
  const rs = await api("trash", "POST", "/trash/{id}/restore", { params: { id: b } });
  check("khôi phục thư mục", rs.data?.status === "ready", `${rs.status} ${rs.code ?? ""}`);

  const dl = await download({ password: "pw" });
  const body = dl.data?.url ? await (await fetch(dl.data.url)).text() : "";
  check(
    "tải qua link (đúng mật khẩu): đúng nội dung",
    body === content,
    `${dl.status} ${dl.code ?? ""}`,
  );
  check(
    "lượt thứ hai → 410 SHARE_EXHAUSTED",
    (await download({ password: "pw" })).code === "SHARE_EXHAUSTED",
  );

  await api("nodes", "DELETE", "/nodes/{id}", { params: { id: b } });
  const purge = await api("trash", "DELETE", "/trash/{id}", { params: { id: b } });
  check("xoá vĩnh viễn trả 202", purge.status === 202, `${purge.status} ${purge.code ?? ""}`);
  const gone = await waitFor(async () => !(await nodeItem(b)) && !(await nodeItem(f.id)));
  check("purge-job xoá thư mục và tệp con", Boolean(gone));
  check(
    "purge trả lại usedBytes",
    (await profile()).usedBytes === 0,
    `used=${(await profile()).usedBytes}`,
  );
  check("purge xoá link chia sẻ", !(await get({ PK: `SHARE#${share.data.id}`, SK: "META" })));
}

async function scenarioStorage() {
  console.log("\n— Worker: R2 công khai, thumbnail, đổi chế độ, thùng rác ↔ link R2");
  if (!R2) return check("R2 đang bật trên môi trường này", false, "R2_ENABLED != true, bỏ qua");
  const png = await sharp({
    create: { width: 800, height: 600, channels: 3, background: "#3366cc" },
  })
    .png()
    .toBuffer();
  const folder = (
    await api("nodes", "POST", "/folders", { body: { name: "Smoke R2", parentId: null } })
  ).data.id;
  const pic = await uploadReady("photo.png", folder, png, {
    mimeType: "image/png",
    visibility: "public",
  });
  check("PUT ảnh lên presigned URL R2", pic.putStatus === 200, `HTTP ${pic.putStatus}`);
  const publicUrl = pic.node.publicUrl;
  check("tệp công khai có publicUrl R2", Boolean(publicUrl), publicUrl ?? "null");
  check(
    "link R2 công khai mở được (không cần đăng nhập)",
    publicUrl && (await httpStatus(publicUrl)) === 200,
  );

  const started = Date.now();
  const thumb = await waitFor(
    async () =>
      (await api("nodes", "GET", "/nodes/{id}", { params: { id: pic.id } })).data?.thumbnailUrl,
    30,
  );
  check(
    "worker tạo thumbnail (< 30 s)",
    Boolean(thumb),
    thumb ? `${((Date.now() - started) / 1000).toFixed(1)} s` : "không thấy thumbnailUrl",
  );
  if (thumb) {
    const res = await fetch(thumb);
    const meta =
      res.status === 200 ? await sharp(Buffer.from(await res.arrayBuffer())).metadata() : {};
    check(
      "thumbnail là WebP rộng 200 px",
      meta.format === "webp" && meta.width === 200,
      `HTTP ${res.status} ${meta.format ?? ""} ${meta.width ?? ""}px`,
    );
  }

  // Thùng rác: link R2 tắt; khôi phục: link mở lại, đúng thư mục cũ
  await api("nodes", "DELETE", "/nodes/{id}", { params: { id: pic.id } });
  check("vào thùng rác → tệp sang r2-trash", Boolean(await settledAt(pic.id, "r2-trash")));
  check("vào thùng rác → link R2 không mở được", (await httpStatus(publicUrl)) !== 200);
  const restored = await api("trash", "POST", "/trash/{id}/restore", { params: { id: pic.id } });
  check(
    "khôi phục → đúng thư mục cũ",
    restored.data?.parentId === folder,
    `${restored.status} ${restored.code ?? ""}`,
  );
  check("khôi phục → tệp về r2-public", Boolean(await settledAt(pic.id, "r2-public")));
  // Link mới app trả về (?v= đổi sau khi khôi phục); link cũ có thể còn trúng bản 404 CDN lưu vài phút
  const reopened = (await api("nodes", "GET", "/nodes/{id}", { params: { id: pic.id } })).data
    ?.publicUrl;
  check(
    "khôi phục → link R2 mới mở được ngay",
    Boolean(reopened) && reopened !== publicUrl && (await httpStatus(reopened)) === 200,
    reopened ?? "null",
  );

  // Đổi chế độ: công khai → riêng tư; link R2 tắt, link chia sẻ vẫn tải được
  const share = await api("shares", "POST", "/files/{id}/shares", {
    params: { id: pic.id },
    body: { expiresIn: "1h" },
  });
  const vis = await api("shares", "PATCH", "/files/{id}/visibility", {
    params: { id: pic.id },
    body: { visibility: "private" },
  });
  check(
    "đổi sang riêng tư → moving = true",
    vis.data?.moving === true,
    `${vis.status} ${vis.code ?? ""}`,
  );
  const moved = await settledAt(pic.id, "s3");
  check("worker chuyển ảnh sang S3", Boolean(moved) && moved.visibility === "private");
  check("riêng tư → link R2 không mở được", (await httpStatus(publicUrl)) !== 200);
  const dl = await api("shares", "POST", "/public/shares/{id}/download", {
    params: { id: share.data.id },
    anonymous: true,
  });
  check(
    "riêng tư → vẫn tải được qua link chia sẻ",
    dl.data?.url && (await httpStatus(dl.data.url)) === 200,
    `${dl.status} ${dl.code ?? ""}`,
  );
  const detail = (await api("nodes", "GET", "/nodes/{id}", { params: { id: pic.id } })).data;
  check(
    "riêng tư → thumbnail vẫn có (presigned S3)",
    detail?.thumbnailUrl && (await httpStatus(detail.thumbnailUrl)) === 200,
  );

  // Thư mục chứa tệp công khai: xoá vĩnh viễn dọn cả object trên R2
  await api("shares", "PATCH", "/files/{id}/visibility", {
    params: { id: pic.id },
    body: { visibility: "public" },
  });
  const back = await settledAt(pic.id, "r2-public");
  check("đổi lại công khai → về r2-public", Boolean(back));
  await api("nodes", "DELETE", "/nodes/{id}", { params: { id: folder } });
  check(
    "xoá thư mục → tệp công khai bên trong sang r2-trash",
    Boolean(await settledAt(pic.id, "r2-trash")),
  );
  await api("trash", "DELETE", "/trash/{id}", { params: { id: folder } });
  check("purge thư mục → xoá node", Boolean(await waitFor(async () => !(await nodeItem(pic.id)))));
}

try {
  await scenarioApi();
  await scenarioStorage();
} catch (error) {
  check("chạy hết kịch bản", false, error.message);
} finally {
  const own = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "PK = :pk",
      ExpressionAttributeValues: { ":pk": `USER#${USER}` },
    }),
  );
  const shares = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :pk",
      ExpressionAttributeValues: { ":pk": `SHARES#${USER}` },
    }),
  );
  const leftover = [...(own.Items ?? []), ...(shares.Items ?? [])];
  for (const item of leftover)
    await ddb.send(new DeleteCommand({ TableName: TABLE, Key: { PK: item.PK, SK: item.SK } }));
  const objects = leftover.filter((i) => i.storageKey).map((i) => `${i.location}:${i.storageKey}`);
  console.log(
    `\nDọn ${leftover.length} item DynamoDB${objects.length ? `; object còn lại cần xoá tay: ${objects.join(", ")}` : ""}`,
  );
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed}/${results.length} PASS`);
  process.exitCode = failed ? 1 : 0;
}
