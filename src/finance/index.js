// Finance module entry. Importing it has one deliberate side effect: the core aggregators
// `sum/avg/min/max/median` become exact decimal versions and the finance expression functions
// are registered. Applications that never import this module do not load decimal.js.

import { registerDecimalAggregators } from "./aggregators.js";
import { registerFinanceFunctions } from "./functions.js";

export * from "./decimal.js";
export {
  add,
  allocate,
  average,
  divide,
  multiply,
  percent,
  percentChange,
  percentOf,
  roundingDifference,
  split,
  subtract,
  sum,
  sumBy,
  weightedAverage,
} from "./money.js";
export {
  discount,
  distributeDiscount,
  grossUp,
  invoiceLine,
  invoiceTotals,
  stoppage,
  vat,
  vatFromGross,
  withholding,
  withholdingFraction,
} from "./tax.js";
export { convert, convertBack, convertCross, crossRate, fxDifference, revalue } from "./fx.js";
export {
  aging,
  balance,
  carryForward,
  matchPayments,
  movement,
  overdueDays,
  runningBalance,
} from "./ledger.js";
export {
  averageDueDate,
  compoundInterest,
  daysBetween,
  dueDateDifference,
  installments,
  lateCharge,
  simpleInterest,
} from "./interest.js";
export {
  breakEven,
  grossProfit,
  margin,
  markup,
  netProfit,
  priceFromMargin,
  priceFromMarkup,
} from "./profit.js";
export { registerDecimalAggregators } from "./aggregators.js";
export { registerFinanceFunctions } from "./functions.js";

registerDecimalAggregators();
registerFinanceFunctions();

export const description = "Decimal money arithmetic, Turkish tax rules, FX, ledger and interest";
