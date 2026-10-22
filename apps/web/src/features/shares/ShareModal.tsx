// Import React và hook useState
import React, { useState } from "react";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import kiểu đối tượng Node
import type { Node, ShareExpiresIn } from "@clouddrive/contracts";

// Kiểu thuộc tính đầu vào của Modal Chia sẻ
export type ShareModalProps = {
  node: Node | null; // Đối tượng tệp tin cần chia sẻ
  isOpen: boolean; // Trạng thái mở/đóng modal
  onClose: () => void; // Hàm đóng modal
};

/**
 * Hộp thoại tạo liên kết chia sẻ tệp có thời hạn, mật khẩu và giới hạn số lượt tải (Tính năng F9 - T09w)
 */
export function ShareModal({ node, isOpen, onClose }: ShareModalProps) {
  // Trạng thái thời hạn của link: mặc định 7 ngày ("7d")
  const [expiresIn, setExpiresIn] = useState<ShareExpiresIn>("7d");
  // Trạng thái mật khẩu bảo vệ tuỳ chọn
  const [password, setPassword] = useState("");
  // Trạng thái số lượt tải tối đa tuỳ chọn
  const [maxDownloads, setMaxDownloads] = useState<string>("");
  // Trạng thái đang gửi yêu cầu tạo link
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Trạng thái lưu đường link đã tạo thành công
  const [createdLink, setCreatedLink] = useState<string | null>(null);
  // Trạng thái thông báo đã sao chép link vào clipboard
  const [copied, setCopied] = useState(false);
  // Trạng thái lưu thông báo lỗi nếu có
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Nếu modal không mở hoặc không có tệp thì không vẽ gì
  if (!isOpen || !node) return null;

  // Xử lý tạo link chia sẻ
  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault(); // Chặn hành vi submit mặc định của form
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      // Chuyển đổi maxDownloads sang số nguyên nếu người dùng có nhập
      const downloads = maxDownloads ? parseInt(maxDownloads, 10) : undefined;

      // Gọi API POST /files/:id/shares
      const shareData = await unwrap(
        api.POST("/files/{id}/shares", {
          params: { path: { id: node.id } },
          body: {
            expiresIn,
            password: password.trim() ? password.trim() : undefined,
            maxDownloads: downloads,
          },
        }),
      );

      // Tạo đường link đầy đủ trên web
      const fullLink = `${window.location.origin}/s/${shareData.id}`;
      setCreatedLink(fullLink);
    } catch (err: unknown) {
      setErrorMsg((err as Error)?.message || "Không thể tạo liên kết chia sẻ");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Hàm sao chép liên kết vào bộ nhớ tạm (clipboard)
  const copyToClipboard = () => {
    if (!createdLink) return;
    navigator.clipboard.writeText(createdLink);
    setCopied(true);
    // Tự động tắt chữ "Đã chép" sau 2 giây
    setTimeout(() => setCopied(false), 2000);
  };

  // Hàm đặt lại modal về trạng thái ban đầu khi đóng
  const handleClose = () => {
    setCreatedLink(null);
    setPassword("");
    setMaxDownloads("");
    setErrorMsg(null);
    onClose();
  };

  return (
    // Lớp phủ nền mờ
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      {/* Khung nội dung Modal */}
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        {/* Tiêu đề modal */}
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <h3 className="text-lg font-semibold text-gray-800">Chia sẻ tệp "{node.name}"</h3>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 text-xl font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Hiển thị lỗi nếu có */}
        {errorMsg && (
          <div className="mb-4 rounded-lg bg-red-50 p-3 text-xs text-red-600">{errorMsg}</div>
        )}

        {/* Nếu đã tạo link thành công: Hiển thị liên kết và nút Copy */}
        {createdLink ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-green-50 p-3 text-xs text-green-700">
              ✓ Đã tạo liên kết chia sẻ thành công! Bất kỳ ai có liên kết này đều có thể truy cập mà
              không cần đăng nhập.
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-600">
                Liên kết chia sẻ:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={createdLink}
                  className="w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-xs text-gray-700 font-mono select-all focus:outline-none"
                />
                <button
                  type="button"
                  onClick={copyToClipboard}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition cursor-pointer whitespace-nowrap"
                >
                  {copied ? "Đã chép ✓" : "Sao chép"}
                </button>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg bg-gray-100 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-200 cursor-pointer"
              >
                Xong
              </button>
            </div>
          </div>
        ) : (
          // Nếu chưa tạo: Hiển thị form thiết lập thời hạn, mật khẩu và lượt tải
          <form onSubmit={handleCreateShare} className="space-y-4">
            {/* Chọn thời hạn của link */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Thời hạn liên kết:
              </label>
              <select
                value={expiresIn ?? "null"}
                onChange={(e) =>
                  setExpiresIn(
                    e.target.value === "null" ? null : (e.target.value as ShareExpiresIn),
                  )
                }
                className="w-full rounded-lg border border-gray-300 p-2 text-xs text-gray-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="1h">1 giờ</option>
                <option value="1d">1 ngày</option>
                <option value="7d">7 ngày (Mặc định)</option>
                <option value="null">Không giới hạn thời gian (Vĩnh viễn)</option>
              </select>
            </div>

            {/* Đặt mật khẩu bảo vệ (tuỳ chọn) */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Mật khẩu bảo vệ (tuỳ chọn):
              </label>
              <input
                type="password"
                placeholder="Để trống nếu không cần mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-xs text-gray-700 focus:border-blue-500 focus:outline-none"
              />
              <p className="mt-0.5 text-[11px] text-gray-400">
                Nếu đặt mật khẩu, người nhận phải nhập đúng mới được tải tệp. Sai 10 lần link sẽ bị
                khoá 15 phút.
              </p>
            </div>

            {/* Giới hạn số lượt tải (tuỳ chọn) */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700">
                Giới hạn số lượt tải (tuỳ chọn):
              </label>
              <input
                type="number"
                min="1"
                placeholder="Ví dụ: 1 hoặc 5 lượt"
                value={maxDownloads}
                onChange={(e) => setMaxDownloads(e.target.value)}
                className="w-full rounded-lg border border-gray-300 p-2 text-xs text-gray-700 focus:border-blue-500 focus:outline-none"
              />
              <p className="mt-0.5 text-[11px] text-gray-400">
                Sau khi đủ số lượt tải quy định, link sẽ tự động hết hiệu lực (mã lỗi 410
                SHARE_EXHAUSTED).
              </p>
            </div>

            {/* Nút hành động */}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg bg-gray-100 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-200 cursor-pointer"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer"
              >
                {isSubmitting ? "Đang tạo..." : "Tạo liên kết"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
