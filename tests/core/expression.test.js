import { assert, test } from "../harness.js";
import {
  compile,
  evalExpression,
  interpolate,
  interpolateDeep,
  listFunctions,
  parse,
  registerFunction,
  tokenize,
} from "../../src/core/expression/index.js";
import { CodlookChartError } from "../../src/core/errors.js";

test("tokenize handles numbers, strings, identifiers, operators", () => {
  const types = tokenize('a.b >= 1.5e2 && "x\\"y" != null ?? [1]').map((t) => t.type);
  assert.deepEqual(types, [
    "identifier",
    "punct",
    "identifier",
    "operator",
    "number",
    "operator",
    "string",
    "operator",
    "identifier",
    "operator",
    "punct",
    "number",
    "punct",
    "eof",
  ]);
  assert.throws(() => tokenize("'open"), "Unterminated string");
  assert.throws(() => tokenize("a # b"), "Unexpected character");
});

test("parse respects precedence and produces AST", () => {
  const ast = parse("1 + 2 * 3");
  assert.equal(ast.type, "Binary");
  assert.equal(/** @type {any} */ (ast).right.type, "Binary");
  assert.equal(evalExpression("1 + 2 * 3"), 7);
  assert.equal(evalExpression("(1 + 2) * 3"), 9);
  assert.equal(evalExpression("2 * -3"), -6);
  assert.equal(evalExpression("1 < 2 && 2 < 3 || false"), true);
  assert.equal(evalExpression("null ?? 'd'"), "d");
  assert.equal(evalExpression("true ? 1 : 2"), 1);
  assert.equal(evalExpression("false ? 1 : true ? 2 : 3"), 2);
  assert.equal(evalExpression("not false and true or false"), true);
});

test("parse rejects unsafe constructs", () => {
  assert.throws(() => parse("this.x"), CodlookChartError);
  assert.throws(() => parse("new Foo()"), "Reserved");
  assert.throws(() => parse("a = 1"), "Unexpected");
  assert.throws(() => parse("a +"), "Unexpected end");
  assert.throws(() => parse("f(1,"), CodlookChartError);
});

test("evaluate reads scope with safe member access", () => {
  const scope = { row: { total: 100, customer: { name: "Acme" } }, items: [1, 2, 3], s: "abc" };
  assert.equal(evalExpression("row.total * 1.18", scope), 118);
  assert.equal(evalExpression("row.customer.name", scope), "Acme");
  assert.equal(evalExpression("row.missing.deep", scope), null);
  assert.equal(evalExpression("items[1]", scope), 2);
  assert.equal(evalExpression("items.length", scope), 3);
  assert.equal(evalExpression("s.length", scope), 3);
  assert.equal(evalExpression("row.constructor", scope), null);
  assert.equal(evalExpression("row.__proto__", scope), null);
  assert.equal(evalExpression("toString", scope), null);
  assert.equal(evalExpression("row['total']", scope), 100);
});

test("evaluate arithmetic edge cases", () => {
  assert.equal(evalExpression("10 / 0"), null);
  assert.equal(evalExpression("10 % 0"), null);
  assert.equal(evalExpression("'a' + 1"), "a1");
  assert.equal(evalExpression("null + 1"), 1);
  assert.equal(evalExpression("1 == '1'"), true);
  assert.equal(evalExpression("null == undefinedVar"), true);
  assert.throws(() => evalExpression("'abc' * 2"), "Cannot convert");
  assert.equal(evalExpression("[1, 2, 3][2]"), 3);
  assert.deepEqual(evalExpression("{ a: 1, 'b': 2 }"), { a: 1, b: 2 });
  assert.deepEqual(evalExpression("{ __proto__: 1, a: 2 }"), { a: 2 });
});

test("builtin functions", () => {
  const rows = [{ v: 10, d: "2026-01-10" }, { v: 20, d: "2026-01-20" }, { v: null, d: null }];
  assert.equal(evalExpression("sum(rows, 'v')", { rows }), 30);
  assert.equal(evalExpression("avg(rows, 'v')", { rows }), 15);
  assert.equal(evalExpression("count(rows)", { rows }), 3);
  assert.equal(evalExpression("count(rows, 'v')", { rows }), 2);
  assert.equal(evalExpression("countDistinct(rows, 'v')", { rows }), 3);
  assert.equal(evalExpression("maxOf(rows, 'v')", { rows }), 20);
  assert.equal(evalExpression("round(2.345, 2)"), 2.35);
  assert.equal(evalExpression("round(1.005, 2)"), 1.01);
  assert.equal(evalExpression("pct(25, 200)"), 12.5);
  assert.equal(evalExpression("pct(1, 0)"), null);
  assert.equal(evalExpression("coalesce(null, '', 'x')"), "");
  assert.equal(evalExpression("if(1 > 2, 'a', 'b')"), "b");
  assert.equal(evalExpression("upper('istanbul')"), "İSTANBUL");
  assert.equal(evalExpression("lower('ISTANBUL')"), "ıstanbul");
  assert.equal(evalExpression("concat('a', 1, null)"), "a1");
  assert.equal(evalExpression("contains('Ağaç', 'ğa')"), true);
  assert.equal(evalExpression("format(1234.5, 'number:2')"), "1.234,50");
  assert.equal(evalExpression("formatDate('2026-03-07')"), "07.03.2026");
  assert.equal(evalExpression("daysBetween('2026-01-01', '2026-01-31')"), 30);
  assert.equal(evalExpression("year('2026-05-01')"), 2026);
  assert.equal(evalExpression("month('2026-05-01')"), 5);
  assert.equal(evalExpression("formatDate(addDays('2026-01-30', 3))"), "02.02.2026");
  assert.equal(evalExpression("formatDate(endOfMonth('2026-02-10'))"), "28.02.2026");
  assert.equal(evalExpression("in(2, [1, 2])"), true);
  assert.equal(evalExpression("join(pluck(rows, 'v'), '|')", { rows }), "10|20|");
  assert.equal(evalExpression("len(filterBy(rows, 'v', 10))", { rows }), 1);
  assert.equal(evalExpression("min(3, 1, 2)"), 1);
  assert.equal(evalExpression("max([3, 1, 2])"), 3);
  assert.equal(evalExpression("isEmpty([])"), true);
  assert.throws(() => evalExpression("nope(1)"), "UNKNOWN_FUNCTION");
  assert.ok(listFunctions().includes("sum"));
});

test("registerFunction adds custom functions", () => {
  registerFunction("double", (x) => Number(x) * 2);
  assert.equal(evalExpression("double(21)"), 42);
});

test("compile caches and interpolate preserves types", () => {
  const fn = compile("a + b");
  assert.equal(fn({ a: 1, b: 2 }), 3);
  assert.equal(fn({ a: "x", b: "y" }), "xy");
  assert.equal(interpolate("{{ total }}", { total: 5 }), 5);
  assert.equal(
    String(interpolate("Toplam: {{ format(total, 'currency') }}", { total: 5 })).replace(
      /\u00a0/g,
      " ",
    ),
    "Toplam: ₺5,00",
  );
  assert.equal(interpolate("no template", {}), "no template");
  assert.equal(interpolate("{{ missing }}", {}), null);
  assert.equal(interpolate("a {{ missing }} b", {}), "a  b");
  assert.deepEqual(
    interpolateDeep({ url: "/api?from={{ filters.start }}", params: { n: "{{ n }}" }, keep: 1 }, {
      filters: { start: "2026" },
      n: 3,
    }),
    { url: "/api?from=2026", params: { n: 3 }, keep: 1 },
  );
});
