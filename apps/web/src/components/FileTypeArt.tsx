import { extLabel, fileKind, KIND_META, KIND_TEXT } from "../lib/fileTypes";
import { Icon } from "./Icon";

type NodeLike = { type: string; name: string; mimeType?: string };

/** Icon nhỏ tô màu theo loại tệp (danh sách, đầu thẻ) */
export function FileTypeIcon({ node, size = 16 }: { node: NodeLike; size?: number }) {
  const kind = fileKind(node);
  return <Icon name={KIND_META[kind].icon} size={size} className={KIND_TEXT[kind]} />;
}

/**
 * Khi chưa có ảnh xem trước: icon lớn theo loại tệp + nhãn đuôi tệp có màu (PDF, DOCX, XLSX…),
 * để nhận ra loại tệp ngay trong chế độ lưới như Google Drive.
 */
export function FileTypeArt({ node }: { node: NodeLike }) {
  const kind = fileKind(node);
  const meta = KIND_META[kind];
  const ext = extLabel(node.name);
  return (
    <div className="flex flex-col items-center gap-2.5" title={meta.label}>
      <Icon name={meta.icon} size={44} strokeWidth={1.1} className={KIND_TEXT[kind]} />
      {ext && (
        <span
          className={`${meta.tone} px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold tracking-wider text-white`}
        >
          {ext}
        </span>
      )}
    </div>
  );
}
