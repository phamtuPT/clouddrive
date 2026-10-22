// Import React và hook useState
import { useState } from "react";
// Import hook truy vấn và mutation từ TanStack Query
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import hàm định dạng ngày tháng và dung lượng byte
import { formatDate, formatBytes } from "../../lib/format";

/**
 * Trang quản lý Thùng rác ("Thùng rác") - Phụ trách: Lợi (T09w)
 * Tự động dọn sạch các mục sau 30 ngày. Cho phép khôi phục hoặc xoá vĩnh viễn.
 */
export function TrashPage() {
  // Lấy client quản lý cache
  const queryClient = useQueryClient();
  // Trạng thái thông báo Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Hàm hiển thị thông báo toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Truy vấn danh sách các mục trong thùng rác qua GET /trash
  const {
    data: trashItems,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["trash"],
    queryFn: () => unwrap(api.GET("/trash")),
  });

  // Mutation: Khôi phục mục đã xoá qua POST /trash/:id/restore
  const restoreMutation = useMutation({
    mutationFn: async (nodeId: string) => {
      return unwrap(
        api.POST("/trash/{id}/restore", {
          params: { path: { id: nodeId } },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đã khôi phục mục về vị trí ban đầu thành công");
      queryClient.invalidateQueries({ queryKey: ["trash"] });
      queryClient.invalidateQueries({ queryKey: ["nodes"] });
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // Mutation: Xoá vĩnh viễn mục qua DELETE /trash/:id
  const purgeMutation = useMutation({
    mutationFn: async (nodeId: string) => {
      return unwrap(
        api.DELETE("/trash/{id}", {
          params: { path: { id: nodeId } },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đã gửi yêu cầu xoá vĩnh viễn tệp");
      queryClient.invalidateQueries({ queryKey: ["trash"] });
      queryClient.invalidateQueries({ queryKey: ["usage"] }); // Giảm dung lượng đã dùng
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // Xử lý xác nhận trước khi khôi phục
  const handleRestore = (id: string, name: string) => {
    if (window.confirm(`Bạn có muốn khôi phục "${name}" không?`)) {
      restoreMutation.mutate(id);
    }
  };

  // Xử lý xác nhận trước khi xoá vĩnh viễn
  const handlePurge = (id: string, name: string) => {
    if (
      window.confirm(`Bạn có chắc muốn xoá VĨNH VIỄN "${name}"? Hành động này KHÔNG thể hoàn tác!`)
    ) {
      purgeMutation.mutate(id);
    }
  };

  return (
    <div>
      {/* Thông báo Toast dạng popup nổi */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg bg-gray-900 px-4 py-2.5 text-xs text-white shadow-xl">
          {toastMessage}
        </div>
      )}

      {/* Tiêu đề trang */}
      <div className="mb-6 border-b pb-4">
        <h2 className="text-xl font-bold text-gray-800">Thùng rác</h2>
        <p className="text-xs text-gray-500 mt-1">
          Các tệp và thư mục trong thùng rác sẽ tự động bị xoá vĩnh viễn sau 30 ngày. Dung lượng
          trong thùng rác vẫn được tính vào tổng hạn mức quota.
        </p>
      </div>

      {/* Trạng thái tải dữ liệu */}
      {isLoading && <p className="py-8 text-center text-sm text-gray-500">Đang tải thùng rác...</p>}
      {error && <p className="py-8 text-center text-sm text-red-600">Lỗi: {error.message}</p>}

      {/* Khi thùng rác rỗng */}
      {trashItems?.items && trashItems.items.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
          <div className="text-4xl mb-2">🗑️</div>
          <p className="text-sm font-medium text-gray-600">Thùng rác hiện đang trống</p>
          <p className="text-xs text-gray-400 mt-1">
            Khi bạn xoá tệp hoặc thư mục, chúng sẽ tạm thời lưu ở đây
          </p>
        </div>
      )}

      {/* Danh sách các mục trong thùng rác */}
      {trashItems?.items && trashItems.items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-gray-50 text-gray-500 font-medium">
              <tr>
                <th className="py-3 px-4">Tên</th>
                <th className="py-3 px-4">Dung lượng</th>
                <th className="py-3 px-4">Thời điểm xoá</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {trashItems.items.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50 transition">
                  {/* Tên và biểu tượng */}
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{item.type === "folder" ? "📁" : "📄"}</span>
                      <span className="font-medium text-gray-800">{item.name}</span>
                    </div>
                  </td>

                  {/* Kích thước */}
                  <td className="py-3 px-4 text-gray-500">
                    {item.sizeBytes !== undefined ? formatBytes(item.sizeBytes) : "—"}
                  </td>

                  {/* Thời điểm đưa vào thùng rác */}
                  <td className="py-3 px-4 text-gray-500">{formatDate(item.trashedAt)}</td>

                  {/* Các nút Khôi phục và Xoá vĩnh viễn */}
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {/* Nút Khôi phục */}
                      <button
                        onClick={() => handleRestore(item.id, item.name)}
                        className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                      >
                        Khôi phục ↺
                      </button>

                      {/* Nút Xoá vĩnh viễn */}
                      <button
                        onClick={() => handlePurge(item.id, item.name)}
                        className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 transition cursor-pointer"
                      >
                        Xoá vĩnh viễn ✕
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
