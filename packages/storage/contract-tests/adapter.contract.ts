// MỘT bộ test chạy cho MỌI adapter, trên bucket thật của môi trường dev.
// Adapter nào cũng phải qua hết mới được merge (mục 4.2). Minh viết, Tú chạy thêm cho R2.
import { describe, it } from "vitest";
import type { StorageAdapter } from "../src/adapter";

export function runAdapterContract(name: string, makeAdapter: () => StorageAdapter): void {
  describe(`StorageAdapter contract — ${name}`, () => {
    void makeAdapter;
    it.todo("presignPut → PUT bằng fetch → head() trả đúng kích thước");
    it.todo("presignPut ký Content-Type: gửi sai Content-Type thì bị từ chối");
    it.todo(
      "multipart 3 phần 10 MB: createMultipart → presignPart → PUT → listParts → completeMultipart",
    );
    it.todo("abortMultipart: listParts sau đó báo lỗi hoặc rỗng");
    it.todo("head() trả null với khoá không tồn tại");
    it.todo("presignGet tải được và có Content-Disposition khi truyền downloadName");
    it.todo("putStream + getStream đọc lại đúng nội dung");
    it.todo("copyFrom cùng nhà cung cấp giữ nguyên nội dung");
    it.todo("delete xong thì head() trả null");
  });
}
