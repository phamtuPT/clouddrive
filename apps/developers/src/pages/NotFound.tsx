import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <div className="dot-grid">
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="font-mono text-sm text-ink-3">404</p>
        <h1 className="mt-2 text-3xl font-extrabold text-ink">Không có trang này</h1>
        <p className="mt-3 text-ink-2">Đường dẫn có thể đã đổi. Thử bắt đầu từ trang tài liệu.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/docs" className="btn btn-primary">
            Tài liệu
          </Link>
          <Link to="/" className="btn btn-secondary">
            Trang chủ
          </Link>
        </div>
      </div>
    </div>
  );
}
