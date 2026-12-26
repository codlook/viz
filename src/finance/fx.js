// Foreign-exchange helpers: conversion, cross rates and exchange-rate differences (kur farkı)
// on open receivables/payables between booking and settlement.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { Decimal, round, toDecimal } from "./decimal.js";

/** @typedef {import("./decimal.js").Dec} Dec */
/** @typedef {import("./decimal.js").RoundOptions} RoundOptions */

/**
 * @param {unknown} v
 * @param {string} name
 */
function positiveRate(v, name) {
  const d = toDecimal(v);
  if (d === null || d.lte(0)) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `${name} must be a positive rate`, {
      details: { value: v },
    });
  }
  return d;
}

/**
 * `amount × rate`, rounded to the target currency's scale. Null amount stays null.
 * @param {unknown} amount
 * @param {unknown} rate Units of target currency per unit of source currency.
 * @param {RoundOptions} [opts]
 * @returns {Dec|null}
 */
export function convert(amount, rate, opts = {}) {
  const a = toDecimal(amount);
  if (a === null) return null;
  return round(a.times(positiveRate(rate, "rate")), opts);
}

/**
 * Inverse conversion: `amount / rate`.
 * @param {unknown} amount
 * @param {unknown} rate
 * @param {RoundOptions} [opts]
 * @returns {Dec|null}
 */
export function convertBack(amount, rate, opts = {}) {
  const a = toDecimal(amount);
  if (a === null) return null;
  return round(a.div(positiveRate(rate, "rate")), opts);
}

/**
 * Cross rate between two currencies quoted against the same base (e.g. EUR/USD from TRY rates):
 * 1 unit of `from` = fromRate/toRate units of `to`.
 * @param {unknown} fromRate Base-currency price of one unit of `from`.
 * @param {unknown} toRate Base-currency price of one unit of `to`.
 * @returns {Dec}
 */
export function crossRate(fromRate, toRate) {
  return positiveRate(fromRate, "fromRate").div(positiveRate(toRate, "toRate"));
}

/**
 * Converts through a common base currency.
 * @param {unknown} amount
 * @param {unknown} fromRate
 * @param {unknown} toRate
 * @param {RoundOptions} [opts]
 */
export function convertCross(amount, fromRate, toRate, opts = {}) {
  return convert(amount, crossRate(fromRate, toRate), opts);
}

/**
 * Exchange-rate difference on a foreign-currency balance. For a receivable (alacak) a higher
 * settlement rate is a gain; for a payable (borç) it is a loss.
 * @param {{ amount: unknown, bookingRate: unknown, settlementRate: unknown, side?: "receivable"|"payable" }} input
 * @param {RoundOptions} [opts]
 * @returns {{ bookingValue: Dec, settlementValue: Dec, difference: Dec, effect: "gain"|"loss"|"none" }}
 */
export function fxDifference(input, opts = {}) {
  const amount = toDecimal(input.amount);
  if (amount === null) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "fxDifference() needs an amount");
  }
  const bookingValue = /** @type {Dec} */ (convert(amount, input.bookingRate, opts));
  const settlementValue = /** @type {Dec} */ (convert(amount, input.settlementRate, opts));
  const raw = settlementValue.minus(bookingValue);
  const side = input.side ?? "receivable";
  const difference = side === "payable" ? raw.neg() : raw;
  return {
    bookingValue,
    settlementValue,
    difference,
    effect: difference.isZero() ? "none" : difference.isNeg() ? "loss" : "gain",
  };
}

/**
 * Revalues open foreign-currency items at a period-end rate and returns the total difference,
 * e.g. for month-end kur farkı entries.
 * @param {{ amount: unknown, rate: unknown, side?: "receivable"|"payable" }[]} items
 * @param {unknown} closingRate
 * @param {RoundOptions} [opts]
 */
export function revalue(items, closingRate, opts = {}) {
  const rows = items.map((it) =>
    fxDifference(
      { amount: it.amount, bookingRate: it.rate, settlementRate: closingRate, side: it.side },
      opts,
    )
  );
  const total = rows.reduce((a, r) => a.plus(r.difference), new Decimal(0));
  return { items: rows, total, effect: total.isZero() ? "none" : total.isNeg() ? "loss" : "gain" };
}
