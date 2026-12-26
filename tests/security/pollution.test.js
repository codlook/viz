// Security: prototype pollution through specs, data rows, filters and expression scopes.
import { assert, test } from "../harness.js";
import {
  aggregate,
  CodlookChartError,
  compute,
  ErrorCodes,
  evalExpression,
  filter,
  group,
  prepareSpecSync,
  runPipeline,
  safeGet,
  sort,
} from "../../src/index.js";

/** @returns {boolean} */
const polluted = () =>
  /** @type {any} */ ({}).polluted !== undefined || /** @type {any} */
    ([]).polluted !== undefined ||
    /** @type {any} */ (Object.prototype).polluted !== undefined;

/** JSON.parse creates an own "__proto__" property (no prototype write) – the classic vector. */
const PAYLOADS = [
  '{"type":"text","__proto__":{"polluted":1}}',
  '{"type":"text","constructor":{"prototype":{"polluted":1}}}',
  '{"type":"text","style":{"__proto__":{"polluted":1}}}',
  '{"type":"text","data":[{"__proto__":{"polluted":1}}]}',
  '{"type":"table","columns":[{"field":"__proto__","header":"x"}]}',
  '{"type":"table","computed":[{"field":"__proto__","expr":"1"}]}',
  '{"type":"table","aggregates":[{"field":"a","fn":"sum","as":"__proto__"}]}',
  '{"type":"table","filters":[{"field":"__proto__","op":"eq","value":1}]}',
  '{"type":"table","sort":[{"field":"__proto__"}]}',
  '{"type":"table","groupBy":"__proto__"}',
  '{"type":"text","datasource":{"type":"rest","url":"/x","mapping":{"fields":{"__proto__":"a"}}}}',
  '{"type":"dashboard","widgets":[{"id":"a","x":0,"y":0,"w":1,"h":1,"component":{"type":"text","__proto__":{"polluted":1}}}]}',
];

test("security: prepareSpecSync rejects forbidden keys at any depth and nothing leaks", () => {
  for (const json of PAYLOADS) {
    const spec = JSON.parse(json);
    let threw = false;
    try {
      prepareSpecSync(spec);
    } catch (err) {
      threw = true;
      assert.ok(err instanceof CodlookChartError, json);
      assert.ok(
        [ErrorCodes.UNSAFE_KEY, ErrorCodes.SCHEMA_INVALID].includes(/** @type {any} */ (err).code),
        `${json}: ${/** @type {any} */ (err).code}`,
      );
    }
    assert.equal(polluted(), false, `pollution after ${json}`);
    // Specs whose forbidden key is a *value* (field names) may validate but must stay inert:
    if (!threw) {
      const rows = [{ a: 1 }, { a: 2 }];
      try {
        runPipeline(rows, /** @type {any} */ (spec));
      } catch (err) {
        assert.ok(err instanceof Error, json);
      }
      assert.equal(polluted(), false, `pipeline pollution after ${json}`);
    }
  }
});

test("security: data pipeline never writes or reads through __proto__ field names", () => {
  const rows = JSON.parse('[{"a":1,"__proto__":{"polluted":1}},{"a":2}]');
  assert.equal(safeGet(rows[0], "__proto__"), undefined);
  assert.equal(safeGet(rows[0], "constructor"), undefined);
  assert.throws(() => compute(rows, [{ field: "__proto__", expr: "1" }]), /Unsafe computed/);
  assert.throws(() => compute(rows, [{ field: "constructor", expr: "1" }]), /Unsafe computed/);
  const f = filter(rows, { field: "__proto__", op: "notNull" });
  assert.equal(f.length, 0, "forbidden field reads as undefined");
  const s = sort(rows, { field: "__proto__" });
  assert.equal(s.length, 2);
  const g = group(rows, "__proto__", [{ fn: "count", as: "n" }]);
  assert.equal(g.length, 1);
  assert.equal(g[0].key, null);
  assert.throws(
    () => aggregate(rows, [{ field: "a", fn: "sum", as: "__proto__" }]),
    /Unsafe aggregate/,
  );
  assert.throws(() => aggregate(rows, [{ fn: "count", as: "constructor" }]), /Unsafe aggregate/);
  const agg = aggregate(rows, [{ field: "a", fn: "sum", as: "toplam" }]);
  assert.equal(Object.getPrototypeOf(agg), Object.prototype, "aggregate output prototype intact");
  assert.equal(polluted(), false);
});

test("security: expression scope cannot be used to pollute", () => {
  const scope = JSON.parse('{"__proto__":{"polluted":1},"a":1}');
  assert.equal(evalExpression("a", scope), 1);
  assert.equal(evalExpression("polluted", scope), null, "own __proto__ key is not a layer");
  assert.equal(evalExpression("__proto__", scope), null);
  assert.equal(polluted(), false);
});

test("security: setFilters / params keys are validated by the pipeline scope", () => {
  // Filters state is spread into expression scopes; forbidden keys are ignored, not written.
  const scope = { filters: JSON.parse('{"__proto__":{"polluted":1},"region":"Ege"}') };
  assert.equal(evalExpression("filters.region", scope), "Ege");
  assert.equal(evalExpression("filters.__proto__", scope), null);
  assert.equal(polluted(), false);
});
