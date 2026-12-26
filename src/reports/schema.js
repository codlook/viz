// JSON schema of the "report" container. A report is a printable document: a header band
// (logo, company, title, period, filters), ordered sections (any component, each with optional
// page breaks) and a footer band with page numbers. Page geometry drives both the on-screen
// preview and PDF output.

import { PAGE_SIZES } from "../core/page.js";

export { PAGE_SIZES };

export const pageSchema = {
  type: "object",
  properties: {
    size: { type: "string", enum: Object.keys(PAGE_SIZES), default: "A4" },
    orientation: { type: "string", enum: ["portrait", "landscape"], default: "portrait" },
    margins: {
      type: ["number", "object"],
      default: 15,
      description: "Millimetres: a number for all sides or { top, right, bottom, left }.",
    },
    preview: {
      type: "boolean",
      default: false,
      description: "Render as paper-sized pages on screen (print preview).",
    },
  },
};

const styleSchema = {
  type: "object",
  description:
    "Item style: fontSize (pt), font, bold, italic, underline, color, background, align, valign, border, padding (mm), wrap, lineWidth, radius, opacity.",
  properties: {
    fontSize: { type: "number", minimum: 4 },
    font: { type: "string" },
    bold: { type: "boolean" },
    italic: { type: "boolean" },
    underline: { type: "boolean" },
    color: { type: "string" },
    background: { type: "string" },
    align: { type: "string", enum: ["left", "center", "right"] },
    valign: { type: "string", enum: ["top", "middle", "bottom"] },
    border: { type: ["string", "object"] },
    padding: { type: "number", minimum: 0 },
    wrap: { type: "boolean" },
    lineWidth: { type: "number", minimum: 0 },
    radius: { type: "number", minimum: 0 },
    opacity: { type: "number", minimum: 0, maximum: 1 },
  },
};

export const bandItemSchema = {
  type: "object",
  description:
    "Absolutely positioned band item (millimetres). kind: label | field | line | box | image | component.",
  properties: {
    kind: {
      type: "string",
      enum: ["label", "field", "line", "box", "image", "component"],
    },
    id: { type: "string" },
    x: { type: "number", minimum: 0 },
    y: { type: "number", minimum: 0 },
    w: { type: "number", minimum: 0 },
    h: { type: "number", minimum: 0 },
    text: { type: "string", description: "Label text or template: {{ row.account }}." },
    field: { type: "string", description: "Row field, group aggregate or report total." },
    expr: { type: "string", description: "Expression evaluated instead of field." },
    format: { type: ["string", "object"] },
    header: { type: "string", description: "Column header for Excel/CSV conversion." },
    when: { type: "string", description: "Expression; the item is hidden when falsy." },
    src: { type: "string", description: "Image URL (image items)." },
    fit: { type: "string", enum: ["contain", "cover", "fill"] },
    spec: {
      type: "object",
      description: "Component spec (component items): barcode, chart, table…",
    },
    style: styleSchema,
  },
};

export const bandSchema = {
  type: "object",
  properties: {
    height: { type: "number", minimum: 0, description: "Band height in mm." },
    items: { type: "array", items: bandItemSchema, default: [] },
    background: { type: "string" },
    visible: { type: "boolean" },
  },
};

export const bandsSchema = {
  type: "object",
  description:
    "Banded layout: reportHeader, pageHeader, groups[] (header/footer per group field), detail (one per row), pageFooter, reportFooter. Items are positioned in millimetres.",
  properties: {
    reportHeader: bandSchema,
    pageHeader: bandSchema,
    groups: {
      type: "array",
      items: {
        type: "object",
        required: ["field"],
        properties: {
          field: { type: "string" },
          sort: { type: "string", enum: ["asc", "desc", "none"] },
          dateUnit: { type: "string", enum: ["year", "quarter", "month", "week", "day"] },
          header: bandSchema,
          footer: bandSchema,
          pageBreak: { type: ["string", "boolean"], enum: ["before", "after", false] },
          keepTogether: { type: "boolean" },
          repeatHeader: { type: "boolean", default: true },
        },
      },
    },
    detail: bandSchema,
    pageFooter: bandSchema,
    reportFooter: bandSchema,
    alternateBackground: { type: "string" },
    reportFooterAtBottom: { type: "boolean" },
    pageHeaderFirst: {
      type: "boolean",
      default: false,
      description:
        "First page: draw the page header above the report header (default: report header first).",
    },
    pageHeaderOnFirstPage: { type: "boolean", default: true },
  },
};

export const parameterSchema = {
  type: "object",
  required: ["name"],
  properties: {
    name: { type: "string", minLength: 1 },
    label: { type: "string" },
    type: {
      type: "string",
      enum: ["string", "number", "date", "boolean", "select", "multiselect"],
      default: "string",
    },
    default: {},
    required: { type: "boolean" },
    placeholder: { type: "string" },
    help: { type: "string" },
    options: {
      type: "array",
      description: "Static choices: strings or { value, label }.",
      items: { type: ["string", "number", "object"] },
    },
    optionsFrom: {
      type: "object",
      description:
        "Choices from data: { field } (distinct values of the report rows) or { datasource, valueField, labelField }.",
      properties: {
        field: { type: "string" },
        datasource: { type: ["string", "object"] },
        valueField: { type: "string" },
        labelField: { type: "string" },
      },
    },
    min: { type: ["number", "string"] },
    max: { type: ["number", "string"] },
    step: { type: "number" },
    pattern: { type: "string" },
    hidden: { type: "boolean" },
  },
};

export const schema = {
  type: "object",
  properties: {
    type: { const: "report" },
    bands: bandsSchema,
    parameters: {
      type: "array",
      items: parameterSchema,
      description:
        "Report parameters: rendered as a form above the report, exposed as params.* to expressions, filters and datasources.",
    },
    params: {
      type: "object",
      description: "Local parameter values (override render options' params for this report).",
    },
    showParameters: { type: "boolean", default: true },
    autoApply: {
      type: "boolean",
      default: false,
      description: "Apply parameter edits immediately instead of on the Apply button.",
    },
    parametersSummary: {
      type: "boolean",
      default: true,
      description: "List parameter values in the header band.",
    },
    embedded: {
      type: "boolean",
      default: false,
      description: "Rendered inside another report (subreport): no toolbar, no page frame.",
    },
    title: { type: "string" },
    subtitle: { type: "string" },
    logo: { type: "string", description: "Image URL (http(s), relative or data:image/*)." },
    company: {
      type: "object",
      properties: {
        name: { type: "string" },
        address: { type: "string" },
        taxOffice: { type: "string" },
        taxId: { type: "string" },
        phone: { type: "string" },
        email: { type: "string" },
      },
    },
    date: {
      type: ["string", "boolean"],
      default: true,
      description: "Report date: a date string, true for today, false to hide.",
    },
    period: {
      type: "object",
      properties: { from: { type: "string" }, to: { type: "string" }, label: { type: "string" } },
    },
    currency: { type: "string" },
    filtersSummary: {
      type: ["boolean", "string"],
      default: true,
      description: "Show active filters in the header: true (auto), text, or false.",
    },
    meta: {
      type: "array",
      items: {
        type: "object",
        properties: { label: { type: "string" }, value: { type: ["string", "number"] } },
      },
      description: "Extra key/value lines in the header band.",
    },
    header: {
      type: "object",
      description: "Running page header for print/PDF: { left, center, right } templates.",
      properties: {
        left: { type: "string" },
        center: { type: "string" },
        right: { type: "string" },
      },
    },
    footer: {
      type: "object",
      description:
        "Running page footer: templates may use {{ page }}, {{ pages }}, {{ date }}, {{ title }}. Default: page numbers on the right, in the render language.",
      properties: {
        left: { type: "string" },
        center: { type: "string" },
        right: { type: "string" },
      },
    },
    watermark: { type: "string" },
    page: { ...pageSchema, default: {} },
    components: {
      type: "array",
      items: { type: "object" },
      default: [],
      description:
        "Sections in order. Each is a component spec; `pageBreak: 'before'|'after'|'avoid'` and `sectionTitle` are honoured.",
    },
    fontFamily: { type: "string" },
    fontSize: { type: "number", default: 10, description: "Base font size in points for PDF." },
    showToolbar: { type: "boolean", default: false, description: "On-screen export buttons." },
    fileName: { type: "string", description: "Base name for downloaded files." },
  },
};

export const subreportSchema = {
  type: "object",
  required: ["report"],
  properties: {
    type: { const: "subreport" },
    report: {
      type: ["object", "string"],
      description: "Inline report spec or the URL of a JSON report spec (same origin or https).",
    },
    params: {
      type: "object",
      description:
        "Parameter values for the child report; strings may be templates evaluated against the parent scope ({{ rows[0].account }}).",
    },
    inheritData: {
      type: "boolean",
      default: true,
      description: "Give the parent rows to the child report when it has no data of its own.",
    },
  },
};
