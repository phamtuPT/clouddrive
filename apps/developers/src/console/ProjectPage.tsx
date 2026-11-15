// Một dự án: Tổng quan (dung lượng, lượt gọi, bắt đầu nhanh) · Tệp · Khoá API · Cài đặt.
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Project } from "@clouddrive/contracts";
import { Icon, type IconName } from "@web/components/Icon";
import { CodeWindow, StatCard, StatusLine, useDialog } from "@web/components/ui";
import { formatBytes } from "@web/lib/format";
import { useI18n } from "@web/lib/i18n";
import { api, unwrap } from "../api";
import { EXT_BASE } from "../config";
import { KeysPanel } from "./KeysPanel";
import { MediaLibrary } from "./MediaLibrary";
import { projectsQuery } from "./ProjectsPage";
import { UsageChart, usageQuery } from "./UsageChart";

type Tab = "overview" | "files" | "keys" | "settings";
const TABS: { id: Tab; icon: IconName; vi: string; en: string }[] = [
  { id: "overview", icon: "grid", vi: "Tổng quan", en: "Overview" },
  { id: "files", icon: "folder", vi: "Tệp", en: "Files" },
  { id: "keys", icon: "key", vi: "Khoá API", en: "API keys" },
  { id: "settings", icon: "settings", vi: "Cài đặt", en: "Settings" },
];

function Overview({ project, onTab }: { project: Project; onTab: (tab: Tab) => void }) {
  const { lang } = useI18n();
  const vi = lang === "vi";
  const usage = useQuery(usageQuery(project.id));
  const calls = usage.data?.items.reduce((sum, p) => sum + p.count, 0) ?? 0;
  const percent = Math.round((project.usedBytes / project.quotaBytes) * 100);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={vi ? "Dung lượng" : "Storage"}
          value={formatBytes(project.usedBytes)}
          sub={`${percent}% / ${formatBytes(project.quotaBytes)}`}
          icon="harddrive"
        />
        <StatCard
          label={vi ? "Khoá đang hoạt động" : "Active keys"}
          value={project.activeKeys}
          sub={vi ? "tối đa 5 khoá" : "max 5 keys"}
          icon="key"
        />
        <StatCard
          label={vi ? "Lượt gọi 30 ngày" : "Calls, 30 days"}
          value={calls.toLocaleString(vi ? "vi-VN" : "en-US")}
          sub={vi ? "mọi khoá của dự án" : "all project keys"}
          icon="code"
        />
        <StatCard
          label={vi ? "Giới hạn tốc độ" : "Rate limit"}
          value="10"
          sub={vi ? "yêu cầu / giây / khoá" : "req / sec / key"}
          icon="arrowUp"
        />
      </div>

      <UsageChart projectId={project.id} />

      <section className="grid gap-5 lg:grid-cols-[1fr_1.4fr] lg:items-start">
        <div className="card p-5">
          <h3 className="section-title text-base">{vi ? "Bắt đầu nhanh" : "Quick start"}</h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-ink-2">
            <li>
              <button type="button" className="text-ink underline" onClick={() => onTab("keys")}>
                {vi ? "Tạo khoá API" : "Create an API key"}
              </button>{" "}
              {vi ? "cho dự án và lưu lại." : "for this project and save it."}
            </li>
            <li>
              {vi ? "Cài SDK: " : "Install the SDK: "}
              <code className="font-mono text-xs">npm install clouddrive-sdk</code>
            </li>
            <li>
              {vi
                ? "Tải tệp lên bằng khoá đó: tệp vào kho của dự án và hiện ở tab "
                : "Upload with that key: files land in this project and show up under "}
              <button type="button" className="text-ink underline" onClick={() => onTab("files")}>
                {vi ? "Tệp" : "Files"}
              </button>
              .
            </li>
          </ol>
          <p className="mt-4 text-xs text-ink-3">
            {vi ? "Gốc API: " : "Base URL: "}
            <code className="font-mono">{EXT_BASE}</code>
          </p>
        </div>
        <CodeWindow
          tabs={[
            {
              label: "Node.js",
              code: `import fs from "node:fs/promises";
import { CloudDrive } from "clouddrive-sdk";

// ${vi ? "Khoá API của dự án" : "API key of this project"} "${project.name}"
const cd = new CloudDrive({ apiKey: process.env.CLOUDDRIVE_API_KEY });

const file = await cd.upload(await fs.openAsBlob("./banner.png"), {
  folder: "/products",
  visibility: "public",
});
console.log(file.url); // ${vi ? "link cố định qua CDN" : "permanent CDN link"}`,
            },
            {
              label: "cURL",
              code: `curl "${EXT_BASE}/nodes?limit=10" \\
  -H "x-api-key: $CLOUDDRIVE_API_KEY"`,
            },
          ]}
        />
      </section>
    </div>
  );
}

function Settings({ project, onToast }: { project: Project; onToast: (m: string) => void }) {
  const { lang } = useI18n();
  const vi = lang === "vi";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const [name, setName] = useState(project.name);

  const rename = useMutation({
    mutationFn: (newName: string) =>
      unwrap(
        api.PATCH("/developer/projects/{id}", {
          params: { path: { id: project.id } },
          body: { name: newName },
        }),
      ),
    onSuccess: () => {
      onToast(vi ? "Đã đổi tên dự án" : "Project renamed");
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => onToast(err.message),
  });

  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/developer/projects/{id}", { params: { path: { id: project.id } } })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["developer-keys"] });
      navigate("/console");
    },
    onError: (err: Error) => onToast(err.message),
  });

  return (
    <div className="space-y-6">
      {dialog.element}
      <section className="card p-5">
        <h3 className="section-title text-base">{vi ? "Thông tin dự án" : "Project details"}</h3>
        <form
          className="mt-4 flex max-w-lg flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && name.trim() !== project.name) rename.mutate(name.trim());
          }}
        >
          <div className="min-w-0 flex-1">
            <label className="label" htmlFor="rename-project">
              {vi ? "Tên dự án" : "Project name"}
            </label>
            <input
              id="rename-project"
              className="field"
              maxLength={64}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-secondary" disabled={rename.isPending}>
            {vi ? "Lưu" : "Save"}
          </button>
        </form>
        <p className="mt-4 text-xs text-ink-3">
          {vi ? "Mã dự án: " : "Project ID: "}
          <code className="font-mono">{project.id}</code>
        </p>
      </section>

      <section className="card border-ink p-5">
        <h3 className="section-title text-base">{vi ? "Xoá dự án" : "Delete project"}</h3>
        <p className="mt-2 max-w-2xl text-sm text-ink-2">
          {vi
            ? "Chỉ xoá được dự án đã trống (không còn tệp, kể cả trong thùng rác) để không xoá nhầm dữ liệu của ứng dụng đang chạy. Mọi khoá API của dự án sẽ bị thu hồi."
            : "Only empty projects (no files, including trash) can be deleted, so a running app never loses data by mistake. All API keys of the project are revoked."}
        </p>
        <button
          type="button"
          className="btn btn-danger mt-4"
          disabled={remove.isPending}
          onClick={async () => {
            const ok = await dialog.confirm({
              title: vi ? `Xoá dự án "${project.name}"?` : `Delete project "${project.name}"?`,
              icon: "trash",
              message: vi
                ? "Ứng dụng đang dùng khoá của dự án sẽ bị chặn ngay. Không thể hoàn tác."
                : "Apps using this project's keys are blocked immediately. This cannot be undone.",
              confirmLabel: vi ? "Xoá dự án" : "Delete project",
              danger: true,
            });
            if (ok) remove.mutate();
          }}
        >
          <Icon name="trash" /> {vi ? "Xoá dự án" : "Delete project"}
        </button>
      </section>
    </div>
  );
}

export function ProjectPage({ onToast }: { onToast: (message: string) => void }) {
  const { lang } = useI18n();
  const vi = lang === "vi";
  const { projectId = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const tab = (TABS.find((t) => t.id === search.get("tab"))?.id ?? "overview") as Tab;
  const setTab = (next: Tab) => setSearch(next === "overview" ? {} : { tab: next });
  const projects = useQuery(projectsQuery);
  const project = projects.data?.items.find((p) => p.id === projectId);

  if (projects.isLoading)
    return <StatusLine loading={vi ? "Đang tải dự án..." : "Loading project..."} />;
  if (!project)
    return (
      <div className="card px-6 py-12 text-center text-sm text-ink-2">
        <p>{vi ? "Không tìm thấy dự án." : "Project not found."}</p>
        <Link to="/console" className="btn btn-secondary mt-4">
          <Icon name="arrowLeft" /> {vi ? "Về danh sách dự án" : "Back to projects"}
        </Link>
      </div>
    );

  return (
    <div>
      <Link
        to="/console"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink"
      >
        <Icon name="arrowLeft" size={14} /> {vi ? "Dự án" : "Projects"}
      </Link>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate font-display text-3xl font-extrabold tracking-tight text-ink">
            {project.name}
          </h1>
          <p className="mt-1 font-mono text-xs text-ink-3">{project.id}</p>
        </div>
      </div>
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-2.5 text-sm whitespace-nowrap transition sm:px-4 ${
              tab === t.id
                ? "bg-muted font-semibold text-ink shadow-[inset_0_-2px_0_var(--ink)]"
                : "text-ink-3 hover:bg-muted/50 hover:text-ink"
            }`}
          >
            {/* Điện thoại: bỏ icon để 4 tab vừa một dòng */}
            <span className="hidden sm:inline-flex">
              <Icon name={t.icon} size={14} />
            </span>
            {vi ? t.vi : t.en}
          </button>
        ))}
      </nav>
      {tab === "overview" && <Overview project={project} onTab={setTab} />}
      {tab === "files" && <MediaLibrary projectId={project.id} onToast={onToast} />}
      {tab === "keys" && <KeysPanel projectId={project.id} onToast={onToast} />}
      {tab === "settings" && <Settings key={project.id} project={project} onToast={onToast} />}
    </div>
  );
}
