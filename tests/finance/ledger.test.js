import { assert, test } from "../harness.js";
import {
  aging,
  balance,
  carryForward,
  matchPayments,
  movement,
  overdueDays,
  runningBalance,
} from "../../src/finance/ledger.js";
import {
  convert,
  convertBack,
  convertCross,
  crossRate,
  fxDifference,
  revalue,
} from "../../src/finance/fx.js";
import {
  averageDueDate,
  compoundInterest,
  daysBetween,
  dueDateDifference,
  installments,
  lateCharge,
  simpleInterest,
} from "../../src/finance/interest.js";
import {
  breakEven,
  grossProfit,
  margin,
  markup,
  netProfit,
  priceFromMargin,
  priceFromMarkup,
} from "../../src/finance/profit.js";

/** @param {unknown} d */
const s = (d) => (d === null || d === undefined ? null : String(d));

const rows = [
  { date: "2026-01-05", debit: "1000.10", credit: null },
  { date: "2026-01-20", debit: null, credit: "400.05" },
  { date: "2026-02-03", debit: "250", credit: 0 },
  { date: "2026-02-28", debit: "", credit: "1000" },
];

test("movement, runningBalance and balance", () => {
  assert.equal(s(movement(rows[0])), "1000.1");
  assert.equal(s(movement(rows[1])), "-400.05");
  assert.equal(s(movement({ amount: "-5" })), "-5");
  assert.equal(s(movement({})), "0");
  const rb = runningBalance(rows, { opening: "100" });
  assert.deepEqual(rb.map((r) => s(r.balance)), ["1100.1", "700.05", "950.05", "-49.95"]);
  assert.ok(!("balance" in rows[0])); // input not mutated
  const b = balance(rows);
  assert.equal(s(b.debit), "1250.1");
  assert.equal(s(b.credit), "1400.05");
  assert.equal(s(b.balance), "-149.95");
  assert.equal(b.side, "credit");
  assert.equal(balance([]).side, "zero");
  assert.equal(balance([{ borc: 5 }], { debit: "borc", credit: "alacak" }).side, "debit");
});

test("carryForward computes devir and period rows", () => {
  const cf = carryForward(rows, { from: "2026-02-01", to: "2026-02-15" });
  assert.equal(s(cf.opening), "600.05");
  assert.equal(cf.rows.length, 1);
  assert.equal(cf.after.length, 1);
  assert.equal(s(cf.closing), "850.05");
  assert.throws(() => carryForward([{ debit: 1 }], { from: "2026-01-01" }), /valid "date"/);
  assert.throws(() => carryForward(rows, { from: "nope" }), /needs `from`/);
});

test("matchPayments FIFO/LIFO with partial and surplus", () => {
  const items = [
    { id: "F2", amount: 200, date: "2026-02-01" },
    { id: "F1", amount: 100, date: "2026-01-01" },
    { id: "F3", amount: "50.50", date: "2026-03-01" },
  ];
  const m = matchPayments(items, [{ id: "P1", amount: 250 }, { id: "P2", amount: 120 }]);
  const byId = Object.fromEntries(m.items.map((i) => [i.item.id, i]));
  assert.equal(byId.F1.status, "paid");
  assert.equal(byId.F2.status, "paid");
  assert.equal(s(byId.F2.paid), "200");
  assert.deepEqual(
    byId.F2.allocations.map((
      /** @type {{ paymentId: unknown, amount: unknown }} */ a,
    ) => [a.paymentId, s(a.amount)]),
    [["P1", "150"], [
      "P2",
      "50",
    ]],
  );
  assert.equal(byId.F3.status, "paid");
  assert.equal(s(m.unapplied), "19.5");
  assert.equal(s(m.totalOpen), "0");
  const partial = matchPayments(items, [{ amount: 120 }]);
  const p = Object.fromEntries(partial.items.map((i) => [i.item.id, i]));
  assert.equal(p.F1.status, "paid");
  assert.equal(p.F2.status, "partial");
  assert.equal(s(p.F2.remaining), "180");
  assert.equal(p.F3.status, "open");
  const lifo = matchPayments(items, [{ amount: 60 }], { method: "lifo" });
  const l = Object.fromEntries(lifo.items.map((i) => [i.item.id, i]));
  assert.equal(l.F3.status, "paid");
  assert.equal(s(l.F2.paid), "9.5");
  assert.equal(matchPayments([], [{ amount: 5 }]).unapplied.toString(), "5");
});

test("overdueDays and aging buckets", () => {
  assert.equal(overdueDays("2026-01-01", "2026-01-31"), 30);
  assert.equal(overdueDays("2026-01-31", "2026-01-01"), -30);
  assert.equal(overdueDays(null, "2026-01-01"), null);
  const a = aging(
    [
      { c: "A", amount: 100, dueDate: "2026-07-01" },
      { c: "B", amount: "50.5", dueDate: "2026-06-10" },
      { c: "C", amount: 200, dueDate: "2026-05-01" },
      { c: "D", amount: 10, dueDate: "2025-01-01" },
      { c: "E", amount: 5, dueDate: null },
    ],
    { asOf: "2026-06-30" },
  );
  assert.deepEqual(a.buckets.map((b) => [b.label, s(b.total), b.count]), [
    ["Vadesi gelmemiş", "105", 2],
    ["1-30 gün", "50.5", 1],
    ["31-60 gün", "200", 1],
    ["61-90 gün", "0", 0],
    ["91-120 gün", "0", 0],
    ["121+ gün", "10", 1],
  ]);
  assert.equal(s(a.total), "365.5");
  assert.equal(a.items[2].overdueDays, 60);
  assert.equal(a.items[2].bucket, "31-60 gün");
  const custom = aging([{ amount: 1, dueDate: "2026-01-01" }], {
    asOf: "2026-01-16",
    bounds: [7, 14],
    labels: ["ok", "w1", "w2", "late"],
  });
  assert.equal(custom.items[0].bucket, "late");
});

test("fx conversion, cross rates and kur farkı", () => {
  assert.equal(s(convert("100", "32.4567")), "3245.67");
  assert.equal(s(convert("100", "32.4567", { scale: 4 })), "3245.67");
  assert.equal(s(convert("1", "32.456789")), "32.46");
  assert.equal(convert(null, 32), null);
  assert.equal(s(convertBack("3245.67", "32.4567")), "100");
  assert.equal(s(crossRate("35", "32.5").toFixed(6)), "1.076923");
  assert.equal(s(convertCross(100, "35", "32.5")), "107.69");
  assert.throws(() => convert(1, 0), /positive rate/);
  assert.throws(() => convert(1, null), /positive rate/);
  const gain = fxDifference({ amount: 1000, bookingRate: "30", settlementRate: "32.5" });
  assert.equal(s(gain.difference), "2500");
  assert.equal(gain.effect, "gain");
  const loss = fxDifference({
    amount: 1000,
    bookingRate: "30",
    settlementRate: "32.5",
    side: "payable",
  });
  assert.equal(s(loss.difference), "-2500");
  assert.equal(loss.effect, "loss");
  assert.equal(fxDifference({ amount: 1, bookingRate: 1, settlementRate: 1 }).effect, "none");
  const rv = revalue(
    [{ amount: 100, rate: "30" }, { amount: 100, rate: "31", side: "payable" }],
    "32",
  );
  assert.equal(s(rv.total), "100"); // +200 − 100
  assert.equal(rv.effect, "gain");
});

test("interest, vade farkı, late charge, average due date", () => {
  assert.equal(s(simpleInterest({ principal: 10000, annualRate: 36.5, days: 10 })), "100");
  assert.equal(
    s(simpleInterest({ principal: 10000, annualRate: 36, days: 30, basis: 360 })),
    "300",
  );
  assert.equal(s(simpleInterest({ principal: 10000, annualRate: 36, days: 0 })), "0");
  assert.throws(() => simpleInterest({ principal: 1, annualRate: 1, days: -1 }), /Invalid days/);
  const c = compoundInterest({ principal: 1000, annualRate: 12, years: 1, periodsPerYear: 12 });
  assert.equal(s(c.amount), "1126.83");
  assert.equal(s(c.interest), "126.83");
  assert.equal(s(compoundInterest({ principal: 1000, annualRate: 10, years: 0 }).interest), "0");
  assert.throws(() => compoundInterest({ principal: 1, annualRate: 1, years: 0.5 }), /integer/);
  assert.equal(s(dueDateDifference({ amount: 10000, monthlyRate: 3, days: 45 })), "450");
  assert.equal(s(dueDateDifference({ amount: 10000, monthlyRate: 3, days: -5 })), "0");
  assert.equal(s(dueDateDifference({ amount: 10000, annualRate: 36.5, days: 10 })), "100");
  assert.equal(daysBetween("2026-01-01", "2026-03-01"), 59);
  const late = lateCharge({
    amount: 1000,
    dueDate: "2026-01-01",
    paidDate: "2026-01-31",
    monthlyRate: 3,
  });
  assert.equal(late.days, 30);
  assert.equal(s(late.charge), "30");
  assert.equal(
    s(
      lateCharge({ amount: 1000, dueDate: "2026-01-31", paidDate: "2026-01-01", monthlyRate: 3 })
        .charge,
    ),
    "0",
  );
  const avg = averageDueDate([
    { amount: 100, dueDate: "2026-01-01" },
    { amount: 300, dueDate: "2026-01-21" },
  ]);
  assert.equal(avg?.days, 15);
  assert.equal(avg?.date.toISOString().slice(0, 10), "2026-01-16");
  assert.equal(averageDueDate([]), null);
  assert.equal(averageDueDate([{ amount: 0, dueDate: "2026-01-01" }]), null);
});

test("installments sum exactly to principal + interest", () => {
  const plan = installments({ amount: 10000, count: 3, monthlyRate: 2 });
  assert.equal(plan.installments.length, 3);
  assert.deepEqual(plan.installments.map((i) => s(i.payment)), ["3467.55", "3467.55", "3467.54"]);
  assert.equal(s(plan.installments[2].remaining), "0");
  assert.equal(s(plan.total), "10402.64");
  assert.equal(s(plan.interest), "402.64");
  const zero = installments({ amount: 100, count: 3 });
  assert.deepEqual(zero.installments.map((i) => s(i.payment)), ["33.33", "33.33", "33.34"]);
  assert.equal(s(zero.total), "100");
  assert.throws(() => installments({ amount: 100, count: 0 }), /Invalid installment count/);
});

test("profit helpers", () => {
  const gp = grossProfit(1000, 600);
  assert.equal(s(gp.grossProfit), "400");
  assert.equal(s(gp.margin), "40");
  assert.equal(grossProfit(0, 10).margin, null);
  const np = netProfit({
    revenue: 1000,
    cogs: 600,
    expenses: [100, "50.5"],
    otherIncome: 10,
    tax: 25,
  });
  assert.equal(s(np.operatingProfit), "249.5");
  assert.equal(s(np.netProfit), "234.5");
  assert.equal(s(np.netMargin), "23.45");
  assert.equal(s(netProfit({ revenue: 100 }).netProfit), "100");
  assert.equal(s(margin(-20, 100)), "-20");
  assert.equal(s(markup(150, 100)), "50");
  assert.equal(markup(150, 0), null);
  assert.equal(s(priceFromMarkup(100, 50)), "150");
  assert.equal(s(priceFromMargin(60, 40)), "100");
  assert.throws(() => priceFromMargin(1, 100), /margin must be < 100/);
  const be = breakEven({ fixedCosts: 10000, unitPrice: 50, unitVariableCost: 30 });
  assert.equal(s(be?.units), "500");
  assert.equal(s(be?.revenue), "25000");
  assert.equal(
    s(breakEven({ fixedCosts: 100, unitPrice: 7, unitVariableCost: 3 })?.unitsRounded),
    "25",
  );
  assert.equal(breakEven({ fixedCosts: 100, unitPrice: 3, unitVariableCost: 3 }), null);
});
