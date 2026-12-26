import { assert, test } from "../harness.js";
import {
  agingReport,
  balanceReport,
  buildHtml,
  buildPdfDefinition,
  buildWorkbookModel,
  cashBookReport,
  collectTables,
  columnLetter,
  describeFilters,
  distributeWidths,
  executiveSummary,
  headerModel,
  ledgerStatement,
  numberFormat,
  pageGeometry,
  periodText,
  profitLossReport,
  runningText,
  salesReport,
  stockReport,
  tableToCsv,
  vatReport,
} from "../../src/reports/index.js";
import { runPipeline } from "../../src/core/data/index.js";
import { validate } from "../../src/core/schema.js";
import { schema as reportSchema } from "../../src/reports/schema.js";

/** @type {import("../../src/core/registry.js").TableModel} */
const table = {
  kind: "table",
  title: "Hareketler",
  columns: [
    { key: "account", header: "Cari", type: "text", align: "left" },
    { key: "date", header: "Tarih", type: "date", align: "left" },
    { key: "debit", header: "Borç", type: "debit", align: "right" },
    { key: "credit", header: "Alacak", type: "credit", align: "right" },
  ],
  rows: [
    {
      kind: "group",
      level: 0,
      label: "Cari: Acme",
      cells: [{ text: "Cari: Acme" }, { text: "" }, { text: "" }, { text: "" }],
    },
    {
      kind: "row",
      level: 1,
      cells: [{ text: "Acme" }, { text: "01.01.2026", value: "2026-01-01" }, {
        text: "₺100,00",
        value: 100,
        align: "right",
      }, { text: "", value: null, align: "right" }],
    },
    {
      kind: "row",
      level: 1,
      cells: [{ text: "Acme" }, { text: "02.01.2026", value: "2026-01-02" }, {
        text: "",
        value: null,
        align: "right",
      }, { text: "₺40,50", value: "40.5", align: "right", classes: ["cc-credit"] }],
    },
    {
      kind: "subtotal",
      level: 0,
      label: "Ara toplam – Acme",
      cells: [{ text: "Ara toplam – Acme" }, { text: "" }, {
        text: "₺100,00",
        value: 100,
        align: "right",
      }, { text: "₺40,50", value: 40.5, align: "right" }],
    },
    {
      kind: "total",
      level: 0,
      label: "Genel toplam",
      cells: [{ text: "Genel toplam" }, { text: "" }, {
        text: "₺100,00",
        value: 100,
        align: "right",
      }, { text: "₺40,50", value: 40.5, align: "right" }],
    },
  ],
};

/** @returns {import("../../src/reports/component.js").ReportModel} */
const model = () => ({
  header: {
    title: "Cari Ekstre",
    subtitle: "Acme Tekstil",
    company: { name: "Codlook Chart A.Ş.", taxOffice: "Kadıköy", taxId: "1234567890" },
    meta: [{ label: "Rapor tarihi", value: "24.12.2026" }, {
      label: "Dönem",
      value: "01.01.2026 – 31.01.2026",
    }],
  },
  page: { size: "A4", orientation: "landscape", margins: 10 },
  sections: [
    { kind: "text", text: "Giriş <notu>", as: "p" },
    {
      kind: "group",
      layout: "row",
      items: [{ kind: "stat", title: "Bakiye", text: "₺59,50", value: 59.5 }, {
        kind: "stat",
        title: "Adet",
        text: "2",
      }],
    },
    { ...table, sectionTitle: "Hareketler", pageBreak: "before" },
    {
      kind: "image",
      title: "Grafik",
      dataUrl: "data:image/png;base64,iVBORw0KGgo=",
      width: 800,
      height: 400,
    },
  ],
  footer: { left: "{{ title }}", right: "Sayfa {{ page }} / {{ pages }}" },
  pageHeader: {},
  watermark: "TASLAK",
  locale: "tr-TR",
  dateText: "24.12.2026",
  colors: {
    primary: "#2563eb",
    text: "#0f172a",
    muted: "#64748b",
    border: "#e2e8f0",
    surface: "#f1f5f9",
    positive: "#15803d",
    negative: "#b91c1c",
  },
  fontFamily: "system-ui",
  fontSize: 10,
  currency: "TRY",
});

test("pageGeometry resolves sizes, orientation and margins in mm", () => {
  const a4 = pageGeometry({});
  assert.equal(a4.size, "A4");
  assert.equal(a4.width, 210);
  assert.equal(a4.contentWidth, 180);
  const land = pageGeometry({
    size: "A3",
    orientation: "landscape",
    margins: { top: 5, left: 20 },
  });
  assert.equal(land.width, 420);
  assert.equal(land.height, 297);
  assert.deepEqual(land.margins, { top: 5, right: 15, bottom: 15, left: 20 });
  assert.equal(land.contentWidth, 385);
  assert.equal(pageGeometry({ size: "Letter" }).height, 279.4);
  assert.equal(pageGeometry({ size: "Nope" }).size, "A4");
});

test("describeFilters produces readable Turkish summaries", () => {
  const text = describeFilters(
    {
      and: [
        { field: "account", value: "Acme" },
        { field: "date", op: "between", value: ["2026-01-01", "2026-01-31"] },
        { field: "status", op: "in", value: ["open", "partial"] },
        { field: "paid", op: "isFalse" },
        { or: [{ field: "amount", op: "gt", value: 1000 }, { expr: "qty > 5" }] },
      ],
    },
    { labels: { account: "Cari", date: "Tarih" }, locale: "tr-TR" },
  );
  assert.equal(
    text,
    "Cari = Acme ve Tarih: 01.01.2026 – 31.01.2026 ve status ∈ {open, partial} ve paid hayır ve (amount > 1.000 veya qty > 5)",
  );
  assert.equal(describeFilters(undefined), "");
  assert.equal(describeFilters([{ not: { field: "a", op: "isNull" } }]), "değil (a boş)");
});

test("periodText and runningText", () => {
  assert.equal(
    periodText({ from: "2026-01-01", to: "2026-01-31" }, "tr-TR"),
    "01.01.2026 – 31.01.2026",
  );
  assert.equal(periodText({ from: "2026-01-01" }, "tr-TR"), "01.01.2026 itibarıyla");
  assert.equal(periodText({ label: "Ocak 2026" }), "Ocak 2026");
  assert.equal(periodText(undefined), "");
  assert.equal(
    runningText("Sayfa {{ page }} / {{pages}} – {{ title }}", {
      page: 2,
      pages: 5,
      date: "x",
      title: "R",
    }),
    "Sayfa 2 / 5 – R",
  );
  assert.equal(runningText("{{ nope }}", { page: 1, pages: 1, date: "", title: "" }), "");
  assert.equal(runningText(undefined, { page: 1, pages: 1, date: "", title: "" }), "");
});

test("headerModel builds date, period, currency, filters and custom meta", () => {
  const h = headerModel(
    {
      title: "R",
      date: "2026-12-24",
      period: { from: "2026-01-01", to: "2026-01-31" },
      currency: "TRY",
      filters: [{ field: "account", value: "Acme" }],
      meta: [{ label: "Şube", value: "Merkez" }],
      company: { name: "X" },
    },
    { locale: "tr-TR", labels: { account: "Cari" } },
  );
  assert.deepEqual(h.meta.map((m) => m.label), [
    "Rapor tarihi",
    "Dönem",
    "Para birimi",
    "Filtreler",
    "Şube",
  ]);
  assert.equal(h.meta[0].value, "24.12.2026");
  assert.equal(h.meta[3].value, "Cari = Acme");
  assert.equal(h.company.name, "X");
  const none = headerModel({ title: "R", date: false, filtersSummary: false }, {
    filters: [{ field: "a", value: 1 }],
  });
  assert.deepEqual(none.meta, []);
  const custom = headerModel({ title: "R", date: false, filtersSummary: "Sadece açık" }, {});
  assert.equal(custom.meta[0].value, "Sadece açık");
  const today = headerModel({ title: "R" }, { now: new Date(2026, 0, 2), locale: "tr-TR" });
  assert.equal(today.meta[0].value, "02.01.2026");
});

test("distributeWidths, tableToCsv, collectTables, columnLetter, numberFormat", () => {
  const w = distributeWidths(table.columns, 500);
  assert.close(w.reduce((a, b) => a + b, 0), 500);
  assert.ok(w[0] > w[2]);
  const csv = tableToCsv(table);
  assert.equal(csv.split("\n")[0], "Cari;Tarih;Borç;Alacak");
  assert.equal(csv.split("\n")[2], "Acme;01.01.2026;₺100,00;");
  assert.equal(
    tableToCsv({ ...table, rows: [{ kind: "row", level: 0, cells: [{ text: 'a;"b"' }] }] }, ";")
      .split("\n")[1],
    '"a;""b"""',
  );
  assert.equal(collectTables(model().sections).length, 1);
  assert.equal(
    collectTables([{
      kind: "group",
      layout: "row",
      items: [table, { kind: "group", layout: "column", items: [table] }],
    }]).length,
    2,
  );
  assert.equal(columnLetter(1), "A");
  assert.equal(columnLetter(26), "Z");
  assert.equal(columnLetter(28), "AB");
  assert.equal(numberFormat("currency", undefined, "TRY"), '#,##0.00 "₺";[Red]-#,##0.00 "₺"');
  assert.equal(numberFormat("currency", { currency: "USD" }, "TRY")?.includes("$"), true);
  assert.equal(numberFormat("percent", undefined, "TRY"), "0.00%");
  assert.equal(numberFormat("date", undefined, "TRY"), "dd.mm.yyyy");
  assert.equal(numberFormat("text", undefined, "TRY"), undefined);
});

test("buildHtml renders a self-contained printable document", () => {
  const html = buildHtml(model());
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes("@page { size: A4 landscape; margin: 10mm 10mm 10mm 10mm; }"));
  assert.ok(html.includes("<h1>Cari Ekstre</h1>"));
  assert.ok(html.includes("Kadıköy V.D. 1234567890"));
  assert.ok(html.includes("Giriş &lt;notu&gt;"), "text is escaped");
  assert.ok(html.includes('class="cc-rp-section cc-rp-break-before"'));
  assert.ok(html.includes("<h3>Hareketler</h3>"));
  assert.ok(html.includes('<tr class="g"><td colspan="4"'));
  assert.ok(html.includes('<tr class="t">'));
  assert.ok(html.includes('class="r cc-credit"'));
  assert.ok(html.includes('<img class="cc-rp-chart" src="data:image/png;base64,iVBORw0KGgo="'));
  assert.ok(html.includes('cc-rp-wm">TASLAK'));
  assert.ok(html.includes("<span>Cari Ekstre</span>") && html.includes("Sayfa 1 / 1"));
  assert.ok(html.includes("cc-rp-stat"));
});

test("buildPdfDefinition maps page, header, sections, tables and running footer", () => {
  const def = buildPdfDefinition(model());
  assert.equal(def.pageSize, "A4");
  assert.equal(def.pageOrientation, "landscape");
  assert.close(def.pageMargins[0], 28.3464566929, 1e-6);
  assert.equal(def.defaultStyle.font, "Roboto");
  assert.equal(def.watermark.text, "TASLAK");
  assert.equal(def.content[0].columns[0].stack[0].text, "Cari Ekstre");
  const meta = def.content[2];
  assert.equal(meta.table.body.length, 2);
  const sections = def.content.slice(3);
  assert.equal(sections.length, 4);
  assert.equal(sections[0].stack[0].text, "Giriş <notu>");
  assert.equal(sections[1].stack[0].columns.length, 2);
  const tbl = sections[2];
  assert.equal(tbl.pageBreak, "before");
  assert.equal(tbl.stack[0].text, "Hareketler");
  const t = tbl.stack[1].stack.find((/** @type {any} */ n) => n.table).table;
  assert.equal(t.headerRows, 1);
  assert.equal(t.dontBreakRows, true);
  assert.equal(t.widths.length, 4);
  assert.equal(t.body.length, 6);
  assert.equal(t.body[1][0].colSpan, 4);
  assert.equal(t.body[1][0].style, "group");
  assert.equal(t.body[5][0].style, "total");
  assert.equal(t.body[2][2].alignment, "right");
  const img = sections[3].stack[0].stack[1];
  assert.ok(img.width <= (297 - 20) * 72 / 25.4 + 1);
  assert.equal(Math.round(img.height / img.width * 100), 50);
  const foot = def.footer(2, 7);
  assert.equal(foot.columns[0].text, "Cari Ekstre");
  assert.equal(foot.columns[2].text, "Sayfa 2 / 7");
  assert.equal(def.header(1, 1), null);
});

test("buildWorkbookModel produces typed cells, formats, outline levels and SUBTOTAL formulas", () => {
  const wb = buildWorkbookModel(model());
  assert.equal(wb.sheets.length, 1);
  const s = wb.sheets[0];
  assert.equal(s.name, "Hareketler");
  assert.equal(s.headerRowIndex, 6); // report title + table title + 2 meta + blank
  assert.equal(s.columns[2].numFmt, '#,##0.00 "₺";[Red]-#,##0.00 "₺"');
  assert.equal(s.columns[1].numFmt, "dd.mm.yyyy");
  assert.equal(s.rows[0].kind, "group");
  assert.equal(s.rows[0].cells[0].fill, "F1F5F9");
  assert.equal(s.rows[1].outlineLevel, 1);
  assert.equal(s.rows[1].cells[2].value, 100);
  assert.ok(s.rows[1].cells[1].value instanceof Date);
  assert.equal(s.rows[2].cells[3].value, 40.5);
  assert.equal(s.rows[3].kind, "subtotal");
  assert.equal(s.rows[3].cells[2].formula, "SUBTOTAL(9,C8:C9)");
  assert.equal(s.rows[4].cells[3].formula, "SUBTOTAL(9,D7:D10)");
  assert.equal(s.rows[4].cells[0].formula, undefined);
  assert.equal(s.rows[4].cells[3].bold, true);
  const empty = buildWorkbookModel({ ...model(), sections: [] });
  assert.equal(empty.sheets[0].name, "Rapor");
  const dup = buildWorkbookModel({
    ...model(),
    sections: [table, table, { ...table, title: "Çok/Uzun:Bir*Başlık?[x] ve devamı burada" }],
  });
  assert.deepEqual(dup.sheets.map((x) => x.name), [
    "Hareketler",
    "Hareketler (2)",
    "Çok Uzun Bir Başlık  x  ve d",
  ]);
});

test("templates return valid report specs and their pipelines run", () => {
  const rows = [
    {
      date: "2026-01-05",
      doc: "F1",
      account: "Acme",
      customer: "Acme",
      product: "Kumaş",
      quantity: 2,
      amount: 100,
      debit: 100,
      credit: null,
      balance: 100,
      dueDate: "2026-01-20",
      net: 100,
      vatRate: 20,
      vat: 20,
      total: 120,
      inflow: 100,
      outflow: null,
      warehouse: "Merkez",
      sku: "S1",
      unitCost: 10,
      method: "Havale",
    },
    {
      date: "2026-02-10",
      doc: "F2",
      account: "Beta",
      customer: "Beta",
      product: "Un",
      quantity: 1,
      amount: 50,
      debit: null,
      credit: 50,
      balance: 50,
      dueDate: "2026-03-01",
      net: 50,
      vatRate: 10,
      vat: 5,
      total: 55,
      inflow: null,
      outflow: 50,
      warehouse: "Depo 2",
      sku: "S2",
      unitCost: 4,
      method: "Nakit",
    },
  ];
  const specs = [
    ledgerStatement({ account: "Acme", rows, opening: 10 }),
    balanceReport({ rows }),
    agingReport({ rows, asOf: "2026-02-15" }),
    vatReport({ rows }),
    salesReport({ rows }),
    profitLossReport({
      income: [{ group: "Satış", description: "Kumaş", amount: 100 }],
      expenses: [{ group: "Kira", description: "Ocak", amount: 30 }],
    }),
    cashBookReport({ rows, name: "Merkez kasa", opening: 5 }),
    stockReport({ rows }),
    executiveSummary({
      data: rows,
      stats: [{ title: "Ciro", field: "amount", fn: "sum", format: "currency" }],
      charts: [{ chart: "bar", xField: "customer", yField: "amount" }],
      tables: [{ data: rows, columns: [{ field: "doc" }] }],
    }),
  ];
  for (const spec of specs) {
    assert.equal(spec.type, "report");
    const problems = validate(reportSchema, spec);
    assert.deepEqual(problems, [], `${spec.title}: ${JSON.stringify(problems)}`);
    assert.ok(spec.components.length >= 1, spec.title);
  }
  // Aging buckets are computed by core expressions only.
  const aging = agingReport({ rows, asOf: "2026-02-15" });
  const tbl = /** @type {any} */ (aging.components[1]);
  const result = runPipeline(rows, tbl);
  assert.deepEqual(result.groups?.map((g) => g.key), ["0 Vadesi gelmemiş", "1 1-30 gün"]);
  assert.equal(result.allRows[0].overdue, 26);
  assert.equal(result.allRows[1].overdue, -14);
  // Profit/loss stats evaluate through the shared data; VAT report filters validate.
  const pl = profitLossReport({
    income: [{ group: "Satış", description: "A", amount: 100 }],
    expenses: [{ group: "Kira", description: "B", amount: 30 }],
  });
  const incomeTable = /** @type {any} */ (pl.components[1]);
  assert.equal(
    runPipeline(/** @type {any} */ (pl.data), incomeTable).rows.reduce(
      (a, r) => a + Number(r.amount),
      0,
    ),
    100,
  );
});
