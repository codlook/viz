import { assert, test } from "../harness.js";
import {
  coerceInput,
  describeProperty,
  displayValue,
  fieldsFromSchema,
  formForNode,
  fromFilterRows,
  fromSortRows,
  readField,
  toFilterRows,
  toSortRows,
} from "../../src/designer/forms.js";
import { schema as chartSchema } from "../../src/charts/schema.js";
import { schema as tableSchema } from "../../src/datagrid/schema.js";
import { schema as reportSchema } from "../../src/reports/schema.js";
import { schema as dashboardSchema } from "../../src/dashboard/schema.js";
import { LIBRARY, libraryFor, TEMPLATES } from "../../src/designer/library.js";
import { inferFields } from "../../src/designer/data.js";
import { prepareSpecSync } from "../../src/core/render.js";
import "../../src/index.js";

test("forms: schema properties become typed descriptors with Turkish hints", () => {
  const chart = fieldsFromSchema(chartSchema);
  const by = Object.fromEntries(chart.map((d) => [d.key, d]));
  assert.equal(by.chart.control, "select");
  assert.equal(by.chart.options?.find((o) => o.value === "line")?.label, "Çizgi");
  assert.equal(by.xField.control, "field");
  assert.equal(by.xField.group, "data");
  assert.equal(by.smooth.control, "checkbox");
  assert.equal(by.height.control, "text");
  assert.equal(by.series.control, "list");
  assert.ok(by.series.itemFields?.some((f) => f.key === "field" && f.control === "field"));
  assert.equal(by.type, undefined, "const type hidden");
  const table = fieldsFromSchema(tableSchema);
  const cols = table.find((d) => d.key === "columns");
  assert.equal(cols?.control, "list");
  assert.deepEqual(cols?.itemFields?.map((f) => f.key), [
    "field",
    "header",
    "type",
    "format",
    "width",
    "align",
    "aggregate",
    "hidden",
    "pinned",
  ]);
  const report = fieldsFromSchema(reportSchema);
  assert.ok(
    report.some((d) => d.key === "page.size" && d.control === "select"),
    "nested page.size flattened",
  );
  assert.ok(report.some((d) => d.key === "company.name"));
  assert.equal(report.find((d) => d.key === "page.orientation")?.options?.[0].label, "Dikey");
  const dash = fieldsFromSchema(dashboardSchema, { hintSuffix: "dashboard" });
  assert.equal(
    dash.find((d) => d.key === "filters")?.control,
    "list",
    "dashboard filters are a list of definitions",
  );
  assert.equal(dash.find((d) => d.key === "columns")?.label, "Sütun sayısı");
  assert.equal(describeProperty("type", { const: "x" }), null);
});

test("forms: formForNode groups and widget/section fields", () => {
  const groups = formForNode({
    kind: "component",
    node: { type: "chart" },
    schema: chartSchema,
    parentType: "report",
  });
  const ids = groups.map((g) => g.id);
  assert.deepEqual(ids.slice(0, 2), ["general", "data"]);
  const layout = groups.find((g) => g.id === "layout");
  assert.ok(layout?.fields.some((f) => f.key === "pageBreak"), "report sections get pageBreak");
  const data = groups.find((g) => g.id === "data");
  assert.ok(data?.fields.some((f) => f.key === "filters" && f.control === "filters"));
  const widget = formForNode({
    kind: "widget",
    node: { id: "w", component: { type: "stat" } },
    schema: { type: "object", properties: { field: { type: "string" } } },
  });
  const wl = widget.find((g) => g.id === "layout");
  assert.deepEqual(wl?.fields.slice(0, 4).map((f) => f.key), ["x", "y", "w", "h"]);
  const root = formForNode({
    kind: "component",
    node: { type: "report" },
    schema: reportSchema,
    isRoot: true,
  });
  assert.ok(
    root.find((g) => g.id === "appearance")?.fields.some((f) => f.key === "theme.colors.primary"),
    "root gets theme editor",
  );
  const text = formForNode({
    kind: "component",
    node: { type: "text" },
    schema: { type: "object", properties: { text: { type: "string" } } },
  });
  assert.equal(
    text.some((g) => g.fields.some((f) => f.key === "datasource")),
    false,
    "text has no pipeline fields",
  );
});

test("forms: coerceInput and displayValue round-trip", () => {
  assert.equal(coerceInput({ key: "k", label: "k", control: "text", group: "g" }, ""), undefined);
  assert.equal(coerceInput({ key: "k", label: "k", control: "number", group: "g" }, "12,5"), 12.5);
  assert.throws(
    () => coerceInput({ key: "k", label: "k", control: "number", group: "g" }, "abc"),
    /sayı/,
  );
  assert.equal(
    coerceInput({ key: "k", label: "k", control: "number", group: "g", defaultValue: 320 }, "320"),
    undefined,
    "default dropped",
  );
  assert.equal(
    coerceInput(
      { key: "k", label: "k", control: "checkbox", group: "g", defaultValue: true },
      true,
    ),
    undefined,
  );
  assert.equal(
    coerceInput(
      { key: "k", label: "k", control: "checkbox", group: "g", defaultValue: true },
      false,
    ),
    false,
  );
  assert.deepEqual(coerceInput({ key: "k", label: "k", control: "tags", group: "g" }, "a, b ,10"), [
    "a",
    "b",
    10,
  ]);
  assert.deepEqual(coerceInput({ key: "k", label: "k", control: "json", group: "g" }, '{"a":1}'), {
    a: 1,
  });
  assert.throws(
    () => coerceInput({ key: "k", label: "k", control: "json", group: "g" }, "{"),
    /JSON/,
  );
  const sel = {
    key: "k",
    label: "k",
    control: "select",
    group: "g",
    options: [{ value: 5, label: "5" }],
  };
  assert.equal(coerceInput(sel, "5"), 5, "select keeps option value type");
  assert.equal(
    displayValue({ key: "k", label: "k", control: "json", group: "g" }, { a: 1 }),
    '{\n  "a": 1\n}',
  );
  assert.equal(
    displayValue({ key: "k", label: "k", control: "tags", group: "g" }, ["a", "b"]),
    "a, b",
  );
  assert.equal(readField({ page: { size: "A4" } }, "page.size"), "A4");
  assert.equal(readField({ page: { size: "A4" } }, "page.__proto__"), undefined);
});

test("forms: filter and sort builders convert both ways", () => {
  const spec = {
    and: [{ field: "a", op: "gte", value: 5 }, { field: "b", op: "in", value: ["x", "y"] }, {
      expr: "a > b",
    }, { or: [{ field: "c" }] }],
  };
  const { rows, extra } = toFilterRows(spec);
  assert.equal(rows.length, 3);
  assert.equal(rows[1].value, "x, y");
  assert.equal(rows[2].expr, "a > b");
  assert.equal(extra.length, 1, "or group preserved separately");
  const back = fromFilterRows(rows, extra);
  assert.deepEqual(back, spec);
  assert.deepEqual(fromFilterRows([{ field: "a", op: "between", value: "1", value2: "9" }]), {
    field: "a",
    op: "between",
    value: [1, 9],
  });
  assert.deepEqual(fromFilterRows([{ field: "a", op: "isNull" }]), { field: "a", op: "isNull" });
  assert.equal(fromFilterRows([]), undefined);
  assert.deepEqual(toFilterRows({ field: "x", value: 1 }).rows, [{
    field: "x",
    op: "eq",
    value: 1,
  }]);
  assert.deepEqual(toSortRows("-date"), [{ field: "date", dir: "desc" }]);
  assert.deepEqual(toSortRows(["a:desc", { field: "b" }]), [{ field: "a", dir: "desc" }, {
    field: "b",
    dir: "asc",
  }]);
  assert.deepEqual(fromSortRows([{ field: "a", dir: "asc" }]), { field: "a", dir: "asc" });
  assert.deepEqual(
    fromSortRows([{ field: "a", dir: "asc" }, { field: "", dir: "desc" }, {
      field: "b",
      dir: "desc",
    }]),
    [{ field: "a", dir: "asc" }, { field: "b", dir: "desc" }],
  );
});

test("library: every entry and template builds a spec the core accepts", () => {
  const fields = inferFields([{ bolge: "Ege", tutar: 10, tarih: "2026-01-01", adet: 2 }]);
  for (const e of LIBRARY) {
    const spec = e.build(fields);
    assert.equal(spec.type, e.type, e.id);
    prepareSpecSync(spec);
  }
  assert.ok(
    libraryFor("dashboard").every((e) => e.type !== "row"),
    "layout containers hidden on dashboards",
  );
  assert.ok(libraryFor("report").some((e) => e.id === "row"));
  assert.deepEqual(libraryFor("report", { include: ["stat"] }).map((e) => e.id), ["stat"]);
  for (const t of TEMPLATES) {
    const doc = t.build(fields);
    assert.equal(doc.type, t.kind, t.id);
    prepareSpecSync(doc);
  }
  const chart = LIBRARY.find((e) => e.id === "chart-bar")?.build(fields);
  assert.equal(chart?.xField, "bolge");
  assert.equal(chart?.yField, "tutar");
});
