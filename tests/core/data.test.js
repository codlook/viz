import { assert, test } from "../harness.js";
// Numeric aggregate results are compared through Number(): once the finance module is loaded
// (browser runner loads every test file) the same aggregators return exact Decimal values.
import {
  aggregate,
  compileFilter,
  compute,
  filter,
  flattenGroups,
  foldCase,
  group,
  page,
  registerAggregator,
  runPipeline,
  search,
  sort,
} from "../../src/core/data/index.js";

const rows = [
  {
    id: 1,
    customer: "Acme",
    region: "Marmara",
    date: "2026-01-15",
    debit: 1000,
    credit: 0,
    tags: ["a"],
  },
  { id: 2, customer: "Beta", region: "Ege", date: "2026-02-03", debit: 0, credit: 250.5, tags: [] },
  {
    id: 3,
    customer: "acme",
    region: "Marmara",
    date: "2026-02-20",
    debit: 300,
    credit: 100,
    tags: null,
  },
  {
    id: 4,
    customer: "Çelik",
    region: "İç Anadolu",
    date: null,
    debit: null,
    credit: 50,
    tags: ["b"],
  },
  { id: 5, customer: "Delta", region: "Ege", date: "2026-03-01", debit: 75.25, credit: 0 },
];

test("filter operators", () => {
  assert.deepEqual(filter(rows, { field: "region", op: "eq", value: "Ege" }).map((r) => r.id), [
    2,
    5,
  ]);
  assert.deepEqual(filter(rows, { field: "customer", op: "eq", value: "ACME" }).map((r) => r.id), [
    1,
    3,
  ]);
  assert.deepEqual(
    filter(rows, { field: "customer", op: "eq", value: "ACME", caseSensitive: true }).map((r) =>
      r.id
    ),
    [],
  );
  assert.deepEqual(filter(rows, { field: "debit", op: "gt", value: 100 }).map((r) => r.id), [1, 3]);
  assert.deepEqual(filter(rows, { field: "debit", op: "lte", value: 300 }).map((r) => r.id), [
    2,
    3,
    5,
  ]);
  assert.deepEqual(
    filter(rows, { field: "debit", op: "between", value: [75, 300] }).map((r) => r.id),
    [3, 5],
  );
  assert.deepEqual(
    filter(rows, { field: "date", op: "gte", value: "2026-02-01" }).map((r) => r.id),
    [2, 3, 5],
  );
  assert.deepEqual(
    filter(rows, { field: "date", op: "between", value: ["2026-02-01", "2026-02-28"] }).map((r) =>
      r.id
    ),
    [2, 3],
  );
  assert.deepEqual(
    filter(rows, { field: "region", op: "in", value: ["Ege", "İç Anadolu"] }).map((r) => r.id),
    [2, 4, 5],
  );
  assert.deepEqual(filter(rows, { field: "region", op: "nin", value: ["Ege"] }).map((r) => r.id), [
    1,
    3,
    4,
  ]);
  assert.deepEqual(
    filter(rows, { field: "customer", op: "contains", value: "acm" }).map((r) => r.id),
    [1, 3],
  );
  assert.deepEqual(
    filter(rows, { field: "customer", op: "startsWith", value: "ç" }).map((r) => r.id),
    [4],
  );
  assert.deepEqual(
    filter(rows, { field: "customer", op: "endsWith", value: "ta" }).map((r) => r.id),
    [2, 5],
  );
  assert.deepEqual(filter(rows, { field: "date", op: "isNull" }).map((r) => r.id), [4]);
  assert.deepEqual(filter(rows, { field: "debit", op: "notNull" }).map((r) => r.id), [1, 2, 3, 5]);
  assert.deepEqual(filter(rows, { field: "tags", op: "isEmpty" }).map((r) => r.id), [2, 3, 5]);
  assert.deepEqual(filter(rows, { field: "tags", op: "notEmpty" }).map((r) => r.id), [1, 4]);
  assert.throws(
    () => compileFilter({ field: "x", op: /** @type {any} */ ("bogus") }),
    "Unknown filter operator",
  );
});

test("filter composition and expressions", () => {
  /** @type {import("../../src/core/data/filter.js").FilterSpec} */
  const spec = {
    or: [{ and: [{ field: "region", value: "Ege" }, { field: "credit", op: "gt", value: 0 }] }, {
      not: { field: "debit", op: "notNull" },
    }],
  };
  assert.deepEqual(filter(rows, spec).map((r) => r.id), [2, 4]);
  assert.deepEqual(
    filter(rows, [{ field: "region", value: "Marmara" }, { field: "debit", op: "gte", value: 500 }])
      .map((r) => r.id),
    [1],
  );
  assert.deepEqual(
    filter(rows, { expr: "debit - credit > 150 && region == filters.region" }, {
      filters: { region: "Marmara" },
    }).map((r) => r.id),
    [1, 3],
  );
  assert.equal(filter(rows, null).length, 5);
  assert.deepEqual(search(rows, "ege").map((r) => r.id), [2, 5]);
  assert.deepEqual(search(rows, "ACME", ["customer"]).map((r) => r.id), [1, 3]);
});

test("sort is stable, multi-column, locale-aware and null-aware", () => {
  assert.deepEqual(sort(rows, { field: "debit", dir: "desc" }).map((r) => r.id), [4, 1, 3, 5, 2]);
  assert.deepEqual(sort(rows, { field: "debit", dir: "desc", nulls: "last" }).map((r) => r.id), [
    1,
    3,
    5,
    2,
    4,
  ]);
  assert.deepEqual(sort(rows, "debit").map((r) => r.id), [2, 5, 3, 1, 4]);
  assert.deepEqual(sort(rows, "-date").map((r) => r.id), [4, 5, 3, 2, 1]);
  assert.deepEqual(sort(rows, "customer").map((r) => r.customer), [
    "Acme",
    "acme",
    "Beta",
    "Çelik",
    "Delta",
  ]);
  assert.deepEqual(
    sort(rows, [{ field: "region" }, { field: "debit", dir: "desc" }]).map((r) => r.id),
    [5, 2, 4, 1, 3],
  );
  const numericStrings = [{ v: "10" }, { v: "9" }, { v: "100" }];
  assert.deepEqual(sort(numericStrings, "v").map((r) => r.v), ["9", "10", "100"]);
  assert.equal(sort(rows, null).length, 5);
});

test("aggregate built-ins and custom aggregator", () => {
  const out = aggregate(rows, [
    { field: "debit", fn: "sum" },
    { field: "credit", fn: "avg", as: "avgCredit" },
    { field: "debit", fn: "min" },
    { field: "debit", fn: "max" },
    { fn: "count" },
    { field: "date", fn: "count", as: "dated" },
    { field: "region", fn: "countDistinct" },
    { field: "customer", fn: "first" },
    { field: "customer", fn: "last" },
    { field: "debit", fn: "median" },
  ]);
  assert.close(/** @type {number} */ (Number(out.sum_debit)), 1375.25);
  assert.close(/** @type {number} */ (Number(out.avgCredit)), 80.1);
  assert.equal(Number(out.min_debit), 0);
  assert.equal(Number(out.max_debit), 1000);
  assert.equal(out.count, 5);
  assert.equal(out.dated, 4);
  assert.equal(out.countDistinct_region, 3);
  assert.equal(out.first_customer, "Acme");
  assert.equal(out.last_customer, "Delta");
  assert.equal(Number(out.median_debit), 187.625);
  registerAggregator("range", (values) => {
    const ns = values.map(Number).filter((n) => Number.isFinite(n));
    return Math.max(...ns) - Math.min(...ns);
  });
  assert.equal(aggregate(rows, [{ field: "credit", fn: "range" }]).range_credit, 250.5);
  assert.throws(() => aggregate(rows, [{ field: "x", fn: "nope" }]), "UNKNOWN_AGGREGATOR");
});

test("compute adds fields in order and never mutates input", () => {
  const out = compute(rows, [
    { field: "balance", expr: "(debit ?? 0) - (credit ?? 0)" },
    { field: "status", expr: "balance > 0 ? 'Borçlu' : balance < 0 ? 'Alacaklı' : 'Kapalı'" },
    { field: "idx", expr: "index + 1" },
  ]);
  assert.equal(out[0].balance, 1000);
  assert.equal(out[1].status, "Alacaklı");
  assert.equal(out[2].balance, 200);
  assert.equal(out[4].idx, 5);
  assert.equal(Object.hasOwn(rows[0], "balance"), false);
  assert.throws(() => compute(rows, [{ field: "__proto__", expr: "1" }]), "Unsafe");
});

test("group builds a tree with aggregates, sorting and date buckets", () => {
  const tree = group(rows, ["region"], [{ field: "debit", fn: "sum" }, { fn: "count" }]);
  assert.deepEqual(tree.map((g) => g.keyText), ["Ege", "İç Anadolu", "Marmara"]);
  assert.close(/** @type {number} */ (Number(tree[0].aggregates.sum_debit)), 75.25);
  assert.equal(tree[2].aggregates.count, 2);
  assert.equal(tree[0].path, "region=Ege");

  const nested = group(rows, [{ field: "region", sort: "desc" }, { field: "customer" }], [{
    fn: "count",
  }]);
  assert.equal(nested[0].keyText, "Marmara");
  assert.deepEqual(nested[0].groups?.map((g) => g.keyText), ["Acme", "acme"]);
  assert.equal(nested[0].groups?.[0].level, 1);
  assert.equal(nested[0].groups?.[0].path, "region=Marmara/customer=Acme");

  const byMonth = group(rows, [{ field: "date", dateUnit: "month" }], [{
    field: "credit",
    fn: "sum",
  }]);
  assert.deepEqual(
    byMonth.map((g) => g.keyText),
    ["2026-01", "2026-02", "2026-03", ""],
    "empty bucket sorts last",
  );
  assert.equal(Number(byMonth[1].aggregates.sum_credit), 350.5);
  const byQuarter = group(rows, [{ field: "date", dateUnit: "quarter" }]);
  assert.deepEqual(byQuarter.map((g) => g.keyText), ["2026 Q1", ""]);
  const byWeek = group([{ d: "2026-01-01" }], [{ field: "d", dateUnit: "week" }]);
  assert.equal(byWeek[0].keyText, "2026 W1");

  const flat = flattenGroups(tree);
  assert.deepEqual(flat.map((f) => f.kind).slice(0, 5), [
    "group",
    "row",
    "row",
    "subtotal",
    "group",
  ]);
  assert.equal(flattenGroups(tree, { subtotals: false, leafRows: false }).length, 3);
});

test("page clamps and reports counts", () => {
  const p = page(rows, { page: 2, pageSize: 2 });
  assert.deepEqual(p.rows.map((r) => r.id), [3, 4]);
  assert.deepEqual([p.page, p.pageSize, p.total, p.pageCount], [2, 2, 5, 3]);
  assert.equal(page(rows, { page: 99, pageSize: 2 }).page, 3);
  assert.equal(page(rows, { pageSize: 0 }).rows.length, 5);
  assert.equal(page(rows, null).pageCount, 1);
});

test("runPipeline chains compute, filter, sort, group, totals and paging", () => {
  const result = runPipeline(rows, {
    computed: [{ field: "balance", expr: "(debit ?? 0) - (credit ?? 0)" }],
    filters: { field: "balance", op: "neq", value: 0 },
    sort: "-balance",
    groupBy: "region",
    aggregates: [{ field: "balance", fn: "sum" }, { fn: "count" }],
    page: { page: 1, pageSize: 2 },
  }, { scope: { filters: {} } });
  assert.deepEqual(result.rows.map((r) => r.id), [1, 3]);
  assert.equal(result.allRows.length, 5);
  assert.close(/** @type {number} */ (result.totals?.sum_balance), 974.75);
  assert.equal(result.totals?.count, 5);
  assert.deepEqual(result.groups?.map((g) => g.keyText), ["Ege", "İç Anadolu", "Marmara"]);
  assert.deepEqual(result.paging, { page: 1, pageSize: 2, total: 5, pageCount: 3 });
  const exprAgg = runPipeline(rows, {
    aggregates: [{ fn: "sum", expr: "(debit ?? 0) * 2", as: "double" }],
  });
  assert.close(/** @type {number} */ (exprAgg.totals?.double), 2750.5);
});

test("pipeline handles 100k rows in reasonable time", () => {
  const big = Array.from(
    { length: 100_000 },
    (_, i) => ({
      id: i,
      region: `R${i % 50}`,
      amount: (i * 7919) % 10000,
      date: `2026-${String((i % 12) + 1).padStart(2, "0")}-01`,
    }),
  );
  const start = performance.now();
  const result = runPipeline(big, {
    filters: { field: "amount", op: "gt", value: 100 },
    sort: [{ field: "region" }, { field: "amount", dir: "desc" }],
    groupBy: [{ field: "date", dateUnit: "month" }, "region"],
    aggregates: [{ field: "amount", fn: "sum" }, { fn: "count" }],
  });
  const ms = performance.now() - start;
  console.log(
    `  pipeline 100k rows: ${
      ms.toFixed(0)
    } ms, ${result.allRows.length} rows, ${result.groups?.length} month groups`,
  );
  assert.equal(result.groups?.length, 12);
  assert.ok(ms < 5000, `pipeline took ${ms} ms`);
});

test("foldCase lowers Turkish dotted/dotless i like tr-TR", () => {
  assert.equal(foldCase("İSTANBUL Iğdır ABC"), "istanbul ığdır abc");
  assert.equal(foldCase("Hareket 9"), "hareket 9");
  assert.deepEqual(search([{ city: "İstanbul" }, { city: "Izmir" }], "istanbul").length, 1);
  assert.deepEqual(search([{ city: "İstanbul" }, { city: "Iğdır" }], "ığdır").length, 1);
});
