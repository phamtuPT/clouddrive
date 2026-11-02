// Hồ sơ người dùng: cùng item PROFILE với bộ đếm dung lượng (nodes.ts), thêm tên hiển thị và ảnh đại diện.
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { DEFAULT_QUOTA_BYTES } from "@clouddrive/contracts";
import { ddb, tableName } from "../ddb";
import { keys } from "../keys";
import type { ProfileItem } from "./nodes";

export type UserProfileItem = ProfileItem & {
  email?: string;
  displayName: string;
  /** Khoá S3 của ảnh tự tải lên; không có thì dùng ảnh Google (claim picture). */
  avatarKey?: string;
  createdAt: string;
};

const profileKey = (userId: string) => ({ PK: keys.userPk(userId), SK: keys.profileSk() });

/**
 * Đọc hồ sơ, tạo lười nếu chưa có (một lệnh ghi duy nhất, an toàn khi gọi đồng thời).
 * Chỉ điền giá trị mặc định cho trường còn thiếu; email luôn cập nhật theo token mới nhất.
 */
export async function ensureProfile(
  userId: string,
  defaults: { displayName: string; email?: string },
): Promise<UserProfileItem> {
  const result = await ddb().send(
    new UpdateCommand({
      TableName: tableName(),
      Key: profileKey(userId),
      UpdateExpression: [
        "SET displayName = if_not_exists(displayName, :name)",
        "createdAt = if_not_exists(createdAt, :now)",
        "quotaBytes = if_not_exists(quotaBytes, :quota)",
        "usedBytes = if_not_exists(usedBytes, :zero)",
        "reservedBytes = if_not_exists(reservedBytes, :zero)",
        ...(defaults.email ? ["email = :email"] : []),
      ].join(", "),
      ExpressionAttributeValues: {
        ":name": defaults.displayName,
        ":now": new Date().toISOString(),
        ":quota": DEFAULT_QUOTA_BYTES,
        ":zero": 0,
        ...(defaults.email ? { ":email": defaults.email } : {}),
      },
      ReturnValues: "ALL_NEW",
    }),
  );
  return result.Attributes as UserProfileItem;
}

/** Đổi tên hiển thị và/hoặc ảnh đại diện (avatarKey = null thì xoá). Hồ sơ phải có sẵn. */
export async function updateProfileFields(
  userId: string,
  fields: { displayName?: string; avatarKey?: string | null },
): Promise<UserProfileItem> {
  const sets: string[] = [];
  const values: Record<string, unknown> = {};
  if (fields.displayName !== undefined) {
    sets.push("displayName = :name");
    values[":name"] = fields.displayName;
  }
  if (typeof fields.avatarKey === "string") {
    sets.push("avatarKey = :avatar");
    values[":avatar"] = fields.avatarKey;
  }
  const expression = [
    sets.length ? `SET ${sets.join(", ")}` : "",
    fields.avatarKey === null ? "REMOVE avatarKey" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const result = await ddb().send(
    new UpdateCommand({
      TableName: tableName(),
      Key: profileKey(userId),
      UpdateExpression: expression,
      ConditionExpression: "attribute_exists(PK)",
      ExpressionAttributeValues: sets.length ? values : undefined,
      ReturnValues: "ALL_NEW",
    }),
  );
  return result.Attributes as UserProfileItem;
}
