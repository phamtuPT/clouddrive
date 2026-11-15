// Ảnh thu nhỏ cho tài liệu ở chế độ lưới, dựng ngay trên trình duyệt (worker chỉ tạo thumbnail cho ảnh):
// - PDF: vẽ trang đầu bằng pdf.js;
// - Word / Excel / PowerPoint (.docx .xlsx .pptx): dùng ảnh thu nhỏ Office nhúng sẵn trong tệp
//   (docProps/thumbnail.*) nếu có; không có thì Word dựng trang đầu, Excel vẽ vài ô đầu tiên.
// Chỉ tải khi thẻ hiện trên màn hình, giới hạn dung lượng và số tệp tải cùng lúc, kết quả được nhớ lại
// theo id + updatedAt nên chuyển thư mục qua lại không tải lại.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Node } from "@clouddrive/contracts";
import { api, unwrap } from "../../api/client";

const MB = 1024 * 1024;
type DocKind = "pdf" | "docx" | "xlsx" | "pptx";
const LIMITS: Record<DocKind, number> = {
  pdf: 20 * MB,
  docx: 10 * MB,
  xlsx: 5 * MB,
  pptx: 20 * MB,
};
const THUMB_WIDTH = 360;

export function docKind(node: Pick<Node, "name" | "mimeType">): DocKind | null {
  const mime = node.mimeType ?? "";
  if (mime === "application/pdf" || /\.pdf$/i.test(node.name)) return "pdf";
  if (/\.docx$/i.test(node.name) || mime.includes("wordprocessingml")) return "docx";
  if (/\.(xlsx|xlsm)$/i.test(node.name) || mime.includes("spreadsheetml")) return "xlsx";
  if (/\.pptx$/i.test(node.name) || mime.includes("presentationml")) return "pptx";
  return null;
}

/** Tài liệu có thể dựng ảnh thu nhỏ (đúng loại, đã tải xong, không quá giới hạn dung lượng) */
export function canDocThumbnail(node: Node): boolean {
  const kind = docKind(node);
  return (
    kind !== null &&
    node.type === "file" &&
    node.status === "ready" &&
    (node.sizeBytes ?? Infinity) <= LIMITS[kind]
  );
}

type Cell = string | number | boolean | Date | null;
type Result =
  { type: "image"; src: string } | { type: "docx"; blob: Blob } | { type: "sheet"; rows: Cell[][] };

const cache = new Map<string, Promise<Result | null>>();

// Tối đa 2 tệp tải cùng lúc để thư mục nhiều tài liệu không chiếm hết băng thông
let running = 0;
const queue: Array<() => void> = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((resolve) => queue.push(resolve));
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    queue.shift()?.();
  }
}

async function fetchBlob(node: Node): Promise<Blob> {
  const url =
    node.publicUrl ??
    (
      await unwrap(
        api.GET("/files/{id}/download-url", {
          params: { path: { id: node.id }, query: { inline: true } },
        }),
      )
    ).url;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.blob();
}

async function renderPdf(blob: Blob): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const { default: workerSrc } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(1);
    const viewport = page.getViewport({
      scale: THUMB_WIDTH / page.getViewport({ scale: 1 }).width,
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL("image/webp", 0.82);
  } finally {
    await task.destroy();
  }
}

/** Ảnh thu nhỏ Office lưu sẵn trong gói OOXML (PowerPoint luôn lưu, Word/Excel tuỳ tuỳ chọn khi lưu) */
async function embeddedThumbnail(blob: Blob): Promise<string | null> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(blob);
  const entry = Object.values(zip.files).find((f) =>
    /^docProps\/thumbnail\.(jpe?g|png)$/i.test(f.name),
  );
  if (!entry) return null;
  const type = /png$/i.test(entry.name) ? "image/png" : "image/jpeg";
  return URL.createObjectURL(new Blob([await entry.async("arraybuffer")], { type }));
}

async function firstSheetRows(blob: Blob): Promise<Cell[][]> {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const sheets = await readXlsxFile(blob);
  const rows = (sheets[0]?.data ?? []) as Cell[][];
  return rows.slice(0, 12).map((r) => r.slice(0, 6));
}

function build(node: Node, kind: DocKind): Promise<Result | null> {
  return limited(async (): Promise<Result | null> => {
    const blob = await fetchBlob(node);
    if (kind === "pdf") return { type: "image", src: await renderPdf(blob) };
    const embedded = await embeddedThumbnail(blob).catch(() => null);
    if (embedded) return { type: "image", src: embedded };
    if (kind === "docx") return { type: "docx", blob };
    if (kind === "xlsx") {
      const rows = await firstSheetRows(blob);
      return rows.length ? { type: "sheet", rows } : null;
    }
    return null; // .pptx không có ảnh nhúng: dùng icon
  }).catch(() => null);
}

function load(node: Node): Promise<Result | null> {
  const kind = docKind(node);
  if (!kind) return Promise.resolve(null);
  const key = `${node.id}:${node.updatedAt}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = build(node, kind);
    cache.set(key, entry);
  }
  return entry;
}

/** Trang đầu tài liệu Word, dựng bằng docx-preview rồi thu nhỏ cho vừa thẻ */
function DocxPage({ blob }: { blob: Blob }) {
  const host = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { renderAsync } = await import("docx-preview");
      if (cancelled || !host.current) return;
      host.current.innerHTML = "";
      await renderAsync(blob, host.current, undefined, {
        inWrapper: false,
        ignoreLastRenderedPageBreak: true,
        renderHeaders: false,
        renderFooters: false,
      });
      const page = host.current.querySelector<HTMLElement>("section");
      if (!cancelled && page && box.current)
        setScale(box.current.clientWidth / Math.max(page.offsetWidth, 1));
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [blob]);

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden bg-white">
      <div
        ref={host}
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 origin-top-left"
        style={{ transform: `scale(${scale})`, visibility: scale ? "visible" : "hidden" }}
      />
    </div>
  );
}

function SheetPreview({ rows }: { rows: Cell[][] }) {
  const text = (v: Cell) =>
    v instanceof Date ? v.toLocaleDateString() : v === null ? "" : String(v);
  return (
    <div className="h-full w-full overflow-hidden bg-white p-1.5">
      <table className="w-full table-fixed border-collapse text-[9px] leading-tight text-neutral-800">
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className={r === 0 ? "font-semibold" : ""}>
              {row.map((cell, c) => (
                <td key={c} className="truncate border border-neutral-200 px-1 py-0.5">
                  {text(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Hiện ảnh thu nhỏ tài liệu khi thẻ lọt vào màn hình; chưa có hoặc lỗi thì hiện `fallback` */
export function DocThumbnail({ node, fallback }: { node: Node; fallback: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    setResult(null);
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        void load(node).then((r) => {
          if (!cancelled) setResult(r);
        });
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [node]);

  return (
    <div ref={ref} className="flex h-full w-full items-center justify-center">
      {result?.type === "image" ? (
        <img
          src={result.src}
          alt=""
          draggable={false}
          className="h-full w-full bg-white object-cover object-top"
        />
      ) : result?.type === "docx" ? (
        <DocxPage blob={result.blob} />
      ) : result?.type === "sheet" ? (
        <SheetPreview rows={result.rows} />
      ) : (
        fallback
      )}
    </div>
  );
}
