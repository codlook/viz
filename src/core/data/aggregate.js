// Aggregator registry. Core defaults use Number arithmetic; importing the finance module
// replaces `sum`/`avg` with exact decimal versions.

import { CodlookChartError, ErrorCodes } from "../errors.js";
import { num } from "../expression/functions.js";
import { isSafeKey, safeGet } from "../safe.js";

/**
 * @typedef {Object} AggregateSpec
 * @property {string} [field] Source field. Optional for `count`.
 * @property {string} fn Aggregator name.
 * @property {string} [as] Output key. Defaults to `${fn}_${field}` or `fn`.
 * @property {string} [expr] Expression evaluated per row instead of reading `field`.
 * @property {Record<string, unknown>} [options] Aggregator-specific options.
 */

/** @typedef {(values: unknown[], ctx: { rows: Record<string, unknown>[], field?: string, options?: Record<string, unknown> }) => unknown} Aggregator */

/** @type {Map<string, Aggregator>} */
const aggregators = new Map();

/**
 * @param {string} name
 * @param {Aggregator} fn
 */
export function registerAggregator(name, fn) {
  aggregators.set(name, fn);
}

/** @param {string} name */
export function getAggregator(name) {
  const fn = aggregators.get(name);
  if (!fn) {
    throw new CodlookChartError(ErrorCodes.UNKNOWN_AGGREGATOR, `Unknown aggregator "${name}"`);
  }
  return fn;
}

/** @returns {string[]} */
export function listAggregators() {
  return [...aggregators.keys()].sort();
}

/** @param {unknown[]} values */
const numbers = (values) => values.map(num).filter(/** @returns {v is number} */ (v) => v !== null);

// sum/avg/min/max run in one pass without intermediate arrays: on 1M rows the map+filter+reduce
// version allocated two extra arrays per aggregate.
registerAggregator("sum", (values) => {
  let acc = 0;
  for (let i = 0; i < values.length; i++) {
    const v = num(values[i]);
    if (v !== null) acc += v;
  }
  return acc;
});
registerAggregator("avg", (values) => {
  let acc = 0, n = 0;
  for (let i = 0; i < values.length; i++) {
    const v = num(values[i]);
    if (v !== null) {
      acc += v;
      n++;
    }
  }
  return n ? acc / n : null;
});
registerAggregator("min", (values) => {
  let m = Infinity, seen = false;
  for (let i = 0; i < values.length; i++) {
    const v = num(values[i]);
    if (v === null) continue;
    seen = true;
    if (v < m) m = v;
  }
  return seen ? m : null;
});
registerAggregator("max", (values) => {
  let m = -Infinity, seen = false;
  for (let i = 0; i < values.length; i++) {
    const v = num(values[i]);
    if (v === null) continue;
    seen = true;
    if (v > m) m = v;
  }
  return seen ? m : null;
});
registerAggregator(
  "count",
  (values, ctx) =>
    ctx.field
      ? values.filter((v) => v !== null && v !== undefined && v !== "").length
      : ctx.rows.length,
);
registerAggregator("countDistinct", (values) => {
  const seen = new Set();
  for (const v of values) {
    if (v === null || v === undefined || v === "") continue;
    seen.add(v instanceof Date ? v.getTime() : typeof v === "object" ? JSON.stringify(v) : v);
  }
  return seen.size;
});
registerAggregator("first", (values) => (values.length ? values[0] : null));
registerAggregator("last", (values) => (values.length ? values[values.length - 1] : null));
registerAggregator("median", (values) => {
  const ns = numbers(values).sort((a, b) => a - b);
  if (!ns.length) return null;
  const mid = Math.floor(ns.length / 2);
  return ns.length % 2 ? ns[mid] : (ns[mid - 1] + ns[mid]) / 2;
});
registerAggregator("list", (values) => values.slice());

/**
 * @param {AggregateSpec} spec
 */
export function aggregateKey(spec) {
  return spec.as ?? (spec.field ? `${spec.fn}_${spec.field}` : spec.fn);
}

/**
 * Computes every aggregate over a set of rows.
 * @param {Record<string, unknown>[]} rows
 * @param {AggregateSpec[]} specs
 * @param {{ evaluate?: (expr: string, row: Record<string, unknown>) => unknown }} [opts]
 * @returns {Record<string, unknown>}
 */
export function aggregate(rows, specs, opts = {}) {
  /** @type {Record<string, unknown>} */
  const out = {};
  // sum and avg of the same field read the column once.
  /** @type {Map<string, unknown[]>} */
  const columns = new Map();
  for (const spec of specs) {
    const fn = getAggregator(spec.fn);
    const key = aggregateKey(spec);
    if (!isSafeKey(key)) {
      throw new CodlookChartError(ErrorCodes.UNSAFE_KEY, `Unsafe aggregate name "${key}"`);
    }
    let values;
    if (spec.expr && opts.evaluate) {
      const ev = opts.evaluate;
      const expr = spec.expr;
      values = rows.map((r) => ev(expr, r));
    } else if (spec.field) {
      const field = spec.field;
      values = columns.get(field);
      if (!values) {
        values = new Array(rows.length);
        for (let i = 0; i < rows.length; i++) values[i] = safeGet(rows[i], field);
        columns.set(field, values);
      }
    } else {
      values = rows;
    }
    out[key] = fn(values, { rows, field: spec.field, options: spec.options });
  }
  return out;
}
