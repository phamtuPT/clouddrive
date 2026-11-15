// Hàm dựng khoá DynamoDB (mục 4.1 của đặc tả).
// MỌI khoá PK/SK/GSI phải dựng qua đây — không ai tự ghép chuỗi "USER#" + id ở chỗ khác.
import type { NodeType } from "@clouddrive/contracts";

const ROOT = "ROOT";

export const keys = {
  // ----- Hồ sơ người dùng
  userPk: (userId: string) => `USER#${userId}`,
  profileSk: () => "PROFILE",

  // ----- Node (tệp / thư mục)
  nodeSk: (nodeId: string) => `NODE#${nodeId}`,
  /** GSI1 khi node đang hoạt động (status = ready): liệt kê con của một thư mục. */
  childrenGsi1Pk: (userId: string, parentId: string | null) =>
    `PARENT#${userId}#${parentId ?? ROOT}`,
  childrenGsi1Sk: (type: NodeType, name: string, nodeId: string) =>
    `${type === "folder" ? "D" : "F"}#${nameKey(name)}#${nodeId}`,
  /** GSI1 khi node nằm trong thùng rác (chỉ node gốc được xoá, không phải các con). */
  trashGsi1Pk: (userId: string) => `TRASH#${userId}`,
  trashGsi1Sk: (trashedAt: string) => trashedAt,
  /** GSI2: việc của job dọn rác. */
  purgeGsi2Pk: () => "JOB#PURGE",
  purgeGsi2Sk: (purgeAfter: string, userId: string, nodeId: string) =>
    `${purgeAfter}#${userId}#${nodeId}`,
  pendingGsi2Pk: () => "JOB#PENDING",
  pendingGsi2Sk: (createdAt: string, userId: string, nodeId: string) =>
    `${createdAt}#${userId}#${nodeId}`,

  // ----- Khoá tên thư mục (POST /folders/resolve với create = true)
  folderNameSk: (parentId: string | null, name: string) =>
    `FOLDERNAME#${parentId ?? ROOT}#${nameKey(name)}`,

  // ----- Link chia sẻ
  sharePk: (shareId: string) => `SHARE#${shareId}`,
  metaSk: () => "META",
  sharesGsi1Pk: (userId: string) => `SHARES#${userId}`,

  // ----- Khoá API
  apiKeyPk: (apiKeyId: string) => `APIKEY#${apiKeyId}`,
  apiKeysGsi1Pk: (userId: string) => `APIKEYS#${userId}`,

  // ----- Dự án của developer (kho tệp của dự án nằm dưới userPk(projectId))
  projectPk: (projectId: string) => `PROJECT#${projectId}`,
  projectsGsi1Pk: (ownerUserId: string) => `PROJECTS#${ownerUserId}`,
};

export const GSI1 = "GSI1";
export const GSI2 = "GSI2";

/**
 * Khoá sắp xếp theo tên: viết thường, bỏ dấu tiếng Việt, gộp khoảng trắng.
 * "Đà Nẵng" → "da nang", để xếp cạnh "Da Lat" chứ không nằm sau "Z".
 */
export function nameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
