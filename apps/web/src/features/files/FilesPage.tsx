// Import React và các hook cần thiết
import { useCallback, useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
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
// Import hộp chọn thư mục đích và hộp thông tin tệp
import { MoveModal } from "./MoveModal";
import { InfoModal } from "./InfoModal";
// Import bộ icon đơn sắc, menu chuột phải và các thành phần giao diện dùng chung
import { Icon, nodeIcon } from "../../components/Icon";
import { ContextMenu, type MenuItem } from "../../components/ContextMenu";
import { EmptyState, StatusLine, Toast } from "../../components/ui";

// Kiểu chế độ xem: danh sách (list) hoặc lưới (grid)
type ViewMode = "list" | "grid";
type SortField = "name" | "date" | "size";
// Kiểu thứ tự sắp xếp: tăng dần hoặc giảm dần
type SortOrder = "asc" | "desc";

// Chế độ xem được nhớ theo trình duyệt (chỉ là tiện ích, đọc/ghi lỗi thì bỏ qua)
const VIEW_KEY = "cd_files_view";
const loadView = (): ViewMode => {
  try {
    return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list";
  } catch {
    return "list";
  }
};

/** Ảnh thumbnail; chưa có hoặc tải lỗi (URL hết hạn, ảnh bị xoá) thì hiện icon theo loại tệp */
function Thumbnail({
  node,
  iconSize,
  className,
}: {
  node: Node;
  iconSize: number;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!node.thumbnailUrl || failed)
    return <Icon name={nodeIcon(node)} size={iconSize} strokeWidth={iconSize > 24 ? 1.1 : 1.75} />;
  return (
    <img
      src={node.thumbnailUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

/** Tệp > 200 MB hoặc đang chuyển kho thì không đổi chế độ được */
const canToggleVisibility = (node: Node) =>
  node.type === "file" &&
  !node.moving &&
  !(node.sizeBytes !== undefined && node.sizeBytes > VISIBILITY_MOVE_LIMIT);

/**
 * Trang quản lý tệp và thư mục chính ("Drive của tôi" và "/folders/:id") - Phụ trách: Lợi (T07)
 * Bố cục theo Google Drive: chọn nhiều mục + thanh công cụ, menu chuột phải (hoặc nút ⋮) cho từng mục,
 * chế độ lưới có ảnh xem trước.
 */
export function FilesPage() {
  // Lấy id thư mục cha từ thanh địa chỉ URL (nếu ở thư mục gốc thì id là undefined)
  const { id } = useParams();
  // Khởi tạo hàm điều hướng trang
  const navigate = useNavigate();
  // Lấy client quản lý cache của TanStack Query
  const queryClient = useQueryClient();

  // Trạng thái chế độ hiển thị: danh sách hoặc lưới
  const [viewMode, setViewModeState] = useState<ViewMode>(loadView);
  const setViewMode = (mode: ViewMode) => {
    setViewModeState(mode);
    try {
      localStorage.setItem(VIEW_KEY, mode);
    } catch {
      // trình duyệt chặn lưu trữ: chỉ không nhớ được lựa chọn
    }
  };
  // Trạng thái trường sắp xếp hiện tại (mặc định theo tên)
  const [sortField, setSortField] = useState<SortField>("name");
  // Trạng thái hướng sắp xếp (mặc định tăng dần)
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  // Từ khoá lọc theo tên trong thư mục hiện tại
  const [query, setQuery] = useState("");

  // Các mục đang được chọn (theo id)
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Menu chuột phải đang mở: toạ độ và mục được bấm
  const [menu, setMenu] = useState<{ x: number; y: number; node: Node } | null>(null);

  // Trạng thái mở/đóng modal tải lên tệp
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  // Trạng thái tệp đang được chọn để chia sẻ (mở ShareModal)
  const [shareNode, setShareNode] = useState<Node | null>(null);
  // Trạng thái tệp đang được chọn để xem trước (mở PreviewModal)
  const [previewNode, setPreviewNode] = useState<Node | null>(null);
  // Các mục đang chờ chọn thư mục đích để di chuyển
  const [moveNodes, setMoveNodes] = useState<Node[] | null>(null);
  // Mục đang xem thông tin
  const [infoNode, setInfoNode] = useState<Node | null>(null);
  // Trạng thái thông báo tạm thời (Toast message)
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Hàm hiển thị thông báo toast tự tắt sau 3 giây
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Đổi thư mục thì bỏ chọn và đóng menu
  useEffect(() => {
    setSelected(new Set());
    setMenu(null);
  }, [id]);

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

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["nodes"] });
    queryClient.invalidateQueries({ queryKey: ["usage"] }); // Cập nhật thanh dung lượng
    queryClient.invalidateQueries({ queryKey: ["profile"] });
  };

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

  // 4. Mutation: Xoá vào thùng rác (một hoặc nhiều mục)
  const deleteMutation = useMutation({
    mutationFn: async (nodes: Node[]) => {
      const results = await Promise.allSettled(
        nodes.map((node) =>
          unwrap(api.DELETE("/nodes/{id}", { params: { path: { id: node.id } } })),
        ),
      );
      return results.filter((r) => r.status === "rejected").length;
    },
    onSuccess: (failed, nodes) => {
      showToast(
        failed
          ? `Không chuyển được ${failed}/${nodes.length} mục vào thùng rác`
          : nodes.length === 1
            ? "Đã chuyển vào thùng rác"
            : `Đã chuyển ${nodes.length} mục vào thùng rác`,
      );
      setSelected(new Set());
      refresh();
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

  // 7. Mutation: Di chuyển một hoặc nhiều mục sang thư mục khác (hoặc ra gốc)
  const moveMutation = useMutation({
    mutationFn: async ({
      nodes,
      targetFolderId,
    }: {
      nodes: Node[];
      targetFolderId: string | null;
    }) => {
      const results = await Promise.allSettled(
        nodes.map((node) =>
          unwrap(
            api.PATCH("/nodes/{id}", {
              params: { path: { id: node.id } },
              body: { parentId: targetFolderId },
            }),
          ),
        ),
      );
      const errors = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
      return {
        failed: errors.length,
        firstError: (errors[0]?.reason as Error | undefined)?.message,
      };
    },
    onSuccess: ({ failed, firstError }, { nodes }) => {
      showToast(
        failed
          ? `Không di chuyển được ${failed}/${nodes.length} mục: ${firstError}`
          : nodes.length === 1
            ? "Đã di chuyển thành công"
            : `Đã di chuyển ${nodes.length} mục`,
      );
      setSelected(new Set());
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

  // Xử lý xoá (một hoặc nhiều mục)
  const handleDelete = (nodes: Node[]) => {
    const label = nodes.length === 1 ? `"${nodes[0]!.name}"` : `${nodes.length} mục đã chọn`;
    if (window.confirm(`Bạn có chắc muốn chuyển ${label} vào thùng rác không?`)) {
      deleteMutation.mutate(nodes);
    }
  };

  // Tải xuống: xin URL (presigned 5 phút hoặc link R2) rồi để trình duyệt tải
  const handleDownload = async (nodes: Node[]) => {
    const files = nodes.filter((n) => n.type === "file" && n.status === "ready");
    for (const file of files) {
      try {
        const { url } = await unwrap(
          api.GET("/files/{id}/download-url", { params: { path: { id: file.id } } }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (err) {
        showToast(`Không tải được "${file.name}": ${(err as Error).message}`);
      }
    }
  };

  // Sao chép link công khai R2
  const handleCopyPublicLink = (node: Node) => {
    if (node.publicUrl) {
      navigator.clipboard.writeText(node.publicUrl);
      showToast("Đã sao chép link công khai vĩnh viễn!");
    }
  };

  // Mở mục: thư mục thì đi vào, tệp thì xem trước
  const openNode = (node: Node) =>
    node.type === "folder" ? navigate(`/folders/${node.id}`) : setPreviewNode(node);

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
  const selectedNodes = sortedItems.filter((n) => selected.has(n.id));
  const allSelected = sortedItems.length > 0 && selectedNodes.length === sortedItems.length;

  const toggleSelect = (nodeId: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  const clearSelection = useCallback(() => setSelected(new Set()), []);

  // Phím tắt: Esc bỏ chọn, Delete chuyển các mục đã chọn vào thùng rác
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [role=dialog]")) return;
      if (e.key === "Escape") clearSelection();
      if (e.key === "Delete" && selectedNodes.length > 0) handleDelete(selectedNodes);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // Mở menu: chuột phải tại vị trí con trỏ, hoặc nút ⋮ thì ngay dưới nút
  const openMenu = (e: ReactMouseEvent, node: Node) => {
    e.preventDefault();
    e.stopPropagation();
    // Như Drive: chuột phải vào mục chưa chọn thì chỉ chọn mục đó
    if (!selected.has(node.id)) setSelected(new Set([node.id]));
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const fromButton = e.type === "click";
    setMenu({
      x: fromButton ? rect.right - 240 : e.clientX,
      y: fromButton ? rect.bottom + 4 : e.clientY,
      node,
    });
  };

  // Các thao tác của một mục (dùng cho menu chuột phải và nút ⋮)
  const menuItems = (node: Node): MenuItem[] => {
    const isFile = node.type === "file";
    return [
      {
        label: isFile ? "Xem trước" : "Mở",
        icon: isFile ? "eye" : "folder",
        onSelect: () => openNode(node),
      },
      ...(isFile
        ? ([
            {
              label: "Tải xuống",
              icon: "download",
              onSelect: () => handleDownload([node]),
              disabled: node.moving || node.status !== "ready",
              hint: node.moving ? "Tệp đang chuyển kho" : undefined,
            },
          ] as MenuItem[])
        : []),
      {
        label: "Đổi tên",
        icon: "pencil",
        onSelect: () => handleRename(node),
        disabled: node.moving,
      },
      "separator",
      ...(isFile
        ? ([
            { label: "Chia sẻ", icon: "share", onSelect: () => setShareNode(node) },
            ...(node.publicUrl
              ? ([
                  {
                    label: "Sao chép link công khai",
                    icon: "copy",
                    onSelect: () => handleCopyPublicLink(node),
                  },
                ] as MenuItem[])
              : []),
            {
              label:
                node.visibility === "public" ? "Chuyển sang riêng tư" : "Chuyển sang công khai",
              icon: node.visibility === "public" ? "lock" : "globe",
              disabled: !canToggleVisibility(node),
              hint: canToggleVisibility(node)
                ? undefined
                : node.moving
                  ? "Tệp đang chuyển kho"
                  : "Tệp > 200 MB không chuyển kho được",
              onSelect: () =>
                changeVisibilityMutation.mutate({
                  nodeId: node.id,
                  newVis: node.visibility === "public" ? "private" : "public",
                }),
            },
          ] as MenuItem[])
        : []),
      {
        label: "Di chuyển",
        icon: "folderInput",
        onSelect: () => setMoveNodes([node]),
        disabled: node.moving,
      },
      { label: "Thông tin về tệp", icon: "info", onSelect: () => setInfoNode(node) },
      "separator",
      {
        label: "Chuyển vào thùng rác",
        icon: "trash",
        hint: "Delete",
        danger: true,
        onSelect: () => handleDelete([node]),
      },
    ];
  };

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

  // Ô chọn dùng chung cho danh sách và lưới
  const checkbox = (node: Node, className = "") => (
    <input
      type="checkbox"
      checked={selected.has(node.id)}
      onChange={() => toggleSelect(node.id)}
      onClick={(e) => e.stopPropagation()}
      aria-label={`Chọn ${node.name}`}
      className={`h-4 w-4 cursor-pointer accent-current ${className}`}
    />
  );

  // Nút ⋮ mở menu thao tác
  const moreButton = (node: Node, className = "") => (
    <button
      type="button"
      onClick={(e) => openMenu(e, node)}
      className={`icon-btn ${className}`}
      title="Thao tác khác"
      aria-label={`Thao tác với ${node.name}`}
      aria-haspopup="menu"
    >
      <Icon name="more" />
    </button>
  );

  const singleSelected = selectedNodes.length === 1 ? selectedNodes[0]! : null;
  const selectedFiles = selectedNodes.filter((n) => n.type === "file");
  const folders = sortedItems.filter((n) => n.type === "folder");
  const files = sortedItems.filter((n) => n.type === "file");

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

      {/* Thanh công cụ khi đã chọn mục (thay cho thanh bộ lọc), giống "đã chọn 1 mục" của Drive */}
      {selectedNodes.length > 0 ? (
        <div className="mb-4 flex min-h-[38px] flex-wrap items-center gap-1 border border-line bg-muted/60 px-2 py-1 text-sm">
          <button
            onClick={clearSelection}
            className="icon-btn"
            title="Bỏ chọn (Esc)"
            aria-label="Bỏ chọn"
          >
            <Icon name="x" />
          </button>
          <span className="mr-3 font-medium text-ink">Đã chọn {selectedNodes.length} mục</span>
          {singleSelected?.type === "file" && (
            <button
              onClick={() => setShareNode(singleSelected)}
              className="icon-btn"
              title="Chia sẻ"
              aria-label="Chia sẻ"
            >
              <Icon name="share" />
            </button>
          )}
          {selectedFiles.length > 0 && (
            <button
              onClick={() => handleDownload(selectedFiles)}
              className="icon-btn"
              title={
                selectedFiles.length > 1 ? `Tải xuống ${selectedFiles.length} tệp` : "Tải xuống"
              }
              aria-label="Tải xuống"
            >
              <Icon name="download" />
            </button>
          )}
          <button
            onClick={() => setMoveNodes(selectedNodes)}
            disabled={selectedNodes.some((n) => n.moving)}
            className="icon-btn"
            title="Di chuyển"
            aria-label="Di chuyển"
          >
            <Icon name="folderInput" />
          </button>
          <button
            onClick={() => handleDelete(selectedNodes)}
            className="icon-btn hover:bg-ink hover:text-inverse"
            title="Chuyển vào thùng rác (Delete)"
            aria-label="Chuyển vào thùng rác"
          >
            <Icon name="trash" />
          </button>
          {singleSelected?.publicUrl && (
            <button
              onClick={() => handleCopyPublicLink(singleSelected)}
              className="icon-btn"
              title="Sao chép link công khai"
              aria-label="Sao chép link công khai"
            >
              <Icon name="link" />
            </button>
          )}
          {singleSelected && moreButton(singleSelected)}
        </div>
      ) : (
        /* Thanh bộ lọc: số mục, sắp xếp và chế độ xem */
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
      )}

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
                <th className="w-10 py-3 pl-4">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = selectedNodes.length > 0 && !allSelected;
                    }}
                    onChange={() =>
                      setSelected(allSelected ? new Set() : new Set(sortedItems.map((n) => n.id)))
                    }
                    aria-label="Chọn tất cả"
                    className="h-4 w-4 cursor-pointer accent-current"
                  />
                </th>
                <th className="px-4 py-3">Tên</th>
                <th className="px-4 py-3">Chế độ</th>
                <th className="px-4 py-3">Dung lượng</th>
                <th className="px-4 py-3">Ngày cập nhật</th>
                <th className="w-12 px-2 py-3" aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sortedItems.map((node) => (
                <tr
                  key={node.id}
                  onContextMenu={(e) => openMenu(e, node)}
                  onClick={() => toggleSelect(node.id)}
                  onDoubleClick={() => openNode(node)}
                  className={`cursor-default transition select-none ${
                    selected.has(node.id) ? "bg-muted" : "hover:bg-muted/50"
                  }`}
                >
                  <td className="py-2.5 pl-4">{checkbox(node)}</td>

                  {/* Tên mục: bấm vào tên để mở */}
                  <td className="px-4 py-2.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openNode(node);
                      }}
                      className="flex max-w-xs cursor-pointer items-center gap-3 text-left text-ink"
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md ${
                          node.type === "folder"
                            ? "bg-ink text-inverse"
                            : "border border-line text-ink-2"
                        }`}
                      >
                        <Thumbnail
                          node={node}
                          iconSize={16}
                          className="h-full w-full object-cover"
                        />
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

                  {/* Nút ⋮ mở menu thao tác */}
                  <td className="px-2 py-2.5 text-right">{moreButton(node)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. HIỂN THỊ DẠNG LƯỚI: thư mục ở trên dạng thẻ gọn, tệp bên dưới dạng thẻ lớn có ảnh xem trước */}
      {listData && sortedItems.length > 0 && viewMode === "grid" && (
        <div className="space-y-6">
          {folders.length > 0 && (
            <section>
              <h2 className="mb-2.5 text-sm font-medium text-ink-2">Thư mục</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                {folders.map((node) => (
                  <div
                    key={node.id}
                    onContextMenu={(e) => openMenu(e, node)}
                    onClick={() => toggleSelect(node.id)}
                    onDoubleClick={() => openNode(node)}
                    className={`group flex cursor-default items-center gap-3 border px-3 py-2.5 transition select-none ${
                      selected.has(node.id)
                        ? "border-ink bg-muted"
                        : "border-line bg-surface hover:border-ink"
                    }`}
                  >
                    <Icon name="folder" size={18} className="text-ink" />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openNode(node);
                      }}
                      className="min-w-0 flex-1 cursor-pointer truncate text-left text-sm font-medium text-ink hover:underline"
                      title={node.name}
                    >
                      {node.name}
                    </button>
                    {moreButton(node, "h-7 w-7")}
                  </div>
                ))}
              </div>
            </section>
          )}

          {files.length > 0 && (
            <section>
              <h2 className="mb-2.5 text-sm font-medium text-ink-2">Tệp</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {files.map((node) => (
                  <div
                    key={node.id}
                    onContextMenu={(e) => openMenu(e, node)}
                    onClick={() => toggleSelect(node.id)}
                    onDoubleClick={() => openNode(node)}
                    className={`group flex cursor-default flex-col border transition select-none ${
                      selected.has(node.id)
                        ? "border-ink bg-muted"
                        : "border-line bg-surface hover:border-ink"
                    }`}
                  >
                    {/* Đầu thẻ: ô chọn + icon + tên + ⋮ */}
                    <div className="flex items-center gap-2 px-2.5 py-2">
                      {checkbox(
                        node,
                        selected.has(node.id)
                          ? ""
                          : "hidden group-focus-within:block group-hover:block",
                      )}
                      <Icon
                        name={nodeIcon(node)}
                        size={15}
                        className={`text-ink-2 ${selected.has(node.id) ? "hidden" : "group-focus-within:hidden group-hover:hidden"}`}
                      />
                      <p
                        className="min-w-0 flex-1 truncate text-sm font-medium text-ink"
                        title={node.name}
                      >
                        {node.name}
                      </p>
                      {moreButton(node, "h-7 w-7")}
                    </div>

                    {/* Ảnh xem trước (thumbnail) hoặc icon lớn */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openNode(node);
                      }}
                      className="mx-2.5 flex aspect-[4/3] cursor-pointer items-center justify-center overflow-hidden border border-line bg-muted/60 text-ink-3"
                      aria-label={`Xem trước ${node.name}`}
                    >
                      <Thumbnail
                        node={node}
                        iconSize={44}
                        className="h-full w-full object-cover grayscale transition duration-200 group-hover:grayscale-0"
                      />
                    </button>

                    {/* Chân thẻ: chế độ, dung lượng, ngày sửa */}
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px] text-ink-3">
                      {visibilityBadge(node)}
                      <span className="truncate tabular-nums">
                        {node.sizeBytes !== undefined ? `${formatBytes(node.sizeBytes)} · ` : ""}
                        {formatDate(node.updatedAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Menu chuột phải / nút ⋮ */}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems(menu.node)}
          onClose={() => setMenu(null)}
        />
      )}

      {/* Modal Tải lên tệp */}
      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        parentId={id ?? null}
        onUploadSuccess={refresh}
      />

      {/* Modal Chia sẻ tệp */}
      <ShareModal node={shareNode} isOpen={Boolean(shareNode)} onClose={() => setShareNode(null)} />

      {/* Modal Xem trước ảnh và PDF */}
      <PreviewModal
        node={previewNode}
        isOpen={Boolean(previewNode)}
        onClose={() => setPreviewNode(null)}
      />

      {/* Hộp chọn thư mục đích để di chuyển */}
      {moveNodes && (
        <MoveModal
          nodes={moveNodes}
          onClose={() => setMoveNodes(null)}
          onMove={(targetFolderId) => {
            moveMutation.mutate({ nodes: moveNodes, targetFolderId });
            setMoveNodes(null);
          }}
        />
      )}

      {/* Hộp thông tin tệp */}
      {infoNode && <InfoModal node={infoNode} onClose={() => setInfoNode(null)} />}
    </div>
  );
}
