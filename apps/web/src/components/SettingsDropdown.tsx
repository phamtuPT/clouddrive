import { useState, useEffect, useRef } from "react";
import { Icon } from "./Icon";
import { Modal } from "./ui";
import { useI18n, type Language } from "../lib/i18n";
import { useTheme, type Theme } from "../lib/theme";

const NOTIF_KEY = "cd_notifications";

const LANGS: { value: Language; label: string; code: string }[] = [
  { value: "vi", label: "Tiếng Việt", code: "VI" },
  { value: "en", label: "English", code: "EN" },
];

/**
 * Nút icon bánh răng và dropdown menu cài đặt.
 * Hỗ trợ chọn Ngôn ngữ (VI/EN), Chủ đề giao diện (Tối/Sáng), và các tùy chọn phụ trợ.
 */
export function SettingsDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // Hook quản lý Ngôn ngữ & Đa ngôn ngữ (i18n)
  const { lang, setLang, t } = useI18n();

  // Hook quản lý Chủ đề giao diện (Theme)
  const { theme, setTheme } = useTheme();

  // Trạng thái Thông báo tải lên
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    try {
      const val = localStorage.getItem(NOTIF_KEY);
      return val !== null ? val === "true" : true;
    } catch {
      return true;
    }
  });

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Xử lý chuyển đổi thông báo
  const handleToggleNotification = () => {
    const nextVal = !notificationsEnabled;
    setNotificationsEnabled(nextVal);
    try {
      localStorage.setItem(NOTIF_KEY, String(nextVal));
    } catch {
      // bỏ qua
    }
  };

  // Đóng dropdown khi click bên ngoài hoặc bấm phím Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const THEMES: { value: Theme; label: string; icon: "moon" | "sun" }[] = [
    { value: "dark", label: t("settings.themeDark"), icon: "moon" },
    { value: "light", label: t("settings.themeLight"), icon: "sun" },
  ];

  const SHORTCUTS: [string, string][] = [
    [t("settings.shortcutClose"), "Esc"],
    [t("settings.shortcutRefresh"), "F5"],
    [t("settings.shortcutDragDrop"), lang === "vi" ? "Kéo tệp vào Drive" : "Drag files to Drive"],
    [t("settings.shortcutMultiSelect"), "Ctrl / ⌘ + Click"],
  ];

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`icon-btn h-9 w-9 border ${
          isOpen ? "border-ink bg-muted text-ink" : "border-line-strong bg-surface"
        }`}
        title={t("settings.triggerTitle")}
        aria-label={t("settings.triggerTitle")}
        aria-expanded={isOpen}
      >
        <Icon
          name="settings"
          size={17}
          className={`transition-transform duration-300 ${isOpen ? "rotate-90" : ""}`}
        />
      </button>

      {/* DROPDOWN MENU CÀI ĐẶT */}
      {isOpen && (
        <div className="absolute top-full right-0 z-50 mt-2 w-80 rounded-xl border border-line bg-surface p-4 shadow-xl select-none">
          {/* Header dropdown */}
          <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Icon name="settings" /> {t("settings.title")}
            </h4>
            <span className="badge">v0.1.0</span>
          </div>

          <div className="space-y-4 text-sm">
            {/* 1. Ngôn ngữ (Language) */}
            <div>
              <span className="label">{t("settings.language")}</span>
              <div className="grid grid-cols-2 gap-2">
                {LANGS.map((l) => (
                  <button
                    key={l.value}
                    type="button"
                    onClick={() => setLang(l.value)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                      lang === l.value
                        ? "border-ink font-semibold text-ink bg-muted/60"
                        : "border-line text-ink-2 hover:bg-muted"
                    }`}
                  >
                    <span className="rounded border border-current px-1 font-mono text-[10px]">
                      {l.code}
                    </span>
                    {l.label}
                    {lang === l.value && <Icon name="check" size={14} className="ml-auto" />}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Chủ đề giao diện (Theme: Nền tối / Nền sáng) */}
            <div className="border-t border-line pt-3">
              <span className="label">{t("settings.theme")}</span>
              <div className="grid grid-cols-2 gap-2">
                {THEMES.map((th) => (
                  <button
                    key={th.value}
                    type="button"
                    onClick={() => setTheme(th.value)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                      theme === th.value
                        ? "border-ink font-semibold text-ink bg-muted/60"
                        : "border-line text-ink-2 hover:bg-muted"
                    }`}
                  >
                    <Icon name={th.icon} size={14} />
                    {th.label}
                    {theme === th.value && <Icon name="check" size={14} className="ml-auto" />}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Tùy chọn phụ trợ khác */}
            <div className="space-y-2 border-t border-line pt-3">
              {/* Toggle thông báo */}
              <div className="flex items-center justify-between gap-3 px-1 py-1">
                <div>
                  <p className="text-sm font-medium text-ink">{t("settings.notifications")}</p>
                  <p className="text-xs text-ink-3">{t("settings.notificationsDesc")}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsEnabled}
                  onClick={handleToggleNotification}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer border transition-colors ${
                    notificationsEnabled ? "border-ink bg-ink" : "border-line-strong bg-muted"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-3.5 w-3.5 shadow-sm transition-transform ${
                      notificationsEnabled ? "translate-x-4 bg-inverse" : "bg-ink-3"
                    }`}
                  />
                </button>
              </div>

              {/* Phím tắt nhanh */}
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setShowShortcutsModal(true);
                }}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-1 py-2 text-left text-sm text-ink hover:bg-muted"
              >
                <Icon name="keyboard" /> {t("settings.shortcuts")}
                <Icon name="chevronRight" className="ml-auto text-ink-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PHÍM TẮT NHANH */}
      {showShortcutsModal && (
        <Modal
          title={t("settings.shortcutsTitle")}
          icon="keyboard"
          size="sm"
          onClose={() => setShowShortcutsModal(false)}
          footer={
            <button
              type="button"
              onClick={() => setShowShortcutsModal(false)}
              className="btn btn-primary w-full"
            >
              {t("common.understood")}
            </button>
          }
        >
          <div className="divide-y divide-line text-sm">
            {SHORTCUTS.map(([action, key]) => (
              <div key={action} className="flex items-center justify-between py-2.5">
                <span className="text-ink-2">{action}</span>
                <kbd className="rounded border border-line-strong bg-muted px-2 py-0.5 font-mono text-[11px] text-ink">
                  {key}
                </kbd>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
