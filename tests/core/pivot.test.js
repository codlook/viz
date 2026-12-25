import { assert, test } from "../harness.js";
import { pivot } from "../../src/core/data/pivot.js";

/** Sums are Decimal once the finance module is loaded (browser suite); compare as numbers. */
const n = (/** @type {unknown} */ v) => (v === undefined || v === null ? v : Number(v));

const sales = [
  { bolge: "Ege", ay: "2026-01-10", urun: "A", tutar: 100, adet: 2 },
  { bolge: "Ege", ay: "2026-01-20", urun: "B", tutar: 50, adet: 1 },
  { bolge: "Ege", ay: "2026-02-05", urun: "A", tutar: 70, adet: 1 },
  { bolge: "Marmara", ay: "2026-01-15", urun: "A", tutar: 300, adet: 3 },
  { bolge: "Marmara", ay: "2026-03-01", urun: "B", tutar: 20, adet: 4 },
  { bolge: "Akdeniz", ay: "2026-02-11", urun: "B", tutar: 90, adet: 2 },
];

test("pivot: one row dimension × one column dimension, sum, row and column totals", () => {
  const p = pivot(sales, {
    rows: "bolge",
    columns: "urun",
    values: [{ field: "tutar", fn: "sum" }],
  });
  assert.deepEqual(p.columns.map((c) => c.key), ["r0", "v0_0", "v1_0", "t_0"]);
  assert.deepEqual(p.columns.map((c) => c.header), ["bolge", "A", "B", "Toplam"]);
  assert.deepEqual(p.columnKeys.map((k) => k.parts), [["A"], ["B"]]);
  assert.deepEqual(p.rows.map((r) => [r.r0, n(r.v0_0), n(r.v1_0), n(r.t_0)]), [
    ["Akdeniz", undefined, 90, 90],
    ["Ege", 170, 50, 220],
    ["Marmara", 300, 20, 320],
  ]);
  assert.equal(n(p.totals.v0_0), 470);
  assert.equal(n(p.totals.v1_0), 160);
  assert.equal(n(p.totals.t_0), 630);
  assert.equal(p.truncated, false);
});

test("pivot: two measures, two row dimensions, date bucketing on columns", () => {
  const p = pivot(sales, {
    rows: ["bolge", { field: "urun", label: "Ürün" }],
    columns: { field: "ay", dateUnit: "month" },
    values: [{ field: "tutar", fn: "sum", header: "Tutar" }, {
      field: "adet",
      fn: "count",
      header: "Adet",
    }],
  });
  assert.deepEqual(p.columnKeys.map((k) => k.key), ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(p.columns.slice(0, 2).map((c) => c.header), ["bolge", "Ürün"]);
  assert.equal(p.columns[2].header, "2026-01 · Tutar");
  assert.equal(p.columns[3].header, "2026-01 · Adet");
  assert.equal(p.columns.at(-1)?.header, "Toplam · Adet");
  const egeA = p.rows.find((r) => r.r0 === "Ege" && r.r1 === "A");
  assert.ok(egeA);
  const e = /** @type {Record<string, unknown>} */ (egeA);
  assert.equal(n(e.v0_0), 100); // Ege/A in January
  assert.equal(n(e.v1_0), 70); // Ege/A in February
  assert.equal(n(e.v0_1), 1); // count
  assert.equal(n(e.t_0), 170);
  assert.equal(n(e.t_1), 2);
  assert.equal(p.rows.length, 5);
});

test("pivot: no column dimension gives one column per measure; avg and min work; desc sort; maxColumns", () => {
  const p = pivot(sales, {
    rows: "bolge",
    values: [{ field: "tutar", fn: "avg" }, { field: "tutar", fn: "min" }],
  });
  assert.deepEqual(p.columns.map((c) => c.key), ["r0", "v0_0", "v0_1"]);
  assert.deepEqual(p.columns.map((c) => c.header), ["bolge", "avg(tutar)", "min(tutar)"]);
  const ege = p.rows.find((r) => r.r0 === "Ege");
  assert.close(/** @type {number} */ (n(ege?.v0_0)), 220 / 3, 1e-9);
  assert.equal(n(ege?.v0_1), 50);
  assert.equal(n(p.totals.v0_1), 20);
  const desc = pivot(sales, {
    rows: "bolge",
    columns: "urun",
    values: [{ fn: "count" }],
    columnSort: "desc",
  });
  assert.deepEqual(desc.columnKeys.map((k) => k.key), ["B", "A"]);
  const capped = pivot(sales, {
    rows: "bolge",
    columns: "ay",
    values: [{ fn: "count" }],
    maxColumns: 2,
  });
  assert.equal(capped.truncated, true);
  assert.equal(capped.columnKeys.length, 2);
  assert.ok(!("v2_0" in capped.rows[0]), "columns past the cap are dropped from rows");
});

test("pivot: validation and empty input", () => {
  assert.throws(
    () => pivot(sales, /** @type {any} */ ({ values: [{ fn: "count" }] })),
    /row dimension/,
  );
  assert.throws(() => pivot(sales, /** @type {any} */ ({ rows: "bolge", values: [] })), /value/);
  const empty = pivot([], {
    rows: "bolge",
    columns: "urun",
    values: [{ field: "tutar", fn: "sum" }],
  });
  assert.deepEqual(empty.rows, []);
  assert.deepEqual(empty.columns.map((c) => c.key), ["r0", "t_0"]);
  assert.equal(n(empty.totals.t_0), 0);
});
