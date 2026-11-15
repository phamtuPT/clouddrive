import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useNavigate, Link } from "react-router";
import { api, unwrap } from "../../api/client";
import { formatBytes, formatDate } from "../../lib/format";
import { THUMBNAIL_MAX_SOURCE, VISIBILITY_MOVE_LIMIT } from "@clouddrive/contracts";
import type { Node } from "@clouddrive/contracts";
import { UploadModal } from "../upload/UploadModal";
import { ShareModal } from "../shares/ShareModal";
import { PreviewModal } from "./PreviewModal";
import { MoveModal } from "./MoveModal";
import { InfoModal } from "./InfoModal";
import { Icon } from "../../components/Icon";
import { FileTypeArt, FileTypeIcon } from "../../components/FileTypeArt";
import { DocThumbnail, canDocThumbnail } from "./DocThumbnail";
import { ContextMenu, type MenuItem } from "../../components/ContextMenu";
import { EmptyState, StatusLine, Toast, useDialog } from "../../components/ui";
import { useI18n } from "../../lib/i18n";

type ViewMode = "list" | "grid";
type SortField = "name" | "date" | "size";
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

/** Tên không được chứa / \ và không trùng tên khác trong thư mục */
const nameError = (name: string, others: string[], lang: "vi" | "en" = "vi") =>
  /[\\/]/.test(name)
    ? lang === "vi"
      ? "Tên không được chứa ký tự / hoặc \\"
      : "Name cannot contain / or \\"
    : others.some((o) => o.toLocaleLowerCase(lang) === name.toLocaleLowerCase(lang))
      ? lang === "vi"
        ? "Trong thư mục đã có mục cùng tên"
        : "An item with this name already exists in folder"
      : null;

/** Ảnh JPEG/PNG/WebP ≤ 20 MB vừa tải lên (trong 90 giây) mà worker chưa kịp tạo thumbnail */
const THUMBNAIL_SOURCES = ["image/jpeg", "image/png", "image/webp"];
const awaitingThumbnail = (node: Node) =>
  node.type === "file" &&
  node.status === "ready" &&
  !node.thumbnailUrl &&
  THUMBNAIL_SOURCES.includes(node.mimeType ?? "") &&
  (node.sizeBytes ?? 0) <= THUMBNAIL_MAX_SOURCE &&
  Date.now() - new Date(node.updatedAt).getTime() < 90_000;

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
  if (!node.thumbnailUrl || failed) {
    if (iconSize <= 24) return <FileTypeIcon node={node} size={iconSize} />;
    // Thẻ lớn ở chế độ lưới: PDF, Word, Excel, PowerPoint có ảnh trang đầu dựng trên trình duyệt
    return canDocThumbnail(node) ? (
      <DocThumbnail node={node} fallback={<FileTypeArt node={node} />} />
    ) : (
      <FileTypeArt node={node} />
    );
  }
  return (
    <img
      src={node.thumbnailUrl}
      alt=""
      loading="lazy"
      draggable={false}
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

/** Chế độ lưu trữ chỉ bằng icon (chi tiết ở tooltip): đang chuyển / công khai / riêng tư */
function VisibilityIcon({ node, size = 14 }: { node: Node; size?: number }) {
  const { lang } = useI18n();
  if (node.type !== "file") return null;
  const [icon, label] = node.moving
    ? (["loader", lang === "vi" ? "Đang chuyển kho" : "Moving storage"] as const)
    : node.visibility === "public"
      ? ([
          "globe",
          lang === "vi"
            ? "Công khai — ai có link cũng xem được"
            : "Public — anyone with link can view",
        ] as const)
      : ([
          "lock",
          lang === "vi" ? "Riêng tư — chỉ bạn xem được" : "Private — only you can view",
        ] as const);
  return (
    <span className="inline-flex shrink-0 text-ink-3" title={label} aria-label={label}>
      <Icon name={icon} size={size} />
    </span>
  );
}

type Marquee = { x: number; y: number; w: number; h: number };

/**
 * Trang quản lý tệp và thư mục chính ("Drive của tôi" và "/folders/:id") - Phụ trách: Lợi (T07)
 * Thao tác theo Google Drive: bấm một lần chọn một mục, Ctrl/⌘ để chọn thêm, Shift để chọn một dải,
 * kéo trên vùng trống để quét chọn, nhấp đúp để mở; kéo các mục thả vào thư mục (hoặc thanh đường dẫn) để di chuyển;
 * thả tệp từ máy vào trang để tải lên.
 */
export function FilesPage() {
  const { t, lang } = useI18n();
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dialog = useDialog();

  const [viewMode, setViewModeState] = useState<ViewMode>(loadView);
  const setViewMode = (mode: ViewMode) => {
    setViewModeState(mode);
    try {
      localStorage.setItem(VIEW_KEY, mode);
    } catch {
      // trình duyệt chặn lưu trữ: chỉ không nhớ được lựa chọn
    }
  };
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [query, setQuery] = useState("");

  // Lựa chọn: tập id + mục làm mốc cho Shift
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const anchorRef = useRef<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; node: Node } | null>(null);

  // Quét chọn bằng chuột (khung chữ nhật) trên vùng trống
  const areaRef = useRef<HTMLDivElement>(null);
  const [marquee, setMarquee] = useState<Marquee | null>(null);

  // Kéo thả để di chuyển: các id đang kéo + đích đang được rê vào ("root" = Drive của tôi)
  const dragIdsRef = useRef<string[]>([]);
  const [isDraggingItems, setIsDraggingItems] = useState(false);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  // Thả tệp từ máy vào trang để tải lên
  const [fileDragOver, setFileDragOver] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[] | null>(null);

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [shareNode, setShareNode] = useState<Node | null>(null);
  const [previewNode, setPreviewNode] = useState<Node | null>(null);
  const [moveNodes, setMoveNodes] = useState<Node[] | null>(null);
  const [infoNode, setInfoNode] = useState<Node | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(null), 3000);
  };

  // Đổi thư mục thì bỏ chọn và đóng menu
  useEffect(() => {
    setSelected(new Set());
    anchorRef.current = null;
    setMenu(null);
  }, [id]);

  const {
    data: listData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["nodes", id ?? "root"],
    queryFn: () => unwrap(api.GET("/nodes", { params: { query: { parentId: id } } })),
    // Tự làm mới mỗi 3 giây khi còn tệp đang chuyển kho, hoặc ảnh vừa tải lên đang chờ worker tạo thumbnail
    refetchInterval: (q) =>
      q.state.data?.items?.some((node) => node.moving || awaitingThumbnail(node)) ? 3000 : false,
  });

  const { data: detailData } = useQuery({
    queryKey: ["node-detail", id],
    queryFn: () => unwrap(api.GET("/nodes/{id}", { params: { path: { id: id! } } })),
    enabled: Boolean(id),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["nodes"] });
    queryClient.invalidateQueries({ queryKey: ["usage"] });
    queryClient.invalidateQueries({ queryKey: ["profile"] });
  };

  const createFolderMutation = useMutation({
    mutationFn: (folderName: string) =>
      unwrap(api.POST("/folders", { body: { name: folderName, parentId: id ?? null } })),
    onSuccess: () => {
      showToast(lang === "vi" ? "Đã tạo thư mục" : "Folder created");
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`${lang === "vi" ? "Lỗi" : "Error"}: ${err.message}`),
  });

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
          ? lang === "vi"
            ? `Không chuyển được ${failed}/${nodes.length} mục vào thùng rác`
            : `Failed to move ${failed}/${nodes.length} item(s) to trash`
          : nodes.length === 1
            ? lang === "vi"
              ? "Đã chuyển vào thùng rác"
              : "Moved to trash"
            : lang === "vi"
              ? `Đã chuyển ${nodes.length} mục vào thùng rác`
              : `Moved ${nodes.length} items to trash`,
      );
      setSelected(new Set());
      refresh();
    },
    onError: (err: Error) => showToast(`${lang === "vi" ? "Lỗi" : "Error"}: ${err.message}`),
  });

  const renameMutation = useMutation({
    mutationFn: ({ nodeId, newName }: { nodeId: string; newName: string }) =>
      unwrap(
        api.PATCH("/nodes/{id}", { params: { path: { id: nodeId } }, body: { name: newName } }),
      ),
    onSuccess: () => {
      showToast(t("files.renameSuccess"));
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`${lang === "vi" ? "Lỗi" : "Error"}: ${err.message}`),
  });

  const changeVisibilityMutation = useMutation({
    mutationFn: ({ nodeId, newVis }: { nodeId: string; newVis: "public" | "private" }) =>
      unwrap(
        api.PATCH("/files/{id}/visibility", {
          params: { path: { id: nodeId } },
          body: { visibility: newVis },
        }),
      ),
    onSuccess: () => {
      showToast(t("files.visibilityMoved"));
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`${lang === "vi" ? "Lỗi" : "Error"}: ${err.message}`),
  });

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
          ? lang === "vi"
            ? `Không di chuyển được ${failed}/${nodes.length} mục: ${firstError}`
            : `Failed to move ${failed}/${nodes.length} item(s): ${firstError}`
          : nodes.length === 1
            ? lang === "vi"
              ? `Đã di chuyển "${nodes[0]!.name}"`
              : `Moved "${nodes[0]!.name}"`
            : lang === "vi"
              ? `Đã di chuyển ${nodes.length} mục`
              : `Moved ${nodes.length} items`,
      );
      setSelected(new Set());
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) =>
      showToast(`${lang === "vi" ? "Lỗi di chuyển" : "Move error"}: ${err.message}`),
  });

  // Sắp xếp phía client: thư mục luôn trước tệp, rồi theo tiêu chí đã chọn (mục 4.1)
  const keyword = query.trim().toLocaleLowerCase(lang);
  const allItems = listData?.items ?? [];
  const sortedItems = allItems
    .filter((node) => !keyword || node.name.toLocaleLowerCase(lang).includes(keyword))
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      const cmp =
        sortField === "name"
          ? a.name.localeCompare(b.name, lang, { sensitivity: "base" })
          : sortField === "date"
            ? new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
            : (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0);
      return sortOrder === "asc" ? cmp : -cmp;
    });
  const selectedNodes = sortedItems.filter((n) => selected.has(n.id));
  const folders = sortedItems.filter((n) => n.type === "folder");
  const files = sortedItems.filter((n) => n.type === "file");
  const siblingNames = (except?: Node) => allItems.filter((n) => n !== except).map((n) => n.name);

  const handleCreateFolder = async () => {
    const name = await dialog.prompt({
      title: t("files.newFolderBtn"),
      icon: "folderPlus",
      initial: lang === "vi" ? "Thư mục không có tiêu đề" : "Untitled folder",
      confirmLabel: lang === "vi" ? "Tạo" : "Create",
      validate: (v) => nameError(v, siblingNames(), lang),
    });
    if (name) createFolderMutation.mutate(name);
  };

  const handleRename = async (node: Node) => {
    const newName = await dialog.prompt({
      title: t("common.rename"),
      icon: "pencil",
      initial: node.name,
      confirmLabel: t("common.rename"),
      selectStem: node.type === "file",
      validate: (v) => nameError(v, siblingNames(node), lang),
    });
    if (newName && newName !== node.name) renameMutation.mutate({ nodeId: node.id, newName });
  };

  const handleDelete = async (nodes: Node[]) => {
    if (!nodes.length) return;
    const label =
      nodes.length === 1
        ? `"${nodes[0]!.name}"`
        : lang === "vi"
          ? `${nodes.length} mục đã chọn`
          : `${nodes.length} selected items`;
    const ok = await dialog.confirm({
      title: t("files.deleteConfirm"),
      icon: "trash",
      message: (
        <>
          {lang === "vi" ? (
            <>
              {label} sẽ được chuyển vào thùng rác. Bạn có thể khôi phục trong mục <b>Thùng rác</b>.
            </>
          ) : (
            <>
              {label} will be moved to trash. You can restore them from <b>Trash</b>.
            </>
          )}
        </>
      ),
      confirmLabel: t("common.delete"),
      danger: true,
    });
    if (ok) deleteMutation.mutate(nodes);
  };

  // Tải xuống: xin URL (presigned 5 phút, ép tải về) rồi để trình duyệt tải; nhiều tệp thì tải lần lượt
  const handleDownload = async (nodes: Node[]) => {
    const ready = nodes.filter((n) => n.type === "file" && n.status === "ready" && !n.moving);
    if (ready.length < nodes.filter((n) => n.type === "file").length)
      showToast(
        lang === "vi"
          ? "Bỏ qua các tệp chưa sẵn sàng hoặc đang chuyển kho"
          : "Skipped files that are not ready or are moving storage",
      );
    for (const file of ready) {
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
        if (ready.length > 1) await new Promise((r) => setTimeout(r, 400)); // trình duyệt chặn nhiều tải liên tiếp
      } catch (err) {
        showToast(
          lang === "vi"
            ? `Không tải được "${file.name}": ${(err as Error).message}`
            : `Failed to download "${file.name}": ${(err as Error).message}`,
        );
      }
    }
  };

  const handleCopyPublicLink = (node: Node) => {
    if (!node.publicUrl) return;
    navigator.clipboard.writeText(node.publicUrl).then(
      () => showToast(lang === "vi" ? "Đã sao chép link công khai" : "Copied public link"),
      () =>
        showToast(
          lang === "vi" ? "Trình duyệt không cho sao chép link" : "Clipboard permission denied",
        ),
    );
  };

  const openNode = (node: Node) =>
    node.type === "folder" ? navigate(`/folders/${node.id}`) : setPreviewNode(node);

  const clearSelection = useCallback(() => {
    setSelected(new Set());
    anchorRef.current = null;
  }, []);

  // ---------------------------------------------------------------- chọn mục kiểu Drive
  const handleItemClick = (e: ReactMouseEvent, node: Node) => {
    e.stopPropagation();
    const additive = e.ctrlKey || e.metaKey;
    const anchorIndex = sortedItems.findIndex((n) => n.id === anchorRef.current);
    if (e.shiftKey && anchorIndex >= 0) {
      const index = sortedItems.findIndex((n) => n.id === node.id);
      const [lo, hi] = anchorIndex < index ? [anchorIndex, index] : [index, anchorIndex];
      const range = sortedItems.slice(lo, hi + 1).map((n) => n.id);
      setSelected((prev) => new Set(additive ? [...prev, ...range] : range));
      return; // Shift giữ nguyên mốc để kéo dài / thu ngắn dải
    }
    anchorRef.current = node.id;
    if (additive)
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(node.id)) next.delete(node.id);
        else next.add(node.id);
        return next;
      });
    else setSelected(new Set([node.id]));
  };

  // Quét chọn: nhấn chuột trên vùng trống rồi kéo; Ctrl/Shift giữ các mục đã chọn trước đó
  const handleAreaMouseDown = (e: ReactMouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("[data-node-id], button, a, input, select, label, textarea, [role=dialog]"))
      return;
    const area = areaRef.current;
    if (!area) return;
    e.preventDefault();
    const keep = e.ctrlKey || e.metaKey || e.shiftKey;
    const base = keep ? new Set(selected) : new Set<string>();
    if (!keep) clearSelection();
    const start = { x: e.clientX, y: e.clientY };
    let moved = false;

    const onMove = (ev: MouseEvent) => {
      const w = ev.clientX - start.x;
      const h = ev.clientY - start.y;
      if (!moved && Math.abs(w) + Math.abs(h) < 5) return;
      moved = true;
      const rect = {
        x: Math.min(start.x, ev.clientX),
        y: Math.min(start.y, ev.clientY),
        w: Math.abs(w),
        h: Math.abs(h),
      };
      setMarquee(rect);
      const hits = new Set(base);
      area.querySelectorAll<HTMLElement>("[data-node-id]").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (
          r.right > rect.x &&
          r.left < rect.x + rect.w &&
          r.bottom > rect.y &&
          r.top < rect.y + rect.h
        )
          hits.add(el.dataset.nodeId!);
      });
      setSelected(hits);
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      setMarquee(null);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  // ---------------------------------------------------------------- kéo thả để di chuyển
  const startDrag = (e: ReactDragEvent, node: Node) => {
    const ids = selected.has(node.id)
      ? sortedItems.filter((n) => selected.has(n.id)).map((n) => n.id)
      : [node.id];
    if (!selected.has(node.id)) {
      setSelected(new Set([node.id]));
      anchorRef.current = node.id;
    }
    dragIdsRef.current = ids;
    setIsDraggingItems(true);
    setMenu(null);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("application/x-clouddrive-nodes", ids.join(","));
    // Ảnh kéo gọn: tên mục hoặc số mục đang kéo
    const ghost = document.createElement("div");
    ghost.textContent =
      ids.length === 1 ? node.name : lang === "vi" ? `${ids.length} mục` : `${ids.length} items`;
    ghost.style.cssText =
      "position:fixed;top:-1000px;left:-1000px;padding:6px 12px;background:var(--ink);color:var(--inverse);font:500 13px var(--font-sans);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 12, 12);
    setTimeout(() => ghost.remove(), 0);
  };
  const endDrag = () => {
    dragIdsRef.current = [];
    setIsDraggingItems(false);
    setDropTarget(null);
  };
  /** Đích thả: một thư mục (id) hoặc gốc (null). key dùng để tô sáng. */
  const dropProps = (targetFolderId: string | null, key: string) => ({
    onDragOver: (e: ReactDragEvent) => {
      if (!isDraggingItems || (targetFolderId && dragIdsRef.current.includes(targetFolderId)))
        return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      if (dropTarget !== key) setDropTarget(key);
    },
    onDragLeave: (e: ReactDragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Element | null) && dropTarget === key)
        setDropTarget(null);
    },
    onDrop: (e: ReactDragEvent) => {
      if (!isDraggingItems) return;
      e.preventDefault();
      e.stopPropagation();
      const ids = dragIdsRef.current;
      const nodes = sortedItems.filter((n) => ids.includes(n.id));
      endDrag();
      if (nodes.length && !(targetFolderId && ids.includes(targetFolderId)))
        moveMutation.mutate({ nodes, targetFolderId });
    },
  });

  // Thả tệp từ máy (không phải mục đang kéo trong trang) → tải lên thư mục hiện tại
  const isFileDrag = (e: ReactDragEvent) =>
    !isDraggingItems && e.dataTransfer.types.includes("Files");
  const pageDropProps = {
    onDragOver: (e: ReactDragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (!fileDragOver) setFileDragOver(true);
    },
    onDragLeave: (e: ReactDragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Element | null)) setFileDragOver(false);
    },
    onDrop: (e: ReactDragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      setFileDragOver(false);
      const dropped = Array.from(e.dataTransfer.files);
      if (dropped.length) {
        setDroppedFiles(dropped);
        setIsUploadModalOpen(true);
      }
    },
  };

  // ---------------------------------------------------------------- phím tắt
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [role=dialog]") || previewNode || dialog.element)
        return;
      const single = selectedNodes.length === 1 ? selectedNodes[0]! : null;
      if (e.key === "Escape") clearSelection();
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        e.preventDefault();
        setSelected(new Set(sortedItems.map((n) => n.id)));
      } else if (e.key === "Delete" && selectedNodes.length > 0) handleDelete(selectedNodes);
      else if (e.key === "F2" && single && !single.moving) {
        e.preventDefault();
        handleRename(single);
      } else if (e.key === "Enter" && single) openNode(single);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // Menu: chuột phải tại vị trí con trỏ, hoặc nút ⋮ thì ngay dưới nút
  const openMenu = (e: ReactMouseEvent, node: Node) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selected.has(node.id)) {
      setSelected(new Set([node.id]));
      anchorRef.current = node.id;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const fromButton = e.type === "click";
    setMenu({
      x: fromButton ? rect.right - 240 : e.clientX,
      y: fromButton ? rect.bottom + 4 : e.clientY,
      node,
    });
  };

  // Thao tác của mục; khi nhiều mục đang chọn, các lệnh áp dụng được cho nhiều mục sẽ áp cho cả nhóm
  const menuItems = (node: Node): MenuItem[] => {
    const group = selected.has(node.id) && selectedNodes.length > 1 ? selectedNodes : [node];
    const many = group.length > 1;
    const isFile = node.type === "file";
    const groupFiles = group.filter((n) => n.type === "file");
    return [
      ...(!many
        ? ([
            {
              label: isFile ? t("common.preview") : lang === "vi" ? "Mở" : "Open",
              icon: isFile ? "eye" : "folder",
              hint: "Enter",
              onSelect: () => openNode(node),
            },
          ] as MenuItem[])
        : []),
      ...(groupFiles.length
        ? ([
            {
              label: many
                ? lang === "vi"
                  ? `Tải xuống ${groupFiles.length} tệp`
                  : `Download ${groupFiles.length} files`
                : t("common.download"),
              icon: "download",
              onSelect: () => handleDownload(groupFiles),
              disabled: groupFiles.every((n) => n.moving || n.status !== "ready"),
              hint:
                !many && node.moving
                  ? lang === "vi"
                    ? "Tệp đang chuyển kho"
                    : "File is moving storage"
                  : undefined,
            },
          ] as MenuItem[])
        : []),
      ...(!many
        ? ([
            {
              label: t("common.rename"),
              icon: "pencil",
              hint: "F2",
              onSelect: () => handleRename(node),
              disabled: node.moving,
            },
          ] as MenuItem[])
        : []),
      "separator",
      ...(isFile && !many
        ? ([
            { label: t("common.share"), icon: "share", onSelect: () => setShareNode(node) },
            ...(node.publicUrl
              ? ([
                  {
                    label: lang === "vi" ? "Sao chép link công khai" : "Copy public link",
                    icon: "copy",
                    onSelect: () => handleCopyPublicLink(node),
                  },
                ] as MenuItem[])
              : []),
            {
              label:
                node.visibility === "public"
                  ? t("files.switchToPrivate")
                  : t("files.switchToPublic"),
              icon: node.visibility === "public" ? "lock" : "globe",
              disabled: !canToggleVisibility(node),
              hint: canToggleVisibility(node)
                ? undefined
                : node.moving
                  ? lang === "vi"
                    ? "Tệp đang chuyển kho"
                    : "File is moving storage"
                  : t("files.visibilityLimitError"),
              onSelect: () =>
                changeVisibilityMutation.mutate({
                  nodeId: node.id,
                  newVis: node.visibility === "public" ? "private" : "public",
                }),
            },
          ] as MenuItem[])
        : []),
      {
        label: many
          ? lang === "vi"
            ? `Di chuyển ${group.length} mục`
            : `Move ${group.length} items`
          : t("common.move"),
        icon: "folderInput",
        onSelect: () => setMoveNodes(group),
        disabled: group.some((n) => n.moving),
      },
      ...(!many
        ? ([
            {
              label: t("common.details"),
              icon: "info",
              onSelect: () => setInfoNode(node),
            },
          ] as MenuItem[])
        : []),
      "separator",
      {
        label: many
          ? lang === "vi"
            ? `Chuyển ${group.length} mục vào thùng rác`
            : `Move ${group.length} items to trash`
          : lang === "vi"
            ? "Chuyển vào thùng rác"
            : "Move to trash",
        icon: "trash",
        hint: "Delete",
        danger: true,
        onSelect: () => handleDelete(group),
      },
    ];
  };

  const moreButton = (node: Node, className = "") => (
    <button
      type="button"
      onClick={(e) => openMenu(e, node)}
      onDoubleClick={(e) => e.stopPropagation()}
      className={`icon-btn ${className}`}
      title={lang === "vi" ? "Thao tác khác" : "More actions"}
      aria-label={lang === "vi" ? `Thao tác với ${node.name}` : `Actions for ${node.name}`}
      aria-haspopup="menu"
    >
      <Icon name="more" />
    </button>
  );

  // Thuộc tính chung của một mục (dòng danh sách hoặc thẻ lưới)
  const itemProps = (node: Node) => ({
    "data-node-id": node.id,
    role: "option" as const,
    "aria-selected": selected.has(node.id),
    tabIndex: -1,
    draggable: !node.moving,
    onClick: (e: ReactMouseEvent) => handleItemClick(e, node),
    onDoubleClick: () => openNode(node),
    onContextMenu: (e: ReactMouseEvent) => openMenu(e, node),
    onDragStart: (e: ReactDragEvent) => startDrag(e, node),
    onDragEnd: endDrag,
    ...(node.type === "folder" ? dropProps(node.id, node.id) : {}),
  });
  const itemState = (node: Node) =>
    dropTarget === node.id
      ? "border-ink bg-ink/15 outline outline-2 outline-ink"
      : selected.has(node.id)
        ? "border-ink bg-muted outline outline-1 outline-ink"
        : "border-line bg-surface hover:border-line-strong hover:bg-muted/50";
  const dimmed = (node: Node) =>
    isDraggingItems && dragIdsRef.current.includes(node.id) ? "opacity-40" : "";

  // Nút chuyển danh sách / lưới: luôn hiện, cả khi đang chọn mục
  const viewToggle = (
    <div className="ml-1 flex border border-line-strong bg-surface p-0.5">
      {(
        [
          ["list", t("files.listView")],
          ["grid", t("files.gridView")],
        ] as const
      ).map(([mode, title]) => (
        <button
          key={mode}
          onClick={() => setViewMode(mode)}
          className={`flex h-7 w-8 cursor-pointer items-center justify-center transition ${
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
  );

  const singleSelected = selectedNodes.length === 1 ? selectedNodes[0]! : null;
  const selectedFiles = selectedNodes.filter((n) => n.type === "file");
  const crumbDrop = (targetId: string | null, key: string) =>
    isDraggingItems ? dropProps(targetId, key) : {};
  const crumbClass = (key: string) =>
    dropTarget === key ? "outline outline-2 outline-ink bg-ink/15" : "";

  return (
    <div className="relative" {...pageDropProps}>
      <Toast message={toastMessage} />

      {/* Đường dẫn (thả mục vào đây để chuyển lên thư mục cha) và các nút chính */}
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-dashed border-line-strong pb-6">
        <nav className="flex min-w-0 flex-wrap items-center gap-2 font-display text-2xl font-bold tracking-tight md:text-3xl">
          <Link
            to="/"
            {...(id ? crumbDrop(null, "root") : {})}
            className={`px-1 ${id ? "text-ink-3 transition hover:text-ink hover:underline" : "text-ink"} ${crumbClass("root")}`}
          >
            {t("nav.myDrive")}
          </Link>
          {detailData?.breadcrumb?.map((crumb) => (
            <span key={crumb.id} className="flex min-w-0 items-center gap-2">
              <Icon name="chevronRight" size={18} className="text-ink-3" />
              <Link
                to={`/folders/${crumb.id}`}
                {...crumbDrop(crumb.id, `crumb:${crumb.id}`)}
                className={`truncate px-1 text-ink-3 transition hover:text-ink hover:underline ${crumbClass(`crumb:${crumb.id}`)}`}
              >
                {crumb.name}
              </Link>
            </span>
          ))}
          {id && (
            <span className="flex min-w-0 items-center gap-2">
              <Icon name="chevronRight" size={18} className="text-ink-3" />
              <span className="truncate px-1 text-ink">{detailData?.name ?? "..."}</span>
            </span>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <button onClick={handleCreateFolder} className="btn btn-secondary">
            <Icon name="folderPlus" /> {t("files.newFolderBtn")}
          </button>
          <button onClick={() => setIsUploadModalOpen(true)} className="btn btn-primary">
            <Icon name="upload" /> {t("files.uploadBtn")}
          </button>
        </div>
      </div>

      {/* Thanh công cụ khi đã chọn ("Đã chọn N mục" như Drive) hoặc thanh lọc / sắp xếp */}
      {selectedNodes.length > 0 ? (
        <div className="mb-4 flex min-h-[42px] flex-wrap items-center gap-1 border border-line bg-muted/60 px-2 py-1 text-sm">
          <button
            onClick={clearSelection}
            className="icon-btn"
            title={lang === "vi" ? "Bỏ chọn (Esc)" : "Deselect (Esc)"}
            aria-label={lang === "vi" ? "Bỏ chọn" : "Deselect"}
          >
            <Icon name="x" />
          </button>
          <span className="mr-3 font-medium text-ink">
            {t("files.selectedCount", { count: selectedNodes.length })}
          </span>
          {singleSelected?.type === "file" && (
            <button
              onClick={() => setShareNode(singleSelected)}
              className="icon-btn"
              title={t("common.share")}
              aria-label={t("common.share")}
            >
              <Icon name="share" />
            </button>
          )}
          {selectedFiles.length > 0 && (
            <button
              onClick={() => handleDownload(selectedFiles)}
              className="icon-btn"
              title={
                selectedFiles.length > 1
                  ? lang === "vi"
                    ? `Tải xuống ${selectedFiles.length} tệp`
                    : `Download ${selectedFiles.length} files`
                  : t("common.download")
              }
              aria-label={t("common.download")}
            >
              <Icon name="download" />
            </button>
          )}
          <button
            onClick={() => setMoveNodes(selectedNodes)}
            disabled={selectedNodes.some((n) => n.moving)}
            className="icon-btn"
            title={
              lang === "vi"
                ? "Di chuyển (hoặc kéo thả vào thư mục)"
                : "Move (or drag & drop to folder)"
            }
            aria-label={t("common.move")}
          >
            <Icon name="folderInput" />
          </button>
          <button
            onClick={() => handleDelete(selectedNodes)}
            className="icon-btn hover:bg-ink hover:text-inverse"
            title={lang === "vi" ? "Chuyển vào thùng rác (Delete)" : "Move to trash (Delete)"}
            aria-label={t("common.delete")}
          >
            <Icon name="trash" />
          </button>
          {singleSelected?.publicUrl && (
            <button
              onClick={() => handleCopyPublicLink(singleSelected)}
              className="icon-btn"
              title={lang === "vi" ? "Sao chép link công khai" : "Copy public link"}
              aria-label={lang === "vi" ? "Sao chép link công khai" : "Copy public link"}
            >
              <Icon name="link" />
            </button>
          )}
          {singleSelected && moreButton(singleSelected)}
          <span className="ml-auto hidden pr-2 text-xs text-ink-3 xl:inline">
            {lang === "vi"
              ? "Ctrl/⌘ + bấm: chọn thêm · Shift + bấm: chọn một dải · kéo thả vào thư mục để di chuyển"
              : "Ctrl/⌘ + click: add selection · Shift + click: select range · drag & drop to move"}
          </span>
          <span className="ml-auto xl:ml-0">{viewToggle}</span>
        </div>
      ) : (
        <div className="mb-4 flex min-h-[42px] flex-wrap items-center justify-between gap-3 text-sm text-ink-2">
          {/* Điện thoại: ô lọc chiếm cả dòng, sắp xếp và kiểu xem xuống dòng dưới */}
          <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Icon
                name="search"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("common.searchPlaceholder")}
                aria-label={t("common.searchPlaceholder")}
                className="field py-1.5 pl-9"
              />
            </div>
            <span className="whitespace-nowrap">
              <span className="font-semibold text-ink">{sortedItems.length}</span>{" "}
              {lang === "vi" ? "mục" : "item(s)"}
              {id ? (lang === "vi" ? " trong thư mục này" : " in this folder") : ""}
            </span>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <label htmlFor="sort-field" className="hidden text-ink-3 sm:inline">
              {lang === "vi" ? "Sắp xếp" : "Sort by"}
            </label>
            <select
              id="sort-field"
              value={sortField}
              onChange={(e) => setSortField(e.target.value as SortField)}
              className="field w-auto cursor-pointer py-1.5"
            >
              <option value="name">{t("files.sortName")}</option>
              <option value="date">{t("files.sortDate")}</option>
              <option value="size">{t("files.sortSize")}</option>
            </select>
            <button
              onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
              className="icon-btn h-[34px] w-[34px] border border-line-strong bg-surface"
              title={
                sortOrder === "asc"
                  ? lang === "vi"
                    ? "Tăng dần"
                    : "Ascending"
                  : lang === "vi"
                    ? "Giảm dần"
                    : "Descending"
              }
              aria-label={
                sortOrder === "asc"
                  ? lang === "vi"
                    ? "Tăng dần"
                    : "Ascending"
                  : lang === "vi"
                    ? "Giảm dần"
                    : "Descending"
              }
            >
              <Icon name={sortOrder === "asc" ? "arrowUp" : "arrowDown"} />
            </button>
            <span className="ml-auto sm:ml-0">{viewToggle}</span>
          </div>
        </div>
      )}

      <StatusLine
        loading={isLoading && (lang === "vi" ? "Đang tải dữ liệu..." : "Loading data...")}
        error={error}
      />

      {/* Vùng nội dung: bấm vào chỗ trống để bỏ chọn, kéo trên chỗ trống để quét chọn */}
      <div
        ref={areaRef}
        onMouseDown={handleAreaMouseDown}
        className="min-h-[55vh] pb-16"
        role="listbox"
        aria-multiselectable="true"
        aria-label={lang === "vi" ? "Các mục trong thư mục" : "Items in folder"}
      >
        {listData && sortedItems.length === 0 && keyword && (
          <EmptyState
            icon="search"
            title={
              lang === "vi"
                ? `Không có mục nào khớp "${query.trim()}"`
                : `No items matching "${query.trim()}"`
            }
          />
        )}
        {listData && sortedItems.length === 0 && !keyword && (
          <EmptyState
            icon="folder"
            title={t("files.emptyFolderTitle")}
            hint={t("files.emptyFolderDesc")}
          />
        )}

        {/* 1. DẠNG DANH SÁCH */}
        {listData && sortedItems.length > 0 && viewMode === "list" && (
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-4 py-3">{t("common.name")}</th>
                  <th className="hidden px-4 py-3 sm:table-cell">{t("common.size")}</th>
                  <th className="hidden px-4 py-3 sm:table-cell">{t("common.lastModified")}</th>
                  <th className="w-12 px-2 py-3" aria-label={t("common.actions")} />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sortedItems.map((node) => (
                  <tr
                    key={node.id}
                    {...itemProps(node)}
                    className={`cursor-default transition select-none ${dimmed(node)} ${
                      dropTarget === node.id
                        ? "bg-ink/15 outline outline-2 -outline-offset-2 outline-ink"
                        : selected.has(node.id)
                          ? "bg-muted outline outline-1 -outline-offset-1 outline-ink"
                          : "hover:bg-muted/50"
                    }`}
                  >
                    <td className="w-full max-w-0 px-4 py-2 sm:w-auto sm:max-w-none">
                      <div className="flex max-w-md min-w-0 items-center gap-3 text-ink">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden ${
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
                        <span className="min-w-0">
                          <span
                            className={`block truncate ${node.type === "folder" ? "font-medium" : ""}`}
                            title={node.name}
                          >
                            {node.name}
                          </span>
                          {/* Điện thoại không có cột dung lượng, ngày sửa: hiện dưới tên */}
                          <span className="block text-xs text-ink-3 tabular-nums sm:hidden">
                            {node.sizeBytes !== undefined
                              ? `${formatBytes(node.sizeBytes)} · `
                              : ""}
                            {formatDate(node.updatedAt)}
                          </span>
                        </span>
                        <VisibilityIcon node={node} />
                      </div>
                    </td>
                    <td className="hidden px-4 py-2 whitespace-nowrap text-ink-2 tabular-nums sm:table-cell">
                      {node.sizeBytes !== undefined ? formatBytes(node.sizeBytes) : "—"}
                    </td>
                    <td className="hidden px-4 py-2 whitespace-nowrap text-ink-2 tabular-nums sm:table-cell">
                      {formatDate(node.updatedAt)}
                    </td>
                    <td className="px-2 py-2 text-right">{moreButton(node)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 2. DẠNG LƯỚI: thư mục dạng thẻ gọn, tệp dạng thẻ lớn có ảnh xem trước */}
        {listData && sortedItems.length > 0 && viewMode === "grid" && (
          <div className="space-y-6">
            {folders.length > 0 && (
              <section>
                <h2 className="mb-2.5 text-sm font-medium text-ink-2">
                  {lang === "vi" ? "Thư mục" : "Folders"}
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {folders.map((node) => (
                    <div
                      key={node.id}
                      {...itemProps(node)}
                      className={`group flex cursor-default items-center gap-3 border px-3 py-2.5 transition select-none ${itemState(node)} ${dimmed(node)}`}
                    >
                      <Icon name="folder" size={18} className="text-ink" />
                      <span
                        className="min-w-0 flex-1 truncate text-sm font-medium text-ink"
                        title={node.name}
                      >
                        {node.name}
                      </span>
                      {moreButton(node, "h-7 w-7")}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {files.length > 0 && (
              <section>
                <h2 className="mb-2.5 text-sm font-medium text-ink-2">
                  {lang === "vi" ? "Tệp" : "Files"}
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {files.map((node) => (
                    <div
                      key={node.id}
                      {...itemProps(node)}
                      className={`group flex cursor-default flex-col border transition select-none ${itemState(node)} ${dimmed(node)}`}
                    >
                      <div className="flex items-center gap-2 px-2.5 py-2">
                        <FileTypeIcon node={node} size={15} />
                        <p
                          className="min-w-0 flex-1 truncate text-sm font-medium text-ink"
                          title={node.name}
                        >
                          {node.name}
                        </p>
                        {moreButton(node, "h-7 w-7")}
                      </div>
                      <div className="pointer-events-none mx-2.5 flex aspect-[4/3] items-center justify-center overflow-hidden border border-line bg-muted/60 text-ink-3">
                        <Thumbnail
                          node={node}
                          iconSize={44}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px] text-ink-3">
                        <VisibilityIcon node={node} size={13} />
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
      </div>

      {/* Khung quét chọn */}
      {marquee && (
        <div
          className="pointer-events-none fixed z-40 border border-ink bg-ink/10"
          style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
        />
      )}

      {/* Lớp báo thả tệp từ máy để tải lên */}
      {fileDragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-10">
          <div className="flex items-center gap-2 border border-ink bg-ink px-5 py-3 text-sm font-medium text-inverse shadow-2xl">
            <Icon name="upload" />{" "}
            {lang === "vi" ? "Thả tệp để tải lên " : "Drop files to upload to "}
            {id
              ? `"${detailData?.name ?? (lang === "vi" ? "thư mục này" : "this folder")}"`
              : t("nav.myDrive")}
          </div>
        </div>
      )}

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems(menu.node)}
          onClose={() => setMenu(null)}
        />
      )}

      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        parentId={id ?? null}
        onUploadSuccess={refresh}
        initialFiles={droppedFiles}
        onInitialFilesTaken={() => setDroppedFiles(null)}
      />

      <ShareModal node={shareNode} isOpen={Boolean(shareNode)} onClose={() => setShareNode(null)} />

      <PreviewModal
        node={previewNode}
        siblings={files}
        onNavigate={(n) => {
          setPreviewNode(n);
          setSelected(new Set([n.id]));
          anchorRef.current = n.id;
        }}
        onDownload={(n) => handleDownload([n])}
        onClose={() => setPreviewNode(null)}
      />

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

      {infoNode && <InfoModal node={infoNode} onClose={() => setInfoNode(null)} />}

      {dialog.element}
    </div>
  );
}
