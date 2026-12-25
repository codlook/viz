import { assert, test } from "../harness.js";
import {
  formatDatePattern,
  formatValue,
  normalizeFormat,
  parseNumber,
  signClass,
  toDate,
} from "../../src/core/format.js";

/** @param {string} s */
const nbsp = (s) => s.replace(/\u00a0|\u202f/g, " ");

test("normalizeFormat shorthands", () => {
  assert.deepEqual(normalizeFormat("currency"), { type: "currency" });
  assert.deepEqual(normalizeFormat("currency:USD"), { type: "currency", currency: "USD" });
  assert.deepEqual(normalizeFormat("number:3"), { type: "number", precision: 3 });
  assert.deepEqual(normalizeFormat("date:dd.MM.yyyy"), { type: "date", pattern: "dd.MM.yyyy" });
  assert.deepEqual(normalizeFormat(null), { type: "text" });
});

test("formatValue numbers in tr-TR", () => {
  assert.equal(formatValue(1234567.891, { type: "number", precision: 2 }), "1.234.567,89");
  assert.equal(formatValue(1234.5, "integer"), "1.235");
  assert.equal(formatValue(0.256, { type: "percent", precision: 1 }), "%25,6");
  assert.equal(formatValue("1234.50", { type: "number", precision: 2 }), "1.234,50");
  assert.equal(formatValue(null, { type: "number", nullText: "-" }), "-");
  assert.equal(formatValue(NaN, "number"), "");
});

test("formatValue compact notation for axis-sized labels", () => {
  /** @param {string} s */
  const plain = (s) => s.replace(/[\u202f\u00a0]/g, " ");
  const tr = { locale: "tr-TR" };
  assert.equal(plain(formatValue(2500000, { type: "number", notation: "compact" }, tr)), "2,5 Mn");
  assert.equal(
    plain(formatValue(600000, { type: "currency", currency: "TRY", notation: "compact" }, tr)),
    "₺600 B",
  );
  assert.equal(plain(formatValue(950, { type: "number", notation: "compact" }, tr)), "950");
  const en = { locale: "en-US" };
  assert.equal(formatValue(1234567, { type: "number", notation: "compact" }, en), "1.2M");
  assert.equal(
    formatValue(1234567, { type: "number", notation: "compact", precision: 2 }, en),
    "1.23M",
  );
});

test("formatValue currency and accounting negatives", () => {
  assert.equal(nbsp(formatValue(-1500, { type: "currency", currency: "TRY" })), "-₺1.500,00");
  assert.equal(
    nbsp(formatValue(-1500, { type: "currency", currency: "TRY", negative: "parentheses" })),
    "(₺1.500,00)",
  );
  assert.equal(
    nbsp(formatValue(99.9, { type: "currency", currency: "EUR", locale: "de-DE" })),
    "99,90 €",
  );
  assert.equal(
    formatValue(-12.5, { type: "number", precision: 1, negative: "parentheses" }),
    "(12,5)",
  );
  assert.equal(formatValue(12.5, { type: "number", precision: 1, sign: "always" }), "+12,5");
});

test("formatValue keeps exact decimal strings and decimal-like objects", () => {
  const big = "12345678901234567890.12";
  assert.equal(
    formatValue(big, { type: "number", precision: 2, useGrouping: false }),
    "12345678901234567890,12",
  );
  const decimalLike = { toFixed: () => "10.005", toNumber: () => 10.005 };
  assert.equal(formatValue(decimalLike, { type: "number", precision: 3 }), "10,005");
  assert.equal(formatValue(decimalLike), "10.005");
});

test("formatValue dates and patterns", () => {
  const d = new Date(2026, 0, 5, 9, 7, 3);
  assert.equal(formatValue(d, { type: "date", pattern: "dd.MM.yyyy" }), "05.01.2026");
  assert.equal(formatValue("2026-01-05", "date"), "05.01.2026");
  assert.equal(formatValue("05.01.2026", { type: "date", pattern: "yyyy-MM-dd" }), "2026-01-05");
  assert.equal(formatDatePattern(d, "d/M/yy HH:mm:ss"), "5/1/26 09:07:03");
  assert.equal(formatValue("not a date", "date"), "");
  assert.equal(toDate("2026-01-05")?.getDate(), 5);
});

test("formatValue booleans, bytes, prefix/suffix", () => {
  assert.equal(formatValue(true, "boolean"), "Evet");
  assert.equal(formatValue(false, { type: "boolean", falseText: "No" }), "No");
  assert.equal(formatValue(2048, "bytes"), "2 KB");
  assert.equal(formatValue(5, { type: "number", suffix: " adet" }), "5 adet");
});

test("signClass and parseNumber", () => {
  assert.equal(signClass(-1), "lc-negative");
  assert.equal(signClass(0), "lc-zero");
  assert.equal(signClass("12.5"), "lc-positive");
  assert.equal(signClass("-0.00"), "lc-zero");
  assert.equal(signClass(null), "");
  assert.equal(parseNumber("1.234,56"), 1234.56);
  assert.equal(parseNumber("1,234.56"), 1234.56);
  assert.equal(parseNumber("abc"), null);
});
