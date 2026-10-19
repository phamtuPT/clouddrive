// fn-cognito-presignup (M1) — Tú, T02b. Gộp tài khoản email và Google cùng địa chỉ (mục 4.3).
// - PreSignUp_ExternalProvider (lần đầu đăng nhập Google): nếu đã có tài khoản email ĐÃ XÁC THỰC cùng địa chỉ
//   thì gắn danh tính Google vào tài khoản đó → cả hai cách đăng nhập dùng chung một `sub`, chung một Drive.
//   Cognito có thể báo lỗi "Already found an entry for username" ở lần đăng nhập đầu tiên này;
//   web bắt lỗi đó và tự gọi lại signInWithRedirect một lần.
// - PreSignUp_SignUp (đăng ký bằng email): nếu địa chỉ đã dùng Google thì từ chối, hướng dẫn dùng Google.
import {
  AdminLinkProviderForUserCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
  type UserType,
} from "@aws-sdk/client-cognito-identity-provider";
import type { PreSignUpTriggerEvent } from "aws-lambda";
import { logger } from "@clouddrive/core";

const cognito = new CognitoIdentityProviderClient({});

export const GOOGLE_TAKEN_MESSAGE =
  'Email này đã dùng đăng nhập Google. Hãy chọn "Đăng nhập bằng Google".';

async function findUsersByEmail(userPoolId: string, email: string): Promise<UserType[]> {
  const safe = email.replace(/["\\]/g, "");
  const { Users = [] } = await cognito.send(
    new ListUsersCommand({ UserPoolId: userPoolId, Filter: `email = "${safe}"`, Limit: 10 }),
  );
  return Users;
}

/** "Google_1234567890" → { providerName: "Google", providerUserId: "1234567890" } */
export function parseExternalUserName(userName: string) {
  const i = userName.indexOf("_");
  return { providerName: userName.slice(0, i), providerUserId: userName.slice(i + 1) };
}

export const handler = async (event: PreSignUpTriggerEvent): Promise<PreSignUpTriggerEvent> => {
  const email = event.request.userAttributes.email?.toLowerCase();
  if (!email) return event;

  if (event.triggerSource === "PreSignUp_ExternalProvider") {
    const users = await findUsersByEmail(event.userPoolId, email);
    const native = users.find((u) => u.UserStatus === "CONFIRMED");
    if (!native?.Username) return event;

    const { providerName, providerUserId } = parseExternalUserName(event.userName);
    await cognito.send(
      new AdminLinkProviderForUserCommand({
        UserPoolId: event.userPoolId,
        DestinationUser: { ProviderName: "Cognito", ProviderAttributeValue: native.Username },
        SourceUser: {
          ProviderName: providerName,
          ProviderAttributeName: "Cognito_Subject",
          ProviderAttributeValue: providerUserId,
        },
      }),
    );
    logger.info("Đã gộp tài khoản", { providerName, destination: native.Username });
    return event;
  }

  if (event.triggerSource === "PreSignUp_SignUp") {
    const users = await findUsersByEmail(event.userPoolId, email);
    if (users.some((u) => u.UserStatus === "EXTERNAL_PROVIDER")) {
      // Cognito trả nội dung lỗi này cho client (Amplify: err.message)
      throw new Error(GOOGLE_TAKEN_MESSAGE);
    }
  }

  return event;
};
