import { useState, useEffect, useRef } from "react";

// Khóa lưu cài đặt vào LocalStorage
const THEME_KEY = "cd_theme";
const LANG_KEY = "cd_lang";
const NOTIF_KEY = "cd_notifications";

type ThemeMode = "light" | "dark" | "system";
type Language = "vi" | "en";

/**
 * Thành phần nút icon bánh răng (Settings gear icon) và dropdown menu cài đặt (khoanh vàng).
 * Hỗ trợ chuyển đổi Theme (Sáng/Tối), Ngôn ngữ, và các tùy chọn phụ trợ (Thông báo, Phím tắt).
 */
export function SettingsDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // Trạng thái Theme
  const [theme, setTheme] = useState<ThemeMode>(() => {
    return (localStorage.getItem(THEME_KEY) as ThemeMode) || "light";
  });

  // Trạng thái Ngôn ngữ
  const [lang, setLang] = useState<Language>(() => {
    return (localStorage.getItem(LANG_KEY) as Language) || "vi";
  });

  // Trạng thái Thông báo
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    const val = localStorage.getItem(NOTIF_KEY);
    return val !== null ? val === "true" : true;
  });

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Xử lý áp dụng Theme lên document element
  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else if (theme === "light") {
      root.classList.remove("dark");
    } else {
      // Chế độ hệ thống
      const isSystemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      if (isSystemDark) {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
    }
  }, [theme]);

  // Xử lý lưu ngôn ngữ
  const handleLangChange = (newLang: Language) => {
    setLang(newLang);
    localStorage.setItem(LANG_KEY, newLang);
  };

  // Xử lý chuyển đổi thông báo
  const handleToggleNotification = () => {
    const nextVal = !notificationsEnabled;
    setNotificationsEnabled(nextVal);
    localStorage.setItem(NOTIF_KEY, String(nextVal));
  };

  // Đóng dropdown khi click bên ngoài hoặc bấm phím Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        setShowShortcutsModal(false);
      }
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

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      {/* Nút icon bánh răng tròn/tối giản - đồng bộ style với các nút chức năng trên thanh công cụ */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-all cursor-pointer shadow-xs ${
          isOpen
            ? "border-blue-500 bg-blue-50 text-blue-600 ring-2 ring-blue-100"
            : "border-gray-300 bg-white text-gray-600 hover:border-gray-400 hover:bg-gray-50 hover:text-gray-900"
        }`}
        title="Cài đặt hệ thống"
        aria-label="Cài đặt hệ thống"
      >
        {/* SVG Gear Icon tối giản, sắc nét */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-4.5 w-4.5 transition-transform duration-300 ${isOpen ? "rotate-90 text-blue-600" : ""}`}
        >
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>

      {/* DROPDOWN MENU CÀI ĐẶT */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 rounded-2xl bg-white p-4 shadow-xl border border-gray-100 z-50 animate-in fade-in slide-in-from-top-2 duration-150 select-none">
          {/* Header dropdown */}
          <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-100 text-blue-600 text-xs font-bold">
                ⚙️
              </span>
              <h4 className="text-sm font-bold text-gray-800">Cài đặt ứng dụng</h4>
            </div>
            <span className="text-[10px] font-medium text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
              v0.1.0
            </span>
          </div>

          <div className="space-y-4 text-xs">
            {/* 1. Giao diện (Theme) */}
            <div>
              <label className="block font-semibold text-gray-700 mb-2">
                Giao diện (Theme)
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-gray-100 p-1">
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
                    theme === "light"
                      ? "bg-white text-blue-600 shadow-xs font-semibold"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <span>☀️</span> Sáng
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
                    theme === "dark"
                      ? "bg-white text-blue-600 shadow-xs font-semibold"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <span>🌙</span> Tối
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("system")}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
                    theme === "system"
                      ? "bg-white text-blue-600 shadow-xs font-semibold"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <span>💻</span> Tự động
                </button>
              </div>
            </div>

            {/* 2. Ngôn ngữ (Language) */}
            <div>
              <label className="block font-semibold text-gray-700 mb-1.5">
                Ngôn ngữ (Language)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleLangChange("vi")}
                  className={`flex items-center justify-between rounded-xl border p-2 text-left transition cursor-pointer ${
                    lang === "vi"
                      ? "border-blue-500 bg-blue-50/60 text-blue-700 font-semibold"
                      : "border-gray-200 hover:bg-gray-50 text-gray-700"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span>🇻🇳</span> Tiếng Việt
                  </span>
                  {lang === "vi" && <span className="text-blue-600 text-[10px]">●</span>}
                </button>
                <button
                  type="button"
                  onClick={() => handleLangChange("en")}
                  className={`flex items-center justify-between rounded-xl border p-2 text-left transition cursor-pointer ${
                    lang === "en"
                      ? "border-blue-500 bg-blue-50/60 text-blue-700 font-semibold"
                      : "border-gray-200 hover:bg-gray-50 text-gray-700"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span>🇬🇧</span> English
                  </span>
                  {lang === "en" && <span className="text-blue-600 text-[10px]">●</span>}
                </button>
              </div>
            </div>

            {/* 3. Tùy chọn phụ trợ khác */}
            <div className="border-t border-gray-100 pt-3 space-y-3">
              <span className="block font-semibold text-gray-700">Tùy chọn phụ trợ</span>

              {/* Toggle thông báo */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-700">Thông báo tải lên</p>
                  <p className="text-[10px] text-gray-400">Báo chuông khi tệp tải xong</p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleNotification}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                    notificationsEnabled ? "bg-blue-600" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                      notificationsEnabled ? "translate-x-4" : "translate-x-0"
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
                className="flex w-full items-center justify-between rounded-xl p-2 text-left text-gray-700 hover:bg-gray-50 transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <span>⌨️</span> Bảng phím tắt thao tác
                </span>
                <span className="text-gray-400 text-xs">→</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PHÍM TẮT NHANH */}
      {showShortcutsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-gray-100">
            <div className="flex items-center justify-between border-b pb-3 mb-3">
              <h3 className="font-bold text-gray-800 text-sm flex items-center gap-2">
                <span>⌨️</span> Phím tắt CloudDrive
              </h3>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-gray-50">
                <span className="text-gray-600">Đóng cửa sổ / modal</span>
                <kbd className="px-2 py-0.5 bg-gray-100 border border-gray-300 rounded text-[11px] font-mono">
                  Esc
                </kbd>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-gray-50">
                <span className="text-gray-600">Làm mới danh sách tệp</span>
                <kbd className="px-2 py-0.5 bg-gray-100 border border-gray-300 rounded text-[11px] font-mono">
                  F5
                </kbd>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-gray-50">
                <span className="text-gray-600">Kéo thả để tải tệp</span>
                <span className="text-gray-400 text-[11px]">Kéo tệp vào Drive</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowShortcutsModal(false)}
              className="mt-4 w-full rounded-xl bg-blue-600 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
