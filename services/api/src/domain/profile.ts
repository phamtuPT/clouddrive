// Hồ sơ người dùng (GET/PATCH /me, POST /me/avatar-url): DynamoDB item PROFILE + ảnh đại diện trên S3 riêng tư.
import { randomUUID } from "node:crypto";
import {
  AVATAR_MAX_BYTES,
  PUT_URL_TTL_SECONDS,
  THUMBNAIL_URL_TTL_SECONDS,
  type AvatarUpload,
  type AvatarUploadRequest,
  type Profile,
} from "@clouddrive/contracts";
import {
  AppError,
  ensureProfile,
  logger,
  updateProfileFields,
  type UserProfileItem,
} from "@clouddrive/core";
import { getAdapter } from "@clouddrive/storage";

/** Claim của ID token Cognito mà API Gateway chuyển vào event (kênh web). */
export type IdentityClaims = { email?: string; name?: string; picture?: string };

const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
const avatarPrefix = (userId: string) => `a/${userId}/`;
const storage = () => getAdapter("s3");

/** Tên mặc định: claim name (Google), không thì phần trước @ của email. */
export function defaultDisplayName(claims: IdentityClaims): string {
  const name = claims.name?.trim();
  if (name) return name.slice(0, 80);
  return claims.email?.split("@")[0] || "Người dùng";
}

async function present(
  userId: string,
  item: UserProfileItem,
  claims: IdentityClaims,
): Promise<Profile> {
  const avatarUrl = item.avatarKey
    ? await storage().presignGet(item.avatarKey, { expiresIn: THUMBNAIL_URL_TTL_SECONDS })
    : (claims.picture ?? null);
  return {
    userId,
    email: item.email ?? claims.email ?? null,
    displayName: item.displayName,
    avatarUrl,
    quotaBytes: item.quotaBytes,
    usedBytes: item.usedBytes,
    createdAt: item.createdAt,
  };
}

export async function getProfile(userId: string, claims: IdentityClaims): Promise<Profile> {
  const item = await ensureProfile(userId, {
    displayName: defaultDisplayName(claims),
    email: claims.email,
  });
  return present(userId, item, claims);
}

export async function createAvatarUploadUrl(
  userId: string,
  body: AvatarUploadRequest,
): Promise<AvatarUpload> {
  if (body.sizeBytes > AVATAR_MAX_BYTES)
    throw new AppError("FILE_TOO_LARGE", "Ảnh đại diện tối đa 2 MB");
  const avatarKey = `${avatarPrefix(userId)}${randomUUID()}.${EXTENSIONS[body.mimeType]}`;
  const url = await storage().presignPut(avatarKey, {
    contentType: body.mimeType,
    expiresIn: PUT_URL_TTL_SECONDS,
  });
  return {
    url,
    headers: { "Content-Type": body.mimeType },
    avatarKey,
    expiresAt: new Date(Date.now() + PUT_URL_TTL_SECONDS * 1000).toISOString(),
  };
}

/** Ảnh vừa tải lên phải đúng chỗ của người dùng, là ảnh và không quá 2 MB; sai thì xoá luôn. */
async function verifyAvatar(userId: string, avatarKey: string): Promise<void> {
  if (!avatarKey.startsWith(avatarPrefix(userId)) || avatarKey.includes(".."))
    throw new AppError("VALIDATION_ERROR", "avatarKey không hợp lệ");
  const head = await storage().head(avatarKey);
  if (!head) throw new AppError("UPLOAD_INCOMPLETE", "Chưa thấy ảnh đã tải lên");
  const valid = head.size <= AVATAR_MAX_BYTES && Object.hasOwn(EXTENSIONS, head.contentType ?? "");
  if (!valid) {
    await storage().delete(avatarKey);
    throw new AppError(
      head.size > AVATAR_MAX_BYTES ? "FILE_TOO_LARGE" : "VALIDATION_ERROR",
      "Ảnh đại diện phải là JPEG, PNG hoặc WebP, tối đa 2 MB",
    );
  }
}

export async function updateProfile(
  userId: string,
  claims: IdentityClaims,
  body: { displayName?: string; avatarKey?: string | null },
): Promise<Profile> {
  const current = await ensureProfile(userId, {
    displayName: defaultDisplayName(claims),
    email: claims.email,
  });
  if (body.avatarKey) await verifyAvatar(userId, body.avatarKey);
  const updated = await updateProfileFields(userId, body);
  // Ảnh cũ không còn ai dùng: xoá cho đỡ tốn chỗ (lỗi chỉ ghi log)
  if (body.avatarKey !== undefined && current.avatarKey && current.avatarKey !== body.avatarKey)
    await storage()
      .delete(current.avatarKey)
      .catch((error: unknown) =>
        logger.warn("Không xoá được ảnh đại diện cũ", { userId, error: error as Error }),
      );
  return present(userId, updated, claims);
}
