// PDF export through pdfmake. `buildPdfDefinition` is a pure transformation of the report model
// into a pdfmake document definition (unit tested under Deno); `renderPdf` loads the vendored
// pdfmake build + Roboto fonts (Turkish glyphs included) and returns a Blob.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { loadVendorScript } from "../core/vendor.js";
import { distributeWidths, mmToPt, pageGeometry, runningText } from "./model.js";

/** @typedef {import("./component.js").ReportModel} ReportModel */
/** @typedef {Record<string, any>} PdfNode */

/**
 * @param {ReportModel} model
 * @returns {Record<string, any>} pdfmake document definition
 */
export function buildPdfDefinition(model) {
  const g = pageGeometry(model.page);
  const h = model.header;
  const c = model.colors;
  const base = model.fontSize;
  /** @type {PdfNode[]} */
  const content = [];

  // Header band
  /** @type {PdfNode[]} */
  const headCols = [];
  if (h.logo && /^data:image\/(png|jpe?g);base64,/i.test(h.logo)) {
    headCols.push({ image: h.logo, fit: [110, 44], margin: [0, 0, 12, 0], width: "auto" });
  }
  headCols.push({
    width: "*",
    stack: [
      { text: h.title, style: "title" },
      ...(h.subtitle ? [{ text: h.subtitle, style: "subtitle" }] : []),
    ],
  });
  const company = [
    h.company.name,
    h.company.address,
    h.company.taxOffice && h.company.taxId
      ? `${h.company.taxOffice} V.D. ${h.company.taxId}`
      : h.company.taxId,
    h.company.phone,
    h.company.email,
  ].filter(Boolean);
  if (company.length) {
    headCols.push({
      width: "auto",
      stack: company.map((t) => ({ text: String(t), style: "company" })),
      alignment: "right",
    });
  }
  content.push({ columns: headCols, columnGap: 8 });
  content.push({
    canvas: [{
      type: "line",
      x1: 0,
      y1: 4,
      x2: mmToPt(g.contentWidth),
      y2: 4,
      lineWidth: 1.2,
      lineColor: c.primary,
    }],
    margin: [0, 0, 0, 8],
  });
  if (h.meta.length) {
    content.push({
      table: {
        widths: ["auto", "*"],
        body: h.meta.map((
          m,
        ) => [{ text: m.label, style: "metaLabel" }, { text: m.value, style: "meta" }]),
      },
      layout: "noBorders",
      margin: [0, 0, 0, 10],
    });
  }

  for (const s of model.sections) {
    const node = renderNode(s, g.contentWidth, base, c);
    if (!node) continue;
    const wrapped = /** @type {PdfNode} */ ({ stack: [], margin: [0, 0, 0, 10] });
    if (s.sectionTitle) wrapped.stack.push({ text: s.sectionTitle, style: "h3" });
    wrapped.stack.push(node);
    if (s.pageBreak === "before") wrapped.pageBreak = "before";
    if (s.pageBreak === "after") wrapped.pageBreak = "after";
    if (s.pageBreak === "avoid") wrapped.unbreakable = true;
    content.push(wrapped);
  }

  const runVars = (/** @type {number} */ page, /** @type {number} */ pages) => ({
    page,
    pages,
    date: model.dateText,
    title: h.title,
  });
  const band = (
    /** @type {{ left?: string, center?: string, right?: string }} */ t,
    /** @type {number} */ page,
    /** @type {number} */ pages,
    /** @type {boolean} */ top,
  ) => {
    const v = runVars(page, pages);
    const texts = [runningText(t.left, v), runningText(t.center, v), runningText(t.right, v)];
    if (!texts.some(Boolean)) return null;
    return {
      columns: [
        { text: texts[0], alignment: "left", width: "*" },
        { text: texts[1], alignment: "center", width: "*" },
        { text: texts[2], alignment: "right", width: "*" },
      ],
      style: "running",
      margin: [
        mmToPt(g.margins.left),
        top ? mmToPt(g.margins.top) / 2 - 4 : mmToPt(g.margins.bottom) / 2 - 4,
        mmToPt(g.margins.right),
        0,
      ],
    };
  };

  /** @type {Record<string, any>} */
  const def = {
    pageSize: g.size.toUpperCase() === "LETTER"
      ? "LETTER"
      : g.size.toUpperCase() === "LEGAL"
      ? "LEGAL"
      : g.size,
    pageOrientation: g.orientation,
    pageMargins: [
      mmToPt(g.margins.left),
      mmToPt(g.margins.top),
      mmToPt(g.margins.right),
      mmToPt(g.margins.bottom),
    ],
    info: { title: h.title, creator: "Codlook Chart" },
    defaultStyle: { font: "Roboto", fontSize: base, color: c.text, lineHeight: 1.15 },
    styles: {
      title: { fontSize: base + 8, bold: true },
      subtitle: { fontSize: base + 1, color: c.muted, margin: [0, 2, 0, 0] },
      company: { fontSize: base - 1, color: c.muted },
      metaLabel: { fontSize: base - 1, color: c.muted },
      meta: { fontSize: base - 1 },
      h3: { fontSize: base + 2, bold: true, margin: [0, 4, 0, 4] },
      sub: { fontSize: base - 1, color: c.muted, margin: [0, 0, 0, 4] },
      th: { bold: true, fillColor: c.surface, fontSize: base - 1 },
      td: { fontSize: base - 1 },
      group: { bold: true, fillColor: c.surface, fontSize: base - 1 },
      subtotal: { bold: true, fontSize: base - 1 },
      total: { bold: true, fontSize: base - 1 },
      stat: { fontSize: base + 6, bold: true },
      statLabel: { fontSize: base - 1, color: c.muted },
      running: { fontSize: base - 2, color: c.muted },
    },
    content,
    header: (/** @type {number} */ page, /** @type {number} */ pages) =>
      band(model.pageHeader, page, pages, true),
    footer: (/** @type {number} */ page, /** @type {number} */ pages) =>
      band(model.footer, page, pages, false),
  };
  if (model.watermark) {
    def.watermark = {
      text: model.watermark,
      color: c.muted,
      opacity: 0.08,
      bold: true,
      angle: -30,
    };
  }
  return def;
}

/**
 * @param {import("../core/registry.js").ExportModel} m
 * @param {number} widthMm Available width in millimetres.
 * @param {number} base Base font size.
 * @param {Record<string, string>} c Colors.
 * @returns {PdfNode|null}
 */
export function renderNode(m, widthMm, base, c) {
  switch (m.kind) {
    case "text": {
      const size = m.as === "h1"
        ? base + 8
        : m.as === "h2"
        ? base + 5
        : m.as === "h3"
        ? base + 2
        : m.as === "small"
        ? base - 2
        : base;
      return {
        text: m.text,
        fontSize: size,
        bold: /^h[1-3]$/.test(m.as ?? ""),
        alignment: m.align ?? "left",
      };
    }
    case "html":
      return { text: m.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() };
    case "stat":
      return {
        table: {
          widths: ["auto"],
          body: [[{
            stack: [
              ...(m.title ? [{ text: m.title, style: "statLabel" }] : []),
              { text: m.text, style: "stat" },
              ...(m.label ? [{ text: m.label, style: "statLabel" }] : []),
              ...(m.delta ? [{ text: m.delta, style: "statLabel" }] : []),
            ],
            margin: [8, 6, 8, 6],
          }]],
        },
        layout: {
          hLineColor: () => c.border,
          vLineColor: () => c.border,
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
        },
      };
    case "image": {
      const maxW = mmToPt(widthMm);
      const scale = Math.min(1, maxW / Math.max(1, m.width));
      return {
        stack: [
          ...(m.title ? [{ text: m.title, style: "h3" }] : []),
          {
            image: m.dataUrl,
            width: Math.round(m.width * scale),
            height: Math.round(m.height * scale),
          },
        ],
      };
    }
    case "group": {
      const items = m.items.map((i) =>
        renderNode(i, m.layout === "row" ? widthMm / Math.max(1, m.items.length) : widthMm, base, c)
      ).filter(Boolean);
      const body = m.layout === "row" ? { columns: items, columnGap: 10 } : { stack: items };
      return m.title ? { stack: [{ text: m.title, style: "h3" }, body] } : body;
    }
    case "table":
      return renderTable(m, widthMm, c);
    default:
      return null;
  }
}

/**
 * @param {import("../core/registry.js").TableModel} t
 * @param {number} widthMm
 * @param {Record<string, string>} c
 */
function renderTable(t, widthMm, c) {
  const widths = distributeWidths(t.columns, mmToPt(widthMm));
  const n = t.columns.length;
  /** @type {PdfNode[][]} */
  const body = [
    t.columns.map((col) => ({ text: col.header, style: "th", alignment: col.align ?? "left" })),
  ];
  for (const r of t.rows) {
    if (r.kind === "group") {
      body.push([
        { text: r.label ?? "", style: "group", colSpan: n, margin: [r.level * 8, 0, 0, 0] },
        ...Array.from({ length: n - 1 }, () => ({ text: "" })),
      ]);
      continue;
    }
    const style = r.kind === "subtotal" ? "subtotal" : r.kind === "total" ? "total" : "td";
    body.push(r.cells.map((cell, i) => {
      const color = cell.classes?.includes("cc-negative")
        ? c.negative
        : cell.classes?.includes("cc-positive")
        ? c.positive
        : undefined;
      return {
        text: cell.text,
        style,
        alignment: cell.align ?? "left",
        color,
        margin: i === 0 && r.level ? [r.level * 8, 0, 0, 0] : undefined,
      };
    }));
  }
  const rowKinds = ["header", ...t.rows.map((r) => r.kind)];
  return {
    stack: [
      ...(t.title ? [{ text: t.title, style: "h3" }] : []),
      ...(t.subtitle ? [{ text: t.subtitle, style: "sub" }] : []),
      {
        table: { headerRows: 1, widths, body, dontBreakRows: true },
        layout: {
          hLineWidth: (
            /** @type {number} */ i,
          ) => (i === 0 || i === 1
            ? 0.8
            : rowKinds[i - 1] === "total"
            ? 1.2
            : rowKinds[i] === "total"
            ? 1
            : 0.3),
          vLineWidth: () => 0,
          hLineColor: (
            /** @type {number} */ i,
          ) => (i <= 1 || rowKinds[i] === "total" || rowKinds[i - 1] === "total"
            ? c.text
            : c.border),
          paddingTop: () => 3,
          paddingBottom: () => 3,
          paddingLeft: () => 4,
          paddingRight: () => 4,
        },
      },
    ],
  };
}

/** @type {Promise<any>|null} */
let pdfMakePromise = null;

/** Loads pdfmake and its font files once. */
export function loadPdfMake() {
  if (!pdfMakePromise) {
    pdfMakePromise = (async () => {
      await loadVendorScript("pdfmake/pdfmake.min.js");
      await loadVendorScript("pdfmake/vfs_fonts.js");
      const pm = /** @type {any} */ (globalThis).pdfMake;
      if (!pm) throw new CodlookChartError(ErrorCodes.EXPORT_FAILED, "pdfmake did not load");
      return pm;
    })().catch((err) => {
      pdfMakePromise = null;
      throw err;
    });
  }
  return pdfMakePromise;
}

/**
 * Renders a document definition to a PDF Blob.
 * @param {Record<string, any>} definition
 * @returns {Promise<Blob>}
 */
export async function renderPdf(definition) {
  const pm = await loadPdfMake();
  const doc = pm.createPdf(definition);
  const blob = await doc.getBlob();
  if (!(blob instanceof Blob)) {
    throw new CodlookChartError(ErrorCodes.EXPORT_FAILED, "pdfmake returned no blob");
  }
  return blob;
}
