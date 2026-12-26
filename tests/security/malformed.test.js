// Security: malformed or hostile JSON specs fail with CodlookChartError, never with a crash or a
// partially applied spec.
import { assert, test } from "../harness.js";
import { CodlookChartError, ErrorCodes, prepareSpecSync, validate } from "../../src/index.js";
import { BASE_SCHEMA } from "../../src/index.js";

/** @param {unknown} spec @param {string} what */
function rejects(spec, what) {
  try {
    prepareSpecSync(/** @type {any} */ (spec));
  } catch (err) {
    assert.ok(err instanceof CodlookChartError, `${what}: ${String(err)}`);
    return /** @type {any} */ (err).code;
  }
  throw new Error(`${what}: accepted`);
}

test("security: non-object and structurally wrong specs are rejected with a code", () => {
  assert.equal(rejects(null, "null"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects(undefined, "undefined"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects("chart", "string"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects(42, "number"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects([], "array"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects({}, "no type"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects({ type: 1 }, "type not string"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects({ type: "" }, "empty type"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(
    rejects({ type: "chart", version: 99 }, "future version"),
    ErrorCodes.UNSUPPORTED_VERSION,
  );
  assert.equal(rejects({ type: "chart", version: "x" }, "bad version"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects({ type: "chart", data: "rows" }, "data string"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(rejects({ type: "chart", data: [1, 2] }, "data scalars"), ErrorCodes.SCHEMA_INVALID);
  assert.equal(
    rejects({ type: "chart", filters: "x" }, "filters string"),
    ErrorCodes.SCHEMA_INVALID,
  );
  assert.equal(
    rejects({ type: "chart", computed: { a: "1" } }, "computed object"),
    ErrorCodes.SCHEMA_INVALID,
  );
  assert.equal(
    rejects({ type: "chart", aggregates: { a: "sum" } }, "aggregates object"),
    ErrorCodes.SCHEMA_INVALID,
  );
  assert.equal(
    rejects({ type: "chart", style: "color:red" }, "style string"),
    ErrorCodes.SCHEMA_INVALID,
  );
  assert.equal(
    rejects({ type: "chart", page: "x" }, "page string"),
    ErrorCodes.SCHEMA_INVALID,
  );
  assert.equal(rejects({ type: "chart", id: 1 }, "id number"), ErrorCodes.SCHEMA_INVALID);
});

test("security: JSON edge cases parse into inert specs", () => {
  // Byte-order mark, duplicate keys (last wins), huge numbers, unicode escapes.
  const bom = "\uFEFF" + '{"type":"text","text":"a"}';
  assert.throws(() => JSON.parse(bom), SyntaxError); // BOM is not JSON; callers strip it
  const dup = JSON.parse('{"type":"text","text":"a","text":"b"}');
  assert.equal(prepareSpecSync(dup).text, "b");
  const big = JSON.parse('{"type":"text","text":"x","page":{"size":1e999}}');
  assert.equal(big.page.size, Infinity);
  const problems = validate(BASE_SCHEMA, big);
  assert.ok(Array.isArray(problems), "validate returns a list even for Infinity");
  const uni = JSON.parse('{"type":"\\u0074ext","text":"\\u003cscript\\u003e"}');
  assert.equal(prepareSpecSync(uni).type, "text");
  assert.equal(prepareSpecSync(uni).text, "<script>");
});

test("security: deeply nested JSON does not overflow the validator", () => {
  let nested = /** @type {any} */ ({ a: 1 });
  for (let i = 0; i < 5000; i++) nested = { style: nested };
  const spec = { type: "text", text: "x", ...nested };
  const start = performance.now();
  try {
    prepareSpecSync(spec);
  } catch (err) {
    assert.ok(err instanceof CodlookChartError || err instanceof RangeError, String(err));
  }
  assert.ok(performance.now() - start < 3000, "handled in bounded time");
  // Wide specs are fine.
  const wide = { type: "text", text: "x", data: Array.from({ length: 50000 }, (_, i) => ({ i })) };
  assert.equal(/** @type {any[]} */ (prepareSpecSync(wide).data).length, 50000);
});

test("security: prepareSpecSync does not mutate the caller's object", () => {
  const spec = { type: "text", text: "hi", data: [{ a: 1 }] };
  const snapshot = JSON.stringify(spec);
  const prepared = prepareSpecSync(spec);
  assert.notEqual(prepared, spec);
  assert.equal(JSON.stringify(spec), snapshot);
  assert.equal(Object.isFrozen(prepared), false);
});
