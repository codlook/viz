import { toDate } from "../format.js";
import { safeGet } from "../safe.js";
import { isDecimalLike } from "../format.js";

/**
 * @typedef {Object} SortSpec
 * @property {string} field
 * @property {"asc"|"desc"} [dir]
 * @property {"first"|"last"} [nulls] Default: nulls last for asc, first for desc.
 * @property {"auto"|"string"|"number"|"date"} [type]
 */

/** @type {Map<string, Intl.Collator>} */
const collators = new Map();
/** @param {string} locale */
function collator(locale) {
  let c = collators.get(locale);
  if (!c) {
    c = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    collators.set(locale, c);
  }
  return c;
}

/**
 * Normalizes a value into a comparable primitive according to the detected or declared type.
 * @param {unknown} v
 * @param {string} type
 * @returns {number|string|null}
 */
function key(v, type) {
  if (v === null || v === undefined || v === "") return null;
  if (type === "date") return toDate(v)?.getTime() ?? null;
  if (type === "number") {
    if (isDecimalLike(v)) return v.toNumber();
    const n = typeof v === "number" ? v : Number(v);
    return Number.isNaN(n) ? null : n;
  }
  if (type === "string") return String(v);
  // auto
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return v.getTime();
  if (isDecimalLike(v)) return v.toNumber();
  return String(v);
}

/**
 * Detects a column type by sampling the first non-null values.
 * @param {Record<string, unknown>[]} rows
 * @param {string} field
 */
function detectType(rows, field) {
  let seen = 0;
  let numeric = 0;
  let dates = 0;
  for (const row of rows) {
    const v = safeGet(row, field);
    if (v === null || v === undefined || v === "") continue;
    seen++;
    if (typeof v === "number" || isDecimalLike(v)) numeric++;
    else if (v instanceof Date) dates++;
    else if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) && toDate(v)) dates++;
    if (seen >= 50) break;
  }
  if (seen && numeric === seen) return "number";
  if (seen && dates === seen) return "date";
  return "auto";
}

/**
 * Stable multi-column sort. Returns a new array.
 * @param {Record<string, unknown>[]} rows
 * @param {SortSpec|SortSpec[]|string|undefined|null} specs
 * @param {{ locale?: string }} [opts]
 */
export function sort(rows, specs, opts = {}) {
  if (!specs) return rows.slice();
  /** @type {SortSpec[]} */
  const list = (Array.isArray(specs) ? specs : [specs]).map((s) =>
    typeof s === "string"
      ? {
        field: s.replace(/^-/, ""),
        dir: s.startsWith("-") ? /** @type {"desc"} */ ("desc") : /** @type {"asc"} */ ("asc"),
      }
      : s
  );
  if (!list.length) return rows.slice();
  const coll = collator(opts.locale ?? "tr-TR");
  const prepared = list.map((s) => ({
    dir: s.dir === "desc" ? -1 : 1,
    nullsFirst: s.nulls ? s.nulls === "first" : s.dir === "desc",
    type: s.type && s.type !== "auto" ? s.type : detectType(rows, s.field),
    field: s.field,
  }));
  // Keys are computed once per row into one array per column and an index array is sorted:
  // no per-row wrapper objects (≈2× faster and far less garbage than sorting wrappers on 1M rows).
  const n = rows.length;
  const columns = prepared.map((p) => {
    /** @type {(number|string|null)[]} */
    const col = new Array(n);
    for (let i = 0; i < n; i++) col[i] = key(safeGet(rows[i], p.field), p.type);
    return col;
  });
  // A plain array of indices: V8 sorts it faster than a typed array when the comparator is not
  // trivially numeric (string columns with a collator).
  /** @type {number[]} */
  const idx = new Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  idx.sort((a, b) => {
    for (let k = 0; k < prepared.length; k++) {
      const p = prepared[k];
      const ka = columns[k][a];
      const kb = columns[k][b];
      if (ka === kb) continue;
      if (ka === null) return p.nullsFirst ? -1 : 1;
      if (kb === null) return p.nullsFirst ? 1 : -1;
      let c;
      if (typeof ka === "string" || typeof kb === "string") {
        c = coll.compare(String(ka), String(kb));
      } else c = ka - kb;
      if (c !== 0) return c * p.dir;
    }
    return a - b;
  });
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = rows[idx[i]];
  return out;
}
