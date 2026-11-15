// Trang đầu của Developer Console: các dự án của người dùng, tạo dự án, và khoá cũ (tạo trước khi có dự án).
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MAX_PROJECTS, type Project } from "@clouddrive/contracts";
import { Icon } from "@web/components/Icon";
import { Modal, PageHeader, StatusLine } from "@web/components/ui";
import { formatBytes, formatDate } from "@web/lib/format";
import { useI18n } from "@web/lib/i18n";
import { api, unwrap } from "../api";
import { KeysTable, keysQuery } from "./KeysPanel";

export const projectsQuery = {
  queryKey: ["projects"],
  queryFn: () => unwrap(api.GET("/developer/projects")),
};

export function StorageBar({ project }: { project: Pick<Project, "usedBytes" | "quotaBytes"> }) {
  const percent = Math.min(100, Math.round((project.usedBytes / project.quotaBytes) * 100));
  return (
    <div>
      <div className="h-1.5 overflow-hidden bg-muted">
        <div className="h-full bg-ink" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-ink-3 tabular-nums">
        {formatBytes(project.usedBytes)} / {formatBytes(project.quotaBytes)}
      </p>
    </div>
  );
}

export function ProjectsPage({ onToast }: { onToast: (message: string) => void }) {
  const { lang } = useI18n();
  const vi = lang === "vi";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const projects = useQuery(projectsQuery);
  const allKeys = useQuery(keysQuery());
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  const create = useMutation({
    mutationFn: (projectName: string) =>
      unwrap(api.POST("/developer/projects", { body: { name: projectName } })),
    onSuccess: (project) => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      setOpen(false);
      setName("");
      navigate(`/console/${project.id}?tab=keys`);
    },
    onError: (err: Error) => onToast(err.message),
  });

  const items = projects.data?.items ?? [];
  const legacyKeys = (allKeys.data?.items ?? []).filter((k) => !k.projectId && !k.revokedAt);

  return (
    <div>
      <PageHeader
        title={vi ? "Dự án" : "Projects"}
        description={
          vi
            ? "Mỗi dự án là một kho tệp riêng cho ứng dụng của bạn: hạn mức, khoá API, thống kê riêng, không lẫn với Drive cá nhân."
            : "Each project is a separate file store for your app, with its own quota, API keys and usage, kept apart from your personal Drive."
        }
        actions={
          <button
            type="button"
            className="btn btn-primary"
            disabled={items.length >= MAX_PROJECTS}
            onClick={() => setOpen(true)}
          >
            <Icon name="plus" /> {vi ? "Tạo dự án" : "New project"}
          </button>
        }
      />

      {projects.isLoading ? (
        <StatusLine loading={vi ? "Đang tải dự án..." : "Loading projects..."} />
      ) : items.length === 0 ? (
        <div className="card px-6 py-12 text-center">
          <span className="mx-auto mb-4 flex h-11 w-11 items-center justify-center bg-ink text-inverse">
            <Icon name="harddrive" size={20} />
          </span>
          <h2 className="font-display text-xl font-extrabold text-ink">
            {vi ? "Tạo dự án đầu tiên" : "Create your first project"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">
            {vi
              ? "Ví dụ “Website bán hàng”. Sau đó tạo API key cho dự án và dùng SDK để tải ảnh sản phẩm lên kho của dự án."
              : "For example “Online store”. Then create an API key for it and use the SDK to upload product images into the project."}
          </p>
          <button type="button" className="btn btn-primary mt-6" onClick={() => setOpen(true)}>
            <Icon name="plus" /> {vi ? "Tạo dự án" : "New project"}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => (
            <Link
              key={p.id}
              to={`/console/${p.id}`}
              className="card flex flex-col gap-4 p-5 transition hover:border-line-strong"
            >
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-extrabold text-ink">{p.name}</p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-ink-3">{p.id}</p>
              </div>
              <StorageBar project={p} />
              <div className="flex items-center justify-between text-xs text-ink-3">
                <span className="flex items-center gap-1.5">
                  <Icon name="key" size={12} /> {p.activeKeys}{" "}
                  {vi ? "khoá đang hoạt động" : "active keys"}
                </span>
                <span>{formatDate(p.createdAt)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {legacyKeys.length > 0 && (
        <section className="card mt-8">
          <div className="border-b border-line px-5 py-4">
            <h3 className="section-title text-base">{vi ? "Khoá cũ" : "Legacy keys"}</h3>
            <p className="mt-1 text-xs text-ink-3">
              {vi
                ? "Các khoá này được tạo trước khi có dự án nên vẫn truy cập Drive cá nhân của bạn. Nên tạo khoá mới trong một dự án, chuyển ứng dụng sang khoá đó rồi thu hồi khoá cũ."
                : "These keys were created before projects existed and still access your personal Drive. Create a key in a project, switch your app to it, then revoke the old key."}
            </p>
          </div>
          <KeysTable keys={legacyKeys} onToast={onToast} />
        </section>
      )}

      {open && (
        <Modal
          title={vi ? "Tạo dự án" : "New project"}
          icon="harddrive"
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
                {vi ? "Huỷ" : "Cancel"}
              </button>
              <button
                type="submit"
                form="create-project-form"
                className="btn btn-primary"
                disabled={create.isPending}
              >
                {create.isPending ? (vi ? "Đang tạo..." : "Creating...") : vi ? "Tạo" : "Create"}
              </button>
            </>
          }
        >
          <form
            id="create-project-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) create.mutate(name.trim());
            }}
          >
            <label className="label" htmlFor="project-name">
              {vi ? "Tên dự án" : "Project name"}
            </label>
            <input
              id="project-name"
              className="field"
              required
              autoFocus
              maxLength={64}
              placeholder={vi ? "Ví dụ: Website bán hàng" : "e.g. Online store"}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <p className="mt-2 text-xs text-ink-3">
              {vi
                ? `Hạn mức 1 GB cho mỗi dự án, tối đa ${MAX_PROJECTS} dự án.`
                : `1 GB quota per project, up to ${MAX_PROJECTS} projects.`}
            </p>
          </form>
        </Modal>
      )}
    </div>
  );
}
