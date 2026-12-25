// Decimal aggregators. Importing the finance module replaces the Number-based `sum`, `avg`,
// `min`, `max` and `median` in the core registry with exact versions and adds `weightedAvg`
// and `balance`. Results are Decimal instances; the formatter prints them exactly and charts
// convert them with `num()`.
//
// Per-aggregate options (`{ fn: "sum", field: "amount", options: { scale: 2, rounding: "halfEven" } }`)
// round the result; without options the exact value is returned.

import { registerAggregator } from "../core/data/aggregate.js";
import { safeGet } from "../core/safe.js";
import { Decimal, parseDecimal, round } from "./decimal.js";
import { movement } from "./ledger.js";

/** @typedef {import("./decimal.js").Dec} Dec */
/** @typedef {import("./decimal.js").RoundingMode} RoundingMode */

/**
 * @param {unknown[]} values
 * @returns {Dec[]}
 */
const decimals = (values) =>
  values.map(parseDecimal).filter(/** @returns {v is Dec} */ (v) => v !== null);

/**
 * @param {Dec|null} v
 * @param {Record<string, unknown>|undefined} options
 */
function finish(v, options) {
  if (v === null || !options || (options.scale === undefined && options.rounding === undefined)) {
    return v;
  }
  return round(v, {
    scale: typeof options.scale === "number" ? options.scale : undefined,
    rounding: /** @type {RoundingMode|undefined} */ (options.rounding),
  });
}

/** Registers (or re-registers) every decimal aggregator. Idempotent. */
export function registerDecimalAggregators() {
  registerAggregator("sum", (values, ctx) => {
    let acc = new Decimal(0);
    for (let i = 0; i < values.length; i++) {
      const d = parseDecimal(values[i]);
      if (d !== null) acc = acc.plus(d);
    }
    return finish(acc, ctx.options);
  });
  registerAggregator("avg", (values, ctx) => {
    let acc = new Decimal(0), n = 0;
    for (let i = 0; i < values.length; i++) {
      const d = parseDecimal(values[i]);
      if (d !== null) {
        acc = acc.plus(d);
        n++;
      }
    }
    return n ? finish(acc.div(n), ctx.options) : null;
  });
  registerAggregator("min", (values, ctx) => {
    const ds = decimals(values);
    return finish(ds.length ? ds.reduce((m, d) => (d.lt(m) ? d : m)) : null, ctx.options);
  });
  registerAggregator("max", (values, ctx) => {
    const ds = decimals(values);
    return finish(ds.length ? ds.reduce((m, d) => (d.gt(m) ? d : m)) : null, ctx.options);
  });
  registerAggregator("median", (values, ctx) => {
    const ds = decimals(values).sort((a, b) => a.cmp(b));
    if (!ds.length) return null;
    const mid = Math.floor(ds.length / 2);
    const med = ds.length % 2 ? ds[mid] : ds[mid - 1].plus(ds[mid]).div(2);
    return finish(med, ctx.options);
  });
  // Σ(value × weight) / Σ weight; `options.weight` names the weight field (default "quantity").
  registerAggregator("weightedAvg", (values, ctx) => {
    const weightField = typeof ctx.options?.weight === "string" ? ctx.options.weight : "quantity";
    let num = new Decimal(0);
    let den = new Decimal(0);
    values.forEach((v, i) => {
      const d = parseDecimal(v);
      const w = parseDecimal(safeGet(ctx.rows[i], weightField));
      if (d === null || w === null) return;
      num = num.plus(d.times(w));
      den = den.plus(w);
    });
    return finish(den.isZero() ? null : num.div(den), ctx.options);
  });
  // Σ debit − Σ credit over the group; `options.debit` / `options.credit` name the columns.
  registerAggregator("balance", (_values, ctx) => {
    const fields = {
      debit: typeof ctx.options?.debit === "string" ? ctx.options.debit : undefined,
      credit: typeof ctx.options?.credit === "string" ? ctx.options.credit : undefined,
      amount: ctx.field,
      strict: false,
    };
    const total = ctx.rows.reduce((a, r) => a.plus(movement(r, fields)), new Decimal(0));
    return finish(total, ctx.options);
  });
}
