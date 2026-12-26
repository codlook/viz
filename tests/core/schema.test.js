import { assert, test } from "../harness.js";
import { applyDefaults, assertValid, jsonType, validate } from "../../src/core/schema.js";

const schema = {
  type: "object",
  required: ["type", "field"],
  properties: {
    type: { const: "stat" },
    field: { type: "string", minLength: 1 },
    fn: { type: "string", enum: ["sum", "avg", "count"], default: "sum" },
    precision: { type: "integer", minimum: 0, maximum: 6, default: 2 },
    format: { type: ["string", "object"] },
    tags: { type: "array", items: { type: "string" }, uniqueItems: true, maxItems: 3 },
    nested: { type: "object", properties: { x: { type: "number", default: 1 } } },
    ref: { $ref: "#/$defs/color" },
  },
  additionalProperties: false,
  $defs: { color: { type: "string", pattern: "^#[0-9a-f]{6}$" } },
};

test("jsonType distinguishes integer, number, array and null", () => {
  assert.equal(jsonType(1), "integer");
  assert.equal(jsonType(1.5), "number");
  assert.equal(jsonType([]), "array");
  assert.equal(jsonType(null), "null");
  assert.equal(jsonType({}), "object");
});

test("validate passes a correct spec", () => {
  assert.deepEqual(
    validate(schema, {
      type: "stat",
      field: "total",
      fn: "avg",
      precision: 2,
      tags: ["a"],
      ref: "#ff0000",
    }),
    [],
  );
});

test("validate reports every problem with paths", () => {
  const errors = validate(schema, {
    type: "chart",
    field: "",
    fn: "median",
    precision: 2.5,
    tags: ["a", "a", "b", "c"],
    extra: 1,
    ref: "red",
  });
  const keywords = errors.map((e) => `${e.path}:${e.keyword}`).sort();
  assert.deepEqual(keywords, [
    "$.extra:additionalProperties",
    "$.field:minLength",
    "$.fn:enum",
    "$.precision:type",
    "$.ref:pattern",
    "$.tags:maxItems",
    "$.tags:uniqueItems",
    "$.type:const",
  ]);
});

test("validate handles type arrays, oneOf/anyOf/not and nested items", () => {
  assert.deepEqual(validate({ type: ["string", "null"] }, null), []);
  assert.equal(validate({ type: ["string", "null"] }, 5).length, 1);
  assert.deepEqual(validate({ oneOf: [{ type: "string" }, { type: "number" }] }, 5), []);
  assert.equal(validate({ oneOf: [{ type: "number" }, { minimum: 0 }] }, 5)[0].keyword, "oneOf");
  assert.deepEqual(validate({ anyOf: [{ type: "number" }, { minimum: 0 }] }, 5), []);
  assert.equal(validate({ not: { type: "number" } }, 5)[0].keyword, "not");
  const err = validate({ type: "array", items: { type: "object", required: ["a"] } }, [
    { a: 1 },
    {},
  ]);
  assert.equal(err[0].path, "$[1]");
});

test("validate flags forbidden keys", () => {
  const errors = validate({ type: "object" }, JSON.parse('{"__proto__": 1}'));
  assert.equal(errors[0].keyword, "unsafeKey");
});

test("assertValid throws CodlookChartError with details", () => {
  const err = assert.throws(
    () => assertValid(schema, { type: "stat" }, "stat spec"),
    "SCHEMA_INVALID",
  );
  assert.match(err.message, 'Missing required property "field"');
  assert.ok(Array.isArray(/** @type {any} */ (err).details));
});

test("applyDefaults fills nested defaults without mutating input", () => {
  const input = { type: "stat", field: "x", nested: {} };
  const out = applyDefaults(schema, input);
  assert.deepEqual(out, { type: "stat", field: "x", fn: "sum", precision: 2, nested: { x: 1 } });
  assert.deepEqual(input, { type: "stat", field: "x", nested: {} });
  assert.deepEqual(
    applyDefaults({ type: "array", items: { type: "object", properties: { a: { default: 1 } } } }, [
      {},
      { a: 2 },
    ]),
    [{ a: 1 }, { a: 2 }],
  );
});
