// 由 schemas/*.json 生成 integration/schemas.js（前端可直接 import，无需 JSON 导入语法）
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const schemaDir = join(here, "..", "schemas");
const outDir = join(here, "..", "integration");
mkdirSync(outDir, { recursive: true });

const files = readdirSync(schemaDir).filter(function (f) { return f.endsWith(".json"); }).sort();
const parts = [];
const ids = [];
files.forEach(function (f) {
  const schema = JSON.parse(readFileSync(join(schemaDir, f), "utf8"));
  ids.push(schema.form_id);
  const body = JSON.stringify(schema, null, 2).split("\n").join("\n  ");
  parts.push("  " + JSON.stringify(schema.form_id) + ": " + body);
});

const header = "// 本文件由 tools/build-schemas-js.js 自动生成，请勿手改；修改 schemas/*.json 后重新生成。\n";
const text = header + "export const SCHEMAS = {\n" + parts.join(",\n") + "\n};\n";
writeFileSync(join(outDir, "schemas.js"), text, "utf8");
console.log("generated integration/schemas.js: " + ids.join(", "));
