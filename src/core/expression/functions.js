// Whitelisted functions available inside expressions. Applications may register their own
// with `registerFunction`. Functions receive already-evaluated arguments.

import { CodlookChartError, ErrorCodes } from "../errors.js";
import { formatDatePattern, formatValue, isDecimalLike, parseNumber, toDate } from "../format.js";
import { safeGet } from "../safe.js";

/** @typedef {(...args: any[]) => unknown} ExpressionFunction */

/** @type {Map<string, ExpressionFunction>} */
const functions = new Map();

/**
 * @param {string} name
 * @param {ExpressionFunction} fn
 */
export function registerFunction(name, fn) {
  if (typeof fn !== "function") throw new TypeError(`Function body required for "${name}"`);
  functions.set(name, fn);
}

/**
 * @param {string} name
 * @returns {ExpressionFunction}
 */
export function getFunction(name) {
  const fn = functions.get(name);
  if (!fn) {
    throw new CodlookChartError(ErrorCodes.UNKNOWN_FUNCTION, `Unknown function "${name}"`);
  }
  return fn;
}

/** @param {string} name */
export function hasFunction(name) {
  return functions.has(name);
}

/** @returns {string[]} */
export function listFunctions() {
  return [...functions.keys()].sort();
}

/**
 * @param {unknown} v
 * @returns {number|null}
 */
export function num(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (isDecimalLike(v)) return v.toNumber();
  if (typeof v === "boolean") return v ? 1 : 0;
  return parseNumber(v);
}

/** @param {unknown} v */
const str = (v) => (v === null || v === undefined ? "" : String(v));

/**
 * @param {unknown[]} rows
 * @param {string} field
 */
function fieldValues(rows, field) {
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => (field ? safeGet(r, field) : r));
}

/** @param {unknown[]} values */
const numbers = (values) => values.map(num).filter(/** @returns {v is number} */ (v) => v !== null);

const MS_PER_DAY = 86_400_000;

/** @type {Record<string, ExpressionFunction>} */
const builtins = {
  // Logic
  if: (cond, a, b) => (cond ? a : b),
  coalesce: (...args) => args.find((a) => a !== null && a !== undefined) ?? null,
  isNull: (v) => v === null || v === undefined,
  isEmpty: (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0),
  defaultTo: (v, d) => (v === null || v === undefined || v === "" ? d : v),

  // Math (Number based; use the finance module for money)
  abs: (v) => (num(v) === null ? null : Math.abs(/** @type {number} */ (num(v)))),
  round: (v, dp = 0) => {
    const n = num(v);
    if (n === null) return null;
    const f = 10 ** Number(dp);
    return Math.round((n + Number.EPSILON) * f) / f;
  },
  floor: (v) => (num(v) === null ? null : Math.floor(/** @type {number} */ (num(v)))),
  ceil: (v) => (num(v) === null ? null : Math.ceil(/** @type {number} */ (num(v)))),
  min: (...args) => {
    const ns = numbers(args.length === 1 && Array.isArray(args[0]) ? args[0] : args);
    return ns.length ? Math.min(...ns) : null;
  },
  max: (...args) => {
    const ns = numbers(args.length === 1 && Array.isArray(args[0]) ? args[0] : args);
    return ns.length ? Math.max(...ns) : null;
  },
  pct: (part, total) => {
    const p = num(part);
    const t = num(total);
    if (p === null || t === null || t === 0) return null;
    return (p / t) * 100;
  },
  number: (v) => num(v),
  string: (v) => str(v),
  boolean: (v) => Boolean(v),

  // Aggregates over arrays of rows
  sum: (rows, field) => {
    const ns = numbers(fieldValues(rows, field));
    return ns.reduce((a, b) => a + b, 0);
  },
  avg: (rows, field) => {
    const ns = numbers(fieldValues(rows, field));
    return ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null;
  },
  count: (rows, field) =>
    Array.isArray(rows)
      ? field
        ? fieldValues(rows, field).filter((v) => v !== null && v !== undefined).length
        : rows.length
      : 0,
  countDistinct: (rows, field) =>
    new Set(fieldValues(rows, field).map((v) => JSON.stringify(v))).size,
  first: (rows, field) => (Array.isArray(rows) && rows.length ? fieldValues(rows, field)[0] : null),
  last: (rows, field) =>
    Array.isArray(rows) && rows.length ? fieldValues(rows, field)[rows.length - 1] : null,
  minOf: (rows, field) => {
    const ns = numbers(fieldValues(rows, field));
    return ns.length ? Math.min(...ns) : null;
  },
  maxOf: (rows, field) => {
    const ns = numbers(fieldValues(rows, field));
    return ns.length ? Math.max(...ns) : null;
  },

  // Strings
  upper: (v) => str(v).toLocaleUpperCase("tr-TR"),
  lower: (v) => str(v).toLocaleLowerCase("tr-TR"),
  trim: (v) => str(v).trim(),
  len: (v) => (Array.isArray(v) ? v.length : str(v).length),
  concat: (...args) => args.map(str).join(""),
  join: (arr, sep = ", ") => (Array.isArray(arr) ? arr.map(str).join(str(sep)) : str(arr)),
  contains: (a, b) => str(a).toLocaleLowerCase("tr-TR").includes(str(b).toLocaleLowerCase("tr-TR")),
  startsWith: (a, b) => str(a).startsWith(str(b)),
  endsWith: (a, b) => str(a).endsWith(str(b)),
  replace: (v, from, to) => str(v).split(str(from)).join(str(to)),
  substring: (v, start, end) =>
    str(v).substring(Number(start), end === undefined ? undefined : Number(end)),
  padStart: (v, len, ch = " ") => str(v).padStart(Number(len), str(ch)),
  split: (v, sep) => str(v).split(str(sep)),

  // Formatting
  format: (v, spec, locale) => formatValue(v, spec, locale ? { locale: String(locale) } : {}),
  formatDate: (v, pattern = "dd.MM.yyyy") => {
    const d = toDate(v);
    return d ? formatDatePattern(d, str(pattern)) : "";
  },

  // Dates
  now: () => new Date(),
  today: () => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  },
  date: (v) => toDate(v),
  year: (v) => toDate(v)?.getFullYear() ?? null,
  month: (v) => (toDate(v) ? /** @type {Date} */ (toDate(v)).getMonth() + 1 : null),
  day: (v) => toDate(v)?.getDate() ?? null,
  weekday: (v) => toDate(v)?.getDay() ?? null,
  daysBetween: (a, b) => {
    const da = toDate(a);
    const db = toDate(b);
    if (!da || !db) return null;
    const utcA = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
    const utcB = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
    return Math.round((utcB - utcA) / MS_PER_DAY);
  },
  addDays: (v, days) => {
    const d = toDate(v);
    if (!d) return null;
    const out = new Date(d.getTime());
    out.setDate(out.getDate() + Number(days));
    return out;
  },
  startOfMonth: (v) => {
    const d = toDate(v);
    return d ? new Date(d.getFullYear(), d.getMonth(), 1) : null;
  },
  endOfMonth: (v) => {
    const d = toDate(v);
    return d ? new Date(d.getFullYear(), d.getMonth() + 1, 0) : null;
  },

  // Collections
  in: (v, arr) => (Array.isArray(arr) ? arr.includes(v) : false),
  at: (arr, i) => safeGet(arr, Number(i)) ?? null,
  keys: (obj) => (obj && typeof obj === "object" ? Object.keys(obj) : []),
  pluck: (rows, field) => fieldValues(rows, field),
  filterBy: (rows, field, value) =>
    Array.isArray(rows) ? rows.filter((r) => safeGet(r, field) === value) : [],
};

for (const [name, fn] of Object.entries(builtins)) registerFunction(name, fn);
