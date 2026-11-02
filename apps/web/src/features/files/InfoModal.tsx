import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Node } from "@clouddrive/contracts";
import { api, unwrap } from "../../api/client";
import { Icon, nodeIcon } from "../../components/Icon";
import { Modal } from "../../components/ui";
import { formatBytes, formatDate } from "../../lib/format";

/** "Thông tin về tệp": loại, dung lượng, chế độ, vị trí, ngày tạo/sửa. */
export function InfoModal({ node, onClose }: { node: Node; onClose: () => void }) {
  const { data: detail } = useQuery({
    queryKey: ["node-detail", node.id],
    queryFn: () => unwrap(api.GET("/nodes/{id}", { params: { path: { id: node.id } } })),
  });
  const location = ["Drive của tôi", ...(detail?.breadcrumb ?? []).map((c) => c.name)].join(" / ");

  const rows: [string, ReactNode][] = [
    ["Loại", node.type === "folder" ? "Thư mục" : (node.mimeType ?? "Tệp")],
    ...(node.type === "file"
      ? ([
          ["Dung lượng", node.sizeBytes !== undefined ? formatBytes(node.sizeBytes) : "—"],
          [
            "Chế độ",
            node.moving
              ? "Đang chuyển kho…"
              : node.visibility === "public"
                ? "Công khai (Cloudflare R2)"
                : "Riêng tư (Amazon S3)",
          ],
        ] as [string, ReactNode][])
      : []),
    ["Vị trí", detail ? location : "…"],
    ["Ngày tạo", formatDate(node.createdAt)],
    ["Ngày sửa", formatDate(node.updatedAt)],
    ...(node.publicUrl
      ? ([
          [
            "Link công khai",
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
