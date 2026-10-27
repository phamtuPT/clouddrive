// Giả lập API bằng MSW, đọc phản hồi mẫu từ packages/contracts/mocks.
// Thêm mock mới: tạo packages/contracts/mocks/<operationId>.json rồi thêm một dòng ở đây.
import getDeveloperUsage from "@clouddrive/contracts/mocks/getDeveloperUsage.json";
import getNode from "@clouddrive/contracts/mocks/getNode.json";
import getUsage from "@clouddrive/contracts/mocks/getUsage.json";
import listApiKeys from "@clouddrive/contracts/mocks/listApiKeys.json";
import listNodes from "@clouddrive/contracts/mocks/listNodes.json";
import listShares from "@clouddrive/contracts/mocks/listShares.json";
import listTrash from "@clouddrive/contracts/mocks/listTrash.json";
import { http, HttpResponse } from "msw";
import { config } from "../config";

const api = (path: string) => `${config.apiUrl}${path}`;

const notImplemented = () =>
  HttpResponse.json(
    { success: false, error: { code: "NOT_IMPLEMENTED", message: "Chưa có mock cho route này" } },
    { status: 501 },
  );

export const handlers = [
  http.get(api("/nodes"), () => HttpResponse.json(listNodes)),
  http.get(api("/nodes/:id"), () => HttpResponse.json(getNode)),
  http.get(api("/me/usage"), () => HttpResponse.json(getUsage)),
  http.get(api("/shares"), () => HttpResponse.json(listShares)),
  http.get(api("/trash"), () => HttpResponse.json(listTrash)),
  http.get(api("/developer/keys"), () => HttpResponse.json(listApiKeys)),
  http.get(api("/developer/usage"), () => HttpResponse.json(getDeveloperUsage)),
  // Route nào chưa có mock thì trả 501 thay vì gọi ra mạng
  http.all(api("/*"), notImplemented),
];
