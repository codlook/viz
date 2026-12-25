// Importing the finance module must switch the core aggregators to decimal and expose the
// finance expression functions; this file checks the wiring end to end through the pipeline.
import { assert, test } from "../harness.js";
import "../../src/finance/index.js";
import { aggregate, listAggregators, runPipeline } from "../../src/core/data/index.js";
import { evalExpression, listFunctions } from "../../src/core/expression/index.js";
import { formatValue } from "../../src/core/format.js";
import { isDecimal } from "../../src/finance/decimal.js";

/** @param {unknown} d */
const s = (d) => (d === null || d === undefined ? null : String(d));

const rows = [
  { acc: "A", amount: "0.1", qty: 1, debit: "10.10", credit: null },
  { acc: "A", amount: "0.2", qty: 3, debit: null, credit: "0.10" },
  { acc: "B", amount: "1.005", qty: 2, debit: "5", credit: "5" },
  { acc: "B", amount: null, qty: 2, debit: null, credit: null },
  { acc: "B", amount: "abc", qty: 2 },
];

test("decimal aggregators replace the Number versions", () => {
  assert.ok(listAggregators().includes("weightedAvg"));
  assert.ok(listAggregators().includes("balance"));
  const t = aggregate(rows, [
    { fn: "sum", field: "amount" },
    { fn: "avg", field: "amount", as: "avg" },
    { fn: "min", field: "amount", as: "min" },
    { fn: "max", field: "amount", as: "max" },
    { fn: "median", field: "amount", as: "med" },
    { fn: "sum", field: "amount", as: "rounded", options: { scale: 2, rounding: "halfEven" } },
    { fn: "weightedAvg", field: "amount", as: "wavg", options: { weight: "qty" } },
    { fn: "balance", as: "bal", options: { debit: "debit", credit: "credit" } },
    { fn: "count", field: "amount", as: "n" },
  ]);
  assert.ok(isDecimal(t.sum_amount));
  assert.equal(s(t.sum_amount), "1.305");
  assert.equal(s(t.avg), "0.435");
  assert.equal(s(t.min), "0.1");
  assert.equal(s(t.max), "1.005");
  assert.equal(s(t.med), "0.2");
  assert.equal(s(t.rounded), "1.3"); // 1.305 halfEven → 1.30
  assert.equal(s(t.wavg), "0.4516666666666666666666666666666667"); // (0.1+0.6+2.01)/6
  assert.equal(s(t.bal), "10");
  assert.equal(t.n, 4); // count stays Number-based and counts "abc" as a value
  const empty = aggregate([], [{ fn: "sum", field: "amount" }, { fn: "avg", field: "amount" }]);
  assert.equal(s(empty.sum_amount), "0");
  assert.equal(empty.avg_amount, null);
});

test("pipeline totals and group aggregates are exact and format cleanly", () => {
  const r = runPipeline(rows.slice(0, 4), {
    groupBy: ["acc"],
    aggregates: [{ fn: "sum", field: "amount", as: "total" }],
  });
  assert.equal(s(r.totals?.total), "1.305");
  assert.deepEqual(r.groups?.map((g) => [g.key, s(g.aggregates.total)]), [["A", "0.3"], [
    "B",
    "1.005",
  ]]);
  assert.equal(
    formatValue(r.totals?.total, { type: "currency", currency: "TRY" }, { locale: "tr-TR" }),
    "₺1,31",
  );
  assert.equal(
    formatValue(r.totals?.total, { type: "number", precision: 3 }, { locale: "tr-TR" }),
    "1,305",
  );
});

test("finance expression functions are registered and exact", () => {
  for (
    const name of [
      "money",
      "roundMoney",
      "addMoney",
      "vatAmount",
      "netOf",
      "discounted",
      "convert",
      "fxDiff",
      "withheldVat",
      "pctOf",
    ]
  ) {
    assert.ok(listFunctions().includes(name), name);
  }
  const scope = { net: "1000", rate: 20, a: "0.1", b: "0.2", kur: "32.5" };
  assert.equal(s(evalExpression("addMoney(a, b)", scope)), "0.3");
  assert.equal(s(evalExpression("vatAmount(net, rate)", scope)), "200");
  assert.equal(s(evalExpression("grossOf(net, rate)", scope)), "1200");
  assert.equal(s(evalExpression("netOf(1200, rate)", scope)), "1000");
  assert.equal(s(evalExpression("vatIncluded(120, 20)", scope)), "20");
  assert.equal(s(evalExpression("discounted(100, 10, 5)", scope)), "85.5");
  assert.equal(s(evalExpression("withheldVat(200, '7/10')", scope)), "140");
  assert.equal(s(evalExpression("convert(100, kur)", scope)), "3250");
  assert.equal(s(evalExpression("fxDiff(100, 30, kur)", scope)), "250");
  assert.equal(s(evalExpression("fxDiff(100, 30, kur, 'payable')", scope)), "-250");
  assert.equal(s(evalExpression("roundMoney(2.345, 2, 'halfEven')", scope)), "2.34");
  assert.equal(s(evalExpression("roundMoney(2.345)", scope)), "2.35");
  assert.equal(s(evalExpression("pctOf(25, 200)", scope)), "12.5");
  assert.equal(s(evalExpression("pctChange(100, 125)", scope)), "25");
  assert.equal(s(evalExpression("percentAmount(net, 18)", scope)), "180");
  assert.equal(s(evalExpression("mulMoney(1.1, 1.1)", scope)), "1.21");
  assert.equal(evalExpression("divMoney(1, 0)", scope), null);
  assert.equal(evalExpression("money(null)", scope), null);
  // Decimal results still interoperate with the Number operators and comparisons.
  assert.equal(evalExpression("addMoney(a, b) > 0.25", scope), true);
  assert.equal(evalExpression("vatAmount(net, rate) + 1", scope), 201);
});
