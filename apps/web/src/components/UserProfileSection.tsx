import React, { useState, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AVATAR_MAX_BYTES, type AvatarUploadRequest, type Profile } from "@clouddrive/contracts";
import { api, unwrap } from "../api/client";
import { config } from "../config";
import { Icon } from "./Icon";
import { Modal } from "./ui";
import { useI18n } from "../lib/i18n";

type AvatarType = AvatarUploadRequest["mimeType"];
const AVATAR_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];

/** Ảnh mới chọn: tải lên S3 qua presigned URL, trả avatarKey để gắn vào hồ sơ. */
async function uploadAvatar(file: File): Promise<string> {
  const target = await unwrap(
    api.POST("/me/avatar-url", {
      body: { mimeType: file.type as AvatarType, sizeBytes: file.size },
    }),
  );
  const res = await fetch(target.url, { method: "PUT", headers: target.headers, body: file });
  if (!res.ok) throw new Error("Tải ảnh đại diện lên thất bại, vui lòng thử lại.");
  return target.avatarKey;
}

/**
 * Nút tài khoản ở góc trên phải: avatar + tên, bấm để mở menu (Chỉnh sửa hồ sơ, Đăng xuất).
 * Hồ sơ lấy từ GET /me (DynamoDB); "Chỉnh sửa hồ sơ" đổi tên và tải ảnh đại diện lên S3.
 */
export function UserProfileSection({ onSignOut }: { onSignOut: () => void }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["profile"], queryFn: () => unwrap(api.GET("/me")) });
  // Chưa tải xong thì hiện khung trống, không hiện tên giả
  const profile: Pick<Profile, "displayName" | "email" | "avatarUrl"> = data ?? {
    displayName: "…",
    email: null,
    avatarUrl: null,
  };

  // Trạng thái mở/đóng modal
  const [isOpen, setIsOpen] = useState(false);

  // Trạng thái tạm thời trong modal (để lưu hoặc hủy)
  const [tempName, setTempName] = useState(profile.displayName);
  /** Ảnh đang xem trước: URL hiện tại, object URL của tệp mới chọn, hoặc null nếu bỏ ảnh. */
  const [tempAvatar, setTempAvatar] = useState<string | null>(profile.avatarUrl);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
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
      setTempName(profile.displayName);
      setTempAvatar(profile.avatarUrl);
      setPendingFile(null);
      setAvatarRemoved(false);
      setFormError(null);
      setSaveSuccess(false);
    }
  }, [isOpen]);

  // Giải phóng object URL của ảnh xem trước
  useEffect(() => {
    if (!tempAvatar?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(tempAvatar);
  }, [tempAvatar]);

  const save = useMutation({
    mutationFn: async () => {
      const displayName = tempName.trim();
      const avatarKey = pendingFile
        ? await uploadAvatar(pendingFile)
        : avatarRemoved
          ? null
          : undefined;
      return unwrap(
        api.PATCH("/me", {
          body: {
            ...(displayName && displayName !== profile.displayName ? { displayName } : {}),
            ...(avatarKey !== undefined ? { avatarKey } : {}),
          },
        }),
      );
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["profile"], updated);
      setSaveSuccess(true);
      setTimeout(() => {
        setIsOpen(false);
        setSaveSuccess(false);
      }, 600);
    },
    onError: (error: Error) => setFormError(error.message),
  });

  // Xử lý khi chọn file ảnh đại diện mới
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);

    if (!AVATAR_TYPES.includes(file.type)) {
      setFormError(t("profile.avatarTypeErr"));
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setFormError(t("profile.avatarSizeErr"));
      return;
    }
    setPendingFile(file);
    setAvatarRemoved(false);
    setTempAvatar(URL.createObjectURL(file));
  };

  // Lưu thông tin hồ sơ (bỏ qua nếu không có gì thay đổi)
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nameChanged = tempName.trim() !== "" && tempName.trim() !== profile.displayName;
    if (!nameChanged && !pendingFile && !avatarRemoved) {
      setIsOpen(false);
      return;
    }
    save.mutate();
  };

  // Xóa ảnh đại diện đưa về avatar mặc định
  const handleRemoveAvatar = () => {
    setTempAvatar(null);
    setPendingFile(null);
    setAvatarRemoved(true);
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
                alt={profile.displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-[10px] font-semibold tracking-wider">
                {getInitials(profile.displayName)}
              </span>
            )}
          </div>
          <span className="hidden max-w-36 truncate text-sm font-medium text-ink sm:block">
            {profile.displayName}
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
                  <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-xs font-semibold">{getInitials(profile.displayName)}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{profile.displayName}</p>
                <p className="truncate text-xs text-ink-3">{profile.email ?? ""}</p>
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
                <Icon name="pencil" size={14} /> {t("nav.editProfile")}
              </button>
              {/* Cổng developer (tài liệu, SDK, Developer Console) mở ở tab mới để không rời Drive */}
              <a
                href={config.developersUrl}
                target="_blank"
                rel="noopener"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-ink-2 hover:bg-muted hover:text-ink"
              >
                <Icon name="code" size={14} /> {t("nav.developer")}
                <Icon name="externalLink" size={12} className="ml-auto text-ink-3" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSignOut();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm text-ink-2 hover:bg-ink hover:text-inverse"
              >
                <Icon name="logout" size={14} /> {t("nav.signOut")}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. MODAL CHỈNH SỬA HỒ SƠ TÀI KHOẢN */}
      {isOpen && (
        <Modal
          title={t("profile.title")}
          onClose={() => setIsOpen(false)}
          footer={
            <>
              <button type="button" onClick={() => setIsOpen(false)} className="btn btn-secondary">
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                form="profile-form"
                className="btn btn-primary"
                disabled={save.isPending}
              >
                {save.isPending ? t("common.saving") : t("common.save")}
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
                      alt={t("profile.changeAvatar")}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(tempName || profile.displayName)
                  )}
                </div>
                {/* Nút overlay khi hover để đổi ảnh */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-black/50 text-xs font-medium text-white opacity-0 transition group-hover/avatar:opacity-100"
                >
                  {t("profile.changeAvatar")}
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
                  <Icon name="camera" size={14} /> {t("profile.uploadNewAvatar")}
                </button>
                {tempAvatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="btn btn-danger btn-sm"
                  >
                    {t("profile.removeAvatar")}
                  </button>
                )}
              </div>
              <p className="text-center text-xs text-ink-3">{t("profile.avatarHint")}</p>
            </div>

            {/* Vùng Chỉnh sửa Tên hiển thị */}
            <div>
              <label className="label" htmlFor="profile-name">
                {t("profile.displayName")} *
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                placeholder={t("profile.namePlaceholder")}
                className="field"
              />
            </div>

            {/* Email (Chỉ đọc) */}
            <div>
              <label className="label" htmlFor="profile-email">
                {t("profile.emailAddress")}
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={profile.email ?? ""}
                className="field"
              />
            </div>

            {formError && (
              <div className="alert">
                <Icon name="x" className="mt-0.5" /> {formError}
              </div>
            )}

            {/* Thông báo thành công */}
            {saveSuccess && (
              <div className="alert">
                <Icon name="check" className="mt-0.5" /> {t("profile.saveSuccess")}
              </div>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
