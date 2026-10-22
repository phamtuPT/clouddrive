import React, { useState, useEffect, useRef } from "react";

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
 * Thành phần hiển thị Avatar tài khoản + Tên người dùng tại góc dưới Sidebar (khoanh đỏ).
 * Hỗ trợ nhấp vào để mở modal chỉnh sửa tên và tải lên avatar mới.
 */
export function UserProfileSection() {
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
      {/* 1. KHU VỰC HIỂN THỊ TRÊN SIDEBAR (ngay trên nút Đăng xuất) */}
      <div
        onClick={() => setIsOpen(true)}
        className="group flex items-center gap-3 rounded-xl p-2 transition-all hover:bg-blue-50/70 border border-transparent hover:border-blue-100 cursor-pointer select-none"
        title="Nhấp để cập nhật hồ sơ cá nhân"
      >
        {/* Avatar tròn */}
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 font-semibold text-white shadow-xs overflow-hidden ring-2 ring-blue-100 group-hover:ring-blue-300 transition">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="text-xs tracking-wider">{getInitials(profile.name)}</span>
          )}
          {/* Badge trạng thái trực tuyến */}
          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-white" />
        </div>

        {/* Thông tin tên và tài khoản */}
        <div className="flex-1 min-w-0">
          <p className="truncate text-sm font-semibold text-gray-800 group-hover:text-blue-700 transition">
            {profile.name}
          </p>
          <p className="truncate text-xs text-gray-400">
            {profile.email}
          </p>
        </div>

        {/* Icon chỉnh sửa nhẹ nhàng */}
        <span className="text-gray-400 group-hover:text-blue-600 text-xs transition">
          ✏️
        </span>
      </div>

      {/* 2. MODAL CHỈNH SỬA HỒ SƠ TÀI KHOẢN */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-gray-100 transform transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">👤</span>
                <h3 className="text-lg font-bold text-gray-800">Hồ sơ tài khoản</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-5">
              {/* Vùng Cập nhật Avatar */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative group/avatar">
                  <div className="h-24 w-24 rounded-full overflow-hidden ring-4 ring-blue-50 shadow-md flex items-center justify-center bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-bold text-2xl">
                    {tempAvatar ? (
                      <img
                        src={tempAvatar}
                        alt="Xem trước ảnh đại diện"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(tempName || profile.name)
                    )}
                  </div>
                  {/* Nút overlay khi hover để đổi ảnh */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white opacity-0 group-hover/avatar:opacity-100 transition duration-150 cursor-pointer text-xs font-medium"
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
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                  >
                    📷 Tải ảnh mới
                  </button>
                  {tempAvatar && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 transition cursor-pointer"
                    >
                      Xoá ảnh
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 text-center">
                  Hỗ trợ JPG, PNG, WebP (Tối đa 2MB)
                </p>
              </div>

              {/* Vùng Chỉnh sửa Tên hiển thị */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-gray-700">
                  Tên hiển thị <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={tempName}
                  onChange={(e) => setTempName(e.target.value)}
                  placeholder="Nhập họ và tên..."
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm text-gray-800 placeholder-gray-400 focus:border-blue-500 focus:outline-hidden focus:ring-2 focus:ring-blue-100 transition"
                />
              </div>

              {/* Email (Chỉ đọc) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-gray-500">
                  Địa chỉ Email
                </label>
                <input
                  type="email"
                  disabled
                  value={profile.email}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm text-gray-500 cursor-not-allowed"
                />
              </div>

              {/* Thông báo thành công */}
              {saveSuccess && (
                <div className="rounded-lg bg-green-50 p-2.5 text-center text-xs font-medium text-green-700 border border-green-200">
                  ✓ Đã lưu thay đổi thông tin thành công!
                </div>
              )}

              {/* Footer: Nút Huỷ và Lưu */}
              <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-3">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 shadow-sm transition cursor-pointer"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
