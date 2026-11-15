#!/usr/bin/env node
/**
 * Công cụ tạo/lấy JWT ID_TOKEN cho k6 load test (Lợi, T19)
 * Tạo người dùng test bằng AdminCreateUser (tránh chạm giới hạn gửi email của Cognito theo mục 11.2)
 *
 * Cách dùng:
 *   node tests/load/get-token.mjs [userPoolId] [clientId] [email] [password]
 * hoặc:
 *   COGNITO_USER_POOL_ID=... COGNITO_CLIENT_ID=... node tests/load/get-token.mjs
 */

import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const fromPlatform = createRequire(path.join(root, "services/platform/package.json"));
const fromWeb = createRequire(path.join(root, "apps/web/package.json"));
const { CognitoIdentityProviderClient, AdminCreateUserCommand, AdminSetUserPasswordCommand } =
  fromPlatform("@aws-sdk/client-cognito-identity-provider");
const { Amplify } = fromWeb("aws-amplify");
const { signIn, fetchAuthSession } = fromWeb("aws-amplify/auth");

const userPoolId = process.argv[2] || process.env.COGNITO_USER_POOL_ID;
const clientId = process.argv[3] || process.env.COGNITO_CLIENT_ID;
const email =
  process.argv[4] || process.env.LOAD_TEST_EMAIL || `loadtest-${Date.now()}@example.com`;
const password = process.argv[5] || process.env.LOAD_TEST_PASSWORD || "LoadTestPassword123!";

if (!userPoolId || !clientId) {
  console.error("Lỗi: Thiếu COGNITO_USER_POOL_ID hoặc COGNITO_CLIENT_ID.");
  console.error("Ví dụ: node tests/load/get-token.mjs <userPoolId> <clientId> [email] [password]");
  process.exit(1);
}

const client = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION || "ap-southeast-1",
});

async function main() {
  console.log(`Đang khởi tạo tài khoản load test: ${email}...`);

  try {
    // 1. Tạo user bằng AdminCreateUser (MessageAction: SUPPRESS để không gửi email thật)
    await client.send(
      new AdminCreateUserCommand({
        UserPoolId: userPoolId,
        Username: email,
        UserAttributes: [
          { Name: "email", Value: email },
          { Name: "email_verified", Value: "true" },
        ],
        MessageAction: "SUPPRESS",
      }),
    );
    console.log("✓ Đã tạo tài khoản test thành công (bỏ qua email verify)");
  } catch (err) {
    if (err.name === "UsernameExistsException") {
      console.log("✓ Tài khoản đã tồn tại, tiếp tục lấy token");
    } else {
      console.error("Lỗi khi tạo user:", err.message);
    }
  }

  // 2. Đặt mật khẩu vĩnh viễn (Permanent)
  try {
    await client.send(
      new AdminSetUserPasswordCommand({
        UserPoolId: userPoolId,
        Username: email,
        Password: password,
        Permanent: true,
      }),
    );
  } catch (err) {
    console.error("Lỗi đặt mật khẩu:", err.message);
  }

  // 3. Đăng nhập để lấy ID_TOKEN. App client chỉ bật SRP (giống web), không bật USER_PASSWORD_AUTH,
  //    nên dùng chính Amplify Auth của web để đăng nhập SRP.
  Amplify.configure({ Auth: { Cognito: { userPoolId, userPoolClientId: clientId } } });
  const signInResult = await signIn({ username: email, password });
  if (!signInResult.isSignedIn) {
    throw new Error(
      `Đăng nhập chưa xong, Cognito yêu cầu bước: ${signInResult.nextStep?.signInStep}`,
    );
  }
  const idToken = (await fetchAuthSession()).tokens?.idToken?.toString();
  if (!idToken) {
    throw new Error("Không nhận được IdToken từ Cognito");
  }

  console.log("\n=================== ID_TOKEN ===================");
  console.log(idToken);
  console.log("================================================\n");
  console.log("Gợi ý lệnh chạy k6:");
  console.log(`k6 run -e API_URL=<API_BASE_URL> -e ID_TOKEN="${idToken}" tests/load/list.js`);
  console.log(`k6 run -e API_URL=<API_BASE_URL> -e ID_TOKEN="${idToken}" tests/load/upload.js`);
}

main().catch((err) => {
  console.error("Thất bại:", err);
  process.exit(1);
});
