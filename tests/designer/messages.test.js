// Designer UI dictionary (src/designer/messages.js): both languages carry the same keys, every
// key the sources use exists, and the pure helpers resolve their tables in both languages.
import { assert, test } from "../harness.js";
import { missingKeys, translator } from "../../src/core/i18n.js";
import { MESSAGES } from "../../src/designer/messages.js";
import { bandFormFor, bandRows, defaultBands } from "../../src/designer/bands.js";
import { rowsFromText } from "../../src/designer/data.js";
import { coerceInput, FILTER_OPS, formForNode } from "../../src/designer/forms.js";
import { CATEGORIES, LIBRARY, TEMPLATES } from "../../src/designer/library.js";
import { newDocument, nodeLabel, typeLabel } from "../../src/designer/model.js";
import { schema as dashboardSchema } from "../../src/dashboard/schema.js";
import { schema as reportSchema } from "../../src/reports/schema.js";
import { MESSAGES as REPORT_MESSAGES } from "../../src/reports/messages.js";
import { templates } from "../../src/reports/templates.js";

const en = translator(MESSAGES, "en-US");
const TURKISH = /[çğıöşüÇĞİÖŞÜ]/;
const SOURCES = ["component", "bands", "forms", "library", "model", "data"];

/** Reads a source file; the browser runner has no Deno and fetches it. @param {string} name */
async function source(name) {
  const url = new URL(`../../src/designer/${name}.js`, import.meta.url);
  return typeof Deno === "undefined" ? (await fetch(url)).text() : await Deno.readTextFile(url);
}

test("designer messages: both languages have the same, non-empty keys and placeholders", () => {
  assert.deepEqual(missingKeys(MESSAGES), { en: [], tr: [] });
  const params = (/** @type {string} */ s) => (s.match(/(?<!\{)\{\w+\}/g) ?? []).sort();
  const trMessages = /** @type {Record<string, string>} */ (MESSAGES.tr);
  for (const [key, text] of Object.entries(MESSAGES.en)) {
    assert.ok(text.trim(), `en.${key} is empty`);
    assert.ok(trMessages[key].trim(), `tr.${key} is empty`);
    assert.ok(!TURKISH.test(text), `en.${key} is not English: ${text}`);
    assert.deepEqual(params(text), params(trMessages[key]), `${key} placeholders differ`);
  }
});

test("designer messages: every key used in src/designer exists and every key is used", async () => {
  const files = await Promise.all(SOURCES.map(source));
  const all = files.join("\n");
  let calls = 0;
  for (const m of all.matchAll(/\bt\(\s*"([^"]+)"/g)) {
    calls++;
    assert.ok(m[1] in MESSAGES.tr, `t("${m[1]}") has no message`);
  }
  assert.ok(calls > 100, `found ${calls} t() calls`);
  for (const key of Object.keys(MESSAGES.tr)) {
    assert.ok(all.includes(`"${key}"`), `message "${key}" is unused`);
  }
});

test("designer messages: table keys resolve", () => {
  const known = (/** @type {string|undefined} */ key) =>
    assert.ok(key !== undefined && key in MESSAGES.tr, `no message for "${key}"`);
  for (const c of CATEGORIES) known(c.label);
  for (const o of FILTER_OPS) known(o.label);
  for (const e of LIBRARY) {
    known(e.label);
    if (e.description) known(e.description);
  }
  for (const t of TEMPLATES) {
    known(t.label);
    known(t.description);
  }
});

test("designer messages: helpers return English with an English translator", () => {
  const fields = [{
    name: "amount",
    type: /** @type {const} */ ("number"),
    measure: true,
    samples: [],
  }];
  const schemas = { report: reportSchema, dashboard: dashboardSchema };
  const groups = Object.entries(schemas).flatMap(([type, schema]) =>
    formForNode({ kind: "component", node: { type }, schema, isRoot: true }, en)
  );
  groups.push(
    ...formForNode({ kind: "widget", node: { component: { type: "stat" } } }, en),
    ...bandFormFor(["bands"], {}, en).groups,
    ...bandFormFor(["bands", "groups", 0], { field: "x" }, en).groups,
    ...bandFormFor(["bands", "detail"], {}, en).groups,
    ...bandFormFor(["bands", "detail", "items", 0], { kind: "label" }, en).groups,
  );
  // `prop…`, `item…` and similar camelCase words here would be unresolved keys.
  for (const g of groups) {
    for (const text of [g.label, ...g.fields.map((f) => f.label)]) {
      assert.ok(!TURKISH.test(text) && !/^[a-z]+[A-Z]/.test(text), `not translated: ${text}`);
    }
  }
  const built = [
    ...LIBRARY.map((e) => e.build(fields, en)),
    ...TEMPLATES.map((t) => t.build(fields, en)),
    newDocument("report", en),
    defaultBands(fields, { t: en }),
    bandRows({ groups: [{ field: "x" }] }, en),
  ];
  assert.ok(!TURKISH.test(JSON.stringify(built)), "starter content is English");
  assert.equal(typeLabel("table", en), "Table");
  assert.equal(typeLabel("custom", en), "custom");
  assert.equal(nodeLabel({ type: "chart", chart: "line" }, en), "Chart (line)");
  assert.throws(() => rowsFromText('{"a":1}', en), /array of rows/);
  assert.throws(
    () => coerceInput({ key: "k", label: "Width", control: "number", group: "g" }, "x", en),
    /"Width" must be a number/,
  );
});

test("report templates: default Turkish texts, English with an English locale", async () => {
  const rows = [{ date: "2026-01-01", dueDate: "2026-01-02", account: "A", amount: 1, balance: 1 }];
  const columns = [{ field: "amount", header: "Amount", w: 30 }];
  const company = { taxOffice: "Kadikoy", taxId: "1" };
  /** @param {{ locale?: string }} o */
  const build = (o) => [
    templates.ledgerStatement({ ...o, account: "A", rows }),
    templates.balanceReport({ ...o, rows }),
    templates.agingReport({ ...o, rows, asOf: "2026-02-01" }),
    templates.vatReport({ ...o, rows }),
    templates.salesReport({ ...o, rows }),
    templates.salesReport({ ...o, rows, groupBy: "region" }),
    templates.profitLossReport({ ...o, income: rows, expenses: rows }),
    templates.cashBookReport({ ...o, rows, name: "A" }),
    templates.cashBookReport({ ...o, rows, name: "A", kind: "bank" }),
    templates.stockReport({ ...o, rows }),
    templates.movementReport({ ...o, rows, kind: "collection" }),
    templates.movementReport({ ...o, rows, kind: "payment" }),
    templates.executiveSummary({ ...o, stats: [] }),
    templates.bandedListReport({ ...o, rows, columns, groupBy: "account", totals: ["amount"] }),
    templates.invoiceReport({ ...o, rows, company }),
  ];
  assert.deepEqual(build({}), build({ locale: "tr-TR" }), "Turkish is the default");
  const tr = JSON.stringify(build({}));
  for (
    const s of ["Toplam borç", "Vadesi gelmemiş", "1-30 gün", "Teşekkür ederiz.", "Kadikoy V.D. 1"]
  ) {
    assert.ok(tr.includes(s), `Turkish output has "${s}"`);
  }
  const english = JSON.stringify(build({ locale: "en-US" }));
  assert.ok(!TURKISH.test(english), "no Turkish letters in the English output");
  // Turkish labels written without a Turkish letter, and unresolved keys.
  const left = english.match(
    /tpl\.\w+|\b(Toplam|Belge|Tarih|Tutar|Cari|Bakiye|Alacak|Miktar|Depo|Kalan|Devir|Grup|Vade|Sayfa|Fatura|KDV|Matrah|Liste)\b/g,
  );
  assert.equal(left, null);
  for (
    const s of [
      "Total debit",
      "Not due",
      "1-30 days",
      "121+ days",
      "Sales by Region",
      "Kadikoy Tax Office 1",
    ]
  ) {
    assert.ok(english.includes(s), `English output has "${s}"`);
  }
  // Unknown field names are capitalised without Turkish dotted-I casing in either language.
  const byId = (/** @type {string} */ locale) =>
    templates.salesReport({ locale, rows, groupBy: "id" }).components[1].title;
  assert.equal(byId("en-US"), "Sales by Id");
  assert.equal(byId("tr-TR"), "Id bazında satış");
  if (typeof Deno === "undefined") return;
  const src = await Deno.readTextFile(new URL("../../src/reports/templates.js", import.meta.url));
  const used = new Set([...src.matchAll(/"(tpl\.\w+)"/g)].map((m) => m[1]));
  const defined = Object.keys(REPORT_MESSAGES.tr).filter((k) => k.startsWith("tpl."));
  assert.deepEqual([...used].sort(), defined.sort(), "every template key is defined and used");
});
