// Tách khỏi r2.test.ts vì tệp đó mock S3Client cho mọi instance.
import { describe } from "vitest";
import { runAdapterContract } from "../contract-tests/adapter.contract";
import { createR2Adapter } from "../src/r2";

// Contract test với bucket R2 thật: cần CONTRACT_R2_ACCOUNT_ID, CONTRACT_R2_BUCKET và
// CONTRACT_R2_CREDENTIALS_PARAM (máy có quyền đọc SSM của dev).
const r2 = {
  accountId: process.env.CONTRACT_R2_ACCOUNT_ID,
  bucket: process.env.CONTRACT_R2_BUCKET,
  credentialsParam: process.env.CONTRACT_R2_CREDENTIALS_PARAM,
};
describe.skipIf(!r2.accountId || !r2.bucket || !r2.credentialsParam)("R2 thật", () =>
  runAdapterContract("r2-public", () =>
    createR2Adapter({
      location: "r2-public",
      accountId: r2.accountId!,
      bucket: r2.bucket!,
      credentialsParam: r2.credentialsParam!,
    }),
  ),
);
