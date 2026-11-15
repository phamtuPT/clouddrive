// Nút bánh răng ở thanh trên: chọn ngôn ngữ và giao diện, giống menu cài đặt của web.
import { useEffect, useRef, useState } from "react";
import { Icon } from "@web/components/Icon";
import { useI18n, type Language } from "../lib/i18n";
import { useTheme, type Theme } from "../lib/theme";

const LANGS: { value: Language; label: string; code: string }[] = [
  { value: "vi", label: "Tiếng Việt", code: "VI" },
  { value: "en", label: "English", code: "EN" },
];

export function SettingsMenu() {
  const { lang, setLang } = useI18n();
  const { theme, setTheme } = useTheme();
  const vi = lang === "vi";
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const themes: { value: Theme; label: string; icon: "moon" | "sun" }[] = [
    { value: "dark", label: vi ? "Nền tối" : "Dark", icon: "moon" },
    { value: "light", label: vi ? "Nền sáng" : "Light", icon: "sun" },
  ];
  const option = (active: boolean) =>
    `flex cursor-pointer items-center gap-2 border px-2.5 py-2 text-left text-xs transition ${
      active
        ? "border-ink bg-muted/60 font-semibold text-ink"
        : "border-line text-ink-2 hover:bg-muted"
    }`;
  const title = vi ? "Cài đặt" : "Settings";

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`icon-btn h-8 w-8 border ${
          open ? "border-ink bg-muted text-ink" : "border-line-strong bg-surface"
        }`}
        title={title}
        aria-label={title}
        aria-expanded={open}
      >
        <Icon
          name="settings"
          size={16}
          className={`transition-transform duration-300 ${open ? "rotate-90" : ""}`}
        />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-50 mt-2 w-80 border border-line bg-surface p-4 shadow-xl select-none">
          <h4 className="mb-4 flex items-center gap-2 border-b border-line pb-3 text-sm font-semibold text-ink">
            <Icon name="settings" size={15} /> {title}
          </h4>
          <div className="space-y-4 text-sm">
            <div>
              <span className="label">{vi ? "Ngôn ngữ" : "Language"}</span>
              <div className="grid grid-cols-2 gap-2">
                {LANGS.map((l) => (
                  <button
                    key={l.value}
                    type="button"
                    onClick={() => setLang(l.value)}
                    className={option(lang === l.value)}
                  >
                    <span className="border border-current px-1 font-mono text-[10px]">
                      {l.code}
                    </span>
                    {l.label}
                    {lang === l.value && <Icon name="check" size={14} className="ml-auto" />}
                  </button>
                ))}
              </div>
            </div>
            <div className="border-t border-line pt-3">
              <span className="label">{vi ? "Chủ đề giao diện" : "Theme"}</span>
              <div className="grid grid-cols-2 gap-2">
                {themes.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setTheme(t.value)}
                    className={option(theme === t.value)}
                  >
                    <Icon name={t.icon} size={14} />
                    {t.label}
                    {theme === t.value && <Icon name="check" size={14} className="ml-auto" />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
