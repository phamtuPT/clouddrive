import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { api, unwrap } from "../../api/client";
import { formatBytes, formatDate } from "../../lib/format";

/**
 * "Drive của tôi" và trang thư mục /folders/:id (T07).
 * Hiện mới có danh sách dạng bảng để kiểm tra luồng gọi API; còn lại: lưới, breadcrumb, sắp xếp,
 * tạo/đổi tên/di chuyển/xoá, dropzone, xem trước, sao chép link.
 */
export function FilesPage() {
  const { id } = useParams();
  const { data, error, isLoading } = useQuery({
    queryKey: ["nodes", id ?? null],
    queryFn: () => unwrap(api.GET("/nodes", { params: { query: { parentId: id } } })),
  });

  return (
    <section>
      <h2 className="mb-4 text-2xl font-semibold">Drive của tôi</h2>
      {isLoading && <p className="text-gray-500">Đang tải…</p>}
      {error && <p className="text-red-600">{error.message}</p>}
      {data && (
        <table className="w-full text-left text-sm">
          <thead className="border-b text-gray-500">
            <tr>
              <th className="py-2">Tên</th>
              <th>Chế độ</th>
              <th>Kích thước</th>
              <th>Sửa lần cuối</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((node) => (
              <tr key={node.id} className="border-b last:border-0 hover:bg-gray-50">
                <td className="py-2">
                  {node.type === "folder" ? "📁" : "📄"} {node.name}
                </td>
                <td>
                  {node.visibility === "public"
                    ? "Công khai"
                    : node.type === "file"
                      ? "Riêng tư"
                      : ""}
                </td>
                <td>{node.sizeBytes === undefined ? "—" : formatBytes(node.sizeBytes)}</td>
                <td>{formatDate(node.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
