// Exact money arithmetic. Every function accepts numbers, numeric strings, Decimal instances or
// null and returns a Decimal (or null). Rounding is never applied implicitly: callers decide when
// a result becomes a stored amount with `round()`.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { Decimal, getConfig, round, roundingCode, toDecimal } from "./decimal.js";

/** @typedef {import("./decimal.js").Dec} Dec */
/** @typedef {import("./decimal.js").RoundOptions} RoundOptions */

/**
 * Sum of all inputs; null and empty inputs count as 0 (an empty ledger line adds nothing).
 * @param {...unknown} values
 * @returns {Dec}
 */
export function add(...values) {
  let acc = new Decimal(0);
  for (const v of values) {
    const d = toDecimal(v);
    if (d !== null) acc = acc.plus(d);
  }
  return acc;
}

/**
 * `a - b` with nulls as 0.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {Dec}
 */
export function subtract(a, b) {
  return (toDecimal(a) ?? new Decimal(0)).minus(toDecimal(b) ?? new Decimal(0));
}

/**
 * Product; null when either side is null (a missing price has no total).
 * @param {unknown} a
 * @param {unknown} b
 * @returns {Dec|null}
 */
export function multiply(a, b) {
  const da = toDecimal(a);
  const db = toDecimal(b);
  return da === null || db === null ? null : da.times(db);
}

/**
 * Quotient; null when either side is null or the divisor is zero (reported, never Infinity).
 * @param {unknown} a
 * @param {unknown} b
 * @returns {Dec|null}
 */
export function divide(a, b) {
  const da = toDecimal(a);
  const db = toDecimal(b);
  if (da === null || db === null || db.isZero()) return null;
  return da.div(db);
}

/**
 * `value × rate / 100`; e.g. `percent(1000, 18)` → 180.
 * @param {unknown} value
 * @param {unknown} rate Percentage (18 means 18 %).
 * @returns {Dec|null}
 */
export function percent(value, rate) {
  const p = multiply(value, rate);
  return p === null ? null : p.div(100);
}

/**
 * Share of `part` in `whole` as a percentage; null when `whole` is zero or missing.
 * @param {unknown} part
 * @param {unknown} whole
 * @returns {Dec|null}
 */
export function percentOf(part, whole) {
  const q = divide(part, whole);
  return q === null ? null : q.times(100);
}

/**
 * Percentage change from `previous` to `current`; null when `previous` is zero or missing.
 * @param {unknown} previous
 * @param {unknown} current
 * @returns {Dec|null}
 */
export function percentChange(previous, current) {
  const prev = toDecimal(previous);
  const curr = toDecimal(current);
  if (prev === null || curr === null || prev.isZero()) return null;
  return curr.minus(prev).div(prev.abs()).times(100);
}

/**
 * Splits `amount` proportionally to `weights` so the rounded parts add up exactly to the rounded
 * amount (largest-remainder method). Used for distributing discounts, freight or rounding
 * differences across invoice lines.
 * @param {unknown} amount
 * @param {unknown[]} weights Non-negative weights; all-zero weights split evenly.
 * @param {RoundOptions} [opts]
 * @returns {Dec[]}
 */
export function allocate(amount, weights, opts = {}) {
  const total = round(amount, opts);
  if (total === null) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "allocate() needs an amount");
  }
  if (!weights.length) return [];
  let ws = weights.map((w) => toDecimal(w) ?? new Decimal(0));
  if (ws.some((w) => w.isNeg())) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "allocate() weights must be >= 0");
  }
  let sumW = ws.reduce((a, b) => a.plus(b), new Decimal(0));
  if (sumW.isZero()) {
    ws = ws.map(() => new Decimal(1));
    sumW = new Decimal(ws.length);
  }
  const scale = opts.scale ?? getConfig().scale;
  const unit = new Decimal(10).pow(-scale);
  const exact = ws.map((w) => total.times(w).div(sumW));
  // Truncate towards zero, then hand out the remaining units to the largest remainders.
  const parts = exact.map((e) => e.toDecimalPlaces(scale, 1));
  let remainder = total.minus(parts.reduce((a, b) => a.plus(b), new Decimal(0)));
  const order = exact
    .map((e, i) => ({ i, frac: e.minus(parts[i]).abs() }))
    .sort((a, b) => b.frac.cmp(a.frac) || a.i - b.i);
  const step = remainder.isNeg() ? unit.neg() : unit;
  let k = 0;
  while (!remainder.isZero() && k < order.length * 2) {
    const idx = order[k % order.length].i;
    parts[idx] = parts[idx].plus(step);
    remainder = remainder.minus(step);
    k++;
  }
  return parts;
}

/**
 * Splits an amount into `count` equal parts (the last parts absorb the rounding remainder).
 * @param {unknown} amount
 * @param {number} count
 * @param {RoundOptions} [opts]
 */
export function split(amount, count, opts = {}) {
  if (!Number.isInteger(count) || count < 1) {
    throw new CodlookChartError(
      ErrorCodes.INVALID_AMOUNT,
      `split() count must be >= 1, got ${count}`,
    );
  }
  return allocate(amount, new Array(count).fill(1), opts);
}

/**
 * Sum of a list, ignoring nulls. Returns null for an empty or all-null list so "no data" stays
 * distinguishable from 0.
 * @param {Iterable<unknown>} values
 * @returns {Dec|null}
 */
export function sum(values) {
  let acc = null;
  for (const v of values) {
    const d = toDecimal(v);
    if (d === null) continue;
    acc = acc === null ? d : acc.plus(d);
  }
  return acc;
}

/**
 * Arithmetic mean of the non-null values; null when there are none.
 * @param {Iterable<unknown>} values
 * @returns {Dec|null}
 */
export function average(values) {
  let acc = new Decimal(0);
  let n = 0;
  for (const v of values) {
    const d = toDecimal(v);
    if (d === null) continue;
    acc = acc.plus(d);
    n++;
  }
  return n ? acc.div(n) : null;
}

/**
 * Weighted mean Σ(v·w)/Σw; pairs with a null value or weight are skipped. Null when the weight
 * sum is zero. Typical use: average purchase price weighted by quantity.
 * @param {unknown[]} values
 * @param {unknown[]} weights
 * @returns {Dec|null}
 */
export function weightedAverage(values, weights) {
  if (values.length !== weights.length) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "weightedAverage() length mismatch");
  }
  let num = new Decimal(0);
  let den = new Decimal(0);
  for (let i = 0; i < values.length; i++) {
    const v = toDecimal(values[i]);
    const w = toDecimal(weights[i]);
    if (v === null || w === null) continue;
    num = num.plus(v.times(w));
    den = den.plus(w);
  }
  return den.isZero() ? null : num.div(den);
}

/**
 * Sums a field over rows (dotted paths are not supported here; map first if needed).
 * @param {Record<string, unknown>[]} rows
 * @param {string} field
 */
export function sumBy(rows, field) {
  return sum(rows.map((r) => r[field]));
}

/**
 * Rounds a list of amounts and returns the rounding difference (Σ rounded − rounded Σ), which
 * accounting entries must book explicitly rather than lose.
 * @param {unknown[]} values
 * @param {RoundOptions} [opts]
 */
export function roundingDifference(values, opts = {}) {
  const rounded = values.map((v) => round(v, opts) ?? new Decimal(0));
  const exactTotal = add(...values);
  const totalRounded = exactTotal.toDecimalPlaces(
    opts.scale ?? 2,
    roundingCode(opts.rounding),
  );
  const partsTotal = rounded.reduce((a, b) => a.plus(b), new Decimal(0));
  return { rounded, total: totalRounded, difference: partsTotal.minus(totalRounded) };
}
