// Content checks for the developer portal: every manifest page exists, every internal link
// resolves, every JSON example (including nested components) passes the real schemas, every
// `cv-schema` fence names a real type, and every playground preset renders-validates. This is
// what keeps the docs from showing features the library does not have.
import { assert, test } from "../harness.js";
import { parseMarkdown } from "../../docs/assets/markdown.js";
import { pageById, PAGES, sourceFor } from "../../docs/assets/pages.js";
import { PRESETS, presets } from "../../docs/assets/presets.js";
import { loadMessages } from "../../docs/assets/i18n.js";
import { GALLERY_SAMPLES, schemaFor, schemaRows } from "../../docs/assets/portal.js";
import {
  BASE_SCHEMA,
  prepareSpecSync,
  resolveComponent,
  resolveDataSource,
  validate,
} from "../../src/index.js";

const isDeno = typeof Deno !== "undefined";
const DOCS = new URL("../../docs/", import.meta.url);

/** @param {string} source */
async function readSource(source) {
  const url = new URL(source, DOCS);
  if (isDeno) return await Deno.readTextFile(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${source}`);
  return await res.text();
}

/**
 * Keys the schema does not declare. Only objects whose schema lists `properties` are checked;
 * free-form objects (params, style, echarts, with, templates…) are skipped, and nested component
 * specs are checked by validateDeep against their own schema.
 * @param {unknown} value
 * @param {Record<string, any>} schema
 * @param {string} path
 * @returns {string[]}
 */
function unknownKeys(value, schema, path) {
  /** @type {string[]} */
  const out = [];
  if (!schema || typeof schema !== "object") return out;
  const alternatives = Array.isArray(schema.anyOf)
    ? schema.anyOf
    : Array.isArray(schema.oneOf)
    ? schema.oneOf
    : null;
  if (alternatives) {
    /** @type {Record<string, any>} */
    const props = {};
    for (const alt of alternatives) Object.assign(props, alt?.properties ?? {});
    const items = alternatives.find((a) => a?.items)?.items;
    const merged = { properties: Object.keys(props).length ? props : undefined, items };
    return unknownKeys(value, merged, path);
  }
  if (Array.isArray(value)) {
    if (schema.items) {
      value.forEach((v, i) => out.push(...unknownKeys(v, schema.items, `${path}[${i}]`)));
    }
    return out;
  }
  if (!value || typeof value !== "object" || !schema.properties) return out;
  const nested = new Set(["component", "components", "widgets", "pages", "detail", "document"]);
  for (const [key, v] of Object.entries(value)) {
    const sub = schema.properties[key];
    if (!sub) {
      out.push(`${path}.${key}`);
      continue;
    }
    if (!nested.has(key)) out.push(...unknownKeys(v, sub, `${path}.${key}`));
  }
  return out;
}

/**
 * Validates a spec and, recursively, its child components/widgets against the real schemas.
 * @param {Record<string, any>} spec
 * @param {string} where
 * @param {string[]} [extraKeys] Keys allowed in addition to the schema (container-owned).
 */
async function validateDeep(spec, where, extraKeys = []) {
  const prepared = prepareSpecSync(spec);
  const def = await resolveComponent(String(prepared.type));
  const problems = validate(def.schema, prepared);
  assert.equal(
    problems.length,
    0,
    `${where}: ${problems.map((p) => `${p.path} ${p.message}`).join("; ")}`,
  );
  /** @type {Record<string, any>} */
  const props = { ...BASE_SCHEMA.properties, ...(def.schema.properties ?? {}) };
  for (const k of extraKeys) props[k] = {};
  const unknown = unknownKeys(spec, { properties: props }, "$");
  assert.deepEqual(unknown, [], `${where}: keys unknown to the schema: ${unknown.join(", ")}`);
  const children = Array.isArray(spec.components) ? spec.components : [];
  for (const [i, child] of children.entries()) {
    const extra = spec.type === "report" ? ["sectionTitle", "pageBreak"] : [];
    await validateDeep(child, `${where}.components[${i}]`, extra);
  }
  const widgets = Array.isArray(spec.widgets) ? spec.widgets : [];
  for (const [i, w] of widgets.entries()) {
    if (w.component) await validateDeep(w.component, `${where}.widgets[${i}]`);
  }
  for (const [pi, page] of (Array.isArray(spec.pages) ? spec.pages : []).entries()) {
    for (const [i, w] of (page.widgets ?? []).entries()) {
      if (w.component) await validateDeep(w.component, `${where}.pages[${pi}].widgets[${i}]`);
    }
  }
  if (spec.type === "designer" && spec.document) {
    await validateDeep(spec.document, `${where}.document`);
  }
  for (const [name, ds] of Object.entries(spec.datasources ?? {})) {
    const d = /** @type {any} */ (ds);
    const adapter = await resolveDataSource(String(d.type));
    const dsProblems = validate(adapter.schema ?? {}, d);
    const dsUnknown = unknownKeys(d, adapter.schema ?? {}, "$");
    assert.deepEqual(
      dsUnknown,
      [],
      `${where}.datasources.${name}: keys unknown to the schema: ${dsUnknown.join(", ")}`,
    );
    assert.equal(
      dsProblems.length,
      0,
      `${where}.datasources.${name}: ${dsProblems.map((p) => `${p.path} ${p.message}`).join("; ")}`,
    );
  }
}

test("docs: every manifest page has a source file with a single H1 and no duplicate ids", async () => {
  assert.equal(
    PAGES.length,
    34,
    "30 spec pages + playground + release notes + plugins + frameworks",
  );
  const ids = new Set(PAGES.map((p) => p.id));
  assert.equal(ids.size, PAGES.length, "unique ids");
  for (const page of PAGES) {
    const text = await readSource(page.source);
    const { blocks } = parseMarkdown(text);
    const h1 = blocks.filter((b) => b.type === "heading" && b.level === 1);
    assert.equal(h1.length, 1, `${page.id}: exactly one H1 (got ${h1.length})`);
  }
});

/** Turkish source plus the English one for every guide page: both must pass the content checks. */
const SOURCES = PAGES.flatMap((p) =>
  p.source.startsWith("guides/")
    ? [{ id: p.id, source: p.source }, { id: `${p.id} (en)`, source: sourceFor(p, "en") }]
    : [{ id: p.id, source: p.source }]
);

test("docs: every guide has an English source mirroring the Turkish structure", async () => {
  const guides = PAGES.filter((p) => p.source.startsWith("guides/"));
  assert.ok(guides.length >= 28, `${guides.length} guide pages`);
  for (const page of guides) {
    const tr = parseMarkdown(await readSource(page.source));
    const en = parseMarkdown(await readSource(sourceFor(page, "en")));
    const shape = (/** @type {typeof tr} */ r) =>
      r.blocks.filter((b) => b.type === "heading" || b.type === "code").map((b) =>
        b.type === "heading" ? `h${b.level}` : `code:${b.lang} ${b.meta}`.trim()
      );
    assert.deepEqual(
      shape(en),
      shape(tr),
      `${page.id}: English headings/code blocks mirror Turkish`,
    );
    const h1 = en.headings.find((h) => h.level === 1);
    assert.ok(h1 && !/[çğışöüÇĞİŞÖÜ]/.test(h1.text), `${page.id}: English H1 (${h1?.text})`);
  }
});

test("docs: internal links point at known pages and anchors", async () => {
  /** @type {Map<string, Set<string>>} */
  const anchors = new Map();
  /** @type {{ page: string, href: string }[]} */
  const links = [];
  for (const page of PAGES) {
    const { blocks, headings } = parseMarkdown(await readSource(page.source));
    anchors.set(page.id, new Set(headings.map((h) => h.id)));
    collectLinks(blocks, (href) => links.push({ page: page.id, href }));
  }
  const bad = [];
  for (const { page, href } of links) {
    if (!href.startsWith("#/")) continue;
    const [path] = href.slice(2).split("?");
    const [id, anchor] = path.split("/");
    if (!pageById(id)) bad.push(`${page}: ${href} (sayfa yok)`);
    else if (anchor && !anchors.get(id)?.has(anchor)) bad.push(`${page}: ${href} (başlık yok)`);
  }
  assert.deepEqual(bad, [], bad.join("\n"));
  const internal = links.filter((l) => l.href.startsWith("#/")).length;
  assert.ok(internal >= 30, `pages cross-link each other (${internal})`);
});

test("docs: every JSON example validates against the real component schemas", async () => {
  await import("../../src/index.js");
  let checked = 0;
  for (const page of SOURCES) {
    const { blocks } = parseMarkdown(await readSource(page.source));
    for (const b of blocks) {
      if (b.type !== "code" || b.lang !== "json") continue;
      if (b.meta.includes("fragment")) continue; // partial snippets are marked explicitly
      let spec;
      try {
        spec = JSON.parse(b.text);
      } catch (err) {
        throw new Error(
          `${page.id}: JSON parse error: ${/** @type {Error} */ (err).message}\n${
            b.text.slice(0, 200)
          }`,
        );
      }
      if (!spec || typeof spec !== "object" || Array.isArray(spec) || !("type" in spec)) continue;
      await validateDeep(spec, `${page.id}:${b.meta || "json"}`);
      checked++;
    }
  }
  assert.ok(checked >= 80, `validated ${checked} specs (Turkish and English pages)`);
});

test("docs: cv-schema fences, presets and gallery samples resolve", async () => {
  await import("../../src/index.js");
  for (const page of SOURCES) {
    const { blocks } = parseMarkdown(await readSource(page.source));
    for (const b of blocks) {
      if (b.type === "code" && b.lang === "cv-schema") {
        const schema = await schemaFor(b.meta.trim());
        assert.ok(schemaRows(schema).length > 0, `${page.id}: schema ${b.meta} has rows`);
      }
      if (b.type === "code" && b.lang === "cv-include") {
        await readSource(new URL(b.meta.trim(), new URL(page.source, DOCS)).href);
      }
    }
  }
  for (const preset of PRESETS) await validateDeep(preset.spec, `preset ${preset.id}`);
  // English presets are the same specs with translated texts: same ids, valid, and no Turkish left.
  await loadMessages("en");
  const en = presets("en");
  assert.deepEqual(en.map((p) => p.id), PRESETS.map((p) => p.id));
  for (const preset of en) {
    await validateDeep(preset.spec, `preset(en) ${preset.id}`);
    assert.ok(
      !/[çğıöşüÇĞİÖŞÜ]/.test(preset.title + JSON.stringify(preset.spec)),
      `preset(en) ${preset.id} has no Turkish text`,
    );
  }
  for (const [type, sample] of Object.entries(GALLERY_SAMPLES)) {
    await validateDeep(sample, `gallery ${type}`);
  }
  const base = schemaRows(await schemaFor("base"));
  assert.ok(base.some((r) => r.key === "datasource"), "base schema rows include datasource");
  const chart = schemaRows(await schemaFor("chart"));
  assert.ok(
    chart.some((r) => r.key === "chart" && r.enum.includes("candlestick")),
    "chart kinds listed",
  );
  assert.ok(chart.some((r) => r.key.startsWith("series[].")), "array item properties flattened");
});

/**
 * @param {import("../../docs/assets/markdown.js").Block[]} blocks
 * @param {(href: string) => void} visit
 */
function collectLinks(blocks, visit) {
  /** @param {import("../../docs/assets/markdown.js").Inline[]} inlines */
  const walk = (inlines) => {
    for (const n of inlines) {
      if (n.type === "link") visit(n.href);
      if ("children" in n) walk(n.children);
    }
  };
  for (const b of blocks) {
    if (b.type === "heading" || b.type === "paragraph") walk(b.children);
    else if (b.type === "list") { for (const it of b.items) collectLinks(it.children, visit); }
    else if (b.type === "table") {
      walk(b.header.flat());
      for (const r of b.rows) walk(r.flat());
    } else if (b.type === "blockquote") collectLinks(b.children, visit);
  }
}
