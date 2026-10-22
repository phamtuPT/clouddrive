// Import hook useState từ React
import { useState } from "react";
// Import hook truy vấn và mutation từ TanStack Query
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import hàm định dạng ngày tháng
import { formatDate } from "../../lib/format";

/**
 * Trang quản lý các liên kết chia sẻ của người dùng ("Đã chia sẻ") - Phụ trách: Lợi (T09w)
 */
export function SharedPage() {
  // Lấy client quản lý cache của TanStack Query
  const queryClient = useQueryClient();
  // Trạng thái thông báo tạm thời (Toast)
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Hàm hiển thị thông báo toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Truy vấn danh sách các liên kết chia sẻ của tôi qua GET /shares
  const {
    data: shares,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["my-shares"],
    queryFn: () => unwrap(api.GET("/shares")),
  });

  // Mutation: Thu hồi liên kết chia sẻ qua DELETE /shares/:id
  const revokeMutation = useMutation({
    mutationFn: async (shareId: string) => {
      return unwrap(
        api.DELETE("/shares/{id}", {
          params: { path: { id: shareId } },
        }),
      );
    },
    onSuccess: () => {
      showToast("Đã thu hồi liên kết chia sẻ thành công");
      // Làm mới danh sách chia sẻ
      queryClient.invalidateQueries({ queryKey: ["my-shares"] });
    },
    onError: (err: Error) => showToast(`Lỗi: ${err.message}`),
  });

  // Hàm sao chép liên kết vào clipboard
  const handleCopy = (shareId: string) => {
    const fullLink = `${window.location.origin}/s/${shareId}`;
    navigator.clipboard.writeText(fullLink);
    showToast("Đã sao chép liên kết chia sẻ!");
  };

  // Hàm xác nhận trước khi thu hồi link
  const handleRevoke = (shareId: string) => {
    if (
      window.confirm(
        "Bạn có chắc muốn thu hồi liên kết này? Người nhận sẽ không thể tải tệp được nữa.",
      )
    ) {
      revokeMutation.mutate(shareId);
    }
  };

  return (
    <div>
      {/* Thông báo Toast dạng popup nổi */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-lg bg-gray-900 px-4 py-2.5 text-lg text-white shadow-xl">
          {toastMessage}
        </div>
      )}

      {/* Tiêu đề trang */}
      <div className="mb-6 border-b pb-4">
        <h2 className="text-xl font-bold text-gray-800">Các liên kết đã chia sẻ</h2>
        <p className="text-lg text-gray-500 mt-1">
          Quản lý toàn bộ liên kết công khai bạn đã tạo, theo dõi số lượt tải và thu hồi quyền truy
          cập bất kỳ lúc nào.
        </p>
      </div>

      {/* Trạng thái tải dữ liệu */}
      {isLoading && (
        <p className="py-8 text-center text-sm text-gray-500">Đang tải danh sách chia sẻ...</p>
      )}
      {error && <p className="py-8 text-center text-sm text-red-600">Lỗi: {error.message}</p>}

      {/* Khi chưa có link nào */}
      {shares?.items && shares.items.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
          <div className="text-4xl mb-2">🔗</div>
          <p className="text-sm font-medium text-gray-600">Bạn chưa tạo liên kết chia sẻ nào</p>
          <p className="text-lg text-gray-400 mt-1">
            Vào "Drive của tôi", bấm biểu tượng liên kết trên bất kỳ tệp nào để chia sẻ
          </p>
        </div>
      )}

      {/* Danh sách bảng hiển thị các liên kết */}
      {shares?.items && shares.items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-left text-lg">
            <thead className="border-b bg-gray-50 text-gray-500 font-medium">
              <tr>
                <th className="py-3 px-4">Mã liên kết</th>
                <th className="py-3 px-4">Thời hạn</th>
                <th className="py-3 px-4">Lượt tải</th>
                <th className="py-3 px-4">Mật khẩu</th>
                <th className="py-3 px-4">Ngày tạo</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shares.items.map((share) => (
                <tr key={share.id} className="hover:bg-gray-50 transition">
                  {/* Mã link và nút copy */}
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-blue-600 font-semibold">{share.id}</span>
                      <button
                        onClick={() => handleCopy(share.id)}
                        className="rounded bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600 hover:bg-gray-200 cursor-pointer"
                        title="Sao chép link"
                      >
                        Sao chép
                      </button>
                    </div>
                  </td>

                  {/* Thời hạn */}
                  <td className="py-3 px-4 text-gray-600">
                    {share.expiresAt ? formatDate(share.expiresAt) : "Vĩnh viễn"}
                  </td>

                  {/* Số lượt tải */}
                  <td className="py-3 px-4 text-gray-600">
                    <span className="font-semibold text-gray-800">{share.downloadCount}</span>
                    {share.maxDownloads !== undefined
                      ? ` / ${share.maxDownloads}`
                      : " (không giới hạn)"}
                  </td>

                  {/* Có mật khẩu không */}
                  <td className="py-3 px-4">
                    {share.hasPassword ? (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                        Có mật khẩu 🔒
                      </span>
                    ) : (
                      <span className="text-gray-400">Không</span>
                    )}
                  </td>

                  {/* Ngày tạo */}
                  <td className="py-3 px-4 text-gray-500">{formatDate(share.createdAt)}</td>

                  {/* Nút thu hồi */}
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleRevoke(share.id)}
                      className="rounded-lg bg-red-50 px-2.5 py-1 text-lg font-medium text-red-600 hover:bg-red-100 transition cursor-pointer"
                    >
                      Thu hồi 🚫
                    </button>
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
