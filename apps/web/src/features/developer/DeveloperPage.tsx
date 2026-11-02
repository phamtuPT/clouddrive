// Import React và hook useState
import { useState } from "react";
// Import hook truy vấn và mutation từ TanStack Query
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
import { useI18n } from "../../lib/i18n";
/**
 * Trang bảng điều khiển dành cho Lập trình viên ("Developer") - Phụ trách: Lợi (T14b)
 * Quản lý khoá API, xem biểu đồ lượt gọi 30 ngày và hướng dẫn tích hợp SDK
 */
export function DeveloperPage() {
  const { t, lang } = useI18n();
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
    onError: (err: Error) =>
      showToast(`${lang === "vi" ? "Lỗi" : "Error"}: ${err.message}`),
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
      showToast(
        lang === "vi"
          ? "Đã thu hồi khoá API thành công"
          : "API key revoked successfully",
      );
      queryClient.invalidateQueries({ queryKey: ["developer-keys"] });
    },
    onError: (err: Error) =>
      showToast(`${lang === "vi" ? "Lỗi" : "Error"}: ${err.message}`),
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
        title={t("developer.title")}
        description={t("developer.subtitle")}
        actions={
          <a href={`${config.developersUrl}/docs`} className="btn btn-secondary">
            <Icon name="book" /> {lang === "vi" ? "Tài liệu API" : "API Docs"}
          </a>
        }
      />

      <div className="space-y-6">
        {/* Thẻ số liệu tổng quan */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label={t("developer.activeKeys")}
            value={activeKeys.length}
            sub={lang === "vi" ? "tối đa 5 khoá" : "max 5 keys"}
            icon="key"
          />
          <StatCard
            label={lang === "vi" ? "Lượt gọi 30 ngày" : "30-day calls"}
            value={totalCalls.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}
            sub={lang === "vi" ? "hạn mức 10.000 / tháng" : "quota 10,000 / month"}
            icon="code"
          />
          <StatCard
            label={lang === "vi" ? "Cao nhất một ngày" : "Peak daily calls"}
            value={peakDay.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}
            sub={lang === "vi" ? "lượt gọi" : "calls"}
            icon="arrowUp"
          />
          <StatCard
            label={lang === "vi" ? "Giới hạn tốc độ" : "Rate limit"}
            value="10"
            sub={lang === "vi" ? "yêu cầu / giây" : "req / sec"}
            icon="harddrive"
          />
        </div>

        {/* PHẦN 1: QUẢN LÝ KHOÁ API */}
        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="section-title text-base">{lang === "vi" ? "Khoá API" : "API Keys"}</h3>
              <p className="mt-0.5 text-xs text-ink-3">
                {lang === "vi"
                  ? "Tối đa 5 khoá đang hoạt động mỗi tài khoản."
                  : "Up to 5 active keys per account."}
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
              <Icon name="plus" size={14} /> {t("developer.createKeyBtn")}
            </button>
          </div>

          {/* Bảng danh sách khoá */}
          {isKeysLoading ? (
            <StatusLine
              loading={lang === "vi" ? "Đang tải khoá API..." : "Loading API keys..."}
            />
          ) : allKeys.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="table-head">
                  <tr>
                    <th className="px-5 py-2.5">{lang === "vi" ? "Tên khoá" : "Key Name"}</th>
                    <th className="px-5 py-2.5">{lang === "vi" ? "Tiền tố" : "Prefix"}</th>
                    <th className="px-5 py-2.5">{lang === "vi" ? "Ngày tạo" : "Created"}</th>
                    <th className="px-5 py-2.5 text-right">{t("common.actions")}</th>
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
                          <span
                            className="badge"
                            title={
                              lang === "vi"
                                ? `Thu hồi lúc ${formatDate(k.revokedAt)}`
                                : `Revoked at ${formatDate(k.revokedAt)}`
                            }
                          >
                            <Icon name="ban" size={11} /> {t("developer.revoked")}{" "}
                            {formatDate(k.revokedAt)}
                          </span>
                        ) : (
                          <button
                            onClick={async () => {
                              const ok = await dialog.confirm({
                                title: t("developer.revokeConfirm"),
                                icon: "key",
                                message: (
                                  <>
                                    {lang === "vi"
                                      ? `Ứng dụng dùng khoá "${k.name}" sẽ bị chặn ngay lập tức.`
                                      : `Apps using key "${k.name}" will be blocked immediately.`}
                                  </>
                                ),
                                confirmLabel: t("developer.revokeBtn"),
                                danger: true,
                              });
                              if (ok) revokeKeyMutation.mutate(k.id);
                            }}
                            className="btn btn-danger btn-sm"
                          >
                            {t("developer.revokeBtn")}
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
              {lang === "vi"
                ? 'Bạn chưa có khoá API nào. Bấm "Tạo khoá mới" để bắt đầu.'
                : 'You have no API keys yet. Click "Create new key" to get started.'}
            </p>
          )}
        </section>

        {/* PHẦN 2: THỐNG KÊ LƯỢT GỌI 30 NGÀY */}
        <section className="card p-5">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="section-title text-base">{t("developer.usageChartTitle")}</h3>
              <p className="mt-0.5 text-xs text-ink-3">
                {lang === "vi"
                  ? "Hạn mức: 10 yêu cầu/giây, tối đa 10.000 yêu cầu/tháng."
                  : "Rate limit: 10 req/s, up to 10,000 req/month."}
              </p>
            </div>
            <div className="text-right">
              <span className="font-display text-3xl font-extrabold tracking-tight text-ink tabular-nums">
                {totalCalls.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}
              </span>
              <span className="text-sm text-ink-3">
                {" "}
                / {lang === "vi" ? "10.000 lượt gọi" : "10,000 calls"}
              </span>
            </div>
          </div>

          {/* Biểu đồ cột mini trực quan hoá lượt gọi mỗi ngày */}
          {isUsageLoading ? (
            <StatusLine
              loading={lang === "vi" ? "Đang tải biểu đồ..." : "Loading chart data..."}
            />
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
                        {pt.date}: {pt.count} {lang === "vi" ? "lượt" : "calls"}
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
              {lang === "vi"
                ? "Chưa có dữ liệu gọi API trong 30 ngày qua."
                : "No API request traffic in the past 30 days."}
            </p>
          )}
        </section>

        {/* PHẦN 3: HƯỚNG DẪN TÍCH HỢP SDK */}
        <section className="grid gap-5 lg:grid-cols-[1fr_1.4fr] lg:items-start">
          <div className="card p-5">
            <h3 className="section-title text-base">{t("developer.codeSamplesTitle")}</h3>
            <p className="mt-1 mb-4 text-sm text-ink-2">
              {lang === "vi"
                ? "Một API key để tải tệp, tạo thư mục và chia sẻ từ ứng dụng của bạn."
                : "One API key to upload files, create folders, and share from your apps."}
            </p>
            <ul className="space-y-2">
              {(
                [
                  [
                    "code",
                    lang === "vi"
                      ? "RESTful API chuẩn với JSON response"
                      : "Standard RESTful API with JSON responses",
                  ],
                  [
                    "key",
                    lang === "vi"
                      ? "Xác thực bằng tiêu đề x-api-key"
                      : "Authenticated via x-api-key header",
                  ],
                  [
                    "upload",
                    lang === "vi"
                      ? "Tự chia mảnh tệp lớn tới 1 GB"
                      : "Auto chunking for large files up to 1 GB",
                  ],
                  [
                    "alert",
                    lang === "vi"
                      ? "Mã lỗi rõ ràng cho mọi trường hợp"
                      : "Explicit error codes for all failure modes",
                  ],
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
                code:
                  lang === "vi"
                    ? `import fs from "node:fs/promises";
import { CloudDrive } from "clouddrive-sdk";

// Khởi tạo client với API key của bạn
const cd = new CloudDrive({ apiKey: "cd_live_your_api_key_here" });

// Tải tệp lên thư mục /products với chế độ công khai
const fileBlob = await fs.openAsBlob("./hinh-anh.png");
const result = await cd.upload(fileBlob, {
  folder: "/products",
  visibility: "public"
});

console.log("URL ảnh công khai:", result.url);`
                    : `import fs from "node:fs/promises";
import { CloudDrive } from "clouddrive-sdk";

// Initialize client with your API key
const cd = new CloudDrive({ apiKey: "cd_live_your_api_key_here" });

// Upload file to /products folder with public visibility
const fileBlob = await fs.openAsBlob("./image.png");
const result = await cd.upload(fileBlob, {
  folder: "/products",
  visibility: "public"
});

console.log("Public image URL:", result.url);`,
              },
              {
                label: "cURL",
                code:
                  lang === "vi"
                    ? `# Liệt kê tệp ở thư mục gốc
curl "${config.apiUrl.replace(/\/v1$/, "")}/ext/v1/nodes?limit=10" \\
  -H "x-api-key: cd_live_your_api_key_here"`
                    : `# List files in root directory
curl "${config.apiUrl.replace(/\/v1$/, "")}/ext/v1/nodes?limit=10" \\
  -H "x-api-key: cd_live_your_api_key_here"`,
              },
              {
                label: "npm",
                code:
                  lang === "vi"
                    ? `# Cài đặt gói thư viện chính thức\nnpm install clouddrive-sdk`
                    : `# Install official SDK package\nnpm install clouddrive-sdk`,
              },
            ]}
          />
        </section>
      </div>

      {/* MODAL TẠO KHOÁ MỚI VÀ HIỂN THỊ SECRET KEY */}
      {isCreateModalOpen && (
        <Modal
          title={
            createdKeyData
              ? lang === "vi"
                ? "Khoá API đã được tạo"
                : "API Key Created"
              : t("developer.createKeyTitle")
          }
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
                {lang === "vi" ? "Tôi đã lưu khoá, đóng lại" : "I have saved the key, close"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="btn btn-secondary"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  form="create-key-form"
                  disabled={createKeyMutation.isPending}
                  className="btn btn-primary"
                >
                  {createKeyMutation.isPending
                    ? t("common.loading")
                    : t("developer.createKeySubmit")}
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
                  <strong>{lang === "vi" ? "Quan trọng:" : "Important:"}</strong>{" "}
                  {t("developer.keySecretWarning")}
                </span>
              </div>

              <div>
                <label className="label" htmlFor="created-key">
                  {lang === "vi" ? "Giá trị khoá API bí mật" : "Secret API Key Value"}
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
                    {copiedKey ? t("common.copied") : t("common.copy")}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            // Form nhập tên khoá
            <form id="create-key-form" onSubmit={handleCreateKey}>
              <label className="label" htmlFor="new-key-name">
                {lang === "vi" ? "Tên gợi nhớ cho khoá" : "Key Name"}
              </label>
              <input
                id="new-key-name"
                type="text"
                required
                placeholder={t("developer.keyNamePlaceholder")}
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
