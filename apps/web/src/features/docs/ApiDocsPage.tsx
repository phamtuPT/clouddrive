// Import React và hook useState
import { useState } from "react";
// Import Link từ React Router
import { Link } from "react-router";
// Import địa chỉ base API
import { config } from "../../config";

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
    description: "Chuyển đổi đường dẫn (ví dụ /products/shoes) thành ID thư mục, tự tạo thư mục nếu chưa có",
    body: '{\n  "path": "/products",\n  "create": true\n}',
  },
  {
    method: "POST",
    path: "/ext/v1/files/upload-url",
    description: "Đăng ký tải lên tệp mới và nhận Presigned URL (tự động chọn single hoặc multipart theo ngưỡng 100 MB)",
    body: '{\n  "name": "image.png",\n  "sizeBytes": 1048576,\n  "mimeType": "image/png",\n  "parentId": null,\n  "visibility": "public"\n}',
  },
  {
    method: "POST",
    path: "/ext/v1/files/{id}/parts",
    description: "Kiểm tra các phần đã tải lên kho và xin cấp lại URL mới cho các phần còn thiếu (dùng khi ngắt mạng / tải tiếp)",
    body: '{\n  "partNumbers": [1, 2, 3]\n}',
  },
  {
    method: "POST",
    path: "/ext/v1/files/{id}/complete",
    description: "Hoàn tất tệp tải lên: kiểm tra kích thước thật, cộng quota tài khoản và kích hoạt tạo ảnh thu nhỏ",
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
    description: "Tạo liên kết chia sẻ tệp có thời hạn (1h/1d/7d/vĩnh viễn), mật khẩu bảo vệ và giới hạn số lượt tải",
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
      alert("Vui lòng nhập API Key để gọi thử!");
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
    <div className="space-y-6">
      {/* Tiêu đề trang */}
      <div className="flex items-center justify-between border-b pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Link to="/developer" className="text-sm text-blue-600 hover:underline">
              ← Quay lại Bảng điều khiển Developer
            </Link>
          </div>
          <h2 className="mt-2 text-xl font-bold text-gray-800">Tài liệu CloudDrive Developer REST API</h2>
          <p className="text-xs text-gray-500 mt-1">
            Giao diện API REST (/ext/v1) tương thích với mọi ngôn ngữ lập trình qua tiêu đề xác thực x-api-key.
          </p>
        </div>
      </div>

      {/* Khung nhập API Key để gọi thử nghiệm */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
        <label className="block text-xs font-semibold text-blue-900 mb-1">
          🔑 Nhập API Key để kiểm tra xác thực trực tiếp:
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="cd_live_xxxxxxxxxxxxxxxx"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-mono text-gray-800 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={handleTestCall}
            disabled={isCalling}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"
          >
            {isCalling ? "Đang gọi..." : "Gọi thử GET /ext/v1/nodes"}
          </button>
        </div>

        {/* Kết quả phản hồi thử nghiệm */}
        {testResponse && (
          <div className="mt-3">
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Kết quả phản hồi JSON từ server:</p>
            <pre className="max-h-48 overflow-auto rounded-lg bg-gray-900 p-3 text-[11px] text-green-400 font-mono">
              {testResponse}
            </pre>
          </div>
        )}
      </div>

      {/* Danh sách các Endpoint được tài liệu hoá */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-800">Danh mục Endpoints (/ext/v1)</h3>
        {EXT_ENDPOINTS.map((ep, idx) => (
          <div key={idx} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                  ep.method === "GET"
                    ? "bg-blue-100 text-blue-700"
                    : ep.method === "POST"
                      ? "bg-green-100 text-green-700"
                      : "bg-red-100 text-red-700"
                }`}
              >
                {ep.method}
              </span>
              <span className="font-mono text-xs font-bold text-gray-800">{ep.path}</span>
            </div>
            <p className="mt-2 text-xs text-gray-600">{ep.description}</p>

            {/* Tham số hoặc phần thân mẫu */}
            {ep.body && (
              <div className="mt-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Request Body mẫu (JSON):</p>
                <pre className="mt-1 rounded bg-gray-50 p-2 text-[11px] text-gray-700 font-mono">
                  {ep.body}
                </pre>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
