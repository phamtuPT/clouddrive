import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Node } from "@clouddrive/contracts";
import { api, unwrap } from "../../api/client";
import { Icon } from "../../components/Icon";
import { Modal, StatusLine } from "../../components/ui";
import { useI18n } from "../../lib/i18n";

/**
 * Chọn thư mục đích để di chuyển một hoặc nhiều mục (thay cho việc nhập ID thư mục).
 * Duyệt cây thư mục như Drive: bấm vào thư mục để đi vào, breadcrumb để quay ra.
 */
export function MoveModal({
  nodes,
  onClose,
  onMove,
}: {
  nodes: Node[];
  onClose: () => void;
  onMove: (targetFolderId: string | null) => void;
}) {
  const { t, lang } = useI18n();
  const [folderId, setFolderId] = useState<string | null>(nodes[0]?.parentId ?? null);
  const movingIds = new Set(nodes.map((n) => n.id));

  const { data, isLoading, error } = useQuery({
    queryKey: ["nodes", folderId ?? "root"],
    queryFn: () =>
      unwrap(api.GET("/nodes", { params: { query: { parentId: folderId ?? undefined } } })),
  });
  const { data: detail } = useQuery({
    queryKey: ["node-detail", folderId],
    queryFn: () => unwrap(api.GET("/nodes/{id}", { params: { path: { id: folderId! } } })),
    enabled: Boolean(folderId),
  });

  // Không cho chọn chính các thư mục đang được di chuyển (sẽ tạo vòng lặp)
  const folders = (data?.items ?? [])
    .filter((n) => n.type === "folder" && !movingIds.has(n.id))
    .sort((a, b) => a.name.localeCompare(b.name, lang, { sensitivity: "base" }));
  const alreadyHere = nodes.every((n) => (n.parentId ?? null) === folderId);
  const title =
    nodes.length === 1
      ? lang === "vi"
        ? `Di chuyển "${nodes[0]!.name}"`
        : `Move "${nodes[0]!.name}"`
      : lang === "vi"
        ? `Di chuyển ${nodes.length} mục`
        : `Move ${nodes.length} items`;

  return (
    <Modal
      title={title}
      icon="folderInput"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn btn-secondary">
            {t("common.cancel")}
          </button>
          <button
            type="button"
            disabled={alreadyHere}
            onClick={() => onMove(folderId)}
            className="btn btn-primary"
            title={
              alreadyHere
                ? lang === "vi"
                  ? "Các mục đã nằm trong thư mục này"
                  : "Items are already in this folder"
                : undefined
            }
          >
            {lang === "vi" ? "Di chuyển vào đây" : "Move here"}
          </button>
        </>
      }
    >
      <nav className="mb-3 flex flex-wrap items-center gap-1.5 text-sm">
        <button
          type="button"
          onClick={() => setFolderId(null)}
          className={`cursor-pointer hover:underline ${folderId ? "text-ink-3" : "font-semibold text-ink"}`}
        >
          {t("nav.myDrive")}
        </button>
        {folderId &&
          [
            ...(detail?.breadcrumb ?? []),
            ...(detail ? [{ id: detail.id, name: detail.name }] : []),
          ].map((crumb, index, all) => (
            <span key={crumb.id} className="flex items-center gap-1.5">
              <Icon name="chevronRight" size={13} className="text-ink-3" />
              <button
                type="button"
                onClick={() => setFolderId(crumb.id)}
                className={`max-w-40 cursor-pointer truncate hover:underline ${
                  index === all.length - 1 ? "font-semibold text-ink" : "text-ink-3"
                }`}
              >
                {crumb.name}
              </button>
            </span>
          ))}
      </nav>

      <StatusLine
        loading={isLoading && (lang === "vi" ? "Đang tải thư mục..." : "Loading folders...")}
        error={error}
      />
      <ul className="max-h-72 divide-y divide-line overflow-y-auto border border-line">
        {folders.map((folder) => (
          <li key={folder.id}>
            <button
              type="button"
              onClick={() => setFolderId(folder.id)}
              className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left text-sm text-ink hover:bg-muted"
            >
              <Icon name="folder" size={16} />
              <span className="flex-1 truncate">{folder.name}</span>
              <Icon name="chevronRight" size={14} className="text-ink-3" />
            </button>
          </li>
        ))}
        {data && folders.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-ink-3">
            {lang === "vi" ? "Không có thư mục con" : "No subfolders"}
          </li>
        )}
      </ul>
    </Modal>
  );
}
