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
// Import bộ icon đơn sắc và các thành phần giao diện dùng chung
import { Icon, nodeIcon } from "../../components/Icon";
import { EmptyState, StatusLine, Toast } from "../../components/ui";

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
  // Từ khoá lọc theo tên trong thư mục hiện tại
  const [query, setQuery] = useState("");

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

  // 7. Mutation: Di chuyển tệp hoặc thư mục sang thư mục khác (hoặc ra gốc)
  const moveMutation = useMutation({
    mutationFn: async ({
      nodeId,
      targetFolderId,
    }: {
      nodeId: string;
      targetFolderId: string | null;
    }) => {
      return unwrap(
        api.PATCH("/nodes/{id}", {
          params: { path: { id: nodeId } },
          body: { parentId: targetFolderId },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đã di chuyển thành công");
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`Lỗi di chuyển: ${err.message}`),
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

  // Xử lý di chuyển tệp/thư mục
  const handleMove = (node: Node) => {
    const target = window.prompt(
      `Di chuyển "${node.name}".\nNhập ID thư mục đích (để trống nếu muốn chuyển ra Drive gốc):`,
    );
    if (target !== null) {
      moveMutation.mutate({
        nodeId: node.id,
        targetFolderId: target.trim() ? target.trim() : null,
      });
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
  const keyword = query.trim().toLocaleLowerCase("vi");
  const sortedItems = (listData?.items ?? [])
    .filter((node) => !keyword || node.name.toLocaleLowerCase("vi").includes(keyword))
    .sort((a, b) => {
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

  // Nhãn chế độ lưu trữ: đang chuyển kho / công khai (nền đặc) / riêng tư (viền)
  const visibilityBadge = (node: Node) =>
    node.moving ? (
      <span className="badge animate-pulse">
        <Icon name="loader" size={11} /> Đang chuyển
      </span>
    ) : node.visibility === "public" ? (
      <span className="badge badge-solid">
        <Icon name="globe" size={11} /> Công khai
      </span>
    ) : node.type === "file" ? (
      <span className="badge">
        <Icon name="lock" size={11} /> Riêng tư
      </span>
    ) : (
      <span className="text-ink-3">—</span>
    );

  return (
    <div className="relative">
      {/* Thông báo Toast dạng popup nổi */}
      <Toast message={toastMessage} />

      {/* Thanh tiêu đề: đường dẫn Breadcrumb và các nút hành động chính */}
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-dashed border-line-strong pb-6">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 font-display text-2xl font-bold tracking-tight md:text-3xl">
          <Link
            to="/"
            className={id ? "text-ink-3 transition hover:text-ink hover:underline" : "text-ink"}
          >
            Drive của tôi
          </Link>
          {detailData?.breadcrumb?.map((crumb) => (
            <span key={crumb.id} className="flex min-w-0 items-center gap-2">
              <Icon name="chevronRight" size={18} className="text-ink-3" />
              <Link
                to={`/folders/${crumb.id}`}
                className="truncate text-ink-3 transition hover:text-ink hover:underline"
              >
                {crumb.name}
              </Link>
            </span>
          ))}
          {id && (
            <span className="flex min-w-0 items-center gap-2">
              <Icon name="chevronRight" size={18} className="text-ink-3" />
              <span className="truncate text-ink">{detailData?.name ?? "..."}</span>
            </span>
          )}
        </nav>

        <div className="flex items-center gap-2">
          {/* Nút Tạo thư mục mới */}
          <button onClick={handleCreateFolder} className="btn btn-secondary">
            <Icon name="folderPlus" /> Thư mục mới
          </button>

          {/* Nút Tải tệp lên */}
          <button onClick={() => setIsUploadModalOpen(true)} className="btn btn-primary">
            <Icon name="upload" /> Tải lên tệp
          </button>
        </div>
      </div>

      {/* Thanh bộ lọc: số mục, sắp xếp và chế độ xem */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-2">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Lọc theo tên..."
              aria-label="Lọc theo tên"
              className="field py-1.5 pl-9"
            />
          </div>
          <span className="whitespace-nowrap">
            <span className="font-semibold text-ink">{sortedItems.length}</span> mục
            {id ? " trong thư mục này" : ""}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="sort-field" className="text-ink-3">
            Sắp xếp
          </label>
          <select
            id="sort-field"
            value={sortField}
            onChange={(e) => setSortField(e.target.value as SortField)}
            className="field w-auto cursor-pointer py-1.5"
          >
            <option value="name">Tên</option>
            <option value="date">Ngày sửa</option>
            <option value="size">Kích thước</option>
          </select>
          <button
            onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
            className="icon-btn h-[34px] w-[34px] border border-line-strong bg-surface"
            title={sortOrder === "asc" ? "Tăng dần" : "Giảm dần"}
            aria-label={sortOrder === "asc" ? "Tăng dần" : "Giảm dần"}
          >
            <Icon name={sortOrder === "asc" ? "arrowUp" : "arrowDown"} />
          </button>

          {/* Chuyển đổi chế độ Lưới / Danh sách */}
          <div className="ml-1 flex rounded-lg border border-line-strong bg-surface p-0.5">
            {(
              [
                ["list", "Xem dạng danh sách"],
                ["grid", "Xem dạng lưới"],
              ] as const
            ).map(([mode, title]) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`flex h-7 w-8 cursor-pointer items-center justify-center rounded-md transition ${
                  viewMode === mode ? "bg-ink text-inverse" : "text-ink-3 hover:text-ink"
                }`}
                title={title}
                aria-label={title}
                aria-pressed={viewMode === mode}
              >
                <Icon name={mode} size={15} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Khu vực hiển thị nội dung chính */}
      <StatusLine loading={isLoading && "Đang tải dữ liệu..."} error={error} />

      {/* Khi danh sách rỗng */}
      {listData && sortedItems.length === 0 && keyword && (
        <EmptyState icon="search" title={`Không có mục nào khớp "${query.trim()}"`} />
      )}
      {listData && sortedItems.length === 0 && !keyword && (
        <EmptyState
          icon="folder"
          title="Thư mục này hiện đang trống"
          hint='Bấm "Tải lên tệp" hoặc kéo thả tệp vào đây để bắt đầu'
        />
      )}

      {/* 1. HIỂN THỊ DẠNG DANH SÁCH (BẢNG) */}
      {listData && sortedItems.length > 0 && viewMode === "list" && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="table-head">
              <tr>
                <th className="px-4 py-3">Tên</th>
                <th className="px-4 py-3">Chế độ</th>
                <th className="px-4 py-3">Dung lượng</th>
                <th className="px-4 py-3">Ngày cập nhật</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sortedItems.map((node) => (
                <tr key={node.id} className="transition hover:bg-muted/50">
                  {/* Tên mục */}
                  <td className="px-4 py-2.5">
                    <button
                      onClick={() =>
                        node.type === "folder"
                          ? navigate(`/folders/${node.id}`)
                          : setPreviewNode(node)
                      }
                      className="flex max-w-xs cursor-pointer items-center gap-3 text-left text-ink"
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                          node.type === "folder"
                            ? "bg-ink text-inverse"
                            : "border border-line text-ink-2"
                        }`}
                      >
                        <Icon name={nodeIcon(node)} size={16} />
                      </span>
                      <span
                        className={`truncate hover:underline ${node.type === "folder" ? "font-medium" : ""}`}
                      >
                        {node.name}
                      </span>
                    </button>
                  </td>

                  {/* Chế độ & Nhãn "Đang chuyển" */}
                  <td className="px-4 py-2.5 whitespace-nowrap">{visibilityBadge(node)}</td>

                  {/* Dung lượng */}
                  <td className="px-4 py-2.5 whitespace-nowrap text-ink-2 tabular-nums">
                    {node.sizeBytes !== undefined ? formatBytes(node.sizeBytes) : "—"}
                  </td>

                  {/* Ngày cập nhật */}
                  <td className="px-4 py-2.5 whitespace-nowrap text-ink-2 tabular-nums">
                    {formatDate(node.updatedAt)}
                  </td>

                  {/* Các nút thao tác */}
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-0.5">
                      {/* Xem trước nếu là tệp */}
                      {node.type === "file" && (
                        <button
                          onClick={() => setPreviewNode(node)}
                          className="icon-btn"
                          title="Xem trước"
                          aria-label="Xem trước"
                        >
                          <Icon name="eye" />
                        </button>
                      )}

                      {/* Chia sẻ nếu là tệp */}
                      {node.type === "file" && (
                        <button
                          onClick={() => setShareNode(node)}
                          className="icon-btn"
                          title="Tạo link chia sẻ"
                          aria-label="Tạo link chia sẻ"
                        >
                          <Icon name="link" />
                        </button>
                      )}

                      {/* Sao chép link công khai nếu là file public */}
                      {node.visibility === "public" && node.publicUrl && (
                        <button
                          onClick={() => handleCopyPublicLink(node)}
                          className="icon-btn"
                          title="Sao chép link R2 vĩnh viễn"
                          aria-label="Sao chép link R2 vĩnh viễn"
                        >
                          <Icon name="copy" />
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
                          className="icon-btn"
                          title={
                            node.sizeBytes && node.sizeBytes > VISIBILITY_MOVE_LIMIT
                              ? "Tệp > 200 MB không hỗ trợ chuyển kho"
                              : "Đổi công khai ↔ riêng tư"
                          }
                          aria-label="Đổi công khai ↔ riêng tư"
                        >
                          <Icon name="swap" />
                        </button>
                      )}

                      {/* Đổi tên */}
                      <button
                        onClick={() => handleRename(node)}
                        className="icon-btn"
                        title="Đổi tên"
                        aria-label="Đổi tên"
                      >
                        <Icon name="pencil" />
                      </button>

                      {/* Di chuyển */}
                      <button
                        onClick={() => handleMove(node)}
                        className="icon-btn"
                        title="Di chuyển sang thư mục khác"
                        aria-label="Di chuyển"
                      >
                        <Icon name="folder" />
                      </button>

                      {/* Xoá vào thùng rác */}
                      <button
                        onClick={() => handleDelete(node)}
                        className="icon-btn hover:bg-ink hover:text-inverse"
                        title="Xoá vào thùng rác"
                        aria-label="Xoá vào thùng rác"
                      >
                        <Icon name="trash" />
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
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {sortedItems.map((node) => (
            <div
              key={node.id}
              className="group card flex flex-col overflow-hidden transition hover:border-ink"
            >
              {/* Vùng xem trước hoặc Icon */}
              <button
                onClick={() =>
                  node.type === "folder" ? navigate(`/folders/${node.id}`) : setPreviewNode(node)
                }
                className="flex h-28 w-full cursor-pointer items-center justify-center overflow-hidden border-b border-line bg-muted/60 text-ink-2"
              >
                {node.thumbnailUrl ? (
                  <img
                    src={node.thumbnailUrl}
                    alt={node.name}
                    className="h-full w-full object-cover grayscale transition duration-200 group-hover:scale-105"
                  />
                ) : (
                  <Icon name={nodeIcon(node)} size={36} strokeWidth={1.25} />
                )}
              </button>

              {/* Tên và thông tin */}
              <div className="flex flex-1 flex-col px-3 pt-2.5 pb-2">
                <p className="truncate text-sm font-medium text-ink" title={node.name}>
                  {node.name}
                </p>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-ink-3">
                  <span>
                    {node.sizeBytes !== undefined ? formatBytes(node.sizeBytes) : "Thư mục"}
                  </span>
                  {(node.moving || node.visibility === "public") && visibilityBadge(node)}
                </div>

                {/* Thanh thao tác nhanh */}
                <div className="mt-2 flex justify-end gap-0.5 border-t border-line pt-1.5">
                  {node.type === "file" && (
                    <button
                      onClick={() => setShareNode(node)}
                      className="icon-btn h-7 w-7"
                      title="Chia sẻ"
                      aria-label="Chia sẻ"
                    >
                      <Icon name="link" size={14} />
                    </button>
                  )}
                  <button
                    onClick={() => handleRename(node)}
                    className="icon-btn h-7 w-7"
                    title="Đổi tên"
                    aria-label="Đổi tên"
                  >
                    <Icon name="pencil" size={14} />
                  </button>
                  <button
                    onClick={() => handleMove(node)}
                    className="icon-btn h-7 w-7"
                    title="Di chuyển"
                    aria-label="Di chuyển"
                  >
                    <Icon name="folder" size={14} />
                  </button>
                  <button
                    onClick={() => handleDelete(node)}
                    className="icon-btn h-7 w-7 hover:bg-ink hover:text-inverse"
                    title="Xoá"
                    aria-label="Xoá"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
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
