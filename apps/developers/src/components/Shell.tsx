import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Icon } from "@web/components/Icon";
import { initials, signOutEverywhere, useAccount, type PortalAccount } from "../account";
import { CONSOLE_URL, config } from "../config";
import { useI18n } from "../lib/i18n";
import { useTheme } from "../lib/theme";

function Avatar({ account, size }: { account: PortalAccount; size: number }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink text-inverse"
      style={{ width: size, height: size }}
    >
      {account.avatarUrl && !failed ? (
        <img
          src={account.avatarUrl}
          alt=""
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="text-[10px] font-semibold tracking-wider">
          {initials(account.displayName)}
        </span>
      )}
    </span>
  );
}

/** Đã đăng nhập: avatar + tên ở góc phải như web, bấm mở menu (Console, mở CloudDrive, đăng xuất) */
function AccountMenu({ account }: { account: PortalAccount }) {
  const { lang } = useI18n();
  const vi = lang === "vi";
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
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

  const item =
    "flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm text-ink-2 hover:bg-muted hover:text-ink";
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex h-8 cursor-pointer items-center gap-2 border py-1 pr-2 pl-1 transition select-none ${
          open ? "border-ink bg-muted" : "border-line-strong bg-surface hover:border-ink"
        }`}
        aria-label={vi ? "Tài khoản" : "Account"}
        aria-expanded={open}
      >
        <Avatar account={account} size={24} />
        <span className="hidden max-w-32 truncate text-sm font-medium text-ink sm:block">
          {account.displayName}
        </span>
        <Icon
          name="chevronRight"
          size={13}
          className={`text-ink-3 transition-transform ${open ? "-rotate-90" : "rotate-90"}`}
        />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-50 mt-2 w-64 border border-line bg-surface shadow-xl">
          <div className="flex items-center gap-3 border-b border-line p-3">
            <Avatar account={account} size={40} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{account.displayName}</p>
              <p className="truncate text-xs text-ink-3">{account.email ?? ""}</p>
            </div>
          </div>
          <div className="p-1">
            <Link to={CONSOLE_URL} className={item}>
              <Icon name="key" size={14} /> Developer Console
            </Link>
            <a href={config.appUrl} target="_blank" rel="noopener" className={item}>
              <Icon name="cloud" size={14} /> {vi ? "Mở CloudDrive" : "Open CloudDrive"}
              <Icon name="externalLink" size={12} className="ml-auto text-ink-3" />
            </a>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void signOutEverywhere();
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm text-ink-2 hover:bg-ink hover:text-inverse"
            >
              <Icon name="logout" size={14} /> {vi ? "Đăng xuất" : "Sign out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Logo đơn sắc như web, kèm nhãn Developers */
export function Logo() {
  return (
    <Link to="/" className="flex min-w-0 shrink-0 items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center bg-ink text-inverse">
        <Icon name="cloud" size={16} strokeWidth={2} />
      </span>
      <span className="font-display text-base font-extrabold tracking-tight text-ink">
        CloudDrive<span className="text-ink-3">.</span>
        <span className="ml-1.5 hidden font-mono text-[11px] font-medium tracking-wider text-ink-3 uppercase sm:inline">
          developers
        </span>
      </span>
      {/* Dev dùng API, tài khoản và API key riêng, không lẫn với prod */}
      {config.stage !== "prod" && <span className="badge badge-solid">{config.stage}</span>}
    </Link>
  );
}

function Header() {
  const { lang, toggleLang } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const account = useAccount();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location.pathname]);

  const navItems = [
    { to: "/docs", label: lang === "vi" ? "Tài liệu" : "Docs" },
    { to: "/reference", label: lang === "vi" ? "Tra cứu API" : "API Reference" },
    { to: "/sdk", label: "SDK" },
    { to: "/changelog", label: lang === "vi" ? "Cập nhật mới" : "Changelog" },
  ];

  const link = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 text-sm font-medium transition ${isActive ? "text-ink" : "text-ink-2 hover:text-ink"}`;

  const themeLabel =
    theme === "dark" ? (lang === "vi" ? "Sáng" : "Light") : lang === "vi" ? "Tối" : "Dark";
  const themeButton = (
    <button
      type="button"
      onClick={toggleTheme}
      className="btn btn-secondary btn-sm flex items-center gap-1.5 font-mono text-xs"
      title={
        theme === "dark"
          ? lang === "vi"
            ? "Chuyển sang nền sáng"
            : "Switch to light theme"
          : lang === "vi"
            ? "Chuyển sang nền tối"
            : "Switch to dark theme"
      }
      aria-label="Toggle theme"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={13} />
      <span>{themeLabel}</span>
    </button>
  );
  const langButton = (
    <button
      type="button"
      onClick={toggleLang}
      className="btn btn-secondary btn-sm flex items-center gap-1.5 font-mono text-xs"
      title={lang === "vi" ? "Chuyển sang English" : "Chuyển sang Tiếng Việt"}
      aria-label="Toggle language"
    >
      <Icon name="globe" size={13} />
      <span>{lang === "vi" ? "EN" : "VI"}</span>
    </button>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Logo />
        <nav className="ml-4 hidden items-center md:flex">
          {navItems.map((n) => (
            <NavLink key={n.to} to={n.to} className={link}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {/* Điện thoại: đổi giao diện, ngôn ngữ nằm trong menu ☰ để header không tràn ngang */}
          <span className="hidden items-center gap-2 sm:flex">
            {themeButton}
            {langButton}
          </span>
          {account ? (
            <AccountMenu account={account} />
          ) : (
            <Link
              to={CONSOLE_URL}
              className="btn btn-primary btn-sm"
              aria-label={lang === "vi" ? "Lấy API key" : "Get API key"}
            >
              <Icon name="key" size={14} />
              <span className="hidden sm:inline">
                {lang === "vi" ? "Lấy API key" : "Get API key"}
              </span>
            </Link>
          )}
          <button
            className="icon-btn md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="Mở menu"
            aria-expanded={open}
          >
            <Icon name={open ? "x" : "menu"} size={18} />
          </button>
        </div>
      </div>
      {open && (
        <nav className="flex flex-col border-t border-line px-2 py-2 md:hidden">
          {navItems.map((n) => (
            <NavLink key={n.to} to={n.to} className={link}>
              {n.label}
            </NavLink>
          ))}
          <NavLink to={CONSOLE_URL} className={link}>
            Developer Console
          </NavLink>
          <span className="flex gap-2 px-3 pt-2 pb-1 sm:hidden">
            {themeButton}
            {langButton}
          </span>
        </nav>
      )}
    </header>
  );
}

function Footer() {
  const { lang } = useI18n();
  const columns = [
    {
      title: lang === "vi" ? "Nhà phát triển" : "Developers",
      links: [
        { label: lang === "vi" ? "Bắt đầu nhanh" : "Quickstart", to: "/docs#bat-dau" },
        { label: lang === "vi" ? "Tài liệu" : "Docs", to: "/docs" },
        { label: lang === "vi" ? "Tra cứu API" : "API Reference", to: "/reference" },
        { label: lang === "vi" ? "Cập nhật mới" : "Changelog", to: "/changelog" },
      ],
    },
    {
      title: lang === "vi" ? "Công cụ" : "Tools",
      links: [
        { label: lang === "vi" ? "SDK JavaScript" : "JavaScript SDK", to: "/sdk" },
        {
          label: lang === "vi" ? "clouddrive-sdk trên npm" : "clouddrive-sdk on npm",
          href: "https://www.npmjs.com/package/clouddrive-sdk",
        },
        { label: "Developer Console", to: CONSOLE_URL },
      ],
    },
    {
      title: "CloudDrive",
      links: [
        { label: lang === "vi" ? "Mở CloudDrive" : "Open CloudDrive", href: config.appUrl },
        { label: lang === "vi" ? "Trạng thái API" : "API Status", to: "/docs#gioi-han" },
      ],
    },
  ];
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-ink-3">
            {lang === "vi"
              ? "Lưu trữ và chia sẻ tệp từ ứng dụng của bạn qua REST API và SDK JavaScript."
              : "Store and share files from your applications via REST API and JavaScript SDK."}
          </p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h3 className="label">{col.title}</h3>
            <ul className="space-y-2">
              {col.links.map((l) => (
                <li key={l.label}>
                  {"to" in l && l.to ? (
                    <Link to={l.to} className="text-sm text-ink-2 hover:text-ink">
                      {l.label}
                    </Link>
                  ) : (
                    <a href={l.href} className="text-sm text-ink-2 hover:text-ink">
                      {l.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-4 font-mono text-[11px] text-ink-3">
          © 2026 CloudDrive · API {config.apiUrl.replace(/^https?:\/\//, "")}
        </p>
      </div>
    </footer>
  );
}

/** Khung chung: thanh trên, nội dung từng trang, chân trang. Cuộn về đầu (hoặc tới #mục) khi đổi trang. */
export function Shell() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (hash)
      document
        .getElementById(decodeURIComponent(hash.slice(1)))
        ?.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
    else window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

/**
 * Mục đang đọc: mục cuối cùng có đầu đã lên tới dưới thanh trên (cao 56px, chừa thêm khoảng đệm).
 * Cuộn chạm đáy trang thì chọn mục cuối, vì mục ngắn ở cuối không bao giờ lên được tới đỉnh.
 */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  const key = ids.join("|");
  useEffect(() => {
    const list = key.split("|");
    // Chỉ đọc vị trí của vài phần tử nên tính thẳng trong sự kiện cuộn là đủ nhẹ
    const update = () => {
      const atBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 4;
      let current = list[0];
      for (const id of list) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 120) current = id;
      }
      setActive(atBottom ? list[list.length - 1] : current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [key]);
  return active;
}

/** Bố cục trang tài liệu: mục lục bên trái (ẩn trên điện thoại) sáng theo mục đang đọc, nội dung bên phải */
export function DocLayout({
  toc,
  children,
}: {
  toc: { id: string; label: string }[];
  children: React.ReactNode;
}) {
  const active = useActiveSection(toc.map((t) => t.id));
  return (
    <div className="mx-auto flex max-w-6xl gap-10 px-4 py-10">
      <aside className="hidden w-52 shrink-0 lg:block">
        <nav className="sticky top-20 space-y-1">
          {toc.map((t) => (
            <a
              key={t.id}
              href={`#${t.id}`}
              aria-current={t.id === active ? "location" : undefined}
              className={`block border-l py-1 pl-3 text-sm transition-colors ${
                t.id === active
                  ? "border-ink font-medium text-ink"
                  : "border-line text-ink-2 hover:border-ink-3 hover:text-ink"
              }`}
            >
              {t.label}
            </a>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
