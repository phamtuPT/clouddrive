// Đăng nhập cổng developer bằng tài khoản CloudDrive (cùng Cognito user pool với web).
// Cổng không có form riêng: dùng Hosted UI của Cognito (email/mật khẩu hoặc Google), quay về /console.
import { Amplify } from "aws-amplify";
import { fetchAuthSession, signInWithRedirect, signOut as amplifySignOut } from "aws-amplify/auth";
import { config } from "./config";

export const authConfigured = Boolean(config.cognito.userPoolId && config.cognito.clientId);

export function configureAuth(): void {
  if (!authConfigured) return;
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
  if (!authConfigured) return null;
  try {
    const session = await fetchAuthSession();
    return session.tokens?.idToken?.toString() ?? null;
  } catch {
    return null;
  }
}

/** Email trong ID token (Hosted UI không cấp scope để gọi GetUser nên không dùng fetchUserAttributes). */
export async function currentEmail(): Promise<string | null> {
  try {
    const email = (await fetchAuthSession()).tokens?.idToken?.payload.email;
    return typeof email === "string" ? email : null;
  } catch {
    return null;
  }
}

export const signIn = () => signInWithRedirect();
export const signInWithGoogle = () => signInWithRedirect({ provider: "Google" });
export const signOut = () => amplifySignOut();
