// Component library (palette entries) and starter templates. Entries build real specs from
// the sample data's inferred fields so a dropped component shows something immediately.

import { pickDefaults } from "./data.js";
import { defaultBands, newGroup } from "./bands.js";
import { TR } from "./messages.js";

/** @import { Translate } from "./messages.js" */
/** @typedef {import("./data.js").FieldInfo} FieldInfo */
/**
 * @typedef {Object} LibraryEntry
 * @property {string} id
 * @property {string} type Component type registered in the core registry.
 * @property {string} label Message key.
 * @property {string} icon Short glyph shown in the palette.
 * @property {string} category
 * @property {string} [description] Message key.
 * @property {(fields: FieldInfo[], t?: Translate) => Record<string, unknown>} build Spec with starter texts in the translator's language.
 * @property {{ w: number, h: number }} [size] Dashboard footprint.
 * @property {("report"|"dashboard"|"component")[]} [only] Document kinds that offer the entry.
 */

export const CATEGORIES = Object.freeze([
  { id: "content", label: "content" },
  { id: "data", label: "data" },
  { id: "charts", label: "charts" },
  { id: "layout", label: "layout" },
  { id: "maps", label: "maps" },
]);

/**
 * @param {string} kind
 * @param {string} label Message key.
 * @param {string} icon
 * @param {(d: ReturnType<typeof pickDefaults>, fields: FieldInfo[]) => Record<string, unknown>} extra
 * @param {{ w: number, h: number }} [size]
 * @returns {LibraryEntry}
 */
function chart(kind, label, icon, extra, size = { w: 6, h: 4 }) {
  return {
    id: `chart-${kind}`,
    type: "chart",
    label,
    icon,
    category: "charts",
    size,
    build: (fields, t = TR) => {
      const d = pickDefaults(fields);
      return { type: "chart", chart: kind, title: t(label), height: 260, ...extra(d, fields) };
    },
  };
}

/** @type {LibraryEntry[]} */
export const LIBRARY = [
  {
    id: "heading",
    type: "text",
    label: "heading",
    icon: "H",
    category: "content",
    size: { w: 12, h: 1 },
    build: (_fields, t = TR) => ({ type: "text", as: "h2", text: t("heading") }),
  },
  {
    id: "paragraph",
    type: "text",
    label: "propText",
    icon: "¶",
    category: "content",
    size: { w: 12, h: 1 },
    build: (_fields, t = TR) => ({ type: "text", text: t("sampleParagraph") }),
  },
  {
    id: "html",
    type: "html",
    label: "propHtml",
    icon: "</>",
    category: "content",
    size: { w: 12, h: 2 },
    build: (_fields, t = TR) => ({ type: "html", html: t("sampleHtml") }),
  },
  {
    id: "stat",
    type: "stat",
    label: "kpiCard",
    icon: "#",
    category: "data",
    size: { w: 3, h: 2 },
    build: (fields, t = TR) => {
      const d = pickDefaults(fields);
      return d.measure
        ? { type: "stat", label: t("total"), field: d.measure, fn: "sum", format: "number" }
        : { type: "stat", label: t("recordCount"), fn: "count", format: "integer" };
    },
  },
  {
    id: "table",
    type: "table",
    label: "typeTable",
    icon: "▦",
    category: "data",
    size: { w: 12, h: 6 },
    build: (fields, t = TR) => ({
      type: "table",
      title: t("typeTable"),
      columns: fields.slice(0, 8).map((f) => ({
        field: f.name,
        header: f.name,
        ...(f.type === "number" ? { type: "number" } : f.type === "date" ? { type: "date" } : {}),
      })),
      pagination: { pageSize: 10 },
    }),
  },
  {
    id: "pivot",
    type: "pivot",
    label: "pivotTable",
    icon: "⊞",
    category: "data",
    size: { w: 12, h: 6 },
    build: (fields, t = TR) => {
      const d = pickDefaults(fields);
      const dims = fields.filter((f) => f.type !== "number").map((f) => f.name);
      return {
        type: "pivot",
        title: t("typePivot"),
        rows: dims[0] ?? d.measure ?? "",
        ...(dims[1] ? { columns: dims[1] } : {}),
        values: d.measure ? [{ field: d.measure, fn: "sum" }] : [{ fn: "count" }],
      };
    },
  },
  chart(
    "bar",
    "barChart",
    "▮",
    (d) => ({ xField: d.dimension, yField: d.measure, aggregate: "sum" }),
  ),
  chart(
    "hbar",
    "hbarChart",
    "▬",
    (d) => ({ xField: d.dimension, yField: d.measure, aggregate: "sum" }),
  ),
  chart(
    "line",
    "lineChart",
    "╱",
    (d) => ({ xField: d.date ?? d.dimension, yField: d.measure, aggregate: "sum", smooth: true }),
  ),
  chart(
    "area",
    "areaChart",
    "◢",
    (d) => ({ xField: d.date ?? d.dimension, yField: d.measure, aggregate: "sum" }),
  ),
  chart("pie", "pieChart", "◔", (d) => ({ nameField: d.dimension, valueField: d.measure }), {
    w: 4,
    h: 4,
  }),
  chart("donut", "donutChart", "◎", (d) => ({ nameField: d.dimension, valueField: d.measure }), {
    w: 4,
    h: 4,
  }),
  chart("scatter", "chartScatter", "∴", (_d, fields) => {
    const measures = fields.filter((f) => f.measure).map((f) => f.name);
    return { xField: measures[0], yField: measures[1] ?? measures[0], aggregate: "none" };
  }),
  chart("gauge", "chartGauge", "◠", (d) => ({ valueField: d.measure, aggregate: "sum" }), {
    w: 3,
    h: 3,
  }),
  chart("funnel", "chartFunnel", "▽", (d) => ({ nameField: d.dimension, valueField: d.measure }), {
    w: 4,
    h: 4,
  }),
  chart("heatmap", "chartHeatmap", "▩", (d, fields) => {
    const dims = fields.filter((f) => f.type === "string").map((f) => f.name);
    return { xField: dims[0], yField: dims[1] ?? dims[0], valueField: d.measure };
  }),
  {
    id: "barcode",
    type: "barcode",
    label: "barcodeQr",
    icon: "▮▮",
    category: "data",
    size: { w: 3, h: 2 },
    description: "barcodeDescription",
    build: (fields) => {
      const text = fields.find((f) => !f.measure && f.type !== "date");
      return {
        type: "barcode",
        format: "code128",
        ...(text ? { field: text.name } : { value: "CODLOOK-001" }),
      };
    },
  },
  {
    id: "row",
    type: "row",
    label: "rowLayout",
    icon: "▥",
    category: "layout",
    only: ["report", "component"],
    build: () => ({ type: "row", components: [] }),
  },
  {
    id: "column",
    type: "column",
    label: "columnLayout",
    icon: "▤",
    category: "layout",
    only: ["report", "component"],
    build: () => ({ type: "column", components: [] }),
  },
  {
    id: "map-markers",
    type: "map",
    label: "markerMap",
    icon: "◉",
    category: "maps",
    size: { w: 6, h: 5 },
    build: (fields, t = TR) => {
      const lat = fields.find((f) => /^(lat|latitude|enlem)$/i.test(f.name))?.name ?? "lat";
      const lng = fields.find((f) => /^(lng|lon|longitude|boylam)$/i.test(f.name))?.name ?? "lng";
      return { type: "map", title: t("typeMap"), height: 320, latField: lat, lngField: lng };
    },
  },
];

/**
 * Entries available for a document kind, optionally filtered by `include`/`exclude` ids.
 * @param {"report"|"dashboard"|"component"} kind
 * @param {{ include?: string[], exclude?: string[] }} [filter]
 */
export function libraryFor(kind, filter = {}) {
  return LIBRARY.filter((e) => !e.only || e.only.includes(kind))
    .filter((e) => !filter.include || filter.include.includes(e.id))
    .filter((e) => !filter.exclude || !filter.exclude.includes(e.id));
}

/** @param {string} id */
export function libraryEntry(id) {
  return LIBRARY.find((e) => e.id === id);
}

/**
 * @typedef {Object} Template
 * @property {string} id
 * @property {string} label Message key.
 * @property {"report"|"dashboard"} kind
 * @property {string} description Message key.
 * @property {(fields: FieldInfo[], t?: Translate) => Record<string, unknown>} build Spec with starter texts in the translator's language.
 */

/** @type {Template[]} */
export const TEMPLATES = [
  {
    id: "blank-report",
    label: "blankReport",
    kind: "report",
    description: "blankReportDescription",
    build: (_fields, t = TR) => ({
      type: "report",
      title: t("newReport"),
      page: { size: "A4", orientation: "portrait" },
      components: [],
    }),
  },
  {
    id: "banded-list",
    label: "bandedList",
    kind: "report",
    description: "bandedListDescription",
    build: (fields, t = TR) => {
      const d = pickDefaults(fields);
      /** @type {Record<string, unknown>} */
      const bands = defaultBands(fields, { contentWidth: 180, t });
      if (d.dimension) bands.groups = [newGroup(d.dimension, 180, t)];
      return {
        type: "report",
        title: t("bandedList"),
        page: { size: "A4", orientation: "portrait", margins: 15 },
        bands,
        components: [],
      };
    },
  },
  {
    id: "summary-report",
    label: "summaryReport",
    kind: "report",
    description: "summaryReportDescription",
    build: (fields, t = TR) => {
      const d = pickDefaults(fields);
      const measure = d.measure ?? "value";
      const dim = d.dimension ?? "name";
      return {
        type: "report",
        title: t("summaryReport"),
        subtitle: t("templateSubtitle"),
        page: { size: "A4", orientation: "portrait" },
        components: [
          { type: "text", text: t("summaryIntro") },
          {
            type: "row",
            components: [
              { type: "stat", label: t("total"), field: measure, fn: "sum", format: "number" },
              { type: "stat", label: t("average"), field: measure, fn: "avg", format: "number" },
              { type: "stat", label: t("recordCount"), fn: "count", format: "integer" },
            ],
          },
          {
            type: "row",
            components: [
              {
                type: "chart",
                chart: "bar",
                title: t("measureByDimension", { dim, measure }),
                xField: dim,
                yField: measure,
                aggregate: "sum",
                height: 240,
              },
              {
                type: "chart",
                chart: "donut",
                title: t("share"),
                nameField: dim,
                valueField: measure,
                height: 240,
              },
            ],
          },
          {
            type: "table",
            sectionTitle: t("details"),
            pageBreak: "before",
            columns: fields.slice(0, 8).map((f) => ({
              field: f.name,
              header: f.name,
              ...(f.measure ? { type: "number", aggregate: "sum" } : {}),
            })),
            showTotals: true,
          },
        ],
      };
    },
  },
  {
    id: "blank-dashboard",
    label: "blankDashboard",
    kind: "dashboard",
    description: "blankDashboardDescription",
    build: (_fields, t = TR) => ({
      type: "dashboard",
      title: t("newDashboard"),
      columns: 12,
      rowHeight: 64,
      widgets: [],
    }),
  },
  {
    id: "kpi-dashboard",
    label: "kpiDashboard",
    kind: "dashboard",
    description: "kpiDashboardDescription",
    build: (fields, t = TR) => {
      const d = pickDefaults(fields);
      const measure = d.measure ?? "value";
      const dim = d.dimension ?? "name";
      return {
        type: "dashboard",
        title: t("kpiDashboard"),
        columns: 12,
        rowHeight: 64,
        filters: [{ field: dim, label: dim }],
        widgets: [
          {
            id: "toplam",
            x: 0,
            y: 0,
            w: 3,
            h: 2,
            component: {
              type: "stat",
              label: t("total"),
              field: measure,
              fn: "sum",
              format: "number",
            },
          },
          {
            id: "ortalama",
            x: 3,
            y: 0,
            w: 3,
            h: 2,
            component: {
              type: "stat",
              label: t("average"),
              field: measure,
              fn: "avg",
              format: "number",
            },
          },
          {
            id: "en-yuksek",
            x: 6,
            y: 0,
            w: 3,
            h: 2,
            component: {
              type: "stat",
              label: t("highest"),
              field: measure,
              fn: "max",
              format: "number",
            },
          },
          {
            id: "kayit",
            x: 9,
            y: 0,
            w: 3,
            h: 2,
            component: { type: "stat", label: t("recordCount"), fn: "count", format: "integer" },
          },
          {
            id: "trend",
            x: 0,
            y: 2,
            w: 8,
            h: 5,
            title: t("trend"),
            component: {
              type: "chart",
              chart: d.date ? "line" : "bar",
              xField: d.date ?? dim,
              yField: measure,
              aggregate: "sum",
              smooth: true,
            },
          },
          {
            id: "pay",
            x: 8,
            y: 2,
            w: 4,
            h: 5,
            title: t("distribution"),
            component: { type: "chart", chart: "donut", nameField: dim, valueField: measure },
          },
          {
            id: "liste",
            x: 0,
            y: 7,
            w: 12,
            h: 6,
            title: t("records"),
            component: {
              type: "table",
              columns: fields.slice(0, 8).map((f) => ({ field: f.name, header: f.name })),
              pagination: { pageSize: 10 },
            },
          },
        ],
      };
    },
  },
];

/** @param {string} id */
export function templateById(id) {
  return TEMPLATES.find((t) => t.id === id);
}
