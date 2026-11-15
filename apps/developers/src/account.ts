// Tài khoản đang đăng nhập cổng, để thanh trên hiện avatar thay cho nút "Lấy API key".
// Không import Amplify: console ghi hồ sơ vào đây sau khi đăng nhập, các trang tài liệu chỉ đọc bản lưu
// (kèm kiểm tra Amplify còn phiên trong localStorage), nên không phải tải Amplify chỉ để vẽ header.
import { useSyncExternalStore } from "react";
import { config } from "./config";

export type PortalAccount = {
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
};

const STORAGE_KEY = "cd_portal_account";
const listeners = new Set<() => void>();

/** Amplify lưu người dùng cuối cùng theo client id; còn khoá này nghĩa là còn phiên đăng nhập. */
function hasCognitoSession(): boolean {
  const clientId = config.cognito.clientId;
  if (!clientId) return false;
  try {
    return Boolean(localStorage.getItem(`CognitoIdentityServiceProvider.${clientId}.LastAuthUser`));
  } catch {
    return false;
  }
}

function load(): PortalAccount | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw && hasCognitoSession() ? (JSON.parse(raw) as PortalAccount) : null;
  } catch {
    return null;
  }
}

let current = load();

export function setAccount(account: PortalAccount | null): void {
  current = account;
  try {
    if (account) localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Trình duyệt chặn localStorage: header vẫn đúng trong lần mở trang này
  }
  listeners.forEach((listener) => listener());
}

export function useAccount(): PortalAccount | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null,
  );
}

/** Đăng xuất từ bất kỳ trang nào: chỉ lúc này mới tải Amplify. */
export async function signOutEverywhere(): Promise<void> {
  setAccount(null);
  const auth = await import("./auth");
  auth.configureAuth();
  await auth.signOut();
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0]![0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]![0] ?? "") : "";
  return (first + last).toUpperCase();
}
