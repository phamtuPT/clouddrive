import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Icon } from "@web/components/Icon";
import { CONSOLE_URL, config } from "../config";

const NAV = [
  { to: "/docs", label: "Tài liệu" },
  { to: "/reference", label: "Tra cứu API" },
  { to: "/sdk", label: "SDK" },
  { to: "/changelog", label: "Cập nhật mới" },
];

/** Logo đơn sắc như web, kèm nhãn Developers */
export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center bg-ink text-inverse">
        <Icon name="cloud" size={16} strokeWidth={2} />
      </span>
      <span className="font-display text-base font-extrabold tracking-tight text-ink">
        CloudDrive<span className="text-ink-3">.</span>
        <span className="ml-1.5 font-mono text-[11px] font-medium tracking-wider text-ink-3 uppercase">
          developers
        </span>
      </span>
      {/* Dev dùng API, tài khoản và API key riêng, không lẫn với prod */}
      {config.stage !== "prod" && <span className="badge badge-solid">{config.stage}</span>}
    </Link>
  );
}

function Header() {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location.pathname]);

  const link = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 text-sm font-medium transition ${isActive ? "text-ink" : "text-ink-2 hover:text-ink"}`;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Logo />
        <nav className="ml-4 hidden items-center md:flex">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={link}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={CONSOLE_URL} className="btn btn-primary btn-sm">
            <Icon name="key" size={14} /> Lấy API key
          </a>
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
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={link}>
              {n.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}

function Footer() {
  const columns = [
    {
      title: "Nhà phát triển",
      links: [
        { label: "Bắt đầu nhanh", to: "/docs#bat-dau" },
        { label: "Tài liệu", to: "/docs" },
        { label: "Tra cứu API", to: "/reference" },
        { label: "Cập nhật mới", to: "/changelog" },
      ],
    },
    {
      title: "Công cụ",
      links: [
        { label: "SDK JavaScript", to: "/sdk" },
        { label: "clouddrive-sdk trên npm", href: "https://www.npmjs.com/package/clouddrive-sdk" },
        { label: "Developer Console", href: CONSOLE_URL },
      ],
    },
    {
      title: "CloudDrive",
      links: [
        { label: "Mở CloudDrive", href: config.appUrl },
        { label: "Trạng thái API", to: "/docs#gioi-han" },
      ],
    },
  ];
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-ink-3">
            Lưu trữ và chia sẻ tệp từ ứng dụng của bạn qua REST API và SDK JavaScript.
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
