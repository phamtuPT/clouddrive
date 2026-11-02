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
import { Icon } from "../../components/Icon";
import {
  CodeWindow,
  Modal,
  PageHeader,
  StatCard,
  StatusLine,
  Toast,
  useDialog,
} from "../../components/ui";
import { config } from "../../config";
/**
 * Trang bảng điều khiển dành cho Lập trình viên ("Developer") - Phụ trách: Lợi (T14b)
 * Quản lý khoá API, xem biểu đồ lượt gọi 30 ngày và hướng dẫn tích hợp SDK
 */
export function DeveloperPage() {
  // Client quản lý cache
  const queryClient = useQueryClient();
  const dialog = useDialog();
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
  // Khoá đã thu hồi vẫn được API trả về (giữ thống kê) — chỉ khoá chưa thu hồi mới tính là hoạt động
  const allKeys = [...(keys?.items ?? [])].sort(
    (a, b) => Number(Boolean(a.revokedAt)) - Number(Boolean(b.revokedAt)),
  );
  const activeKeys = allKeys.filter((k) => !k.revokedAt);
  const totalCalls = usagePoints?.items.reduce((sum, p) => sum + p.count, 0) ?? 0;
  // Tìm số lượt gọi cao nhất trong 1 ngày để vẽ biểu đồ cột tỷ lệ
  const peakDay = Math.max(0, ...(usagePoints?.items.map((p) => p.count) ?? []));
  // Mẫu số của biểu đồ không được bằng 0 (chưa có lượt gọi nào)
  const chartMax = Math.max(1, peakDay);

  return (
    <div>
      {dialog.element}
      {/* Toast thông báo */}
      <Toast message={toastMessage} />

      {/* Tiêu đề trang & Nút xem tài liệu API */}
      <PageHeader
        title="Developer Console"
        description="Quản lý khoá API, theo dõi hạn mức sử dụng và tích hợp CloudDrive vào ứng dụng riêng của bạn."
        actions={
          <Link to="/developer/docs" className="btn btn-secondary">
            <Icon name="book" /> Tài liệu API
          </Link>
        }
      />

      <div className="space-y-6">
        {/* Thẻ số liệu tổng quan */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Khoá API hoạt động"
            value={activeKeys.length}
            sub="tối đa 5 khoá"
            icon="key"
          />
          <StatCard
            label="Lượt gọi 30 ngày"
            value={totalCalls.toLocaleString("vi-VN")}
            sub="hạn mức 10.000 / tháng"
            icon="code"
          />
          <StatCard
            label="Cao nhất một ngày"
            value={peakDay.toLocaleString("vi-VN")}
            sub="lượt gọi"
            icon="arrowUp"
          />
          <StatCard label="Giới hạn tốc độ" value="10" sub="yêu cầu / giây" icon="harddrive" />
        </div>

        {/* PHẦN 1: QUẢN LÝ KHOÁ API */}
        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="section-title text-base">Khoá API</h3>
              <p className="mt-0.5 text-xs text-ink-3">
                Tối đa 5 khoá đang hoạt động mỗi tài khoản.
              </p>
            </div>
            <button
              onClick={() => {
                setCreatedKeyData(null);
                setIsCreateModalOpen(true);
              }}
              disabled={activeKeys.length >= 5}
              className="btn btn-primary btn-sm"
            >
              <Icon name="plus" size={14} /> Tạo khoá mới
            </button>
          </div>

          {/* Bảng danh sách khoá */}
          {isKeysLoading ? (
            <StatusLine loading="Đang tải khoá API..." />
          ) : allKeys.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="table-head">
                  <tr>
                    <th className="px-5 py-2.5">Tên khoá</th>
                    <th className="px-5 py-2.5">Tiền tố</th>
                    <th className="px-5 py-2.5">Ngày tạo</th>
                    <th className="px-5 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {allKeys.map((k) => (
                    <tr
                      key={k.id}
                      className={k.revokedAt ? "text-ink-3 opacity-60" : "hover:bg-muted/50"}
                    >
                      <td className="px-5 py-3 font-medium text-ink">
                        <span className="flex items-center gap-2">
                          <Icon name="key" className="text-ink-3" />
                          {k.name}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-ink-2">{k.prefix}••••••••</td>
                      <td className="px-5 py-3 whitespace-nowrap text-ink-2 tabular-nums">
                        {formatDate(k.createdAt)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {k.revokedAt ? (
                          <span className="badge" title={`Thu hồi lúc ${formatDate(k.revokedAt)}`}>
                            <Icon name="ban" size={11} /> Đã thu hồi {formatDate(k.revokedAt)}
                          </span>
                        ) : (
                          <button
                            onClick={async () => {
                              const ok = await dialog.confirm({
                                title: "Thu hồi khoá API?",
                                icon: "key",
                                message: (
                                  <>Ứng dụng dùng khoá "{k.name}" sẽ bị chặn ngay lập tức.</>
                                ),
                                confirmLabel: "Thu hồi",
                                danger: true,
                              });
                              if (ok) revokeKeyMutation.mutate(k.id);
                            }}
                            className="btn btn-danger btn-sm"
                          >
                            Thu hồi
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-ink-3">
              Bạn chưa có khoá API nào. Bấm "Tạo khoá mới" để bắt đầu.
            </p>
          )}
        </section>

        {/* PHẦN 2: THỐNG KÊ LƯỢT GỌI 30 NGÀY */}
        <section className="card p-5">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="section-title text-base">Lưu lượng API · 30 ngày</h3>
              <p className="mt-0.5 text-xs text-ink-3">
                Hạn mức: 10 yêu cầu/giây, tối đa 10.000 yêu cầu/tháng.
              </p>
            </div>
            <div className="text-right">
              <span className="font-display text-3xl font-extrabold tracking-tight text-ink tabular-nums">
                {totalCalls.toLocaleString("vi-VN")}
              </span>
              <span className="text-sm text-ink-3"> / 10.000 lượt gọi</span>
            </div>
          </div>

          {/* Biểu đồ cột mini trực quan hoá lượt gọi mỗi ngày */}
          {isUsageLoading ? (
            <StatusLine loading="Đang tải biểu đồ..." />
          ) : usagePoints?.items && usagePoints.items.length > 0 ? (
            <div>
              <div className="flex h-40 items-end gap-1 border-b border-line-strong">
                {usagePoints.items.map((pt, idx) => {
                  const heightPercent = Math.max(2, Math.round((pt.count / chartMax) * 100));
                  return (
                    <div
                      key={idx}
                      className="group relative flex h-full flex-1 flex-col items-center justify-end"
                    >
                      {/* Tooltip hiển thị số lượt khi hover */}
                      <div className="pointer-events-none absolute -top-8 z-10 hidden rounded bg-ink px-2 py-1 text-[11px] whitespace-nowrap text-inverse group-hover:block">
                        {pt.date}: {pt.count} lượt
                      </div>
                      {/* Cột dữ liệu */}
                      <div
                        className="w-full rounded-t-sm bg-ink/80 transition group-hover:bg-ink"
                        style={{ height: `${heightPercent}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between font-mono text-[11px] text-ink-3">
                <span>{usagePoints.items[0]?.date}</span>
                <span>{usagePoints.items[usagePoints.items.length - 1]?.date}</span>
              </div>
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-ink-3">
              Chưa có dữ liệu gọi API trong 30 ngày qua.
            </p>
          )}
        </section>

        {/* PHẦN 3: HƯỚNG DẪN TÍCH HỢP SDK */}
        <section className="grid gap-5 lg:grid-cols-[1fr_1.4fr] lg:items-start">
          <div className="card p-5">
            <h3 className="section-title text-base">Tích hợp nhanh với SDK</h3>
            <p className="mt-1 mb-4 text-sm text-ink-2">
              Một API key để tải tệp, tạo thư mục và chia sẻ từ ứng dụng của bạn.
            </p>
            <ul className="space-y-2">
              {(
                [
                  ["code", "RESTful API chuẩn với JSON response"],
                  ["key", "Xác thực bằng tiêu đề x-api-key"],
                  ["upload", "Tự chia mảnh tệp lớn tới 1 GB"],
                  ["alert", "Mã lỗi rõ ràng cho mọi trường hợp"],
                ] as const
              ).map(([icon, text]) => (
                <li
                  key={text}
                  className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-sm text-ink"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-ink-2">
                    <Icon name={icon} size={14} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <CodeWindow
            tabs={[
              {
                label: "Node.js",
                code: `import fs from "node:fs/promises";
import { CloudDrive } from "clouddrive-sdk";

// Khởi tạo client với API key của bạn
const cd = new CloudDrive({ apiKey: "cd_live_your_api_key_here" });

// Tải tệp lên thư mục /products với chế độ công khai
const fileBlob = await fs.openAsBlob("./hinh-anh.png");
const result = await cd.upload(fileBlob, {
  folder: "/products",
  visibility: "public"
});

console.log("URL ảnh công khai:", result.url);`,
              },
              {
                label: "cURL",
                code: `# Liệt kê tệp ở thư mục gốc
curl "${config.apiUrl.replace(/\/v1$/, "")}/ext/v1/nodes?limit=10" \\
  -H "x-api-key: cd_live_your_api_key_here"`,
              },
              {
                label: "npm",
                code: `# Cài đặt gói thư viện chính thức\nnpm install clouddrive-sdk`,
              },
            ]}
          />
        </section>
      </div>

      {/* MODAL TẠO KHOÁ MỚI VÀ HIỂN THỊ SECRET KEY */}
      {isCreateModalOpen && (
        <Modal
          title={createdKeyData ? "Khoá API đã được tạo" : "Tạo khoá API mới"}
          icon="key"
          onClose={() => {
            setIsCreateModalOpen(false);
            setCreatedKeyData(null);
          }}
          footer={
            createdKeyData ? (
              <button
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setCreatedKeyData(null);
                }}
                className="btn btn-primary"
              >
                Tôi đã lưu khoá, đóng lại
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="btn btn-secondary"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  form="create-key-form"
                  disabled={createKeyMutation.isPending}
                  className="btn btn-primary"
                >
                  {createKeyMutation.isPending ? "Đang tạo..." : "Tạo khoá"}
                </button>
              </>
            )
          }
        >
          {createdKeyData ? (
            // Màn hình hiển thị secret key (chỉ xuất hiện 1 lần)
            <div className="space-y-4">
              <div className="alert alert-error">
                <Icon name="alert" className="mt-0.5" />
                <span className="font-normal">
                  <strong>Quan trọng:</strong> Hãy sao chép và lưu trữ khoá này ở nơi an toàn ngay
                  bây giờ. Vì lý do bảo mật, bạn sẽ <strong>không bao giờ xem lại được</strong> giá
                  trị này sau khi đóng hộp thoại!
                </span>
              </div>

              <div>
                <label className="label" htmlFor="created-key">
                  Giá trị khoá API bí mật
                </label>
                <div className="flex gap-2">
                  <input
                    id="created-key"
                    type="text"
                    readOnly
                    value={createdKeyData.key}
                    className="field bg-muted font-mono text-xs select-all"
                  />
                  <button onClick={handleCopyKey} className="btn btn-primary">
                    <Icon name={copiedKey ? "check" : "copy"} />
                    {copiedKey ? "Đã chép" : "Sao chép"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            // Form nhập tên khoá
            <form id="create-key-form" onSubmit={handleCreateKey}>
              <label className="label" htmlFor="new-key-name">
                Tên gợi nhớ cho khoá
              </label>
              <input
                id="new-key-name"
                type="text"
                required
                placeholder="Ví dụ: Backend Web App, Server Image Upload"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                className="field"
              />
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
