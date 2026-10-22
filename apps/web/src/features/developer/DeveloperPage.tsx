// Import React và hook useState
import { useState } from "react";
// Import hook truy vấn và mutation từ TanStack Query
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
// Import Link từ React Router
import { Link } from "react-router";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import hàm định dạng ngày tháng
import { formatDate } from "../../lib/format";
// Import kiểu dữ liệu từ contracts
import type { CreatedApiKey } from "@clouddrive/contracts";
/**
 * Trang bảng điều khiển dành cho Lập trình viên ("Developer") - Phụ trách: Lợi (T14b)
 * Quản lý khoá API, xem biểu đồ lượt gọi 30 ngày và hướng dẫn tích hợp SDK
 */
export function DeveloperPage() {
  // Client quản lý cache
  const queryClient = useQueryClient();
  // Trạng thái modal tạo khoá mới
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  // Tên khoá mới do người dùng nhập
  const [newKeyName, setNewKeyName] = useState("");
  // Lưu trữ khoá vừa tạo thành công (chỉ hiển thị duy nhất 1 lần)
  const [createdKeyData, setCreatedKeyData] = useState<CreatedApiKey | null>(null);
  // Trạng thái nút sao chép khoá
  const [copiedKey, setCopiedKey] = useState(false);
  // Trạng thái thông báo Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Hàm hiển thị toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // 1. Truy vấn danh sách các khoá API qua GET /developer/keys
  const { data: keys, isLoading: isKeysLoading } = useQuery({
    queryKey: ["developer-keys"],
    queryFn: () => unwrap(api.GET("/developer/keys")),
  });

  // 2. Truy vấn dữ liệu thống kê lượt gọi 30 ngày qua GET /developer/usage?days=30
  const { data: usagePoints, isLoading: isUsageLoading } = useQuery({
    queryKey: ["developer-usage"],
    queryFn: () => unwrap(api.GET("/developer/usage", { params: { query: { days: 30 } } })),
  });

  // 3. Mutation: Tạo khoá API mới
  const createKeyMutation = useMutation({
    mutationFn: async (name: string) => {
      return unwrap(
        api.POST("/developer/keys", {
          body: { name },
        }),
      );
    },
    onSuccess: (data) => {
      // Lưu lại đối tượng khoá vừa tạo để hiển thị giá trị secret key
      setCreatedKeyData(data);
      setNewKeyName("");
      // Làm mới danh sách khoá
      queryClient.invalidateQueries({ queryKey: ["developer-keys"] });
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // 4. Mutation: Thu hồi khoá API qua DELETE /developer/keys/:id
  const revokeKeyMutation = useMutation({
    mutationFn: async (keyId: string) => {
      return unwrap(
        api.DELETE("/developer/keys/{id}", {
          params: { path: { id: keyId } },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đã thu hồi khoá API thành công");
      queryClient.invalidateQueries({ queryKey: ["developer-keys"] });
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // Xử lý tạo khoá
  const handleCreateKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    createKeyMutation.mutate(newKeyName.trim());
  };

  // Sao chép khoá bí mật
  const handleCopyKey = () => {
    if (!createdKeyData?.key) return;
    navigator.clipboard.writeText(createdKeyData.key);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  // Tính tổng số lượt gọi trong 30 ngày
  const totalCalls = usagePoints?.items.reduce((sum, p) => sum + p.count, 0) ?? 0;
  // Tìm số lượt gọi cao nhất trong 1 ngày để vẽ biểu đồ cột tỷ lệ
  const maxCallInDay = Math.max(1, ...(usagePoints?.items.map((p) => p.count) ?? [1]));

  return (
    <div className="space-y-8">
      {/* Toast thông báo */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg bg-gray-900 px-4 py-2.5 text-lg text-white shadow-xl">
          {toastMessage}
        </div>
      )}

      {/* Tiêu đề trang & Nút xem tài liệu Swagger UI */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Cổng phát triển (Developer Console)</h2>
          <p className="text-lg text-gray-500 mt-1">
            Quản lý khoá API, theo dõi hạn mức sử dụng và tích hợp CloudDrive vào ứng dụng riêng của
            bạn.
          </p>
        </div>
        <Link
          to="/developer/docs"
          className="rounded-lg bg-gray-100 px-3.5 py-2 text-lg font-medium text-gray-700 hover:bg-gray-200 transition"
        >
          📖 Xem tài liệu Swagger API
        </Link>
      </div>

      {/* PHẦN 1: QUẢN LÝ KHOÁ API */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">Danh sách Khoá API</h3>
            <p className="text-lg text-gray-400 mt-0.5">
              Tối đa 5 khoá đang hoạt động mỗi tài khoản.
            </p>
          </div>
          <button
            onClick={() => {
              setCreatedKeyData(null);
              setIsCreateModalOpen(true);
            }}
            disabled={(keys?.items.length ?? 0) >= 5}
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-lg font-medium text-white hover:bg-blue-700 disabled:opacity-40 transition cursor-pointer"
          >
            + Tạo khoá mới
          </button>
        </div>

        {/* Bảng danh sách khoá */}
        {isKeysLoading ? (
          <p className="py-4 text-lg text-gray-500">Đang tải khoá API...</p>
        ) : keys?.items && keys.items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-lg">
              <thead className="border-b bg-gray-50 text-gray-500">
                <tr>
                  <th className="py-2.5 px-3">Tên khoá</th>
                  <th className="py-2.5 px-3">Tiền tố hiển thị</th>
                  <th className="py-2.5 px-3">Ngày tạo</th>
                  <th className="py-2.5 px-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {keys.items.map((k) => (
                  <tr key={k.id} className="hover:bg-gray-50">
                    <td className="py-2.5 px-3 font-medium text-gray-800">{k.name}</td>
                    <td className="py-2.5 px-3 font-mono text-gray-600">{k.prefix}••••••••</td>
                    <td className="py-2.5 px-3 text-gray-500">{formatDate(k.createdAt)}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => {
                          if (
                            window.confirm(
                              `Thu hồi khoá "${k.name}"? Ứng dụng dùng khoá này sẽ bị chặn ngay lập tức.`,
                            )
                          ) {
                            revokeKeyMutation.mutate(k.id);
                          }
                        }}
                        className="rounded px-2 py-1 text-lg text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        Thu hồi
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-4 text-lg text-gray-400 text-center">
            Bạn chưa có khoá API nào. Bấm "Tạo khoá mới" để bắt đầu.
          </p>
        )}
      </div>

      {/* PHẦN 2: THỐNG KÊ LƯỢT GỌI 30 NGÀY */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">
              Thống kê lưu lượng API (30 ngày)
            </h3>
            <p className="text-lg text-gray-400 mt-0.5">
              Hạn mức: 10 yêu cầu/giây, tối đa 10.000 yêu cầu/tháng.
            </p>
          </div>
          <div className="text-right">
            <span className="text-2xl font-bold text-blue-600">{totalCalls.toLocaleString()}</span>
            <span className="text-lg text-gray-500"> / 10.000 lượt gọi</span>
          </div>
        </div>

        {/* Biểu đồ cột mini trực quan hoá lượt gọi mỗi ngày */}
        {isUsageLoading ? (
          <p className="py-4 text-lg text-gray-500">Đang tải biểu đồ...</p>
        ) : usagePoints?.items && usagePoints.items.length > 0 ? (
          <div className="mt-4">
            <div className="flex h-36 items-end gap-1.5 border-b border-gray-200 pb-2">
              {usagePoints.items.map((pt, idx) => {
                const heightPercent = Math.max(8, Math.round((pt.count / maxCallInDay) * 100));
                return (
                  <div key={idx} className="group relative flex-1 flex flex-col items-center">
                    {/* Tooltip hiển thị số lượt khi hover */}
                    <div className="absolute -top-7 hidden rounded bg-gray-800 px-1.5 py-0.5 text-[10px] text-white group-hover:block whitespace-nowrap z-10">
                      {pt.date}: {pt.count} lượt
                    </div>
                    {/* Cột dữ liệu */}
                    <div
                      className="w-full rounded-t bg-blue-500 group-hover:bg-blue-600 transition"
                      style={{ height: `${heightPercent}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-gray-400">
              <span>{usagePoints.items[0]?.date}</span>
              <span>{usagePoints.items[usagePoints.items.length - 1]?.date}</span>
            </div>
          </div>
        ) : (
          <p className="py-6 text-lg text-gray-400 text-center">
            Chưa có dữ liệu gọi API trong 30 ngày qua.
          </p>
        )}
      </div>

      {/* PHẦN 3: HƯỚNG DẪN TÍCH HỢP SDK */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-800 mb-3">
          Tích hợp nhanh với JavaScript SDK
        </h3>
        <p className="text-lg text-gray-500 mb-3">Cài đặt gói thư viện chính thức từ npm:</p>
        <pre className="rounded-lg bg-gray-900 p-3 text-lg text-gray-200 font-mono mb-4 overflow-x-auto">
          npm install clouddrive-sdk
        </pre>
        <p className="text-lg text-gray-500 mb-2">Đoạn mã mẫu sử dụng trên Node.js:</p>
        <pre className="rounded-lg bg-gray-900 p-4 text-lg text-emerald-400 font-mono overflow-x-auto">
          {`import fs from "node:fs/promises";
import { CloudDrive } from "clouddrive-sdk";

// Khởi tạo client với API key của bạn
const cd = new CloudDrive({ apiKey: "cd_live_your_api_key_here" });

// Tải tệp lên thư mục /products với chế độ công khai
const fileBlob = await fs.openAsBlob("./hinh-anh.png");
const result = await cd.upload(fileBlob, {
  folder: "/products",
  visibility: "public"
});

console.log("URL ảnh công khai:", result.url);`}
        </pre>
      </div>

      {/* MODAL TẠO KHOÁ MỚI VÀ HIỂN THỊ SECRET KEY */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-gray-800 mb-3">
              {createdKeyData ? "Khoá API đã được tạo!" : "Tạo khoá API mới"}
            </h3>

            {createdKeyData ? (
              // Màn hình hiển thị secret key (chỉ xuất hiện 1 lần)
              <div className="space-y-4">
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-lg text-amber-800">
                  ⚠️ <strong>Quan trọng:</strong> Hãy sao chép và lưu trữ khoá này ở nơi an toàn
                  ngay bây giờ. Vì lý do bảo mật, bạn sẽ <strong>không bao giờ xem lại được</strong>{" "}
                  giá trị này sau khi đóng hộp thoại!
                </div>

                <div>
                  <label className="block text-lg font-semibold text-gray-600 mb-1">
                    Giá trị khoá API bí mật:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={createdKeyData.key}
                      className="w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-lg font-mono text-gray-800 select-all"
                    />
                    <button
                      onClick={handleCopyKey}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-lg font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                    >
                      {copiedKey ? "Đã chép ✓" : "Sao chép"}
                    </button>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => {
                      setIsCreateModalOpen(false);
                      setCreatedKeyData(null);
                    }}
                    className="rounded-lg bg-gray-100 px-4 py-2 text-lg font-medium text-gray-700 hover:bg-gray-200 cursor-pointer"
                  >
                    Tôi đã lưu khoá, đóng lại
                  </button>
                </div>
              </div>
            ) : (
              // Form nhập tên khoá
              <form onSubmit={handleCreateKey} className="space-y-4">
                <div>
                  <label className="block text-lg font-medium text-gray-700 mb-1">
                    Tên gợi nhớ cho khoá:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Backend Web App, Server Image Upload"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-lg text-gray-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="rounded-lg bg-gray-100 px-4 py-2 text-lg font-medium text-gray-700 hover:bg-gray-200 cursor-pointer"
                  >
                    Huỷ
                  </button>
                  <button
                    type="submit"
                    disabled={createKeyMutation.isPending}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-lg font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"
                  >
                    {createKeyMutation.isPending ? "Đang tạo..." : "Tạo khoá"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
