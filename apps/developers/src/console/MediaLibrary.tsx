// Thư viện tệp của một dự án (kiểu Media Library của Cloudinary): duyệt thư mục, tải lên, lấy link, đổi chế
// độ, xoá, thùng rác. Gọi API kênh web kèm header X-CloudDrive-Project nên chỉ thấy kho của dự án — đúng những
// tệp mà ứng dụng tải lên bằng khoá API của dự án, không lẫn với Drive cá nhân.
import { useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MAX_FILE_SIZE, type Node } from "@clouddrive/contracts";
import { uploadFile, type UploadTransport, type UploadVisibility } from "clouddrive-sdk/upload";
import { FileTypeArt } from "@web/components/FileTypeArt";
import { Icon } from "@web/components/Icon";
import { StatusLine, useDialog } from "@web/components/ui";
import { PreviewModal } from "@web/features/files/PreviewModal";
import { formatBytes, formatDate } from "@web/lib/format";
import { useI18n } from "@web/lib/i18n";
import { projectApi, unwrap } from "../api";

type Crumb = { id: string | null; name: string };
type UploadRow = { id: string; name: string; percent: number; error?: string; done?: boolean };

const UPLOAD_PARALLEL = 3;

function transportFor(projectId: string): UploadTransport<Node> {
  const api = projectApi(projectId);
  return {
    createUploadUrl: (req) => unwrap(api.POST("/files/upload-url", { body: req })),
    signParts: (fileId, partNumbers) =>
      unwrap(
        api.POST("/files/{id}/parts", { params: { path: { id: fileId } }, body: { partNumbers } }),
      ),
    complete: (fileId) =>
      unwrap(api.POST("/files/{id}/complete", { params: { path: { id: fileId } } })),
    abort: async (fileId) => {
      await unwrap(api.DELETE("/files/{id}/upload", { params: { path: { id: fileId } } }));
    },
  };
}

/** Ảnh thu nhỏ; chưa có hoặc tải lỗi (URL hết hạn) thì hiện icon theo loại tệp */
function Thumb({ node }: { node: Node }) {
  const [failed, setFailed] = useState(false);
  if (node.type === "folder") return <Icon name="folder" size={36} />;
  if (!node.thumbnailUrl || failed) return <FileTypeArt node={node} />;
  return (
    <img
      src={node.thumbnailUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
    />
  );
}

export function MediaLibrary({
  projectId,
  onToast,
}: {
  projectId: string;
  onToast: (message: string) => void;
}) {
  const { lang } = useI18n();
  const vi = lang === "vi";
  const api = projectApi(projectId);
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const input = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState<Crumb[]>([{ id: null, name: vi ? "Gốc" : "Root" }]);
  const [view, setView] = useState<"files" | "trash">("files");
  const [visibility, setVisibility] = useState<UploadVisibility>("public");
  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const [preview, setPreview] = useState<Node | null>(null);
  const parentId = path[path.length - 1]!.id;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["project-files", projectId] });
    void queryClient.invalidateQueries({ queryKey: ["projects"] });
  };

  const usage = useQuery({
    queryKey: ["project-files", projectId, "usage"],
    queryFn: () => unwrap(api.GET("/me/usage")),
  });

  const list = useInfiniteQuery({
    queryKey: ["project-files", projectId, "list", parentId],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/nodes", {
          params: {
            query: {
              ...(parentId ? { parentId } : {}),
              limit: 100,
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled: view === "files",
    // Ảnh vừa tải lên chờ worker tạo thumbnail, tệp đang đổi chế độ: tự làm mới
    refetchInterval: (q) =>
      q.state.data?.pages.some((p) => p.items.some((n) => n.moving || n.status === "pending"))
        ? 3000
        : false,
  });

  const trash = useQuery({
    queryKey: ["project-files", projectId, "trash"],
    queryFn: () => unwrap(api.GET("/trash")),
    enabled: view === "trash",
  });

  const fail = (err: Error) => onToast(err.message);

  const removeForever = useMutation({
    mutationFn: async (node: Node) => {
      // Thư viện của dự án xoá hẳn như Cloudinary: vào thùng rác rồi xoá vĩnh viễn ngay
      await unwrap(api.DELETE("/nodes/{id}", { params: { path: { id: node.id } } }));
      await unwrap(api.DELETE("/trash/{id}", { params: { path: { id: node.id } } }));
    },
    onSuccess: () => {
      onToast(vi ? "Đã xoá" : "Deleted");
      refresh();
    },
    onError: fail,
  });

  const toggleVisibility = useMutation({
    mutationFn: (node: Node) =>
      unwrap(
        api.PATCH("/files/{id}/visibility", {
          params: { path: { id: node.id } },
          body: { visibility: node.visibility === "public" ? "private" : "public" },
        }),
      ),
    onSuccess: () => {
      onToast(
        vi ? "Đang đổi chế độ, vài giây nữa sẽ xong" : "Changing visibility, done in a few seconds",
      );
      refresh();
    },
    onError: fail,
  });

  const restore = useMutation({
    mutationFn: (id: string) =>
      unwrap(api.POST("/trash/{id}/restore", { params: { path: { id } } })),
    onSuccess: refresh,
    onError: fail,
  });

  const purge = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await unwrap(api.DELETE("/trash/{id}", { params: { path: { id } } }));
    },
    onSuccess: () => {
      onToast(vi ? "Đã xoá vĩnh viễn" : "Permanently deleted");
      refresh();
    },
    onError: fail,
  });

  const newFolder = async () => {
    const name = await dialog.prompt({
      title: vi ? "Thư mục mới" : "New folder",
      label: vi ? "Tên thư mục" : "Folder name",
      icon: "folderPlus",
      validate: (v) =>
        /[\\/]/.test(v)
          ? vi
            ? "Tên không được chứa / hoặc \\"
            : "Name cannot contain / or \\"
          : null,
    });
    if (!name?.trim()) return;
    try {
      await unwrap(api.POST("/folders", { body: { name: name.trim(), parentId } }));
      refresh();
    } catch (err) {
      fail(err as Error);
    }
  };

  const upload = async (files: File[]) => {
    const transport = transportFor(projectId);
    const rows = files.map((f) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: f.name,
      percent: 0,
    }));
    setUploads((prev) => [...rows, ...prev]);
    const patch = (id: string, change: Partial<UploadRow>) =>
      setUploads((prev) => prev.map((r) => (r.id === id ? { ...r, ...change } : r)));

    let next = 0;
    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        const file = files[i]!;
        const row = rows[i]!;
        if (file.size > MAX_FILE_SIZE) {
          patch(row.id, { error: vi ? "Quá 1 GB" : "Over 1 GB" });
          continue;
        }
        try {
          await uploadFile(file, transport, {
            parentId,
            visibility,
            name: file.name,
            onProgress: (p) => patch(row.id, { percent: p.percent }),
          });
          patch(row.id, { percent: 100, done: true });
        } catch (err) {
          patch(row.id, { error: (err as Error).message });
        }
        refresh();
      }
    };
    await Promise.all(Array.from({ length: Math.min(UPLOAD_PARALLEL, files.length) }, worker));
  };

  const copyLink = (node: Node) => {
    if (!node.publicUrl) return;
    void navigator.clipboard.writeText(node.publicUrl);
    onToast(vi ? "Đã sao chép link" : "Link copied");
  };

  /** Link xem trực tiếp trong kho dự án: công khai dùng link R2, riêng tư xin URL 5 phút không ép tải về */
  const viewUrl = async (node: Node) =>
    node.publicUrl ??
    (
      await unwrap(
        api.GET("/files/{id}/download-url", {
          params: { path: { id: node.id }, query: { inline: true } },
        }),
      )
    ).url;

  const download = async (node: Node) => {
    try {
      const { url } = await unwrap(
        api.GET("/files/{id}/download-url", { params: { path: { id: node.id } } }),
      );
      window.open(url, "_blank", "noopener");
    } catch (err) {
      fail(err as Error);
    }
  };

  const confirmDelete = async (node: Node) => {
    const ok = await dialog.confirm({
      title: vi ? `Xoá "${node.name}"?` : `Delete "${node.name}"?`,
      icon: "trash",
      message: vi
        ? `${node.type === "folder" ? "Thư mục và mọi tệp bên trong" : "Tệp"} sẽ bị xoá vĩnh viễn; link công khai và link chia sẻ ngừng hoạt động.`
        : `${node.type === "folder" ? "The folder and everything inside" : "The file"} will be permanently deleted; public and share links stop working.`,
      confirmLabel: vi ? "Xoá vĩnh viễn" : "Delete permanently",
      danger: true,
    });
    if (ok) removeForever.mutate(node);
  };

  const nodes = list.data?.pages.flatMap((p) => p.items) ?? [];
  const trashItems = trash.data?.items ?? [];
  const used = usage.data;

  return (
    <section className="card">
      {dialog.element}
      <PreviewModal
        node={preview}
        siblings={nodes.filter((n) => n.type === "file")}
        onNavigate={setPreview}
        onDownload={(n) => void download(n)}
        onClose={() => setPreview(null)}
        getUrl={viewUrl}
      />
      {/* Thanh công cụ */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-1 text-sm">
          {(["files", "trash"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`btn btn-sm ${view === v ? "btn-primary" : "btn-ghost"}`}
            >
              <Icon name={v === "files" ? "folder" : "trash"} size={14} />
              {v === "files" ? (vi ? "Tệp" : "Files") : vi ? "Thùng rác" : "Trash"}
            </button>
          ))}
        </div>
        {view === "files" && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as UploadVisibility)}
              className="field w-auto py-1.5 text-sm"
              aria-label={vi ? "Ai được xem tệp tải lên" : "Who can see uploaded files"}
            >
              <option value="public">
                {vi ? "Công khai: link cố định" : "Public: permanent link"}
              </option>
              <option value="private">
                {vi ? "Riêng tư: link có hạn" : "Private: expiring links"}
              </option>
            </select>
            <button
              type="button"
              onClick={() => void newFolder()}
              className="btn btn-secondary btn-sm"
            >
              <Icon name="folderPlus" size={14} /> {vi ? "Thư mục" : "Folder"}
            </button>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="btn btn-primary btn-sm"
            >
              <Icon name="upload" size={14} /> {vi ? "Tải lên" : "Upload"}
            </button>
            <input
              ref={input}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) void upload(files);
              }}
            />
          </div>
        )}
      </div>

      {/* Dung lượng kho của dự án */}
      {used && (
        <div className="flex items-center gap-3 border-b border-line px-5 py-2.5 text-xs text-ink-3">
          <span className="whitespace-nowrap">
            {formatBytes(used.usedBytes)} / {formatBytes(used.quotaBytes)}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden bg-muted">
            <div className="h-full bg-ink" style={{ width: `${Math.min(100, used.percent)}%` }} />
          </div>
          <span className="tabular-nums">{used.percent}%</span>
        </div>
      )}

      {/* Tiến độ tải lên */}
      {uploads.length > 0 && (
        <ul className="divide-y divide-line border-b border-line">
          {uploads.slice(0, 6).map((u) => (
            <li key={u.id} className="flex items-center gap-3 px-5 py-2 text-xs">
              <Icon
                name={u.error ? "alert" : u.done ? "check" : "loader"}
                size={13}
                className="text-ink-2"
              />
              <span className="min-w-0 flex-1 truncate text-ink">{u.name}</span>
              <span className="text-ink-3">{u.error ?? `${u.percent}%`}</span>
            </li>
          ))}
          {uploads.every((u) => u.done || u.error) && (
            <li className="px-5 py-1.5 text-right">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setUploads([])}>
                {vi ? "Ẩn" : "Hide"}
              </button>
            </li>
          )}
        </ul>
      )}

      {view === "files" ? (
        <div className="p-5">
          {/* Đường dẫn thư mục */}
          <nav className="mb-4 flex flex-wrap items-center gap-1 text-sm text-ink-2">
            {path.map((c, i) => (
              <span key={c.id ?? "root"} className="flex items-center gap-1">
                {i > 0 && <Icon name="chevronRight" size={12} className="text-ink-3" />}
                <button
                  type="button"
                  disabled={i === path.length - 1}
                  onClick={() => setPath(path.slice(0, i + 1))}
                  className={
                    i === path.length - 1
                      ? "font-medium text-ink"
                      : "hover:text-ink hover:underline"
                  }
                >
                  {c.name}
                </button>
              </span>
            ))}
          </nav>

          {list.isLoading ? (
            <StatusLine loading={vi ? "Đang tải tệp..." : "Loading files..."} />
          ) : nodes.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-3">
              <p>{vi ? "Chưa có tệp nào." : "No files yet."}</p>
              <p className="mt-1">
                {vi
                  ? "Tệp mà ứng dụng tải lên bằng khoá API của dự án sẽ hiện ở đây."
                  : "Files your app uploads with this project's API keys show up here."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {nodes.map((node) => (
                <div key={node.id} className="group flex flex-col border border-line bg-surface">
                  <button
                    type="button"
                    onClick={() =>
                      node.type === "folder"
                        ? setPath([...path, { id: node.id, name: node.name }])
                        : setPreview(node)
                    }
                    className="flex aspect-[4/3] cursor-pointer items-center justify-center overflow-hidden border-b border-line bg-muted/60 text-ink-3"
                    title={
                      node.type === "folder"
                        ? vi
                          ? "Mở thư mục"
                          : "Open folder"
                        : vi
                          ? `Xem trước ${node.name}`
                          : `Preview ${node.name}`
                    }
                  >
                    <Thumb node={node} />
                  </button>
                  <div className="min-w-0 px-2.5 pt-2">
                    <p className="truncate text-sm font-medium text-ink" title={node.name}>
                      {node.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-3">
                      {node.type === "file" && (
                        <Icon
                          name={
                            node.moving ? "loader" : node.visibility === "public" ? "globe" : "lock"
                          }
                          size={11}
                        />
                      )}
                      {node.sizeBytes !== undefined ? `${formatBytes(node.sizeBytes)} · ` : ""}
                      {formatDate(node.updatedAt)}
                    </p>
                  </div>
                  <div className="mt-auto flex items-center justify-end gap-0.5 px-1.5 py-1.5">
                    {node.type === "file" && node.publicUrl && (
                      <button
                        type="button"
                        className="icon-btn"
                        title={vi ? "Sao chép link" : "Copy link"}
                        onClick={() => copyLink(node)}
                      >
                        <Icon name="link" size={14} />
                      </button>
                    )}
                    {node.type === "file" && (
                      <>
                        <button
                          type="button"
                          className="icon-btn"
                          title={vi ? "Tải xuống" : "Download"}
                          onClick={() => void download(node)}
                        >
                          <Icon name="download" size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={node.moving || toggleVisibility.isPending}
                          title={
                            node.visibility === "public"
                              ? vi
                                ? "Chuyển sang riêng tư"
                                : "Make private"
                              : vi
                                ? "Chuyển sang công khai"
                                : "Make public"
                          }
                          onClick={() => toggleVisibility.mutate(node)}
                        >
                          <Icon name={node.visibility === "public" ? "lock" : "globe"} size={14} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={removeForever.isPending}
                      title={vi ? "Xoá vĩnh viễn" : "Delete permanently"}
                      onClick={() => void confirmDelete(node)}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {list.hasNextPage && (
            <div className="mt-4 text-center">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void list.fetchNextPage()}
              >
                {vi ? "Tải thêm" : "Load more"}
              </button>
            </div>
          )}
        </div>
      ) : trash.isLoading ? (
        <StatusLine loading={vi ? "Đang tải thùng rác..." : "Loading trash..."} />
      ) : trashItems.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-ink-3">
          {vi
            ? "Thùng rác trống. Tệp ứng dụng xoá bằng SDK (cd.delete) nằm ở đây 30 ngày trước khi bị xoá hẳn."
            : "Trash is empty. Files your app deletes via the SDK (cd.delete) stay here for 30 days."}
        </p>
      ) : (
        <div>
          <div className="flex justify-end px-5 pt-4">
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={purge.isPending}
              onClick={async () => {
                const ok = await dialog.confirm({
                  title: vi ? "Dọn sạch thùng rác?" : "Empty trash?",
                  icon: "trash",
                  message: vi
                    ? `${trashItems.length} mục sẽ bị xoá vĩnh viễn.`
                    : `${trashItems.length} item(s) will be permanently deleted.`,
                  confirmLabel: vi ? "Dọn sạch" : "Empty trash",
                  danger: true,
                });
                if (ok) purge.mutate(trashItems.map((t) => t.id));
              }}
            >
              <Icon name="trash" size={14} /> {vi ? "Dọn sạch thùng rác" : "Empty trash"}
            </button>
          </div>
          <ul className="divide-y divide-line">
            {trashItems.map((item) => (
              <li key={item.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <Icon
                  name={item.type === "folder" ? "folder" : "file"}
                  size={15}
                  className="text-ink-3"
                />
                <span className="min-w-0 flex-1 truncate text-ink">{item.name}</span>
                <span className="hidden text-xs text-ink-3 sm:inline">
                  {vi ? "Xoá hẳn vào" : "Purged on"} {formatDate(item.purgeAfter)}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  title={vi ? "Khôi phục" : "Restore"}
                  onClick={() => restore.mutate(item.id)}
                >
                  <Icon name="restore" size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title={vi ? "Xoá vĩnh viễn" : "Delete permanently"}
                  onClick={() => purge.mutate([item.id])}
                >
                  <Icon name="trash" size={15} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
