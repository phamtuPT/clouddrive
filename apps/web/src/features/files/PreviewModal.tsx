import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Node } from "@clouddrive/contracts";
import { formatBytes, formatDate } from "../../lib/format";
import { api, unwrap } from "../../api/client";
import { Icon, nodeIcon } from "../../components/Icon";
import { DocxView, SheetView, officeOnlineUrl } from "./DocumentViews";
import { useI18n } from "../../lib/i18n";

/** Loại tệp xem được trên trình duyệt và giới hạn dung lượng để xem (quá giới hạn thì chỉ cho tải về) */
type PreviewKind = "image" | "pdf" | "video" | "audio" | "text" | "docx" | "sheet" | "office";
const MB = 1024 * 1024;
export const PREVIEW_LIMITS: Record<PreviewKind, number> = {
  image: 25 * MB,
  pdf: 50 * MB,
  video: 500 * MB, // video / âm thanh phát theo luồng, nhưng tệp quá lớn vẫn nặng cho trình duyệt và băng thông
  audio: 100 * MB,
  text: 1 * MB, // văn bản được tải trọn rồi mới hiện
  docx: 20 * MB, // dựng trên trình duyệt: tải trọn tệp
  sheet: 10 * MB, // bảng tính được đọc hết vào bộ nhớ
  office: 10 * MB, // giới hạn của Microsoft Office Online
};
const KIND_LABEL: Record<PreviewKind, string> = {
  image: "ảnh",
  pdf: "PDF",
  video: "video",
  audio: "âm thanh",
  text: "văn bản",
  docx: "tài liệu Word",
  sheet: "bảng tính",
  office: "tài liệu Office",
};

const TEXT_EXT =
  /\.(txt|md|json|xml|ya?ml|log|ini|toml|js|jsx|ts|tsx|py|java|c|cpp|h|cs|go|rs|php|rb|sh|sql|css|html?)$/i;

export function previewKind(node: Pick<Node, "name" | "mimeType">): PreviewKind | null {
  const mime = node.mimeType ?? "";
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(node.name))
    return "image";
  if (mime === "application/pdf" || /\.pdf$/i.test(node.name)) return "pdf";
  if (mime.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv)$/i.test(node.name)) return "video";
  if (mime.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(node.name)) return "audio";
  if (/\.docx$/i.test(node.name) || mime.includes("wordprocessingml")) return "docx";
  if (
    /\.(xlsx|xlsm|csv|tsv)$/i.test(node.name) ||
    mime.includes("spreadsheetml") ||
    mime === "text/csv"
  )
    return "sheet";
  if (
    /\.(doc|rtf|odt|xls|ods|ppt|pptx|odp)$/i.test(node.name) ||
    /presentationml|msword|ms-excel|ms-powerpoint|opendocument/.test(mime)
  )
    return "office";
  if (mime.startsWith("text/") || mime === "application/json" || TEXT_EXT.test(node.name))
    return "text";
  return null;
}

export type PreviewModalProps = {
  node: Node | null;
  /** Các tệp cùng thư mục, theo thứ tự đang hiển thị: dùng cho nút ‹ › và phím ← → */
  siblings?: Node[];
  onNavigate?: (node: Node) => void;
  onDownload: (node: Node) => void;
  onClose: () => void;
  /** Link xem trực tiếp; mặc định lấy từ Drive cá nhân (Developer Console truyền link của kho dự án) */
  getUrl?: (node: Node) => Promise<string>;
};

/** Công khai: link R2; riêng tư: presigned 5 phút không ép tải về */
async function driveViewUrl(node: Node): Promise<string> {
  return (
    node.publicUrl ??
    (
      await unwrap(
        api.GET("/files/{id}/download-url", {
          params: { path: { id: node.id }, query: { inline: true } },
        }),
      )
    ).url
  );
}

/**
 * Trình xem tệp (Tính năng F5 - T07): ảnh, PDF, video, âm thanh, văn bản / mã nguồn, Word (.docx),
 * bảng tính (.xlsx, .csv); PowerPoint và Office cũ xem qua Microsoft Office Online khi người dùng bấm.
 * Tệp vượt giới hạn dung lượng của loại đó không được tải để xem (giữ tốc độ và băng thông), chỉ cho tải về.
 */
export function PreviewModal({
  node,
  siblings = [],
  onNavigate,
  onDownload,
  onClose,
  getUrl,
}: PreviewModalProps) {
  const { t, lang } = useI18n();
  // Giữ hàm lấy link trong ref để hàm mới tạo ở mỗi lần render không làm tải lại bản xem trước
  const getUrlRef = useRef(getUrl ?? driveViewUrl);
  useEffect(() => {
    getUrlRef.current = getUrl ?? driveViewUrl;
  });
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  // Word / bảng tính: tải trọn tệp rồi dựng trên trình duyệt
  const [blob, setBlob] = useState<Blob | null>(null);
  // Office Online: chỉ mở khi người dùng bấm (tệp được gửi tới Microsoft)
  const [officeUrl, setOfficeUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const kind = node ? previewKind(node) : null;
  const size = node?.sizeBytes ?? 0;
  const tooLarge = kind !== null && size > PREVIEW_LIMITS[kind];
  const viewable = Boolean(node && kind && !tooLarge && node.status === "ready" && !node.moving);

  const index = node ? siblings.findIndex((n) => n.id === node.id) : -1;
  const prev = index > 0 ? siblings[index - 1] : undefined;
  const next = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : undefined;

  // Lấy link xem trực tiếp
  useEffect(() => {
    setFileUrl(null);
    setText(null);
    setBlob(null);
    setOfficeUrl(null);
    setErrorMsg(null);
    if (!node || !viewable || kind === "office") return;
    let cancelled = false;
    setIsLoading(true);
    (async () => {
      try {
        const url = await getUrlRef.current(node);
        if (cancelled) return;
        if (kind === "text" || kind === "docx" || kind === "sheet") {
          const res = await fetch(url);
          if (!res.ok)
            throw new Error(
              lang === "vi"
                ? `Máy chủ lưu trữ trả về lỗi ${res.status}`
                : `Storage server returned error ${res.status}`,
            );
          if (kind === "text") {
            const body = await res.text();
            if (!cancelled) setText(body);
          } else {
            const data = await res.blob();
            if (!cancelled) setBlob(data);
          }
        }
        if (!cancelled) setFileUrl(url);
      } catch (err) {
        if (!cancelled)
          setErrorMsg(
            (err as Error)?.message ||
              (lang === "vi"
                ? "Không thể tải nội dung xem trước"
                : "Failed to load preview content"),
          );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [node, viewable, kind, lang]);

  // Phím tắt: Esc đóng, ← → chuyển tệp
  useEffect(() => {
    if (!node) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, video, audio")) return;
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && prev) onNavigate?.(prev);
      else if (e.key === "ArrowRight" && next) onNavigate?.(next);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [node, prev, next, onClose, onNavigate]);

  if (!node) return null;

  // Mở bằng Microsoft Office Online: xin link 5 phút rồi nhúng trình xem của Microsoft
  const openInOffice = async () => {
    try {
      const url = await getUrlRef.current(node);
      setOfficeUrl(officeOnlineUrl(url));
    } catch (err) {
      setErrorMsg(
        (err as Error)?.message ||
          (lang === "vi" ? "Không lấy được link tệp" : "Failed to obtain file link"),
      );
    }
  };
  const canUseOffice =
    (kind === "office" || kind === "docx" || kind === "sheet") &&
    size <= PREVIEW_LIMITS.office &&
    node.status === "ready" &&
    !node.moving;
  const officeButton = canUseOffice && (
    <div className="mt-4">
      <button type="button" onClick={openInOffice} className="btn btn-secondary">
        <Icon name="eye" />{" "}
        {lang === "vi" ? "Xem bằng Microsoft Office Online" : "View with Microsoft Office Online"}
      </button>
      <p className="mt-2 text-xs text-ink-3">
        {lang === "vi"
          ? "Tệp sẽ được gửi tới máy chủ Microsoft để hiển thị (link tạm 5 phút)."
          : "File will be sent to Microsoft servers for rendering (temporary 5-min link)."}
      </p>
    </div>
  );

  const notice = (title: string, hint: string, extra?: ReactNode) => (
    <div className="max-w-md p-8 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center border border-line-strong bg-surface text-ink-2">
        <Icon name={nodeIcon(node)} size={24} />
      </div>
      <p className="text-sm font-medium text-ink">{title}</p>
      <p className="mt-1 text-sm text-ink-3">{hint}</p>
      {node.status === "ready" && !node.moving && (
        <button type="button" onClick={() => onDownload(node)} className="btn btn-primary mt-5">
          <Icon name="download" /> {t("common.download")}
        </button>
      )}
      {extra}
    </div>
  );

  const kindLabel = kind ? KIND_LABEL[kind] : "";

  let body;
  if (node.moving)
    body = notice(
      lang === "vi" ? "Tệp đang được chuyển kho" : "File is moving storage",
      lang === "vi" ? "Vui lòng thử lại sau ít phút" : "Please try again in a few minutes",
    );
  else if (node.status !== "ready")
    body = notice(
      lang === "vi" ? "Tệp chưa sẵn sàng" : "File is not ready",
      lang === "vi" ? "Tệp đang được tải lên hoặc xử lý" : "File is uploading or being processed",
    );
  else if (!kind)
    body = notice(
      lang === "vi"
        ? "Định dạng này không xem trước được trên trình duyệt"
        : "Cannot preview this file format in browser",
      lang === "vi"
        ? "Tải tệp về máy để mở bằng ứng dụng tương ứng"
        : "Download file to open with an appropriate app",
    );
  else if (tooLarge)
    body = notice(
      lang === "vi"
        ? `Tệp quá lớn để xem trước (${formatBytes(size)})`
        : `File is too large to preview (${formatBytes(size)})`,
      lang === "vi"
        ? `Chỉ xem trước ${kindLabel} đến ${formatBytes(PREVIEW_LIMITS[kind])} để giữ tốc độ; hãy tải tệp về máy.`
        : `Preview limited to ${formatBytes(PREVIEW_LIMITS[kind])} for performance; please download the file.`,
    );
  else if (isLoading)
    body = (
      <p className="flex items-center gap-2 text-sm text-ink-3">
        <Icon name="loader" /> {lang === "vi" ? "Đang tải bản xem trước..." : "Loading preview..."}
      </p>
    );
  else if (officeUrl)
    body = (
      <iframe
        src={officeUrl}
        title={node.name}
        className="h-full w-full border border-line bg-white"
      />
    );
  else if (errorMsg)
    body = notice(
      lang === "vi" ? "Không tải được bản xem trước" : "Failed to load preview",
      errorMsg,
      officeButton,
    );
  else if (kind === "office")
    body = notice(
      lang === "vi"
        ? "Định dạng này không dựng được ngay trên trình duyệt"
        : "This format cannot be rendered directly in browser",
      lang === "vi"
        ? "Tải tệp về máy, hoặc xem nhanh bằng Office Online"
        : "Download the file or view quickly with Office Online",
      officeButton,
    );
  else if (blob && kind === "docx") body = <DocxView blob={blob} onError={setErrorMsg} />;
  else if (blob && kind === "sheet")
    body = <SheetView blob={blob} name={node.name} onError={setErrorMsg} />;
  else if (fileUrl && kind === "image")
    body = (
      <img
        src={fileUrl}
        alt={node.name}
        className="max-h-full max-w-full object-contain shadow-sm"
        onError={() =>
          setErrorMsg(
            lang === "vi"
              ? "Không tải được ảnh (link đã hết hạn hoặc tệp hỏng)"
              : "Failed to load image (link expired or corrupted)",
          )
        }
      />
    );
  else if (fileUrl && kind === "pdf")
    body = (
      <iframe
        src={fileUrl}
        title={node.name}
        className="h-full w-full border border-line bg-white"
      />
    );
  else if (fileUrl && kind === "video")
    body = <video src={fileUrl} controls autoPlay className="max-h-full max-w-full bg-black" />;
  else if (fileUrl && kind === "audio")
    body = (
      <div className="w-full max-w-lg border border-line bg-surface p-6">
        <p className="mb-4 truncate text-sm text-ink">{node.name}</p>
        <audio src={fileUrl} controls autoPlay className="w-full" />
      </div>
    );
  else if (text !== null)
    body = (
      <pre className="h-full w-full overflow-auto border border-line bg-surface p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-ink">
        {text}
      </pre>
    );
  else body = null;

  const navButton = (target: Node | undefined, dir: "prev" | "next") =>
    target && (
      <button
        type="button"
        onClick={() => onNavigate?.(target)}
        className={`absolute top-1/2 ${dir === "prev" ? "left-3" : "right-3"} z-10 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center border border-line-strong bg-surface/90 text-ink transition hover:bg-ink hover:text-inverse`}
        title={`${dir === "prev" ? (lang === "vi" ? "Tệp trước (←)" : "Previous file (←)") : lang === "vi" ? "Tệp sau (→)" : "Next file (→)"}: ${target.name}`}
        aria-label={
          dir === "prev"
            ? lang === "vi"
              ? "Tệp trước"
              : "Previous"
            : lang === "vi"
              ? "Tệp sau"
              : "Next"
        }
      >
        <Icon name={dir === "prev" ? "chevronLeft" : "chevronRight"} size={20} />
      </button>
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${lang === "vi" ? "Xem trước" : "Preview"} ${node.name}`}
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Icon name={nodeIcon(node)} size={18} />
            <span className="truncate font-semibold text-ink" title={node.name}>
              {node.name}
            </span>
            {index >= 0 && siblings.length > 1 && (
              <span className="text-xs whitespace-nowrap text-ink-3 tabular-nums">
                {index + 1}/{siblings.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {node.status === "ready" && !node.moving && (
              <button
                type="button"
                onClick={() => onDownload(node)}
                className="icon-btn"
                title={t("common.download")}
                aria-label={t("common.download")}
              >
                <Icon name="download" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="icon-btn"
              title={lang === "vi" ? "Đóng (Esc)" : "Close (Esc)"}
              aria-label={t("common.close")}
            >
              <Icon name="x" />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto bg-muted p-4">
          {navButton(prev, "prev")}
          {body}
          {navButton(next, "next")}
        </div>

        <div className="flex justify-between gap-4 border-t border-line px-5 py-2.5 text-xs text-ink-2">
          <span
            className="flex items-center gap-1.5"
            title={node.visibility === "public" ? t("files.publicBadge") : t("files.privateBadge")}
          >
            <Icon name={node.visibility === "public" ? "globe" : "lock"} size={13} />
            {node.sizeBytes !== undefined ? formatBytes(node.sizeBytes) : ""}
          </span>
          <span>
            {lang === "vi" ? "Cập nhật lần cuối" : "Last updated"}: {formatDate(node.updatedAt)}
          </span>
        </div>
      </div>
    </div>
  );
}
