import { assert, test } from "../harness.js";
import {
  abs,
  compare,
  configure,
  fixed,
  getConfig,
  isDecimal,
  isNegative,
  max,
  min,
  negate,
  normalizeNumeric,
  parseDecimal,
  round,
  roundTo,
  sign,
  toDecimal,
  toNumber,
} from "../../src/finance/decimal.js";

/** @param {unknown} d */
const s = (d) => (d === null ? null : String(d));

test("normalizeNumeric handles Turkish, English, accounting and currency inputs", () => {
  assert.equal(normalizeNumeric("1.234,56"), "1234.56");
  assert.equal(normalizeNumeric("1,234.56"), "1234.56");
  assert.equal(normalizeNumeric("1234.56"), "1234.56");
  assert.equal(normalizeNumeric("1.250"), "1.250");
  assert.equal(normalizeNumeric("1.250,00"), "1250.00");
  assert.equal(normalizeNumeric("(1.234,56)"), "-1234.56");
  assert.equal(normalizeNumeric("-₺1.234,56"), "-1234.56");
  assert.equal(normalizeNumeric("1.234,56 TL"), "1234.56");
  assert.equal(normalizeNumeric("1 234,56"), "1234.56");
  assert.equal(normalizeNumeric("100-"), "-100");
  assert.equal(normalizeNumeric(",5"), "0.5");
  assert.equal(normalizeNumeric("5."), "5");
  assert.equal(normalizeNumeric(""), null);
  assert.equal(normalizeNumeric("abc"), null);
  assert.equal(normalizeNumeric("1.2.3,4"), "123.4");
  assert.equal(normalizeNumeric("12a"), null);
});

test("toDecimal is exact, keeps null, throws on garbage; parseDecimal is lenient", () => {
  assert.equal(s(toDecimal("0.1")?.plus("0.2")), "0.3");
  assert.equal(s(toDecimal(0.1)), "0.1");
  assert.equal(s(toDecimal(123456789012345680000)), "123456789012345680000");
  assert.equal(s(toDecimal(10n ** 20n)), "100000000000000000000");
  assert.equal(s(toDecimal(true)), "1");
  assert.equal(s(toDecimal({ toFixed: () => "12.3400", toNumber: () => 12.34 })), "12.34");
  assert.equal(toDecimal(null), null);
  assert.equal(toDecimal(undefined), null);
  assert.equal(toDecimal(""), null);
  assert.throws(() => toDecimal("abc"), /Not a numeric value/);
  assert.throws(() => toDecimal(NaN), /Not a numeric value/);
  assert.throws(() => toDecimal(Infinity), /INVALID_AMOUNT|Not a numeric/);
  assert.throws(() => toDecimal({}), /Not a numeric value/);
  assert.equal(parseDecimal("abc"), null);
  assert.equal(s(parseDecimal(" 1.234,5 ")), "1234.5");
  assert.ok(isDecimal(toDecimal(1)));
  assert.ok(!isDecimal(1));
});

test("round applies scale and explicit rounding modes", () => {
  assert.equal(s(round("2.345")), "2.35"); // halfUp default, scale 2
  assert.equal(s(round("-2.345")), "-2.35"); // away from zero
  assert.equal(s(round("2.345", { rounding: "halfEven" })), "2.34");
  assert.equal(s(round("2.355", { rounding: "halfEven" })), "2.36");
  assert.equal(s(round("2.345", { rounding: "halfDown" })), "2.34");
  assert.equal(s(round("2.341", { rounding: "up" })), "2.35");
  assert.equal(s(round("2.349", { rounding: "down" })), "2.34");
  assert.equal(s(round("-2.341", { rounding: "ceil" })), "-2.34");
  assert.equal(s(round("-2.341", { rounding: "floor" })), "-2.35");
  assert.equal(s(roundTo("1234.5678", 0)), "1235");
  assert.equal(s(roundTo("1234.5678", 3, "down")), "1234.567");
  assert.equal(round(null), null);
  assert.throws(() => round(1, { rounding: /** @type {any} */ ("nearest") }), /Unknown rounding/);
  assert.equal(fixed("1.5"), "1.50");
  assert.equal(fixed("1.005"), "1.01");
  assert.equal(fixed(null), null);
  assert.equal(toNumber("1.10"), 1.1);
  assert.equal(toNumber(null), null);
});

test("configure changes defaults and validates input", () => {
  const before = getConfig();
  configure({ scale: 4, rounding: "halfEven" });
  assert.equal(s(round("1.00005")), "1"); // halfEven, 4 dp
  assert.equal(s(round("1.00015")), "1.0002");
  assert.equal(s(round("1.00025")), "1.0002");
  configure({ scale: before.scale, rounding: before.rounding });
  assert.equal(s(round("1.005")), "1.01");
  assert.throws(() => configure({ rounding: /** @type {any} */ ("bad") }), /Unknown rounding/);
  assert.throws(() => configure({ scale: -1 }), /Invalid scale/);
  assert.throws(() => configure({ precision: 0 }), /Invalid precision/);
  assert.deepEqual(getConfig(), before);
});

test("compare, sign, abs, negate, min, max treat null consistently", () => {
  assert.equal(compare("1.0", 1), 0);
  assert.equal(compare("0.1", "0.2"), -1);
  assert.equal(compare(null, -5), -1);
  assert.equal(compare(5, null), 1);
  assert.equal(compare(null, null), 0);
  assert.equal(sign("-0.001"), -1);
  assert.equal(sign("0.00"), 0);
  assert.equal(sign(null), null);
  assert.ok(isNegative("-1"));
  assert.ok(!isNegative("0"));
  assert.ok(!isNegative(null));
  assert.equal(s(abs("-3.5")), "3.5");
  assert.equal(s(negate("3.5")), "-3.5");
  assert.equal(negate(null), null);
  assert.equal(s(max(1, null, "3.3", 2)), "3.3");
  assert.equal(s(min(1, null, "-3.3", 2)), "-3.3");
  assert.equal(max(null, undefined), null);
});
