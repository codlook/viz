import { assert, test } from "../harness.js";
import {
  assertNoPollution,
  cloneJson,
  getPath,
  isSafeKey,
  safeGet,
  splitPath,
} from "../../src/core/safe.js";
import { CodlookChartError } from "../../src/core/errors.js";

test("isSafeKey rejects prototype keys", () => {
  assert.equal(isSafeKey("__proto__"), false);
  assert.equal(isSafeKey("constructor"), false);
  assert.equal(isSafeKey("prototype"), false);
  assert.equal(isSafeKey("total"), true);
});

test("assertNoPollution throws with path", () => {
  const err = assert.throws(
    () => assertNoPollution(JSON.parse('{"a":{"__proto__":{"x":1}}}')),
    CodlookChartError,
  );
  assert.equal(/** @type {CodlookChartError} */ (err).code, "UNSAFE_KEY");
  assert.equal(/** @type {CodlookChartError} */ (err).path, "$.a.__proto__");
  assertNoPollution({ a: [{ b: 1 }], c: "constructor" }); // values are fine, only keys matter
});

test("safeGet never reads the prototype chain", () => {
  assert.equal(safeGet({}, "toString"), undefined);
  assert.equal(safeGet({ a: 1 }, "a"), 1);
  assert.equal(safeGet([1, 2, 3], 1), 2);
  assert.equal(safeGet([1, 2, 3], "length"), 3);
  assert.equal(safeGet("abc", "length"), 3);
  assert.equal(safeGet(null, "a"), undefined);
  assert.equal(safeGet({ a: 1 }, "__proto__"), undefined);
});

test("getPath resolves dotted and indexed paths", () => {
  const obj = { data: { items: [{ total: 10 }, { total: 20 }], count: 2 } };
  assert.equal(getPath(obj, "data.items[1].total"), 20);
  assert.equal(getPath(obj, "data.count"), 2);
  assert.equal(getPath(obj, "data.missing.deep"), undefined);
  assert.equal(getPath(obj, ""), obj);
  assert.deepEqual(splitPath("a.b[0].c"), ["a", "b", 0, "c"]);
});

test("cloneJson deep clones and drops unsafe keys", () => {
  const src = { a: [1, { b: new Date(0) }], c: "x" };
  const copy = cloneJson(src);
  assert.deepEqual(copy, src);
  assert.notEqual(copy.a, src.a);
  assert.ok(/** @type {{ b: Date }} */ (copy.a[1]).b instanceof Date);
});

test("decimal-like value objects pass the pollution scan and survive cloneJson by reference", () => {
  const money = {
    d: [1],
    e: 0,
    s: 1,
    constructor: Object,
    toFixed: () => "1.00",
    toNumber: () => 1,
  };
  assertNoPollution({ rows: [{ amount: money }] });
  assert.throws(() => assertNoPollution({ rows: [{ constructor: {} }] }), "UNSAFE_KEY");
  const cloned = cloneJson({ amount: money, nested: { v: money } });
  assert.ok(cloned.amount === money);
  assert.ok(cloned.nested.v === money);
});
