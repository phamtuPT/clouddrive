import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Node } from "@clouddrive/contracts";
import { api, unwrap } from "../../api/client";
import { Icon, nodeIcon } from "../../components/Icon";
import { Modal } from "../../components/ui";
import { formatBytes, formatDate } from "../../lib/format";
import { useI18n } from "../../lib/i18n";

/** "Thông tin về tệp": loại, dung lượng, chế độ, vị trí, ngày tạo/sửa. */
export function InfoModal({ node, onClose }: { node: Node; onClose: () => void }) {
  const { t, lang } = useI18n();
  const { data: detail } = useQuery({
    queryKey: ["node-detail", node.id],
    queryFn: () => unwrap(api.GET("/nodes/{id}", { params: { path: { id: node.id } } })),
  });
  const location = [t("nav.myDrive"), ...(detail?.breadcrumb ?? []).map((c) => c.name)].join(
    " / ",
  );

  const rows: [string, ReactNode][] = [
    [
      t("common.type"),
      node.type === "folder"
        ? lang === "vi"
          ? "Thư mục"
          : "Folder"
        : (node.mimeType ?? (lang === "vi" ? "Tệp" : "File")),
    ],
    ...(node.type === "file"
      ? ([
          [t("common.size"), node.sizeBytes !== undefined ? formatBytes(node.sizeBytes) : "—"],
          [
            lang === "vi" ? "Chế độ" : "Storage mode",
            node.moving
              ? lang === "vi"
                ? "Đang chuyển kho…"
                : "Moving storage…"
              : node.visibility === "public"
                ? t("upload.publicR2")
                : t("upload.privateS3"),
          ],
        ] as [string, ReactNode][])
      : []),
    [lang === "vi" ? "Vị trí" : "Location", detail ? location : "…"],
    [lang === "vi" ? "Ngày tạo" : "Created at", formatDate(node.createdAt)],
    [t("common.lastModified"), formatDate(node.updatedAt)],
    ...(node.publicUrl
      ? ([
          [
            lang === "vi" ? "Link công khai" : "Public link",
            <a
              key="url"
              href={node.publicUrl}
              target="_blank"
              rel="noreferrer"
              className="break-all underline"
            >
              {node.publicUrl}
            </a>,
          ],
        ] as [string, ReactNode][])
      : []),
  ];

  return (
    <Modal title={node.name} icon={nodeIcon(node)} onClose={onClose}>
      {node.thumbnailUrl && (
        <img
          src={node.thumbnailUrl}
          alt=""
          className="mb-4 max-h-48 w-full border border-line bg-muted object-contain"
        />
      )}
      <dl className="divide-y divide-line text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5">
            <dt className="text-ink-3">{label}</dt>
            <dd className="min-w-0 text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 flex items-center gap-2 font-mono text-[11px] text-ink-3">
        <Icon name="info" size={12} /> ID: {node.id}
      </p>
    </Modal>
  );
}
