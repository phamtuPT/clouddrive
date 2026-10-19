// Khung các trang chưa làm. Khi bắt tay làm trang nào, tách ra thư mục features/<tên>/ của nó.
import { useParams } from "react-router";
import { Placeholder } from "../components/Placeholder";

export const SharedPage = () => <Placeholder title="Đã chia sẻ" task="T09w" />;
export const TrashPage = () => <Placeholder title="Thùng rác" task="T09w" />;
export const DeveloperPage = () => <Placeholder title="Developer" task="T14b" />;
export const ApiDocsPage = () => <Placeholder title="Tài liệu API" task="T16 — Swagger UI" />;
export const LoginPage = () => <Placeholder title="Đăng nhập" task="T04 — email + Google" />;

/** Trang người nhận link /s/:id — không cần đăng nhập. */
export function PublicSharePage() {
  const { id } = useParams();
  return <Placeholder title={`Link chia sẻ ${id ?? ""}`} task="T09w" />;
}

export const NotFoundPage = () => <Placeholder title="Không tìm thấy trang" task="404" />;
