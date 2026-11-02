import { describe, expect, it } from "vitest";
import { CloudDrive } from "../src/client";
import { CloudDriveError } from "../src/errors";

describe("CloudDrive SDK Client", () => {
  it("bắt buộc phải có apiKey khi khởi tạo", () => {
    // @ts-expect-error test thiếu apiKey
    expect(() => new CloudDrive({})).toThrow("Thiếu apiKey");
    expect(() => new CloudDrive({ apiKey: "" })).toThrow("Thiếu apiKey");
  });

  it("khởi tạo thành công với apiKey hợp lệ", () => {
    const cd = new CloudDrive({ apiKey: "cd_live_test_123" });
    expect(cd).toBeInstanceOf(CloudDrive);
  });

  describe("list()", () => {
    it("lấy toàn bộ tệp và xử lý phân trang bằng cursor", async () => {
      let callCount = 0;
      const fakeFetch: typeof fetch = (async (url: string | URL | Request) => {
        callCount++;
        const urlStr = url.toString();

        if (callCount === 1) {
          expect(urlStr).toContain("/nodes");
          expect(urlStr).not.toContain("cursor=");
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                items: [
                  {
                    id: "node_1",
                    type: "folder",
                    name: "Thư mục 1",
                    createdAt: "2026-10-27T00:00:00Z",
                  },
                ],
                nextCursor: "cursor_page_2",
              },
            }),
            { status: 200 },
          );
        } else {
          expect(urlStr).toContain("cursor=cursor_page_2");
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                items: [
                  {
                    id: "node_2",
                    type: "file",
                    name: "hinh-anh.png",
                    sizeBytes: 1024,
                    visibility: "public",
                    publicUrl: "https://pub.r2.dev/f/node_2/hinh-anh.png",
                    createdAt: "2026-10-27T01:00:00Z",
                  },
                ],
                nextCursor: null,
              },
            }),
            { status: 200 },
          );
        }
      }) as unknown as typeof fetch;

      const cd = new CloudDrive({
        apiKey: "cd_live_test",
        baseUrl: "https://api.test/ext/v1",
        fetch: fakeFetch,
      });

      const items = await cd.list();
      expect(callCount).toBe(2);
      expect(items).toHaveLength(2);
      expect(items[0]!.id).toBe("node_1");
      expect(items[1]!.id).toBe("node_2");
      expect(items[1]!.url).toBe("https://pub.r2.dev/f/node_2/hinh-anh.png");
    });

    it("tự động resolve folder path khi truyền tham số folder", async () => {
      const calls: string[] = [];
      const fakeFetch: typeof fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        const urlStr = url.toString();
        calls.push(`${init?.method || "GET"} ${urlStr}`);

        if (urlStr.includes("/folders/resolve")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: { folderId: "folder_123" },
            }),
            { status: 200 },
          );
        }

        if (urlStr.includes("/nodes")) {
          expect(urlStr).toContain("parentId=folder_123");
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                items: [],
                nextCursor: null,
              },
            }),
            { status: 200 },
          );
        }

        return new Response(JSON.stringify({ success: false }), { status: 404 });
      }) as unknown as typeof fetch;

      const cd = new CloudDrive({
        apiKey: "cd_live_test",
        baseUrl: "https://api.test/ext/v1",
        fetch: fakeFetch,
      });

      const items = await cd.list("/products");
      expect(items).toEqual([]);
      expect(calls[0]).toContain("POST");
      expect(calls[0]).toContain("/folders/resolve");
      expect(calls[1]).toContain("GET");
      expect(calls[1]).toContain("/nodes?parentId=folder_123");
    });
  });

  it("thư mục không tồn tại: trả rỗng, không liệt kê nhầm thư mục gốc", async () => {
    const calls: string[] = [];
    const fakeFetch: typeof fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push(`${init?.method || "GET"} ${url.toString()}`);
      return new Response(JSON.stringify({ success: true, data: { folderId: null } }), {
        status: 200,
      });
    }) as typeof fetch;
    const cd = new CloudDrive({
      apiKey: "cd_live_test",
      baseUrl: "https://api.test/ext/v1",
      fetch: fakeFetch,
    });
    expect(await cd.list("/khong-co")).toEqual([]);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("/folders/resolve");
  });

  describe("delete()", () => {
    it("gửi yêu cầu DELETE /nodes/:id và trả về true", async () => {
      let deletedId = "";
      const fakeFetch: typeof fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        expect(init?.method).toBe("DELETE");
        const match = url.toString().match(/\/nodes\/([^?]+)/);
        deletedId = match ? match[1]! : "";
        return new Response(
          JSON.stringify({
            success: true,
            data: null,
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const cd = new CloudDrive({
        apiKey: "cd_live_test",
        baseUrl: "https://api.test/ext/v1",
        fetch: fakeFetch,
      });

      const result = await cd.delete("file_to_delete");
      expect(result).toBe(true);
      expect(deletedId).toBe("file_to_delete");
    });
  });

  describe("share()", () => {
    it("gửi POST /files/:id/shares và trả về link đầy đủ", async () => {
      const fakeFetch: typeof fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        expect(init?.method).toBe("POST");
        expect(url.toString()).toContain("/files/file_abc/shares");
        const body = JSON.parse(init?.body as string);
        expect(body.expiresIn).toBe("7d");
        expect(body.maxDownloads).toBe(5);

        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "share_xyz",
              link: "https://api.test/s/share_xyz",
              expiresAt: "2026-11-03T00:00:00Z",
            },
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const cd = new CloudDrive({
        apiKey: "cd_live_test",
        baseUrl: "https://api.test/ext/v1",
        fetch: fakeFetch,
      });

      const res = await cd.share("file_abc", { expiresIn: "7d", maxDownloads: 5 });
      expect(res.id).toBe("share_xyz");
      expect(res.link).toBe("https://api.test/s/share_xyz");
      expect(res.expiresAt).toBe("2026-11-03T00:00:00Z");
    });
  });

  describe("getUrl()", () => {
    it("gọi GET /files/:id/download-url và trả về URL tải", async () => {
      const fakeFetch: typeof fetch = (async (url: string | URL | Request) => {
        expect(url.toString()).toContain("/files/file_123/download-url");
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              url: "https://s3.amazonaws.com/presigned-download-url",
              expiresAt: "2026-10-27T00:05:00Z",
            },
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const cd = new CloudDrive({
        apiKey: "cd_live_test",
        baseUrl: "https://api.test/ext/v1",
        fetch: fakeFetch,
      });

      const url = await cd.getUrl("file_123");
      expect(url).toBe("https://s3.amazonaws.com/presigned-download-url");
    });
  });

  describe("upload()", () => {
    it("thực hiện upload single (<= 100MB) thành công", async () => {
      const calls: string[] = [];

      const fakeFetch: typeof fetch = (async (url: string | URL | Request, init?: RequestInit) => {
        const urlStr = url.toString();
        const method = init?.method || "GET";
        calls.push(`${method} ${urlStr}`);

        // 1. POST /files/upload-url
        if (urlStr.includes("/files/upload-url")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                fileId: "uploaded_file_id",
                mode: "single",
                url: "https://s3.amazonaws.com/put-target",
                headers: { "Content-Type": "text/plain" },
                expiresAt: "2026-10-27T01:00:00Z",
              },
            }),
            { status: 200 },
          );
        }

        // 2. PUT lên presigned URL (giả lập kho S3/R2)
        if (urlStr.includes("put-target")) {
          return new Response("", {
            status: 200,
            headers: { etag: '"sample_etag"' },
          });
        }

        // 3. POST /files/:id/complete
        if (urlStr.includes("/complete")) {
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                id: "uploaded_file_id",
                type: "file",
                name: "test.txt",
                sizeBytes: 13,
                visibility: "public",
                publicUrl: "https://pub.r2.dev/f/uploaded_file_id/test.txt",
                thumbnailUrl: null,
                createdAt: "2026-10-27T00:00:00Z",
                updatedAt: "2026-10-27T00:00:00Z",
              },
            }),
            { status: 200 },
          );
        }

        return new Response("Not found", { status: 404 });
      }) as unknown as typeof fetch;

      const cd = new CloudDrive({
        apiKey: "cd_live_test",
        baseUrl: "https://api.test/ext/v1",
        fetch: fakeFetch,
      });

      // Tạo byte array giả lập tệp
      const data = new TextEncoder().encode("Hello, World!");
      let progressPercent = 0;

      const result = await cd.upload(data, {
        name: "test.txt",
        visibility: "public",
        onProgress: (p) => {
          progressPercent = p;
        },
      });

      expect(result.id).toBe("uploaded_file_id");
      expect(result.name).toBe("test.txt");
      expect(result.url).toBe("https://pub.r2.dev/f/uploaded_file_id/test.txt");
      expect(progressPercent).toBe(100);
      expect(calls.some((c) => c.includes("/upload-url"))).toBe(true);
      expect(calls.some((c) => c.includes("put-target"))).toBe(true);
      expect(calls.some((c) => c.includes("/complete"))).toBe(true);
    });

    it("ném lỗi CloudDriveError khi hết quota (STORAGE_QUOTA_EXCEEDED)", async () => {
      const fakeFetch: typeof fetch = (async () => {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "STORAGE_QUOTA_EXCEEDED",
              message: "Vượt quá dung lượng 1 GB",
              requestId: "req_quota_err",
            },
          }),
          { status: 413 },
        );
      }) as unknown as typeof fetch;

      const cd = new CloudDrive({
        apiKey: "cd_live_test",
        baseUrl: "https://api.test/ext/v1",
        fetch: fakeFetch,
      });

      const data = new Uint8Array(10);
      await expect(cd.upload(data, { visibility: "private" })).rejects.toThrow(CloudDriveError);
    });
  });
});
