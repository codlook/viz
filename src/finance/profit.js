// Profit & loss helpers: gross/net profit, margins, markup and break-even.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { Decimal, toDecimal } from "./decimal.js";
import { add, divide } from "./money.js";

/** @typedef {import("./decimal.js").Dec} Dec */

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
 * Gross profit = revenue − cost of goods sold; margin as a percentage of revenue (null when
 * revenue is zero).
 * @param {unknown} revenue
 * @param {unknown} cogs
 */
export function grossProfit(revenue, cogs) {
  const r = required(revenue, "revenue");
  const c = toDecimal(cogs) ?? new Decimal(0);
  const profit = r.minus(c);
  return { revenue: r, cogs: c, grossProfit: profit, margin: margin(profit, r) };
}

/**
 * Net profit = revenue − COGS − operating expenses + other income − other expenses − tax.
 * @param {{ revenue: unknown, cogs?: unknown, expenses?: unknown[]|unknown, otherIncome?: unknown, otherExpenses?: unknown, tax?: unknown }} input
 */
export function netProfit(input) {
  const gp = grossProfit(input.revenue, input.cogs);
  const expenses = Array.isArray(input.expenses) ? add(...input.expenses) : add(input.expenses);
  const operating = gp.grossProfit.minus(expenses);
  const beforeTax = operating.plus(add(input.otherIncome)).minus(add(input.otherExpenses));
  const tax = add(input.tax);
  const net = beforeTax.minus(tax);
  return {
    ...gp,
    expenses,
    operatingProfit: operating,
    profitBeforeTax: beforeTax,
    tax,
    netProfit: net,
    netMargin: margin(net, gp.revenue),
  };
}

/**
 * Profit as a percentage of revenue; null when revenue is zero.
 * @param {unknown} profit
 * @param {unknown} revenue
 * @returns {Dec|null}
 */
export function margin(profit, revenue) {
  const q = divide(profit, revenue);
  return q === null ? null : q.times(100);
}

/**
 * Markup: (price − cost) / cost as a percentage; null when cost is zero.
 * @param {unknown} price
 * @param {unknown} cost
 * @returns {Dec|null}
 */
export function markup(price, cost) {
  const p = required(price, "price");
  const q = divide(p.minus(required(cost, "cost")), cost);
  return q === null ? null : q.times(100);
}

/**
 * Selling price for a target markup on cost.
 * @param {unknown} cost
 * @param {unknown} markupPercent
 * @returns {Dec}
 */
export function priceFromMarkup(cost, markupPercent) {
  const c = required(cost, "cost");
  return c.times(new Decimal(1).plus(required(markupPercent, "markup").div(100)));
}

/**
 * Selling price for a target margin on revenue; margin must be below 100.
 * @param {unknown} cost
 * @param {unknown} marginPercent
 * @returns {Dec}
 */
export function priceFromMargin(cost, marginPercent) {
  const m = required(marginPercent, "margin");
  if (m.gte(100)) throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, "margin must be < 100");
  return required(cost, "cost").div(new Decimal(1).minus(m.div(100)));
}

/**
 * Break-even point: units and revenue needed to cover fixed costs. Null when the contribution
 * margin per unit is not positive.
 * @param {{ fixedCosts: unknown, unitPrice: unknown, unitVariableCost: unknown }} input
 */
export function breakEven(input) {
  const fixed = required(input.fixedCosts, "fixedCosts");
  const price = required(input.unitPrice, "unitPrice");
  const variable = required(input.unitVariableCost, "unitVariableCost");
  const contribution = price.minus(variable);
  if (contribution.lte(0)) return null;
  const units = fixed.div(contribution);
  return {
    units,
    unitsRounded: units.toDecimalPlaces(0, 2),
    revenue: units.times(price),
    contribution,
  };
}
