import {
  AdminLinkProviderForUserCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import type { PreSignUpTriggerEvent } from "aws-lambda";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it } from "vitest";
import {
  GOOGLE_TAKEN_MESSAGE,
  handler,
  parseExternalUserName,
} from "../src/functions/cognito-presignup/handler";

const cognito = mockClient(CognitoIdentityProviderClient);

const event = (triggerSource: string, userName: string, email = "An@Example.com") =>
  ({
    triggerSource,
    userName,
    userPoolId: "ap-southeast-1_pool",
    request: { userAttributes: { email } },
    response: {},
  }) as unknown as PreSignUpTriggerEvent;

beforeEach(() => cognito.reset());

describe("parseExternalUserName", () => {
  it("tách provider và id", () => {
    expect(parseExternalUserName("Google_10_20")).toEqual({
      providerName: "Google",
      providerUserId: "10_20",
    });
  });
});

describe("đăng nhập Google lần đầu", () => {
  it("gộp vào tài khoản email đã xác thực cùng địa chỉ", async () => {
    cognito
      .on(ListUsersCommand)
      .resolves({ Users: [{ Username: "native-uuid", UserStatus: "CONFIRMED" }] });
    cognito.on(AdminLinkProviderForUserCommand).resolves({});

    await handler(event("PreSignUp_ExternalProvider", "Google_123"));

    expect(cognito.commandCalls(ListUsersCommand)[0]!.args[0].input.Filter).toBe(
      'email = "an@example.com"',
    );
    const link = cognito.commandCalls(AdminLinkProviderForUserCommand)[0]!.args[0].input;
    expect(link.DestinationUser).toEqual({
      ProviderName: "Cognito",
      ProviderAttributeValue: "native-uuid",
    });
    expect(link.SourceUser).toMatchObject({
      ProviderName: "Google",
      ProviderAttributeValue: "123",
    });
  });

  it("không gộp nếu tài khoản email chưa xác thực", async () => {
    cognito
      .on(ListUsersCommand)
      .resolves({ Users: [{ Username: "native-uuid", UserStatus: "UNCONFIRMED" }] });
    await handler(event("PreSignUp_ExternalProvider", "Google_123"));
    expect(cognito.commandCalls(AdminLinkProviderForUserCommand)).toHaveLength(0);
  });
});

describe("đăng ký bằng email", () => {
  it("từ chối khi email đã dùng Google", async () => {
    cognito
      .on(ListUsersCommand)
      .resolves({ Users: [{ Username: "google_123", UserStatus: "EXTERNAL_PROVIDER" }] });
    await expect(handler(event("PreSignUp_SignUp", "an@example.com"))).rejects.toThrow(
      GOOGLE_TAKEN_MESSAGE,
    );
  });

  it("cho qua khi email chưa ai dùng", async () => {
    cognito.on(ListUsersCommand).resolves({ Users: [] });
    const ev = event("PreSignUp_SignUp", "an@example.com");
    await expect(handler(ev)).resolves.toBe(ev);
  });
});
