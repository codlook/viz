// Sample-data helpers for the designer: field inference for pickers and free-text import
// (JSON array / wrapped JSON / CSV) for static data sources.

import { parseCsv } from "../core/data/csv.js";
import { isPlainObject, isSafeKey } from "../core/safe.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { TR } from "./messages.js";

/** @typedef {"number"|"string"|"date"|"boolean"|"object"} FieldType */
/** @typedef {{ name: string, type: FieldType, measure: boolean, samples: unknown[] }} FieldInfo */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const NUMERIC = /^-?(0|[1-9]\d*)([.,]\d+)?$/; // "007" stays text: codes keep leading zeros

/**
 * Infers field names and types from the first rows. Strings that look like ISO dates count as
 * dates; numbers (and numeric strings when every sample is numeric) are measures.
 * @param {Record<string, unknown>[]|undefined|null} rows
 * @param {{ sample?: number }} [opts]
 * @returns {FieldInfo[]}
 */
export function inferFields(rows, opts = {}) {
  if (!Array.isArray(rows) || !rows.length) return [];
  const limit = Math.min(rows.length, opts.sample ?? 200);
  /** @type {Map<string, { types: Map<FieldType, number>, samples: unknown[] }>} */
  const seen = new Map();
  for (let i = 0; i < limit; i++) {
    const row = rows[i];
    if (!isPlainObject(row)) continue;
    for (const [key, value] of Object.entries(row)) {
      if (!isSafeKey(key)) continue;
      let entry = seen.get(key);
      if (!entry) {
        entry = { types: new Map(), samples: [] };
        seen.set(key, entry);
      }
      if (value === null || value === undefined || value === "") continue;
      const type = valueType(value);
      entry.types.set(type, (entry.types.get(type) ?? 0) + 1);
      if (entry.samples.length < 5 && !entry.samples.includes(value)) entry.samples.push(value);
    }
  }
  return [...seen.entries()].map(([name, { types, samples }]) => {
    const type = dominantType(types);
    return { name, type, measure: type === "number", samples };
  });
}

/** @param {unknown} value @returns {FieldType} */
export function valueType(value) {
  if (typeof value === "number" || typeof value === "bigint") return "number";
  if (typeof value === "boolean") return "boolean";
  if (value instanceof Date) return "date";
  if (typeof value === "string") {
    if (ISO_DATE.test(value)) return "date";
    if (NUMERIC.test(value.trim())) return "number";
    return "string";
  }
  if (value && typeof value === "object") return "object";
  return "string";
}

/** @param {Map<FieldType, number>} types @returns {FieldType} */
function dominantType(types) {
  if (!types.size) return "string";
  // A single non-numeric sample makes the field textual; dates and numbers must be unanimous.
  if (types.has("string")) return "string";
  let best = /** @type {FieldType} */ ("string");
  let max = -1;
  for (const [type, count] of types) {
    if (count > max) {
      best = type;
      max = count;
    }
  }
  return best;
}

/**
 * Parses pasted or uploaded text into rows: a JSON array, an object wrapping one (`rows`,
 * `data`, `items`, `results`), or CSV. Numeric strings become numbers.
 * @param {string} text
 * @param {import("./messages.js").Translate} [t]
 * @returns {Record<string, unknown>[]}
 */
export function rowsFromText(text, t = TR) {
  const src = text.trim();
  if (!src) return [];
  if (src.startsWith("[") || src.startsWith("{")) {
    /** @type {unknown} */
    let parsed;
    try {
      parsed = JSON.parse(src);
    } catch (err) {
      throw new CodlookVizError(
        ErrorCodes.SCHEMA_INVALID,
        t("invalidJsonDetail", { message: /** @type {Error} */ (err).message }),
      );
    }
    const rows = Array.isArray(parsed) ? parsed : unwrapRows(parsed);
    if (!rows) {
      throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, t("jsonNoRows"));
    }
    return rows.filter(isPlainObject);
  }
  return coerceRows(parseCsv(src));
}

/** @param {unknown} parsed @returns {unknown[]|null} */
function unwrapRows(parsed) {
  if (!isPlainObject(parsed)) return null;
  for (const key of ["rows", "data", "items", "results", "records"]) {
    const v = parsed[key];
    if (Array.isArray(v)) return v;
    if (isPlainObject(v)) {
      const inner = unwrapRows(v);
      if (inner) return inner;
    }
  }
  return null;
}

/**
 * Converts numeric-looking strings ("12", "12.5", "12,5") to numbers, column by column: a
 * column converts only when every non-empty value is numeric, so ids like "007A" stay text.
 * @param {Record<string, string>[]} rows
 * @returns {Record<string, unknown>[]}
 */
export function coerceRows(rows) {
  if (!rows.length) return rows;
  const keys = Object.keys(rows[0]);
  const numeric = keys.filter((k) =>
    rows.every((r) => r[k] === "" || r[k] === undefined || NUMERIC.test(String(r[k]).trim()))
  );
  return rows.map((r) => {
    /** @type {Record<string, unknown>} */
    const out = { ...r };
    for (const k of numeric) {
      const raw = r[k];
      out[k] = raw === "" || raw === undefined
        ? null
        : Number(String(raw).trim().replace(",", "."));
    }
    return out;
  });
}

/**
 * Picks sensible default fields for a new component: first text-like field as dimension,
 * first numeric as measure, first date as time axis.
 * @param {FieldInfo[]} fields
 */
export function pickDefaults(fields) {
  const dimension = fields.find((f) => f.type === "string")?.name;
  const measure = fields.find((f) => f.measure)?.name;
  const date = fields.find((f) => f.type === "date")?.name;
  return { dimension, measure, date };
}
