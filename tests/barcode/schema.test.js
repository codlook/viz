import { assert, test } from "../harness.js";
import { validate } from "../../src/core/schema.js";
import { BARCODE_FORMATS, QR_ERROR_CORRECTION, schema } from "../../src/barcode/schema.js";
import definition from "../../src/barcode/index.js";

test("barcode schema accepts the documented examples", () => {
  const examples = [
    { type: "barcode", value: "ABC-123", format: "code128" },
    { type: "barcode", field: "sku", format: "ean13", displayValue: false, height: 60 },
    {
      type: "barcode",
      value: "https://example.com",
      format: "qr",
      errorCorrection: "H",
      width: 4,
      margin: 8,
      background: "#ffffff",
      lineColor: "#0f172a",
      label: "Tara",
    },
    { type: "barcode", value: "{{ params.order }}", format: "itf14", text: "Koli" },
  ];
  for (const ex of examples) {
    assert.deepEqual(validate(schema, ex), [], JSON.stringify(ex));
  }
});

test("barcode schema rejects unknown formats, error levels and out-of-range sizes", () => {
  const bad = validate(schema, { type: "barcode", value: "x", format: "datamatrix" });
  assert.ok(bad.length === 1 && bad[0].path === "$.format", JSON.stringify(bad));
  assert.ok(validate(schema, { type: "barcode", value: "x", errorCorrection: "X" }).length === 1);
  assert.ok(validate(schema, { type: "barcode", value: "x", width: 0 }).length === 1);
  assert.ok(validate(schema, { type: "barcode", value: 123 }).length === 1, "value must be text");
});

test("barcode format enum lists every symbology and the definition is registrable", () => {
  assert.deepEqual(schema.properties.format.enum, BARCODE_FORMATS);
  assert.ok(BARCODE_FORMATS.includes("qr") && BARCODE_FORMATS.includes("ean13"));
  assert.deepEqual(QR_ERROR_CORRECTION, ["L", "M", "Q", "H"]);
  assert.equal(typeof definition.create, "function");
  assert.equal(definition.schema, schema);
  assert.ok(definition.description && definition.description.length > 10);
});
