import { Amplify } from "aws-amplify";
import { fetchAuthSession } from "aws-amplify/auth";
import { config } from "../config";

/** Cấu hình Amplify Auth với Cognito (email + Google qua Hosted UI). */
export function configureAuth(): void {
  if (config.useMock) return;
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: config.cognito.userPoolId,
        userPoolClientId: config.cognito.clientId,
        loginWith: {
          email: true,
          oauth: {
            domain: config.cognito.domain,
            scopes: ["openid", "email", "profile"],
            redirectSignIn: [config.cognito.redirectUrl],
            redirectSignOut: [config.cognito.redirectUrl],
            responseType: "code",
          },
        },
      },
    },
  });
}

/** ID token hiện tại (Amplify tự làm mới khi hết hạn); null nếu chưa đăng nhập. */
export async function getIdToken(): Promise<string | null> {
  try {
    const session = await fetchAuthSession();
    return session.tokens?.idToken?.toString() ?? null;
  } catch {
    return null;
  }
}
