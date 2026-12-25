// JSON schema of the "report" container. A report is a printable document: a header band
// (logo, company, title, period, filters), ordered sections (any component, each with optional
// page breaks) and a footer band with page numbers. Page geometry drives both the on-screen
// preview and PDF output.

export const PAGE_SIZES = Object.freeze({
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  A5: { width: 148, height: 210 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
});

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

export const schema = {
  type: "object",
  properties: {
    type: { const: "report" },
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
        "Running page footer: templates may use {{ page }}, {{ pages }}, {{ date }}, {{ title }}.",
      properties: {
        left: { type: "string" },
        center: { type: "string" },
        right: { type: "string" },
      },
      default: { right: "Sayfa {{ page }} / {{ pages }}" },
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
