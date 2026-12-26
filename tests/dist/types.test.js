// The published spec types are generated from the same schemas the runtime validates with.
import { assert, test } from "../harness.js";
import { collectSchemas, generateSpecTypes, tsType } from "../../scripts/types-from-schema.js";

test("tsType maps the schema dialect used in this repo", () => {
  assert.equal(tsType({ type: "string" }), "string");
  assert.equal(tsType({ type: ["string", "null"] }), "string | null");
  assert.equal(tsType({ type: "integer", minimum: 1 }), "number");
  assert.equal(tsType({ enum: ["a", "b"] }), '"a" | "b"');
  assert.equal(tsType({ const: "pivot" }), '"pivot"');
  assert.equal(tsType({ type: "array", items: { type: "number" } }), "Array<number>");
  assert.equal(tsType({ type: "object" }), "Record<string, unknown>");
  assert.equal(tsType({ type: ["string", "object"] }), "string | Record<string, unknown>");
  assert.equal(tsType({ oneOf: [{ type: "string" }, { type: "boolean" }] }), "string | boolean");
  const obj = tsType({
    type: "object",
    required: ["field"],
    properties: { field: { type: "string" }, fn: { type: "string", description: "Aggregator" } },
  });
  assert.match(obj, /field: string;/);
  assert.match(obj, /\/\*\* Aggregator \*\/\n\s+fn\?: string;/);
  assert.match(obj, /\[key: string\]: unknown;/);
});

test("generated spec types cover every component and data source", async () => {
  if (typeof Deno === "undefined") return;
  const input = await collectSchemas();
  const text = generateSpecTypes(input);
  for (const type of Object.keys(input.components)) {
    const name = type[0].toUpperCase() + type.slice(1) + "Spec";
    assert.match(
      text,
      new RegExp(`export interface ${name} extends BaseSpec \\{\\n  type: "${type}";`),
    );
  }
  assert.match(
    text,
    /export type CodlookVizSpec = (?:\w+Spec \| )*ChartSpec \| ColumnSpec \| DashboardSpec/,
  );
  assert.match(text, /export interface RestDataSourceSpec \{\n {2}type: "rest";/);
  assert.match(
    text,
    /export type DataSourceSpec = FileDataSourceSpec \| GraphqlDataSourceSpec \| OdataDataSourceSpec \| RestDataSourceSpec \| WebsocketDataSourceSpec;/,
  );
  assert.match(
    text,
    /export interface PivotSpec[\s\S]*?\n {2}rows: string \| Array<string \| Record<string, unknown>> \| Record<string, unknown>;/,
  );
  assert.match(text, /values: Array<\{[\s\S]*?fn: string;/);
  assert.ok(!/\bundefined\b/.test(text), "no 'undefined' leaked into types");
  const open = (text.match(/\{/g) ?? []).length, close = (text.match(/\}/g) ?? []).length;
  assert.equal(open, close, "balanced braces");
});
