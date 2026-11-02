import { readFileSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { parse } from "yaml";

/**
 * Plugin Vite sinh module `virtual:ext-api` từ packages/contracts/openapi.yaml: chỉ các operation mở kênh
 * `ext` (Developer API), kèm tham số, các trường của body và một body mẫu. Trang /developer/docs đọc module
 * này nên tài liệu luôn khớp với hợp đồng API, không cần sửa tay khi thêm endpoint.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Schema = any;

export type ExtField = { name: string; type: string; required: boolean; description?: string };
export type ExtParam = ExtField & { in: "path" | "query" };
export type ExtOperation = {
  operationId: string;
  method: string;
  path: string;
  tag: string;
  summary: string;
  description?: string;
  params: ExtParam[];
  bodyFields: ExtField[];
  bodyExample?: string;
  response?: string;
};

const SPEC = path.resolve(import.meta.dirname, "../../packages/contracts/openapi.yaml");
const VIRTUAL_ID = "virtual:ext-api";
const METHODS = ["get", "post", "put", "patch", "delete"];

export function buildExtOperations(specText: string): ExtOperation[] {
  const spec = parse(specText);
  const resolve = (s: Schema): Schema =>
    s?.$ref
      ? resolve(
          s.$ref
            .split("/")
            .slice(1)
            .reduce((o: Schema, k: string) => o[k], spec),
        )
      : s;

  const typeOf = (raw: Schema): string => {
    const s = resolve(raw);
    if (!s) return "any";
    if (s.enum) return s.enum.map((v: unknown) => (v === null ? "null" : String(v))).join(" | ");
    if (s.type === "array") return `${typeOf(s.items)}[]`;
    return ([] as string[]).concat(s.type ?? "object").join(" | ");
  };

  const exampleOf = (raw: Schema, name = ""): unknown => {
    const s = resolve(raw);
    if (s.examples) return s.examples[0];
    if (s.default !== undefined) return s.default;
    if (s.enum) return s.enum[0];
    const types = ([] as string[]).concat(s.type ?? "object");
    if (types.includes("null") && /parentId/.test(name)) return null;
    if (types.includes("integer") || types.includes("number"))
      return name === "sizeBytes" ? 1048576 : 1;
    if (types.includes("boolean")) return false;
    if (types.includes("array")) return [exampleOf(s.items)];
    if (types.includes("object")) return {};
    if (name === "name") return "image.png";
    if (name === "mimeType") return "image/png";
    return "string";
  };

  const fieldsOf = (raw: Schema): ExtField[] => {
    const s = resolve(raw);
    const required: string[] = s?.required ?? [];
    return Object.entries(s?.properties ?? {}).map(([name, prop]) => ({
      name,
      type: typeOf(prop),
      required: required.includes(name),
      description: resolve(prop).description,
    }));
  };

  const operations: ExtOperation[] = [];
  for (const [opPath, item] of Object.entries<Schema>(spec.paths)) {
    for (const method of METHODS) {
      const op = item[method];
      if (!op?.["x-cd-channels"]?.includes("ext")) continue;
      const params = [...(item.parameters ?? []), ...(op.parameters ?? [])]
        .map(resolve)
        .map((p: Schema) => ({
          name: p.name,
          in: p.in,
          type: typeOf(p.schema),
          required: Boolean(p.required),
          description: p.description,
        }));
      const body = op.requestBody?.content?.["application/json"]?.schema;
      const bodyFields = body ? fieldsOf(body) : [];
      const bodySchema = body && resolve(body);
      const example =
        body &&
        Object.fromEntries(
          bodyFields
            .filter((f) => f.required || resolve(bodySchema.properties[f.name]).examples)
            .map((f) => [f.name, exampleOf(bodySchema.properties[f.name], f.name)]),
        );
      const ok = op.responses?.["200"] ?? op.responses?.["201"];
      const response = ok?.content?.["application/json"]?.schema?.$ref;
      operations.push({
        operationId: op.operationId,
        method: method.toUpperCase(),
        path: opPath,
        tag: op.tags?.[0] ?? "other",
        summary: op.summary ?? "",
        description: op.description,
        params,
        bodyFields,
        bodyExample: example ? JSON.stringify(example, null, 2) : undefined,
        response: response
          ?.split("/")
          .pop()
          ?.replace(/Envelope$/, ""),
      });
    }
  }
  return operations;
}

export function extApiSpec(): Plugin {
  return {
    name: "clouddrive-ext-api-spec",
    resolveId: (id) => (id === VIRTUAL_ID ? `\0${VIRTUAL_ID}` : undefined),
    load(id) {
      if (id !== `\0${VIRTUAL_ID}`) return;
      this.addWatchFile(SPEC);
      const ops = buildExtOperations(readFileSync(SPEC, "utf8"));
      return `export default ${JSON.stringify(ops)};`;
    },
  };
}
