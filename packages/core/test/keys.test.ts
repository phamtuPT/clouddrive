import { describe, expect, it } from "vitest";
import { keys, nameKey } from "../src/keys";

describe("nameKey", () => {
  it("bỏ dấu tiếng Việt, viết thường, gộp khoảng trắng", () => {
    expect(nameKey("Đà  Nẵng ")).toBe("da nang");
    expect(nameKey("Báo cáo GIỮA kỳ.pdf")).toBe("bao cao giua ky.pdf");
  });
});

describe("keys", () => {
  it("thư mục xếp trước tệp", () => {
    const folder = keys.childrenGsi1Sk("folder", "Zeta", "n1");
    const file = keys.childrenGsi1Sk("file", "Alpha", "n2");
    expect(folder < file).toBe(true);
  });

  it("parentId null là thư mục gốc", () => {
    expect(keys.childrenGsi1Pk("u1", null)).toBe("PARENT#u1#ROOT");
    expect(keys.folderNameSk(null, "Products")).toBe("FOLDERNAME#ROOT#products");
  });
});
