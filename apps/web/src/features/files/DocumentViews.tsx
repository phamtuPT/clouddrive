// Xem tài liệu Office ngay trên trình duyệt, không gửi tệp đi đâu: Word (.docx) bằng docx-preview,
// bảng tính (.xlsx, .csv, .tsv) bằng read-excel-file. Thư viện chỉ được tải khi mở loại tệp tương ứng.
import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { useI18n } from "../../lib/i18n";

/** Bảng quá lớn thì chỉ hiện phần đầu để trình duyệt không treo */
const MAX_ROWS = 1000;
const MAX_COLS = 60;

type CellValue = string | number | boolean | Date | null;
type SheetTab = { name: string; rows: CellValue[][] };

const Loading = ({ text }: { text: string }) => (
  <p className="flex items-center gap-2 text-sm text-ink-3">
    <Icon name="loader" /> {text}
  </p>
);

/** Word .docx: dựng lại trang tài liệu bằng HTML (giữ định dạng, bảng, ảnh nhúng). */
export function DocxView({ blob, onError }: { blob: Blob; onError: (message: string) => void }) {
  const { lang } = useI18n();
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    (async () => {
      try {
        const { renderAsync } = await import("docx-preview");
        if (cancelled || !container.current) return;
        container.current.innerHTML = "";
        await renderAsync(blob, container.current, undefined, {
          className: "docx",
          inWrapper: true,
          ignoreLastRenderedPageBreak: true,
          experimental: true,
        });
        if (!cancelled) setReady(true);
      } catch (err) {
        if (!cancelled)
          onError(
            (err as Error)?.message ||
              (lang === "vi" ? "Không đọc được tài liệu Word" : "Failed to read Word document"),
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, onError, lang]);

  return (
    <div className="h-full w-full overflow-auto">
      {!ready && (
        <Loading text={lang === "vi" ? "Đang dựng tài liệu..." : "Rendering document..."} />
      )}
      {/* docx-preview vẽ các trang nền trắng như Word */}
      <div ref={container} className="docx-host" />
    </div>
  );
}

/** Tách CSV/TSV có hỗ trợ ô trong ngoặc kép ("a, b", "dòng 1\ndòng 2", ""→") */
export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const formatCell = (value: CellValue) =>
  value === null || value === undefined
    ? ""
    : value instanceof Date
      ? value.toLocaleDateString("vi-VN")
      : String(value);

/** Bảng tính: .xlsx (nhiều sheet) hoặc .csv/.tsv, hiện dạng bảng có số dòng và tên cột A, B, C… */
export function SheetView({
  blob,
  name,
  onError,
}: {
  blob: Blob;
  name: string;
  onError: (message: string) => void;
}) {
  const { lang } = useI18n();
  const [sheets, setSheets] = useState<SheetTab[] | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setSheets(null);
    setActive(0);
    (async () => {
      try {
        let tabs: SheetTab[];
        if (/\.(csv|tsv)$/i.test(name)) {
          const text = await blob.text();
          const delimiter =
            /\.tsv$/i.test(name) || (!text.includes(",") && text.includes("\t")) ? "\t" : ",";
          tabs = [{ name: name.replace(/\.[^.]+$/, ""), rows: parseDelimited(text, delimiter) }];
        } else {
          const { default: readXlsxFile } = await import("read-excel-file/browser");
          const result = await readXlsxFile(blob);
          tabs = result.map((s) => ({ name: s.sheet, rows: s.data as CellValue[][] }));
        }
        if (!cancelled) setSheets(tabs);
      } catch (err) {
        if (!cancelled)
          onError(
            (err as Error)?.message ||
              (lang === "vi" ? "Không đọc được bảng tính" : "Failed to read spreadsheet"),
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob, name, onError, lang]);

  if (!sheets)
    return <Loading text={lang === "vi" ? "Đang đọc bảng tính..." : "Reading spreadsheet..."} />;
  const sheet = sheets[active] ?? { name: "", rows: [] };
  const rows = sheet.rows.slice(0, MAX_ROWS);
  const width = Math.min(MAX_COLS, Math.max(0, ...rows.map((r) => r.length)));
  const column = (i: number) => {
    let label = "";
    for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
      label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
    return label;
  };

  return (
    <div className="flex h-full w-full flex-col border border-line bg-surface">
      <div className="min-h-0 flex-1 overflow-auto">
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-ink-3">
            {lang === "vi" ? "Sheet này trống" : "This sheet is empty"}
          </p>
        ) : (
          <table className="border-collapse text-xs text-ink tabular-nums">
            <thead className="sticky top-0 z-10 bg-muted">
              <tr>
                <th className="sticky left-0 z-20 w-10 border border-line bg-muted px-2 py-1 text-ink-3" />
                {Array.from({ length: width }, (_, i) => (
                  <th
                    key={i}
                    className="min-w-20 border border-line px-2 py-1 font-medium text-ink-3"
                  >
                    {column(i)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  <td className="sticky left-0 border border-line bg-muted px-2 py-1 text-right text-ink-3">
                    {r + 1}
                  </td>
                  {Array.from({ length: width }, (_, c) => (
                    <td
                      key={c}
                      className="max-w-72 truncate border border-line px-2 py-1 whitespace-nowrap"
                      title={formatCell(row[c] ?? null)}
                    >
                      {formatCell(row[c] ?? null)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex items-center gap-1 overflow-x-auto border-t border-line bg-muted/60 px-2 py-1.5 text-xs">
        {sheets.map((s, i) => (
          <button
            key={s.name + i}
            type="button"
            onClick={() => setActive(i)}
            className={`cursor-pointer px-2.5 py-1 whitespace-nowrap ${
              i === active ? "bg-ink text-inverse" : "text-ink-2 hover:bg-muted hover:text-ink"
            }`}
          >
            {s.name || `Sheet ${i + 1}`}
          </button>
        ))}
        {(sheet.rows.length > MAX_ROWS ||
          Math.max(0, ...sheet.rows.map((r) => r.length)) > MAX_COLS) && (
          <span className="ml-auto pl-3 whitespace-nowrap text-ink-3">
            Chỉ hiện {MAX_ROWS} dòng × {MAX_COLS} cột đầu, tải tệp về để xem đủ
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * PowerPoint và định dạng Office cũ (.ppt, .doc, .xls, .odt…) không dựng được trên trình duyệt:
 * mở bằng Microsoft Office Online, chỉ khi người dùng bấm vì tệp sẽ được gửi tới máy chủ Microsoft.
 */
export function officeOnlineUrl(fileUrl: string): string {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(fileUrl)}`;
}
