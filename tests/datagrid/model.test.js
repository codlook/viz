import { assert, test } from "../harness.js";
import {
  columnFilter,
  formatCell,
  humanize,
  inferType,
  normalizeColumns,
  parseEdit,
} from "../../src/datagrid/columns.js";
import {
  effectiveSpec,
  flattenDisplay,
  footerValue,
  initialState,
  parsePasteText,
  toCsv,
  toggleSort,
  toTsv,
} from "../../src/datagrid/model.js";
import { buildOffsets, computeWindow, indexAt } from "../../src/datagrid/virtual.js";
import { runPipeline } from "../../src/core/data/pipeline.js";
import { setPath } from "../../src/datagrid/component.js";

const rows = [
  {
    date: "2026-01-05",
    account: "Acme",
    debit: 1000,
    credit: 0,
    balance: 1000,
    qty: 3,
    paid: false,
  },
  { date: "2026-01-07", account: "Acme", debit: 0, credit: 400, balance: 600, qty: 1, paid: true },
  {
    date: "2026-02-01",
    account: "Beta",
    debit: 250.5,
    credit: 0,
    balance: -250.5,
    qty: 2,
    paid: false,
  },
];

test("inferType uses field names and sample values", () => {
  assert.equal(inferType("debit", 10), "debit");
  assert.equal(inferType("alacak", 10), "credit");
  assert.equal(inferType("bakiye", -5), "balance");
  assert.equal(inferType("net_amount", 1.5), "amount");
  assert.equal(inferType("date", "2026-01-05"), "date");
  assert.equal(inferType("created_at", "2026-01-05T10:00:00Z"), "date");
  assert.equal(inferType("qty", 3), "integer");
  assert.equal(inferType("ratio", 0.2), "percent");
  assert.equal(inferType("name", "x"), "text");
  assert.equal(inferType("x", 2.5), "number");
  assert.equal(inferType("x", true), "boolean");
  assert.equal(inferType("x", "2026-03-01T08:00"), "datetime");
  assert.equal(humanize("unitPrice"), "Unit price");
  assert.equal(humanize("net_amount"), "Net amount");
});

test("normalizeColumns infers columns, defaults and financial aggregates", () => {
  const cols = normalizeColumns({ currency: "TRY", editable: true }, rows);
  assert.deepEqual(cols.map((c) => c.field), [
    "date",
    "account",
    "debit",
    "credit",
    "balance",
    "qty",
    "paid",
  ]);
  const debit = cols[2];
  assert.equal(debit.type, "debit");
  assert.equal(debit.align, "right");
  assert.equal(debit.aggregate, "sum");
  assert.equal(debit.blankZero, true);
  assert.deepEqual(debit.format, { type: "currency", currency: "TRY" });
  assert.equal(cols[4].colorBySign, true);
  assert.equal(cols[6].type, "boolean");
  assert.equal(cols[6].align, "center");
  assert.equal(cols[0].editable, true);
  const explicit = normalizeColumns({
    columns: [{ field: "qty", header: "Adet", width: 80, pinned: "left" }, {
      field: "qty",
      expr: "qty * 2",
    }],
  }, rows);
  assert.equal(explicit[0].header, "Adet");
  assert.equal(explicit[0].key, "qty");
  assert.equal(explicit[1].key, "qty_");
  assert.throws(() => normalizeColumns({ columns: [{ field: "__proto__" }] }, rows), /Unsafe/);
});

test("formatCell formats money, blanks zero, applies sign and style rules", () => {
  const cols = normalizeColumns({
    columns: [
      { field: "debit" },
      { field: "balance", styles: [{ when: "value < 0", class: "warn", background: "#fee" }] },
      { field: "account", template: "{{ upper(account) }} ({{ qty }})" },
      { field: "paid", type: "boolean" },
    ],
  }, rows);
  const c0 = formatCell(cols[0], rows[1]);
  assert.equal(c0.text, "");
  const c0b = formatCell(cols[0], rows[2]);
  assert.equal(c0b.text, "₺250,50");
  const c1 = formatCell(cols[1], rows[2]);
  assert.ok(c1.classes.includes("lc-negative"));
  assert.ok(c1.classes.includes("warn"));
  assert.equal(c1.style.background, "#fee");
  assert.equal(formatCell(cols[1], rows[0]).classes.includes("warn"), false);
  assert.equal(formatCell(cols[2], rows[0]).text, "ACME (3)");
  assert.equal(formatCell(cols[3], rows[1]).text, "Evet");
});

test("parseEdit converts input by column type", () => {
  const cols = normalizeColumns({
    columns: [{ field: "debit" }, { field: "qty" }, { field: "date" }, { field: "paid" }, {
      field: "account",
    }, { field: "ratio", type: "percent" }],
  }, rows);
  assert.deepEqual(parseEdit(cols[0], "1.250,75"), { ok: true, value: 1250.75 });
  assert.deepEqual(parseEdit(cols[0], "(100)"), { ok: true, value: -100 });
  assert.deepEqual(parseEdit(cols[0], "₺ 99"), { ok: true, value: 99 });
  assert.equal(parseEdit(cols[0], "abc").ok, false);
  assert.equal(parseEdit(cols[1], "2,5").ok, false);
  assert.deepEqual(parseEdit(cols[1], "7"), { ok: true, value: 7 });
  assert.deepEqual(parseEdit(cols[2], "05.03.2026"), { ok: true, value: "2026-03-05" });
  assert.equal(parseEdit(cols[2], "x").ok, false);
  assert.deepEqual(parseEdit(cols[3], "evet"), { ok: true, value: true });
  assert.deepEqual(parseEdit(cols[4], "  hi "), { ok: true, value: "hi" });
  assert.deepEqual(parseEdit(cols[4], ""), { ok: true, value: null });
  assert.deepEqual(parseEdit(cols[5], "15"), { ok: true, value: 0.15 });
});

test("columnFilter parses operators, ranges and text", () => {
  const cols = normalizeColumns({
    columns: [{ field: "debit" }, { field: "account" }, { field: "paid" }, { field: "date" }],
  }, rows);
  assert.deepEqual(columnFilter(cols[0], ">= 100"), { field: "debit", op: "gte", value: 100 });
  assert.deepEqual(columnFilter(cols[0], "100..300"), {
    field: "debit",
    op: "between",
    value: [100, 300],
  });
  assert.deepEqual(columnFilter(cols[0], "250,5"), { field: "debit", op: "eq", value: 250.5 });
  assert.deepEqual(columnFilter(cols[0], "!= 0"), { field: "debit", op: "neq", value: 0 });
  assert.deepEqual(columnFilter(cols[1], "ac"), { field: "account", op: "contains", value: "ac" });
  assert.deepEqual(columnFilter(cols[2], "evet"), { field: "paid", op: "isTrue" });
  assert.equal(columnFilter(cols[2], "belki"), null);
  assert.equal(columnFilter(cols[1], "   "), null);
  const d = /** @type {any} */ (columnFilter(cols[3], ">= 2026-02-01"));
  assert.equal(d.op, "gte");
});

test("toggleSort cycles asc -> desc -> none and supports multi sort", () => {
  let s = toggleSort([], "a", false);
  assert.deepEqual(s, [{ field: "a", dir: "asc" }]);
  s = toggleSort(s, "a", false);
  assert.deepEqual(s, [{ field: "a", dir: "desc" }]);
  s = toggleSort(s, "a", false);
  assert.deepEqual(s, []);
  s = toggleSort([{ field: "a", dir: "asc" }], "b", true);
  assert.deepEqual(s, [{ field: "a", dir: "asc" }, { field: "b", dir: "asc" }]);
  s = toggleSort(s, "a", true);
  assert.deepEqual(s, [{ field: "a", dir: "desc" }, { field: "b", dir: "asc" }]);
  s = toggleSort(s, "b", false);
  assert.deepEqual(s, [{ field: "b", dir: "desc" }]);
});

test("effectiveSpec merges state into the pipeline spec", () => {
  const spec = {
    filters: { field: "account", op: "eq", value: "Acme" },
    sort: "date",
    pagination: true,
  };
  const cols = normalizeColumns(spec, rows);
  const state = initialState(spec);
  assert.equal(state.pageSize, 50);
  assert.deepEqual(state.sort, [{ field: "date", dir: "asc" }]);
  state.columnFilters.debit = "> 0";
  state.search = "ac";
  state.page = 2;
  const eff = effectiveSpec(spec, state, cols);
  assert.deepEqual(eff.filters, { and: [spec.filters, { field: "debit", op: "gt", value: 0 }] });
  assert.deepEqual(eff.search.fields, [
    "date",
    "account",
    "debit",
    "credit",
    "balance",
    "qty",
    "paid",
  ]);
  assert.deepEqual(eff.page, { page: 2, pageSize: 50 });
  assert.deepEqual(eff.aggregates.map((/** @type {any} */ a) => a.as), [
    "debit",
    "credit",
    "balance",
  ]);
  const grouped = effectiveSpec({ ...spec, groupBy: "account" }, state, cols);
  assert.equal(grouped.page, undefined);
  const result = runPipeline(rows, eff);
  assert.equal(result.allRows.length, 1);
  assert.equal(Number(footerValue(cols[2], result.totals, eff.aggregates)), 1000);
  assert.equal(footerValue(cols[5], result.totals, eff.aggregates), undefined);
});

test("flattenDisplay walks groups with subtotals, collapse and detail rows", () => {
  const spec = { groupBy: "account", aggregates: [{ field: "debit", fn: "sum", as: "debit" }] };
  const result = runPipeline(rows, spec);
  const state = initialState(spec);
  let flat = flattenDisplay(result, spec, state);
  assert.deepEqual(flat.rows.map((d) => d.kind), [
    "group",
    "row",
    "row",
    "subtotal",
    "group",
    "row",
    "subtotal",
  ]);
  assert.equal(flat.rows[1].rowIndex, 0);
  state.collapsed.add("account=Acme");
  flat = flattenDisplay(result, spec, state);
  assert.deepEqual(flat.rows.map((d) => d.kind), ["group", "group", "row", "subtotal"]);
  state.allCollapsed = true;
  state.collapsed = new Set(["account=Beta"]);
  flat = flattenDisplay(result, spec, state);
  assert.deepEqual(flat.rows.map((d) => d.kind), ["group", "group", "row", "subtotal"]);
  state.allCollapsed = false;
  state.collapsed = new Set();
  state.expanded.add(rows[0]);
  flat = flattenDisplay(result, spec, state);
  assert.deepEqual(flat.rows.map((d) => d.kind), [
    "group",
    "row",
    "detail",
    "row",
    "subtotal",
    "group",
    "row",
    "subtotal",
  ]);
  state.pageSize = 3;
  state.page = 2;
  flat = flattenDisplay(result, spec, state);
  assert.equal(flat.rows.length, 3);
  assert.deepEqual(flat.paging, { page: 2, pageSize: 3, total: 8, pageCount: 3 });
  const plain = flattenDisplay(runPipeline(rows, { page: { pageSize: 2 } }), {}, initialState({}));
  assert.equal(plain.rows.length, 2);
  assert.equal(plain.paging?.pageCount, 2);
});

test("virtual window math", () => {
  const offsets = buildOffsets(1000, (i) => (i === 10 ? 200 : 33));
  assert.equal(offsets[0], 0);
  assert.equal(offsets[11], 10 * 33 + 200);
  assert.equal(offsets[1000], 999 * 33 + 200);
  assert.equal(indexAt(offsets, 0), 0);
  assert.equal(indexAt(offsets, 32), 0);
  assert.equal(indexAt(offsets, 33), 1);
  assert.equal(indexAt(offsets, 10 * 33 + 150), 10);
  assert.equal(indexAt(offsets, 1e9), 999);
  const w = computeWindow(offsets, 0, 400, 2);
  assert.equal(w.start, 0);
  assert.ok(w.end >= 13 && w.end <= 16, `end ${w.end}`);
  assert.equal(w.topPad, 0);
  assert.equal(w.bottomPad, offsets[1000] - offsets[w.end]);
  const mid = computeWindow(offsets, 20000, 400, 2);
  assert.ok(mid.start > 500 && mid.end - mid.start < 25);
  assert.equal(mid.topPad, offsets[mid.start]);
  const empty = computeWindow(buildOffsets(0, () => 33), 0, 400);
  assert.deepEqual(empty, { start: 0, end: 0, topPad: 0, bottomPad: 0, total: 0 });
});

test("csv/tsv export and paste parsing", () => {
  const cols = normalizeColumns({
    columns: [{ field: "account" }, { field: "debit" }, { field: "paid" }],
  }, rows);
  const csv = toCsv(cols, rows.slice(0, 2), { separator: ";" });
  assert.deepEqual(csv.split("\r\n"), ["Account;Debit;Paid", "Acme;₺1.000,00;Hayır", "Acme;;Evet"]);
  const raw = toCsv(cols, rows.slice(0, 1), { separator: ",", raw: true });
  assert.equal(raw.split("\r\n")[1], "Acme,1000,false");
  const quoted = toCsv(cols, [{ account: 'A;"B"', debit: 1, paid: true }], { separator: ";" });
  assert.equal(quoted.split("\r\n")[1], '"A;""B""";₺1,00;Evet');
  const tsv = toTsv(cols, rows.slice(2), { header: true });
  assert.equal(tsv, "Account\tDebit\tPaid\nBeta\t₺250,50\tHayır");
  assert.deepEqual(parsePasteText("a\tb\r\nc\td\n"), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(parsePasteText('x;"y;z"\n1;2'), [["x", "y;z"], ["1", "2"]]);
  assert.deepEqual(parsePasteText("1,2"), [["1", "2"]]);
});

test("setPath writes nested values and rejects unsafe keys", () => {
  /** @type {Record<string, unknown>} */
  const row = { a: 1 };
  setPath(row, "b.c", 2);
  assert.deepEqual(row, { a: 1, b: { c: 2 } });
  setPath(row, "a", 5);
  assert.equal(row.a, 5);
  assert.throws(() => setPath(row, "__proto__.x", 1), /Unsafe/);
  assert.throws(() => setPath(row, "constructor", 1), /Unsafe/);
});

test("model: a paged result still exposes every row for export", () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ n: i + 1 }));
  const result = runPipeline(rows, { page: { page: 2, pageSize: 10 } });
  assert.equal(result.rows.length, 10);
  assert.equal(result.allRows.length, 25);
  const shown = flattenDisplay(result, {}, { ...initialState({}), pageSize: 10, page: 2 });
  assert.equal(shown.rows.length, 10);
  const exported = flattenDisplay({ ...result, rows: result.allRows, paging: undefined }, {}, {
    ...initialState({}),
    pageSize: 0,
  });
  assert.equal(exported.rows.length, 25);
});
