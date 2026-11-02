// Nhận diện loại tệp theo MIME và đuôi tên: dùng cho icon, nhãn đuôi tệp có màu (giống Drive) và trình xem.
import type { IconName } from "../components/Icon";

export type FileKind =
  | "folder"
  | "image"
  | "pdf"
  | "word"
  | "sheet"
  | "slides"
  | "text"
  | "code"
  | "archive"
  | "video"
  | "audio"
  | "other";

type NodeLike = { type: string; name: string; mimeType?: string };

const EXT: [FileKind, RegExp][] = [
  ["image", /\.(png|jpe?g|webp|gif|svg|bmp|avif|heic|ico|tiff?)$/i],
  ["pdf", /\.pdf$/i],
  ["word", /\.(docx?|odt|rtf|pages)$/i],
  ["sheet", /\.(xlsx?|xlsm|ods|csv|tsv|numbers)$/i],
  ["slides", /\.(pptx?|odp|key)$/i],
  ["archive", /\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/i],
  ["video", /\.(mp4|webm|mov|m4v|ogv|mkv|avi)$/i],
  ["audio", /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i],
  [
    "code",
    /\.(js|jsx|ts|tsx|py|java|c|cpp|h|hpp|cs|go|rs|php|rb|sh|ps1|sql|css|scss|html?|json|xml|ya?ml|toml|ini|tf|kt|swift|dart|vue|svelte)$/i,
  ],
  ["text", /\.(txt|md|log|nfo)$/i],
];

const MIME: [FileKind, (mime: string) => boolean][] = [
  ["image", (m) => m.startsWith("image/")],
  ["pdf", (m) => m === "application/pdf"],
  ["word", (m) => m.includes("wordprocessingml") || m === "application/msword"],
  ["sheet", (m) => m.includes("spreadsheetml") || m === "application/vnd.ms-excel"],
  ["slides", (m) => m.includes("presentationml") || m === "application/vnd.ms-powerpoint"],
  ["archive", (m) => /zip|rar|7z|tar|gzip/.test(m)],
  ["video", (m) => m.startsWith("video/")],
  ["audio", (m) => m.startsWith("audio/")],
  ["text", (m) => m.startsWith("text/")],
];

export function fileKind(node: NodeLike): FileKind {
  if (node.type === "folder") return "folder";
  // Đuôi tệp đáng tin hơn MIME (trình duyệt hay gửi application/octet-stream)
  for (const [kind, re] of EXT) if (re.test(node.name)) return kind;
  const mime = node.mimeType ?? "";
  for (const [kind, test] of MIME) if (test(mime)) return kind;
  return "other";
}

/** Đuôi tệp viết hoa (tối đa 4 ký tự) để in lên nhãn, vd. "DOCX"; không có đuôi thì "" */
export function extLabel(name: string): string {
  const match = /\.([a-z0-9]{1,8})$/i.exec(name);
  return match ? match[1]!.slice(0, 4).toUpperCase() : "";
}

/**
 * Icon và màu theo loại tệp. Giao diện đơn sắc, chỉ nhãn loại tệp có màu để nhận ra nhanh như Drive
 * (PDF đỏ, Word xanh dương, Excel xanh lá, PowerPoint cam…). Màu khai báo ở index.css (--color-ft-*).
 */
export const KIND_META: Record<FileKind, { icon: IconName; label: string; tone: string }> = {
  folder: { icon: "folder", label: "Thư mục", tone: "" },
  image: { icon: "image", label: "Ảnh", tone: "bg-ft-image" },
  pdf: { icon: "fileText", label: "PDF", tone: "bg-ft-pdf" },
  word: { icon: "fileText", label: "Tài liệu Word", tone: "bg-ft-word" },
  sheet: { icon: "fileSheet", label: "Bảng tính", tone: "bg-ft-sheet" },
  slides: { icon: "fileSlides", label: "Bản trình chiếu", tone: "bg-ft-slides" },
  text: { icon: "fileText", label: "Văn bản", tone: "bg-ft-text" },
  code: { icon: "fileCode", label: "Mã nguồn", tone: "bg-ft-code" },
  archive: { icon: "fileArchive", label: "Tệp nén", tone: "bg-ft-archive" },
  video: { icon: "fileVideo", label: "Video", tone: "bg-ft-video" },
  audio: { icon: "fileAudio", label: "Âm thanh", tone: "bg-ft-audio" },
  other: { icon: "file", label: "Tệp", tone: "bg-ft-text" },
};

/** Màu chữ tương ứng (cho icon nhỏ trong danh sách) */
export const KIND_TEXT: Record<FileKind, string> = {
  folder: "",
  image: "text-ft-image",
  pdf: "text-ft-pdf",
  word: "text-ft-word",
  sheet: "text-ft-sheet",
  slides: "text-ft-slides",
  text: "text-ft-text",
  code: "text-ft-code",
  archive: "text-ft-archive",
  video: "text-ft-video",
  audio: "text-ft-audio",
  other: "text-ft-text",
};
