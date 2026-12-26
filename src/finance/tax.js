// Turkish invoice mathematics: VAT (KDV), sequential discounts (iskonto), VAT withholding
// (tevkifat), income withholding (stopaj) and line/document totals with an exact VAT breakdown.
// Every amount is rounded once, at the point the law/practice rounds it (line totals to 2 dp).

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { Decimal, round, toDecimal } from "./decimal.js";
import { add, allocate, multiply, percent } from "./money.js";

/** @typedef {import("./decimal.js").Dec} Dec */
/** @typedef {import("./decimal.js").RoundOptions} RoundOptions */

/**
 * @param {unknown} v
 * @param {string} name
 * @returns {Dec}
 */
function required(v, name) {
  const d = toDecimal(v);
  if (d === null) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `${name} is required`, {
      details: { field: name },
    });
  }
  return d;
}

/**
 * VAT on a net amount.
 * @param {unknown} net Tax base (matrah).
 * @param {unknown} rate Percentage, e.g. 20 for 20 %.
 * @param {RoundOptions} [opts]
 * @returns {{ net: Dec, rate: Dec, vat: Dec, gross: Dec }}
 */
export function vat(net, rate, opts = {}) {
  const base = required(net, "net");
  const r = required(rate, "rate");
  const tax = /** @type {Dec} */ (round(percent(base, r), opts));
  return { net: base, rate: r, vat: tax, gross: base.plus(tax) };
}

/**
 * Splits a VAT-inclusive amount into net and VAT (KDV dahil → hariç).
 * @param {unknown} gross
 * @param {unknown} rate
 * @param {RoundOptions} [opts]
 * @returns {{ net: Dec, rate: Dec, vat: Dec, gross: Dec }}
 */
export function vatFromGross(gross, rate, opts = {}) {
  const g = required(gross, "gross");
  const r = required(rate, "rate");
  const net = /** @type {Dec} */ (round(g.div(new Decimal(1).plus(r.div(100))), opts));
  return { net, rate: r, vat: g.minus(net), gross: g };
}

/**
 * Applies one or more discounts. Sequential (default, as on Turkish e-invoices) means each rate
 * applies to the remainder: 10 % then 5 % on 100 gives 85.50, not 85. Rates above 100 or below 0
 * are rejected.
 * @param {unknown} amount
 * @param {unknown|unknown[]} rates Percentage or list of percentages.
 * @param {RoundOptions & { sequential?: boolean }} [opts]
 * @returns {{ amount: Dec, discount: Dec, net: Dec, steps: { rate: Dec, base: Dec, discount: Dec }[] }}
 */
export function discount(amount, rates, opts = {}) {
  const base = required(amount, "amount");
  const list = (Array.isArray(rates) ? rates : [rates]).map((r, i) => {
    const d = required(r, `rates[${i}]`);
    if (d.isNeg() || d.gt(100)) {
      throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Discount rate out of range: ${d}`);
    }
    return d;
  });
  const sequential = opts.sequential ?? true;
  /** @type {{ rate: Dec, base: Dec, discount: Dec }[]} */
  const steps = [];
  let remaining = base;
  let total = new Decimal(0);
  for (const rate of list) {
    const stepBase = sequential ? remaining : base;
    const cut = /** @type {Dec} */ (round(percent(stepBase, rate), opts));
    steps.push({ rate, base: stepBase, discount: cut });
    total = total.plus(cut);
    remaining = remaining.minus(cut);
  }
  if (remaining.isNeg()) remaining = new Decimal(0);
  return { amount: base, discount: total, net: remaining, steps };
}

/**
 * Parses a withholding ratio given as "7/10", 0.7, 70 (percent) or { numerator, denominator }.
 * @param {unknown} ratio
 * @returns {Dec} Fraction between 0 and 1.
 */
export function withholdingFraction(ratio) {
  if (ratio && typeof ratio === "object" && "numerator" in ratio) {
    const r = /** @type {{ numerator: unknown, denominator: unknown }} */ (ratio);
    const n = required(r.numerator, "numerator");
    const d = required(r.denominator, "denominator");
    if (d.isZero()) throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "denominator is 0");
    return n.div(d);
  }
  if (typeof ratio === "string" && ratio.includes("/")) {
    const [n, d] = ratio.split("/");
    return withholdingFraction({ numerator: n, denominator: d });
  }
  const v = required(ratio, "ratio");
  const f = v.gt(1) ? v.div(100) : v;
  if (f.isNeg() || f.gt(1)) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Withholding ratio out of range: ${v}`);
  }
  return f;
}

/**
 * VAT withholding (KDV tevkifatı): the buyer keeps `ratio` of the VAT and declares it directly;
 * the seller invoices only the remainder.
 * @param {unknown} vatAmount
 * @param {unknown} ratio "7/10", 0.7, 70 or { numerator, denominator }.
 * @param {RoundOptions} [opts]
 * @returns {{ vat: Dec, ratio: Dec, withheld: Dec, payable: Dec }}
 */
export function withholding(vatAmount, ratio, opts = {}) {
  const v = required(vatAmount, "vat");
  const f = withholdingFraction(ratio);
  const withheld = /** @type {Dec} */ (round(v.times(f), opts));
  return { vat: v, ratio: f, withheld, payable: v.minus(withheld) };
}

/**
 * Income tax withholding (stopaj) on a gross payment, e.g. rent or freelance invoices.
 * @param {unknown} gross
 * @param {unknown} rate Percentage, e.g. 20.
 * @param {RoundOptions} [opts]
 * @returns {{ gross: Dec, rate: Dec, stoppage: Dec, net: Dec }}
 */
export function stoppage(gross, rate, opts = {}) {
  const g = required(gross, "gross");
  const r = required(rate, "rate");
  const s = /** @type {Dec} */ (round(percent(g, r), opts));
  return { gross: g, rate: r, stoppage: s, net: g.minus(s) };
}

/**
 * Gross amount from a net-of-stoppage payment (brütleştirme): net / (1 − rate).
 * @param {unknown} net
 * @param {unknown} rate
 * @param {RoundOptions} [opts]
 */
export function grossUp(net, rate, opts = {}) {
  const n = required(net, "net");
  const r = required(rate, "rate");
  if (r.gte(100)) throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "rate must be < 100");
  const gross = /** @type {Dec} */ (round(n.div(new Decimal(1).minus(r.div(100))), opts));
  return { gross, rate: r, stoppage: gross.minus(n), net: n };
}

/**
 * @typedef {Object} InvoiceLineInput
 * @property {unknown} quantity
 * @property {unknown} unitPrice
 * @property {unknown|unknown[]} [discounts] Percentage(s), applied sequentially.
 * @property {unknown} [discountAmount] Fixed discount amount applied after rate discounts.
 * @property {unknown} [vatRate] Percentage; default 0.
 * @property {unknown} [withholding] VAT withholding ratio ("7/10", 0.7 …); default none.
 * @property {boolean} [priceIncludesVat] Unit price is VAT inclusive.
 */

/**
 * @typedef {Object} InvoiceLine
 * @property {Dec} quantity
 * @property {Dec} unitPrice Net unit price (VAT stripped when `priceIncludesVat`).
 * @property {Dec} gross Quantity × unit price before discounts (brüt tutar).
 * @property {Dec} discount Total discount.
 * @property {Dec} net Tax base after discounts (matrah).
 * @property {Dec} vatRate
 * @property {Dec} vat
 * @property {Dec} withheld Withheld VAT (tevkif edilen).
 * @property {Dec} payableVat VAT the seller collects (hesaplanan − tevkif edilen).
 * @property {Dec} total Net + VAT (KDV dahil tutar).
 * @property {Dec} payable Total − withheld VAT (ödenecek tutar).
 */

/**
 * Computes one invoice line. Order follows e-invoice practice: gross → rate discounts (sequential)
 * → fixed discount → VAT on the base → withholding on the VAT.
 * @param {InvoiceLineInput} line
 * @param {RoundOptions} [opts]
 * @returns {InvoiceLine}
 */
export function invoiceLine(line, opts = {}) {
  const quantity = required(line.quantity, "quantity");
  let unitPrice = required(line.unitPrice, "unitPrice");
  const vatRate = toDecimal(line.vatRate ?? 0) ?? new Decimal(0);
  if (vatRate.isNeg()) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "vatRate must be >= 0");
  }
  if (line.priceIncludesVat) unitPrice = unitPrice.div(new Decimal(1).plus(vatRate.div(100)));
  const gross = /** @type {Dec} */ (round(multiply(quantity, unitPrice), opts));
  const rates = line.discounts === undefined || line.discounts === null
    ? []
    : Array.isArray(line.discounts)
    ? line.discounts
    : [line.discounts];
  const disc = rates.length ? discount(gross, rates, opts) : null;
  let discountTotal = disc ? disc.discount : new Decimal(0);
  let net = disc ? disc.net : gross;
  const fixedDiscount = toDecimal(line.discountAmount);
  if (fixedDiscount !== null) {
    const applied = fixedDiscount.gt(net) ? net : fixedDiscount;
    discountTotal = discountTotal.plus(applied);
    net = net.minus(applied);
  }
  const tax = vat(net, vatRate, opts);
  const wh = line.withholding === undefined || line.withholding === null
    ? null
    : withholding(tax.vat, line.withholding, opts);
  const withheld = wh ? wh.withheld : new Decimal(0);
  return {
    quantity,
    unitPrice,
    gross,
    discount: discountTotal,
    net,
    vatRate,
    vat: tax.vat,
    withheld,
    payableVat: tax.vat.minus(withheld),
    total: net.plus(tax.vat),
    payable: net.plus(tax.vat).minus(withheld),
  };
}

/**
 * @typedef {Object} InvoiceTotals
 * @property {InvoiceLine[]} lines
 * @property {Dec} gross
 * @property {Dec} discount
 * @property {Dec} net
 * @property {Dec} vat
 * @property {Dec} withheld
 * @property {Dec} payableVat
 * @property {Dec} total
 * @property {Dec} payable
 * @property {{ rate: Dec, net: Dec, vat: Dec, withheld: Dec }[]} byVatRate Breakdown for the VAT report.
 */

/**
 * Totals a document from its line inputs (or already computed lines).
 * @param {(InvoiceLineInput|InvoiceLine)[]} lines
 * @param {RoundOptions} [opts]
 * @returns {InvoiceTotals}
 */
export function invoiceTotals(lines, opts = {}) {
  const computed = lines.map((l) => ("payable" in l ? l : invoiceLine(l, opts)));
  /** @type {Map<string, { rate: Dec, net: Dec, vat: Dec, withheld: Dec }>} */
  const byRate = new Map();
  for (const l of computed) {
    const key = l.vatRate.toString();
    const e = byRate.get(key) ??
      { rate: l.vatRate, net: new Decimal(0), vat: new Decimal(0), withheld: new Decimal(0) };
    e.net = e.net.plus(l.net);
    e.vat = e.vat.plus(l.vat);
    e.withheld = e.withheld.plus(l.withheld);
    byRate.set(key, e);
  }
  const pick = (/** @type {keyof InvoiceLine} */ k) => add(...computed.map((l) => l[k]));
  return {
    lines: computed,
    gross: pick("gross"),
    discount: pick("discount"),
    net: pick("net"),
    vat: pick("vat"),
    withheld: pick("withheld"),
    payableVat: pick("payableVat"),
    total: pick("total"),
    payable: pick("payable"),
    byVatRate: [...byRate.values()].sort((a, b) => a.rate.cmp(b.rate)),
  };
}

/**
 * Distributes a document-level discount (e.g. a negotiated lump sum) over lines in proportion to
 * their net amounts, without losing a kuruş.
 * @param {InvoiceLine[]} lines
 * @param {unknown} amount
 * @param {RoundOptions} [opts]
 * @returns {Dec[]} Discount per line.
 */
export function distributeDiscount(lines, amount, opts = {}) {
  return allocate(amount, lines.map((l) => l.net), opts);
}
