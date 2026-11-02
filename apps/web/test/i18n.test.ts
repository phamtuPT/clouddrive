import { describe, it, expect } from "vitest";
import { vi } from "../src/lib/i18n/vi";
import { en } from "../src/lib/i18n/en";

describe("i18n translations", () => {
  it("should have all namespaces defined in both vi and en", () => {
    const viKeys = Object.keys(vi).sort();
    const enKeys = Object.keys(en).sort();
    expect(enKeys).toEqual(viKeys);
  });

  it("should have identical keys within each namespace for both vi and en", () => {
    for (const namespace of Object.keys(vi) as (keyof typeof vi)[]) {
      const viSubKeys = Object.keys(vi[namespace]).sort();
      const enSubKeys = Object.keys(en[namespace]).sort();
      expect(enSubKeys, `Namespace ${namespace} keys mismatch`).toEqual(viSubKeys);
    }
  });

  it("should have non-empty string values for all translation entries", () => {
    for (const [ns, section] of Object.entries(vi)) {
      for (const [key, value] of Object.entries(section)) {
        expect(typeof value, `vi.${ns}.${key} should be string`).toBe("string");
        expect((value as string).trim().length, `vi.${ns}.${key} is empty`).toBeGreaterThan(0);
      }
    }

    for (const [ns, section] of Object.entries(en)) {
      for (const [key, value] of Object.entries(section)) {
        expect(typeof value, `en.${ns}.${key} should be string`).toBe("string");
        expect((value as string).trim().length, `en.${ns}.${key} is empty`).toBeGreaterThan(0);
      }
    }
  });

  it("should correctly define interpolation placeholders in matching keys", () => {
    // files.selectedCount has {count} in both vi and en
    expect(vi.files.selectedCount).toContain("{count}");
    expect(en.files.selectedCount).toContain("{count}");
  });

  it("should preserve original UI labels in Vietnamese dictionary", () => {
    expect(vi.files.uploadBtn).toBe("Tải lên tệp");
    expect(vi.common.searchPlaceholder).toBe("Lọc theo tên...");
    expect(vi.common.name).toBe("Tên");
    expect(vi.common.size).toBe("Dung lượng");
    expect(vi.common.lastModified).toBe("Ngày cập nhật");
    expect(vi.quota.storageTitle).toBe("Bộ nhớ");
    expect(vi.files.sortName).toBe("Tên");
    expect(vi.files.sortDate).toBe("Ngày sửa");
    expect(vi.files.sortSize).toBe("Kích thước");
    expect(vi.profile.displayName).toBe("Tên hiển thị");
    expect(en.profile.displayName).toBe("Display name");
    expect(vi.profile.emailAddress).toBe("Địa chỉ Email");
    expect(en.profile.emailAddress).toBe("Email address");
  });
});

