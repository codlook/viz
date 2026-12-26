// Ledger (cari hesap) mathematics: running balances, debit/credit totals, opening balance
// carry-forward (devir), payment matching (tahsilat/ödeme eşleme) and receivables aging.

import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { DEFAULT_LOCALE, toDate } from "../core/format.js";
import { translator } from "../core/i18n.js";
import { safeGet } from "../core/safe.js";
import { Decimal, parseDecimal, toDecimal } from "./decimal.js";
import { MESSAGES } from "./messages.js";

/** @typedef {import("./decimal.js").Dec} Dec */
/** @typedef {Record<string, unknown>} Row */

/**
 * @typedef {Object} LedgerFields
 * @property {string} [debit] Debit column, default "debit".
 * @property {string} [credit] Credit column, default "credit".
 * @property {string} [amount] Signed amount column used when debit/credit are absent.
 * @property {string} [date] Date column, default "date".
 * @property {boolean} [strict] Throw on non-numeric cells (default true); aggregators pass false.
 */

const DAY = 86_400_000;

/**
 * Signed movement of one row: debit − credit, or the signed `amount` field.
 * @param {Row} row
 * @param {LedgerFields} [f]
 * @returns {Dec}
 */
export function movement(row, f = {}) {
  const conv = f.strict === false ? parseDecimal : toDecimal;
  const debit = conv(safeGet(row, f.debit ?? "debit"));
  const credit = conv(safeGet(row, f.credit ?? "credit"));
  if (debit !== null || credit !== null) {
    return (debit ?? new Decimal(0)).minus(credit ?? new Decimal(0));
  }
  return conv(safeGet(row, f.amount ?? "amount")) ?? new Decimal(0);
}

/**
 * Adds a running balance to every row (positive = debit balance / borç bakiyesi).
 * Rows are processed in the given order; sort by date first if needed.
 * @param {Row[]} rows
 * @param {LedgerFields & { opening?: unknown, as?: string }} [opts]
 * @returns {Row[]} New row objects with the balance field added.
 */
export function runningBalance(rows, opts = {}) {
  const as = opts.as ?? "balance";
  let bal = toDecimal(opts.opening) ?? new Decimal(0);
  return rows.map((row) => {
    bal = bal.plus(movement(row, opts));
    return { ...row, [as]: bal };
  });
}

/**
 * Debit/credit totals and the closing balance of a set of rows.
 * @param {Row[]} rows
 * @param {LedgerFields & { opening?: unknown }} [opts]
 * @returns {{ debit: Dec, credit: Dec, balance: Dec, side: "debit"|"credit"|"zero" }}
 */
export function balance(rows, opts = {}) {
  let debit = new Decimal(0);
  let credit = new Decimal(0);
  for (const row of rows) {
    const m = movement(row, opts);
    if (m.isNeg()) credit = credit.plus(m.abs());
    else debit = debit.plus(m);
  }
  const bal = (toDecimal(opts.opening) ?? new Decimal(0)).plus(debit).minus(credit);
  return {
    debit,
    credit,
    balance: bal,
    side: bal.isZero() ? "zero" : bal.isNeg() ? "credit" : "debit",
  };
}

/**
 * Splits rows into the period and computes the opening balance carried forward (devir) from
 * everything before `from`.
 * @param {Row[]} rows
 * @param {LedgerFields & { from: unknown, to?: unknown, opening?: unknown }} opts
 * @returns {{ opening: Dec, rows: Row[], closing: Dec, before: Row[], after: Row[] }}
 */
export function carryForward(rows, opts) {
  const from = toDate(opts.from);
  if (!from) throw new CodlookVizError(ErrorCodes.INVALID_AMOUNT, "carryForward() needs `from`");
  const to = opts.to === undefined ? null : toDate(opts.to);
  const dateField = opts.date ?? "date";
  /** @type {Row[]} */
  const before = [];
  /** @type {Row[]} */
  const inPeriod = [];
  /** @type {Row[]} */
  const after = [];
  for (const row of rows) {
    const d = toDate(safeGet(row, dateField));
    if (!d) {
      throw new CodlookVizError(ErrorCodes.INVALID_AMOUNT, `Row without a valid "${dateField}"`, {
        details: { row },
      });
    }
    if (d < from) before.push(row);
    else if (to && d > to) after.push(row);
    else inPeriod.push(row);
  }
  const opening = balance(before, opts).balance;
  const closing = balance(inPeriod, { ...opts, opening }).balance;
  return { opening, rows: inPeriod, closing, before, after };
}

/**
 * @typedef {Object} OpenItem
 * @property {unknown} amount
 * @property {unknown} [date] Document date (used for FIFO order).
 * @property {unknown} [dueDate]
 * @property {string|number} [id]
 */

/**
 * Matches payments against open items (FIFO by default): each payment settles the oldest items
 * first. Returns per-item paid/remaining amounts and any unapplied payment surplus.
 * @param {OpenItem[]} items
 * @param {{ amount: unknown, date?: unknown, id?: string|number }[]} payments
 * @param {{ method?: "fifo"|"lifo" }} [opts]
 */
export function matchPayments(items, payments, opts = {}) {
  const order = items.map((it, i) => ({ it, i, date: toDate(it.date)?.getTime() ?? i }));
  order.sort((a, b) => a.date - b.date || a.i - b.i);
  if (opts.method === "lifo") order.reverse();
  const state = items.map((it) => ({
    item: it,
    amount: toDecimal(it.amount) ?? new Decimal(0),
    paid: new Decimal(0),
    remaining: toDecimal(it.amount) ?? new Decimal(0),
    allocations: /** @type {{ paymentId: string|number|undefined, amount: Dec }[]} */ ([]),
  }));
  let unapplied = new Decimal(0);
  for (const p of payments) {
    let left = toDecimal(p.amount) ?? new Decimal(0);
    for (const { i } of order) {
      if (left.isZero()) break;
      const s = state[i];
      if (s.remaining.lte(0)) continue;
      const take = left.gt(s.remaining) ? s.remaining : left;
      s.paid = s.paid.plus(take);
      s.remaining = s.remaining.minus(take);
      s.allocations.push({ paymentId: p.id, amount: take });
      left = left.minus(take);
    }
    unapplied = unapplied.plus(left);
  }
  return {
    items: state.map((s) => ({
      ...s,
      status: s.remaining.isZero() ? "paid" : s.paid.isZero() ? "open" : "partial",
    })),
    unapplied,
    totalOpen: state.reduce((a, s) => a.plus(s.remaining), new Decimal(0)),
  };
}

/**
 * Whole days `asOf` is past `due` (negative when not yet due); null when either is missing.
 * @param {unknown} due
 * @param {unknown} asOf
 */
export function overdueDays(due, asOf) {
  const d = toDate(due);
  const a = toDate(asOf);
  if (!d || !a) return null;
  return Math.floor((startOfDay(a) - startOfDay(d)) / DAY);
}

/** @param {Date} d */
const startOfDay = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * @typedef {Object} AgingBucket
 * @property {string} label
 * @property {number|null} from Inclusive lower bound in days overdue (null = not due yet).
 * @property {number|null} to Inclusive upper bound (null = open ended).
 * @property {Dec} total
 * @property {number} count
 */

/**
 * Receivables/payables aging report. Default buckets: not due, 1–30, 31–60, 61–90, 91–120, 120+.
 * @param {Row[]} items
 * @param {{ asOf?: unknown, amountField?: string, dueField?: string, bounds?: number[], labels?: string[], locale?: string }} [opts]
 * @returns {{ buckets: AgingBucket[], total: Dec, items: (Row & { overdueDays: number|null, bucket: string })[] }}
 */
export function aging(items, opts = {}) {
  const t = translator(MESSAGES, opts.locale ?? DEFAULT_LOCALE);
  const asOf = toDate(opts.asOf) ?? new Date();
  const amountField = opts.amountField ?? "amount";
  const dueField = opts.dueField ?? "dueDate";
  const bounds = opts.bounds ?? [30, 60, 90, 120];
  /** @type {AgingBucket[]} */
  const buckets = [{
    label: opts.labels?.[0] ?? t("notDue"),
    from: null,
    to: 0,
    total: new Decimal(0),
    count: 0,
  }];
  let lo = 1;
  bounds.forEach((b, i) => {
    buckets.push({
      label: opts.labels?.[i + 1] ?? t("daysRange", { from: lo, to: b }),
      from: lo,
      to: b,
      total: new Decimal(0),
      count: 0,
    });
    lo = b + 1;
  });
  buckets.push({
    label: opts.labels?.[bounds.length + 1] ?? t("daysOver", { from: lo }),
    from: lo,
    to: null,
    total: new Decimal(0),
    count: 0,
  });
  let total = new Decimal(0);
  const out = items.map((row) => {
    const amount = toDecimal(safeGet(row, amountField)) ?? new Decimal(0);
    const days = overdueDays(safeGet(row, dueField), asOf);
    const bucket = days === null || days <= 0
      ? buckets[0]
      : buckets.find((b) => b.from !== null && days >= b.from && (b.to === null || days <= b.to)) ??
        buckets[buckets.length - 1];
    bucket.total = bucket.total.plus(amount);
    bucket.count++;
    total = total.plus(amount);
    return { ...row, overdueDays: days, bucket: bucket.label };
  });
  return { buckets, total, items: out };
}
