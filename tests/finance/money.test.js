import { assert, test } from "../harness.js";
import {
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
} from "../../src/finance/money.js";

/** @param {unknown} d */
const s = (d) => (d === null ? null : String(d));

test("add/subtract are exact and treat null as 0; multiply/divide propagate null", () => {
  assert.equal(s(add(0.1, 0.2)), "0.3");
  assert.equal(s(add("1.10", "2.20", "3.30")), "6.6");
  assert.equal(s(add(null, undefined, "")), "0");
  assert.equal(s(add()), "0");
  assert.equal(s(subtract("10", "0.01")), "9.99");
  assert.equal(s(subtract(null, 5)), "-5");
  assert.equal(s(multiply("1.1", "1.1")), "1.21");
  assert.equal(multiply(null, 5), null);
  assert.equal(multiply(5, undefined), null);
  assert.equal(s(divide(1, 3)?.toFixed(10)), "0.3333333333");
  assert.equal(divide(1, 0), null);
  assert.equal(divide(1, "0.00"), null);
  assert.equal(divide(null, 2), null);
  assert.throws(() => add("x"), /Not a numeric value/);
  // Classic float traps
  assert.equal(s(add("0.07", "0.01")), "0.08");
  assert.equal(s(multiply("19.99", 100)), "1999");
  assert.equal(s(subtract("1.0", "0.9")), "0.1");
});

test("percent helpers", () => {
  assert.equal(s(percent(1000, 18)), "180");
  assert.equal(s(percent("1234.56", "7.5")), "92.592");
  assert.equal(percent(null, 18), null);
  assert.equal(s(percentOf(25, 200)), "12.5");
  assert.equal(percentOf(25, 0), null);
  assert.equal(s(percentChange(100, 125)), "25");
  assert.equal(s(percentChange(-100, -50)), "50");
  assert.equal(percentChange(0, 10), null);
  assert.equal(percentChange(null, 10), null);
});

test("allocate distributes without losing a kuruş", () => {
  const parts = allocate(100, [1, 1, 1]);
  assert.deepEqual(parts.map(s), ["33.34", "33.33", "33.33"]);
  assert.equal(s(add(...parts)), "100");
  const w = allocate("1000.01", [50, 30, 20]);
  assert.deepEqual(w.map(s), ["500.01", "300", "200"]);
  const neg = allocate(-10, [1, 2]);
  assert.deepEqual(neg.map(s), ["-3.33", "-6.67"]);
  assert.equal(s(add(...neg)), "-10");
  assert.deepEqual(allocate(10, [0, 0]).map(s), ["5", "5"]);
  assert.deepEqual(allocate(10, []), []);
  assert.deepEqual(allocate("0.01", [1, 1, 1]).map(s), ["0.01", "0", "0"]);
  assert.deepEqual(allocate(100, [1, 1, 1], { scale: 0 }).map(s), ["34", "33", "33"]);
  assert.throws(() => allocate(10, [1, -1]), /weights must be >= 0/);
  assert.throws(() => allocate(null, [1]), /needs an amount/);
  // Large allocation keeps the exact total.
  const many = allocate("123456.78", Array.from({ length: 97 }, (_, i) => i + 1));
  assert.equal(s(add(...many)), "123456.78");
  assert.deepEqual(split(100, 3).map(s), ["33.34", "33.33", "33.33"]);
  assert.throws(() => split(100, 0), /count must be >= 1/);
});

test("sum/average/weightedAverage distinguish 'no data' from 0", () => {
  assert.equal(sum([]), null);
  assert.equal(sum([null, undefined, ""]), null);
  assert.equal(s(sum([null, "0.1", "0.2"])), "0.3");
  assert.equal(average([]), null);
  assert.equal(s(average([1, 2, null, "4"])?.toFixed(10)), "2.3333333333");
  assert.equal(s(weightedAverage([10, 20], [1, 3])), "17.5");
  assert.equal(s(weightedAverage([10, null, 20], [1, 5, 1])), "15");
  assert.equal(weightedAverage([10], [0]), null);
  assert.throws(() => weightedAverage([1], []), /length mismatch/);
  assert.equal(s(sumBy([{ a: "1.5" }, { a: null }, { a: 2 }], "a")), "3.5");
});

test("roundingDifference reports the sum-of-rounded vs rounded-sum gap", () => {
  const r = roundingDifference(["1.005", "1.005", "1.005"]);
  assert.deepEqual(r.rounded.map(s), ["1.01", "1.01", "1.01"]);
  assert.equal(s(r.total), "3.02"); // 3.015 → 3.02
  assert.equal(s(r.difference), "0.01");
  const even = roundingDifference(["1.005", "1.005"], { rounding: "halfEven" });
  assert.deepEqual(even.rounded.map(s), ["1", "1"]);
  assert.equal(s(even.total), "2.01");
  assert.equal(s(even.difference), "-0.01");
});
