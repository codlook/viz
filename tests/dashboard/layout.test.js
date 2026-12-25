import { assert, test } from "../harness.js";
import {
  applyLayout,
  cellDelta,
  cellGeometry,
  collides,
  columnsForWidth,
  compact,
  deepMerge,
  layoutHeight,
  moveWidget,
  placeWidgets,
  resizeWidget,
  resolveTemplate,
  scaleLayout,
  serializeLayout,
} from "../../src/dashboard/layout.js";
import {
  activeChips,
  crossFilterPatch,
  defaultFilterValues,
  filterOptions,
  injectedFilters,
  presetRange,
  withInjectedFilters,
} from "../../src/dashboard/filters.js";
import { runPipeline } from "../../src/core/data/pipeline.js";

/** @param {import("../../src/dashboard/layout.js").LayoutItem[]} items */
const noOverlap = (items) => items.every((a) => items.every((b) => a === b || !collides(a, b)));

test("placeWidgets: auto placement fills rows, explicit positions kept, overlaps pushed down", () => {
  const items = placeWidgets([
    { id: "a", w: 6, h: 2 },
    { id: "b", w: 6, h: 2 },
    { id: "c", w: 4, h: 1 },
    { id: "d", x: 0, y: 0, w: 3, h: 1 },
    { id: "e", x: 0, y: 0, w: 3, h: 1 },
  ], 12);
  const by = Object.fromEntries(items.map((it) => [it.id, it]));
  assert.deepEqual([by.d.x, by.d.y], [0, 0]);
  assert.deepEqual(
    [by.e.x, by.e.y],
    [0, 1],
    "second explicit widget at the same cell is pushed down",
  );
  assert.ok(noOverlap(items), "no overlaps");
  assert.equal(by.a.y >= 2 || by.a.x >= 3, true);
  assert.equal(by.c.w, 4);
  const wide = placeWidgets([{ id: "x", w: 20, h: 1 }, { id: "y", x: 11, y: 0, w: 4, h: 1 }], 12);
  assert.equal(wide[0].w, 4, "width clamped to columns");
  assert.equal(wide[0].x, 8, "x clamped so the widget stays inside");
  assert.equal(wide[1].w, 12);
});

test("compact: gravity pulls widgets up, static widgets stay", () => {
  const items = compact([
    { id: "a", x: 0, y: 3, w: 4, h: 1 },
    { id: "b", x: 4, y: 5, w: 4, h: 1, static: true },
    { id: "c", x: 4, y: 7, w: 4, h: 1 },
  ]);
  const by = Object.fromEntries(items.map((it) => [it.id, it]));
  assert.equal(by.a.y, 0);
  assert.equal(by.b.y, 5);
  assert.equal(by.c.y, 6, "stops under the static block instead of jumping over it");
});

test("moveWidget: pushes colliding widgets down and compacts", () => {
  const base = placeWidgets([{ id: "a", x: 0, y: 0, w: 6, h: 2 }, {
    id: "b",
    x: 6,
    y: 0,
    w: 6,
    h: 2,
  }, { id: "c", x: 0, y: 2, w: 12, h: 1 }], 12);
  const moved = moveWidget(base, "c", 0, 0, 12);
  const by = Object.fromEntries(moved.map((it) => [it.id, it]));
  assert.deepEqual([by.c.x, by.c.y], [0, 0]);
  assert.equal(by.a.y, 1);
  assert.equal(by.b.y, 1);
  assert.ok(noOverlap(moved));
  assert.equal(layoutHeight(moved), 3);
  assert.equal(moveWidget(base, "a", 0, 0, 12), base, "no-op returns the same array");
  const withStatic = [{ id: "s", x: 0, y: 0, w: 12, h: 1, static: true }, {
    id: "m",
    x: 0,
    y: 1,
    w: 4,
    h: 1,
  }];
  assert.equal(
    moveWidget(withStatic, "m", 0, 0, 12),
    withStatic,
    "cannot move onto a static widget",
  );
});

test("resizeWidget: clamps to min/max/columns and pushes neighbours", () => {
  const base = [{ id: "a", x: 0, y: 0, w: 4, h: 1, minW: 2, maxW: 8, maxH: 3 }, {
    id: "b",
    x: 0,
    y: 1,
    w: 4,
    h: 1,
  }];
  const r = resizeWidget(base, "a", 20, 9, 12);
  assert.deepEqual([r[0].w, r[0].h], [8, 3]);
  assert.equal(r.find((it) => it.id === "b")?.y, 3);
  const small = resizeWidget(base, "a", 1, 1, 12);
  assert.equal(small.find((it) => it.id === "a")?.w, 2);
});

test("scaleLayout: one column stacks, proportional scaling keeps order without overlaps", () => {
  const base = placeWidgets([{ id: "a", x: 0, y: 0, w: 6, h: 2 }, {
    id: "b",
    x: 6,
    y: 0,
    w: 6,
    h: 2,
  }, { id: "c", x: 0, y: 2, w: 12, h: 1 }], 12);
  const one = scaleLayout(base, 12, 1);
  assert.deepEqual(one.map((it) => [it.id, it.x, it.y, it.w]), [["a", 0, 0, 1], ["b", 0, 2, 1], [
    "c",
    0,
    4,
    1,
  ]]);
  const six = scaleLayout(base, 12, 6);
  const by = Object.fromEntries(six.map((it) => [it.id, it]));
  assert.deepEqual([by.a.w, by.b.x, by.b.w, by.c.w], [3, 3, 3, 6]);
  assert.ok(noOverlap(six));
  assert.equal(scaleLayout(base, 12, 12), base);
  assert.equal(
    columnsForWidth(500, 12, [{ maxWidth: 640, columns: 1 }, { maxWidth: 1024, columns: 6 }]),
    1,
  );
  assert.equal(
    columnsForWidth(800, 12, [{ maxWidth: 640, columns: 1 }, { maxWidth: 1024, columns: 6 }]),
    6,
  );
  assert.equal(columnsForWidth(1400, 12, [{ maxWidth: 640, columns: 1 }]), 12);
});

test("serialize/apply layout round-trips and ignores unknown ids", () => {
  const base = placeWidgets([{ id: "a", w: 4, h: 1 }, { id: "b", w: 4, h: 1 }], 12);
  const saved = serializeLayout(moveWidget(base, "b", 0, 0, 12));
  assert.deepEqual(saved, [{ id: "b", x: 0, y: 0, w: 4, h: 1 }, {
    id: "a",
    x: 0,
    y: 1,
    w: 4,
    h: 1,
  }]);
  const applied = applyLayout(base, [...saved, { id: "zzz", x: 0, y: 0, w: 1, h: 1 }], 12);
  assert.deepEqual(serializeLayout(applied), saved);
  assert.equal(applyLayout(base, [], 12), base);
});

test("cell geometry and pointer deltas", () => {
  const geo = cellGeometry(1212, 12, 12, 72);
  assert.equal(geo.colWidth, 90);
  assert.deepEqual(cellDelta(205, -90, geo), { cols: 2, rows: -1 });
});

test("templates: deep merge with {{tpl.*}} substitution; widget keys win", () => {
  const templates = {
    kpi: {
      w: 3,
      h: 2,
      component: {
        type: "stat",
        field: "{{ tpl.field }}",
        label: "{{ tpl.label }}",
        format: "currency",
      },
    },
  };
  const w = resolveTemplate({
    id: "k1",
    template: "kpi",
    with: { field: "amount", label: "Ciro" },
    component: { format: "integer" },
  }, templates);
  assert.deepEqual(w, {
    id: "k1",
    w: 3,
    h: 2,
    component: { type: "stat", field: "amount", label: "Ciro", format: "integer" },
  });
  assert.throws(
    () => resolveTemplate({ template: "nope" }, templates),
    /Unknown dashboard template/,
  );
  assert.deepEqual(deepMerge({ a: { b: 1, c: 2 }, d: 1 }, { a: { c: 3 }, e: 4 }), {
    a: { b: 1, c: 3 },
    d: 1,
    e: 4,
  });
});

test("filters: defaults, presets, options, chips, cross-filter toggles", () => {
  const defs = /** @type {import("../../src/dashboard/filters.js").FilterDef[]} */ ([
    { field: "region", default: "Ege" },
    { field: "channel", type: "multiselect" },
    { field: "date", type: "daterange", default: { from: "2026-01-01", to: "2026-03-31" } },
    { field: "minAmount", type: "number", op: "gte" },
  ]);
  assert.deepEqual(defaultFilterValues(defs), {
    region: "Ege",
    channel: [],
    dateFrom: "2026-01-01",
    dateTo: "2026-03-31",
    minAmount: null,
  });
  assert.deepEqual(presetRange("thisMonth", new Date(2026, 1, 10)), {
    from: "2026-02-01",
    to: "2026-02-28",
  });
  assert.deepEqual(presetRange("last7", new Date(2026, 0, 10)), {
    from: "2026-01-04",
    to: "2026-01-10",
  });
  assert.deepEqual(presetRange("lastYear", new Date(2026, 5, 1)), {
    from: "2025-01-01",
    to: "2025-12-31",
  });
  assert.equal(presetRange("nope"), null);
  const rows = [{ region: "Ege" }, { region: "Akdeniz" }, { region: "Ege" }, { region: null }];
  assert.deepEqual(filterOptions({ field: "region" }, rows), [{
    value: "Akdeniz",
    label: "Akdeniz",
  }, { value: "Ege", label: "Ege" }]);
  assert.deepEqual(filterOptions({ field: "x", options: ["A", { value: 1, label: "Bir" }] }), [{
    value: "A",
    label: "A",
  }, { value: "1", label: "Bir" }]);
  const chips = activeChips(defs, {
    region: "Ege",
    channel: ["Web", "Bayi"],
    dateFrom: "2026-01-01",
    dateTo: null,
    minAmount: null,
  });
  assert.deepEqual(chips.map((c) => c.text), ["Ege", "Web, Bayi", "2026-01-01 – …"]);
  assert.deepEqual(chips[2].clear, { dateFrom: null, dateTo: null });
  assert.deepEqual(crossFilterPatch(defs, "region", "Ege", { region: "Ege" }), { region: null });
  assert.deepEqual(crossFilterPatch(defs, "region", "Ege", { region: null }), { region: "Ege" });
  assert.deepEqual(crossFilterPatch(defs, "channel", "Web", { channel: ["Bayi"] }), {
    channel: ["Bayi", "Web"],
  });
  assert.deepEqual(crossFilterPatch(defs, "channel", "Web", { channel: ["Bayi", "Web"] }), {
    channel: ["Bayi"],
  });
  assert.equal(crossFilterPatch(defs, "date", "2026-01-01", {}), null);
});

test("injected filters: apply through the pipeline and skip rows lacking the field", () => {
  const defs = /** @type {import("../../src/dashboard/filters.js").FilterDef[]} */ ([
    { field: "region" },
    { field: "channel", type: "multiselect" },
    { field: "date", type: "daterange" },
    { field: "amount", type: "number", op: "gte", apply: true },
    { field: "note", type: "text", apply: false },
  ]);
  const injected = injectedFilters(defs);
  assert.equal(injected.length, 5, "daterange yields two, apply:false none");
  const spec = withInjectedFilters(
    { type: "table", filters: { field: "qty", op: "gt", value: 0 } },
    injected,
  );
  const rows = [
    { region: "Ege", channel: "Web", date: "2026-02-10", amount: 100, qty: 1 },
    { region: "Ege", channel: "Bayi", date: "2026-05-10", amount: 10, qty: 1 },
    { region: "Akdeniz", channel: "Web", date: "2026-02-11", amount: 300, qty: 1 },
    { region: "Ege", channel: "Web", date: "2026-02-12", amount: 300, qty: 0 },
  ];
  const run = (/** @type {Record<string, unknown>} */ filters) =>
    runPipeline(rows, /** @type {any} */ (spec), { scope: { filters } }).rows.map((r) => r.amount);
  assert.deepEqual(run({ region: null, channel: [], dateFrom: null, dateTo: null, amount: null }), [
    100,
    10,
    300,
  ]);
  assert.deepEqual(
    run({ region: "Ege", channel: [], dateFrom: null, dateTo: null, amount: null }),
    [100, 10],
  );
  assert.deepEqual(
    run({
      region: null,
      channel: ["Web"],
      dateFrom: "2026-02-11",
      dateTo: "2026-12-31",
      amount: null,
    }),
    [300],
  );
  assert.deepEqual(run({ region: null, channel: [], dateFrom: null, dateTo: null, amount: 50 }), [
    100,
    300,
  ]);
  // A widget whose rows have no `region` field is untouched by the region filter (auto mode).
  const summary = [{ city: "İzmir", total: 5 }];
  const out = runPipeline(
    summary,
    /** @type {any} */ (withInjectedFilters({ type: "stat" }, injected)),
    {
      scope: {
        filters: { region: "Ege", channel: [], dateFrom: null, dateTo: null, amount: null },
      },
    },
  );
  assert.equal(out.rows.length, 1);
  // apply: true filters still drop rows that lack the field.
  const strict = runPipeline(
    summary,
    /** @type {any} */ (withInjectedFilters({ type: "stat" }, injected)),
    { scope: { filters: { region: null, channel: [], dateFrom: null, dateTo: null, amount: 1 } } },
  );
  assert.equal(strict.rows.length, 0);
});
