import { useState } from "react";
// Danh sách endpoint kênh ext, sinh lúc build từ packages/contracts/openapi.yaml (xem apps/developers/extApiSpec.ts)
import operations from "virtual:ext-api";
import { Icon } from "@web/components/Icon";
import { CodeWindow, PageHeader } from "@web/components/ui";
import type { ExtField, ExtOperation } from "../../extApiSpec";
import { CONSOLE_URL, EXT_BASE } from "../config";
import { DocLayout } from "../components/Shell";

/** Tên và mô tả nhóm theo tag trong openapi.yaml (trang chủ dùng chung) */
export const TAGS: Record<string, { title: string; blurb: string }> = {
  nodes: {
    title: "Tệp & thư mục",
    blurb: "Liệt kê, xem chi tiết, tạo thư mục theo đường dẫn, xoá.",
  },
  transfer: {
    title: "Tải lên / tải xuống",
    blurb: "Upload một lần hoặc nhiều phần, tải tiếp, link tải.",
  },
  shares: { title: "Chia sẻ", blurb: "Link có hạn, mật khẩu và giới hạn lượt tải." },
  trash: { title: "Tài khoản", blurb: "Dung lượng đã dùng và hạn mức của tài khoản." },
};

// Ghi chú thêm cho một số endpoint mà summary trong hợp đồng chưa nói hết
const NOTES: Record<string, string> = {
  createUploadUrl:
    "Tệp ≤ 100 MB trả mode single (một URL PUT); lớn hơn trả mode multipart, mỗi phần 10 MB. PUT dữ liệu thẳng lên URL kèm đúng các header trả về, rồi gọi complete.",
  signUploadParts:
    "Dùng khi mất mạng hoặc URL hết hạn: trả các phần đã có trên kho và URL mới cho phần còn thiếu. Bản upload dở bị dọn sau 24 giờ.",
  getDownloadUrl: "URL có hạn 5 phút. inline=true để trình duyệt mở xem thay vì tải về.",
  deleteNode: "Chuyển vào thùng rác; tự xoá hẳn sau 30 ngày.",
};

// Kiểu viền theo phương thức (giao diện đơn sắc): GET viền mảnh, POST nền đặc, DELETE viền nét đứt
function MethodBadge({ method }: { method: string }) {
  const style =
    method === "GET"
      ? "border border-ink text-ink"
      : method === "DELETE"
        ? "border border-dashed border-ink text-ink"
        : "border border-ink bg-ink text-inverse";
  return (
    <span
      className={`w-16 shrink-0 rounded px-2 py-0.5 text-center font-mono text-[11px] font-semibold ${style}`}
    >
      {method}
    </span>
  );
}

function FieldTable({ fields }: { fields: ExtField[] }) {
  return (
    <table className="w-full text-left text-xs">
      <tbody className="divide-y divide-line">
        {fields.map((f) => (
          <tr key={f.name}>
            <td className="py-1.5 pr-3 align-top font-mono text-ink">
              {f.name}
              {f.required && <span className="text-ink-3">*</span>}
            </td>
            <td className="py-1.5 pr-3 align-top font-mono text-ink-3">{f.type}</td>
            <td className="py-1.5 align-top text-ink-2">{f.description}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type CallResult = { status: number | null; body: string };

// Một endpoint: mô tả, tham số, body và khung "Gọi thử" bằng API key người dùng nhập ở đầu trang
function Endpoint({ op, apiKey }: { op: ExtOperation; apiKey: string }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [body, setBody] = useState(op.bodyExample ?? "");
  const [result, setResult] = useState<CallResult | null>(null);
  const [calling, setCalling] = useState(false);

  const missing = op.params.filter((p) => p.required && !values[p.name]?.trim());
  const url = () => {
    const pathPart = op.path.replace(/\{(\w+)\}/g, (_, name: string) =>
      encodeURIComponent(values[name]?.trim() ?? ""),
    );
    const query = new URLSearchParams(
      op.params
        .filter((p) => p.in === "query")
        .map((p) => [p.name, values[p.name]?.trim() ?? ""])
        .filter(([, value]) => value),
    ).toString();
    return `${EXT_BASE}${pathPart}${query ? `?${query}` : ""}`;
  };

  const call = async () => {
    if (!apiKey.trim()) {
      setResult({ status: null, body: "// Nhập API key ở đầu trang để gọi thử" });
      return;
    }
    if (body.trim()) {
      try {
        JSON.parse(body);
      } catch {
        setResult({ status: null, body: "// Body không phải JSON hợp lệ" });
        return;
      }
    }
    setCalling(true);
    setResult(null);
    try {
      const res = await fetch(url(), {
        method: op.method,
        headers: {
          "x-api-key": apiKey.trim(),
          ...(op.bodyFields.length ? { "Content-Type": "application/json" } : {}),
        },
        body: op.bodyFields.length ? body.trim() || "{}" : undefined,
      });
      const text = await res.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Không phải JSON: hiện nguyên văn
      }
      setResult({ status: res.status, body: pretty || "(trống)" });
    } catch (err: unknown) {
      setResult({ status: null, body: `Lỗi mạng: ${(err as Error)?.message}` });
    } finally {
      setCalling(false);
    }
  };

  const curl = [
    `curl -X ${op.method} "${EXT_BASE}${op.path}"`,
    `  -H "x-api-key: $CLOUDDRIVE_API_KEY"`,
    ...(op.bodyFields.length
      ? [
          `  -H "Content-Type: application/json"`,
          `  -d '${(op.bodyExample ?? "{}").replace(/\s+/g, " ")}'`,
        ]
      : []),
  ].join(" \\\n");

  return (
    <details id={op.operationId} className="group scroll-mt-20">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2.5 p-4 select-none hover:bg-muted">
        <MethodBadge method={op.method} />
        <span className="font-mono text-sm font-medium text-ink">/ext/v1{op.path}</span>
        <span className="min-w-0 flex-1 text-sm text-ink-2">{op.summary}</span>
        <Icon
          name="chevronRight"
          size={14}
          className="text-ink-3 transition-transform group-open:rotate-90"
        />
      </summary>

      <div className="space-y-4 px-4 pb-5">
        {(NOTES[op.operationId] || op.description) && (
          <p className="text-sm text-ink-2">{NOTES[op.operationId] ?? op.description}</p>
        )}

        {op.params.length > 0 && (
          <div>
            <h4 className="label">Tham số</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              {op.params.map((p) => (
                <label key={p.name} className="block text-xs">
                  <span className="font-mono text-ink">
                    {p.name}
                    {p.required && "*"}
                  </span>{" "}
                  <span className="text-ink-3">
                    ({p.in}, {p.type})
                  </span>
                  <input
                    value={values[p.name] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [p.name]: e.target.value }))}
                    placeholder={p.description ?? (p.name === "id" ? "fil_… / fld_…" : "")}
                    className="field mt-1 w-full font-mono text-xs"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {op.bodyFields.length > 0 && (
          <div>
            <h4 className="label">Request body (JSON)</h4>
            <FieldTable fields={op.bodyFields} />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={Math.min(10, body.split("\n").length + 1)}
              spellCheck={false}
              className="field mt-2 w-full font-mono text-xs"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={call}
            disabled={calling || missing.length > 0}
            className="btn btn-primary btn-sm"
          >
            {calling && <Icon name="loader" />}
            {calling ? "Đang gọi..." : "Gọi thử"}
          </button>
          {missing.length > 0 && (
            <span className="text-xs text-ink-3">
              Cần nhập: {missing.map((p) => p.name).join(", ")}
            </span>
          )}
          {op.response && (
            <span className="text-xs text-ink-3">
              Trả về <code className="font-mono">{`{ success: true, data: ${op.response} }`}</code>
            </span>
          )}
        </div>

        {result && (
          <CodeWindow
            tabs={[
              {
                label: result.status ? `HTTP ${result.status}` : "response",
                code: result.body,
              },
            ]}
            maxHeight="18rem"
          />
        )}
        <CodeWindow tabs={[{ label: "curl", code: curl }]} />
      </div>
    </details>
  );
}

/** Trang Tra cứu API (/reference): mọi endpoint kênh ext, gọi thử bằng API key người dùng nhập */
export function ReferencePage() {
  // API key chỉ giữ trong bộ nhớ của trang, không lưu lại
  const [apiKey, setApiKey] = useState("");
  const groups = Object.entries(
    operations.reduce<Record<string, ExtOperation[]>>((acc, op) => {
      (acc[op.tag] ??= []).push(op);
      return acc;
    }, {}),
  );
  const toc = groups.map(([tag]) => ({ id: tag, label: TAGS[tag]?.title ?? tag }));

  return (
    <DocLayout toc={[{ id: "goi-thu", label: "Gọi thử" }, ...toc]}>
      <PageHeader
        title="Tra cứu API"
        description={
          <>
            REST API dưới <code className="font-mono">/ext/v1</code>, xác thực bằng header{" "}
            <code className="bg-muted px-1 py-0.5 font-mono text-xs">x-api-key</code>. Danh sách
            sinh trực tiếp từ hợp đồng OpenAPI nên luôn khớp với hệ thống.
          </>
        }
      />

      <div className="space-y-8">
        {/* Khung nhập API Key để gọi thử nghiệm */}
        <section id="goi-thu" className="card scroll-mt-20 p-5">
          <label className="label flex items-center gap-1.5" htmlFor="docs-api-key">
            <Icon name="key" size={12} /> API key để gọi thử
          </label>
          <input
            id="docs-api-key"
            type="password"
            autoComplete="off"
            placeholder="cd_live_xxxxxxxxxxxxxxxx"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="field w-full font-mono text-xs"
          />
          <p className="mt-2 text-xs text-ink-3">
            Gốc API: <code className="font-mono">{EXT_BASE}</code>. Chưa có key? Tạo ở{" "}
            <a href={CONSOLE_URL} className="text-ink underline underline-offset-2">
              Developer Console
            </a>
            . Key chỉ dùng trong trang này và không được lưu lại.
          </p>
        </section>

        {/* Các endpoint theo nhóm */}
        {groups.map(([tag, ops]) => (
          <section key={tag} id={tag} className="scroll-mt-20">
            <h3 className="section-title mb-1">{TAGS[tag]?.title ?? tag}</h3>
            <p className="mb-3 text-sm text-ink-3">{TAGS[tag]?.blurb}</p>
            <div className="card divide-y divide-line overflow-hidden">
              {ops.map((op) => (
                <Endpoint key={op.operationId} op={op} apiKey={apiKey} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </DocLayout>
  );
}
