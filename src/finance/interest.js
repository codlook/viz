// Interest, late-payment charges (vade farkı), average due date and installment plans.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { toDate } from "../core/format.js";
import { Decimal, round, toDecimal } from "./decimal.js";

/** @typedef {import("./decimal.js").Dec} Dec */
/** @typedef {import("./decimal.js").RoundOptions} RoundOptions */

const DAY = 86_400_000;

/**
 * @param {unknown} v
 * @param {string} name
 * @returns {Dec}
 */
function required(v, name) {
  const d = toDecimal(v);
  if (d === null) throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `${name} is required`);
  return d;
}

/**
 * Whole days between two dates (b − a); throws when either is invalid.
 * @param {unknown} a
 * @param {unknown} b
 */
export function daysBetween(a, b) {
  const da = toDate(a);
  const db = toDate(b);
  if (!da || !db) throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "Invalid date");
  return Math.round(
    (Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) -
      Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / DAY,
  );
}

/**
 * Simple interest: principal × annualRate/100 × days/basis.
 * @param {{ principal: unknown, annualRate: unknown, days: number, basis?: 360|365 }} input
 * @param {RoundOptions} [opts]
 * @returns {Dec}
 */
export function simpleInterest(input, opts = {}) {
  const p = required(input.principal, "principal");
  const r = required(input.annualRate, "annualRate");
  if (!Number.isFinite(input.days) || input.days < 0) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Invalid days ${input.days}`);
  }
  const basis = input.basis ?? 365;
  return /** @type {Dec} */ (round(p.times(r).div(100).times(input.days).div(basis), opts));
}

/**
 * Compound interest; returns the accrued interest and the final amount.
 * @param {{ principal: unknown, annualRate: unknown, years: number, periodsPerYear?: number }} input
 * @param {RoundOptions} [opts]
 */
export function compoundInterest(input, opts = {}) {
  const p = required(input.principal, "principal");
  const r = required(input.annualRate, "annualRate");
  const n = input.periodsPerYear ?? 1;
  if (!Number.isFinite(input.years) || input.years < 0 || !Number.isInteger(n) || n < 1) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "Invalid compounding parameters");
  }
  const periods = input.years * n;
  if (!Number.isInteger(periods)) {
    throw new CodlookChartError(
      ErrorCodes.INVALID_AMOUNT,
      "years × periodsPerYear must be an integer",
    );
  }
  const factor = new Decimal(1).plus(r.div(100).div(n)).pow(periods);
  const amount = /** @type {Dec} */ (round(p.times(factor), opts));
  return { amount, interest: amount.minus(p) };
}

/**
 * Late-payment charge (vade farkı) in Turkish practice: amount × monthlyRate/100 × days/30.
 * Pass `annualRate` instead of `monthlyRate` to use days/365.
 * @param {{ amount: unknown, days: number, monthlyRate?: unknown, annualRate?: unknown }} input
 * @param {RoundOptions} [opts]
 * @returns {Dec}
 */
export function dueDateDifference(input, opts = {}) {
  const a = required(input.amount, "amount");
  if (!Number.isFinite(input.days)) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Invalid days ${input.days}`);
  }
  const days = Math.max(0, input.days);
  if (input.monthlyRate !== undefined && input.monthlyRate !== null) {
    const m = required(input.monthlyRate, "monthlyRate");
    return /** @type {Dec} */ (round(a.times(m).div(100).times(days).div(30), opts));
  }
  return simpleInterest({ principal: a, annualRate: input.annualRate, days, basis: 365 }, opts);
}

/**
 * Charge for paying `paidDate` after `dueDate`; zero when paid on time.
 * @param {{ amount: unknown, dueDate: unknown, paidDate: unknown, monthlyRate?: unknown, annualRate?: unknown }} input
 * @param {RoundOptions} [opts]
 */
export function lateCharge(input, opts = {}) {
  const days = daysBetween(input.dueDate, input.paidDate);
  const charge = dueDateDifference({ ...input, days }, opts);
  return { days: Math.max(0, days), charge };
}

/**
 * Amount-weighted average due date (ortalama vade) of a set of items.
 * @param {{ amount: unknown, dueDate: unknown }[]} items
 * @returns {{ date: Date, days: number }|null} Average date and its distance in days from the earliest due date; null when the amount sum is zero.
 */
export function averageDueDate(items) {
  if (!items.length) return null;
  const dates = items.map((it) => {
    const d = toDate(it.dueDate);
    if (!d) throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "Invalid dueDate");
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  });
  const origin = Math.min(...dates);
  let num = new Decimal(0);
  let den = new Decimal(0);
  items.forEach((it, i) => {
    const a = toDecimal(it.amount);
    if (a === null) return;
    num = num.plus(a.times((dates[i] - origin) / DAY));
    den = den.plus(a);
  });
  if (den.isZero()) return null;
  const days = num.div(den).toDecimalPlaces(0, 4).toNumber();
  return { date: new Date(origin + days * DAY), days };
}

/**
 * Equal-installment (annuity) plan. With a zero rate the amount is split evenly; the final
 * installment absorbs the rounding remainder so the plan sums exactly to the principal + interest.
 * @param {{ amount: unknown, count: number, monthlyRate?: unknown }} input
 * @param {RoundOptions} [opts]
 * @returns {{ installments: { no: number, payment: Dec, principal: Dec, interest: Dec, remaining: Dec }[], total: Dec, interest: Dec }}
 */
export function installments(input, opts = {}) {
  const principal = required(input.amount, "amount");
  const n = input.count;
  if (!Number.isInteger(n) || n < 1) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Invalid installment count ${n}`);
  }
  const rate = (toDecimal(input.monthlyRate) ?? new Decimal(0)).div(100);
  let payment;
  if (rate.isZero()) {
    payment = /** @type {Dec} */ (round(principal.div(n), opts));
  } else {
    const f = new Decimal(1).plus(rate).pow(n);
    payment = /** @type {Dec} */ (round(principal.times(rate).times(f).div(f.minus(1)), opts));
  }
  const rows = [];
  let remaining = principal;
  for (let i = 1; i <= n; i++) {
    const interest = /** @type {Dec} */ (round(remaining.times(rate), opts));
    let pay = payment;
    let princ = pay.minus(interest);
    if (i === n) {
      princ = remaining;
      pay = princ.plus(interest);
    }
    remaining = remaining.minus(princ);
    rows.push({ no: i, payment: pay, principal: princ, interest, remaining });
  }
  const total = rows.reduce((a, r) => a.plus(r.payment), new Decimal(0));
  return { installments: rows, total, interest: total.minus(principal) };
}
