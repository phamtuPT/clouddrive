import { describe, expect, it } from "vitest";
import { objectKeys, safeObjectName } from "../src/adapter";
import { runAdapterContract } from "../contract-tests/adapter.contract";
import { createS3Adapter } from "../src/s3";

describe("safeObjectName", () => {
  it("bỏ dấu và ký tự lạ", () => {
    expect(safeObjectName("Báo cáo giữa kỳ (bản 2).pdf")).toBe("Bao-cao-giua-ky-ban-2-.pdf");
    expect(safeObjectName("###")).toBe("file");
  });

  it("dựng khoá đối tượng", () => {
    expect(objectKeys.file("n1", "Ảnh đẹp.png")).toBe("f/n1/Anh-dep.png");
    expect(objectKeys.thumbnail("n1")).toBe("t/n1.webp");
  });
});

// Chạy contract test với bucket thật khi có biến CONTRACT_S3_BUCKET (CI dev hoặc máy có quyền AWS).
const bucket = process.env.CONTRACT_S3_BUCKET;
describe.skipIf(!bucket)("S3", () =>
  runAdapterContract("s3", () => createS3Adapter({ bucket: bucket! })),
);
