// Khoá API của một dự án (T14b, chuyển từ trang Developer của web): tạo (giá trị chỉ hiện một lần), thu hồi.
// Gọi /ext/v1 bằng khoá của dự án là thao tác trên kho tệp của dự án đó.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MAX_ACTIVE_API_KEYS, type ApiKey, type CreatedApiKey } from "@clouddrive/contracts";
import { Icon } from "@web/components/Icon";
import { Modal, StatusLine, useDialog } from "@web/components/ui";
import { formatDate } from "@web/lib/format";
import { useI18n } from "@web/lib/i18n";
import { api, unwrap } from "../api";

export const keysQuery = (projectId?: string) => ({
  queryKey: ["developer-keys", projectId ?? "all"],
  queryFn: () =>
    unwrap(api.GET("/developer/keys", { params: { query: projectId ? { projectId } : {} } })),
});

/** Bảng khoá (đang hoạt động trước, đã thu hồi sau) kèm nút thu hồi */
export function KeysTable({
  keys,
  onToast,
}: {
  keys: ApiKey[];
  onToast: (message: string) => void;
}) {
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const dialog = useDialog();
  const sorted = [...keys].sort(
    (a, b) => Number(Boolean(a.revokedAt)) - Number(Boolean(b.revokedAt)),
  );

  const revoke = useMutation({
    mutationFn: (id: string) =>
      unwrap(api.DELETE("/developer/keys/{id}", { params: { path: { id } } })),
    onSuccess: () => {
      onToast(lang === "vi" ? "Đã thu hồi khoá API" : "API key revoked");
      void queryClient.invalidateQueries({ queryKey: ["developer-keys"] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => onToast(err.message),
  });

  return (
    <div className="overflow-x-auto">
      {dialog.element}
      <table className="w-full text-left text-sm">
        <thead className="table-head">
          <tr>
            <th className="px-5 py-2.5">{lang === "vi" ? "Tên khoá" : "Key name"}</th>
            <th className="hidden px-5 py-2.5 sm:table-cell">
              {lang === "vi" ? "Tiền tố" : "Prefix"}
            </th>
            <th className="hidden px-5 py-2.5 md:table-cell">
              {lang === "vi" ? "Ngày tạo" : "Created"}
            </th>
            <th className="px-5 py-2.5 text-right">{t("common.actions")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sorted.map((k) => (
            <tr key={k.id} className={k.revokedAt ? "text-ink-3 opacity-60" : "hover:bg-muted/50"}>
              <td className="w-full max-w-0 px-5 py-3 font-medium text-ink sm:w-auto sm:max-w-none">
                <span className="flex items-center gap-2">
                  <Icon name="key" className="shrink-0 text-ink-3" />
                  <span className="min-w-0">
                    <span className="block truncate">{k.name}</span>
                    <span className="block truncate font-mono text-[11px] font-normal text-ink-3 sm:hidden">
                      {k.prefix}•••• · {formatDate(k.createdAt)}
                    </span>
                  </span>
                </span>
              </td>
              <td className="hidden px-5 py-3 font-mono text-xs text-ink-2 sm:table-cell">
                {k.prefix}••••••••
              </td>
              <td className="hidden px-5 py-3 whitespace-nowrap text-ink-2 tabular-nums md:table-cell">
                {formatDate(k.createdAt)}
              </td>
              <td className="px-5 py-3 text-right">
                {k.revokedAt ? (
                  <span className="badge" title={formatDate(k.revokedAt)}>
                    <Icon name="ban" size={11} /> {t("developer.revoked")}
                    <span className="hidden sm:inline">{formatDate(k.revokedAt)}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={revoke.isPending}
                    onClick={async () => {
                      const ok = await dialog.confirm({
                        title: t("developer.revokeConfirm"),
                        icon: "key",
                        message:
                          lang === "vi"
                            ? `Ứng dụng dùng khoá "${k.name}" sẽ bị chặn ngay lập tức.`
                            : `Apps using key "${k.name}" will be blocked immediately.`,
                        confirmLabel: t("developer.revokeBtn"),
                        danger: true,
                      });
                      if (ok) revoke.mutate(k.id);
                    }}
                    className="btn btn-danger btn-sm"
                    aria-label={t("developer.revokeBtn")}
                    title={t("developer.revokeBtn")}
                  >
                    <Icon name="ban" size={14} />
                    <span className="hidden sm:inline">{t("developer.revokeBtn")}</span>
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Khoá API của dự án: danh sách và tạo khoá mới */
export function KeysPanel({
  projectId,
  onToast,
}: {
  projectId: string;
  onToast: (message: string) => void;
}) {
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery(keysQuery(projectId));
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [copied, setCopied] = useState(false);

  const keys = data?.items ?? [];
  const active = keys.filter((k) => !k.revokedAt).length;

  const create = useMutation({
    mutationFn: (keyName: string) =>
      unwrap(api.POST("/developer/keys", { body: { name: keyName, projectId } })),
    onSuccess: (key) => {
      setCreated(key);
      setName("");
      void queryClient.invalidateQueries({ queryKey: ["developer-keys"] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (err: Error) => onToast(err.message),
  });

  const close = () => {
    setOpen(false);
    setCreated(null);
    setCopied(false);
  };

  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h3 className="section-title text-base">{lang === "vi" ? "Khoá API" : "API keys"}</h3>
          <p className="mt-0.5 text-xs text-ink-3">
            {lang === "vi"
              ? `Tối đa ${MAX_ACTIVE_API_KEYS} khoá đang hoạt động mỗi dự án. Mỗi môi trường (dev, staging, prod) nên dùng một khoá riêng.`
              : `Up to ${MAX_ACTIVE_API_KEYS} active keys per project. Use a separate key per environment (dev, staging, prod).`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={active >= MAX_ACTIVE_API_KEYS}
          className="btn btn-primary btn-sm"
        >
          <Icon name="plus" size={14} /> {t("developer.createKeyBtn")}
        </button>
      </div>

      {isLoading ? (
        <StatusLine loading={lang === "vi" ? "Đang tải khoá API..." : "Loading API keys..."} />
      ) : keys.length ? (
        <KeysTable keys={keys} onToast={onToast} />
      ) : (
        <p className="px-5 py-8 text-center text-sm text-ink-3">
          {lang === "vi"
            ? "Dự án chưa có khoá API. Tạo khoá để ứng dụng của bạn gọi API và SDK."
            : "This project has no API keys yet. Create one so your app can call the API and SDK."}
        </p>
      )}

      {open && (
        <Modal
          title={
            created
              ? lang === "vi"
                ? "Khoá API đã được tạo"
                : "API key created"
              : t("developer.createKeyTitle")
          }
          icon="key"
          onClose={close}
          footer={
            created ? (
              <button type="button" onClick={close} className="btn btn-primary">
                {lang === "vi" ? "Tôi đã lưu khoá, đóng lại" : "I have saved the key"}
              </button>
            ) : (
              <>
                <button type="button" onClick={close} className="btn btn-secondary">
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  form="create-key-form"
                  disabled={create.isPending}
                  className="btn btn-primary"
                >
                  {create.isPending ? t("common.loading") : t("developer.createKeySubmit")}
                </button>
              </>
            )
          }
        >
          {created ? (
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
                  {lang === "vi" ? "Giá trị khoá API bí mật" : "Secret API key"}
                </label>
                <div className="flex gap-2">
                  <input
                    id="created-key"
                    type="text"
                    readOnly
                    value={created.key}
                    className="field bg-muted font-mono text-xs select-all"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(created.key);
                      setCopied(true);
                    }}
                    className="btn btn-primary"
                  >
                    <Icon name={copied ? "check" : "copy"} />
                    {copied ? t("common.copied") : t("common.copy")}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form
              id="create-key-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) create.mutate(name.trim());
              }}
            >
              <label className="label" htmlFor="new-key-name">
                {lang === "vi" ? "Tên gợi nhớ cho khoá" : "Key name"}
              </label>
              <input
                id="new-key-name"
                type="text"
                required
                autoFocus
                maxLength={64}
                placeholder={
                  lang === "vi" ? "Ví dụ: Website - production" : "e.g. Website - production"
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field"
              />
            </form>
          )}
        </Modal>
      )}
    </section>
  );
}
