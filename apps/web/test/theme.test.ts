import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getStoredTheme, applyTheme } from "../src/lib/theme";

describe("Theme management", () => {
  const originalLocalStorage = globalThis.localStorage;
  const originalDocument = globalThis.document;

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
    globalThis.document = originalDocument;
  });

  it("should default to dark theme when no storage exists", () => {
    expect(getStoredTheme()).toBe("dark");
  });

  it("should return stored light theme if saved in localStorage", () => {
    localStorage.setItem("cd_theme", "light");
    expect(getStoredTheme()).toBe("light");
  });

  it("should return stored dark theme if saved in localStorage", () => {
    localStorage.setItem("cd_theme", "dark");
    expect(getStoredTheme()).toBe("dark");
  });

  it("should fallback to dark if storage has invalid string", () => {
    localStorage.setItem("cd_theme", "neon-blue");
    expect(getStoredTheme()).toBe("dark");
  });

  it("should update document data-theme and classes when applyTheme is called", () => {
    const classList = new Set<string>();
    const attributes: Record<string, string> = {};

    // Mock document.documentElement
    const mockRoot = {
      setAttribute: (k: string, v: string) => {
        attributes[k] = v;
      },
      classList: {
        add: (...names: string[]) => names.forEach((n) => classList.add(n)),
        remove: (...names: string[]) => names.forEach((n) => classList.delete(n)),
        contains: (n: string) => classList.has(n),
      },
    };

    let metaContent = "";
    const mockMeta = {
      setAttribute: (_k: string, v: string) => {
        metaContent = v;
      },
    };

    globalThis.document = {
      documentElement: mockRoot,
      querySelector: (sel: string) => (sel === 'meta[name="theme-color"]' ? mockMeta : null),
    } as unknown as Document;

    applyTheme("light");
    expect(attributes["data-theme"]).toBe("light");
    expect(classList.has("light")).toBe(true);
    expect(classList.has("dark")).toBe(false);
    expect(metaContent).toBe("#f6f7f9");

    applyTheme("dark");
    expect(attributes["data-theme"]).toBe("dark");
    expect(classList.has("dark")).toBe(true);
    expect(classList.has("light")).toBe(false);
    expect(metaContent).toBe("#0d0d0d");
  });
});
