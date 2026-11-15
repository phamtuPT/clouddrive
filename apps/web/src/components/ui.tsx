import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "./Icon";
import { useI18n } from "../lib/i18n";

/** Thẻ số liệu kiểu dashboard: nhãn + icon phía trên, con số lớn, chú thích nhỏ */
export function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  icon: IconName;
}) {
  return (
    <div className="card p-5 transition hover:border-line-strong">
      <div className="flex items-start justify-between gap-2 font-display text-[11px] font-semibold tracking-[0.12em] text-ink-2 uppercase">
        {label}
        <Icon name={icon} className="text-ink-3" />
      </div>
      <p className="mt-4 font-display text-4xl font-extrabold tracking-tight text-ink tabular-nums">
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-ink-3">{sub}</p>}
    </div>
  );
}

// Tô màu đơn sắc cho code: chuỗi sáng nhất, chú thích mờ nhất, phần còn lại ở giữa.
// tail (vd. con trỏ đang gõ) được gắn vào cuối dòng cuối cùng.
function highlight(code: string, tail?: ReactNode) {
  const lines = code.split("\n");
  return lines.map((line, i) => {
    const end = i === lines.length - 1 ? tail : null;
    const trimmed = line.trimStart();
    if (trimmed.startsWith("//") || trimmed.startsWith("#"))
      return (
        <div key={i} className="text-white/35 italic">
          {line || (end ? "" : " ")}
          {end}
        </div>
      );
    return (
      <div key={i}>
        {line.split(/("(?:[^"\\]|\\.)*")/).map((part, j) =>
          part.startsWith('"') ? (
            <span key={j} className="text-white">
              {part}
            </span>
          ) : (
            <span key={j} className="text-white/65">
              {part}
            </span>
          ),
        )}
        {!line && !end && " "}
        {end}
      </div>
    );
  });
}

/** Số ký tự đã "gõ" của code: tăng dần mỗi khi code đổi; tắt hiệu ứng (hoặc người dùng giảm chuyển động) thì hiện hết */
function useTyping(code: string, enabled: boolean) {
  const [typed, setTyped] = useState(enabled ? 0 : code.length);
  useEffect(() => {
    if (!enabled || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTyped(code.length);
      return;
    }
    setTyped(0);
    const timer = setInterval(() => {
      setTyped((n) => {
        if (n >= code.length) {
          clearInterval(timer);
          return n;
        }
        // Gõ liền cả khoảng trắng thụt đầu dòng cho đỡ chậm
        const next = code.slice(n).match(/^\n?[ \t]+/)?.[0].length ?? 1;
        return n + next;
      });
    }, 22);
    return () => clearInterval(timer);
  }, [code, enabled]);
  return Math.min(typed, code.length);
}

/**
 * Khung code kiểu cửa sổ terminal (luôn nền đen) với các tab ngôn ngữ và nút sao chép.
 * typing: gõ lần lượt từng ký tự mỗi khi mở hoặc đổi tab, kèm con trỏ nhấp nháy; gõ xong một tab thì
 * nghỉ chút rồi tự sang tab kế, xoay vòng cho tới khi người dùng tự bấm chọn một tab.
 */
export function CodeWindow({
  tabs,
  maxHeight,
  typing = false,
}: {
  tabs: { label: string; code: string }[];
  maxHeight?: string;
  typing?: boolean;
}) {
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState(false);
  const current = tabs[Math.min(active, tabs.length - 1)];
  const typed = useTyping(current?.code ?? "", typing);
  const done = Boolean(current) && typed >= (current?.code.length ?? 0);

  useEffect(() => {
    if (!typing || picked || !done || tabs.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setActive((a) => (a + 1) % tabs.length), 2500);
    return () => clearTimeout(timer);
  }, [typing, picked, done, tabs.length]);

  if (!current) return null;

  const copy = () => {
    navigator.clipboard.writeText(current.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-black shadow-lg">
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-2.5">
        <div className="flex gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
        </div>
        <div className="flex gap-1">
          {tabs.map((t, i) => (
            <button
              key={t.label}
              type="button"
              onClick={() => {
                setActive(i);
                setPicked(true);
              }}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-mono text-xs transition ${
                i === active ? "bg-white/15 text-white" : "text-white/50 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={copy}
          className="ml-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-white/50 transition hover:bg-white/10 hover:text-white"
          aria-label="Sao chép"
          title="Sao chép"
        >
          <Icon name={copied ? "check" : "copy"} size={14} />
        </button>
      </div>
      <pre
        className="overflow-auto p-4 font-mono text-[13px] leading-relaxed"
        style={maxHeight ? { maxHeight } : undefined}
      >
        {typing ? (
          // Bản đầy đủ ẩn giữ sẵn chiều cao khung, bản đang gõ chồng lên trên nên khung không nhảy
          <code className="grid">
            <span className="invisible [grid-area:1/1]">{highlight(current.code)}</span>
            <span className="[grid-area:1/1]" aria-label={current.code}>
              {highlight(
                current.code.slice(0, typed),
                <span className="animate-pulse text-white" aria-hidden="true">
                  ▌
                </span>,
              )}
            </span>
          </code>
        ) : (
          <code>{highlight(current.code)}</code>
        )}
      </pre>
    </div>
  );
}

/** Tiêu đề trang: tên, mô tả ngắn và vùng nút hành động bên phải */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-extrabold tracking-tight text-ink md:text-4xl">{title}</h2>
          {description && (
            <p className="mt-3 max-w-2xl border-l-2 border-ink pl-3 text-sm text-ink-2">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="dotted-rule mt-6" />
    </div>
  );
}

/** Khung trống có viền nét đứt khi danh sách rỗng */
export function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: IconName;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-line-strong px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center border border-line bg-surface text-ink-2">
        <Icon name={icon} size={22} />
      </div>
      <p className="text-sm font-medium text-ink">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-sm text-ink-3">{hint}</p>}
    </div>
  );
}

/** Dòng trạng thái đang tải / lỗi dùng chung */
export function StatusLine({ loading, error }: { loading?: string | false; error?: Error | null }) {
  const { lang } = useI18n();
  if (error)
    return (
      <div className="alert alert-error my-6">
        <Icon name="alert" className="mt-0.5" />
        <span>
          {lang === "vi" ? "Lỗi: " : "Error: "}
          {error.message}
        </span>
      </div>
    );
  if (loading)
    return (
      <p className="flex items-center justify-center gap-2 py-12 text-sm text-ink-3">
        <Icon name="loader" /> {loading}
      </p>
    );
  return null;
}

/** Thông báo nổi góc dưới màn hình */
export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 z-[60] flex max-w-sm items-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm text-inverse shadow-lg"
    >
      <Icon name="info" />
      {message}
    </div>
  );
}

/** Hộp thoại: lớp phủ đen mờ, đóng bằng phím Esc hoặc nút ✕ */
export function Modal({
  title,
  icon,
  onClose,
  children,
  footer,
  size = "md",
}: {
  title: ReactNode;
  icon?: IconName;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const width = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-2xl", xl: "max-w-4xl" }[size];

  // Render thẳng vào <body>: nếu Modal nằm trong phần tử có backdrop-filter/transform (vd. header dùng
  // backdrop-blur), "fixed inset-0" sẽ chỉ phủ phần tử đó và hộp thoại bị cắt mất phần trên.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[90vh] w-full ${width} flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h3 className="flex min-w-0 items-center gap-2 text-base font-semibold text-ink">
            {icon && <Icon name={icon} size={18} />}
            <span className="truncate">{title}</span>
          </h3>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Đóng">
            <Icon name="x" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-line bg-muted/40 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export type PromptOptions = {
  title: string;
  label?: string;
  initial?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  icon?: IconName;
  /** Bôi đen phần tên trước phần mở rộng (đổi tên tệp như Drive) */
  selectStem?: boolean;
  /** Trả về thông báo lỗi khi giá trị không hợp lệ */
  validate?: (value: string) => string | null;
};
export type ConfirmOptions = {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  icon?: IconName;
};
type DialogState =
  | ({ kind: "prompt"; resolve: (value: string | null) => void } & PromptOptions)
  | ({ kind: "confirm"; resolve: (ok: boolean) => void } & ConfirmOptions);

/**
 * Hộp thoại nhập / xác nhận theo giao diện của trang, thay cho window.prompt / window.confirm của trình duyệt.
 * Dùng: const dialog = useDialog(); … const name = await dialog.prompt({ title: "Thư mục mới" }); … {dialog.element}
 */
export function useDialog() {
  const [state, setState] = useState<DialogState | null>(null);
  const prompt = useCallback(
    (options: PromptOptions) =>
      new Promise<string | null>((resolve) => setState({ kind: "prompt", resolve, ...options })),
    [],
  );
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setState({ kind: "confirm", resolve, ...options })),
    [],
  );
  const element = state ? (
    state.kind === "prompt" ? (
      <PromptDialog
        options={state}
        onDone={(value) => {
          setState(null);
          state.resolve(value);
        }}
      />
    ) : (
      <ConfirmDialog
        options={state}
        onDone={(ok) => {
          setState(null);
          state.resolve(ok);
        }}
      />
    )
  ) : null;
  return { prompt, confirm, element };
}

function PromptDialog({
  options,
  onDone,
}: {
  options: PromptOptions;
  onDone: (value: string | null) => void;
}) {
  const { t, lang } = useI18n();
  const [value, setValue] = useState(options.initial ?? "");
  const [touched, setTouched] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    const dot = options.selectStem ? el.value.lastIndexOf(".") : -1;
    el.setSelectionRange(0, dot > 0 ? dot : el.value.length);
  }, [options.selectStem]);

  const trimmed = value.trim();
  const emptyError = lang === "vi" ? "Tên không được để trống" : "Name cannot be empty";
  const error = !trimmed ? emptyError : (options.validate?.(trimmed) ?? null);
  const submit = () => {
    setTouched(true);
    if (!error) onDone(trimmed);
  };

  return (
    <Modal
      title={options.title}
      icon={options.icon}
      size="sm"
      onClose={() => onDone(null)}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={() => onDone(null)}>
            {options.cancelLabel ?? t("common.cancel")}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={submit}
            disabled={touched && !!error}
          >
            {options.confirmLabel ?? (lang === "vi" ? "Tạo" : "Confirm")}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {options.label && (
          <label htmlFor="cd-prompt" className="mb-2 block text-sm text-ink-2">
            {options.label}
          </label>
        )}
        <input
          id="cd-prompt"
          ref={inputRef}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setTouched(true);
          }}
          className="field"
          autoComplete="off"
          spellCheck={false}
        />
        {touched && error && <p className="mt-2 text-xs text-ink-2">{error}</p>}
      </form>
    </Modal>
  );
}

function ConfirmDialog({
  options,
  onDone,
}: {
  options: ConfirmOptions;
  onDone: (ok: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => okRef.current?.focus(), []);
  return (
    <Modal
      title={options.title}
      icon={options.icon}
      size="sm"
      onClose={() => onDone(false)}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={() => onDone(false)}>
            {options.cancelLabel ?? t("common.cancel")}
          </button>
          <button
            ref={okRef}
            type="button"
            className={`btn ${options.danger ? "btn-danger" : "btn-primary"}`}
            onClick={() => onDone(true)}
          >
            {options.confirmLabel ??
              (options.danger
                ? lang === "vi"
                  ? "Xoá"
                  : "Delete"
                : lang === "vi"
                  ? "Đồng ý"
                  : "OK")}
          </button>
        </>
      }
    >
      <div className="text-sm leading-relaxed text-ink-2">{options.message}</div>
    </Modal>
  );
}
