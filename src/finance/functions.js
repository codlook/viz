// Finance functions exposed to the expression language (`{{ }}` templates, computed fields,
// filters). Names are chosen not to collide with the core numeric functions; results are Decimal
// instances that the formatter prints exactly.

import { registerFunction } from "../core/expression/functions.js";
import { round, toDecimal } from "./decimal.js";
import { convert, fxDifference } from "./fx.js";
import { add, divide, multiply, percent, percentChange, percentOf, subtract } from "./money.js";
import { discount, vat, vatFromGross, withholding } from "./tax.js";

/** @typedef {import("./decimal.js").RoundingMode} RoundingMode */

/** Registers every finance expression function. Idempotent. */
export function registerFinanceFunctions() {
  registerFunction("money", (v) => toDecimal(v));
  registerFunction(
    "roundMoney",
    (v, scale, mode) =>
      round(v, {
        scale: typeof scale === "number" ? scale : undefined,
        rounding: /** @type {RoundingMode|undefined} */ (mode),
      }),
  );
  registerFunction("addMoney", (...v) => add(...v));
  registerFunction("subMoney", (a, b) => subtract(a, b));
  registerFunction("mulMoney", (a, b) => multiply(a, b));
  registerFunction("divMoney", (a, b) => divide(a, b));
  registerFunction("pctOf", (part, whole) => percentOf(part, whole));
  registerFunction("pctChange", (prev, curr) => percentChange(prev, curr));
  registerFunction("percentAmount", (value, rate) => percent(value, rate));
  registerFunction("vatAmount", (net, rate) => vat(net, rate).vat);
  registerFunction("grossOf", (net, rate) => vat(net, rate).gross);
  registerFunction("netOf", (gross, rate) => vatFromGross(gross, rate).net);
  registerFunction("vatIncluded", (gross, rate) => vatFromGross(gross, rate).vat);
  registerFunction("discounted", (amount, ...rates) => discount(amount, rates).net);
  registerFunction("withheldVat", (vatAmt, ratio) => withholding(vatAmt, ratio).withheld);
  registerFunction("convert", (amount, rate) => convert(amount, rate));
  registerFunction(
    "fxDiff",
    (amount, bookingRate, settlementRate, side) =>
      fxDifference({
        amount,
        bookingRate,
        settlementRate,
        side: side === "payable" ? "payable" : "receivable",
      }).difference,
  );
}
