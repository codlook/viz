// Column normalization, type inference and cell formatting. Pure functions (no DOM) so they
// are unit tested under Deno and reused by the report engine.

import { DEFAULT_LOCALE, formatValue, isDecimalLike, signClass, toDate } from "../core/format.js";
import { evalExpression, interpolate } from "../core/expression/evaluator.js";
import { rowScope } from "../core/data/compute.js";
import { getPath, isSafeKey } from "../core/safe.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { translator, uiLang } from "../core/i18n.js";
import { MESSAGES } from "./messages.js";

/**
 * @typedef {Object} ColumnSpec
 * @property {string} field
 * @property {string} [header]
 * @property {string} [type]
 * @property {string|Record<string, unknown>} [format]
 * @property {number|string} [width]
 * @property {number} [minWidth]
 * @property {number} [maxWidth]
 * @property {"left"|"center"|"right"} [align]
 * @property {boolean} [sortable]
 * @property {boolean} [filterable]
 * @property {boolean} [resizable]
 * @property {boolean} [hidden]
 * @property {boolean} [hideable]
 * @property {"left"|"right"} [pinned]
 * @property {boolean} [editable]
 * @property {string} [editor]
 * @property {unknown[]} [options]
 * @property {string} [validate]
 * @property {string} [template]
 * @property {string} [expr]
 * @property {boolean} [colorBySign]
 * @property {boolean} [blankZero]
 * @property {StyleRule[]} [styles]
 * @property {string} [class]
 * @property {boolean} [wrap]
 * @property {string} [aggregate]
 * @property {string|Record<string, unknown>} [aggregateFormat]
 * @property {boolean} [searchable]
 */

/**
 * @typedef {{ when: string, class?: string, color?: string, background?: string, bold?: boolean, italic?: boolean }} StyleRule
 */

/**
 * A column with every default resolved. `key` is the stable identity used by grid state.
 * @typedef {ColumnSpec & { key: string, header: string, type: string, align: "left"|"center"|"right", width: number, minWidth: number, sortable: boolean, filterable: boolean, resizable: boolean, editable: boolean, numeric: boolean, format: string|Record<string, unknown>|undefined }} Column
 */

const NUMERIC_TYPES = new Set([
  "number",
  "integer",
  "currency",
  "percent",
  "debit",
  "credit",
  "balance",
  "amount",
]);
const MONEY_TYPES = new Set(["currency", "debit", "credit", "balance", "amount"]);

const NAME_HINTS = [
  [/(^|_)(debit|borc|borç)($|_)/i, "debit"],
  [/(^|_)(credit|alacak)($|_)/i, "credit"],
  [/(^|_)(balance|bakiye)($|_)/i, "balance"],
  [/(amount|tutar|total|toplam|price|fiyat|ucret|ücret|net|brut|brüt|kdv|vat)/i, "amount"],
  [/(percent|oran|yuzde|yüzde|rate|ratio)/i, "percent"],
  [/(^|_)(date|tarih|time|zaman)($|_)|_at$|date$|tarihi$/i, "date"],
  [/(^|_)(qty|quantity|adet|miktar|count|sayi|sayı)($|_)/i, "integer"],
];

/**
 * Infers a column type from the field name and the first non-null sample value.
 * @param {string} field
 * @param {unknown} sample
 * @returns {string}
 */
export function inferType(field, sample) {
  for (const [re, type] of NAME_HINTS) {
    if (/** @type {RegExp} */ (re).test(field)) {
      const t = /** @type {string} */ (type);
      if (t === "date") return sample instanceof Date || toDate(sample) ? "date" : "text";
      if (t === "integer") return typeof sample === "number" ? "integer" : "text";
      if (
        typeof sample === "number" || isDecimalLike(sample) || sample === null ||
        sample === undefined
      ) {
        return t;
      }
      if (typeof sample === "string" && /^-?\d+(\.\d+)?$/.test(sample)) return t;
    }
  }
  if (typeof sample === "number") return Number.isInteger(sample) ? "integer" : "number";
  if (typeof sample === "boolean") return "boolean";
  if (sample instanceof Date) return "datetime";
  if (isDecimalLike(sample)) return "number";
  if (typeof sample === "string" && /^\d{4}-\d{2}-\d{2}/.test(sample) && toDate(sample)) {
    return sample.length > 10 ? "datetime" : "date";
  }
  return "text";
}

/**
 * Default format spec for a column type.
 * @param {string} type
 * @param {string} currency
 * @returns {string|Record<string, unknown>|undefined}
 */
export function defaultFormat(type, currency) {
  switch (type) {
    case "number":
      return { type: "number", precision: 2 };
    case "integer":
      return { type: "integer" };
    case "percent":
      return { type: "percent", precision: 2 };
    case "currency":
    case "debit":
    case "credit":
    case "balance":
    case "amount":
      return { type: "currency", currency };
    case "date":
      return "date";
    case "datetime":
      return "datetime";
    case "boolean":
      return "boolean";
    default:
      return undefined;
  }
}

/**
 * Humanizes a field name for the header: "net_amount" -> "Net amount", "unitPrice" -> "Unit price".
 * Casing is Turkish for "tr-*" locales ("id" -> "İd") and standard otherwise ("Id").
 * @param {string} field
 * @param {string} [locale]
 */
export function humanize(field, locale = DEFAULT_LOCALE) {
  const casing = uiLang(locale);
  const last = field.split(".").pop() ?? field;
  const words = last.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim()
    .toLocaleLowerCase(casing);
  return words ? words[0].toLocaleUpperCase(casing) + words.slice(1) : field;
}

/**
 * Builds the resolved column list from the spec (or infers it from the first rows).
 * @param {Record<string, any>} spec Grid spec.
 * @param {Record<string, unknown>[]} rows Sample rows for inference.
 * @param {string} [locale] Casing of automatic headers.
 * @returns {Column[]}
 */
export function normalizeColumns(spec, rows, locale = DEFAULT_LOCALE) {
  const currency = typeof spec.currency === "string" ? spec.currency : "TRY";
  const defaults = /** @type {Partial<ColumnSpec>} */ (spec.columnDefaults ?? {});
  /** @type {ColumnSpec[]} */
  let defs = Array.isArray(spec.columns) ? spec.columns : [];
  if (!defs.length && spec.autoColumns !== false) {
    /** @type {Set<string>} */
    const keys = new Set();
    for (const row of rows.slice(0, 50)) for (const k of Object.keys(row)) keys.add(k);
    defs = [...keys].filter((k) => !k.startsWith("__")).map((field) => ({ field }));
  }
  /** @type {Set<string>} */
  const seen = new Set();
  return defs.map((def) => {
    if (!isSafeKey(def.field) || def.field.split(".").some((p) => !isSafeKey(p))) {
      throw new CodlookVizError(ErrorCodes.UNSAFE_KEY, `Unsafe column field "${def.field}"`);
    }
    const merged = { ...defaults, ...def };
    let key = merged.field;
    while (seen.has(key)) key += "_";
    seen.add(key);
    const sample = firstValue(rows, merged.field);
    const type = merged.type ?? inferType(merged.field, sample);
    const numeric = NUMERIC_TYPES.has(type);
    const money = MONEY_TYPES.has(type);
    const width = typeof merged.width === "number"
      ? merged.width
      : typeof merged.width === "string"
      ? parseFloat(merged.width) || 140
      : defaultWidth(type);
    return {
      ...merged,
      key,
      header: merged.header ?? humanize(merged.field, locale),
      type,
      numeric,
      format: merged.format ?? defaultFormat(type, currency),
      align: merged.align ?? (numeric ? "right" : type === "boolean" ? "center" : "left"),
      width,
      minWidth: merged.minWidth ?? 60,
      sortable: merged.sortable ?? spec.sortable !== false,
      filterable: merged.filterable ?? true,
      resizable: merged.resizable ?? spec.resizable !== false,
      editable: merged.editable ?? (spec.editable === true && !merged.expr && !merged.template),
      hidden: merged.hidden ?? false,
      hideable: merged.hideable ?? true,
      colorBySign: merged.colorBySign ?? (type === "balance" || type === "amount"),
      blankZero: merged.blankZero ?? (type === "debit" || type === "credit"),
      aggregate: merged.aggregate ?? (money && !merged.expr ? "sum" : undefined),
    };
  });
}

/**
 * @param {Record<string, unknown>[]} rows
 * @param {string} field
 */
function firstValue(rows, field) {
  const limit = Math.min(rows.length, 200);
  for (let i = 0; i < limit; i++) {
    const v = getPath(rows[i], field);
    if (v !== null && v !== undefined && v !== "") return v;
  }
  return undefined;
}

/** @param {string} type */
function defaultWidth(type) {
  switch (type) {
    case "boolean":
      return 80;
    case "integer":
      return 90;
    case "date":
      return 110;
    case "datetime":
      return 150;
    case "number":
    case "percent":
      return 110;
    case "currency":
    case "debit":
    case "credit":
    case "balance":
    case "amount":
      return 130;
    default:
      return 160;
  }
}

/**
 * Raw value of a cell: `expr` wins, otherwise the field path.
 * @param {Column} col
 * @param {Record<string, unknown>} row
 * @param {Record<string, unknown>} [scope]
 */
export function cellValue(col, row, scope = {}) {
  if (col.expr) return evalExpression(col.expr, rowScope(row, scope));
  return getPath(row, col.field);
}

/**
 * @typedef {{ value: unknown, text: string, classes: string[], style: Record<string, string> }} CellRender
 */

/**
 * Formats one cell: text, sign classes, conditional style rules.
 * @param {Column} col
 * @param {Record<string, unknown>} row
 * @param {{ locale?: string, scope?: Record<string, unknown> }} [env]
 * @returns {CellRender}
 */
export function formatCell(col, row, env = {}) {
  const value = cellValue(col, row, env.scope);
  const scope = { ...rowScope(row, env.scope), value };
  let text;
  if (col.template) {
    const t = interpolate(col.template, scope);
    text = t === null || t === undefined ? "" : String(t);
  } else if (col.blankZero && isZero(value)) {
    text = "";
  } else {
    text = formatValue(value, col.format, { locale: env.locale });
  }
  /** @type {string[]} */
  const classes = [];
  if (col.class) classes.push(col.class);
  if (col.colorBySign) {
    const sc = signClass(value);
    if (sc) classes.push(sc);
  }
  /** @type {Record<string, string>} */
  const style = {};
  applyStyleRules(col.styles, scope, classes, style);
  return { value, text, classes, style };
}

/**
 * Applies conditional style rules in order; every matching rule contributes.
 * @param {StyleRule[]|undefined} rules
 * @param {Record<string, unknown>} scope
 * @param {string[]} classes
 * @param {Record<string, string>} style
 */
export function applyStyleRules(rules, scope, classes, style) {
  if (!Array.isArray(rules)) return;
  for (const rule of rules) {
    if (!rule || typeof rule.when !== "string") continue;
    if (!evalExpression(rule.when, scope)) continue;
    if (rule.class) classes.push(...rule.class.split(/\s+/).filter(Boolean));
    if (rule.color) style.color = rule.color;
    if (rule.background) style.background = rule.background;
    if (rule.bold) style["font-weight"] = "600";
    if (rule.italic) style["font-style"] = "italic";
  }
}

/** @param {unknown} v */
function isZero(v) {
  if (typeof v === "number") return v === 0;
  if (isDecimalLike(v)) return v.toNumber() === 0;
  if (typeof v === "string") return /^-?0(\.0+)?$/.test(v.trim());
  return false;
}

/**
 * Parses an edited string back into the column's value type.
 * @param {Column} col
 * @param {string|boolean} input
 * @param {string} [locale] Language of the validation messages.
 * @returns {{ ok: boolean, value: unknown, message?: string }}
 */
export function parseEdit(col, input, locale = DEFAULT_LOCALE) {
  const t = translator(MESSAGES, locale);
  if (col.type === "boolean" || col.editor === "checkbox") {
    if (typeof input === "boolean") return { ok: true, value: input };
    const s = String(input).trim().toLocaleLowerCase("tr-TR");
    return { ok: true, value: ["true", "1", "evet", "yes", "x"].includes(s) };
  }
  const s = typeof input === "string" ? input.trim() : String(input);
  if (s === "") return { ok: true, value: null };
  if (col.numeric) {
    const cleaned = s.replace(/[^\d,.\-()]/g, "");
    const negative = /^\(.*\)$/.test(cleaned);
    const n = parseNumberLoose(cleaned.replace(/[()]/g, ""));
    if (n === null) return { ok: false, value: input, message: t("invalidNumber") };
    const v = negative ? -n : n;
    if (col.type === "integer" && !Number.isInteger(v)) {
      return { ok: false, value: input, message: t("integerExpected") };
    }
    return { ok: true, value: col.type === "percent" && Math.abs(v) > 1 ? v / 100 : v };
  }
  if (col.type === "date" || col.type === "datetime") {
    const d = toDate(s);
    if (!d) return { ok: false, value: input, message: t("invalidDate") };
    if (col.type === "date") {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${
        String(d.getDate()).padStart(2, "0")
      }`;
      return { ok: true, value: iso };
    }
    return { ok: true, value: d.toISOString() };
  }
  return { ok: true, value: s };
}

/** @param {string} s */
function parseNumberLoose(s) {
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let t = s;
  if (lastComma > lastDot) t = s.replace(/\./g, "").replace(",", ".");
  else t = s.replace(/,/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * Converts a column filter input ("", ">100", "100..200", "abc") into a pipeline filter.
 * @param {Column} col
 * @param {string} input
 * @returns {import("../core/data/filter.js").FilterSpec|null}
 */
export function columnFilter(col, input) {
  const s = input.trim();
  if (!s) return null;
  const field = col.field;
  if (col.numeric) {
    const range = s.match(/^(-?[\d.,]+)\s*\.\.\s*(-?[\d.,]+)$/);
    if (range) {
      const a = parseNumberLoose(range[1]);
      const b = parseNumberLoose(range[2]);
      if (a !== null && b !== null) return { field, op: "between", value: [a, b] };
    }
    const m = s.match(/^(>=|<=|!=|<>|>|<|=)?\s*(-?[\d.,]+)$/);
    if (m) {
      const n = parseNumberLoose(m[2]);
      if (n !== null) {
        /** @type {Record<string, import("../core/data/filter.js").FilterOp>} */
        const ops = {
          ">=": "gte",
          "<=": "lte",
          "!=": "neq",
          "<>": "neq",
          ">": "gt",
          "<": "lt",
          "=": "eq",
        };
        return { field, op: ops[m[1] ?? "="], value: n };
      }
    }
    return { field, op: "contains", value: s };
  }
  if (col.type === "boolean") {
    const t = s.toLocaleLowerCase("tr-TR");
    if (["true", "1", "evet", "yes"].includes(t)) return { field, op: "isTrue" };
    if (["false", "0", "hayır", "hayir", "no"].includes(t)) return { field, op: "isFalse" };
    return null;
  }
  if (col.type === "date" || col.type === "datetime") {
    const range = s.match(/^(\S+)\s*\.\.\s*(\S+)$/);
    if (range) {
      const a = toDate(range[1]);
      const b = toDate(range[2]);
      if (a && b) return { field, op: "between", value: [a.toISOString(), b.toISOString()] };
    }
    const m = s.match(/^(>=|<=|>|<)\s*(\S+)$/);
    if (m) {
      const d = toDate(m[2]);
      /** @type {Record<string, import("../core/data/filter.js").FilterOp>} */
      const ops = { ">=": "gte", "<=": "lte", ">": "gt", "<": "lt" };
      if (d) return { field, op: ops[m[1]], value: d.toISOString() };
    }
    return { field, op: "contains", value: s };
  }
  return { field, op: "contains", value: s };
}
