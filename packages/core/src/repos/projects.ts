import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { PROJECT_ID_PREFIX } from "@clouddrive/contracts";
import { ddb, tableName } from "../ddb";
import { keys } from "../keys";

/**
 * Dự án của developer (bản ghi PROJECT#{projectId} / META, fn-developer ghi).
 * projectId (prj_…) đồng thời là "chủ dữ liệu" của kho dự án: tệp, hồ sơ dung lượng, chia sẻ, thùng rác
 * của dự án nằm dưới USER#{projectId} y như của một người dùng, nên mọi logic tệp dùng lại nguyên vẹn
 * và dữ liệu dự án không bao giờ lẫn với Drive cá nhân của chủ dự án.
 */
export type ProjectItem = {
  PK: string;
  SK: string;
  ownerUserId: string;
  name: string;
  createdAt: string;
  deletedAt?: string;
};

export const isProjectId = (id: string) => id.startsWith(PROJECT_ID_PREFIX);

export async function getProject(projectId: string): Promise<ProjectItem | null> {
  if (!isProjectId(projectId)) return null;
  const { Item } = await ddb().send(
    new GetCommand({
      TableName: tableName(),
      Key: { PK: keys.projectPk(projectId), SK: keys.metaSk() },
    }),
  );
  const item = Item as ProjectItem | undefined;
  return item && !item.deletedAt ? item : null;
}

// Quyền sở hữu dự án hầu như không đổi; nhớ 60 giây để mỗi request kênh web không phải đọc thêm.
const OWNER_CACHE_MS = 60_000;
const ownerCache = new Map<string, { owner: string | null; at: number }>();

/** Chủ của dự án còn hoạt động, null nếu không có hoặc đã xoá. */
export async function getProjectOwner(projectId: string): Promise<string | null> {
  const hit = ownerCache.get(projectId);
  if (hit && Date.now() - hit.at < OWNER_CACHE_MS) return hit.owner;
  const owner = (await getProject(projectId))?.ownerUserId ?? null;
  ownerCache.set(projectId, { owner, at: Date.now() });
  return owner;
}

/** Chỉ dùng trong unit test. */
export function resetProjectOwnerCache() {
  ownerCache.clear();
}
