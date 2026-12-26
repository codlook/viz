// Pure report model helpers: page geometry, header band contents, filter summaries and running
// header/footer templates. No DOM, no vendor code: everything here is unit tested under Deno.

import { DEFAULT_LOCALE, formatValue, toDate } from "../core/format.js";
import { translate, translator } from "../core/i18n.js";
import { MESSAGES } from "./messages.js";

export { mmToPt, PAGE_SIZES, pageGeometry } from "../core/page.js";
/** @typedef {import("../core/page.js").PageGeometry} PageGeometry */

const OPS = /** @type {Record<string, string>} */ ({
  eq: "=",
  neq: "≠",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  in: "∈",
  nin: "∉",
});

/**
 * Symbol or word for a filter operator; unknown operators are returned as given.
 * @param {string} op
 * @param {string} [locale]
 */
function opText(op, locale = DEFAULT_LOCALE) {
  const key = `op.${op}`;
  return OPS[op] ?? (key in MESSAGES.tr ? translate(MESSAGES, locale, key) : op);
}

/**
 * Human readable summary of a filter spec, e.g. `Cari = Acme; Tarih 2026-01-01..2026-01-31`.
 * Field labels come from `labels` (field → header) when given.
 * @param {unknown} filters
 * @param {{ labels?: Record<string, string>, locale?: string }} [opts]
 * @returns {string}
 */
export function describeFilters(filters, opts = {}) {
  if (!filters) return "";
  const list = Array.isArray(filters) ? filters : [filters];
  return list.map((f) => describeOne(f, opts)).filter(Boolean).join("; ");
}

/**
 * @param {any} f
 * @param {{ labels?: Record<string, string>, locale?: string }} opts
 * @returns {string}
 */
function describeOne(f, opts) {
  if (!f || typeof f !== "object") return "";
  const t = translator(MESSAGES, opts.locale ?? DEFAULT_LOCALE);
  if (Array.isArray(f.and)) {
    return f.and.map((/** @type {any} */ x) => describeOne(x, opts)).filter(Boolean).join(
      ` ${t("and")} `,
    );
  }
  if (Array.isArray(f.or)) {
    return "(" + f.or.map((/** @type {any} */ x) =>
      describeOne(x, opts)
    ).filter(Boolean).join(` ${t("or")} `) + ")";
  }
  if (f.not) return `${t("not")} (${describeOne(f.not, opts)})`;
  // Parameter-driven expressions are already summarised by the parameter lines.
  if (typeof f.expr === "string") return f.expr.includes("params.") ? "" : f.expr;
  if (typeof f.field !== "string") return "";
  const label = opts.labels?.[f.field] ?? f.field;
  const op = typeof f.op === "string" ? f.op : "eq";
  const fmt = (/** @type {unknown} */ v) =>
    v instanceof Date || (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) && toDate(v))
      ? formatValue(v, "date", { locale: opts.locale })
      : typeof v === "number"
      ? formatValue(v, "number", { locale: opts.locale })
      : String(v);
  if (op === "between" && Array.isArray(f.value)) {
    return `${label}: ${fmt(f.value[0])} – ${fmt(f.value[1])}`;
  }
  if (op === "in" || op === "nin") {
    const vals = Array.isArray(f.value) ? f.value.map(fmt).join(", ") : fmt(f.value);
    return `${label} ${opText(op, opts.locale)} {${vals}}`;
  }
  if (["isNull", "notNull", "isEmpty", "notEmpty", "isTrue", "isFalse"].includes(op)) {
    return `${label} ${opText(op, opts.locale)}`;
  }
  return `${label} ${opText(op, opts.locale)} ${fmt(f.value)}`;
}

/**
 * Period text such as `01.01.2026 – 31.01.2026` or a custom label.
 * @param {{ from?: unknown, to?: unknown, label?: string }|undefined} period
 * @param {string} [locale]
 */
export function periodText(period, locale = DEFAULT_LOCALE) {
  if (!period) return "";
  if (period.label) return period.label;
  const from = period.from ? formatValue(period.from, "date", { locale }) : "";
  const to = period.to ? formatValue(period.to, "date", { locale }) : "";
  if (from && to) return `${from} – ${to}`;
  if (from) return translate(MESSAGES, locale, "periodFrom", { date: from });
  if (to) return translate(MESSAGES, locale, "periodTo", { date: to });
  return "";
}

/**
 * Company tax line: "Kadıköy V.D. 1234567890", or the bare tax id without an office.
 * @param {{ taxOffice?: string, taxId?: string }} company
 * @param {string} [locale]
 */
export function taxLine(company, locale = DEFAULT_LOCALE) {
  const { taxOffice: office, taxId: id } = company;
  return office && id ? translate(MESSAGES, locale, "taxLine", { office, id }) : id;
}

/**
 * @typedef {Object} HeaderModel
 * @property {string} title
 * @property {string} subtitle
 * @property {string} [logo]
 * @property {{ name?: string, address?: string, taxOffice?: string, taxId?: string, phone?: string, email?: string }} company
 * @property {{ label: string, value: string }[]} meta Date, period, currency, filters and custom lines.
 */

/**
 * Builds the header band contents from a (validated, interpolated) report spec.
 * @param {Record<string, any>} spec
 * @param {{ locale?: string, filters?: unknown, labels?: Record<string, string>, now?: Date }} [env]
 * @returns {HeaderModel}
 */
export function headerModel(spec, env = {}) {
  const locale = env.locale ?? DEFAULT_LOCALE;
  const t = translator(MESSAGES, locale);
  /** @type {{ label: string, value: string }[]} */
  const meta = [];
  if (spec.date !== false) {
    const d = spec.date === true || spec.date === undefined ? env.now ?? new Date() : spec.date;
    meta.push({ label: t("reportDate"), value: formatValue(d, "date", { locale }) });
  }
  const p = periodText(spec.period, locale);
  if (p) meta.push({ label: t("period"), value: p });
  if (spec.currency) meta.push({ label: t("currency"), value: String(spec.currency) });
  if (spec.filtersSummary !== false) {
    const text = typeof spec.filtersSummary === "string"
      ? spec.filtersSummary
      : describeFilters(spec.filters ?? env.filters, { labels: env.labels, locale });
    if (text) meta.push({ label: t("filters"), value: text });
  }
  for (const m of Array.isArray(spec.meta) ? spec.meta : []) {
    if (m && typeof m === "object" && m.label !== undefined) {
      meta.push({ label: String(m.label), value: m.value === undefined ? "" : String(m.value) });
    }
  }
  return {
    title: String(spec.title ?? ""),
    subtitle: String(spec.subtitle ?? ""),
    logo: typeof spec.logo === "string" ? spec.logo : undefined,
    company: spec.company && typeof spec.company === "object" ? spec.company : {},
    meta,
  };
}

/**
 * Fills `{{ page }}`, `{{ pages }}`, `{{ date }}`, `{{ title }}` in a running header/footer
 * template. Unknown placeholders are left empty.
 * @param {unknown} template
 * @param {{ page: number, pages: number, date: string, title: string }} vars
 */
export function runningText(template, vars) {
  if (typeof template !== "string" || !template) return "";
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => {
    const v = /** @type {Record<string, unknown>} */ (vars)[k];
    return v === undefined || v === null ? "" : String(v);
  });
}

/**
 * Column widths proportional to header length and type, scaled to `total`.
 * @param {import("../core/registry.js").ExportColumn[]} columns
 * @param {number} total
 * @returns {number[]}
 */
export function distributeWidths(columns, total) {
  const weights = columns.map((c) => {
    if (typeof c.width === "number" && c.width > 0) return c.width;
    const t = c.type ?? "text";
    if (["integer", "boolean"].includes(t)) return 60;
    if (["number", "currency", "percent", "debit", "credit", "balance", "amount"].includes(t)) {
      return 90;
    }
    if (["date", "datetime"].includes(t)) return 85;
    return Math.max(110, Math.min(220, 40 + c.header.length * 8));
  });
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((w) => (w / sum) * total);
}

/**
 * Serializes a table model as CSV (formatted text, `sep` separated, quoted when needed).
 * @param {import("../core/registry.js").TableModel} table
 * @param {string} [sep]
 */
export function tableToCsv(table, sep = ";") {
  const q = (/** @type {string} */ s) =>
    /["\n\r]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s;
  const lines = [table.columns.map((c) => q(c.header)).join(sep)];
  for (const r of table.rows) lines.push(r.cells.map((c) => q(c.text)).join(sep));
  return lines.join("\n");
}

/**
 * Walks an export model tree, yielding every table in document order.
 * @param {import("../core/registry.js").ExportModel[]} models
 * @returns {import("../core/registry.js").TableModel[]}
 */
export function collectTables(models) {
  /** @type {import("../core/registry.js").TableModel[]} */
  const out = [];
  for (const m of models) {
    if (m.kind === "table") out.push(m);
    else if (m.kind === "group") out.push(...collectTables(m.items));
  }
  return out;
}
