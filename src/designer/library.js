// Component library (palette entries) and starter templates. Entries build real specs from
// the sample data's inferred fields so a dropped component shows something immediately.

import { pickDefaults } from "./data.js";
import { defaultBands, newGroup } from "./bands.js";

/** @typedef {import("./data.js").FieldInfo} FieldInfo */
/**
 * @typedef {Object} LibraryEntry
 * @property {string} id
 * @property {string} type Component type registered in the core registry.
 * @property {string} label
 * @property {string} icon Short glyph shown in the palette.
 * @property {string} category
 * @property {string} [description]
 * @property {(fields: FieldInfo[]) => Record<string, unknown>} build
 * @property {{ w: number, h: number }} [size] Dashboard footprint.
 * @property {("report"|"dashboard"|"component")[]} [only] Document kinds that offer the entry.
 */

export const CATEGORIES = Object.freeze([
  { id: "content", label: "İçerik" },
  { id: "data", label: "Veri" },
  { id: "charts", label: "Grafikler" },
  { id: "layout", label: "Yerleşim" },
  { id: "maps", label: "Harita" },
]);

/**
 * @param {string} kind
 * @param {string} label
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
    build: (fields) => {
      const d = pickDefaults(fields);
      return { type: "chart", chart: kind, title: label, height: 260, ...extra(d, fields) };
    },
  };
}

/** @type {LibraryEntry[]} */
export const LIBRARY = [
  {
    id: "heading",
    type: "text",
    label: "Başlık",
    icon: "H",
    category: "content",
    size: { w: 12, h: 1 },
    build: () => ({ type: "text", as: "h2", text: "Başlık" }),
  },
  {
    id: "paragraph",
    type: "text",
    label: "Metin",
    icon: "¶",
    category: "content",
    size: { w: 12, h: 1 },
    build: () => ({ type: "text", text: "Açıklama metni. {{ count }} satır." }),
  },
  {
    id: "html",
    type: "html",
    label: "HTML",
    icon: "</>",
    category: "content",
    size: { w: 12, h: 2 },
    build: () => ({ type: "html", html: "<p><b>Zengin</b> metin</p>" }),
  },
  {
    id: "stat",
    type: "stat",
    label: "KPI kartı",
    icon: "#",
    category: "data",
    size: { w: 3, h: 2 },
    build: (fields) => {
      const d = pickDefaults(fields);
      return d.measure
        ? { type: "stat", label: "Toplam", field: d.measure, fn: "sum", format: "number" }
        : { type: "stat", label: "Kayıt", fn: "count", format: "integer" };
    },
  },
  {
    id: "table",
    type: "table",
    label: "Tablo",
    icon: "▦",
    category: "data",
    size: { w: 12, h: 6 },
    build: (fields) => ({
      type: "table",
      title: "Tablo",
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
    label: "Pivot tablo",
    icon: "⊞",
    category: "data",
    size: { w: 12, h: 6 },
    build: (fields) => {
      const d = pickDefaults(fields);
      const dims = fields.filter((f) => f.type !== "number").map((f) => f.name);
      return {
        type: "pivot",
        title: "Pivot",
        rows: dims[0] ?? d.measure ?? "",
        ...(dims[1] ? { columns: dims[1] } : {}),
        values: d.measure ? [{ field: d.measure, fn: "sum" }] : [{ fn: "count" }],
      };
    },
  },
  chart(
    "bar",
    "Sütun grafik",
    "▮",
    (d) => ({ xField: d.dimension, yField: d.measure, aggregate: "sum" }),
  ),
  chart(
    "hbar",
    "Yatay çubuk",
    "▬",
    (d) => ({ xField: d.dimension, yField: d.measure, aggregate: "sum" }),
  ),
  chart(
    "line",
    "Çizgi grafik",
    "╱",
    (d) => ({ xField: d.date ?? d.dimension, yField: d.measure, aggregate: "sum", smooth: true }),
  ),
  chart(
    "area",
    "Alan grafik",
    "◢",
    (d) => ({ xField: d.date ?? d.dimension, yField: d.measure, aggregate: "sum" }),
  ),
  chart("pie", "Pasta grafik", "◔", (d) => ({ nameField: d.dimension, valueField: d.measure }), {
    w: 4,
    h: 4,
  }),
  chart("donut", "Halka grafik", "◎", (d) => ({ nameField: d.dimension, valueField: d.measure }), {
    w: 4,
    h: 4,
  }),
  chart("scatter", "Dağılım", "∴", (_d, fields) => {
    const measures = fields.filter((f) => f.measure).map((f) => f.name);
    return { xField: measures[0], yField: measures[1] ?? measures[0], aggregate: "none" };
  }),
  chart("gauge", "Gösterge", "◠", (d) => ({ valueField: d.measure, aggregate: "sum" }), {
    w: 3,
    h: 3,
  }),
  chart("funnel", "Huni", "▽", (d) => ({ nameField: d.dimension, valueField: d.measure }), {
    w: 4,
    h: 4,
  }),
  chart("heatmap", "Isı haritası", "▩", (d, fields) => {
    const dims = fields.filter((f) => f.type === "string").map((f) => f.name);
    return { xField: dims[0], yField: dims[1] ?? dims[0], valueField: d.measure };
  }),
  {
    id: "barcode",
    type: "barcode",
    label: "Barkod / QR",
    icon: "▮▮",
    category: "data",
    size: { w: 3, h: 2 },
    description: "Code128, EAN, UPC, ITF, QR; raporda görüntü olarak dışa aktarılır.",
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
    label: "Satır (yan yana)",
    icon: "▥",
    category: "layout",
    only: ["report", "component"],
    build: () => ({ type: "row", components: [] }),
  },
  {
    id: "column",
    type: "column",
    label: "Sütun (alt alta)",
    icon: "▤",
    category: "layout",
    only: ["report", "component"],
    build: () => ({ type: "column", components: [] }),
  },
  {
    id: "map-markers",
    type: "map",
    label: "Harita (noktalar)",
    icon: "◉",
    category: "maps",
    size: { w: 6, h: 5 },
    build: (fields) => {
      const lat = fields.find((f) => /^(lat|latitude|enlem)$/i.test(f.name))?.name ?? "lat";
      const lng = fields.find((f) => /^(lng|lon|longitude|boylam)$/i.test(f.name))?.name ?? "lng";
      return { type: "map", title: "Harita", height: 320, latField: lat, lngField: lng };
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
 * @property {string} label
 * @property {"report"|"dashboard"} kind
 * @property {string} description
 * @property {(fields: FieldInfo[]) => Record<string, unknown>} build
 */

/** @type {Template[]} */
export const TEMPLATES = [
  {
    id: "blank-report",
    label: "Boş rapor",
    kind: "report",
    description: "A4 dikey, başlık dışında boş.",
    build: () => ({
      type: "report",
      title: "Yeni rapor",
      page: { size: "A4", orientation: "portrait" },
      components: [],
    }),
  },
  {
    id: "banded-list",
    label: "Bantlı liste",
    kind: "report",
    description: "Sayfa başlığı, detay satırları, grup ara toplamı ve genel toplam (bant düzeni).",
    build: (fields) => {
      const d = pickDefaults(fields);
      /** @type {Record<string, unknown>} */
      const bands = defaultBands(fields, { contentWidth: 180 });
      if (d.dimension) bands.groups = [newGroup(d.dimension, 180)];
      return {
        type: "report",
        title: "Bantlı liste",
        page: { size: "A4", orientation: "portrait", margins: 15 },
        bands,
        components: [],
      };
    },
  },
  {
    id: "summary-report",
    label: "Özet raporu",
    kind: "report",
    description: "KPI satırı, iki grafik ve ayrıntı tablosu.",
    build: (fields) => {
      const d = pickDefaults(fields);
      const measure = d.measure ?? "value";
      const dim = d.dimension ?? "name";
      return {
        type: "report",
        title: "Özet raporu",
        subtitle: "Otomatik oluşturulan şablon",
        page: { size: "A4", orientation: "portrait" },
        components: [
          { type: "text", text: "Bu rapor {{ count }} kayıt üzerinden hazırlanmıştır." },
          {
            type: "row",
            components: [
              { type: "stat", label: "Toplam", field: measure, fn: "sum", format: "number" },
              { type: "stat", label: "Ortalama", field: measure, fn: "avg", format: "number" },
              { type: "stat", label: "Kayıt", fn: "count", format: "integer" },
            ],
          },
          {
            type: "row",
            components: [
              {
                type: "chart",
                chart: "bar",
                title: `${dim} bazında ${measure}`,
                xField: dim,
                yField: measure,
                aggregate: "sum",
                height: 240,
              },
              {
                type: "chart",
                chart: "donut",
                title: "Pay",
                nameField: dim,
                valueField: measure,
                height: 240,
              },
            ],
          },
          {
            type: "table",
            sectionTitle: "Ayrıntı",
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
    label: "Boş dashboard",
    kind: "dashboard",
    description: "12 sütunlu boş pano.",
    build: () => ({
      type: "dashboard",
      title: "Yeni dashboard",
      columns: 12,
      rowHeight: 64,
      widgets: [],
    }),
  },
  {
    id: "kpi-dashboard",
    label: "KPI panosu",
    kind: "dashboard",
    description: "Dört KPI, trend grafiği, dağılım ve tablo; bölge filtresi.",
    build: (fields) => {
      const d = pickDefaults(fields);
      const measure = d.measure ?? "value";
      const dim = d.dimension ?? "name";
      return {
        type: "dashboard",
        title: "KPI panosu",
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
              label: "Toplam",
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
              label: "Ortalama",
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
              label: "En yüksek",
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
            component: { type: "stat", label: "Kayıt", fn: "count", format: "integer" },
          },
          {
            id: "trend",
            x: 0,
            y: 2,
            w: 8,
            h: 5,
            title: "Eğilim",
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
            title: "Dağılım",
            component: { type: "chart", chart: "donut", nameField: dim, valueField: measure },
          },
          {
            id: "liste",
            x: 0,
            y: 7,
            w: 12,
            h: 6,
            title: "Kayıtlar",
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
