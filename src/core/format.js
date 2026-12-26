import { translate } from "./i18n.js";
import { CORE_MESSAGES } from "./messages.js";
// Value formatting built on Intl. Formatting is presentation only and never feeds back
// into calculations. Decimal-like objects (anything with toFixed + toNumber, e.g.
// decimal.js) are passed to Intl as exact decimal strings so no precision is lost.

/**
 * @typedef {Object} FormatSpec
 * @property {"number"|"integer"|"currency"|"percent"|"date"|"datetime"|"time"|"text"|"boolean"|"bytes"} [type]
 * @property {string} [currency] ISO 4217 code, e.g. "TRY".
 * @property {"symbol"|"narrowSymbol"|"code"|"name"} [currencyDisplay]
 * @property {number} [precision] Fixed fraction digits (sets both min and max).
 * @property {number} [minimumFractionDigits]
 * @property {number} [maximumFractionDigits]
 * @property {boolean} [useGrouping]
 * @property {"standard"|"compact"} [notation] "compact" renders 2500000 as "2,5 Mn" / "2.5M" (Intl compact notation; used by chart value axes by default).
 * @property {"minus"|"parentheses"} [negative] How to render negatives. Default "minus".
 * @property {"auto"|"always"|"never"} [sign]
 * @property {"short"|"medium"|"long"|"full"} [dateStyle]
 * @property {"short"|"medium"|"long"|"full"} [timeStyle]
 * @property {string} [timeZone]
 * @property {string} [pattern] Date pattern tokens: yyyy MM dd HH mm ss (e.g. "dd.MM.yyyy").
 * @property {string} [prefix]
 * @property {string} [suffix]
 * @property {string} [nullText] Text for null/undefined/empty. Default "".
 * @property {string} [trueText]
 * @property {string} [falseText]
 * @property {string} [locale]
 */

/** @type {Map<string, Intl.NumberFormat>} */
const numberFormatCache = new Map();
/** @type {Map<string, Intl.DateTimeFormat>} */
const dateFormatCache = new Map();

export const DEFAULT_LOCALE = "tr-TR";

const SHORTHANDS = new Set([
  "number",
  "integer",
  "currency",
  "percent",
  "date",
  "datetime",
  "time",
  "text",
  "boolean",
  "bytes",
]);

/**
 * Accepts a shorthand string ("currency") or a full object and returns a normalized spec.
 * @param {string|FormatSpec|undefined|null} spec
 * @returns {FormatSpec}
 */
export function normalizeFormat(spec) {
  if (!spec) return { type: "text" };
  if (typeof spec === "string") {
    if (SHORTHANDS.has(spec)) return { type: /** @type {FormatSpec["type"]} */ (spec) };
    // "currency:TRY" or "number:2" style shorthand
    const [type, arg] = spec.split(":");
    if (type === "currency" && arg) return { type: "currency", currency: arg };
    if ((type === "number" || type === "percent") && arg !== undefined) {
      return { type: /** @type {FormatSpec["type"]} */ (type), precision: Number(arg) };
    }
    if (type === "date" && arg) return { type: "date", pattern: arg };
    return { type: "text" };
  }
  return spec;
}

/**
 * @param {unknown} value
 * @returns {value is { toFixed(dp?: number): string, toNumber(): number }}
 */
export function isDecimalLike(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (/** @type {any} */ (value).toFixed) === "function" &&
    typeof (/** @type {any} */ (value).toNumber) === "function"
  );
}

/**
 * Converts input to something Intl.NumberFormat.format accepts: a number or a decimal string.
 * @param {unknown} value
 * @returns {number|string|null}
 */
function toNumeric(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "bigint") return value.toString();
  if (isDecimalLike(value)) return value.toFixed();
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return trimmed;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  if (typeof value === "boolean") return value ? 1 : 0;
  return null;
}

/**
 * @param {number|string} numeric
 */
function isNegative(numeric) {
  return typeof numeric === "number" ? numeric < 0 : numeric.startsWith("-");
}

/**
 * @param {FormatSpec} spec
 * @param {string} locale
 */
function numberFormatter(spec, locale) {
  /** @type {Intl.NumberFormatOptions} */
  const options = {};
  const type = spec.type ?? "number";
  if (type === "currency") {
    options.style = "currency";
    options.currency = spec.currency ?? "TRY";
    if (spec.currencyDisplay) options.currencyDisplay = spec.currencyDisplay;
  } else if (type === "percent") {
    options.style = "percent";
  } else {
    options.style = "decimal";
  }
  if (type === "integer") {
    options.maximumFractionDigits = 0;
  }
  if (spec.precision !== undefined) {
    options.minimumFractionDigits = spec.precision;
    options.maximumFractionDigits = spec.precision;
  }
  if (spec.minimumFractionDigits !== undefined) {
    options.minimumFractionDigits = spec.minimumFractionDigits;
  }
  if (spec.maximumFractionDigits !== undefined) {
    options.maximumFractionDigits = spec.maximumFractionDigits;
    if ((options.minimumFractionDigits ?? 0) > spec.maximumFractionDigits) {
      options.minimumFractionDigits = spec.maximumFractionDigits;
    }
  }
  if (spec.useGrouping !== undefined) options.useGrouping = spec.useGrouping;
  if (spec.notation === "compact") {
    options.notation = "compact";
    options.compactDisplay = "short";
    if (spec.precision === undefined && spec.maximumFractionDigits === undefined) {
      options.maximumFractionDigits = 1;
      options.minimumFractionDigits = 0;
    }
  }
  if (spec.sign === "always") options.signDisplay = "always";
  if (spec.sign === "never") options.signDisplay = "never";
  const key = locale + JSON.stringify(options);
  let fmt = numberFormatCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, options);
    numberFormatCache.set(key, fmt);
  }
  return fmt;
}

/**
 * Parses Date, ISO string, epoch milliseconds or "yyyy-MM-dd" into a Date. Returns null when invalid.
 * @param {unknown} value
 * @returns {Date|null}
 */
export function toDate(value) {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === "string") {
    const s = value.trim();
    // Date-only ISO strings are parsed as UTC by the spec; treat them as local dates instead.
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const tr = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
    if (tr) return new Date(Number(tr[3]), Number(tr[2]) - 1, Number(tr[1]));
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** @param {number} n @param {number} len */
const pad = (n, len = 2) => String(n).padStart(len, "0");

/**
 * Formats a date with a simple token pattern (yyyy, yy, MM, M, dd, d, HH, H, mm, ss, SSS).
 * @param {Date} date
 * @param {string} pattern
 */
export function formatDatePattern(date, pattern) {
  /** @type {Record<string, string>} */
  const tokens = {
    yyyy: String(date.getFullYear()),
    yy: pad(date.getFullYear() % 100),
    MM: pad(date.getMonth() + 1),
    M: String(date.getMonth() + 1),
    dd: pad(date.getDate()),
    d: String(date.getDate()),
    HH: pad(date.getHours()),
    H: String(date.getHours()),
    mm: pad(date.getMinutes()),
    ss: pad(date.getSeconds()),
    SSS: pad(date.getMilliseconds(), 3),
  };
  return pattern.replace(/yyyy|yy|MM|M|dd|d|HH|H|mm|ss|SSS/g, (t) => tokens[t]);
}

/**
 * @param {FormatSpec} spec
 * @param {string} locale
 */
function dateFormatter(spec, locale) {
  /** @type {Intl.DateTimeFormatOptions} */
  const options = {};
  const withDate = spec.type !== "time";
  const withTime = spec.type !== "date";
  if (withDate) {
    if (spec.dateStyle) options.dateStyle = spec.dateStyle;
    else Object.assign(options, { day: "2-digit", month: "2-digit", year: "numeric" });
  }
  if (withTime) {
    if (spec.timeStyle) options.timeStyle = spec.timeStyle;
    else if (spec.dateStyle) options.timeStyle = "short";
    else Object.assign(options, { hour: "2-digit", minute: "2-digit" });
  }
  if (spec.timeZone) options.timeZone = spec.timeZone;
  const key = locale + JSON.stringify(options);
  let fmt = dateFormatCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    dateFormatCache.set(key, fmt);
  }
  return fmt;
}

/**
 * Formats bytes as KB/MB/GB.
 * @param {number} n
 * @param {string} locale
 */
function formatBytes(n, locale) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (Math.abs(v) >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: i === 0 ? 0 : 1 }).format(v)} ${
    units[i]
  }`;
}

/**
 * Formats any value for display.
 * @param {unknown} value
 * @param {string|FormatSpec|undefined|null} [formatSpec]
 * @param {{ locale?: string }} [opts]
 * @returns {string}
 */
export function formatValue(value, formatSpec, opts = {}) {
  const spec = normalizeFormat(formatSpec);
  const locale = spec.locale ?? opts.locale ?? DEFAULT_LOCALE;
  const nullText = spec.nullText ?? "";
  if (value === null || value === undefined || value === "") return nullText;

  let out;
  switch (spec.type) {
    case "number":
    case "integer":
    case "currency":
    case "percent": {
      const numeric = toNumeric(value);
      if (numeric === null) return nullText;
      const fmt = numberFormatter(spec, locale);
      if (spec.negative === "parentheses" && isNegative(numeric)) {
        const abs = typeof numeric === "number" ? Math.abs(numeric) : numeric.slice(1);
        out = `(${fmt.format(/** @type {any} */ (abs))})`;
      } else {
        out = fmt.format(/** @type {any} */ (numeric));
      }
      break;
    }
    case "date":
    case "datetime":
    case "time": {
      const date = toDate(value);
      if (!date) return nullText;
      out = spec.pattern
        ? formatDatePattern(date, spec.pattern)
        : dateFormatter(spec, locale).format(date);
      break;
    }
    case "boolean": {
      out = value
        ? spec.trueText ?? translate(CORE_MESSAGES, locale, "yes")
        : spec.falseText ?? translate(CORE_MESSAGES, locale, "no");
      break;
    }
    case "bytes": {
      const numeric = toNumeric(value);
      if (numeric === null) return nullText;
      out = formatBytes(Number(numeric), locale);
      break;
    }
    default: {
      if (value instanceof Date) out = dateFormatter({ type: "datetime" }, locale).format(value);
      else if (isDecimalLike(value)) out = value.toFixed();
      else if (typeof value === "object") out = JSON.stringify(value);
      else out = String(value);
    }
  }
  return `${spec.prefix ?? ""}${out}${spec.suffix ?? ""}`;
}

/**
 * Returns a sign class for conditional styling of numeric values.
 * @param {unknown} value
 * @returns {"cv-negative"|"cv-positive"|"cv-zero"|""}
 */
export function signClass(value) {
  const numeric = toNumeric(value);
  if (numeric === null) return "";
  if (typeof numeric === "number") {
    return numeric < 0 ? "cv-negative" : numeric > 0 ? "cv-positive" : "cv-zero";
  }
  if (numeric.startsWith("-")) return /^-0(\.0+)?$/.test(numeric) ? "cv-zero" : "cv-negative";
  return /^0(\.0+)?$/.test(numeric) ? "cv-zero" : "cv-positive";
}

/**
 * Parses a localized or plain numeric string into a number. Accepts "1.234,56" (tr) and "1,234.56".
 * Returns null when it cannot be parsed. Not for money math; use the finance module for that.
 * @param {unknown} value
 * @returns {number|null}
 */
export function parseNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  let s = value.trim().replace(/\s/g, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
