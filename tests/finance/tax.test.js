import { assert, test } from "../harness.js";
import {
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
} from "../../src/finance/tax.js";

/** @param {unknown} d */
const s = (d) => (d === null ? null : String(d));

test("vat and vatFromGross are inverse and rounded once", () => {
  const v = vat(1000, 20);
  assert.equal(s(v.vat), "200");
  assert.equal(s(v.gross), "1200");
  assert.equal(s(vat("123.45", 10).vat), "12.35"); // 12.345 → halfUp
  assert.equal(s(vat("123.45", 10, { rounding: "halfEven" }).vat), "12.34");
  assert.equal(s(vat(0, 20).gross), "0");
  assert.equal(s(vat(-100, 20).vat), "-20"); // credit note
  const g = vatFromGross(1200, 20);
  assert.equal(s(g.net), "1000");
  assert.equal(s(g.vat), "200");
  const odd = vatFromGross("100", 18);
  assert.equal(s(odd.net), "84.75");
  assert.equal(s(odd.vat), "15.25");
  assert.equal(s(odd.net.plus(odd.vat)), "100");
  assert.throws(() => vat(null, 20), /net is required/);
  assert.throws(() => vat(100, "x"), /Not a numeric value/);
});

test("discount is sequential by default, bounded and never negative", () => {
  const d = discount(100, [10, 5]);
  assert.equal(s(d.discount), "14.5");
  assert.equal(s(d.net), "85.5");
  assert.equal(d.steps.length, 2);
  assert.equal(s(d.steps[1].base), "90");
  const flat = discount(100, [10, 5], { sequential: false });
  assert.equal(s(flat.net), "85");
  assert.equal(s(discount(100, 100).net), "0");
  assert.equal(s(discount("99.99", 33).net), "66.99"); // 32.9967 → 33.00
  assert.equal(s(discount(0, 10).net), "0");
  assert.throws(() => discount(100, 101), /out of range/);
  assert.throws(() => discount(100, -1), /out of range/);
});

test("withholding parses 7/10, 0.7, 70 and splits VAT", () => {
  assert.equal(s(withholdingFraction("7/10")), "0.7");
  assert.equal(s(withholdingFraction(0.7)), "0.7");
  assert.equal(s(withholdingFraction(70)), "0.7");
  assert.equal(s(withholdingFraction({ numerator: 9, denominator: 10 })), "0.9");
  assert.equal(s(withholdingFraction(1)), "1");
  assert.throws(() => withholdingFraction("1/0"), /denominator is 0/);
  assert.throws(() => withholdingFraction(-0.1), /out of range/);
  const w = withholding(200, "7/10");
  assert.equal(s(w.withheld), "140");
  assert.equal(s(w.payable), "60");
  const odd = withholding("33.33", "5/10");
  assert.equal(s(odd.withheld), "16.67");
  assert.equal(s(odd.payable), "16.66");
});

test("stoppage and grossUp", () => {
  const st = stoppage(10000, 20);
  assert.equal(s(st.stoppage), "2000");
  assert.equal(s(st.net), "8000");
  const g = grossUp(8000, 20);
  assert.equal(s(g.gross), "10000");
  assert.equal(s(g.stoppage), "2000");
  assert.throws(() => grossUp(100, 100), /rate must be < 100/);
});

test("invoiceLine follows e-invoice order: gross → discounts → fixed → VAT → withholding", () => {
  const l = invoiceLine({
    quantity: 3,
    unitPrice: "199.99",
    discounts: [10, 5],
    vatRate: 20,
    withholding: "7/10",
  });
  assert.equal(s(l.gross), "599.97");
  assert.equal(s(l.discount), "87"); // 59.997 → 60.00, then 5 % of 539.97 = 26.9985 → 27.00
  assert.equal(s(l.net), "512.97");
  assert.equal(s(l.vat), "102.59"); // 102.594
  assert.equal(s(l.withheld), "71.81"); // 71.813
  assert.equal(s(l.payableVat), "30.78");
  assert.equal(s(l.total), "615.56");
  assert.equal(s(l.payable), "543.75");
  const incl = invoiceLine({ quantity: 1, unitPrice: 120, vatRate: 20, priceIncludesVat: true });
  assert.equal(s(incl.net), "100");
  assert.equal(s(incl.vat), "20");
  const fixedDisc = invoiceLine({ quantity: 2, unitPrice: 50, discountAmount: 150, vatRate: 10 });
  assert.equal(s(fixedDisc.net), "0"); // capped at net
  assert.equal(s(fixedDisc.discount), "100");
  const noVat = invoiceLine({ quantity: "0.5", unitPrice: "3.333" });
  assert.equal(s(noVat.gross), "1.67");
  assert.equal(s(noVat.vat), "0");
  assert.throws(() => invoiceLine({ quantity: 1, unitPrice: null }), /unitPrice is required/);
  assert.throws(() => invoiceLine({ quantity: 1, unitPrice: 1, vatRate: -1 }), /vatRate/);
});

test("invoiceTotals sums lines and breaks VAT down by rate", () => {
  const t = invoiceTotals([
    { quantity: 1, unitPrice: 100, vatRate: 20 },
    { quantity: 2, unitPrice: 50, vatRate: 10 },
    { quantity: 1, unitPrice: 30, vatRate: 20, withholding: "5/10" },
  ]);
  assert.equal(s(t.net), "230");
  assert.equal(s(t.vat), "36"); // 20 + 10 + 6
  assert.equal(s(t.withheld), "3");
  assert.equal(s(t.payable), "263");
  assert.deepEqual(t.byVatRate.map((b) => [s(b.rate), s(b.net), s(b.vat), s(b.withheld)]), [
    ["10", "100", "10", "0"],
    ["20", "130", "26", "3"],
  ]);
  const shares = distributeDiscount(t.lines, 23);
  assert.deepEqual(shares.map(s), ["10", "10", "3"]);
  const empty = invoiceTotals([]);
  assert.equal(s(empty.total), "0");
  assert.deepEqual(empty.byVatRate, []);
});
