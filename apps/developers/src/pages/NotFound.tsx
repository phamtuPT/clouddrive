import { Link } from "react-router";
import { useI18n } from "../lib/i18n";

export function NotFoundPage() {
  const { lang } = useI18n();

  return (
    <div className="dot-grid">
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="font-mono text-sm text-ink-3">404</p>
        <h1 className="mt-2 text-3xl font-extrabold text-ink">
          {lang === "vi" ? "Không có trang này" : "Page Not Found"}
        </h1>
        <p className="mt-3 text-ink-2">
          {lang === "vi"
            ? "Đường dẫn có thể đã đổi. Thử bắt đầu từ trang tài liệu."
            : "The page may have moved. Try starting from the documentation."}
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/docs" className="btn btn-primary">
            {lang === "vi" ? "Tài liệu" : "Docs"}
          </Link>
          <Link to="/" className="btn btn-secondary">
            {lang === "vi" ? "Trang chủ" : "Home"}
          </Link>
        </div>
      </div>
    </div>
  );
}
