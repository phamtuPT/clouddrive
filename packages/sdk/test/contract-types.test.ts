// SDK tự định nghĩa kiểu công khai (để bản npm không phụ thuộc package nội bộ).
// Tệp này bắt lỗi biên dịch (pnpm typecheck) nếu kiểu của SDK lệch khỏi openapi.yaml.
import type { SignPartsResponse, UploadUrlRequest, UploadUrlResponse } from "@clouddrive/contracts";
import { expect, it } from "vitest";
import type { SignedParts, UploadRequest, UploadTicket } from "../src/upload";

function assertCompatible<A, B extends A>(_check?: [A, B]): void {}

it("kiểu upload của SDK khớp hợp đồng", () => {
  assertCompatible<UploadRequest, UploadUrlRequest>();
  assertCompatible<UploadUrlRequest, UploadRequest>();
  assertCompatible<UploadTicket, UploadUrlResponse>();
  assertCompatible<SignedParts, SignPartsResponse>();
  expect(true).toBe(true);
});
