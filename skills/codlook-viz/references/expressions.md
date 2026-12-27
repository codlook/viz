# Expressions, formats, filters, aggregators

Contents: [scope](#scope) · [functions](#functions) · [formats](#format-definitions) ·
[filters](#filter-objects) · [aggregators](#aggregators) · [finance](#finance-module) ·
[JavaScript API](#javascript-api)

## Scope

`{{ … }}` templates (in `text`, `template`, `popup`, `tooltip`, `label`, band items, URLs) and bare
expression fields (`expr`, `visible`, `validate`, `when`, `rowClass`, `filters[].expr`) run on the
library's own parser: no `eval`, no `Function`, no prototype access, only allow-listed functions.

Names in scope: the current row's fields, `row`, `rows`, `totals` (when `totals: true` or aggregates
exist), `count`, `filters`, `params`, `theme`. Inside `validate`: `value`. Inside dashboard
templates: `tpl`. Inside band items: see reports.md.

Syntax: arithmetic (`+ - * / %`), comparison (`== != < <= > >=`), logic (`&& || !`), ternary
(`a ? b : c`), member access (`customer.name`, `rows[0].no`), **single-quoted** strings inside
templates (`'currency'`), numbers, `true` / `false` / `null`.

## Functions

| Group       | Functions                                                                                                                                                                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Logic       | `if(cond, a, b)`, `coalesce(a, b, …)`, `isNull(v)`, `isEmpty(v)`, `defaultTo(v, d)`                                                                                                                                                                                                         |
| Number      | `abs`, `round(v, digits)`, `floor`, `ceil`, `min`, `max`, `pct(part, whole)`, `number(v)`                                                                                                                                                                                                   |
| Aggregation | `sum(rows, 'f')`, `avg`, `count(rows)`, `countDistinct(rows, 'f')`, `first`, `last`, `minOf`, `maxOf`, `pluck(rows, 'f')`, `filterBy(rows, 'f', value)`                                                                                                                                     |
| Text        | `upper`, `lower`, `trim`, `len`, `concat`, `join(list, sep)`, `contains`, `startsWith`, `endsWith`, `replace`, `substring`, `padStart`, `split`, `string`                                                                                                                                   |
| Format      | `format(value, spec)` (spec = short name or object), `formatDate(value, pattern)`                                                                                                                                                                                                           |
| Date        | `now()`, `today()`, `date(v)`, `year`, `month`, `day`, `weekday`, `daysBetween(a, b)`, `addDays(d, n)`, `startOfMonth`, `endOfMonth`                                                                                                                                                        |
| Collection  | `in(value, list)`, `at(list, i)`, `keys(obj)`, `boolean(v)`                                                                                                                                                                                                                                 |
| Finance     | (after importing the finance module) `money`, `addMoney`, `subMoney`, `mulMoney`, `divMoney`, `pctOf`, `pctChange`, `percentAmount`, `vatAmount(net, rate)`, `grossOf(net, rate)`, `netOf(gross, rate)`, `vatIncluded`, `discounted(amount, rates)`, `withheldVat`, `convert(amount, rate)` |

Examples:

```
{{ count }} records · total {{ format(sum(rows, 'amount'), 'currency') }}
{{ format(avg(rows, 'amount'), { 'type': 'number', 'maximumFractionDigits': 1 }) }}
{{ formatDate(today(), 'dd.MM.yyyy') }}
"expr": "(sum(rows, 'sales') - sum(rows, 'cost')) / sum(rows, 'sales')"
"visible": "count > 0"
"validate": "value >= 0 && value <= 1000"
"when": "row.amount < 0"
```

Date patterns: `yyyy`, `MM`, `dd`, `HH`, `mm`, `ss` (`'yyyy-MM-dd'`, `'dd.MM.yyyy HH:mm'`). Dates in
data should be ISO strings (`2026-03-31`, `2026-03-31T10:00:00Z`).

Add your own with `registerFunction(name, fn)`; the function then works in every template.

## Format definitions

Short names: `currency`, `percent`, `number`, `integer`, `date`, `datetime`, `time`, `text`,
`boolean`, `bytes`. Object form:

```json
{ "type": "currency", "currency": "EUR", "minimumFractionDigits": 2, "negative": "parentheses", "nullText": "–" }
{ "type": "number", "notation": "compact" }
{ "type": "percent", "maximumFractionDigits": 1 }
{ "type": "date", "pattern": "dd.MM.yyyy" }
{ "type": "date", "dateStyle": "medium", "timeStyle": "short" }
```

Numeric keys: `precision`, `minimumFractionDigits` / `maximumFractionDigits`, `useGrouping`, `sign`
(`auto` / `always` / `never`), `negative` (`minus` / `parentheses`), `prefix` / `suffix`, `notation`
(`standard` / `compact`; chart value axes are compact by default, switch with
`yAxis.format.notation: "standard"`). The locale comes from the `render` option `locale` or the
spec's `locale` (default `tr-TR`): `en-US` gives `$1,234.50`, `tr-TR` gives `₺1.234,50`; the
`currency` key picks the currency, the locale picks the digits and symbol placement. Column
`format: "currency"` without a currency code uses the table's `currency` key or the locale default.

## Filter objects

```json
{ "field": "amount", "op": "gte", "value": 1000 }
{ "and": [ { "field": "region", "op": "in", "value": ["West", "North"] }, { "expr": "discount < amount * 0.5" } ] }
{ "or": [ { "field": "status", "op": "eq", "value": "open" }, { "field": "dueDate", "op": "lt", "value": "2026-01-01" } ] }
{ "not": { "field": "customer", "op": "isEmpty" } }
```

An array of filters is an implicit `and`. Operators: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`,
`nin`, `contains`, `notContains`, `startsWith`, `endsWith`, `between` (`value: [a, b]`), `isNull`,
`notNull`, `isEmpty`, `notEmpty`, `isTrue`, `isFalse`. External filters come from
`render(..., { filters })`, `handle.setFilters({ region: "West" })` or a dashboard filter bar and
are visible as `filters.*` in expressions and data source templates. `search`: a string or
`{ query, fields }`. `sort`: `"field"`, `"-field"`, `"field:desc"`, `{ field, dir }` or an array;
string comparison is locale-aware (`tr` by default). `page`: `{ size, index }`.

## Aggregators

`sum`, `avg`, `min`, `max`, `count`, `countDistinct`, `first`, `last`, `median`, `list`; the finance
module adds `weightedAvg` and `balance`. Used in `aggregates[]` (`{ field, fn, as }`), `stat.fn`,
column `aggregate`, pivot `values[].fn` and chart `aggregate`. `registerAggregator(name,
fn)` adds
more. With the finance module loaded, `sum` / `avg` over Decimal values stay exact.

```json
"groupBy": ["region", "month"],
"aggregates": [
  { "field": "amount", "fn": "sum", "as": "amount" },
  { "field": "customer", "fn": "countDistinct", "as": "customers" }
]
```

## Finance module

`import "codlook-viz/src/finance/index.js"` once; it registers the Decimal aggregators and the
finance expression functions. The JavaScript API (all inputs `number`, `string` such as
`"1.234,56"`, or `Decimal`; all results `Decimal`):

| Area     | Functions                                                                                                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Money    | `add`, `subtract`, `multiply`, `divide`, `sum`, `sumBy`, `average`, `weightedAverage`, `percent`, `percentOf`, `percentChange`, `allocate(amount, weights)` (largest remainder, total preserved), `split`, `roundingDifference`       |
| Tax      | `vat(net, rate)` → `{ net, vat, gross }`, `vatFromGross`, `withholdingFraction("7/10")`, `withholding`, `stoppage`, `grossUp`, `discount(amount, [10, 5])`, `invoiceLine`, `invoiceTotals(lines, { rounding })`, `distributeDiscount` |
| FX       | `convert`, `convertBack`, `crossRate`, `convertCross`, `fxDifference`, `revalue`                                                                                                                                                      |
| Ledger   | `movement`, `runningBalance`, `balance`, `carryForward`, `matchPayments` (FIFO), `overdueDays`, `aging(items, { buckets, asOf })`                                                                                                     |
| Interest | `daysBetween`, `simpleInterest`, `compoundInterest`, `dueDateDifference`, `lateCharge`, `averageDueDate`, `installments`                                                                                                              |
| Profit   | `grossProfit`, `netProfit`, `margin`, `markup`, `priceFromMarkup`, `priceFromMargin`, `breakEven`                                                                                                                                     |
| Config   | `configure({ scale: 2, rounding: "HALF_EVEN", precision: 28 })`, `toNumber`, `fixed`, `parseDecimal`                                                                                                                                  |

Tax helpers encode Turkish VAT and withholding conventions (rates as percentages, withholding as
fractions). Use them as building blocks elsewhere, but verify local rules.

```json
{
  "field": "vatAmount",
  "header": "VAT",
  "type": "number",
  "format": "currency",
  "expr": "vatAmount(net, vatRate)",
  "aggregate": "sum"
}
```

## JavaScript API

```js
import {
  BASE_SCHEMA,
  compile,
  evaluate,
  formatValue,
  prepareSpecSync,
  renderTemplate,
  runPipeline,
  validate,
} from "codlook-viz";

evaluate("sum(rows, 'amount') * 1.2", { rows });
const fn = compile("amount > 1000 && region == 'West'");
fn({ amount: 1200, region: "West" }); // true
renderTemplate("{{ count }} rows", { count: 3 });
validate(BASE_SCHEMA, spec); // [{ path: "$.sort", message }]
prepareSpecSync(spec); // throws SCHEMA_INVALID / UNSAFE_KEY, applies defaults
formatValue(1234.5, "currency", { locale: "en-US" });
runPipeline(rows, { filters, groupBy, aggregates, sort }, ctx);
```

The pure layers (expressions, pipeline, finance, schema validation) run under Deno without a DOM;
rendering needs a browser.
