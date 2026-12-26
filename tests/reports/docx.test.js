import { assert, test } from "../harness.js";
import { buildDocxModel, runningParts, wordFont } from "../../src/reports/docx.js";

/** @type {import("../../src/core/registry.js").TableModel} */
const table = {
  kind: "table",
  title: "Hareketler",
  subtitle: "Ocak",
  columns: [
    { key: "account", header: "Cari", type: "text", align: "left" },
    { key: "date", header: "Tarih", type: "date", align: "left" },
    { key: "debit", header: "Borç", type: "debit", align: "right" },
    { key: "balance", header: "Bakiye", type: "balance", align: "right" },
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
      }, { text: "-₺40,50", value: -40.5, align: "right", classes: ["cv-negative"] }],
    },
    {
      kind: "row",
      level: 1,
      cells: [{ text: "Acme" }, { text: "02.01.2026", value: "2026-01-02" }, {
        text: "₺10,00",
        value: 10,
        align: "right",
      }, { text: "₺12,00", value: 12, align: "right", classes: ["cv-positive"] }],
    },
    {
      kind: "subtotal",
      level: 0,
      label: "Ara toplam – Acme",
      cells: [{ text: "Ara toplam – Acme" }, { text: "" }, {
        text: "₺110,00",
        value: 110,
        align: "right",
      }, { text: "-₺28,50", value: -28.5, align: "right" }],
    },
    {
      kind: "total",
      level: 0,
      label: "Genel toplam",
      cells: [{ text: "Genel toplam" }, { text: "" }, {
        text: "₺110,00",
        value: 110,
        align: "right",
      }, { text: "-₺28,50", value: -28.5, align: "right" }],
    },
  ],
};

/** @returns {import("../../src/reports/component.js").ReportModel} */
const model = () => ({
  header: {
    title: "Cari Ekstre",
    subtitle: "Acme Tekstil",
    company: { name: "Codlook VIZ A.Ş.", taxOffice: "Kadıköy", taxId: "1234567890" },
    meta: [{ label: "Rapor tarihi", value: "24.12.2026" }, {
      label: "Dönem",
      value: "01.01.2026 – 31.01.2026",
    }],
  },
  page: { size: "A4", orientation: "landscape", margins: 10 },
  sections: [
    { kind: "text", text: "Giriş <notu>", as: "h2", align: "center" },
    { kind: "html", html: "<p>Zengin <b>metin</b></p>" },
    {
      kind: "group",
      layout: "row",
      items: [{ kind: "stat", title: "Bakiye", text: "₺59,50", value: 59.5, delta: "+%5" }, {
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
      width: 1600,
      height: 800,
    },
  ],
  footer: { left: "{{ title }}", right: "Sayfa {{ page }} / {{ pages }}" },
  pageHeader: { center: "{{ date }}" },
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
  fontFamily: "system-ui, 'Segoe UI', sans-serif",
  fontSize: 10,
  currency: "TRY",
});

/**
 * @template {import("../../src/reports/docx.js").DocxBlock["kind"]} K
 * @param {import("../../src/reports/docx.js").DocxBlock[]} blocks
 * @param {K} kind
 * @returns {Extract<import("../../src/reports/docx.js").DocxBlock, { kind: K }>[]}
 */
const ofKind = (blocks, kind) => /** @type {any} */ (blocks.filter((b) => b.kind === kind));

test("buildDocxModel: page setup, fonts and running bands with page-number fields", () => {
  const doc = buildDocxModel(model());
  assert.equal(doc.title, "Cari Ekstre");
  assert.equal(doc.page.size, "A4");
  assert.equal(doc.page.orientation, "landscape");
  assert.equal(doc.page.width, 297);
  assert.deepEqual(doc.page.margins, { top: 10, right: 10, bottom: 10, left: 10 });
  assert.equal(doc.page.contentWidth, 277);
  assert.deepEqual(doc.font, { family: "Segoe UI", size: 10, color: "#0f172a" });
  assert.equal(doc.watermark, "TASLAK");
  assert.deepEqual(doc.header, {
    left: [],
    center: [{ kind: "text", text: "24.12.2026" }],
    right: [],
  });
  assert.deepEqual(doc.footer?.left, [{ kind: "text", text: "Cari Ekstre" }]);
  assert.deepEqual(doc.footer?.right, [
    { kind: "text", text: "Sayfa " },
    { kind: "field", field: "page" },
    { kind: "text", text: " / " },
    { kind: "field", field: "pages" },
  ]);
  const plain = buildDocxModel({ ...model(), footer: {}, pageHeader: {}, watermark: undefined });
  assert.equal(plain.header, null);
  assert.equal(plain.footer, null);
  assert.equal(plain.watermark, undefined);
});

test("buildDocxModel: title block, company column and meta lines", () => {
  const doc = buildDocxModel(model());
  const head = doc.blocks[0];
  assert.equal(head.kind, "columns");
  if (head.kind !== "columns") return;
  assert.equal(head.items.length, 2);
  const title = head.items[0][0];
  assert.equal(title.kind, "paragraph");
  if (title.kind === "paragraph") {
    assert.deepEqual(title.runs, [{ text: "Cari Ekstre", bold: true, size: 18 }]);
  }
  const company = head.items[1].map((b) => b.kind === "paragraph" ? b.runs[0].text : "");
  assert.deepEqual(company, ["Codlook VIZ A.Ş.", "Kadıköy V.D. 1234567890"]);
  const rule = doc.blocks[1];
  assert.ok(rule.kind === "paragraph" && rule.borderBottom === "#2563eb", "primary rule");
  const meta = ofKind(doc.blocks, "paragraph").filter((p) => p.runs[0]?.text.endsWith(": "));
  assert.deepEqual(meta.map((p) => p.runs.map((r) => r.text)), [
    ["Rapor tarihi: ", "24.12.2026"],
    ["Dönem: ", "01.01.2026 – 31.01.2026"],
  ]);
  const noCompany = buildDocxModel({
    ...model(),
    header: { ...model().header, company: {}, logo: "data:image/png;base64,iVBORw0KGgo=" },
  });
  assert.equal(noCompany.blocks[0].kind, "image");
  assert.ok(noCompany.blocks[0].kind === "image" && noCompany.blocks[0].fit === true);
  assert.equal(noCompany.blocks[1].kind, "paragraph");
});

test("buildDocxModel: text, html, stat boxes in columns, page break and scaled image", () => {
  const doc = buildDocxModel(model());
  const paragraphs = ofKind(doc.blocks, "paragraph");
  const intro = paragraphs.find((p) => p.runs[0]?.text === "Giriş <notu>");
  assert.ok(intro, "text section kept verbatim (no HTML escaping in Word)");
  assert.equal(intro?.align, "center");
  assert.deepEqual(intro?.runs[0], { text: "Giriş <notu>", size: 15, bold: true });
  assert.ok(paragraphs.some((p) => p.runs[0]?.text === "Zengin metin"), "html tags stripped");
  const cols = ofKind(doc.blocks, "columns");
  assert.equal(cols.length, 2, "header columns + stat row");
  const statRow = cols[1];
  assert.equal(statRow.items.length, 2);
  const box = statRow.items[0][0];
  assert.equal(box.kind, "box");
  if (box.kind === "box") {
    assert.deepEqual(box.blocks.map((p) => p.runs[0].text), ["Bakiye", "₺59,50", "+%5"]);
    assert.equal(box.blocks[1].runs[0].bold, true);
  }
  const breakIndex = doc.blocks.findIndex((b) => b.kind === "pageBreak");
  const titleIndex = doc.blocks.findIndex((b) =>
    b.kind === "paragraph" && b.runs[0]?.text === "Hareketler" && b.keepNext
  );
  assert.ok(breakIndex > 0 && breakIndex < titleIndex, "page break precedes the section title");
  const images = ofKind(doc.blocks, "image");
  assert.equal(images.length, 1);
  // 277 mm of content ≈ 1047 px at 96 dpi: the 1600 px chart is scaled down, aspect kept.
  assert.equal(images[0].width, 1047);
  assert.equal(images[0].height, 523);
  assert.equal(images[0].fit, undefined);
  const first = buildDocxModel({
    ...model(),
    sections: [{ kind: "text", text: "a", pageBreak: "before" }, {
      kind: "text",
      text: "b",
      pageBreak: "after",
    }],
  });
  assert.equal(
    ofKind(first.blocks, "pageBreak").length,
    0,
    "no break before the first or after the last section",
  );
});

test("buildDocxModel: table header shading, group/subtotal/total rows, alignment and sign colours", () => {
  const doc = buildDocxModel(model());
  const tables = ofKind(doc.blocks, "table");
  assert.equal(tables.length, 1);
  const t = tables[0];
  assert.equal(t.widths.length, 4);
  assert.ok(Math.abs(t.widths.reduce((a, b) => a + b, 0) - 277) < 0.001, "widths fill the content");
  assert.deepEqual(t.rows.map((r) => r.kind), [
    "header",
    "group",
    "row",
    "row",
    "subtotal",
    "total",
  ]);
  const header = t.rows[0];
  assert.ok(header.cells.every((c) => c.bold && c.shading === "#f1f5f9"));
  assert.equal(header.cells[2].align, "right");
  const group = t.rows[1];
  assert.equal(group.cells.length, 1);
  assert.deepEqual(group.cells[0], {
    text: "Cari: Acme",
    bold: true,
    shading: "#f1f5f9",
    colSpan: 4,
    indent: 0,
    size: 9,
  });
  const row = t.rows[2];
  assert.equal(row.cells[0].indent, 8, "level-1 rows are indented");
  assert.equal(row.cells[0].bold, undefined);
  assert.equal(row.cells[3].align, "right");
  assert.equal(row.cells[3].color, "#b91c1c", "cv-negative → red");
  assert.equal(t.rows[3].cells[3].color, "#15803d", "cv-positive → green");
  assert.ok(t.rows[4].cells.every((c) => c.bold), "subtotal bold");
  assert.ok(t.rows[5].cells.every((c) => c.bold), "total bold");
  assert.equal(t.rows[5].cells[3].color, undefined);
  const titles = ofKind(doc.blocks, "paragraph").filter((p) =>
    ["Hareketler", "Ocak"].includes(p.runs[0]?.text)
  );
  assert.equal(titles.length, 3, "section title + table title + subtitle");
});

test("buildDocxModel: unknown section kinds and extra keys (banded pages) are skipped", () => {
  const m = /** @type {any} */ (model());
  m.pages = [{ items: [{ kind: "text", x: 0, y: 0, w: 10, h: 5, text: "band" }] }];
  m.sections = [{ kind: "mystery", foo: 1 }, { kind: "text", text: "ok" }];
  const doc = buildDocxModel(m);
  assert.ok(!("pages" in doc), "pages ignored");
  assert.ok(ofKind(doc.blocks, "paragraph").some((p) => p.runs[0]?.text === "ok"));
  assert.ok(!JSON.stringify(doc).includes("band"));
});

test("runningParts and wordFont", () => {
  const vars = { date: "01.01.2026", title: "R" };
  assert.deepEqual(runningParts("{{ title }} – {{ date }}", vars), [{
    kind: "text",
    text: "R – 01.01.2026",
  }]);
  assert.deepEqual(runningParts("{{page}}/{{ pages }}", vars), [
    { kind: "field", field: "page" },
    { kind: "text", text: "/" },
    { kind: "field", field: "pages" },
  ]);
  assert.deepEqual(runningParts("{{ nope }}", vars), []);
  assert.deepEqual(runningParts(undefined, vars), []);
  assert.equal(wordFont("system-ui, -apple-system, 'Segoe UI', Roboto"), "Segoe UI");
  assert.equal(wordFont("Arial"), "Arial");
  assert.equal(wordFont("system-ui, sans-serif"), "Calibri");
  assert.equal(wordFont(""), "Calibri");
});
