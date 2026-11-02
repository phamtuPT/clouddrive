import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";

export type MenuItem =
  | {
      label: string;
      icon: IconName;
      onSelect: () => void;
      disabled?: boolean;
      /** Gợi ý ngắn bên phải hoặc lý do bị vô hiệu */
      hint?: string;
      danger?: boolean;
    }
  | "separator";

/**
 * Menu ngữ cảnh kiểu Google Drive: mở tại toạ độ chuột (chuột phải) hoặc dưới nút ⋮.
 * Tự lùi vào trong màn hình nếu tràn; đóng khi bấm ra ngoài, cuộn trang hoặc nhấn Esc.
 */
export function ContextMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    });
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const buttons = [
          ...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []),
        ];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = e.key === "ArrowDown" ? index + 1 : index - 1;
        buttons[(next + buttons.length) % buttons.length]?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-50 min-w-60 border border-line bg-surface py-1 shadow-xl"
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, index) =>
        item === "separator" ? (
          <div key={`sep-${index}`} className="my-1 h-px bg-line" role="separator" />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            title={item.disabled ? item.hint : undefined}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
            className={`flex w-full cursor-pointer items-center gap-3 px-3.5 py-2 text-left text-sm outline-none disabled:cursor-not-allowed disabled:opacity-40 ${
              item.danger
                ? "text-ink-2 hover:bg-ink hover:text-inverse focus:bg-ink focus:text-inverse"
                : "text-ink-2 hover:bg-muted hover:text-ink focus:bg-muted focus:text-ink"
            }`}
          >
            <Icon name={item.icon} size={15} />
            <span className="flex-1">{item.label}</span>
            {item.hint && !item.disabled && (
              <span className="font-mono text-[11px] text-ink-3">{item.hint}</span>
            )}
          </button>
        ),
      )}
    </div>
  );
}
