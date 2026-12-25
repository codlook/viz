// Pure report model helpers: page geometry, header band contents, filter summaries and running
// header/footer templates. No DOM, no vendor code: everything here is unit tested under Deno.

import { formatValue, toDate } from "../core/format.js";
import { PAGE_SIZES } from "./schema.js";

/** @typedef {{ size: string, orientation: "portrait"|"landscape", width: number, height: number, margins: { top: number, right: number, bottom: number, left: number }, contentWidth: number, contentHeight: number }} PageGeometry */

/**
 * Resolves page size, orientation and margins (all in millimetres).
 * @param {Record<string, unknown>|undefined} page
 * @returns {PageGeometry}
 */
export function pageGeometry(page = {}) {
  const sizeName = typeof page.size === "string" && page.size in PAGE_SIZES ? page.size : "A4";
  const base = PAGE_SIZES[/** @type {keyof typeof PAGE_SIZES} */ (sizeName)];
  const landscape = page.orientation === "landscape";
  const width = landscape ? base.height : base.width;
  const height = landscape ? base.width : base.height;
  const m = page.margins;
  const margins = typeof m === "number" ? { top: m, right: m, bottom: m, left: m } : {
    top: num(/** @type {any} */ (m)?.top, 15),
    right: num(/** @type {any} */ (m)?.right, 15),
    bottom: num(/** @type {any} */ (m)?.bottom, 15),
    left: num(/** @type {any} */ (m)?.left, 15),
  };
  return {
    size: sizeName,
    orientation: landscape ? "landscape" : "portrait",
    width,
    height,
    margins,
    contentWidth: width - margins.left - margins.right,
    contentHeight: height - margins.top - margins.bottom,
  };
}

/** @param {unknown} v @param {number} d */
const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** Millimetres to PDF points. @param {number} mm */
export const mmToPt = (mm) => (mm * 72) / 25.4;

const OPS = /** @type {Record<string, string>} */ ({
  eq: "=",
  neq: "≠",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  in: "∈",
  nin: "∉",
  contains: "içerir",
  notContains: "içermez",
  startsWith: "ile başlar",
  endsWith: "ile biter",
  between: "arası",
  isNull: "boş",
  notNull: "dolu",
  isEmpty: "boş",
  notEmpty: "dolu",
  isTrue: "evet",
  isFalse: "hayır",
});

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
  if (Array.isArray(f.and)) {
    return f.and.map((/** @type {any} */ x) => describeOne(x, opts)).filter(Boolean).join(" ve ");
  }
  if (Array.isArray(f.or)) {
    return "(" + f.or.map((/** @type {any} */ x) =>
      describeOne(x, opts)
    ).filter(Boolean).join(" veya ") + ")";
  }
  if (f.not) return "değil (" + describeOne(f.not, opts) + ")";
  if (typeof f.expr === "string") return f.expr;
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
    return `${label} ${OPS[op]} {${vals}}`;
  }
  if (["isNull", "notNull", "isEmpty", "notEmpty", "isTrue", "isFalse"].includes(op)) {
    return `${label} ${OPS[op]}`;
  }
  return `${label} ${OPS[op] ?? op} ${fmt(f.value)}`;
}

/**
 * Period text such as `01.01.2026 – 31.01.2026` or a custom label.
 * @param {{ from?: unknown, to?: unknown, label?: string }|undefined} period
 * @param {string} [locale]
 */
export function periodText(period, locale) {
  if (!period) return "";
  if (period.label) return period.label;
  const from = period.from ? formatValue(period.from, "date", { locale }) : "";
  const to = period.to ? formatValue(period.to, "date", { locale }) : "";
  if (from && to) return `${from} – ${to}`;
  if (from) return `${from} itibarıyla`;
  if (to) return `${to} tarihine kadar`;
  return "";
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
  const locale = env.locale;
  /** @type {{ label: string, value: string }[]} */
  const meta = [];
  if (spec.date !== false) {
    const d = spec.date === true || spec.date === undefined ? env.now ?? new Date() : spec.date;
    meta.push({ label: "Rapor tarihi", value: formatValue(d, "date", { locale }) });
  }
  const p = periodText(spec.period, locale);
  if (p) meta.push({ label: "Dönem", value: p });
  if (spec.currency) meta.push({ label: "Para birimi", value: String(spec.currency) });
  if (spec.filtersSummary !== false) {
    const text = typeof spec.filtersSummary === "string"
      ? spec.filtersSummary
      : describeFilters(spec.filters ?? env.filters, { labels: env.labels, locale });
    if (text) meta.push({ label: "Filtreler", value: text });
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
