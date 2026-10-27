import React, { useState, useEffect, useRef } from "react";
import { Icon } from "./Icon";
import { Modal } from "./ui";

// Khóa lưu trữ cục bộ cho thông tin hồ sơ người dùng
const STORAGE_KEY = "cd_user_profile";

interface UserProfile {
  name: string;
  email: string;
  avatarUrl: string | null;
}

const DEFAULT_PROFILE: UserProfile = {
  name: "Doãn Duy Lợi",
  email: "user@clouddrive.internal",
  avatarUrl: null,
};

/**
 * Nút tài khoản ở góc trên phải: avatar + tên, bấm để mở menu (Chỉnh sửa hồ sơ, Đăng xuất).
 * "Chỉnh sửa hồ sơ" mở modal đổi tên và tải lên avatar mới.
 */
export function UserProfileSection({ onSignOut }: { onSignOut: () => void }) {
  // Trạng thái hồ sơ người dùng
  const [profile, setProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_PROFILE;
    } catch {
      return DEFAULT_PROFILE;
    }
  });

  // Trạng thái mở/đóng modal
  const [isOpen, setIsOpen] = useState(false);

  // Trạng thái tạm thời trong modal (để lưu hoặc hủy)
  const [tempName, setTempName] = useState(profile.name);
  const [tempAvatar, setTempAvatar] = useState<string | null>(profile.avatarUrl);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Trạng thái mở menu tài khoản; đóng khi bấm ra ngoài hoặc nhấn Esc
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // Khi mở modal, đồng bộ lại dữ liệu tạm từ profile hiện tại
  useEffect(() => {
    if (isOpen) {
      setTempName(profile.name);
      setTempAvatar(profile.avatarUrl);
      setSaveSuccess(false);
    }
  }, [isOpen, profile]);

  // Xử lý khi chọn file ảnh đại diện mới
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Vui lòng chọn một tệp hình ảnh hợp lệ (PNG, JPG, WebP)!");
      return;
    }

    // Giới hạn dung lượng ảnh đại diện client-side tối đa 2MB
    if (file.size > 2 * 1024 * 1024) {
      alert("Ảnh đại diện không được vượt quá 2MB!");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === "string") {
        setTempAvatar(event.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Lưu thông tin hồ sơ
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: UserProfile = {
      ...profile,
      name: tempName.trim() || profile.name,
      avatarUrl: tempAvatar,
    };
    setProfile(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Bỏ qua lỗi lưu quota nếu base64 quá dài
    }
    setSaveSuccess(true);
    setTimeout(() => {
      setIsOpen(false);
      setSaveSuccess(false);
    }, 600);
  };

  // Xóa ảnh đại diện đưa về avatar mặc định
  const handleRemoveAvatar = () => {
    setTempAvatar(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Tạo chữ cái đầu đại diện từ tên (fallback khi không có ảnh)
  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "U";
    const first = parts[0] ?? "";
    if (parts.length === 1) {
      return first.slice(0, 2).toUpperCase();
    }
    const last = parts[parts.length - 1] ?? "";
    const firstChar = first[0] ?? "";
    const lastChar = last[0] ?? "";
    return (firstChar + lastChar).toUpperCase() || "U";
  };

  return (
    <>
      {/* 1. NÚT AVATAR Ở GÓC TRÊN PHẢI + MENU TÀI KHOẢN */}
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className={`flex h-9 cursor-pointer items-center gap-2 border py-1 pr-2.5 pl-1 transition select-none ${
            menuOpen ? "border-ink bg-muted" : "border-line-strong bg-surface hover:border-ink"
          }`}
          aria-label="Tài khoản"
          aria-expanded={menuOpen}
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink text-inverse">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                className="h-full w-full object-cover grayscale"
              />
            ) : (
              <span className="text-[10px] font-semibold tracking-wider">
                {getInitials(profile.name)}
              </span>
            )}
          </div>
          <span className="hidden max-w-36 truncate text-sm font-medium text-ink sm:block">
            {profile.name}
          </span>
          <Icon
            name="chevronRight"
            size={14}
            className={`text-ink-3 transition-transform ${menuOpen ? "-rotate-90" : "rotate-90"}`}
          />
        </button>

        {menuOpen && (
          <div className="absolute top-full right-0 z-50 mt-2 w-64 border border-line bg-surface shadow-xl">
            {/* Tên và email tài khoản */}
            <div className="flex items-center gap-3 border-b border-line p-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink text-inverse">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt=""
                    className="h-full w-full object-cover grayscale"
                  />
                ) : (
                  <span className="text-xs font-semibold">{getInitials(profile.name)}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{profile.name}</p>
                <p className="truncate text-xs text-ink-3">{profile.email}</p>
              </div>
            </div>
            <div className="p-1">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setIsOpen(true);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm text-ink-2 hover:bg-muted hover:text-ink"
              >
                <Icon name="pencil" size={14} /> Chỉnh sửa hồ sơ
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSignOut();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm text-ink-2 hover:bg-ink hover:text-inverse"
              >
                <Icon name="logout" size={14} /> Đăng xuất
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. MODAL CHỈNH SỬA HỒ SƠ TÀI KHOẢN */}
      {isOpen && (
        <Modal
          title="Hồ sơ tài khoản"
          onClose={() => setIsOpen(false)}
          footer={
            <>
              <button type="button" onClick={() => setIsOpen(false)} className="btn btn-secondary">
                Hủy
              </button>
              <button type="submit" form="profile-form" className="btn btn-primary">
                Lưu thay đổi
              </button>
            </>
          }
        >
          <form id="profile-form" onSubmit={handleSave} className="space-y-5">
            {/* Vùng Cập nhật Avatar */}
            <div className="flex flex-col items-center gap-3">
              <div className="group/avatar relative">
                <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-line bg-ink text-2xl font-semibold text-inverse">
                  {tempAvatar ? (
                    <img
                      src={tempAvatar}
                      alt="Xem trước ảnh đại diện"
                      className="h-full w-full object-cover grayscale"
                    />
                  ) : (
                    getInitials(tempName || profile.name)
                  )}
                </div>
                {/* Nút overlay khi hover để đổi ảnh */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-black/50 text-xs font-medium text-white opacity-0 transition group-hover/avatar:opacity-100"
                >
                  Đổi ảnh
                </button>
              </div>

              {/* Các nút tải lên / xoá ảnh */}
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-secondary btn-sm"
                >
                  <Icon name="camera" size={14} /> Tải ảnh mới
                </button>
                {tempAvatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="btn btn-danger btn-sm"
                  >
                    Xoá ảnh
                  </button>
                )}
              </div>
              <p className="text-center text-xs text-ink-3">Hỗ trợ JPG, PNG, WebP (Tối đa 2MB)</p>
            </div>

            {/* Vùng Chỉnh sửa Tên hiển thị */}
            <div>
              <label className="label" htmlFor="profile-name">
                Tên hiển thị *
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                placeholder="Nhập họ và tên..."
                className="field"
              />
            </div>

            {/* Email (Chỉ đọc) */}
            <div>
              <label className="label" htmlFor="profile-email">
                Địa chỉ Email
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={profile.email}
                className="field"
              />
            </div>

            {/* Thông báo thành công */}
            {saveSuccess && (
              <div className="alert">
                <Icon name="check" className="mt-0.5" /> Đã lưu thay đổi thông tin thành công!
              </div>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
