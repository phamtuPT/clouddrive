import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { ErrorCode } from "@clouddrive/contracts";
import {
  errorMessagesVi,
  errorMessagesEn,
  getErrorMessage,
  errorMessages,
} from "../src/api/messages";

const ALL_ERROR_CODES: ErrorCode[] = [
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "SHARE_PASSWORD_REQUIRED",
  "FORBIDDEN",
  "SHARE_PASSWORD_INVALID",
  "NOT_FOUND",
  "INVALID_MOVE",
  "NODE_BUSY",
  "UPLOAD_INCOMPLETE",
  "API_KEY_LIMIT",
  "SHARE_EXPIRED",
  "SHARE_EXHAUSTED",
  "SHARE_REVOKED",
  "STORAGE_QUOTA_EXCEEDED",
  "FILE_TOO_LARGE",
  "SIZE_MISMATCH",
  "VISIBILITY_SIZE_LIMIT",
  "TREE_TOO_LARGE",
  "RATE_LIMITED",
  "API_QUOTA_EXCEEDED",
  "SHARE_LOCKED",
  "INTERNAL_ERROR",
  "NOT_IMPLEMENTED",
];

describe("API Error Messages Localization", () => {
  it("should have translations for all ErrorCode variants in both vi and en", () => {
    for (const code of ALL_ERROR_CODES) {
      expect(errorMessagesVi[code], `Missing Vietnamese message for ${code}`).toBeTruthy();
      expect(errorMessagesEn[code], `Missing English message for ${code}`).toBeTruthy();
    }
  });

  it("should return Vietnamese error messages when lang is vi", () => {
    const msg = getErrorMessage("NOT_FOUND", "vi");
    expect(msg).toBe("Không tìm thấy tệp hoặc thư mục.");
  });

  it("should return English error messages when lang is en", () => {
    const msg = getErrorMessage("NOT_FOUND", "en");
    expect(msg).toBe("File or folder not found.");
  });

  it("should fall back gracefully to INTERNAL_ERROR for unknown codes", () => {
    // @ts-expect-error testing unknown code
    const msgEn = getErrorMessage("UNKNOWN_CODE_XYZ", "en");
    expect(msgEn).toBe(errorMessagesEn.INTERNAL_ERROR);

    // @ts-expect-error testing unknown code
    const msgVi = getErrorMessage("UNKNOWN_CODE_XYZ", "vi");
    expect(msgVi).toBe(errorMessagesVi.INTERNAL_ERROR);
  });

  describe("Proxy errorMessages", () => {
    const originalLocalStorage = globalThis.localStorage;

    beforeEach(() => {
      const storage: Record<string, string> = {};
      globalThis.localStorage = {
        getItem: (k: string) => storage[k] ?? null,
        setItem: (k: string, v: string) => {
          storage[k] = v;
        },
        removeItem: (k: string) => {
          delete storage[k];
        },
        clear: () => {},
        key: () => null,
        length: 0,
      };
    });

    afterEach(() => {
      globalThis.localStorage = originalLocalStorage;
    });

    it("should return English messages via proxy when cd_lang is 'en'", () => {
      localStorage.setItem("cd_lang", "en");
      expect(errorMessages.UNAUTHORIZED).toBe(errorMessagesEn.UNAUTHORIZED);
      expect(errorMessages.FILE_TOO_LARGE).toBe(errorMessagesEn.FILE_TOO_LARGE);
    });

    it("should return Vietnamese messages via proxy when cd_lang is 'vi' or unset", () => {
      localStorage.setItem("cd_lang", "vi");
      expect(errorMessages.UNAUTHORIZED).toBe(errorMessagesVi.UNAUTHORIZED);
      expect(errorMessages.FILE_TOO_LARGE).toBe(errorMessagesVi.FILE_TOO_LARGE);
    });
  });
});
