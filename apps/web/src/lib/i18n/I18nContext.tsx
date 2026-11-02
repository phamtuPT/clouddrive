import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import type { Language, Translations } from "./types";
import { vi } from "./vi";
import { en } from "./en";

const LANG_KEY = "cd_lang";

const DICTIONARIES: Record<Language, Translations> = { vi, en };

export function getStoredLanguage(): Language {
  try {
    const val = localStorage.getItem(LANG_KEY);
    if (val === "vi" || val === "en") return val;
  } catch {
    // LocalStorage có thể bị chặn trên trình duyệt
  }
  return "vi";
}

export function applyLanguage(lang: Language) {
  document.documentElement.lang = lang;
}

interface I18nContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (path: string, params?: Record<string, string | number>) => string;
  translations: Translations;
}

const I18nContext = createContext<I18nContextType>({
  lang: "vi",
  setLang: () => {},
  t: (path) => path,
  translations: vi,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(getStoredLanguage);

  const setLang = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    try {
      localStorage.setItem(LANG_KEY, nextLang);
    } catch {
      // bỏ qua
    }
    applyLanguage(nextLang);
  }, []);

  // Áp dụng ngôn ngữ lúc khởi tạo
  useEffect(() => {
    applyLanguage(lang);
  }, [lang]);

  // Lắng nghe thay đổi từ tab khác
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LANG_KEY && (e.newValue === "vi" || e.newValue === "en")) {
        setLangState(e.newValue);
        applyLanguage(e.newValue);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  /**
   * Truy xuất chuỗi dịch theo đường dẫn dot-notation: ví dụ t("files.uploadBtn")
   * Hỗ trợ chèn tham số {paramName}: ví dụ t("files.selectedCount", { count: 3 })
   */
  const t = useCallback(
    (path: string, params?: Record<string, string | number>): string => {
      const parts = path.split(".");
      let current: unknown = DICTIONARIES[lang];

      for (const part of parts) {
        if (current && typeof current === "object" && part in current) {
          current = (current as Record<string, unknown>)[part];
        } else {
          current = undefined;
          break;
        }
      }

      // Dự phòng sang tiếng Việt nếu thiếu bản dịch tiếng Anh
      if (typeof current !== "string" && lang !== "vi") {
        let fallback: unknown = DICTIONARIES.vi;
        for (const part of parts) {
          if (fallback && typeof fallback === "object" && part in fallback) {
            fallback = (fallback as Record<string, unknown>)[part];
          } else {
            fallback = undefined;
            break;
          }
        }
        if (typeof fallback === "string") {
          current = fallback;
        }
      }

      let result = typeof current === "string" ? current : path;

      if (params) {
        for (const [key, value] of Object.entries(params)) {
          result = result.replace(new RegExp(`\\{${key}\\}`, "g"), String(value));
        }
      }

      return result;
    },
    [lang],
  );

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        t,
        translations: DICTIONARIES[lang],
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

