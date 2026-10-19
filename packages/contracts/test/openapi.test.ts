import { readdirSync, readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "../src/errors";
import { listOperations, loadOpenApi } from "../src/operations";

const doc = loadOpenApi();
const ops = listOperations(doc);
const MODULES = ["nodes", "transfer", "shares", "trash", "developer"];
const mocksDir = new URL("../mocks/", import.meta.url);

describe("openapi.yaml", () => {
  it("mọi operation có operationId duy nhất, x-cd-module và x-cd-channels hợp lệ", () => {
    const ids = ops.map((op) => op.operationId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const op of ops) {
      expect(op.operationId, `${op.method} ${op.path}`).toBeTruthy();
      expect(MODULES, op.operationId).toContain(op.module);
      expect(op.channels.length, op.operationId).toBeGreaterThan(0);
      for (const ch of op.channels) expect(["web", "ext", "public"]).toContain(ch);
      // Kênh public chỉ dành cho đường dẫn /public/...
      expect(op.channels.includes("public"), op.operationId).toBe(op.path.startsWith("/public/"));
    }
  });

  it("danh sách mã lỗi khớp với errors.ts", () => {
    expect([...doc.components.schemas.ErrorCode.enum].sort()).toEqual([...ERROR_CODES].sort());
  });
});

describe("mocks/", () => {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats.default(ajv);
  ajv.addSchema({ ...doc, $id: "openapi" });

  // $ref "#/components/..." trong schema phản hồi → trỏ về tài liệu "openapi"
  const absolutize = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(absolutize);
    if (node && typeof node === "object") {
      return Object.fromEntries(
        Object.entries(node).map(([k, v]) => [
          k,
          k === "$ref" && typeof v === "string" && v.startsWith("#/")
            ? `openapi${v}`
            : absolutize(v),
        ]),
      );
    }
    return node;
  };

  const files = readdirSync(mocksDir).filter((f) => f.endsWith(".json"));
  const byId = new Map(ops.map((op) => [op.operationId, op]));

  it("tên tệp mock trùng với một operationId", () => {
    for (const file of files) expect(byId.has(file.replace(/\.json$/, "")), file).toBe(true);
  });

  for (const file of files) {
    it(`${file} khớp schema phản hồi thành công`, () => {
      const op = byId.get(file.replace(/\.json$/, ""));
      if (!op) return;
      const validate = ajv.compile(absolutize(op.successSchema) as object);
      const data = JSON.parse(readFileSync(new URL(file, mocksDir), "utf8"));
      expect(validate(data), JSON.stringify(validate.errors, null, 2)).toBe(true);
    });
  }
});
