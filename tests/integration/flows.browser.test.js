// Integration & E2E flows across modules, against the dev server's mock API:
// REST → table → report → CSV/XLSX; GraphQL → chart; dashboard + widgets sharing a named source;
// report + chart + table → PDF/XLSX; designer → document → report → exports.
import { assert, test } from "../harness.js";
import { clearCaches, render } from "../../src/index.js";

const onMock = () => typeof location !== "undefined" && location.port === "4173";
const tick = (/** @type {number} */ ms = 30) => new Promise((r) => setTimeout(r, ms));

function host() {
  const el = document.createElement("div");
  el.style.width = "900px";
  document.body.append(el);
  return el;
}

/** @param {Blob} blob */
async function readWorkbook(blob) {
  const ExcelJS = /** @type {any} */ (globalThis).ExcelJS;
  assert.ok(ExcelJS, "ExcelJS global present after xlsx export");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  return wb;
}

test.browser("integration: REST → table (server paging) → report → CSV and XLSX carry the rows", async () => {
  if (!onMock()) return;
  clearCaches();
  const el = host();
  const h = render(el, {
    type: "report",
    title: "Satış Raporu",
    showToolbar: false,
    datasources: {
      sales: {
        type: "rest",
        url: "/api/sales",
        params: { region: "Ege" },
        pagination: { mode: "all", pageSize: 200 },
        mapping: { items: "data.items", total: "data.total" },
      },
    },
    components: [
      { type: "text", text: "{{ count }} satır" },
      {
        type: "table",
        datasource: "sales",
        columns: [{ field: "date", header: "Tarih", type: "date" }, {
          field: "customer",
          header: "Müşteri",
        }, {
          field: "amount",
          header: "Tutar",
          type: "number",
          format: "currency",
          aggregate: "sum",
        }],
      },
    ],
  });
  await h.ready;
  await tick(100);
  const table = /** @type {any} */ (el.querySelector(".cc-grid"));
  assert.ok(table, "table rendered inside report");
  const csv = await /** @type {Blob} */ (await h.export("csv")).text();
  const lines = csv.trim().split("\n");
  assert.ok(lines.length > 300, `csv rows ${lines.length}`);
  assert.ok(lines[0].includes("Müşteri"), lines[0]);
  const xlsx = /** @type {Blob} */ (await h.export("xlsx"));
  const wb = await readWorkbook(xlsx);
  const ws = wb.worksheets[0];
  assert.ok(ws.rowCount > 300, `xlsx rows ${ws.rowCount}`);
  let headerRow = 0;
  ws.eachRow((/** @type {any} */ row, /** @type {number} */ n) => {
    if (!headerRow && row.values.includes("Müşteri")) headerRow = n;
  });
  assert.ok(headerRow > 0, "header row present in xlsx");
  h.destroy();
  el.remove();
});

test.browser("integration: GraphQL → chart series and stat share one named source", async () => {
  if (!onMock()) return;
  clearCaches();
  const el = host();
  /** @type {string[]} */
  const urls = [];
  const realFetch = globalThis.fetch.bind(globalThis);
  const h = render(el, {
    type: "row",
    datasources: {
      regions: {
        type: "graphql",
        url: "/graphql",
        query: "query($year: Int) { regions(year: $year) { region total count } }",
        variables: { year: 2026 },
        mapping: { items: "regions" },
      },
    },
    components: [
      {
        type: "chart",
        datasource: "regions",
        chart: "bar",
        xField: "region",
        yField: "total",
        animation: false,
        height: 240,
      },
      { type: "stat", datasource: "regions", field: "total", fn: "sum", format: "currency" },
      {
        type: "table",
        datasource: "regions",
        columns: [{ field: "region" }, { field: "total", type: "number" }, {
          field: "count",
          type: "number",
        }],
      },
    ],
  }, {
    fetch: (/** @type {any} */ input, /** @type {any} */ init) => {
      urls.push(String(input));
      return realFetch(input, init);
    },
  });
  await h.ready;
  await tick(100);
  assert.equal(
    urls.filter((u) => u.includes("/graphql")).length,
    1,
    "one GraphQL request for three components",
  );
  const chart = /** @type {any} */ (/** @type {any} */ (h.instance).children[0]);
  assert.ok(chart.rows.length >= 3, `chart rows from GraphQL (${chart.rows.length})`);
  assert.ok(chart.chart, "ECharts instance mounted");
  assert.equal(
    el.querySelectorAll(".cc-grid tbody tr").length,
    chart.rows.length,
    "table rows match chart points",
  );
  assert.ok(
    el.querySelector(".cc-stat-value")?.textContent?.includes("₺"),
    "stat formatted as currency",
  );
  h.destroy();
  el.remove();
});

test.browser("integration: dashboard widgets react to filters, cross filter and refresh with a REST source", async () => {
  if (!onMock()) return;
  clearCaches();
  const el = host();
  const h = render(el, {
    type: "dashboard",
    toolbar: { refresh: true },
    columns: 12,
    rowHeight: 40,
    datasources: {
      sales: {
        type: "rest",
        url: "/api/sales",
        params: { region: "{{ filters.region }}" },
        pagination: { mode: "all", pageSize: 500 },
        mapping: { items: "data.items", total: "data.total" },
      },
    },
    filters: [{
      field: "region",
      label: "Bölge",
      type: "select",
      options: ["Ege", "Marmara", "İç Anadolu"],
    }],
    widgets: [
      {
        id: "toplam",
        x: 0,
        y: 0,
        w: 4,
        h: 2,
        component: {
          type: "stat",
          datasource: "sales",
          field: "amount",
          fn: "sum",
          format: "currency",
        },
      },
      {
        id: "adet",
        x: 4,
        y: 0,
        w: 4,
        h: 2,
        component: { type: "stat", datasource: "sales", fn: "count" },
      },
      {
        id: "grafik",
        x: 0,
        y: 2,
        w: 12,
        h: 5,
        component: {
          type: "chart",
          datasource: "sales",
          chart: "bar",
          xField: "category",
          yField: "amount",
          aggregates: [{ field: "amount", fn: "sum", as: "amount" }],
          groupBy: "category",
          animation: false,
        },
      },
    ],
  });
  await h.ready;
  await tick(150);
  const count = () =>
    Number(
      el.querySelector('[data-widget="adet"] .cc-stat-value')?.textContent?.replace(/\D/g, ""),
    );
  /** @param {() => boolean} cond */
  const until = async (cond) => {
    const start = performance.now();
    while (!cond() && performance.now() - start < 5000) await tick(40);
  };
  await until(() => count() > 1000);
  const all = count();
  assert.ok(all > 1000, `all rows ${all}`);
  h.setFilters({ region: "Ege" });
  await until(() => count() > 0 && count() < all);
  const ege = count();
  assert.ok(ege > 0 && ege < all, `Ege rows ${ege} < ${all}`);
  assert.equal(el.querySelectorAll(".cc-chip").length, 1, "filter chip shown");
  h.setFilters({ region: null });
  await until(() => count() === all);
  assert.equal(count(), all, "filter cleared refetches everything");
  h.destroy();
  el.remove();
});

test.browser("integration: report with chart + table exports PDF and XLSX with the chart image and totals", async () => {
  const el = host();
  const data = Array.from(
    { length: 40 },
    (_, i) => ({
      ay: `2026-${String(1 + (i % 12)).padStart(2, "0")}`,
      bolge: ["Ege", "Marmara"][i % 2],
      tutar: 1000 + i * 37.5,
    }),
  );
  const h = render(el, {
    type: "report",
    title: "Aylık Özet",
    company: { name: "Codlook Chart A.Ş." },
    showToolbar: false,
    data,
    components: [
      {
        type: "chart",
        chart: "line",
        xField: "ay",
        yField: "tutar",
        groupBy: "ay",
        aggregates: [{ field: "tutar", fn: "sum", as: "tutar" }],
        animation: false,
        height: 220,
      },
      {
        type: "table",
        groupBy: "bolge",
        columns: [{ field: "ay", header: "Ay" }, {
          field: "tutar",
          header: "Tutar",
          type: "number",
          format: "currency",
          aggregate: "sum",
        }],
      },
    ],
  });
  await h.ready;
  await tick(100);
  const model = /** @type {any} */ (await /** @type {any} */ (h.instance).exportModel());
  assert.equal(model.items.length, 2);
  assert.equal(model.items[0].kind, "image", "chart exports as image model");
  assert.ok(
    JSON.stringify(model.items[0]).includes("data:image/png"),
    "png data url in image model",
  );
  const pdf = /** @type {Blob} */ (await h.export("pdf"));
  assert.equal(
    new TextDecoder().decode(new Uint8Array(await pdf.slice(0, 5).arrayBuffer())),
    "%PDF-",
  );
  assert.ok(pdf.size > 20000, `pdf with image ${pdf.size}`);
  const xlsx = /** @type {Blob} */ (await h.export("xlsx"));
  const wb = await readWorkbook(xlsx);
  const ws = wb.worksheets[0];
  const total = data.reduce((s, r) => s + r.tutar, 0);
  /** @type {any[]} */
  const numeric = [];
  ws.eachRow((/** @type {any} */ row) =>
    row.eachCell((/** @type {any} */ c) => {
      if (typeof c.value === "number") numeric.push(c.value);
      if (c.value && typeof c.value === "object" && "formula" in c.value) numeric.push(c.value);
    })
  );
  assert.ok(
    numeric.some((v) => typeof v === "number" && Math.abs(v - 1000) < 0.01),
    "first row value in sheet",
  );
  assert.ok(
    numeric.some((v) => typeof v === "object" && /SUBTOTAL|SUM/i.test(String(v.formula))),
    "total formula in sheet",
  );
  assert.ok(total > 0);
  h.destroy();
  el.remove();
});

test.browser("e2e: designer builds a report from the library, the document renders and exports PDF/XLSX/HTML", async () => {
  const el = host();
  el.style.height = "640px";
  const rows = Array.from(
    { length: 12 },
    (_, i) => ({ urun: `Ürün ${i + 1}`, adet: 1 + i, fiyat: 10 * (i + 1) }),
  );
  const h = render(el, { type: "designer", kind: "report", height: 600, storage: false });
  await h.ready;
  const d = /** @type {any} */ (h.instance);
  d.loadSample(rows);
  const headingPath = d.addComponent("heading");
  d.setField(headingPath, "text", "E2E Raporu", "edit");
  d.addComponent("table");
  d.addComponent("stat");
  await d.whenIdle();
  const doc = await d.export("spec");
  assert.equal(doc.type, "report");
  assert.equal(doc.components.length, 3);
  assert.equal(doc.components[0].text, "E2E Raporu");
  assert.equal(doc.components[1].type, "table");
  assert.ok(doc.components[1].columns.length >= 3, "table columns inferred from sample data");
  assert.equal(doc.data.length, 12, "sample rows stored on the document");
  assert.ok(d.undo(), "undo available");
  assert.ok(d.redo(), "redo available");
  // Render the produced document standalone and export every format.
  const out = host();
  const r = render(out, { ...doc, showToolbar: false });
  await r.ready;
  await tick(50);
  assert.ok(out.querySelector(".cc-grid tbody tr"), "report table rendered");
  assert.ok(out.textContent?.includes("E2E Raporu"));
  const html = await /** @type {Blob} */ (await r.export("html")).text();
  assert.ok(html.includes("E2E Raporu") && html.includes("Ürün 1"));
  const pdf = /** @type {Blob} */ (await r.export("pdf"));
  assert.equal(
    new TextDecoder().decode(new Uint8Array(await pdf.slice(0, 5).arrayBuffer())),
    "%PDF-",
  );
  const wb = await readWorkbook(/** @type {Blob} */ (await r.export("xlsx")));
  let found = false;
  wb.worksheets[0].eachRow((/** @type {any} */ row) => {
    if (row.values.includes("Ürün 12")) found = true;
  });
  assert.ok(found, "last sample row reached the workbook");
  r.destroy();
  h.destroy();
  out.remove();
  el.remove();
});
