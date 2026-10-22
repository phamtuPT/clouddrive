// Import React và các hook cần thiết
import { useState } from "react";
// Import hook useQuery và useMutation từ TanStack Query để quản lý dữ liệu server
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
// Import các hook điều hướng từ React Router
import { useParams, useNavigate, Link } from "react-router";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import các hàm định dạng hiển thị dung lượng và ngày giờ
import { formatBytes, formatDate } from "../../lib/format";
// Import hằng số giới hạn đổi chế độ kho (200 MB)
import { VISIBILITY_MOVE_LIMIT } from "@clouddrive/contracts";
// Import kiểu dữ liệu Node
import type { Node } from "@clouddrive/contracts";
// Import Modal tải lên
import { UploadModal } from "../upload/UploadModal";
// Import Modal chia sẻ
import { ShareModal } from "../shares/ShareModal";
// Import Modal xem trước ảnh/PDF
import { PreviewModal } from "./PreviewModal";
// Import nút Cài đặt hệ thống (Settings gear icon)
import { SettingsDropdown } from "../../components/SettingsDropdown";

// Kiểu chế độ xem: danh sách (list) hoặc lưới (grid)
type ViewMode = "list" | "grid";
type SortField = "name" | "date" | "size";
// Kiểu thứ tự sắp xếp: tăng dần hoặc giảm dần
type SortOrder = "asc" | "desc";

/**
 * Trang quản lý tệp và thư mục chính ("Drive của tôi" và "/folders/:id") - Phụ trách: Lợi (T07)
 */
export function FilesPage() {
  // Lấy id thư mục cha từ thanh địa chỉ URL (nếu ở thư mục gốc thì id là undefined)
  const { id } = useParams();
  // Khởi tạo hàm điều hướng trang
  const navigate = useNavigate();
  // Lấy client quản lý cache của TanStack Query
  const queryClient = useQueryClient();

  // Trạng thái chế độ hiển thị: danh sách hoặc lưới
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  // Trạng thái trường sắp xếp hiện tại (mặc định theo tên)
  const [sortField, setSortField] = useState<SortField>("name");
  // Trạng thái hướng sắp xếp (mặc định tăng dần)
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");

  // Trạng thái mở/đóng modal tải lên tệp
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  // Trạng thái tệp đang được chọn để chia sẻ (mở ShareModal)
  const [shareNode, setShareNode] = useState<Node | null>(null);
  // Trạng thái tệp đang được chọn để xem trước (mở PreviewModal)
  const [previewNode, setPreviewNode] = useState<Node | null>(null);
  // Trạng thái thông báo tạm thời (Toast message)
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Hàm hiển thị thông báo toast tự tắt sau 3 giây
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // 1. Truy vấn danh sách các mục trong thư mục hiện tại
  const {
    data: listData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["nodes", id ?? "root"],
    queryFn: () => unwrap(api.GET("/nodes", { params: { query: { parentId: id } } })),
    // Tự động làm mới mỗi 3 giây nếu trong danh sách có tệp nào đang ở trạng thái moving (chuyển kho)
    refetchInterval: (query) => {
      const hasMoving = query.state.data?.items?.some((node) => node.moving);
      return hasMoving ? 3000 : false;
    },
  });

  // 2. Truy vấn chi tiết thư mục hiện tại để lấy đường dẫn breadcrumb (nếu đang ở trong thư mục con)
  const { data: detailData } = useQuery({
    queryKey: ["node-detail", id],
    queryFn: () => unwrap(api.GET("/nodes/{id}", { params: { path: { id: id! } } })),
    enabled: Boolean(id), // Chỉ gọi khi có id thư mục
  });

  // 3. Mutation: Tạo thư mục mới
  const createFolderMutation = useMutation({
    mutationFn: async (folderName: string) => {
      return unwrap(
        api.POST("/folders", {
          body: { name: folderName, parentId: id ?? null },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đã tạo thư mục thành công");
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // 4. Mutation: Xoá vào thùng rác
  const deleteMutation = useMutation({
    mutationFn: async (nodeId: string) => {
      return unwrap(api.DELETE("/nodes/{id}", { params: { path: { id: nodeId } } }));
    },
    onSuccess: () => {
      showToast("Đã chuyển vào thùng rác");
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
      queryClient.invalidateQueries({ queryKey: ["usage"] }); // Cập nhật thanh dung lượng
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // 5. Mutation: Đổi tên tệp hoặc thư mục
  const renameMutation = useMutation({
    mutationFn: async ({ nodeId, newName }: { nodeId: string; newName: string }) => {
      return unwrap(
        api.PATCH("/nodes/{id}", {
          params: { path: { id: nodeId } },
          body: { name: newName },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đã đổi tên thành công");
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // 6. Mutation: Đổi chế độ Công khai ↔ Riêng tư (F7)
  const changeVisibilityMutation = useMutation({
    mutationFn: async ({ nodeId, newVis }: { nodeId: string; newVis: "public" | "private" }) => {
      return unwrap(
        api.PATCH("/files/{id}/visibility", {
          params: { path: { id: nodeId } },
          body: { visibility: newVis },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đang chuyển đổi kho lưu trữ trong nền...");
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // Xử lý tạo thư mục bằng hộp thoại nhắc (prompt)
  const handleCreateFolder = () => {
    const name = window.prompt("Nhập tên thư mục mới:");
    if (name && name.trim()) {
      createFolderMutation.mutate(name.trim());
    }
  };

  // Xử lý đổi tên tệp/thư mục
  const handleRename = (node: Node) => {
    const newName = window.prompt("Đổi tên thành:", node.name);
    if (newName && newName.trim() && newName !== node.name) {
      renameMutation.mutate({ nodeId: node.id, newName: newName.trim() });
    }
  };

  // Xử lý xoá
  const handleDelete = (node: Node) => {
    if (window.confirm(`Bạn có chắc muốn chuyển "${node.name}" vào thùng rác không?`)) {
      deleteMutation.mutate(node.id);
    }
  };

  // Sao chép link công khai R2
  const handleCopyPublicLink = (node: Node) => {
    if (node.publicUrl) {
      navigator.clipboard.writeText(node.publicUrl);
      showToast("Đã sao chép link công khai vĩnh viễn!");
    }
  };

  // Sắp xếp các mục ở phía Client (Theo yêu cầu mục 4.1: Thư mục luôn xếp trước tệp, rồi sắp theo tiêu chí)
  const sortedItems = [...(listData?.items ?? [])].sort((a, b) => {
    // Thư mục luôn đứng trước tệp
    if (a.type !== b.type) {
      return a.type === "folder" ? -1 : 1;
    }
    // So sánh theo tiêu chí được chọn
    let cmp = 0;
    if (sortField === "name") {
      cmp = a.name.localeCompare(b.name, "vi", { sensitivity: "base" });
    } else if (sortField === "date") {
      cmp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
    } else if (sortField === "size") {
      cmp = (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0);
    }
    // Đảo ngược nếu chọn giảm dần
    return sortOrder === "asc" ? cmp : -cmp;
  });

  return (
    <div className="relative">
      {/* Thông báo Toast dạng popup nổi */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg bg-gray-900 px-4 py-2.5 text-lg text-white shadow-xl">
          {toastMessage}
        </div>
      )}

      {/* Thanh công cụ trên cùng */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        {/* Đường dẫn Breadcrumb */}
        <div className="flex items-center gap-1.5 text-sm">
          <Link to="/" className="font-semibold text-gray-700 hover:text-blue-600">
            Drive của tôi
          </Link>
          {detailData?.breadcrumb?.map((crumb) => (
            <span key={crumb.id} className="flex items-center gap-1.5 text-gray-400">
              <span>/</span>
              {crumb.id === id ? (
                <span className="font-semibold text-gray-800">{crumb.name}</span>
              ) : (
                <Link to={`/folders/${crumb.id}`} className="hover:text-blue-600 text-gray-600">
                  {crumb.name}
                </Link>
              )}
            </span>
          ))}
        </div>

        {/* Các nút hành động chính */}
        <div className="flex items-center gap-2">
          {/* Nút Tạo thư mục mới */}
          <button
            onClick={handleCreateFolder}
            className="flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-lg font-medium text-gray-700 hover:bg-gray-50 transition cursor-pointer"
          >
            📁 Thư mục mới
          </button>

          {/* Nút Tải tệp lên */}
          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-lg font-medium text-white hover:bg-blue-700 transition cursor-pointer"
          >
            ⬆ Tải lên tệp
          </button>

          {/* Chuyển đổi chế độ Lưới / Danh sách */}
          <div className="ml-2 flex rounded-lg border border-gray-300 bg-white p-0.5">
            <button
              onClick={() => setViewMode("list")}
              className={`rounded px-2.5 py-1 text-lg cursor-pointer ${
                viewMode === "list"
                  ? "bg-gray-200 text-gray-800 font-semibold"
                  : "text-gray-500 hover:text-gray-800"
              }`}
              title="Xem dạng danh sách"
            >
              ☰
            </button>
            <button
              onClick={() => setViewMode("grid")}
              className={`rounded px-2.5 py-1 text-lg cursor-pointer ${
                viewMode === "grid"
                  ? "bg-gray-200 text-gray-800 font-semibold"
                  : "text-gray-500 hover:text-gray-800"
              }`}
              title="Xem dạng lưới"
            >
              ⊞
            </button>
          </div>

          {/* Nút Cài đặt icon bánh răng thay thế chữ 'settings' (khoanh vàng) */}
          <div className="ml-1">
            <SettingsDropdown />
          </div>
        </div>
      </div>

      {/* Thanh bộ lọc sắp xếp */}
      <div className="mb-4 flex items-center justify-between text-lg text-gray-500">
        <span className="font-medium">
          {sortedItems.length} mục {id ? "trong thư mục này" : ""}
        </span>
        <div className="flex items-center gap-2">
          <span>Sắp xếp theo:</span>
          <select
            value={sortField}
            onChange={(e) => setSortField(e.target.value as SortField)}
            className="rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-700 cursor-pointer"
          >
            <option value="name">Tên</option>
            <option value="date">Ngày sửa</option>
            <option value="size">Kích thước</option>
          </select>
          <button
            onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
            className="rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-700 cursor-pointer"
          >
            {sortOrder === "asc" ? "Tăng dần ↑" : "Giảm dần ↓"}
          </button>
        </div>
      </div>

      {/* Khu vực hiển thị nội dung chính */}
      {isLoading && <p className="py-12 text-center text-sm text-gray-500">Đang tải dữ liệu...</p>}
      {error && <p className="py-12 text-center text-sm text-red-600">Lỗi: {error.message}</p>}

      {/* Khi danh sách rỗng */}
      {listData && sortedItems.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
          <div className="text-4xl mb-2">📂</div>
          <p className="text-sm font-medium text-gray-600">Thư mục này hiện đang trống</p>
          <p className="text-lg text-gray-400 mt-1">
            Bấm "Tải lên tệp" hoặc kéo thả tệp vào đây để bắt đầu
          </p>
        </div>
      )}

      {/* 1. HIỂN THỊ DẠNG DANH SÁCH (BẢNG) */}
      {listData && sortedItems.length > 0 && viewMode === "list" && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-left text-lg">
            <thead className="border-b bg-gray-50 text-gray-500 font-medium">
              <tr>
                <th className="py-3 px-4">Tên</th>
                <th className="py-3 px-4">Chế độ</th>
                <th className="py-3 px-4">Dung lượng</th>
                <th className="py-3 px-4">Ngày cập nhật</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sortedItems.map((node) => (
                <tr key={node.id} className="hover:bg-blue-50/40 transition">
                  {/* Tên mục */}
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base">{node.type === "folder" ? "📁" : "📄"}</span>
                      {node.type === "folder" ? (
                        <button
                          onClick={() => navigate(`/folders/${node.id}`)}
                          className="font-medium text-gray-800 hover:text-blue-600 cursor-pointer text-left truncate max-w-xs"
                        >
                          {node.name}
                        </button>
                      ) : (
                        <button
                          onClick={() => setPreviewNode(node)}
                          className="text-gray-800 hover:text-blue-600 cursor-pointer text-left truncate max-w-xs"
                        >
                          {node.name}
                        </button>
                      )}
                    </div>
                  </td>

                  {/* Chế độ & Nhãn "Đang chuyển" */}
                  <td className="py-3 px-4 whitespace-nowrap">
                    {node.moving ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 animate-pulse">
                        ⏳ Đang chuyển...
                      </span>
                    ) : node.visibility === "public" ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                        🌐 Công khai
                      </span>
                    ) : node.type === "file" ? (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        🔒 Riêng tư
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>

                  {/* Dung lượng */}
                  <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                    {node.sizeBytes !== undefined ? formatBytes(node.sizeBytes) : "—"}
                  </td>

                  {/* Ngày cập nhật */}
                  <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                    {formatDate(node.updatedAt)}
                  </td>

                  {/* Các nút thao tác */}
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      {/* Xem trước nếu là tệp */}
                      {node.type === "file" && (
                        <button
                          onClick={() => setPreviewNode(node)}
                          className="rounded p-1 text-gray-500 hover:bg-gray-100 cursor-pointer"
                          title="Xem trước"
                        >
                          👁️
                        </button>
                      )}

                      {/* Chia sẻ nếu là tệp */}
                      {node.type === "file" && (
                        <button
                          onClick={() => setShareNode(node)}
                          className="rounded p-1 text-gray-500 hover:bg-gray-100 cursor-pointer"
                          title="Tạo link chia sẻ"
                        >
                          🔗
                        </button>
                      )}

                      {/* Sao chép link công khai nếu là file public */}
                      {node.visibility === "public" && node.publicUrl && (
                        <button
                          onClick={() => handleCopyPublicLink(node)}
                          className="rounded p-1 text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                          title="Sao chép link R2 vĩnh viễn"
                        >
                          📋
                        </button>
                      )}

                      {/* Đổi chế độ Công khai ↔ Riêng tư (F7): vô hiệu nếu tệp > 200 MB */}
                      {node.type === "file" && (
                        <button
                          disabled={
                            node.moving ||
                            (node.sizeBytes !== undefined && node.sizeBytes > VISIBILITY_MOVE_LIMIT)
                          }
                          onClick={() =>
                            changeVisibilityMutation.mutate({
                              nodeId: node.id,
                              newVis: node.visibility === "public" ? "private" : "public",
                            })
                          }
                          className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                          title={
                            node.sizeBytes && node.sizeBytes > VISIBILITY_MOVE_LIMIT
                              ? "Tệp > 200 MB không hỗ trợ chuyển kho"
                              : "Đổi công khai ↔ riêng tư"
                          }
                        >
                          🔄
                        </button>
                      )}

                      {/* Đổi tên */}
                      <button
                        onClick={() => handleRename(node)}
                        className="rounded p-1 text-gray-500 hover:bg-gray-100 cursor-pointer"
                        title="Đổi tên"
                      >
                        ✏️
                      </button>

                      {/* Xoá vào thùng rác */}
                      <button
                        onClick={() => handleDelete(node)}
                        className="rounded p-1 text-red-500 hover:bg-red-50 cursor-pointer"
                        title="Xoá vào thùng rác"
                      >
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. HIỂN THỊ DẠNG LƯỚI (GRID) */}
      {listData && sortedItems.length > 0 && viewMode === "grid" && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {sortedItems.map((node) => (
            <div
              key={node.id}
              className="group relative flex flex-col justify-between rounded-xl border border-gray-200 bg-white p-3 hover:shadow-md hover:border-blue-300 transition"
            >
              {/* Vùng xem trước hoặc Icon */}
              <div
                onClick={() =>
                  node.type === "folder" ? navigate(`/folders/${node.id}`) : setPreviewNode(node)
                }
                className="flex h-28 w-full items-center justify-center rounded-lg bg-gray-50 cursor-pointer overflow-hidden"
              >
                {node.thumbnailUrl ? (
                  <img
                    src={node.thumbnailUrl}
                    alt={node.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition duration-200"
                  />
                ) : (
                  <span className="text-4xl">{node.type === "folder" ? "📁" : "📄"}</span>
                )}
              </div>

              {/* Tên và thông tin */}
              <div className="mt-2.5">
                <p className="truncate text-lg font-medium text-gray-800" title={node.name}>
                  {node.name}
                </p>
                <div className="mt-1 flex items-center justify-between text-[11px] text-gray-400">
                  <span>
                    {node.sizeBytes !== undefined ? formatBytes(node.sizeBytes) : "Thư mục"}
                  </span>
                  {node.moving ? (
                    <span className="text-amber-600 font-medium animate-pulse">Đang chuyển</span>
                  ) : node.visibility === "public" ? (
                    <span className="text-emerald-600">Công khai</span>
                  ) : null}
                </div>
              </div>

              {/* Thanh thao tác nhanh khi di chuột qua */}
              <div className="mt-2 flex justify-end gap-1 border-t pt-2 text-lg">
                {node.type === "file" && (
                  <button
                    onClick={() => setShareNode(node)}
                    className="text-gray-400 hover:text-blue-600 cursor-pointer p-0.5"
                    title="Chia sẻ"
                  >
                    🔗
                  </button>
                )}
                <button
                  onClick={() => handleRename(node)}
                  className="text-gray-400 hover:text-blue-600 cursor-pointer p-0.5"
                  title="Đổi tên"
                >
                  ✏️
                </button>
                <button
                  onClick={() => handleDelete(node)}
                  className="text-gray-400 hover:text-red-600 cursor-pointer p-0.5"
                  title="Xoá"
                >
                  🗑️
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Tải lên tệp */}
      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        parentId={id ?? null}
        onUploadSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["nodes"] });
          queryClient.invalidateQueries({ queryKey: ["usage"] });
        }}
      />

      {/* Modal Chia sẻ tệp */}
      <ShareModal node={shareNode} isOpen={Boolean(shareNode)} onClose={() => setShareNode(null)} />

      {/* Modal Xem trước ảnh và PDF */}
      <PreviewModal
        node={previewNode}
        isOpen={Boolean(previewNode)}
        onClose={() => setPreviewNode(null)}
      />
    </div>
  );
}
