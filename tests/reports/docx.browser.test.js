import { assert, test } from "../harness.js";
import { buildDocxModel, renderDocx } from "../../src/reports/docx.js";

// 1×1 red PNG.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

/** @returns {import("../../src/reports/component.js").ReportModel} */
const model = () => ({
  header: {
    title: "Satış Raporu",
    subtitle: "Ocak 2026",
    logo: PNG,
    company: { name: "Codlook VIZ A.Ş.", phone: "+90 212 000 00 00" },
    meta: [{ label: "Rapor tarihi", value: "15.01.2026" }],
  },
  page: { size: "A4", orientation: "portrait", margins: { top: 20, left: 15 } },
  sections: [
    { kind: "text", text: "Özet", as: "h2" },
    {
      kind: "group",
      layout: "row",
      items: [{ kind: "stat", title: "Toplam", text: "₺1.250,00" }, {
        kind: "stat",
        title: "Adet",
        text: "3",
        delta: "+%12",
      }],
    },
    {
      kind: "table",
      title: "Kalemler",
      sectionTitle: "Detay",
      pageBreak: "before",
      columns: [
        { key: "name", header: "Ürün", type: "text" },
        { key: "qty", header: "Adet", type: "integer", align: "right" },
        { key: "total", header: "Tutar", type: "currency", align: "right" },
      ],
      rows: [
        {
          kind: "group",
          level: 0,
          label: "Grup A",
          cells: [{ text: "Grup A" }, { text: "" }, { text: "" }],
        },
        {
          kind: "row",
          level: 1,
          cells: [{ text: "Kalem" }, { text: "2", align: "right" }, {
            text: "-₺50,00",
            align: "right",
            classes: ["cv-negative"],
          }],
        },
        {
          kind: "total",
          level: 0,
          cells: [{ text: "Toplam" }, { text: "2", align: "right" }, {
            text: "-₺50,00",
            align: "right",
          }],
        },
      ],
    },
    { kind: "image", title: "Grafik", dataUrl: PNG, width: 600, height: 300 },
  ],
  footer: { left: "{{ title }}", right: "Sayfa {{ page }} / {{ pages }}" },
  pageHeader: { center: "{{ date }}" },
  watermark: "TASLAK",
  locale: "tr-TR",
  dateText: "15.01.2026",
  colors: {
    primary: "#2563eb",
    text: "#0f172a",
    muted: "#64748b",
    border: "#e2e8f0",
    surface: "#f1f5f9",
    positive: "#15803d",
    negative: "#b91c1c",
  },
  fontFamily: "Arial",
  fontSize: 10,
});

test.browser("renderDocx writes a Word document (ZIP container) from the report model", async () => {
  const blob = await renderDocx(model());
  assert.ok(blob instanceof Blob, "returns a Blob");
  assert.equal(
    blob.type,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.ok(blob.size > 1024, `document is ${blob.size} bytes`);
  const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  assert.deepEqual([...head.slice(0, 2)], [0x50, 0x4b], "ZIP signature PK");
});

test.browser("renderDocx accepts a prebuilt document model and embeds page-number fields", async () => {
  const doc = buildDocxModel(model());
  const blob = await renderDocx(doc);
  assert.ok(blob.size > 1024);
  // The ZIP stores document.xml deflated, so the field codes are not visible as plain text; the
  // model itself must carry them for the renderer.
  assert.deepEqual(
    doc.footer?.right.filter((p) => p.kind === "field").map((p) =>
      p.kind === "field" ? p.field : ""
    ),
    ["page", "pages"],
  );
});

test.browser("renderDocx rejects non-raster images with EXPORT_FAILED", async () => {
  const m = model();
  m.sections = [{
    kind: "image",
    dataUrl: "data:image/svg+xml;utf8,<svg/>",
    width: 10,
    height: 10,
  }];
  let code = "";
  try {
    await renderDocx(m);
  } catch (err) {
    code = /** @type {any} */ (err).code;
  }
  assert.equal(code, "EXPORT_FAILED");
});
