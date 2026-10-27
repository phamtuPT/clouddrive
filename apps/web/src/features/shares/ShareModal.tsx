// Import React và hook useState
import React, { useState } from "react";
// Import client gọi API và hàm unwrap
import { api, unwrap } from "../../api/client";
// Import kiểu đối tượng Node
import type { Node, ShareExpiresIn } from "@clouddrive/contracts";
import { Icon } from "../../components/Icon";
import { Modal } from "../../components/ui";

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
    <Modal
      title={`Chia sẻ "${node.name}"`}
      icon="link"
      onClose={handleClose}
      footer={
        createdLink ? (
          <button type="button" onClick={handleClose} className="btn btn-primary">
            Xong
          </button>
        ) : (
          <>
            <button type="button" onClick={handleClose} className="btn btn-secondary">
              Huỷ
            </button>
            <button
              type="submit"
              form="share-form"
              disabled={isSubmitting}
              className="btn btn-primary"
            >
              {isSubmitting ? "Đang tạo..." : "Tạo liên kết"}
            </button>
          </>
        )
      }
    >
      {/* Hiển thị lỗi nếu có */}
      {errorMsg && (
        <div className="alert alert-error mb-4">
          <Icon name="alert" className="mt-0.5" />
          {errorMsg}
        </div>
      )}

      {/* Nếu đã tạo link thành công: Hiển thị liên kết và nút Copy */}
      {createdLink ? (
        <div className="space-y-4">
          <div className="alert">
            <Icon name="check" className="mt-0.5" />
            <span>
              Đã tạo liên kết chia sẻ thành công! Bất kỳ ai có liên kết này đều có thể truy cập mà
              không cần đăng nhập.
            </span>
          </div>

          <div>
            <label className="label" htmlFor="share-link">
              Liên kết chia sẻ
            </label>
            <div className="flex gap-2">
              <input
                id="share-link"
                type="text"
                readOnly
                value={createdLink}
                className="field bg-muted font-mono text-xs select-all"
              />
              <button type="button" onClick={copyToClipboard} className="btn btn-primary">
                <Icon name={copied ? "check" : "copy"} />
                {copied ? "Đã chép" : "Sao chép"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        // Nếu chưa tạo: Hiển thị form thiết lập thời hạn, mật khẩu và lượt tải
        <form id="share-form" onSubmit={handleCreateShare} className="space-y-4">
          {/* Chọn thời hạn của link */}
          <div>
            <label className="label" htmlFor="share-expires">
              Thời hạn liên kết
            </label>
            <select
              id="share-expires"
              value={expiresIn ?? "null"}
              onChange={(e) =>
                setExpiresIn(e.target.value === "null" ? null : (e.target.value as ShareExpiresIn))
              }
              className="field cursor-pointer"
            >
              <option value="1h">1 giờ</option>
              <option value="1d">1 ngày</option>
              <option value="7d">7 ngày (Mặc định)</option>
              <option value="null">Không giới hạn thời gian (Vĩnh viễn)</option>
            </select>
          </div>

          {/* Đặt mật khẩu bảo vệ (tuỳ chọn) */}
          <div>
            <label className="label" htmlFor="share-password">
              Mật khẩu bảo vệ (tuỳ chọn)
            </label>
            <input
              id="share-password"
              type="password"
              placeholder="Để trống nếu không cần mật khẩu"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
            <p className="mt-1 text-xs text-ink-3">
              Nếu đặt mật khẩu, người nhận phải nhập đúng mới được tải tệp. Sai 10 lần link sẽ bị
              khoá 15 phút.
            </p>
          </div>

          {/* Giới hạn số lượt tải (tuỳ chọn) */}
          <div>
            <label className="label" htmlFor="share-max">
              Giới hạn số lượt tải (tuỳ chọn)
            </label>
            <input
              id="share-max"
              type="number"
              min="1"
              placeholder="Ví dụ: 1 hoặc 5 lượt"
              value={maxDownloads}
              onChange={(e) => setMaxDownloads(e.target.value)}
              className="field"
            />
            <p className="mt-1 text-xs text-ink-3">
              Sau khi đủ số lượt tải quy định, link sẽ tự động hết hiệu lực.
            </p>
          </div>
        </form>
      )}
    </Modal>
  );
}
