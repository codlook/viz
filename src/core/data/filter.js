import { compareValues, compile, layeredScope, looseEquals } from "../expression/evaluator.js";
import { toDate } from "../format.js";
import { safeGet } from "../safe.js";

/**
 * @typedef {"eq"|"neq"|"gt"|"gte"|"lt"|"lte"|"in"|"nin"|"contains"|"notContains"|"startsWith"|"endsWith"|"between"|"isNull"|"notNull"|"isEmpty"|"notEmpty"|"isTrue"|"isFalse"} FilterOp
 * @typedef {{ field: string, op?: FilterOp, value?: unknown, caseSensitive?: boolean }} FieldFilter
 * @typedef {{ and: FilterSpec[] }} AndFilter
 * @typedef {{ or: FilterSpec[] }} OrFilter
 * @typedef {{ not: FilterSpec }} NotFilter
 * @typedef {{ expr: string }} ExprFilter
 * @typedef {FieldFilter|AndFilter|OrFilter|NotFilter|ExprFilter} FilterSpec
 */

/** @param {unknown} v @param {boolean} cs */
const text = (v, cs) => {
  const s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v);
  return cs ? s : foldCase(s);
};

const DOTTED_I = /[İI]/;

/**
 * Turkish-aware lower casing that is ~15x faster than toLocaleLowerCase("tr-TR"): only strings
 * containing İ/I take the slow path. Used for every row in filters and search.
 * @param {string} s
 */
export function foldCase(s) {
  return (DOTTED_I.test(s) ? s.replace(/İ/g, "i").replace(/I/g, "ı") : s).toLowerCase();
}

/**
 * @param {unknown} a
 * @param {unknown} b
 */
function cmp(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return NaN;
  if (a instanceof Date || b instanceof Date || looksLikeDate(a, b)) {
    const da = toDate(a);
    const db = toDate(b);
    if (da && db) return da.getTime() - db.getTime();
  }
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b, "tr-TR");
  try {
    return compareValues(a, b);
  } catch {
    return NaN;
  }
}

/**
 * @param {unknown} a
 * @param {unknown} b
 */
function looksLikeDate(a, b) {
  const re = /^\d{4}-\d{2}-\d{2}/;
  return typeof a === "string" && typeof b === "string" && re.test(a) && re.test(b);
}

/**
 * Builds a predicate from a filter specification.
 * @param {FilterSpec} spec
 * @param {Record<string, unknown>} [scope] Extra scope for `expr` filters (e.g. filters state).
 * @returns {(row: Record<string, unknown>) => boolean}
 */
export function compileFilter(spec, scope = {}) {
  if ("and" in spec) {
    const preds = spec.and.map((s) => compileFilter(s, scope));
    return (row) => preds.every((p) => p(row));
  }
  if ("or" in spec) {
    const preds = spec.or.map((s) => compileFilter(s, scope));
    return (row) => preds.some((p) => p(row));
  }
  if ("not" in spec) {
    const pred = compileFilter(spec.not, scope);
    return (row) => !pred(row);
  }
  if ("expr" in spec) {
    const fn = compile(spec.expr);
    return (row) => Boolean(fn(layeredScope([row, scope], { row })));
  }
  const { field, op = "eq", value, caseSensitive = false } = spec;
  /** @param {Record<string, unknown>} row */
  const get = (row) => safeGet(row, field);
  switch (op) {
    case "eq": {
      const folded = typeof value === "string" && !caseSensitive ? text(value, false) : null;
      return (row) => {
        const v = get(row);
        if (looseEquals(v, value)) return true;
        return folded !== null && typeof v === "string" && text(v, false) === folded;
      };
    }
    case "neq": {
      const eq = compileFilter({ field, op: "eq", value, caseSensitive }, scope);
      return (row) => !eq(row);
    }
    case "gt":
      return (row) => cmp(get(row), value) > 0;
    case "gte":
      return (row) => cmp(get(row), value) >= 0;
    case "lt":
      return (row) => cmp(get(row), value) < 0;
    case "lte":
      return (row) => cmp(get(row), value) <= 0;
    case "between": {
      const [lo, hi] = Array.isArray(value) ? value : [null, null];
      return (row) => {
        const v = get(row);
        return (lo === null || lo === undefined || cmp(v, lo) >= 0) &&
          (hi === null || hi === undefined || cmp(v, hi) <= 0);
      };
    }
    case "in": {
      const set = Array.isArray(value) ? value : [value];
      return (row) => set.some((s) => looseEquals(get(row), s));
    }
    case "nin": {
      const set = Array.isArray(value) ? value : [value];
      return (row) => !set.some((s) => looseEquals(get(row), s));
    }
    case "contains":
      return (row) => text(get(row), caseSensitive).includes(text(value, caseSensitive));
    case "notContains":
      return (row) => !text(get(row), caseSensitive).includes(text(value, caseSensitive));
    case "startsWith":
      return (row) => text(get(row), caseSensitive).startsWith(text(value, caseSensitive));
    case "endsWith":
      return (row) => text(get(row), caseSensitive).endsWith(text(value, caseSensitive));
    case "isNull":
      return (row) => get(row) === null || get(row) === undefined;
    case "notNull":
      return (row) => get(row) !== null && get(row) !== undefined;
    case "isEmpty":
      return (row) => {
        const v = get(row);
        return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
      };
    case "notEmpty": {
      const empty = compileFilter({ field, op: "isEmpty" }, scope);
      return (row) => !empty(row);
    }
    case "isTrue":
      return (row) => Boolean(get(row)) === true;
    case "isFalse":
      return (row) => !get(row);
    default:
      throw new TypeError(`Unknown filter operator "${op}"`);
  }
}

/**
 * Filters rows. Accepts a single spec or an array (implicit AND). Returns a new array.
 * @param {Record<string, unknown>[]} rows
 * @param {FilterSpec|FilterSpec[]|undefined|null} spec
 * @param {Record<string, unknown>} [scope]
 */
export function filter(rows, spec, scope) {
  if (!spec || (Array.isArray(spec) && spec.length === 0)) return rows.slice();
  const pred = compileFilter(Array.isArray(spec) ? { and: spec } : spec, scope);
  return rows.filter(pred);
}

/**
 * Case-insensitive global search over the given fields (or all own fields).
 * @param {Record<string, unknown>[]} rows
 * @param {string} query
 * @param {string[]} [fields]
 */
export function search(rows, query, fields) {
  const q = text(query, false).trim();
  if (!q) return rows.slice();
  return rows.filter((row) => {
    const keys = fields ?? Object.keys(row);
    for (let i = 0; i < keys.length; i++) {
      const v = safeGet(row, keys[i]);
      if (v === null || v === undefined) continue;
      // Numbers and booleans have no case; skip the Turkish fold for them.
      const s = typeof v === "string"
        ? foldCase(v)
        : typeof v === "object"
        ? text(v, false)
        : String(v);
      if (s.includes(q)) return true;
    }
    return false;
  });
}
