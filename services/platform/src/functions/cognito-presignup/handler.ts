// fn-cognito-presignup (M1) — Tú, T02b. Gộp tài khoản email và Google cùng địa chỉ (mục 4.3).
// - PreSignUp_ExternalProvider: tìm user native cùng email → AdminLinkProviderForUser.
// - PreSignUp_SignUp: nếu email đã dùng Google thì từ chối ("Email này đã dùng đăng nhập Google").
import type { PreSignUpTriggerEvent } from "aws-lambda";
import { logger } from "@clouddrive/core";

export const handler = async (event: PreSignUpTriggerEvent): Promise<PreSignUpTriggerEvent> => {
  logger.info("pre sign-up", { triggerSource: event.triggerSource });
  // TODO(T02b): gộp tài khoản. Hiện để Cognito xử lý mặc định.
  return event;
};
