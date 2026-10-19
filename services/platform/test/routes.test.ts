import { listOperations, routeKey } from "@clouddrive/contracts/operations";
import { expect, it } from "vitest";
import { handler as developer } from "../src/functions/developer/handler";

it("route của fn-developer khớp openapi.yaml", () => {
  const expected = listOperations()
    .filter((op) => op.module === "developer")
    .map(routeKey)
    .sort();
  expect(Object.keys(developer.routes).sort()).toEqual(expected);
});
