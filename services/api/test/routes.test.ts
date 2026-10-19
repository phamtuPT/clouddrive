// Đảm bảo mỗi hàm Lambda khai báo đúng và đủ route như openapi.yaml (x-cd-module).
import { listOperations, routeKey } from "@clouddrive/contracts/operations";
import { describe, expect, it } from "vitest";
import { handler as nodes } from "../src/functions/nodes/handler";
import { handler as shares } from "../src/functions/shares/handler";
import { handler as transfer } from "../src/functions/transfer/handler";
import { handler as trash } from "../src/functions/trash/handler";

const ops = listOperations();
const routers = { nodes, transfer, shares, trash };

describe("route khớp openapi.yaml", () => {
  for (const [module, router] of Object.entries(routers)) {
    it(module, () => {
      const expected = ops
        .filter((op) => op.module === module)
        .map(routeKey)
        .sort();
      expect(Object.keys(router.routes).sort()).toEqual(expected);
    });
  }
});
