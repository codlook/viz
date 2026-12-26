// Property-panel model: turns a component's JSON schema into grouped form field descriptors,
// with localized labels and better controls for well-known keys (field pickers, expression
// editors, list editors). Pure; the designer component renders the descriptors. `label` and `help`
// in the tables below are message keys; the functions return descriptors with resolved texts.

import { isPlainObject, isSafeKey } from "../core/safe.js";
import { listAggregators } from "../core/data/aggregate.js";
import { TR } from "./messages.js";

/** @import { Translate } from "./messages.js" */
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
  { id: "general", label: "general" },
  { id: "data", label: "data" },
  { id: "appearance", label: "appearance" },
  { id: "behavior", label: "behavior" },
  { id: "layout", label: "layout" },
  { id: "advanced", label: "advanced" },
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
  line: "chartLine",
  area: "chartArea",
  bar: "chartBar",
  column: "chartBar",
  hbar: "chartHbar",
  pie: "chartPie",
  donut: "chartDonut",
  scatter: "chartScatter",
  bubble: "chartBubble",
  radar: "chartRadar",
  funnel: "chartFunnel",
  gauge: "chartGauge",
  treemap: "chartTreemap",
  heatmap: "chartHeatmap",
  waterfall: "chartWaterfall",
  sankey: "chartSankey",
  candlestick: "chartCandlestick",
});

export const FORMAT_OPTIONS = [
  { value: "number", label: "formatNumber" },
  { value: "integer", label: "formatInteger" },
  { value: "currency", label: "propCurrency" },
  { value: "percent", label: "formatPercent" },
  { value: "date", label: "propDate" },
  { value: "datetime", label: "formatDatetime" },
  { value: "text", label: "propText" },
  { value: "boolean", label: "formatBoolean" },
  { value: "bytes", label: "formatBytes" },
];

/** @type {{ value: string, label: string, arity: 0|1|2 }[]} */
export const FILTER_OPS = [
  { value: "eq", label: "opEq", arity: 1 },
  { value: "neq", label: "opNeq", arity: 1 },
  { value: "gt", label: "opGt", arity: 1 },
  { value: "gte", label: "opGte", arity: 1 },
  { value: "lt", label: "opLt", arity: 1 },
  { value: "lte", label: "opLte", arity: 1 },
  { value: "between", label: "opBetween", arity: 2 },
  { value: "in", label: "opIn", arity: 1 },
  { value: "nin", label: "opNin", arity: 1 },
  { value: "contains", label: "opContains", arity: 1 },
  { value: "notContains", label: "opNotContains", arity: 1 },
  { value: "startsWith", label: "opStartsWith", arity: 1 },
  { value: "endsWith", label: "opEndsWith", arity: 1 },
  { value: "isNull", label: "opIsNull", arity: 0 },
  { value: "notNull", label: "opNotNull", arity: 0 },
  { value: "isEmpty", label: "opIsEmpty", arity: 0 },
  { value: "notEmpty", label: "opNotEmpty", arity: 0 },
  { value: "isTrue", label: "opIsTrue", arity: 0 },
  { value: "isFalse", label: "opIsFalse", arity: 0 },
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
  id: { label: "propId", group: "advanced" },
  class: { label: "propClass", group: "advanced" },
  title: { label: "propTitle" },
  subtitle: { label: "propSubtitle" },
  label: { label: "propLabel" },
  sectionTitle: { label: "propSectionTitle" },
  visible: {
    label: "propVisible",
    control: "expr",
    group: "behavior",
    help: "propVisibleHelp",
  },
  locale: { label: "propLocale", group: "advanced" },
  emptyText: { label: "propEmptyText", group: "appearance" },
  loadingText: { label: "propLoadingText", group: "appearance" },
  text: {
    label: "propText",
    control: "textarea",
    help: "propTextHelp",
  },
  html: { label: "propHtml", control: "textarea" },
  as: { label: "propHtmlTag" },
  align: { label: "propAlign", group: "appearance" },
  field: { label: "propField", control: "field", group: "data" },
  fn: { label: "propAggregation", control: "select", group: "data" },
  expr: { label: "propExpression", control: "expr", group: "data" },
  value: { label: "propFixedValue", group: "data" },
  format: { label: "propFormat", control: "format", group: "appearance" },
  chart: { label: "propChartKind", control: "select" },
  xField: { label: "propXField", control: "field", group: "data" },
  yField: { label: "propYField", control: "field", group: "data" },
  yFields: { label: "propYFields", control: "fields", group: "data" },
  seriesField: { label: "propSeriesField", control: "field", group: "data" },
  nameField: { label: "propNameField", control: "field", group: "data" },
  valueField: { label: "propValueField", control: "field", group: "data" },
  sizeField: { label: "propSizeField", control: "field", group: "data" },
  colorField: { label: "propColorField", control: "field", group: "data" },
  dateField: { label: "propDateField", control: "field", group: "data" },
  parentField: { label: "propParentField", control: "field", group: "data" },
  idField: { label: "propIdField", control: "field", group: "data" },
  sourceField: { label: "propSourceField", control: "field", group: "data" },
  targetField: { label: "propTargetField", control: "field", group: "data" },
  openField: { label: "propOpenField", control: "field", group: "data" },
  closeField: { label: "propCloseField", control: "field", group: "data" },
  lowField: { label: "propLowField", control: "field", group: "data" },
  highField: { label: "propHighField", control: "field", group: "data" },
  latField: { label: "propLatField", control: "field", group: "data" },
  lngField: { label: "propLngField", control: "field", group: "data" },
  labelField: { label: "propLabelField", control: "field", group: "data" },
  keyField: { label: "propKeyField", control: "field", group: "data" },
  aggregate: { label: "propAggregation", group: "data" },
  stacked: { label: "propStacked", group: "appearance" },
  percentStacked: { label: "propPercentStacked", group: "appearance" },
  smooth: { label: "propSmooth", group: "appearance" },
  area: { label: "propArea", group: "appearance" },
  gradient: { label: "propGradient", group: "appearance" },
  horizontal: { label: "propHorizontal", group: "appearance" },
  legend: { label: "propLegend", group: "appearance" },
  tooltip: { label: "propTooltip", group: "appearance" },
  labels: { label: "propValueLabels", group: "appearance" },
  crosshair: { label: "propCrosshair", group: "appearance" },
  dataZoom: { label: "propZoom", group: "behavior" },
  toolbox: { label: "propToolbox", group: "behavior" },
  animation: { label: "propAnimation", group: "behavior" },
  colors: {
    label: "propColors",
    control: "tags",
    group: "appearance",
    help: "propColorsHelp",
  },
  height: { label: "propHeight", group: "appearance" },
  maxHeight: { label: "propMaxHeight", group: "appearance" },
  renderer: { label: "propRenderer", group: "advanced" },
  largeThreshold: { label: "propLargeThreshold", group: "advanced" },
  radius: { label: "propRadius", group: "appearance" },
  innerRadius: { label: "propInnerRadius", group: "appearance" },
  startAngle: { label: "propStartAngle", group: "appearance" },
  roseType: { label: "propRoseType", group: "appearance" },
  symbolSize: { label: "propSymbolSize", group: "appearance" },
  lineWidth: { label: "propLineWidth", group: "appearance" },
  step: { label: "propStep", group: "appearance" },
  showSymbol: { label: "propShowSymbol", group: "appearance" },
  barWidth: { label: "propBarWidth", group: "appearance" },
  barGap: { label: "propBarGap", group: "appearance" },
  zoom: { label: "propZoom", group: "appearance" },
  min: { label: "propMin", group: "appearance" },
  max: { label: "propMax", group: "appearance" },
  xAxisType: { label: "propXAxisType", group: "appearance" },
  columns: { label: "propColumns", control: "list", group: "data" },
  series: { label: "propSeries", control: "list", group: "data" },
  yAxes: { label: "propYAxes", control: "list", group: "appearance" },
  thresholds: { label: "propThresholds", control: "list", group: "appearance" },
  referenceLines: { label: "propReferenceLines", control: "list", group: "appearance" },
  layers: { label: "propLayers", control: "list", group: "data" },
  meta: { label: "propMeta", control: "list" },
  filters: { label: "propFilters", control: "filters", group: "data" },
  sort: { label: "propSort", control: "sort", group: "data" },
  groupBy: { label: "propGroupBy", control: "fields", group: "data" },
  aggregates: {
    label: "propAggregates",
    control: "json",
    group: "data",
    help: "[{ field, fn, as }]",
  },
  computed: {
    label: "propComputed",
    control: "json",
    group: "data",
    help: "[{ field, expr }]",
  },
  totals: { label: "propTotals", group: "data" },
  datasource: { label: "propDatasource", control: "datasource", group: "data" },
  page: { label: "propPaging", control: "json", group: "data" },
  pagination: { label: "propPaging", group: "behavior" },
  pageSize: { label: "propPageSize", group: "behavior" },
  pageSizes: { label: "propPageSizes", control: "tags", group: "behavior" },
  searchable: { label: "propSearchable", group: "behavior" },
  filterable: { label: "propFilterable", group: "behavior" },
  sortable: { label: "propSortable", group: "behavior" },
  multiSort: { label: "propMultiSort", group: "behavior" },
  resizable: { label: "propResizable", group: "behavior" },
  selection: { label: "propSelection", group: "behavior" },
  checkbox: { label: "propCheckbox", group: "behavior" },
  editable: { label: "propEditable", group: "behavior" },
  copy: { label: "propCopy", group: "behavior" },
  paste: { label: "propPaste", group: "behavior" },
  striped: { label: "propStriped", group: "appearance" },
  bordered: { label: "propBordered", group: "appearance" },
  compact: { label: "propCompact", group: "appearance" },
  virtual: { label: "propVirtual", group: "advanced" },
  rowNumbers: { label: "propRowNumbers", group: "appearance" },
  showTotals: { label: "propShowTotals", group: "data" },
  subtotals: { label: "propSubtotals", group: "data" },
  totalsLabel: { label: "propTotalsLabel", group: "appearance" },
  subtotalLabel: { label: "propSubtotalLabel", group: "appearance" },
  groupsCollapsed: { label: "propGroupsCollapsed", group: "behavior" },
  groupCount: { label: "propGroupCount", group: "appearance" },
  currency: { label: "propCurrency" },
  autoColumns: { label: "propAutoColumns", group: "data" },
  rowHeight: { label: "propRowHeight", group: "appearance" },
  headerHeight: { label: "propHeaderHeight", group: "appearance" },
  columnMenu: { label: "propColumnMenu", group: "behavior" },
  csvSeparator: { label: "propCsvSeparator", group: "advanced" },
  detail: { label: "propDetail", control: "json", group: "advanced" },
  detailHeight: { label: "propDetailHeight", group: "advanced" },
  rowStyles: { label: "propRowStyles", control: "json", group: "appearance" },
  rowClass: { label: "propRowClass", control: "expr", group: "appearance" },
  compare: { label: "propCompare", control: "json", group: "data", help: "{ field, fn, mode }" },
  gap: { label: "propGap", group: "layout" },
  minColumnWidth: { label: "propMinColumnWidth", group: "layout" },
  inheritData: { label: "propInheritData", group: "data" },
  pageBreak: {
    label: "propPageBreak",
    control: "select",
    group: "layout",
    options: [
      { value: "before", label: "breakBefore" },
      { value: "after", label: "breakAfter" },
      { value: "avoid", label: "breakAvoid" },
    ],
  },
  logo: { label: "propLogo" },
  date: { label: "propDate" },
  watermark: { label: "propWatermark", group: "appearance" },
  fontFamily: { label: "propFontFamily", group: "appearance" },
  fontSize: { label: "propFontSize", group: "appearance" },
  showToolbar: { label: "propShowToolbar", group: "behavior" },
  fileName: { label: "propFileName", group: "advanced" },
  filtersSummary: { label: "propFiltersSummary", group: "appearance" },
  "page.size": { label: "propPaperSize", group: "layout" },
  "page.orientation": {
    label: "propOrientation",
    group: "layout",
    options: [
      { value: "portrait", label: "portrait" },
      { value: "landscape", label: "landscape" },
    ],
  },
  "page.margins": { label: "propMargins", group: "layout" },
  "page.preview": { label: "propPaperPreview", group: "layout" },
  "company.name": { label: "propCompanyName", group: "general" },
  "company.address": { label: "propCompanyAddress", group: "general" },
  "company.taxOffice": { label: "propTaxOffice", group: "general" },
  "company.taxId": { label: "propTaxId", group: "general" },
  "company.phone": { label: "propPhone", group: "general" },
  "company.email": { label: "propEmail", group: "general" },
  "period.from": { label: "propPeriodFrom", group: "general" },
  "period.to": { label: "propPeriodTo", group: "general" },
  "period.label": { label: "propPeriodLabel", group: "general" },
  "header.left": { label: "propHeaderLeft", group: "layout" },
  "header.center": { label: "propHeaderCenter", group: "layout" },
  "header.right": { label: "propHeaderRight", group: "layout" },
  "footer.left": { label: "propFooterLeft", group: "layout" },
  "footer.center": { label: "propFooterCenter", group: "layout" },
  "footer.right": { label: "propFooterRight", group: "layout" },
  filters_dashboard: { label: "propGlobalFilters", control: "list", group: "data" },
  columns_dashboard: { label: "propColumnCount", group: "layout" },
  rows_pivot: { label: "propRowDimensions", control: "fields", group: "data" },
  columns_pivot: { label: "propColumnDimensions", control: "fields", group: "data" },
  values_pivot: {
    label: "propMeasures",
    control: "json",
    group: "data",
    help: "[{ field, fn, header, format }]",
  },
  rowTotals: { label: "propRowTotals", group: "data" },
  columnTotals: { label: "propColumnTotals", group: "data" },
  totalsHeader: { label: "propTotalsHeader", group: "data" },
  columnSort: { label: "propColumnSort", group: "data" },
  maxColumns: { label: "propMaxColumns", group: "data" },
  pinRows: { label: "propPinRows", group: "appearance" },
  blankZero: { label: "propBlankZero", group: "appearance" },
  page_dashboard: { label: "propStartPage", group: "behavior" },
  breakpoints: { label: "propBreakpoints", control: "json", group: "layout" },
  strings: { label: "propStrings", control: "json", group: "advanced" },
  "filterBar.position": { label: "propFilterBarPosition", group: "appearance" },
  "filterBar.sticky": { label: "propFilterBarSticky", group: "appearance" },
  "filterBar.chips": { label: "propFilterBarChips", group: "appearance" },
  "filterBar.clearLabel": { label: "propFilterBarClearLabel", group: "appearance" },
  inheritData_dashboard: { label: "propInheritDashboardData", group: "data" },
  compact_dashboard: { label: "propGravity", group: "layout" },
  rowHeight_dashboard: { label: "propRowHeightPx", group: "layout" },
  gap_dashboard: { label: "propGapPx", group: "layout" },
  crossFilter: { label: "propCrossFilter", group: "behavior" },
  refresh: { label: "propRefresh", group: "behavior" },
  x: { label: "propX", group: "layout" },
  y: { label: "propY", group: "layout" },
  w: { label: "propWidthColumns", group: "layout" },
  h: { label: "propHeightRows", group: "layout" },
  minW: { label: "propMinWidth", group: "layout" },
  minH: { label: "propMinHeight", group: "layout" },
  maxW: { label: "propMaxWidth", group: "layout" },
  maxH: { label: "propMaxHeight", group: "layout" },
  static: { label: "propStatic", group: "layout" },
  applyFilters: { label: "propApplyFilters", group: "data" },
  card: { label: "propCard", group: "appearance" },
  center: { label: "propCenter", control: "tags", group: "appearance" },
  tiles: { label: "propTiles", group: "appearance" },
  popup: { label: "propPopup", control: "textarea", group: "appearance" },
  fit: { label: "propFitToData", group: "behavior" },
};

/**
 * @param {{ value: unknown, label: string }[]} options
 * @param {Translate} t
 */
function localizeOptions(options, t) {
  return options.map((o) => ({ ...o, label: t(o.label) }));
}

/**
 * Resolves the message keys of table descriptors. Labels that are no key ("—", syntax help such
 * as "[{ field, expr }]") pass through unchanged.
 * @param {FieldDescriptor[]} fields
 * @param {Translate} t
 * @returns {FieldDescriptor[]}
 */
export function localizeFields(fields, t) {
  return fields.map((f) => ({
    ...f,
    label: t(f.label),
    ...(f.help ? { help: t(f.help) } : {}),
    ...(f.options ? { options: localizeOptions(f.options, t) } : {}),
  }));
}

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
 * @param {Schema} prop * @param {{ hintKey?: string, group?: string, allowHidden?: boolean, t?: Translate }} [opts]
 * @returns {FieldDescriptor|null}
 */
export function describeProperty(key, prop, opts = {}) {
  if (!isSafeKey(key) || (HIDDEN.has(key) && !opts.allowHidden)) return null;
  const t = opts.t ?? TR;
  const hint = HINTS[opts.hintKey ?? key] ?? HINTS[key] ?? {};
  const type = primaryType(prop);
  if (type === "const") return null;
  /** @type {FieldDescriptor} */
  const d = {
    key,
    label: hint.label ? t(hint.label) : humanize(key),
    control: "text",
    group: hint.group ?? opts.group ?? defaultGroup(key, type),
    help: hint.help ? t(hint.help) : prop.description,
    defaultValue: prop.default,
  };
  if (prop.enum) {
    d.control = "select";
    d.options = prop.enum.map((v) => ({ value: v, label: optionLabel(key, v, t) }));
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
      d.itemFields = listItemFields(key, items, t);
    } else d.control = "json";
  } else if (type === "object") d.control = "json";
  else if (/^(when|validate|rowClass)$/.test(key)) d.control = "expr";
  if (hint.control) d.control = hint.control;
  if (hint.options) d.options = localizeOptions(hint.options, t);
  if (hint.placeholder) d.placeholder = hint.placeholder;
  if (d.control === "select" && key === "fn") {
    d.options = listAggregators().map((v) => ({ value: v, label: v }));
  }
  if (d.control === "list" && !d.itemFields && prop.items?.properties) {
    d.itemFields = listItemFields(key, prop.items, t);
  }
  if (d.control === "format") d.options = localizeOptions(FORMAT_OPTIONS, t);
  return d;
}

/**
 * Descriptors for the editable keys of a list item (columns, series, ...).
 * @param {string} key
 * @param {Schema} itemSchema
 * @param {Translate} [t]
 */
export function listItemFields(key, itemSchema, t = TR) {
  const keys = LIST_KEYS[key] ?? Object.keys(itemSchema.properties ?? {}).slice(0, 8);
  /** @type {FieldDescriptor[]} */
  const out = [];
  for (const k of keys) {
    const prop = itemSchema.properties?.[k];
    if (!prop) continue; // Item-level `type` (column type, series type, layer type) is a real option here.
    const d = describeProperty(k, prop, { group: "data", allowHidden: k === "type", t });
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

/** @param {string} key @param {unknown} value @param {Translate} t */
function optionLabel(key, value, t) {
  if (key === "chart" && typeof value === "string") {
    return CHART_KIND_LABELS[value] ? t(CHART_KIND_LABELS[value]) : value;
  }
  if (value === "asc") return t("ascending");
  if (value === "desc") return t("descending");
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
 * @param {{ prefix?: string, group?: string, hintSuffix?: string, t?: Translate }} [opts]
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
        out.push(...fieldsFromSchema(prop, { prefix: full, group: opts.group, t: opts.t }));
        continue;
      }
    }
    const d = describeProperty(full, prop, { hintKey, group: opts.group, t: opts.t });
    if (d) out.push(d);
  }
  return out;
}

/** Common fields every component accepts (from the base schema), in display order. */
export const COMMON_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "title", label: "propTitle", control: "text", group: "general" },
  { key: "subtitle", label: "propSubtitle", control: "text", group: "general" },
  {
    key: "visible",
    label: "propVisible",
    control: "expr",
    group: "behavior",
    help: HINTS.visible.help,
  },
]);

export const PIPELINE_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "datasource", label: "propDatasource", control: "datasource", group: "data" },
  { key: "filters", label: "propFilters", control: "filters", group: "data" },
  { key: "sort", label: "propSort", control: "sort", group: "data" },
  { key: "groupBy", label: "propGroupBy", control: "fields", group: "data" },
  {
    key: "aggregates",
    label: "propAggregates",
    control: "json",
    group: "data",
    help: "[{ field, fn, as }]",
  },
  {
    key: "computed",
    label: "propComputed",
    control: "json",
    group: "data",
    help: "[{ field, expr }]",
  },
]);

export const WIDGET_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "title", label: "propCardTitle", control: "text", group: "general" },
  { key: "subtitle", label: "propCardSubtitle", control: "text", group: "general" },
  { key: "x", label: "propX", control: "number", group: "layout", min: 0, step: 1 },
  { key: "y", label: "propY", control: "number", group: "layout", min: 0, step: 1 },
  { key: "w", label: "propWidthColumns", control: "number", group: "layout", min: 1, step: 1 },
  { key: "h", label: "propHeightRows", control: "number", group: "layout", min: 1, step: 1 },
  { key: "minW", label: "propMinWidth", control: "number", group: "layout", min: 1, step: 1 },
  { key: "minH", label: "propMinHeight", control: "number", group: "layout", min: 1, step: 1 },
  {
    key: "static",
    label: "propStatic",
    control: "checkbox",
    group: "layout",
    defaultValue: false,
  },
  {
    key: "applyFilters",
    label: "propApplyFilters",
    control: "checkbox",
    group: "data",
    defaultValue: true,
  },
  {
    key: "card",
    label: "propCard",
    control: "checkbox",
    group: "appearance",
    defaultValue: true,
  },
]);

export const PAGE_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "id", label: "propId", control: "text", group: "general" },
  { key: "title", label: "propTitle", control: "text", group: "general" },
]);

export const REPORT_SECTION_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "sectionTitle", label: "propSectionTitle", control: "text", group: "layout" },
  {
    key: "pageBreak",
    label: "propPageBreak",
    control: "select",
    group: "layout",
    options: HINTS.pageBreak.options,
  },
]);

export const THEME_FIELDS = /** @type {FieldDescriptor[]} */ ([
  { key: "theme.colors.primary", label: "themePrimary", control: "color", group: "appearance" },
  {
    key: "theme.colors.background",
    label: "themeBackground",
    control: "color",
    group: "appearance",
  },
  { key: "theme.colors.surface", label: "themeSurface", control: "color", group: "appearance" },
  { key: "theme.colors.text", label: "themeText", control: "color", group: "appearance" },
  { key: "theme.colors.muted", label: "themeMuted", control: "color", group: "appearance" },
  { key: "theme.colors.border", label: "themeBorder", control: "color", group: "appearance" },
  { key: "theme.colors.positive", label: "themePositive", control: "color", group: "appearance" },
  { key: "theme.colors.negative", label: "themeNegative", control: "color", group: "appearance" },
  {
    key: "theme.typography.fontFamily",
    label: "propFontFamily",
    control: "text",
    group: "appearance",
  },
  {
    key: "theme.typography.fontSize",
    label: "propFontSize",
    control: "text",
    group: "appearance",
    placeholder: "14px",
  },
  {
    key: "theme.radius.md",
    label: "themeCornerRadius",
    control: "text",
    group: "appearance",
    placeholder: "8px",
  },
  { key: "theme.chart.palette", label: "themePalette", control: "tags", group: "appearance" },
]);

/**
 * Builds the grouped form for a node.
 * @param {{ kind: "component"|"widget"|"page", node: Record<string, any>, schema?: Schema, parentType?: string, isRoot?: boolean }} input
 * @param {Translate} [t]
 * @returns {{ id: string, label: string, fields: FieldDescriptor[] }[]}
 */
export function formForNode(input, t = TR) {
  /** @type {FieldDescriptor[]} */
  let fields = [];
  if (input.kind === "page") fields = localizeFields(PAGE_FIELDS, t);
  else if (input.kind === "widget") {
    fields = [
      ...localizeFields(WIDGET_FIELDS, t),
      ...componentFields(input.node.component, input.schema, false, t),
    ];
  } else {
    fields = componentFields(input.node, input.schema, input.isRoot === true, t);
    if (input.parentType === "report") {
      fields = [...fields, ...localizeFields(REPORT_SECTION_FIELDS, t)];
    }
  }
  const seen = new Set();
  fields = fields.filter((f) => (seen.has(f.key) ? false : (seen.add(f.key), true)));
  return GROUPS.map((g) => ({
    id: g.id,
    label: t(g.label),
    fields: fields.filter((f) => f.group === g.id),
  })).filter((g) => g.fields.length);
}

/**
 * @param {Record<string, any>} node
 * @param {Schema|undefined} schema
 * @param {boolean} isRoot
 * @param {Translate} t
 */
function componentFields(node, schema, isRoot, t) {
  const type = String(node?.type ?? "");
  const own = fieldsFromSchema(schema, {
    hintSuffix: type === "dashboard" ? "dashboard" : undefined,
    t,
  });
  const isLayout = type === "row" || type === "column";
  const common = isLayout ? COMMON_FIELDS.filter((f) => f.key !== "subtitle") : COMMON_FIELDS;
  const pipeline = isLayout || type === "text" || type === "html" ? [] : PIPELINE_FIELDS;
  const theme = isRoot ? THEME_FIELDS : [];
  return [
    ...localizeFields(common, t),
    ...own,
    ...localizeFields([...pipeline, ...theme], t),
  ];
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
 * @param {Translate} [t]
 */
export function coerceInput(d, raw, t = TR) {
  const empty = raw === "" || raw === null || raw === undefined;
  switch (d.control) {
    case "checkbox": {
      const v = raw === true || raw === "true" || raw === "on";
      return d.defaultValue !== undefined && v === d.defaultValue ? undefined : v;
    }
    case "number": {
      if (empty) return undefined;
      const n = typeof raw === "number" ? raw : Number(String(raw).replace(",", "."));
      if (!Number.isFinite(n)) throw new TypeError(t("mustBeNumber", { label: d.label }));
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
          t("mustBeJson", { label: d.label, message: /** @type {Error} */ (err).message }),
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
