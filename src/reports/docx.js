// Word export. `buildDocxModel` turns the report model into a neutral document description
// (page setup, paragraphs, tables, images, running header/footer with page-number fields) that
// is unit tested under Deno; `renderDocx` writes it with the vendored docx build.

import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { loadVendorScript } from "../core/vendor.js";
import { distributeWidths, pageGeometry, runningText } from "./model.js";

/** @typedef {import("./component.js").ReportModel} ReportModel */
/** @typedef {import("../core/registry.js").ExportModel} ExportModel */
/** @typedef {"left"|"center"|"right"} Align */
/** @typedef {{ text: string, bold?: boolean, italics?: boolean, color?: string, size?: number }} DocxRun Size in points. */
/** @typedef {{ kind: "text", text: string }|{ kind: "field", field: "page"|"pages" }} DocxPart */
/** @typedef {{ kind: "paragraph", runs: DocxRun[], align?: Align, spacingBefore?: number, spacingAfter?: number, borderBottom?: string, keepNext?: boolean }} DocxParagraph Spacing in points. */
/** @typedef {{ text: string, bold?: boolean, align?: Align, color?: string, shading?: string, indent?: number, colSpan?: number, size?: number }} DocxCell Indent in points. */
/** @typedef {{ kind: "header"|"row"|"group"|"subtotal"|"total", cells: DocxCell[] }} DocxTableRow */
/** @typedef {{ kind: "table", widths: number[], rows: DocxTableRow[] }} DocxTable Column widths in millimetres. */
/** @typedef {{ kind: "image", dataUrl: string, width: number, height: number, fit?: boolean }} DocxImage Size in px; `fit` scales the natural size into the box. */
/** @typedef {{ kind: "columns", items: DocxBlock[][] }} DocxColumns Side-by-side cells, borderless. */
/** @typedef {{ kind: "box", blocks: DocxParagraph[] }} DocxBox Single bordered cell (KPI card). */
/** @typedef {{ kind: "pageBreak" }} DocxPageBreak */
/** @typedef {DocxParagraph|DocxTable|DocxImage|DocxColumns|DocxBox|DocxPageBreak} DocxBlock */
/** @typedef {{ left: DocxPart[], center: DocxPart[], right: DocxPart[] }} DocxBand */
/**
 * @typedef {Object} DocxModel
 * @property {string} title
 * @property {import("./model.js").PageGeometry} page Millimetres.
 * @property {{ family: string, size: number, color: string }} font Base run (size in points).
 * @property {Record<string, string>} colors
 * @property {DocxBand|null} header
 * @property {DocxBand|null} footer
 * @property {string} [watermark]
 * @property {DocxBlock[]} blocks
 */

const PX_PER_MM = 96 / 25.4;

/**
 * Pure transformation of a report model into the Word document model.
 * @param {ReportModel} model
 * @returns {DocxModel}
 */
export function buildDocxModel(model) {
  const g = pageGeometry(model.page);
  const h = model.header;
  const c = model.colors;
  const base = model.fontSize;
  /** @type {DocxBlock[]} */
  const blocks = [];

  /** @type {DocxBlock[]} */
  const titleCol = [];
  if (h.logo && /^data:image\/(png|jpe?g);base64,/i.test(h.logo)) {
    titleCol.push({ kind: "image", dataUrl: h.logo, width: 110, height: 44, fit: true });
  }
  titleCol.push(para([{ text: h.title, bold: true, size: base + 8 }], { spacingAfter: 2 }));
  if (h.subtitle) titleCol.push(para([{ text: h.subtitle, size: base + 1, color: c.muted }]));
  const company = [
    h.company.name,
    h.company.address,
    h.company.taxOffice && h.company.taxId
      ? `${h.company.taxOffice} V.D. ${h.company.taxId}`
      : h.company.taxId,
    h.company.phone,
    h.company.email,
  ].filter(Boolean).map((t) =>
    para([{ text: String(t), size: base - 1, color: c.muted }], { align: "right" })
  );
  if (company.length) blocks.push({ kind: "columns", items: [titleCol, company] });
  else blocks.push(...titleCol);
  blocks.push(para([{ text: "" }], { borderBottom: c.primary, spacingAfter: 6 }));
  for (const m of h.meta) {
    blocks.push(
      para([{ text: `${m.label}: `, color: c.muted, size: base - 1 }, {
        text: m.value,
        size: base - 1,
      }], { spacingAfter: 0 }),
    );
  }
  if (h.meta.length) blocks.push(para([{ text: "" }], { spacingAfter: 4 }));

  model.sections.forEach((s, i) => {
    if (s.pageBreak === "before" && i > 0) blocks.push({ kind: "pageBreak" });
    if (s.sectionTitle) {
      blocks.push(
        para([{ text: s.sectionTitle, bold: true, size: base + 2 }], {
          spacingBefore: 6,
          spacingAfter: 4,
          keepNext: true,
        }),
      );
    }
    blocks.push(...renderNode(s, g.contentWidth, base, c));
    blocks.push(para([{ text: "" }], { spacingAfter: 6 }));
    if (s.pageBreak === "after" && i < model.sections.length - 1) {
      blocks.push({ kind: "pageBreak" });
    }
  });

  const vars = { date: model.dateText, title: h.title };
  return {
    title: h.title,
    page: g,
    font: { family: wordFont(model.fontFamily), size: base, color: c.text },
    colors: c,
    header: band(model.pageHeader, vars),
    footer: band(model.footer, vars),
    watermark: model.watermark || undefined,
    blocks,
  };
}

/**
 * @param {DocxRun[]} runs
 * @param {Omit<DocxParagraph, "kind"|"runs">} [opts]
 * @returns {DocxParagraph}
 */
function para(runs, opts = {}) {
  return { kind: "paragraph", runs, ...opts };
}

/**
 * Word has no CSS font stacks: pick the first concrete family, falling back to Calibri.
 * @param {string} family
 */
export function wordFont(family) {
  const first = String(family ?? "").split(",").map((f) => f.trim().replace(/^["']|["']$/g, ""))
    .find((f) => f && !/^(system-ui|sans-serif|serif|monospace|ui-|-apple-system)/i.test(f));
  return first ?? "Calibri";
}

/**
 * Splits a running header/footer template into text and page-number field parts.
 * @param {unknown} template
 * @param {{ date: string, title: string }} vars
 * @returns {DocxPart[]}
 */
export function runningParts(template, vars) {
  if (typeof template !== "string" || !template) return [];
  /** @type {DocxPart[]} */
  const out = [];
  for (const piece of template.split(/(\{\{\s*(?:page|pages)\s*\}\})/)) {
    if (!piece) continue;
    const field = /^\{\{\s*(page|pages)\s*\}\}$/.exec(piece);
    if (field) out.push({ kind: "field", field: /** @type {"page"|"pages"} */ (field[1]) });
    else {
      const text = runningText(piece, { page: 0, pages: 0, ...vars });
      if (text) out.push({ kind: "text", text });
    }
  }
  return out;
}

/**
 * @param {{ left?: string, center?: string, right?: string }|undefined} t
 * @param {{ date: string, title: string }} vars
 * @returns {DocxBand|null}
 */
function band(t, vars) {
  if (!t) return null;
  const b = {
    left: runningParts(t.left, vars),
    center: runningParts(t.center, vars),
    right: runningParts(t.right, vars),
  };
  return b.left.length || b.center.length || b.right.length ? b : null;
}

/**
 * @param {ExportModel} m
 * @param {number} widthMm Available width in millimetres.
 * @param {number} base Base font size in points.
 * @param {Record<string, string>} c Colors.
 * @returns {DocxBlock[]}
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
      return [para([{ text: m.text, size, bold: /^h[1-3]$/.test(m.as ?? "") }], {
        align: /** @type {Align} */ (m.align ?? "left"),
      })];
    }
    case "html": {
      const text = m.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      return text ? [para([{ text }])] : [];
    }
    case "stat": {
      /** @type {DocxParagraph[]} */
      const lines = [];
      if (m.title) lines.push(para([{ text: m.title, size: base - 1, color: c.muted }]));
      lines.push(para([{ text: m.text, size: base + 6, bold: true }]));
      if (m.label) lines.push(para([{ text: m.label, size: base - 1, color: c.muted }]));
      if (m.delta) lines.push(para([{ text: m.delta, size: base - 1, color: c.muted }]));
      return [{ kind: "box", blocks: lines }];
    }
    case "image": {
      const maxPx = widthMm * PX_PER_MM;
      const scale = Math.min(1, maxPx / Math.max(1, m.width));
      /** @type {DocxBlock[]} */
      const out = [];
      if (m.title) out.push(para([{ text: m.title, bold: true, size: base + 2 }]));
      out.push({
        kind: "image",
        dataUrl: m.dataUrl,
        width: Math.max(1, Math.round(m.width * scale)),
        height: Math.max(1, Math.round(m.height * scale)),
      });
      return out;
    }
    case "group": {
      /** @type {DocxBlock[]} */
      const out = [];
      if (m.title) out.push(para([{ text: m.title, bold: true, size: base + 2 }]));
      if (m.layout === "row" && m.items.length > 1) {
        const each = widthMm / m.items.length;
        out.push({ kind: "columns", items: m.items.map((i) => renderNode(i, each, base, c)) });
      } else {
        for (const i of m.items) out.push(...renderNode(i, widthMm, base, c));
      }
      return out;
    }
    case "table":
      return renderTable(m, widthMm, base, c);
    default:
      return [];
  }
}

/**
 * @param {import("../core/registry.js").TableModel} t
 * @param {number} widthMm
 * @param {number} base
 * @param {Record<string, string>} c
 * @returns {DocxBlock[]}
 */
function renderTable(t, widthMm, base, c) {
  /** @type {DocxBlock[]} */
  const out = [];
  if (t.title) out.push(para([{ text: t.title, bold: true, size: base + 2 }], { keepNext: true }));
  if (t.subtitle) {
    out.push(para([{ text: t.subtitle, size: base - 1, color: c.muted }], { keepNext: true }));
  }
  const n = t.columns.length;
  const small = base - 1;
  /** @type {DocxTableRow[]} */
  const rows = [{
    kind: "header",
    cells: t.columns.map((col) => ({
      text: col.header,
      bold: true,
      align: col.align ?? "left",
      shading: c.surface,
      size: small,
    })),
  }];
  for (const r of t.rows) {
    if (r.kind === "group") {
      rows.push({
        kind: "group",
        cells: [{
          text: r.label ?? "",
          bold: true,
          shading: c.surface,
          colSpan: n,
          indent: r.level * 8,
          size: small,
        }],
      });
      continue;
    }
    const agg = r.kind === "subtotal" || r.kind === "total";
    rows.push({
      kind: r.kind,
      cells: r.cells.map((cell, i) => {
        /** @type {DocxCell} */
        const out = {
          text: cell.text,
          align: cell.align ?? t.columns[i]?.align ?? "left",
          bold: agg || undefined,
          size: small,
        };
        if (cell.classes?.includes("cv-negative")) out.color = c.negative;
        else if (cell.classes?.includes("cv-positive")) out.color = c.positive;
        if (i === 0 && r.level) out.indent = r.level * 8;
        return out;
      }),
    });
  }
  out.push({ kind: "table", widths: distributeWidths(t.columns, widthMm), rows });
  return out;
}

/* ------------------------------------ rendering ------------------------------------ */

/** @type {Promise<any>|null} */
let docxPromise = null;

/** Loads the vendored docx build once (global `docx`). */
export function loadDocx() {
  if (!docxPromise) {
    docxPromise = loadVendorScript("docx/index.iife.js").then(() => {
      const d = /** @type {any} */ (globalThis).docx;
      if (!d?.Document || !d?.Packer) {
        throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "docx did not load");
      }
      return d;
    }).catch((err) => {
      docxPromise = null;
      throw err;
    });
  }
  return docxPromise;
}

/** `#rrggbb` → `RRGGBB` as Word expects. @param {string|undefined} color @param {string} fallback */
function hex(color, fallback = "000000") {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(color ?? ""));
  if (m) return m[1].toUpperCase();
  const short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(String(color ?? ""));
  return short
    ? (short[1] + short[1] + short[2] + short[2] + short[3] + short[3]).toUpperCase()
    : fallback;
}

/** @param {string} dataUrl */
function decodeDataUrl(dataUrl) {
  const m = /^data:image\/(png|jpe?g|gif|bmp);base64,(.+)$/is.exec(dataUrl);
  if (!m) {
    throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Only PNG/JPEG data URLs can be embedded");
  }
  const binary = atob(m[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const type = m[1].toLowerCase() === "jpeg" ? "jpg" : m[1].toLowerCase();
  return { bytes, type };
}

/**
 * Natural pixel size of an image data URL (used for `fit` images such as the logo).
 * @param {string} dataUrl
 * @returns {Promise<{ width: number, height: number }>}
 */
function measureImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    img.onerror = () =>
      reject(new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Logo image could not be decoded"));
    img.src = dataUrl;
  });
}

/**
 * Writes the document model with docx and returns a .docx Blob.
 * @param {ReportModel|DocxModel} input A report model (converted with `buildDocxModel`) or a prebuilt document model.
 * @returns {Promise<Blob>}
 */
export async function renderDocx(input) {
  const model = "blocks" in input ? input : buildDocxModel(input);
  const d = await loadDocx();
  const g = model.page;
  const twip = (/** @type {number} */ mm) => Math.round(d.convertMillimetersToTwip(mm));
  const pt = (/** @type {number} */ p) => Math.round(p * 20);
  const contentTwip = twip(g.contentWidth);
  const baseColor = hex(model.font.color);
  const borderColor = hex(model.colors.border, "E2E8F0");
  const none = { style: d.BorderStyle.NONE, size: 0, color: "auto" };
  const thin = { style: d.BorderStyle.SINGLE, size: 4, color: borderColor };

  /** @param {DocxRun} r */
  const run = (r) =>
    new d.TextRun({
      text: r.text,
      bold: r.bold,
      italics: r.italics,
      color: r.color ? hex(r.color, baseColor) : undefined,
      size: r.size ? r.size * 2 : undefined,
    });

  /** @param {DocxParagraph} p @param {Record<string, unknown>} [extra] */
  const paragraph = (p, extra = {}) =>
    new d.Paragraph({
      alignment: alignment(p.align),
      spacing: {
        before: p.spacingBefore !== undefined ? pt(p.spacingBefore) : undefined,
        after: pt(p.spacingAfter ?? 2),
      },
      keepNext: p.keepNext,
      border: p.borderBottom
        ? {
          bottom: { style: d.BorderStyle.SINGLE, size: 12, color: hex(p.borderBottom), space: 1 },
        }
        : undefined,
      children: p.runs.map(run),
      ...extra,
    });

  /** @param {Align|undefined} a */
  const alignment = (a) =>
    a === "center"
      ? d.AlignmentType.CENTER
      : a === "right"
      ? d.AlignmentType.RIGHT
      : d.AlignmentType.LEFT;

  /** @param {DocxImage} img */
  const image = async (img) => {
    const { bytes, type } = decodeDataUrl(img.dataUrl);
    let { width, height } = img;
    if (img.fit) {
      const nat = await measureImage(img.dataUrl);
      const s = Math.min(img.width / nat.width, img.height / nat.height, 1);
      width = Math.max(1, Math.round(nat.width * s));
      height = Math.max(1, Math.round(nat.height * s));
    }
    return new d.Paragraph({
      children: [new d.ImageRun({ type, data: bytes, transformation: { width, height } })],
      spacing: { after: pt(4) },
    });
  };

  /**
   * @param {DocxCell} cell
   * @param {number} widthTwip
   * @param {DocxTableRow["kind"]} kind
   * @param {boolean} lastRowTotalAbove
   */
  const tableCell = (cell, widthTwip, kind, lastRowTotalAbove) =>
    new d.TableCell({
      width: { size: widthTwip, type: d.WidthType.DXA },
      columnSpan: cell.colSpan,
      shading: cell.shading
        ? { type: d.ShadingType.CLEAR, fill: hex(cell.shading, "F1F5F9"), color: "auto" }
        : undefined,
      borders: {
        top: kind === "total"
          ? { style: d.BorderStyle.SINGLE, size: 12, color: baseColor }
          : kind === "header"
          ? { style: d.BorderStyle.SINGLE, size: 8, color: baseColor }
          : lastRowTotalAbove
          ? none
          : thin,
        bottom: kind === "total"
          ? { style: d.BorderStyle.DOUBLE, size: 6, color: baseColor }
          : kind === "header"
          ? { style: d.BorderStyle.SINGLE, size: 8, color: baseColor }
          : thin,
        left: none,
        right: none,
      },
      margins: { top: 40, bottom: 40, left: 80, right: 80 },
      verticalAlign: d.VerticalAlign.CENTER,
      children: [
        new d.Paragraph({
          alignment: alignment(cell.align),
          indent: cell.indent ? { left: pt(cell.indent) } : undefined,
          spacing: { after: 0 },
          children: [run({
            text: cell.text,
            bold: cell.bold,
            color: cell.color,
            size: cell.size,
          })],
        }),
      ],
    });

  /** @param {DocxTable} t @param {number} widthTwip */
  const table = (t, widthTwip) => {
    const sum = t.widths.reduce((a, b) => a + b, 0) || 1;
    const widths = t.widths.map((w) => Math.max(1, Math.round((w / sum) * widthTwip)));
    return new d.Table({
      width: { size: widthTwip, type: d.WidthType.DXA },
      columnWidths: widths,
      layout: d.TableLayoutType.FIXED,
      rows: t.rows.map((r, ri) =>
        new d.TableRow({
          tableHeader: r.kind === "header",
          cantSplit: true,
          children: r.cells.map((cell, ci) =>
            tableCell(
              cell,
              cell.colSpan ? widths.reduce((a, b) => a + b, 0) : widths[ci] ?? widths[0],
              r.kind,
              ri > 0 && t.rows[ri - 1].kind === "total",
            )
          ),
        })
      ),
    });
  };

  /** Borderless cell holding arbitrary blocks. @param {any[]} children @param {number} widthTwip @param {boolean} bordered */
  const cellOf = (children, widthTwip, bordered) =>
    new d.TableCell({
      width: { size: widthTwip, type: d.WidthType.DXA },
      borders: bordered
        ? { top: thin, bottom: thin, left: thin, right: thin }
        : { top: none, bottom: none, left: none, right: none },
      margins: bordered
        ? { top: 100, bottom: 100, left: 160, right: 160 }
        : { top: 0, bottom: 0, left: 0, right: 120 },
      children: children.length ? children : [new d.Paragraph({ children: [] })],
    });

  /**
   * @param {DocxBlock} b
   * @param {number} widthTwip
   * @returns {Promise<any[]>}
   */
  const block = async (b, widthTwip) => {
    switch (b.kind) {
      case "paragraph":
        return [paragraph(b)];
      case "pageBreak":
        return [new d.Paragraph({ children: [new d.PageBreak()] })];
      case "image":
        return [await image(b)];
      case "table":
        return [table(b, widthTwip)];
      case "box": {
        const inner = Math.min(widthTwip, twip(60));
        return [
          new d.Table({
            width: { size: inner, type: d.WidthType.DXA },
            columnWidths: [inner],
            layout: d.TableLayoutType.FIXED,
            rows: [
              new d.TableRow({
                children: [cellOf(b.blocks.map((p) => paragraph(p)), inner, true)],
              }),
            ],
          }),
        ];
      }
      case "columns": {
        const n = Math.max(1, b.items.length);
        const each = Math.floor(widthTwip / n);
        const cells = [];
        for (const item of b.items) {
          const children = [];
          for (const inner of item) children.push(...(await block(inner, each - 120)));
          cells.push(cellOf(children, each, false));
        }
        return [
          new d.Table({
            width: { size: each * n, type: d.WidthType.DXA },
            columnWidths: Array.from({ length: n }, () => each),
            layout: d.TableLayoutType.FIXED,
            borders: d.TableBorders.NONE,
            rows: [new d.TableRow({ children: cells })],
          }),
        ];
      }
      default:
        return [];
    }
  };

  /** @param {DocxPart[]} parts */
  const partRuns = (parts) =>
    parts.map((p) =>
      p.kind === "text" ? new d.TextRun({ text: p.text }) : new d.TextRun({
        children: [p.field === "page" ? d.PageNumber.CURRENT : d.PageNumber.TOTAL_PAGES],
      })
    );

  /** @param {DocxBand} b */
  const bandParagraph = (b) =>
    new d.Paragraph({
      tabStops: [
        { type: d.TabStopType.CENTER, position: Math.round(contentTwip / 2) },
        { type: d.TabStopType.RIGHT, position: contentTwip },
      ],
      children: [
        ...partRuns(b.left),
        new d.TextRun({ children: [new d.Tab()] }),
        ...partRuns(b.center),
        new d.TextRun({ children: [new d.Tab()] }),
        ...partRuns(b.right),
      ],
      style: "running",
    });

  const headerChildren = [];
  if (model.watermark) {
    headerChildren.push(
      new d.Paragraph({
        alignment: d.AlignmentType.CENTER,
        children: [new d.TextRun({ text: model.watermark, bold: true, color: "D9DEE7", size: 56 })],
        spacing: { after: 0 },
      }),
    );
  }
  if (model.header) headerChildren.push(bandParagraph(model.header));

  const children = [];
  for (const b of model.blocks) children.push(...(await block(b, contentTwip)));

  const portraitW = Math.min(g.width, g.height);
  const portraitH = Math.max(g.width, g.height);
  const doc = new d.Document({
    creator: "Codlook VIZ",
    title: model.title,
    styles: {
      default: {
        document: {
          run: { font: model.font.family, size: model.font.size * 2, color: baseColor },
          paragraph: { spacing: { line: 276 } },
        },
      },
      paragraphStyles: [{
        id: "running",
        name: "Running",
        basedOn: "Normal",
        run: {
          size: Math.max(12, (model.font.size - 2) * 2),
          color: hex(model.colors.muted, "64748B"),
        },
        paragraph: { spacing: { after: 0 } },
      }],
    },
    sections: [{
      properties: {
        page: {
          size: {
            width: twip(portraitW),
            height: twip(portraitH),
            orientation: g.orientation === "landscape"
              ? d.PageOrientation.LANDSCAPE
              : d.PageOrientation.PORTRAIT,
          },
          margin: {
            top: twip(g.margins.top),
            right: twip(g.margins.right),
            bottom: twip(g.margins.bottom),
            left: twip(g.margins.left),
            header: Math.round(twip(g.margins.top) / 2),
            footer: Math.round(twip(g.margins.bottom) / 2),
          },
        },
      },
      headers: headerChildren.length
        ? { default: new d.Header({ children: headerChildren }) }
        : undefined,
      footers: model.footer
        ? { default: new d.Footer({ children: [bandParagraph(model.footer)] }) }
        : undefined,
      children,
    }],
  });
  const blob = await d.Packer.toBlob(doc);
  if (!(blob instanceof Blob) || blob.size === 0) {
    throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "docx returned no document");
  }
  return new Blob([blob], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
