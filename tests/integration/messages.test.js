// Module UI dictionaries (src/<module>/messages.js): both languages carry the same keys, every key
// used in a module's sources exists, and pure helpers keep Turkish as their default.
import { assert, test } from "../harness.js";
import { missingKeys } from "../../src/core/i18n.js";
import { applyPreset } from "../../src/charts/presets.js";
import { buildOption } from "../../src/charts/option-builder.js";
import { MESSAGES as charts } from "../../src/charts/messages.js";
import { presetLabel } from "../../src/dashboard/filters.js";
import { MESSAGES as dashboard } from "../../src/dashboard/messages.js";
import { normalizeColumns, parseEdit } from "../../src/datagrid/columns.js";
import { MESSAGES as datagrid } from "../../src/datagrid/messages.js";
import { aging } from "../../src/finance/ledger.js";
import { MESSAGES as finance } from "../../src/finance/messages.js";
import { buildMapModel } from "../../src/maps/model.js";
import { MESSAGES as maps } from "../../src/maps/messages.js";
import { MESSAGES as reports } from "../../src/reports/messages.js";
import { describeFilters, periodText, taxLine } from "../../src/reports/model.js";
import { parametersSummary } from "../../src/reports/parameters.js";
import { lightTheme } from "../../src/core/theme.js";

const MODULES = { charts, dashboard, datagrid, finance, maps, reports };
/** `t("key"`, `msg("key"` and `translate(MESSAGES, locale, "key"`. */
const KEY_USE = /(?:\b(?:t|msg)\(|\btranslate\(\s*MESSAGES,\s*[\w.]+,)\s*["']([\w.]+)["']/g;

test("module messages: same keys in both languages, no empty strings, same placeholders", () => {
  for (const [name, dict] of Object.entries(MODULES)) {
    assert.deepEqual(missingKeys(dict), { en: [], tr: [] }, name);
    for (const [key, tr] of Object.entries(dict.tr)) {
      const en = dict.en[key];
      assert.ok(tr.trim() && en.trim(), `${name}.${key} is empty`);
      const holes = (/** @type {string} */ s) => (s.match(/\{\w+\}/g) ?? []).sort();
      assert.deepEqual(holes(en), holes(tr), `${name}.${key} placeholders`);
    }
  }
});

test("module messages: every key used in the sources exists", async () => {
  if (typeof Deno === "undefined") return;
  for (const [name, dict] of Object.entries(MODULES)) {
    const dir = new URL(`../../src/${name}/`, import.meta.url);
    let used = 0;
    for await (const entry of Deno.readDir(dir)) {
      // templates.js may resolve its strings from a dictionary of its own.
      if (!entry.name.endsWith(".js") || entry.name === "templates.js") continue;
      const source = await Deno.readTextFile(new URL(entry.name, dir));
      for (const [, key] of source.matchAll(KEY_USE)) {
        used++;
        assert.ok(key in dict.tr, `${name}/${entry.name}: unknown message key "${key}"`);
      }
    }
    assert.ok(used > 0, `${name}: no message use found`);
  }
});

test("module messages: pure helpers default to Turkish and follow the locale", () => {
  const [col] = normalizeColumns({ columns: [{ field: "n", type: "integer" }] }, []);
  assert.equal(parseEdit(col, "abc").message, "Geçersiz sayı");
  assert.equal(parseEdit(col, "abc", "en-US").message, "Invalid number");
  assert.equal(parseEdit(col, "1,5", "en-US").message, "Whole number expected");

  assert.equal(presetLabel("last7"), "Son 7 gün");
  assert.equal(presetLabel("last7", "en-GB"), "Last 7 days");
  assert.equal(presetLabel("custom", "en-GB"), "custom");

  const filters = [{
    or: [{ field: "a", op: "isNull" }, { field: "b", op: "contains", value: "x" }],
  }];
  assert.equal(describeFilters(filters), "(a boş veya b içerir x)");
  assert.equal(describeFilters(filters, { locale: "en-US" }), "(a is empty or b contains x)");
  assert.equal(periodText({ to: "2026-01-31" }), "31.01.2026 tarihine kadar");
  assert.equal(periodText({ from: "2026-01-31" }, "en-GB"), "from 31/01/2026");
  const company = { taxOffice: "Kadıköy", taxId: "123" };
  assert.equal(taxLine(company), "Kadıköy V.D. 123");
  assert.equal(taxLine(company, "en-US"), "Kadıköy Tax Office 123");
  assert.equal(taxLine({ taxId: "123" }), "123");
  const defs = [{ name: "p", label: "P", type: /** @type {const} */ ("boolean") }]
    .map((d) => ({ ...d, required: false, hidden: false }));
  assert.equal(parametersSummary(defs, { p: true })[0].value, "Evet");
  assert.equal(parametersSummary(defs, { p: true }, { locale: "en-US" })[0].value, "Yes");

  const labels = (/** @type {string|undefined} */ locale) =>
    aging([], { asOf: "2026-01-01", bounds: [30], locale }).buckets.map((b) => b.label);
  assert.deepEqual(labels(undefined), ["Vadesi gelmemiş", "1-30 gün", "31+ gün"]);
  assert.deepEqual(labels("en-US"), ["Not due", "1-30 days", "31+ days"]);

  const layer = (/** @type {string|undefined} */ locale) =>
    buildMapModel({ layers: [{ type: "markers" }, { type: "heat" }] }, [], {
      palette: [],
      primary: "#000",
      locale,
    }).layers.map((l) => l.name);
  assert.deepEqual(layer(undefined), ["Noktalar", "Yoğunluk 2"]);
  assert.deepEqual(layer("en-US"), ["Points", "Density 2"]);

  const names = (/** @type {string|undefined} */ locale) =>
    applyPreset({ preset: "debit-credit" }, [], lightTheme, locale).spec.series
      .map((/** @type {any} */ s) => s.name);
  assert.deepEqual(names(undefined), ["Borç", "Alacak", "Bakiye"]);
  assert.deepEqual(names("en-US"), ["Debit", "Credit", "Balance"]);
  const waterfall = buildOption(
    { chart: "waterfall", xField: "n", yField: "v" },
    [{ n: "a", v: 5 }, { n: "b", v: -2 }],
    { theme: lightTheme, locale: "en-US" },
  );
  assert.deepEqual(waterfall.series.slice(1).map((/** @type {any} */ s) => s.name), [
    "Increase",
    "Decrease",
    "Total",
  ]);
});
