// Bộ đếm dung lượng khi nhiều request cùng ghi vào một hồ sơ (phát hiện khi load test 50 lượt tải song song).
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../src/errors";
import { reserveQuota } from "../src/repos/nodes";

const ddbMock = mockClient(DynamoDBDocumentClient);
const conditionFailed = () =>
  Object.assign(new Error("condition"), { name: "ConditionalCheckFailedException" });

beforeEach(() => {
  process.env.TABLE_NAME = "test-table";
  ddbMock.reset();
  ddbMock.on(GetCommand).resolves({
    Item: { PK: "USER#u1", SK: "PROFILE", quotaBytes: 1000, usedBytes: 100, reservedBytes: 0 },
  });
  vi.spyOn(Math, "random").mockReturnValue(0); // không chờ thật giữa các lần thử
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("reserveQuota khi ghi đồng thời", () => {
  it("đọc nhất quán và thử lại tới khi ghi được", async () => {
    ddbMock
      .on(UpdateCommand)
      .rejectsOnce(conditionFailed())
      .rejectsOnce(conditionFailed())
      .rejectsOnce(conditionFailed())
      .resolves({});

    await reserveQuota("u1", 50);

    expect(ddbMock.commandCalls(UpdateCommand)).toHaveLength(4);
    const gets = ddbMock.commandCalls(GetCommand);
    expect(gets).toHaveLength(4);
    expect(gets.every((call) => call.args[0].input.ConsistentRead === true)).toBe(true);
    expect(ddbMock.commandCalls(UpdateCommand)[3]!.args[0].input.ExpressionAttributeValues).toEqual(
      expect.objectContaining({ ":u": 100, ":r": 50 }),
    );
  });

  it("hết lượt thử thì trả 429 RATE_LIMITED (client thử lại được) thay vì lỗi 500", async () => {
    ddbMock.on(UpdateCommand).rejects(conditionFailed());

    const error = await reserveQuota("u1", 50).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("RATE_LIMITED");
    expect((error as AppError).status).toBe(429);
    expect(ddbMock.commandCalls(UpdateCommand)).toHaveLength(10);
  });

  it("vượt hạn mức vẫn báo STORAGE_QUOTA_EXCEEDED ngay, không thử lại", async () => {
    const error = await reserveQuota("u1", 2000).catch((e: unknown) => e);

    expect((error as AppError).code).toBe("STORAGE_QUOTA_EXCEEDED");
    expect(ddbMock.commandCalls(UpdateCommand)).toHaveLength(0);
  });
});
