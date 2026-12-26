# Financial Engine

`src/finance/` is not a component but a **library**: decimal money arithmetic (decimal.js, MIT),
Turkish tax rules, exchange rate calculations, customer/supplier accounts and aging, interest and
due dates, and profitability functions. When loaded, it registers `Decimal` aggregators and finance
functions in the expression engine, so that tables, KPIs and reports calculate without floating
point errors.

```js
import * as fin from "./src/finance/index.js";

fin.add("0.1", "0.2").toString(); // "0.3"  (not 0.30000000000000004)
fin.vat(1000, 20).vat.toString(); // "200"
fin.invoiceTotals(lines, { rounding: "lineThenTotal" });
```

All functions accept `number`, `string` (including `"1.234,56"`) and `Decimal`, and return
`Decimal`. Use `toNumber`, `fixed` and `formatValue` to turn results into display output.

## Configuration

```js
import { configure, getConfig, ROUNDING_MODES } from "./src/finance/index.js";
configure({ scale: 2, rounding: "HALF_EVEN", precision: 28 });
```

`scale` is the number of decimal places for money rounding (default 2), `rounding` is the rounding
mode (`HALF_UP`, `HALF_EVEN`, `HALF_DOWN`, `UP`, `DOWN`, `CEIL`, `FLOOR`), and `precision` is the
internal precision.

## Money arithmetic (`money.js`)

| Function                                                                                   | Description                                                                                        |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `add(...values)`, `subtract(a, b)`, `multiply(a, b)`, `divide(a, b)`                       | Basic operations; division by zero throws `INVALID_AMOUNT`                                         |
| `sum(values)`, `sumBy(rows, field)`, `average(values)`, `weightedAverage(values, weights)` | Totals and averages                                                                                |
| `percent(value, rate)`, `percentOf(part, whole)`, `percentChange(previous, current)`       | Percentage calculations                                                                            |
| `allocate(amount, weights, opts)`, `split(amount, count, opts)`                            | Distribution without losing a single cent: largest remainder method, the total is always preserved |
| `roundingDifference(values, opts)`                                                         | Difference between rounding each line and rounding the total (the accounting rounding difference)  |

```js
fin.allocate("100.00", [1, 1, 1]).map(String); // ["33.34", "33.33", "33.33"]
```

## Tax (`tax.js`)

| Function                                                       | Description                                                                            |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `vat(net, rate, opts)`                                         | Net → `{ net, vat, gross }`                                                            |
| `vatFromGross(gross, rate, opts)`                              | Extracts VAT from a VAT-inclusive amount (tax-inclusive percentage method)             |
| `withholdingFraction("7/10")`, `withholding(vatAmount, ratio)` | VAT withholding (as a fraction)                                                        |
| `stoppage(gross, rate)`                                        | Withholding tax; `grossUp(net, rate)` to gross up                                      |
| `discount(amount, rates, opts)`                                | Sequential discounts (`[10, 5]` → 10% then 5%)                                         |
| `invoiceLine(line, opts)`                                      | Single line: quantity × unit price − discounts + VAT (+ withholding)                   |
| `invoiceTotals(lines, opts)`                                   | Invoice total with a breakdown by VAT rate; `rounding: "lineThenTotal" \| "totalOnly"` |
| `distributeDiscount(lines, amount)`                            | Distributes an invoice-level discount across the lines proportionally                  |

```js
const t = fin.invoiceTotals([
  { quantity: 3, unitPrice: "125.50", vatRate: 20, discounts: [10] },
  { quantity: 1, unitPrice: 2000, vatRate: 10, withholding: "5/10" },
]);
// t.net, t.vat, t.withheld, t.payable, t.byRate[{ rate, net, vat }]
```

## Exchange rates (`fx.js`)

`convert(amount, rate)`, `convertBack(amount, rate)`, `crossRate(fromRate, toRate)`,
`convertCross(amount, fromRate, toRate)`, `fxDifference({ amount, bookingRate, paymentRate })`
(exchange rate difference, with its gain/loss direction), `revalue(items, closingRate)` (period-end
revaluation).

## Customer and supplier accounts (`ledger.js`)

| Function                               | Description                                                     |
| -------------------------------------- | --------------------------------------------------------------- |
| `movement(row, fields)`                | Normalizes a debit/credit line                                  |
| `runningBalance(rows, opts)`           | Date-ordered running balance; `opening` for the brought-forward |
| `balance(rows, opts)`                  | Total debit, credit, balance and its side (debit/credit)        |
| `carryForward(rows, { asOf })`         | Balance carried forward                                         |
| `matchPayments(items, payments, opts)` | FIFO (or oldest due date) settlement; remaining open items      |
| `overdueDays(due, asOf)`               | Days past due                                                   |
| `aging(items, { buckets, asOf })`      | Aging: 0–30, 31–60, 61–90, 90+ (customizable)                   |

```js
fin.aging(openItems, { asOf: "2026-03-31", buckets: [30, 60, 90] });
// { buckets: [{ label: "0-30", total, count }, ...], total }
```

## Interest and due dates (`interest.js`)

`daysBetween(a, b)`, `simpleInterest({ principal, rate, days })`,
`compoundInterest({ principal, rate, periods })`,
`dueDateDifference({ amount, dueDate, paymentDate, rate })` (due date difference charge),
`lateCharge(...)` (late payment interest), `averageDueDate(items)` (average due date),
`installments({ amount, count, rate, startDate })` (installment plan).

## Profitability (`profit.js`)

`grossProfit(revenue, cogs)`, `netProfit({ revenue, cogs, expenses })`, `margin(profit, revenue)`,
`markup(price, cost)`, `priceFromMarkup(cost, pct)`, `priceFromMargin(cost, pct)`,
`breakEven({ fixedCosts, price, variableCost })`.

## Using it from JSON

Once the finance module is loaded, expressions can use the `money`, `addMoney`, `subMoney`,
`mulMoney`, `divMoney`, `pctOf`, `pctChange`, `percentAmount`, `vatAmount`, `grossOf`, `netOf`,
`vatIncluded`, `discounted`, `withheldVat` and `convert` functions, and the `weightedAvg` and
`balance` aggregators. Importing the module once is enough:

```js
import "./src/finance/index.js";
```

```json live
{
  "type": "table",
  "title": "Invoice lines",
  "data": [
    { "urun": "Hizmet A", "net": "1250.50", "kdv": 20 },
    { "urun": "Hizmet B", "net": "980.10", "kdv": 10 },
    { "urun": "Ürün C", "net": "333.33", "kdv": 1 }
  ],
  "columns": [
    { "field": "urun", "header": "Item" },
    { "field": "net", "header": "Net", "type": "number", "format": "currency", "aggregate": "sum" },
    { "field": "kdv", "header": "VAT %", "type": "number" },
    {
      "field": "kdvTutar",
      "header": "VAT",
      "type": "number",
      "format": "currency",
      "expr": "vatAmount(net, kdv)",
      "aggregate": "sum"
    },
    {
      "field": "brut",
      "header": "Gross",
      "type": "number",
      "format": "currency",
      "expr": "grossOf(net, kdv)",
      "aggregate": "sum"
    }
  ],
  "showTotals": true
}
```

> **Note:** This example expects the finance module to be loaded; the portal imports it in advance.
> If you do not add the `import "./src/finance/index.js"` line to your own page, you get an
> `UNKNOWN_FUNCTION` error for `vatAmount`, not a silently wrong result.

## Accuracy and performance

The finance tests verify real invoice scenarios (multiple VAT rates, withholding, discount chains,
rounding differences) down to the cent. A `Decimal` sum over 10,000 rows was measured at 154 ms, a
`Number` sum at 19 ms (`benchmarks/finance.html`); use `Decimal` only for money fields, `Number` is
enough for measurement and count fields.
