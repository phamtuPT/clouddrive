// Giả lập API bằng MSW, đọc phản hồi mẫu từ packages/contracts/mocks.
// Hỗ trợ lưu trữ trạng thái vào localStorage để khi người dùng F5 tải lại trang, dữ liệu test không bị mất.
import getDeveloperUsage from "@clouddrive/contracts/mocks/getDeveloperUsage.json";
import getProfile from "@clouddrive/contracts/mocks/getProfile.json";
import getUsage from "@clouddrive/contracts/mocks/getUsage.json";
import listApiKeys from "@clouddrive/contracts/mocks/listApiKeys.json";
import listNodes from "@clouddrive/contracts/mocks/listNodes.json";
import listShares from "@clouddrive/contracts/mocks/listShares.json";
import listTrash from "@clouddrive/contracts/mocks/listTrash.json";
import type { ApiKey, CreatedApiKey, Node, Profile, Share, TrashItem } from "@clouddrive/contracts";
import { http, HttpResponse } from "msw";
import { config } from "../config";

const api = (path: string) => `${config.apiUrl}${path}`;

// Hàm hỗ trợ nạp dữ liệu từ localStorage để duy trì trạng thái khi F5
function loadMockState<T>(key: string, fallback: T): T {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved) as T;
    } catch {
      // Bỏ qua lỗi đọc dữ liệu cũ
    }
  }
  return fallback;
}

// Hàm lưu trạng thái vào localStorage
function saveMockState<T>(key: string, data: T): void {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      // Bỏ qua lỗi đầy bộ nhớ
    }
  }
}

// Trạng thái dữ liệu Mock (được lưu bền vững vào localStorage)
const mockNodes: Node[] = loadMockState<Node[]>("cd_mock_nodes", [
  ...(listNodes.data.items as Node[]),
]);
const mockProfile: Profile = loadMockState<Profile>("cd_mock_profile", getProfile.data);
/** Ảnh đại diện đã "tải lên" ở chế độ mock: avatarKey → data URL. */
const mockAvatars = new Map<string, string>();

const mockTrash: TrashItem[] = loadMockState<TrashItem[]>("cd_mock_trash", [
  ...(listTrash.data.items as TrashItem[]),
]);
const mockShares: Share[] = loadMockState<Share[]>("cd_mock_shares", [
  ...(listShares.data.items as Share[]),
]);
const mockApiKeys: ApiKey[] = loadMockState<ApiKey[]>("cd_mock_keys", [
  ...(listApiKeys.data.items as ApiKey[]),
]);

// Upload multipart giả lập (> 100 MB, phần 10 MB): lưu vào localStorage để thử được "tải lại trang rồi
// tải tiếp". Đặt localStorage cd_mock_fail_from_part = N để giả lập mất mạng từ phần N trở đi.
const MOCK_PART_SIZE = 10 * 1024 * 1024;
type MockMultipart = {
  meta: {
    name: string;
    parentId: string | null;
    sizeBytes: number;
    mimeType: string;
    visibility: "public" | "private";
  };
  uploaded: number[];
};
const multipartState = () => loadMockState<Record<string, MockMultipart>>("cd_mock_multipart", {});
const saveMultipart = (state: Record<string, MockMultipart>) =>
  saveMockState("cd_mock_multipart", state);
const partUrl = (fileId: string, n: number) => `${config.apiUrl}/mock-s3-part/${fileId}/${n}`;

// Bộ nhớ tạm lưu metadata tệp đang upload
const pendingUploads = new Map<
  string,
  {
    name: string;
    parentId: string | null;
    sizeBytes: number;
    mimeType: string;
    visibility: "public" | "private";
  }
>();

// Hàm tính toán danh sách breadcrumb từ gốc tới cha trực tiếp theo quan hệ parentId
function computeBreadcrumb(node: Node, allNodes: Node[]): { id: string; name: string }[] {
  const breadcrumb: { id: string; name: string }[] = [];
  let currentParentId = node.parentId;
  const visited = new Set<string>();

  while (currentParentId && !visited.has(currentParentId)) {
    visited.add(currentParentId);
    const parent = allNodes.find((n) => n.id === currentParentId);
    if (!parent) break;
    breadcrumb.unshift({ id: parent.id, name: parent.name });
    currentParentId = parent.parentId;
  }

  return breadcrumb;
}

export const handlers = [
  // 1. Quản lý tệp và thư mục (/nodes)
  http.get(api("/nodes"), ({ request }) => {
    const url = new URL(request.url);
    const parentId = url.searchParams.get("parentId") || null;
    const items = mockNodes.filter((n) => (n.parentId ?? null) === parentId);
    return HttpResponse.json({
      success: true,
      data: { items, nextCursor: null },
    });
  }),

  http.get(api("/nodes/:id"), ({ params }) => {
    const node = mockNodes.find((n) => n.id === params.id);
    if (!node) {
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Không tìm thấy mục" } },
        { status: 404 },
      );
    }
    return HttpResponse.json({
      success: true,
      data: { ...node, breadcrumb: computeBreadcrumb(node, mockNodes) },
    });
  }),

  // Tạo thư mục mới (F4)
  http.post(api("/folders"), async ({ request }) => {
    const body = (await request.json()) as { name?: string; parentId?: string | null };
    const folderName = body.name?.trim() || "Thư mục mới";
    const newFolder: Node = {
      id: `fld_${Date.now()}`,
      type: "folder",
      name: folderName,
      parentId: body.parentId ?? null,
      status: "ready",
      moving: false,
      publicUrl: null,
      thumbnailUrl: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockNodes.unshift(newFolder);
    saveMockState("cd_mock_nodes", mockNodes);
    return HttpResponse.json({ success: true, data: newFolder }, { status: 201 });
  }),

  // Đổi tên hoặc di chuyển tệp / thư mục
  http.patch(api("/nodes/:id"), async ({ params, request }) => {
    const body = (await request.json()) as { name?: string; parentId?: string | null };
    const node = mockNodes.find((n) => n.id === params.id);
    if (!node) {
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Không tìm thấy" } },
        { status: 404 },
      );
    }
    if (body.name !== undefined) node.name = body.name;
    if (body.parentId !== undefined) node.parentId = body.parentId;
    node.updatedAt = new Date().toISOString();
    saveMockState("cd_mock_nodes", mockNodes);
    return HttpResponse.json({ success: true, data: node });
  }),

  // Xoá tệp / thư mục vào thùng rác
  http.delete(api("/nodes/:id"), ({ params }) => {
    const idx = mockNodes.findIndex((n) => n.id === params.id);
    if (idx !== -1) {
      const [deleted] = mockNodes.splice(idx, 1);
      mockTrash.unshift({
        ...deleted,
        trashedAt: new Date().toISOString(),
        purgeAfter: new Date(Date.now() + 30 * 86400000).toISOString(),
      } as TrashItem);
      saveMockState("cd_mock_nodes", mockNodes);
      saveMockState("cd_mock_trash", mockTrash);
    }
    return HttpResponse.json({ success: true, data: true });
  }),

  // Đổi chế độ Công khai ↔ Riêng tư (F7)
  http.patch(api("/files/:id/visibility"), async ({ params, request }) => {
    const body = (await request.json()) as { visibility: "public" | "private" };
    const node = mockNodes.find((n) => n.id === params.id);
    if (node && node.type === "file") {
      node.visibility = body.visibility;
      node.publicUrl =
        body.visibility === "public"
          ? `https://pub-example.r2.dev/f/${node.id}/${node.name}`
          : null;
      node.updatedAt = new Date().toISOString();
      saveMockState("cd_mock_nodes", mockNodes);
    }
    return HttpResponse.json({ success: true, data: node });
  }),

  // 2. Tải lên tệp (Upload)
  http.post(api("/files/upload-url"), async ({ request }) => {
    const body = (await request.json()) as {
      name?: string;
      parentId?: string | null;
      sizeBytes?: number;
      mimeType?: string;
      visibility?: "public" | "private";
    };
    // randomUUID: nhiều tệp tải song song trong cùng một mili-giây không được trùng id
    const fileId = `fil_${crypto.randomUUID()}`;
    const meta = {
      name: body.name || "Tệp vừa tải.png",
      parentId: body.parentId ?? null,
      sizeBytes: body.sizeBytes || 1048576,
      mimeType: body.mimeType || "application/octet-stream",
      visibility: body.visibility || ("public" as const),
    };
    pendingUploads.set(fileId, meta);
    if (meta.sizeBytes > 100 * 1024 * 1024) {
      const state = multipartState();
      state[fileId] = { meta, uploaded: [] };
      saveMultipart(state);
      const partCount = Math.ceil(meta.sizeBytes / MOCK_PART_SIZE);
      return HttpResponse.json({
        success: true,
        data: {
          fileId,
          mode: "multipart",
          partSize: MOCK_PART_SIZE,
          partCount,
          parts: Array.from({ length: partCount }, (_, i) => ({
            partNumber: i + 1,
            url: partUrl(fileId, i + 1),
          })),
          headers: {},
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
        },
      });
    }
    return HttpResponse.json({
      success: true,
      data: {
        fileId,
        mode: "single",
        url: `${config.apiUrl}/mock-s3-upload/${fileId}?name=${encodeURIComponent(body.name || "tep.png")}`,
        headers: {},
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      },
    });
  }),

  http.put(`${config.apiUrl}/mock-s3-upload/:id`, () => HttpResponse.text("", { status: 200 })),

  // Một phần multipart: ghi nhận đã lên (hoặc giả lập mất mạng theo cd_mock_fail_from_part)
  http.put(`${config.apiUrl}/mock-s3-part/:id/:n`, ({ params }) => {
    const n = Number(params.n);
    const failFrom = Number(localStorage.getItem("cd_mock_fail_from_part") || "0");
    if (failFrom && n >= failFrom) return HttpResponse.error();
    const state = multipartState();
    const entry = state[params.id as string];
    if (!entry) return new HttpResponse(null, { status: 404 });
    if (!entry.uploaded.includes(n)) entry.uploaded.push(n);
    saveMultipart(state);
    return new HttpResponse(null, { status: 200, headers: { ETag: `"etag-${n}"` } });
  }),

  // Liệt kê phần đã lên và ký lại phần còn thiếu (dùng khi tải tiếp)
  http.post(api("/files/:id/parts"), ({ params }) => {
    const fileId = params.id as string;
    const entry = multipartState()[fileId];
    if (!entry)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Không tìm thấy tệp" } },
        { status: 404 },
      );
    const partCount = Math.ceil(entry.meta.sizeBytes / MOCK_PART_SIZE);
    return HttpResponse.json({
      success: true,
      data: {
        uploaded: entry.uploaded.map((n) => ({
          partNumber: n,
          etag: `"etag-${n}"`,
          size: MOCK_PART_SIZE,
        })),
        parts: Array.from({ length: partCount }, (_, i) => i + 1)
          .filter((n) => !entry.uploaded.includes(n))
          .map((n) => ({ partNumber: n, url: partUrl(fileId, n) })),
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      },
    });
  }),

  http.post(api("/files/:id/complete"), ({ params }) => {
    const fileId = params.id as string;
    const state = multipartState();
    const multipart = state[fileId];
    if (multipart) {
      delete state[fileId];
      saveMultipart(state);
    }
    const meta = pendingUploads.get(fileId) ??
      multipart?.meta ?? {
        name: "Tệp vừa tải lên.png",
        parentId: null,
        sizeBytes: 1048576,
        mimeType: "image/png",
        visibility: "public" as const,
      };
    const newFile: Node = {
      id: fileId,
      type: "file",
      name: meta.name,
      parentId: meta.parentId,
      status: "ready",
      moving: false,
      sizeBytes: meta.sizeBytes,
      mimeType: meta.mimeType,
      visibility: meta.visibility,
      publicUrl:
        meta.visibility === "public"
          ? `https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=800&title=${encodeURIComponent(meta.name)}`
          : null,
      // Như backend thật: worker chỉ tạo thumbnail cho ảnh JPEG/PNG/WebP
      thumbnailUrl: /^image\/(jpeg|png|webp)$/.test(meta.mimeType)
        ? `https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=200`
        : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockNodes.unshift(newFile);
    saveMockState("cd_mock_nodes", mockNodes);
    return HttpResponse.json({ success: true, data: newFile });
  }),

  // Lấy đường dẫn tải xuống / xem trước cho tệp riêng tư (F5)
  http.get(api("/files/:id/download-url"), ({ params }) => {
    const node = mockNodes.find((n) => n.id === params.id);
    const fileName = node?.name || "file.png";
    return HttpResponse.json({
      success: true,
      data: {
        url: `https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=800&name=${encodeURIComponent(fileName)}`,
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      },
    });
  }),

  // 3. Thùng rác (/trash)
  http.get(api("/trash"), () =>
    HttpResponse.json({
      success: true,
      data: { items: mockTrash, nextCursor: null },
    }),
  ),

  http.post(api("/trash/:id/restore"), ({ params }) => {
    const idx = mockTrash.findIndex((t) => t.id === params.id);
    if (idx !== -1) {
      const restored = mockTrash[idx];
      if (restored) {
        mockTrash.splice(idx, 1);
        const { trashedAt: _t, purgeAfter: _p, ...cleanNode } = restored;
        mockNodes.unshift(cleanNode as Node);
        saveMockState("cd_mock_nodes", mockNodes);
        saveMockState("cd_mock_trash", mockTrash);
      }
    }
    return HttpResponse.json({ success: true, data: true });
  }),

  http.delete(api("/trash/:id"), ({ params }) => {
    const idx = mockTrash.findIndex((t) => t.id === params.id);
    if (idx !== -1) {
      mockTrash.splice(idx, 1);
      saveMockState("cd_mock_trash", mockTrash);
    }
    return HttpResponse.json({ success: true, data: true });
  }),

  // 4. Chia sẻ (/shares)
  http.get(api("/shares"), () =>
    HttpResponse.json({
      success: true,
      data: { items: mockShares, nextCursor: null },
    }),
  ),

  http.post(api("/files/:id/shares"), async ({ params, request }) => {
    const body = (await request.json()) as {
      expiresIn?: string | null;
      password?: string;
      maxDownloads?: number;
    };
    const node = mockNodes.find((n) => n.id === params.id);
    const shareId = `shr_${Date.now().toString(36)}`;
    const newShare: Share = {
      id: shareId,
      nodeId: params.id as string,
      fileName: node?.name || "Tệp chia sẻ",
      link: `${window.location.origin}/s/${shareId}`,
      expiresAt: body.expiresIn ? new Date(Date.now() + 7 * 86400000).toISOString() : null,
      maxDownloads: body.maxDownloads ?? null,
      downloadCount: 0,
      hasPassword: Boolean(body.password),
      revoked: false,
      createdAt: new Date().toISOString(),
    };
    mockShares.unshift(newShare);
    saveMockState("cd_mock_shares", mockShares);
    return HttpResponse.json({ success: true, data: newShare }, { status: 201 });
  }),

  http.delete(api("/shares/:id"), ({ params }) => {
    const idx = mockShares.findIndex((s) => s.id === params.id);
    if (idx !== -1) {
      mockShares.splice(idx, 1);
      saveMockState("cd_mock_shares", mockShares);
    }
    return HttpResponse.json({ success: true, data: true });
  }),

  // 5. Dung lượng & Developer (/me/usage, /developer/*)
  http.get(api("/me/usage"), () => HttpResponse.json(getUsage)),

  // Hồ sơ: lưu trong localStorage của trình duyệt (chỉ ở chế độ mock)
  http.get(api("/me"), () => HttpResponse.json({ success: true, data: mockProfile })),
  http.patch(api("/me"), async ({ request }) => {
    const body = (await request.json()) as { displayName?: string; avatarKey?: string | null };
    if (body.displayName !== undefined) mockProfile.displayName = body.displayName.trim();
    if (body.avatarKey !== undefined)
      mockProfile.avatarUrl = body.avatarKey ? (mockAvatars.get(body.avatarKey) ?? null) : null;
    saveMockState("cd_mock_profile", mockProfile);
    return HttpResponse.json({ success: true, data: mockProfile });
  }),
  http.post(api("/me/avatar-url"), () => {
    const avatarKey = `a/mock/${Date.now()}.png`;
    return HttpResponse.json({
      success: true,
      data: {
        url: `${config.apiUrl}/__mock-avatar/${encodeURIComponent(avatarKey)}`,
        headers: {},
        avatarKey,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });
  }),
  http.put(api("/__mock-avatar/:key"), async ({ request, params }) => {
    const blob = await request.blob();
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    mockAvatars.set(decodeURIComponent(String(params.key)), dataUrl);
    return new HttpResponse(null, { status: 200 });
  }),

  http.get(api("/developer/keys"), () =>
    HttpResponse.json({
      success: true,
      data: { items: mockApiKeys },
    }),
  ),

  http.post(api("/developer/keys"), async ({ request }) => {
    const body = (await request.json()) as { name?: string; projectId?: string };
    const keyId = `key_${Date.now()}`;
    const secretKey = `cd_live_${Math.random().toString(36).substring(2)}${Date.now()}`;
    const newKey: ApiKey = {
      id: keyId,
      name: body.name || "Default Key",
      projectId: body.projectId ?? null,
      prefix: "cd_live_mock",
      createdAt: new Date().toISOString(),
      revokedAt: null,
    };
    mockApiKeys.unshift(newKey);
    saveMockState("cd_mock_keys", mockApiKeys);
    const createdData: CreatedApiKey = {
      ...newKey,
      key: secretKey,
    };
    return HttpResponse.json({ success: true, data: createdData }, { status: 201 });
  }),

  http.delete(api("/developer/keys/:id"), ({ params }) => {
    const idx = mockApiKeys.findIndex((k) => k.id === params.id);
    if (idx !== -1) {
      mockApiKeys.splice(idx, 1);
      saveMockState("cd_mock_keys", mockApiKeys);
    }
    return HttpResponse.json({ success: true, data: true });
  }),

  http.get(api("/developer/usage"), () => HttpResponse.json(getDeveloperUsage)),
];
