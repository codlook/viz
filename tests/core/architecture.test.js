// Architecture rules enforced as tests (Deno only: reads the source tree).
//  - core imports only core; every engine imports only core and its own folder;
//  - src/index.js is the single place that wires engines together, lazily;
//  - no eval / new Function / innerHTML assignments with data anywhere in src.
import { assert, test } from "../harness.js";

const isDeno = typeof Deno !== "undefined";
const SRC = new URL("../../src/", import.meta.url);

/** @param {URL} dir @returns {Promise<string[]>} relative paths like "charts/index.js" */
async function walk(dir, prefix = "") {
  /** @type {string[]} */
  const out = [];
  for await (const e of Deno.readDir(dir)) {
    if (e.isDirectory) out.push(...(await walk(new URL(`${e.name}/`, dir), `${prefix}${e.name}/`)));
    else if (e.name.endsWith(".js")) out.push(`${prefix}${e.name}`);
  }
  return out.sort();
}

/**
 * Static and dynamic import specifiers of a module (JSDoc `import("x")` types excluded).
 * @param {string} code
 */
function specifiers(code) {
  const stripped = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const out = [];
  const re =
    /(?:^|\n)\s*(?:import|export)\s[^"'\n]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;
  let m;
  while ((m = re.exec(stripped))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

/** @param {string} from @param {string} spec */
function resolve(from, spec) {
  const base = new URL(from, "file:///src/");
  return new URL(spec, base).pathname.replace(/^\/src\//, "");
}

test("architecture: engines depend only on core and themselves; core only on core", async () => {
  if (!isDeno) return;
  const files = await walk(SRC);
  /** @type {string[]} */
  const violations = [];
  for (const file of files) {
    const code = await Deno.readTextFile(new URL(file, SRC));
    const mod = file.includes("/") ? file.split("/")[0] : "(root)";
    for (const spec of specifiers(code)) {
      if (!spec.startsWith(".")) {
        violations.push(`${file} imports bare specifier "${spec}"`);
        continue;
      }
      const target = resolve(file, spec);
      const targetMod = target.split("/")[0];
      if (mod === "(root)") continue; // src/index.js wires everything, lazily
      const ok = targetMod === "core" || targetMod === mod;
      if (!ok) violations.push(`${file} → ${target}`);
    }
  }
  assert.deepEqual(violations, [], violations.join("\n"));
});

test("architecture: src/index.js loads engines lazily and nothing else", async () => {
  if (!isDeno) return;
  const code = await Deno.readTextFile(new URL("index.js", SRC));
  const statics = specifiers(code).filter((s) =>
    !/\.\/(charts|datagrid|maps|reports|dashboard|designer|barcode|datasource)\//.test(s)
  );
  assert.deepEqual(statics, ["./core/index.js", "./core/registry.js"]);
  for (
    const engine of ["charts", "datagrid", "maps", "reports", "dashboard", "designer", "barcode"]
  ) {
    assert.ok(code.includes(`() => import("./${engine}/index.js")`), `${engine} is lazy`);
  }
  assert.ok(
    !/^import .*\.\/(charts|datagrid|maps|reports|dashboard|designer|barcode)\//m.test(code),
    "no static engine import",
  );
});

test("architecture: no eval, Function constructor or innerHTML writes with data in src", async () => {
  if (!isDeno) return;
  const files = await walk(SRC);
  /** @type {string[]} */
  const hits = [];
  for (const file of files) {
    const code = await Deno.readTextFile(new URL(file, SRC));
    const lines = code.split("\n");
    lines.forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith("//") || t.startsWith("*")) return;
      if (/\beval\s*\(/.test(line) || /new\s+Function\s*\(/.test(line)) {
        hits.push(`${file}:${i + 1} ${t}`);
      }
      if (/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\(|document\.write\(/.test(line)) {
        hits.push(`${file}:${i + 1} ${t}`);
      }
    });
  }
  assert.deepEqual(hits, [], hits.join("\n"));
});

test("architecture: every registered component type ships a schema with additionalProperties: false or typed properties", async () => {
  if (!isDeno) return;
  const { listComponents, resolveComponent } = await import("../../src/index.js");
  for (const type of listComponents()) {
    const def = await resolveComponent(type);
    assert.ok(def.schema && typeof def.schema === "object", `${type} has a schema`);
    assert.ok(
      def.schema.properties && Object.keys(def.schema.properties).length > 0,
      `${type} schema declares properties`,
    );
    assert.ok(
      typeof def.description === "string" && def.description.length > 10,
      `${type} has a description`,
    );
  }
});
