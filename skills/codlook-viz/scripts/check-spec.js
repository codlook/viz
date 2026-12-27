#!/usr/bin/env -S deno run --allow-read --allow-env
// Validates Codlook VIZ JSON specs from the command line, without a browser.
//
//   deno run --allow-read --allow-env skills/codlook-viz/scripts/check-spec.js spec.json [more.json …]
//   deno run --allow-read --allow-env check-spec.js --lib /path/to/viz/src/index.js spec.json
//
// The library is located, in order: --lib, the CODLOOK_VIZ_SRC environment variable, then the
// repository layout this skill ships in (../../../src/index.js). Every file is validated with the
// real schemas (prepareSpec loads lazy components); nested components, dashboard widgets, table
// detail specs and data sources are walked too. Schema errors fail the run (exit 1); keys the
// schema does not know are reported as warnings because the schema deliberately accepts them.

const args = [...Deno.args];
let lib = null;
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--lib") lib = args[++i];
  else files.push(args[i]);
}
if (files.length === 0) {
  console.error("usage: check-spec.js [--lib src/index.js] spec.json [more.json …]");
  Deno.exit(2);
}

const toUrl = (
  p,
) => (/^[a-z]+:\/\//i.test(p) ? new URL(p) : new URL(`file:///${p.replaceAll("\\", "/")}`));
const libUrl = lib
  ? toUrl(lib)
  : Deno.env.get("CODLOOK_VIZ_SRC")
  ? toUrl(Deno.env.get("CODLOOK_VIZ_SRC"))
  : new URL("../../../src/index.js", import.meta.url);

let core;
try {
  core = await import(libUrl.href);
} catch (err) {
  console.error(`cannot load the library from ${libUrl.href}: ${err.message}`);
  console.error("pass --lib <path-to-src/index.js> or set CODLOOK_VIZ_SRC");
  Deno.exit(2);
}

const baseKeys = new Set(Object.keys(core.BASE_SCHEMA.properties ?? {}));
const EXTRA_SECTION_KEYS = new Set(["sectionTitle", "pageBreak"]);
const WIDGET_KEYS = new Set([
  "id",
  "x",
  "y",
  "w",
  "h",
  "minW",
  "minH",
  "maxW",
  "maxH",
  "static",
  "title",
  "subtitle",
  "card",
  "menu",
  "visible",
  "applyFilters",
  "component",
  "template",
  "with",
]);

/** @param {unknown} v */
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Walks a schema `properties` map, following $ref within the same schema when present. */
function knownKeys(schema) {
  return new Set(Object.keys(schema?.properties ?? {}));
}

let errors = 0;
let warnings = 0;
const report = (level, file, path, message) => {
  if (level === "error") errors++;
  else warnings++;
  console.log(`${level === "error" ? "ERROR" : "warn "}  ${file}  ${path}: ${message}`);
};

async function checkDataSource(file, path, ds, names) {
  if (typeof ds === "string") {
    if (!names.has(ds)) {
      report("error", file, path, `datasource "${ds}" is not defined in datasources`);
    }
    return;
  }
  if (!isObject(ds)) return;
  for (const k of ["token", "key", "password", "secret"]) {
    if (k in ds) {
      report(
        "error",
        file,
        `${path}.${k}`,
        "credentials must not live in a spec; pass auth providers to render()",
      );
    }
  }
  if (typeof ds.type !== "string") {
    return report("error", file, `${path}.type`, "data source type is required");
  }
  if (!core.hasDataSource(ds.type)) {
    return report("error", file, `${path}.type`, `unknown data source type "${ds.type}"`);
  }
  const def = await core.resolveDataSource(ds.type);
  const problems = core.validate(def.schema, ds);
  for (const p of problems) report("error", file, `${path}${p.path.replace(/^\$/, "")}`, p.message);
  const known = knownKeys(def.schema);
  for (const k of Object.keys(ds)) {
    if (!known.has(k)) report("warn", file, `${path}.${k}`, `unknown key for ${ds.type} source`);
  }
}

async function checkSpec(file, path, spec, inherited = new Set(), extraKeys = new Set()) {
  if (!isObject(spec)) return report("error", file, path, "spec must be an object");
  let prepared;
  try {
    prepared = await core.prepareSpec(spec);
  } catch (err) {
    const where = err?.details?.path
      ? `${path}${String(err.details.path).replace(/^\$/, "")}`
      : path;
    return report("error", file, where, `${err.code ?? "ERROR"}: ${err.message}`);
  }
  const known = new Set([...baseKeys, ...knownKeys(prepared.definition.schema), ...extraKeys]);
  for (const k of Object.keys(spec)) {
    if (!known.has(k)) {
      report("warn", file, `${path}.${k}`, `unknown key for type "${spec.type}" (typo?)`);
    }
  }
  const names = new Set(inherited);
  if (isObject(spec.datasources)) {
    for (const [name, ds] of Object.entries(spec.datasources)) {
      names.add(name);
      await checkDataSource(file, `${path}.datasources.${name}`, ds, names);
    }
  }
  if (spec.datasource !== undefined) {
    await checkDataSource(file, `${path}.datasource`, spec.datasource, names);
  }
  if (Array.isArray(spec.components)) {
    for (const [i, child] of spec.components.entries()) {
      await checkSpec(
        file,
        `${path}.components[${i}]`,
        child,
        names,
        spec.type === "report" ? EXTRA_SECTION_KEYS : new Set(),
      );
    }
  }
  if (Array.isArray(spec.widgets)) {
    for (const [i, w] of spec.widgets.entries()) {
      if (!isObject(w)) continue;
      for (const k of Object.keys(w)) {
        if (!WIDGET_KEYS.has(k)) {
          report("warn", file, `${path}.widgets[${i}].${k}`, "unknown widget key");
        }
      }
      if (isObject(w.component)) {
        await checkSpec(file, `${path}.widgets[${i}].component`, w.component, names);
      }
    }
  }
  if (isObject(spec.pages) || Array.isArray(spec.pages)) {
    for (const [i, page] of (Array.isArray(spec.pages) ? spec.pages : []).entries()) {
      for (const [j, w] of (page.widgets ?? []).entries()) {
        if (isObject(w?.component)) {
          await checkSpec(file, `${path}.pages[${i}].widgets[${j}].component`, w.component, names);
        }
      }
    }
  }
  if (isObject(spec.detail)) await checkSpec(file, `${path}.detail`, spec.detail, names);
  if (isObject(spec.document)) await checkSpec(file, `${path}.document`, spec.document, names);
  if (isObject(spec.report)) await checkSpec(file, `${path}.report`, spec.report, names);
}

for (const file of files) {
  let text;
  try {
    text = await Deno.readTextFile(file);
  } catch (err) {
    report("error", file, "$", `cannot read: ${err.message}`);
    continue;
  }
  let spec;
  try {
    spec = JSON.parse(text);
  } catch (err) {
    report("error", file, "$", `invalid JSON: ${err.message}`);
    continue;
  }
  const before = errors + warnings;
  await checkSpec(file, "$", spec);
  if (errors + warnings === before) console.log(`ok     ${file}  (${spec.type})`);
}

console.log(`\n${files.length} file(s), ${errors} error(s), ${warnings} warning(s)`);
Deno.exit(errors ? 1 : 0);
