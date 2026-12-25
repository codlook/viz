// Property-panel model: turns a component's JSON schema into grouped form field descriptors,
// with Turkish labels and better controls for well-known keys (field pickers, expression
// editors, list editors). Pure; the designer component renders the descriptors.

import { isPlainObject, isSafeKey } from "../core/safe.js";
import { listAggregators } from "../core/data/aggregate.js";

/** @typedef {import("../core/schema.js").Schema} Schema */
/**
 * @typedef {Object} FieldDescriptor
 * @property {string} key Dotted path inside the node ("page.size").
 * @property {string} label
 * @property {string} control text|textarea|number|checkbox|select|field|fields|expr|format|color|tags|json|list|filters|sort|datasource
 * @property {string} group
 * @property {{ value: unknown, label: string }[]} [options]
 * @property {string} [help]
 * @property {string} [placeholder]
 * @property {unknown} [defaultValue]
 * @property {FieldDescriptor[]} [itemFields] For list controls.
 * @property {number} [min]
 * @property {number} [max]
 * @property {number} [step]
 */

export const GROUPS = Object.freeze([
  { id: "general", label: "Genel" },
  { id: "data", label: "Veri" },
  { id: "appearance", label: "Görünüm" },
  { id: "behavior", label: "Davranış" },
  { id: "layout", label: "Yerleşim" },
  { id: "advanced", label: "Gelişmiş" },
]);

/** Keys the structured panels own; never shown as generic fields. */
const HIDDEN = new Set([
  "type",
  "components",
  "widgets",
  "pages",
  "data",
  "datasources",
  "version",
  "component",
  "templates",
  "with",
  "template",
  "theme",
  "style",
  "fields",
  "columnDefaults",
  "preset",
  "menu",
  "storage",
  "toolbar",
  "exportModel",
]);

export const CHART_KIND_LABELS = /** @type {Record<string, string>} */ ({
  line: "Çizgi",
  area: "Alan",
  bar: "Sütun",
  column: "Sütun",
  hbar: "Yatay çubuk",
  pie: "Pasta",
  donut: "Halka",
  scatter: "Dağılım",
  bubble: "Baloncuk",
  radar: "Radar",
  funnel: "Huni",
  gauge: "Gösterge",
  treemap: "Ağaç haritası",
  heatmap: "Isı haritası",
  waterfall: "Şelale",
  sankey: "Sankey",
  candlestick: "Mum",
});

export const FORMAT_OPTIONS = [
  { value: "number", label: "Sayı" },
  { value: "integer", label: "Tam sayı" },
  { value: "currency", label: "Para birimi" },
  { value: "percent", label: "Yüzde" },
  { value: "date", label: "Tarih" },
  { value: "datetime", label: "Tarih-saat" },
  { value: "text", label: "Metin" },
  { value: "boolean", label: "Evet/Hayır" },
  { value: "bytes", label: "Bayt" },
];

/** @type {{ value: string, label: string, arity: 0|1|2 }[]} */
export const FILTER_OPS = [
  { value: "eq", label: "eşittir", arity: 1 },
  { value: "neq", label: "eşit değil", arity: 1 },
  { value: "gt", label: "büyüktür", arity: 1 },
  { value: "gte", label: "büyük eşit", arity: 1 },
  { value: "lt", label: "küçüktür", arity: 1 },
  { value: "lte", label: "küçük eşit", arity: 1 },
  { value: "between", label: "arasında", arity: 2 },
  { value: "in", label: "listede", arity: 1 },
  { value: "nin", label: "listede değil", arity: 1 },
  { value: "contains", label: "içerir", arity: 1 },
  { value: "notContains", label: "içermez", arity: 1 },
  { value: "startsWith", label: "ile başlar", arity: 1 },
  { value: "endsWith", label: "ile biter", arity: 1 },
  { value: "isNull", label: "boş (null)", arity: 0 },
  { value: "notNull", label: "dolu", arity: 0 },
  { value: "isEmpty", label: "boş", arity: 0 },
  { value: "notEmpty", label: "boş değil", arity: 0 },
  { value: "isTrue", label: "doğru", arity: 0 },
  { value: "isFalse", label: "yanlış", arity: 0 },
];

/** Keys shown for list editors (others stay reachable through the JSON editor). */
export const LIST_KEYS = /** @type {Record<string, string[]>} */ ({
  columns: ["field", "header", "type", "format", "width", "align", "aggregate", "hidden", "pinned"],
  series: ["field", "name", "type", "stack", "color", "smooth", "area", "yAxisIndex"],
  yAxes: ["name", "position", "min", "max", "format"],
  thresholds: ["value", "color", "label"],
  referenceLines: ["value", "color", "label"],
  meta: ["label", "value"],
  layers: ["type", "name", "latField", "lngField", "valueField", "labelField", "color", "radius"],
  filters: ["field", "label", "type", "default"],
});

/**
 * Per-key overrides: label, control, group, options, help. Everything else comes from the
 * schema.
 * @type {Record<string, Partial<FieldDescriptor>>}
 */
export const HINTS = {
  id: { label: "Kimlik", group: "advanced" },
  class: { label: "CSS sınıfı", group: "advanced" },
  title: { label: "Başlık" },
  subtitle: { label: "Alt başlık" },
  label: { label: "Etiket" },
  sectionTitle: { label: "Bölüm başlığı" },
  visible: {
    label: "Görünürlük (ifade)",
    control: "expr",
    group: "behavior",
    help: "Boş = görünür; ifade yanlışsa gizlenir.",
  },
  locale: { label: "Yerel ayar", group: "advanced" },
  emptyText: { label: "Boş veri metni", group: "appearance" },
  loadingText: { label: "Yükleniyor metni", group: "appearance" },
  text: {
    label: "Metin",
    control: "textarea",
    help: "{{ alan }} şablonları ve ifadeler kullanılabilir.",
  },
  html: { label: "HTML", control: "textarea" },
  as: { label: "HTML etiketi" },
  align: { label: "Hizalama", group: "appearance" },
  field: { label: "Alan", control: "field", group: "data" },
  fn: { label: "Toplama", control: "select", group: "data" },
  expr: { label: "İfade", control: "expr", group: "data" },
  value: { label: "Sabit değer", group: "data" },
  format: { label: "Biçim", control: "format", group: "appearance" },
  chart: { label: "Grafik türü", control: "select" },
  xField: { label: "X alanı", control: "field", group: "data" },
  yField: { label: "Y alanı", control: "field", group: "data" },
  yFields: { label: "Y alanları", control: "fields", group: "data" },
  seriesField: { label: "Seri alanı", control: "field", group: "data" },
  nameField: { label: "Ad alanı", control: "field", group: "data" },
  valueField: { label: "Değer alanı", control: "field", group: "data" },
  sizeField: { label: "Boyut alanı", control: "field", group: "data" },
  colorField: { label: "Renk alanı", control: "field", group: "data" },
  dateField: { label: "Tarih alanı", control: "field", group: "data" },
  parentField: { label: "Üst alanı", control: "field", group: "data" },
  idField: { label: "Kimlik alanı", control: "field", group: "data" },
  sourceField: { label: "Kaynak alanı", control: "field", group: "data" },
  targetField: { label: "Hedef alanı", control: "field", group: "data" },
  openField: { label: "Açılış alanı", control: "field", group: "data" },
  closeField: { label: "Kapanış alanı", control: "field", group: "data" },
  lowField: { label: "Düşük alanı", control: "field", group: "data" },
  highField: { label: "Yüksek alanı", control: "field", group: "data" },
  latField: { label: "Enlem alanı", control: "field", group: "data" },
  lngField: { label: "Boylam alanı", control: "field", group: "data" },
  labelField: { label: "Etiket alanı", control: "field", group: "data" },
  keyField: { label: "Anahtar alanı", control: "field", group: "data" },
  aggregate: { label: "Toplama", group: "data" },
  stacked: { label: "Yığılmış", group: "appearance" },
  percentStacked: { label: "Yüzde yığılmış", group: "appearance" },
  smooth: { label: "Yumuşak çizgi", group: "appearance" },
  area: { label: "Alan dolgusu", group: "appearance" },
  gradient: { label: "Gradyan", group: "appearance" },
  horizontal: { label: "Yatay", group: "appearance" },
  legend: { label: "Gösterge (legend)", group: "appearance" },
  tooltip: { label: "İpucu", group: "appearance" },
  labels: { label: "Değer etiketleri", group: "appearance" },
  crosshair: { label: "Kılavuz çizgisi", group: "appearance" },
  dataZoom: { label: "Yakınlaştırma", group: "behavior" },
  toolbox: { label: "Araç kutusu", group: "behavior" },
  animation: { label: "Animasyon", group: "behavior" },
  colors: {
    label: "Renkler",
    control: "tags",
    group: "appearance",
    help: "Virgülle ayrılmış renk listesi.",
  },
  height: { label: "Yükseklik", group: "appearance" },
  maxHeight: { label: "Azami yükseklik", group: "appearance" },
  renderer: { label: "Çizici", group: "advanced" },
  largeThreshold: { label: "Büyük veri eşiği", group: "advanced" },
  radius: { label: "Yarıçap", group: "appearance" },
  innerRadius: { label: "İç yarıçap", group: "appearance" },
  startAngle: { label: "Başlangıç açısı", group: "appearance" },
  roseType: { label: "Gül tipi", group: "appearance" },
  symbolSize: { label: "Sembol boyutu", group: "appearance" },
  lineWidth: { label: "Çizgi kalınlığı", group: "appearance" },
  step: { label: "Basamaklı", group: "appearance" },
  showSymbol: { label: "Sembolleri göster", group: "appearance" },
  barWidth: { label: "Çubuk genişliği", group: "appearance" },
  barGap: { label: "Çubuk aralığı", group: "appearance" },
  zoom: { label: "Yakınlaştırma", group: "appearance" },
  min: { label: "Alt sınır", group: "appearance" },
  max: { label: "Üst sınır", group: "appearance" },
  xAxisType: { label: "X ekseni türü", group: "appearance" },
  columns: { label: "Sütunlar", control: "list", group: "data" },
  series: { label: "Seriler", control: "list", group: "data" },
  yAxes: { label: "Y eksenleri", control: "list", group: "appearance" },
  thresholds: { label: "Eşikler", control: "list", group: "appearance" },
  referenceLines: { label: "Referans çizgileri", control: "list", group: "appearance" },
  layers: { label: "Katmanlar", control: "list", group: "data" },
  meta: { label: "Ek bilgi satırları", control: "list" },
  filters: { label: "Filtreler", control: "filters", group: "data" },
  sort: { label: "Sıralama", control: "sort", group: "data" },
  groupBy: { label: "Grupla", control: "fields", group: "data" },
  aggregates: { label: "Toplamlar", control: "json", group: "data", help: "[{ field, fn, as }]" },
  computed: {
    label: "Hesaplanan alanlar",
    control: "json",
    group: "data",
    help: "[{ field, expr }]",
  },
  totals: { label: "Genel toplam", group: "data" },
  datasource: { label: "Veri kaynağı", control: "datasource", group: "data" },
  page: { label: "Sayfalama", control: "json", group: "data" },
  pagination: { label: "Sayfalama", group: "behavior" },
  pageSize: { label: "Sayfa boyutu", group: "behavior" },
  pageSizes: { label: "Sayfa boyutları", control: "tags", group: "behavior" },
  searchable: { label: "Arama kutusu", group: "behavior" },
  filterable: { label: "Sütun filtreleri", group: "behavior" },
  sortable: { label: "Sıralanabilir", group: "behavior" },
  multiSort: { label: "Çoklu sıralama", group: "behavior" },
  resizable: { label: "Boyutlandırılabilir", group: "behavior" },
  selection: { label: "Seçim", group: "behavior" },
  checkbox: { label: "Onay kutusu", group: "behavior" },
  editable: { label: "Düzenlenebilir", group: "behavior" },
  copy: { label: "Kopyalama", group: "behavior" },
  paste: { label: "Yapıştırma", group: "behavior" },
  striped: { label: "Zebra", group: "appearance" },
  bordered: { label: "Kenarlıklı", group: "appearance" },
  compact: { label: "Sıkışık", group: "appearance" },
  virtual: { label: "Sanal kaydırma", group: "advanced" },
  rowNumbers: { label: "Satır numarası", group: "appearance" },
  showTotals: { label: "Toplam satırı", group: "data" },
  subtotals: { label: "Ara toplamlar", group: "data" },
  totalsLabel: { label: "Toplam etiketi", group: "appearance" },
  subtotalLabel: { label: "Ara toplam etiketi", group: "appearance" },
  groupsCollapsed: { label: "Gruplar kapalı", group: "behavior" },
  groupCount: { label: "Grup sayısı", group: "appearance" },
  currency: { label: "Para birimi" },
  autoColumns: { label: "Otomatik sütunlar", group: "data" },
  rowHeight: { label: "Satır yüksekliği", group: "appearance" },
  headerHeight: { label: "Başlık yüksekliği", group: "appearance" },
  columnMenu: { label: "Sütun menüsü", group: "behavior" },
  csvSeparator: { label: "CSV ayracı", group: "advanced" },
  detail: { label: "Detay satırı", control: "json", group: "advanced" },
  detailHeight: { label: "Detay yüksekliği", group: "advanced" },
  rowStyles: { label: "Satır stilleri", control: "json", group: "appearance" },
  rowClass: { label: "Satır sınıfı (ifade)", control: "expr", group: "appearance" },
  compare: { label: "Karşılaştırma", control: "json", group: "data", help: "{ field, fn, mode }" },
  gap: { label: "Boşluk", group: "layout" },
  minColumnWidth: { label: "Asgari sütun genişliği", group: "layout" },
  inheritData: { label: "Veriyi miras al", group: "data" },
  pageBreak: {
    label: "Sayfa sonu",
    control: "select",
    group: "layout",
    options: [
      { value: "before", label: "Önce" },
      { value: "after", label: "Sonra" },
      { value: "avoid", label: "Bölme" },
    ],
  },
  logo: { label: "Logo URL" },
  date: { label: "Tarih" },
  watermark: { label: "Filigran", group: "appearance" },
  fontFamily: { label: "Yazı tipi", group: "appearance" },
  fontSize: { label: "Yazı boyutu", group: "appearance" },
  showToolbar: { label: "Araç çubuğu", group: "behavior" },
  fileName: { label: "Dosya adı", group: "advanced" },
  filtersSummary: { label: "Filtre özeti", group: "appearance" },
  "page.size": { label: "Kağıt boyutu", group: "layout" },
  "page.orientation": {
    label: "Yön",
    group: "layout",
    options: [
      { value: "portrait", label: "Dikey" },
      { value: "landscape", label: "Yatay" },
    ],
  },
  "page.margins": { label: "Kenar boşluğu (mm)", group: "layout" },
  "page.preview": { label: "Kağıt önizlemesi", group: "layout" },
  "company.name": { label: "Firma adı", group: "general" },
  "company.address": { label: "Adres", group: "general" },
  "company.taxOffice": { label: "Vergi dairesi", group: "general" },
  "company.taxId": { label: "Vergi no", group: "general" },
  "company.phone": { label: "Telefon", group: "general" },
  "company.email": { label: "E-posta", group: "general" },
  "period.from": { label: "Dönem başı", group: "general" },
  "period.to": { label: "Dönem sonu", group: "general" },
  "period.label": { label: "Dönem etiketi", group: "general" },
  "header.left": { label: "Üst bilgi sol", group: "layout" },
  "header.center": { label: "Üst bilgi orta", group: "layout" },
  "header.right": { label: "Üst bilgi sağ", group: "layout" },
  "footer.left": { label: "Alt bilgi sol", group: "layout" },
  "footer.center": { label: "Alt bilgi orta", group: "layout" },
  "footer.right": { label: "Alt bilgi sağ", group: "layout" },
  filters_dashboard: { label: "Global filtreler", control: "list", group: "data" },
  columns_dashboard: { label: "Sütun sayısı", group: "layout" },
  rows_pivot: { label: "Satır boyutları", control: "fields", group: "data" },
  columns_pivot: { label: "Sütun boyutları", control: "fields", group: "data" },
  values_pivot: {
    label: "Ölçüler",
    control: "json",
    group: "data",
    help: "[{ field, fn, header, format }]",
  },
  rowTotals: { label: "Satır toplamları", group: "data" },
  columnTotals: { label: "Genel toplam satırı", group: "data" },
  totalsHeader: { label: "Toplam başlığı", group: "data" },
  columnSort: { label: "Sütun sırası", group: "data" },
  maxColumns: { label: "En çok sütun", group: "data" },
  pinRows: { label: "Boyutları sabitle", group: "appearance" },
  blankZero: { label: "Sıfırı boş göster", group: "appearance" },
  page_dashboard: { label: "Açılış sayfası (id)", group: "behavior" },
  breakpoints: { label: "Kesme noktaları", control: "json", group: "layout" },
  strings: { label: "Arayüz metinleri (i18n)", control: "json", group: "advanced" },
  "filterBar.position": { label: "Filtre çubuğu konumu", group: "appearance" },
  "filterBar.sticky": { label: "Yapışkan filtre çubuğu", group: "appearance" },
  "filterBar.chips": { label: "Filtre chip'leri", group: "appearance" },
  "filterBar.clearLabel": { label: "Temizle etiketi", group: "appearance" },
  inheritData_dashboard: { label: "Bileşenler pano verisini kullansın", group: "data" },
  compact_dashboard: { label: "Yerçekimi (boşlukları kapat)", group: "layout" },
  rowHeight_dashboard: { label: "Satır yüksekliği (px)", group: "layout" },
  gap_dashboard: { label: "Boşluk (px)", group: "layout" },
  crossFilter: { label: "Çapraz filtre", group: "behavior" },
  refresh: { label: "Yenileme (ms)", group: "behavior" },
  x: { label: "X", group: "layout" },
  y: { label: "Y", group: "layout" },
  w: { label: "Genişlik (sütun)", group: "layout" },
  h: { label: "Yükseklik (satır)", group: "layout" },
  minW: { label: "Asgari genişlik", group: "layout" },
  minH: { label: "Asgari yükseklik", group: "layout" },
  maxW: { label: "Azami genişlik", group: "layout" },
  maxH: { label: "Azami yükseklik", group: "layout" },
  static: { label: "Sabit (taşınamaz)", group: "layout" },
  applyFilters: { label: "Global filtreleri uygula", group: "data" },
  card: { label: "Kart görünümü", group: "appearance" },
  center: { label: "Merkez [enlem, boylam]", control: "tags", group: "appearance" },
  tiles: { label: "Karo sağlayıcı", group: "appearance" },
  popup: { label: "Açılır pencere şablonu", control: "textarea", group: "appearance" },
  fit: { label: "Veriye sığdır", group: "behavior" },
};

const DATA_KEYS = new Set(["aggregate", "fn", "expr", "field", "value", "totals", "search"]);

/** Keys that are generic data pipeline options available to every component. */
export const PIPELINE_KEYS = ["datasource", "filters", "sort", "groupBy", "aggregates", "computed"];

/**
 * Picks the primary JSON type of a property schema ("string" for ["string","null"]).
 * @param {Schema} prop
 */
export function primaryType(prop) {
  const t = prop.type;
  const types = Array.isArray(t) ? t : t ? [t] : [];
  const order = ["boolean", "integer", "number", "string", "array", "object"];
  if (prop.enum) return "enum";
  if (prop.const !== undefined) return "const";
  // Mixed number/string (height: 320 or "40vh") edits as text; numeric input converts.
  if (types.includes("string") && (types.includes("number") || types.includes("integer"))) {
    return "string";
  }
  for (const o of order) if (types.includes(o)) return o;
  return "any";
}

/**
 * Builds the descriptor for one schema property.
 * @param {string} key
 * @param {Schema} prop * @param {{ hintKey?: string, group?: string, allowHidden?: boolean }} [opts]
 * @returns {FieldDescriptor|null}
 */
export function describeProperty(key, prop, opts = {}) {
  if (!isSafeKey(key) || (HIDDEN.has(key) && !opts.allowHidden)) return null;
  const hint = HINTS[opts.hintKey ?? key] ?? HINTS[key] ?? {};
  const type = primaryType(prop);
  if (type === "const") return null;
  /** @type {FieldDescriptor} */
  const d = {
    key,
    label: hint.label ?? humanize(key),
    control: "text",
    group: hint.group ?? opts.group ?? defaultGroup(key, type),
    help: hint.help ?? prop.description,
    defaultValue: prop.default,
  };
  if (prop.enum) {
    d.control = "select";
    d.options = prop.enum.map((v) => ({ value: v, label: optionLabel(key, v) }));
  } else if (type === "boolean") d.control = "checkbox";
  else if (type === "integer" || type === "number") {
    d.control = "number";
    if (type === "integer") d.step = 1;
    if (typeof prop.minimum === "number") d.min = prop.minimum;
    if (typeof prop.maximum === "number") d.max = prop.maximum;
  } else if (type === "array") {
    const items = prop.items;
    if (items && primaryType(items) === "string") d.control = "tags";
    else if (items && items.type === "object" && items.properties && LIST_KEYS[key]) {
      d.control = "list";
      d.itemFields = listItemFields(key, items);
    } else d.control = "json";
  } else if (type === "object") d.control = "json";
  else if (/^(when|validate|rowClass)$/.test(key)) d.control = "expr";
  if (hint.control) d.control = hint.control;
  if (hint.options) d.options = hint.options;
  if (hint.placeholder) d.placeholder = hint.placeholder;
  if (d.control === "select" && key === "fn") {
    d.options = listAggregators().map((v) => ({ value: v, label: v }));
  }
  if (d.control === "list" && !d.itemFields && prop.items?.properties) {
    d.itemFields = listItemFields(key, prop.items);
  }
  if (d.control === "format") d.options = FORMAT_OPTIONS;
  return d;
}

/**
 * Descriptors for the editable keys of a list item (columns, series, ...).
 * @param {string} key
 * @param {Schema} itemSchema
 */
export function listItemFields(key, itemSchema) {
  const keys = LIST_KEYS[key] ?? Object.keys(itemSchema.properties ?? {}).slice(0, 8);
  /** @type {FieldDescriptor[]} */
  const out = [];
  for (const k of keys) {
    const prop = itemSchema.properties?.[k];
    if (!prop) continue; // Item-level `type` (column type, series type, layer type) is a real option here.
    const d = describeProperty(k, prop, { group: "data", allowHidden: k === "type" });
    if (!d || d.control === "list" || d.control === "json") continue;
    if (k === "aggregate" && d.control === "checkbox") {
      d.control = "select";
      d.options = listAggregators().map((v) => ({ value: v, label: v }));
      d.defaultValue = undefined;
    }
    out.push(d);
  }
  return out;
}

/**
 * @param {string} key
 * @param {string} type
 */
function defaultGroup(key, type) {
  if (/Field$|^field$/.test(key) || DATA_KEYS.has(key)) return "data";
  if (type === "boolean") return "appearance";
  if (type === "object" || type === "array") return "advanced";
  return "general";
}

/** @param {string} key @param {unknown} value */
function optionLabel(key, value) {
  if (key === "chart" && typeof value === "string") return CHART_KIND_LABELS[value] ?? value;
  if (value === "asc") return "Artan";
  if (value === "desc") return "Azalan";
  return String(value);
}

/** @param {string} key */
export function humanize(key) {
  const last = key.split(".").pop() ?? key;
  return last.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
}

/**
 * Descriptors from a schema's `properties`, flattening one level of nested objects whose
 * members are primitives (page.size, company.name) so they render as plain inputs.
 * @param {Schema|undefined} schema
 * @param {{ prefix?: string, group?: string, hintSuffix?: string }} [opts]
 * @returns {FieldDescriptor[]}
 */
export function fieldsFromSchema(schema, opts = {}) {
  /** @type {FieldDescriptor[]} */
  const out = [];
  if (!schema?.properties) return out;
  for (const [key, prop] of Object.entries(schema.properties)) {
    if (!isSafeKey(key) || HIDDEN.has(key)) continue;
    /** @type {string} */
    const full = opts.prefix ? `${opts.prefix}.${key}` : key;
    const hintKey = opts.hintSuffix && HINTS[`${key}_${opts.hintSuffix}`]
      ? `${key}_${opts.hintSuffix}`
      : full;
    if (
      primaryType(prop) === "object" && prop.properties && !opts.prefix
    ) {
      const nested = Object.values(prop.properties).every((p) =>
        !["object", "array"].includes(primaryType(p))
      );
      if (nested) {
        out.push(...fieldsFromSchema(prop, { prefix: full, group: opts.group }));
        continue;
      }
    }
    const d = describeProperty(full, prop, { hintKey, group: opts.group });
    if (d) out.push(d);
  }
  return out;
}

/** Common fields every component accepts (from the base schema), in display order. */
export const COMMON_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "title", label: "Başlık", control: "text", group: "general" },
  { key: "subtitle", label: "Alt başlık", control: "text", group: "general" },
  {
    key: "visible",
    label: "Görünürlük (ifade)",
    control: "expr",
    group: "behavior",
    help: HINTS.visible.help,
  },
]);

export const PIPELINE_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "datasource", label: "Veri kaynağı", control: "datasource", group: "data" },
  { key: "filters", label: "Filtreler", control: "filters", group: "data" },
  { key: "sort", label: "Sıralama", control: "sort", group: "data" },
  { key: "groupBy", label: "Grupla", control: "fields", group: "data" },
  {
    key: "aggregates",
    label: "Toplamlar",
    control: "json",
    group: "data",
    help: "[{ field, fn, as }]",
  },
  {
    key: "computed",
    label: "Hesaplanan alanlar",
    control: "json",
    group: "data",
    help: "[{ field, expr }]",
  },
]);

export const WIDGET_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "title", label: "Kart başlığı", control: "text", group: "general" },
  { key: "subtitle", label: "Kart alt başlığı", control: "text", group: "general" },
  { key: "x", label: "X", control: "number", group: "layout", min: 0, step: 1 },
  { key: "y", label: "Y", control: "number", group: "layout", min: 0, step: 1 },
  { key: "w", label: "Genişlik (sütun)", control: "number", group: "layout", min: 1, step: 1 },
  { key: "h", label: "Yükseklik (satır)", control: "number", group: "layout", min: 1, step: 1 },
  { key: "minW", label: "Asgari genişlik", control: "number", group: "layout", min: 1, step: 1 },
  { key: "minH", label: "Asgari yükseklik", control: "number", group: "layout", min: 1, step: 1 },
  {
    key: "static",
    label: "Sabit (taşınamaz)",
    control: "checkbox",
    group: "layout",
    defaultValue: false,
  },
  {
    key: "applyFilters",
    label: "Global filtreleri uygula",
    control: "checkbox",
    group: "data",
    defaultValue: true,
  },
  {
    key: "card",
    label: "Kart görünümü",
    control: "checkbox",
    group: "appearance",
    defaultValue: true,
  },
]);

export const PAGE_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "id", label: "Kimlik", control: "text", group: "general" },
  { key: "title", label: "Başlık", control: "text", group: "general" },
]);

export const REPORT_SECTION_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "sectionTitle", label: "Bölüm başlığı", control: "text", group: "layout" },
  {
    key: "pageBreak",
    label: "Sayfa sonu",
    control: "select",
    group: "layout",
    options: HINTS.pageBreak.options,
  },
]);

export const THEME_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "theme.colors.primary", label: "Ana renk", control: "color", group: "appearance" },
  { key: "theme.colors.background", label: "Arka plan", control: "color", group: "appearance" },
  { key: "theme.colors.surface", label: "Yüzey", control: "color", group: "appearance" },
  { key: "theme.colors.text", label: "Metin rengi", control: "color", group: "appearance" },
  { key: "theme.colors.muted", label: "Soluk metin", control: "color", group: "appearance" },
  { key: "theme.colors.border", label: "Kenarlık", control: "color", group: "appearance" },
  { key: "theme.colors.positive", label: "Pozitif", control: "color", group: "appearance" },
  { key: "theme.colors.negative", label: "Negatif", control: "color", group: "appearance" },
  { key: "theme.typography.fontFamily", label: "Yazı tipi", control: "text", group: "appearance" },
  {
    key: "theme.typography.fontSize",
    label: "Yazı boyutu",
    control: "text",
    group: "appearance",
    placeholder: "14px",
  },
  {
    key: "theme.radius.md",
    label: "Köşe yarıçapı",
    control: "text",
    group: "appearance",
    placeholder: "8px",
  },
  { key: "theme.chart.palette", label: "Grafik paleti", control: "tags", group: "appearance" },
]);

/**
 * Builds the grouped form for a node.
 * @param {{ kind: "component"|"widget"|"page", node: Record<string, any>, schema?: Schema, parentType?: string, isRoot?: boolean }} input
 * @returns {{ id: string, label: string, fields: FieldDescriptor[] }[]}
 */
export function formForNode(input) {
  /** @type {FieldDescriptor[]} */
  let fields = [];
  if (input.kind === "page") fields = PAGE_FIELDS;
  else if (input.kind === "widget") {
    fields = [...WIDGET_FIELDS, ...componentFields(input.node.component, input.schema, false)];
  } else {
    fields = componentFields(input.node, input.schema, input.isRoot === true);
    if (input.parentType === "report") fields = [...fields, ...REPORT_SECTION_FIELDS];
  }
  const seen = new Set();
  fields = fields.filter((f) => (seen.has(f.key) ? false : (seen.add(f.key), true)));
  return GROUPS.map((g) => ({ ...g, fields: fields.filter((f) => f.group === g.id) })).filter((g) =>
    g.fields.length
  );
}

/**
 * @param {Record<string, any>} node
 * @param {Schema|undefined} schema
 * @param {boolean} isRoot
 */
function componentFields(node, schema, isRoot) {
  const type = String(node?.type ?? "");
  const own = fieldsFromSchema(schema, {
    hintSuffix: type === "dashboard" ? "dashboard" : undefined,
  });
  const isLayout = type === "row" || type === "column";
  const common = isLayout ? COMMON_FIELDS.filter((f) => f.key !== "subtitle") : COMMON_FIELDS;
  const pipeline = isLayout || type === "text" || type === "html" ? [] : PIPELINE_FIELDS;
  const theme = isRoot ? THEME_FIELDS : [];
  return [...common, ...own, ...pipeline, ...theme];
}

/**
 * Reads a dotted key from a node.
 * @param {Record<string, any>} node
 * @param {string} key
 */
export function readField(node, key) {
  /** @type {any} */
  let cur = node;
  for (const part of key.split(".")) {
    if (!isPlainObject(cur) || !isSafeKey(part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/**
 * Converts raw input text/state into the value stored in the spec. Returns `undefined` to
 * delete the key (empty input or the schema default), and throws on invalid JSON/numbers.
 * @param {FieldDescriptor} d
 * @param {unknown} raw
 */
export function coerceInput(d, raw) {
  const empty = raw === "" || raw === null || raw === undefined;
  switch (d.control) {
    case "checkbox": {
      const v = raw === true || raw === "true" || raw === "on";
      return d.defaultValue !== undefined && v === d.defaultValue ? undefined : v;
    }
    case "number": {
      if (empty) return undefined;
      const n = typeof raw === "number" ? raw : Number(String(raw).replace(",", "."));
      if (!Number.isFinite(n)) throw new TypeError(`"${d.label}" sayı olmalı`);
      return d.defaultValue === n ? undefined : n;
    }
    case "tags":
    case "fields": {
      if (Array.isArray(raw)) return raw.length ? raw : undefined;
      if (empty) return undefined;
      const parts = String(raw).split(",").map((s) => s.trim()).filter(Boolean)
        .map((s) => (NUMERIC_TAG.test(s) ? Number(s) : s));
      return parts.length ? parts : undefined;
    }
    case "json": {
      if (empty) return undefined;
      if (typeof raw !== "string") return raw;
      try {
        return JSON.parse(raw);
      } catch (err) {
        throw new TypeError(
          `"${d.label}" geçerli JSON olmalı: ${/** @type {Error} */ (err).message}`,
        );
      }
    }
    case "select":
    case "format": {
      if (empty) return undefined;
      const opt = d.options?.find((o) => String(o.value) === String(raw));
      const v = opt ? opt.value : raw;
      return d.defaultValue !== undefined && v === d.defaultValue ? undefined : v;
    }
    default:
      if (empty) return undefined;
      return typeof raw === "string" && d.control !== "textarea" && d.control !== "expr" &&
          NUMERIC_TAG.test(raw) && d.key === "height"
        ? Number(raw)
        : raw;
  }
}
const NUMERIC_TAG = /^-?\d+(\.\d+)?$/;

/**
 * Text shown in an input for a stored value.
 * @param {FieldDescriptor} d
 * @param {unknown} value
 */
export function displayValue(d, value) {
  if (value === undefined || value === null) {
    return d.control === "checkbox" ? Boolean(d.defaultValue) : "";
  }
  switch (d.control) {
    case "checkbox":
      return value === true;
    case "tags":
    case "fields":
      return Array.isArray(value) ? value.join(", ") : String(value);
    case "json":
      return typeof value === "string" ? value : JSON.stringify(value, null, 2);
    case "format":
    case "select":
      return typeof value === "object" ? JSON.stringify(value) : String(value);
    default:
      return typeof value === "object" ? JSON.stringify(value) : String(value);
  }
}

/* ------------------------------- filter builder --------------------------------- */

/** @typedef {{ field?: string, op?: string, value?: unknown, value2?: unknown, expr?: string }} FilterRow */

/**
 * Flattens a filter spec into editable rows. Nested or/not groups are kept as expression-less
 * rows the builder shows read-only (they survive round-trips untouched).
 * @param {unknown} filters
 * @returns {{ rows: FilterRow[], extra: unknown[] }}
 */
export function toFilterRows(filters) {
  /** @type {FilterRow[]} */
  const rows = [];
  /** @type {unknown[]} */
  const extra = [];
  const list = filters === undefined || filters === null
    ? []
    : Array.isArray(filters)
    ? filters
    : isPlainObject(filters) && Array.isArray(filters.and)
    ? filters.and
    : [filters];
  for (const f of list) {
    if (isPlainObject(f) && typeof f.expr === "string" && Object.keys(f).length === 1) {
      rows.push({ expr: f.expr });
    } else if (isPlainObject(f) && typeof f.field === "string") {
      const op = typeof f.op === "string" ? f.op : "eq";
      const row = /** @type {FilterRow} */ ({ field: f.field, op });
      if (op === "between" && Array.isArray(f.value)) {
        row.value = f.value[0];
        row.value2 = f.value[1];
      } else if ((op === "in" || op === "nin") && Array.isArray(f.value)) {
        row.value = f.value.join(", ");
      } else row.value = f.value;
      rows.push(row);
    } else extra.push(f);
  }
  return { rows, extra };
}

/**
 * Rebuilds the filter spec from rows: a single filter stays bare, several become `{ and }`.
 * @param {FilterRow[]} rows
 * @param {unknown[]} [extra]
 */
export function fromFilterRows(rows, extra = []) {
  /** @type {unknown[]} */
  const out = [];
  for (const r of rows) {
    if (typeof r.expr === "string") {
      if (r.expr.trim()) out.push({ expr: r.expr });
      continue;
    }
    if (!r.field || !r.op) continue;
    const def = FILTER_OPS.find((o) => o.value === r.op);
    /** @type {Record<string, unknown>} */
    const f = { field: r.field, op: r.op };
    if (def?.arity === 2) f.value = [parseScalar(r.value), parseScalar(r.value2)];
    else if (def?.arity === 1) {
      f.value = r.op === "in" || r.op === "nin"
        ? String(r.value ?? "").split(",").map((s) => parseScalar(s.trim())).filter((v) => v !== "")
        : parseScalar(r.value);
    }
    out.push(f);
  }
  out.push(...extra);
  if (!out.length) return undefined;
  return out.length === 1 ? out[0] : { and: out };
}

/** "12" → 12, "true" → true, otherwise the string. @param {unknown} v */
export function parseScalar(v) {
  if (typeof v !== "string") return v;
  const s = v.trim();
  if (s === "true") return true;
  if (s === "false") return false;
  if (NUMERIC_TAG.test(s)) return Number(s);
  return s;
}

/* -------------------------------- sort builder ---------------------------------- */

/** @typedef {{ field: string, dir: "asc"|"desc" }} SortRow */

/**
 * @param {unknown} sort
 * @returns {SortRow[]}
 */
export function toSortRows(sort) {
  if (sort === undefined || sort === null || sort === "") return [];
  const list = Array.isArray(sort) ? sort : [sort];
  /** @type {SortRow[]} */
  const rows = [];
  for (const s of list) {
    if (typeof s === "string") {
      const m = s.match(/^(-?)([^:]+)(?::(asc|desc))?$/);
      if (m) rows.push({ field: m[2], dir: m[1] === "-" || m[3] === "desc" ? "desc" : "asc" });
    } else if (isPlainObject(s) && typeof s.field === "string") {
      rows.push({ field: s.field, dir: s.dir === "desc" ? "desc" : "asc" });
    }
  }
  return rows;
}

/** @param {SortRow[]} rows */
export function fromSortRows(rows) {
  const clean = rows.filter((r) => r.field);
  if (!clean.length) return undefined;
  const out = clean.map((r) => ({ field: r.field, dir: r.dir }));
  return out.length === 1 ? out[0] : out;
}
