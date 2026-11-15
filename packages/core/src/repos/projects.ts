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

/**
 * Chủ của dự án còn hoạt động, null nếu không có hoặc đã xoá. Không cache: dự án vừa xoá phải bị chặn
 * ngay (nếu nhớ kết quả, kho của dự án đã xoá vẫn nhận tệp mới trong thời gian cache). Chỉ request của
 * cổng developer có header dự án mới gọi tới đây, mỗi lần một GetItem.
 */
export async function getProjectOwner(projectId: string): Promise<string | null> {
  return (await getProject(projectId))?.ownerUserId ?? null;
}
