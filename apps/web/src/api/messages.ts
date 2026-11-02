import type { ErrorCode } from "@clouddrive/contracts";
import { errorMessages as errorMessagesVi } from "./messages.vi";
import { errorMessagesEn } from "./messages.en";

export { errorMessages as errorMessagesVi } from "./messages.vi";
export { errorMessagesEn } from "./messages.en";

/**
 * Trả về thông điệp lỗi phù hợp với ngôn ngữ hiện tại của người dùng.
 */
export function getErrorMessage(code: ErrorCode, lang?: string): string {
  let currentLang = lang;
  if (!currentLang) {
    try {
      currentLang = localStorage.getItem("cd_lang") || "vi";
    } catch {
      currentLang = "vi";
    }
  }
  const dict = currentLang === "en" ? errorMessagesEn : errorMessagesVi;
  return dict[code] ?? dict.INTERNAL_ERROR ?? "Đã xảy ra lỗi";
}

/**
 * Proxy tương thích ngược: tự động bóc tách thông báo lỗi theo ngôn ngữ đang chọn trong LocalStorage.
 */
export const errorMessages = new Proxy(errorMessagesVi, {
  get(target, prop: string) {
    let currentLang = "vi";
    try {
      const stored = localStorage.getItem("cd_lang");
      if (stored) currentLang = stored;
    } catch {
      // bỏ qua
    }
    const dict = currentLang === "en" ? errorMessagesEn : errorMessagesVi;
    return dict[prop as ErrorCode] ?? target[prop as ErrorCode] ?? target.INTERNAL_ERROR;
  },
});
