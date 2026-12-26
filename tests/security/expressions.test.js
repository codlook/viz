// Security: the expression language must not reach JavaScript semantics. Every payload here is
// either rejected at parse time (EXPRESSION_SYNTAX / UNKNOWN_FUNCTION) or evaluates to an inert
// value; none may touch globals, prototypes or constructors.
import { assert, test } from "../harness.js";
import { CodlookChartError, compile, ErrorCodes, evalExpression, parse } from "../../src/index.js";

/** @param {() => unknown} fn @param {string} what */
function rejected(fn, what) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof CodlookChartError, `${what}: CodlookChartError, got ${String(err)}`);
    assert.ok(
      [ErrorCodes.EXPRESSION_SYNTAX, ErrorCodes.UNKNOWN_FUNCTION, ErrorCodes.EXPRESSION_RUNTIME]
        .includes(/** @type {any} */ (err).code),
      `${what}: code ${/** @type {any} */ (err).code}`,
    );
    return;
  }
  throw new Error(`${what}: should have been rejected`);
}

const SYNTAX_PAYLOADS = [
  "this.constructor",
  "new Function('return 1')()",
  "function(){}",
  "class A {}",
  "import('x')",
  "eval('1')",
  "arguments",
  "a = 1",
  "a += 1",
  "x => x",
  "a; b",
  "`${1}`",
  "a++",
  "typeof a",
  "delete a.b",
  "void 0",
  "a instanceof b",
  "await a",
  "yield a",
  "/re/.test('x')",
  "a?.b",
  "{ __proto__: 1 }.x",
  "globalThis",
  "window.alert(1)",
  "constructor.constructor('return 1')()",
  "''.constructor.constructor('alert(1)')()",
  "toString.constructor",
  "fetch('/x')",
  "alert(1)",
  "setTimeout(1)",
];

test("security: JavaScript constructs are parse errors or unknown functions", () => {
  for (const src of SYNTAX_PAYLOADS) {
    const inert = (() => {
      try {
        return evalExpression(src, { a: 1, b: 2 });
      } catch (err) {
        return err;
      }
    })();
    if (inert instanceof Error) {
      rejected(() => {
        throw inert;
      }, src);
    } else {
      // Parsed as plain identifiers/members: must resolve to null, never to a real global.
      assert.ok(
        inert === null || typeof inert === "number" || typeof inert === "boolean" ||
          typeof inert === "string",
        `${src} → ${typeof inert}`,
      );
      assert.ok(typeof inert !== "function", `${src} yielded a function`);
    }
  }
});

test("security: identifiers never read the prototype chain or globals", () => {
  const scope = { row: { a: 1 }, list: [1, 2], text: "abc" };
  assert.equal(evalExpression("constructor", scope), null);
  assert.equal(evalExpression("row.constructor", scope), null);
  assert.equal(evalExpression("row.__proto__", scope), null);
  assert.equal(evalExpression("row['__proto__']", scope), null);
  assert.equal(evalExpression("row['constructor']", scope), null);
  assert.equal(evalExpression("row.hasOwnProperty", scope), null);
  assert.equal(evalExpression("row.toString", scope), null);
  assert.equal(evalExpression("list.map", scope), null);
  assert.equal(evalExpression("list.constructor", scope), null);
  assert.equal(evalExpression("text.constructor", scope), null);
  assert.equal(evalExpression("text.length", scope), 3);
  assert.equal(evalExpression("list.length", scope), 2);
  assert.equal(evalExpression("globalThis", scope), null);
  assert.equal(evalExpression("Deno", scope), null);
  assert.equal(evalExpression("document", scope), null);
  assert.equal(evalExpression("Math", scope), null);
  assert.equal(evalExpression("JSON", scope), null);
  assert.equal(evalExpression("undefined", scope), null);
  assert.equal(evalExpression("NaN", scope), null);
});

test("security: object literals cannot create polluted keys", () => {
  const out = /** @type {Record<string, unknown>} */ (evalExpression(
    "{ __proto__: { polluted: 1 }, constructor: 2, prototype: 3, ok: 4 }",
    {},
  ));
  assert.deepEqual(Object.keys(out), ["ok"]);
  assert.equal(/** @type {any} */ ({}).polluted, undefined);
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
});

test("security: hostile sizes do not crash the process", () => {
  // Deep nesting: must fail fast with a CodlookChartError (or finish), never hang.
  const deep = "(".repeat(20000) + "1" + ")".repeat(20000);
  const start = performance.now();
  try {
    evalExpression(deep);
  } catch (err) {
    assert.ok(
      err instanceof CodlookChartError || err instanceof RangeError,
      `deep nesting error type ${String(err)}`,
    );
  }
  assert.ok(performance.now() - start < 2000, "deep nesting handled quickly");
  // Long flat chains are capped too (they nest the AST one level per operator).
  const flat = Array.from({ length: 150 }, (_, i) => String(i)).join(" + ");
  assert.equal(evalExpression(flat), (149 * 150) / 2);
  rejected(
    () => evalExpression(Array.from({ length: 5000 }, (_, i) => String(i)).join(" + ")),
    "5000-term chain",
  );
  // Long strings.
  const long = `'${"a".repeat(100000)}'`;
  assert.equal(/** @type {string} */ (evalExpression(long)).length, 100000);
  // Unterminated / broken input.
  rejected(() => parse("'abc"), "unterminated string");
  rejected(() => parse("1 +"), "dangling operator");
  rejected(() => parse("foo("), "dangling call");
  rejected(() => parse("1 2"), "two literals");
  rejected(() => parse("#"), "unknown char");
  rejected(() => compile("")(), "empty expression");
});

test("security: division by zero and bad numbers are values, not exceptions escaping sandbox", () => {
  assert.equal(evalExpression("1 / 0"), null);
  assert.equal(evalExpression("1 % 0"), null);
  assert.equal(evalExpression("a / b", { a: 5, b: 0 }), null);
  assert.ok(Number.isNaN(evalExpression("0 / 0")) || evalExpression("0 / 0") === null);
  rejected(() => evalExpression("'abc' * 2"), "string arithmetic");
  rejected(() => evalExpression("nope(1)"), "unknown function");
});
