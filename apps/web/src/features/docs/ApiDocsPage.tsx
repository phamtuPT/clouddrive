// Import React và hook useState
import { useState } from "react";
// Import Link từ React Router
import { Link } from "react-router";
// Import địa chỉ base API
import { config } from "../../config";
import { Icon } from "../../components/Icon";
import { CodeWindow, PageHeader } from "../../components/ui";

// Danh sách các endpoint developer chính (/ext/v1) để hiển thị tài liệu
const EXT_ENDPOINTS = [
  {
    method: "GET",
    path: "/ext/v1/nodes",
    description: "Liệt kê danh sách tệp và thư mục con (có hỗ trợ phân trang theo con trỏ cursor)",
    params: "?parentId=&limit=50&cursor=",
  },
  {
    method: "POST",
    path: "/ext/v1/folders/resolve",
    description:
      "Chuyển đổi đường dẫn (ví dụ /products/shoes) thành ID thư mục, tự tạo thư mục nếu chưa có",
    body: '{\n  "path": "/products",\n  "create": true\n}',
  },
  {
    method: "POST",
    path: "/ext/v1/files/upload-url",
    description:
      "Đăng ký tải lên tệp mới và nhận Presigned URL (tự động chọn single hoặc multipart theo ngưỡng 100 MB)",
    body: '{\n  "name": "image.png",\n  "sizeBytes": 1048576,\n  "mimeType": "image/png",\n  "parentId": null,\n  "visibility": "public"\n}',
  },
  {
    method: "POST",
    path: "/ext/v1/files/{id}/parts",
    description:
      "Kiểm tra các phần đã tải lên kho và xin cấp lại URL mới cho các phần còn thiếu (dùng khi ngắt mạng / tải tiếp)",
    body: '{\n  "partNumbers": [1, 2, 3]\n}',
  },
  {
    method: "POST",
    path: "/ext/v1/files/{id}/complete",
    description:
      "Hoàn tất tệp tải lên: kiểm tra kích thước thật, cộng quota tài khoản và kích hoạt tạo ảnh thu nhỏ",
    body: "{}",
  },
  {
    method: "GET",
    path: "/ext/v1/files/{id}/download-url",
    description: "Lấy Presigned URL tải tệp riêng tư có thời hạn trong 5 phút",
    params: "",
  },
  {
    method: "POST",
    path: "/ext/v1/files/{id}/shares",
    description:
      "Tạo liên kết chia sẻ tệp có thời hạn (1h/1d/7d/vĩnh viễn), mật khẩu bảo vệ và giới hạn số lượt tải",
    body: '{\n  "expiresIn": "7d",\n  "password": "secret_password",\n  "maxDownloads": 5\n}',
  },
  {
    method: "DELETE",
    path: "/ext/v1/nodes/{id}",
    description: "Chuyển tệp hoặc thư mục vào thùng rác (tự động dọn sạch sau 30 ngày)",
    body: "",
  },
];

/**
 * Trang Tài liệu REST API dành cho Lập trình viên (/developer/docs) - Phụ trách: Lợi (T16)
 */
export function ApiDocsPage() {
  // Trạng thái khoá API key dùng để thử nghiệm
  const [apiKey, setApiKey] = useState("");
  // Trạng thái kết quả thử gọi API
  const [testResponse, setTestResponse] = useState<string | null>(null);
  // Trạng thái đang gọi thử
  const [isCalling, setIsCalling] = useState(false);

  // Hàm gọi thử endpoint GET /ext/v1/nodes với API key
  const handleTestCall = async () => {
    if (!apiKey.trim()) {
      setTestResponse("// Hãy nhập API Key ở ô bên trên để gọi thử");
      return;
    }
    setIsCalling(true);
    setTestResponse(null);

    try {
      const res = await fetch(`${config.apiUrl.replace(/\/v1$/, "")}/ext/v1/nodes?limit=10`, {
        headers: {
          "x-api-key": apiKey.trim(),
        },
      });
      const data = await res.json();
      setTestResponse(JSON.stringify(data, null, 2));
    } catch (err: unknown) {
      setTestResponse(`Lỗi mạng: ${(err as Error)?.message}`);
    } finally {
      setIsCalling(false);
    }
  };

  return (
    <div>
      {/* Tiêu đề trang */}
      <Link
        to="/developer"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink"
      >
        <Icon name="arrowLeft" size={14} /> Developer Console
      </Link>
      <PageHeader
        title="Tài liệu REST API"
        description={
          <>
            Giao diện API REST (<code className="font-mono">/ext/v1</code>) tương thích với mọi ngôn
            ngữ lập trình qua tiêu đề xác thực{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">x-api-key</code>.
          </>
        }
      />

      <div className="space-y-6">
        {/* Khung nhập API Key để gọi thử nghiệm */}
        <section className="card p-5">
          <label className="label flex items-center gap-1.5" htmlFor="docs-api-key">
            <Icon name="key" size={12} /> Gọi thử với API Key của bạn
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="docs-api-key"
              type="text"
              placeholder="cd_live_xxxxxxxxxxxxxxxx"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="field min-w-0 flex-1 font-mono text-xs"
            />
            <button onClick={handleTestCall} disabled={isCalling} className="btn btn-primary">
              {isCalling && <Icon name="loader" />}
              {isCalling ? "Đang gọi..." : "GET /ext/v1/nodes"}
            </button>
          </div>

          {/* Kết quả phản hồi thử nghiệm */}
          {testResponse && (
            <div className="mt-4">
              <CodeWindow tabs={[{ label: "response", code: testResponse }]} maxHeight="16rem" />
            </div>
          )}
        </section>

        {/* Danh sách các Endpoint được tài liệu hoá */}
        <section>
          <h3 className="section-title mb-4">Danh mục Endpoints</h3>
          <div className="card divide-y divide-line">
            {EXT_ENDPOINTS.map((ep, idx) => (
              <div key={idx} className="p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Phương thức HTTP phân biệt bằng kiểu viền: GET viền mảnh, POST nền đặc, DELETE viền nét đứt */}
                  <span
                    className={`w-16 rounded px-2 py-0.5 text-center font-mono text-[11px] font-semibold ${
                      ep.method === "GET"
                        ? "border border-ink text-ink"
                        : ep.method === "POST"
                          ? "border border-ink bg-ink text-inverse"
                          : "border border-dashed border-ink text-ink"
                    }`}
                  >
                    {ep.method}
                  </span>
                  <span className="font-mono text-sm font-medium text-ink">{ep.path}</span>
                  {ep.params && <span className="font-mono text-xs text-ink-3">{ep.params}</span>}
                </div>
                <p className="mt-2 text-sm text-ink-2">{ep.description}</p>

                {/* Phần thân mẫu */}
                {ep.body && (
                  <details className="group mt-3">
                    <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-ink-2 select-none hover:text-ink">
                      <Icon
                        name="chevronRight"
                        size={14}
                        className="transition-transform group-open:rotate-90"
                      />
                      Request body mẫu (JSON)
                    </summary>
                    <pre className="code-block mt-2 p-3 text-xs">{ep.body}</pre>
                  </details>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
