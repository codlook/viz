// Band editor for the designer's report mode: draws the report's bands (report/page/group/
// detail bands) as paper strips in millimetres, lets the user drag, resize, add and delete band
// items with the pointer or keyboard, and describes band/item properties for the property panel.
// It owns no document state: every change goes back to the designer through `commit`.

import { el } from "../core/dom.js";
import { mmToPx, pageGeometry } from "../core/page.js";
import { isPlainObject } from "../core/safe.js";
import { localizeFields } from "./forms.js";
import { TR } from "./messages.js";
import { getNode, patchNode, pathKey, samePath, updateAt } from "./model.js";

/** @import { Translate } from "./messages.js" */
/** @typedef {import("./model.js").Node} Node */
/** @typedef {import("./model.js").Path} Path */
/** @typedef {import("./forms.js").FieldDescriptor} FieldDescriptor */
/** @typedef {import("./data.js").FieldInfo} FieldInfo */

/** Band → message key, in paper order (groups are expanded between pageHeader and detail). */
export const BAND_LABELS = Object.freeze({
  reportHeader: "bandReportHeader",
  pageHeader: "bandPageHeader",
  groupHeader: "bandGroupHeader",
  detail: "bandDetail",
  groupFooter: "bandGroupFooter",
  pageFooter: "bandPageFooter",
  reportFooter: "bandReportFooter",
});

/** Item kind → message key. */
export const ITEM_LABELS = Object.freeze({
  label: "propLabel",
  field: "propField",
  line: "itemLine",
  box: "itemBox",
  image: "itemImage",
  component: "itemComponent",
  barcode: "itemBarcode",
});

/** @param {string} kind @param {Translate} t */
function itemLabel(kind, t) {
  return t(ITEM_LABELS[/** @type {keyof typeof ITEM_LABELS} */ (kind)] ?? kind);
}

/**
 * Default item geometry (mm) per kind.
 * @param {Translate} t
 */
const itemDefaults = (t) => /** @type {Record<string, Record<string, unknown>>} */ ({
  label: { kind: "label", w: 40, h: 6, text: t("propLabel") },
  field: { kind: "field", w: 30, h: 6 },
  line: { kind: "line", w: 50, h: 0, style: { lineWidth: 0.5 } },
  box: { kind: "box", w: 40, h: 10, style: { border: "0.3pt #94a3b8" } },
  image: { kind: "image", w: 30, h: 15, src: "" },
  component: { kind: "component", w: 80, h: 40, spec: { type: "text", text: t("countRecords") } },
  barcode: {
    kind: "component",
    w: 40,
    h: 15,
    spec: { type: "barcode", format: "code128", field: "" },
  },
});

const SNAP = 1; // mm
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const LABEL_W = 92; // px, band label strip

/**
 * @typedef {Object} BandRow
 * @property {string} key Unique key ("reportHeader", "group0header", …).
 * @property {string} label
 * @property {Path} path Path of the band node inside the document.
 * @property {string} type Band type: reportHeader|pageHeader|groupHeader|detail|groupFooter|pageFooter|reportFooter.
 * @property {Record<string, unknown>|null} band The band node, or null when missing.
 * @property {number} [group] Group index for group bands.
 */

/**
 * Paper-order list of bands, including missing ones (so they can be added).
 * @param {Record<string, unknown>} bands
 * @param {Translate} [t]
 * @returns {BandRow[]}
 */
export function bandRows(bands, t = TR) {
  /** @type {BandRow[]} */
  const rows = [];
  const push = (
    /** @type {string} */ key,
    /** @type {string} */ type,
    /** @type {Path} */ path,
    /** @type {string} */ label,
    /** @type {number | undefined} */ group = undefined,
  ) => {
    const node = getNode(/** @type {Node} */ (bands), path.slice(1));
    rows.push({
      key,
      type,
      path,
      label,
      band: isPlainObject(node) ? node : null,
      ...(group !== undefined ? { group } : {}),
    });
  };
  push("reportHeader", "reportHeader", ["bands", "reportHeader"], t(BAND_LABELS.reportHeader));
  push("pageHeader", "pageHeader", ["bands", "pageHeader"], t(BAND_LABELS.pageHeader));
  const groups = Array.isArray(bands.groups) ? bands.groups : [];
  groups.forEach((g, i) => {
    const field = isPlainObject(g) && typeof g.field === "string" ? g.field : "?";
    push(
      `group${i}header`,
      "groupHeader",
      ["bands", "groups", i, "header"],
      t("groupNamed", { field }),
      i,
    );
  });
  push("detail", "detail", ["bands", "detail"], t(BAND_LABELS.detail));
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    const field = isPlainObject(g) && typeof g.field === "string" ? g.field : "?";
    push(
      `group${i}footer`,
      "groupFooter",
      ["bands", "groups", i, "footer"],
      t("groupFooterNamed", { field }),
      i,
    );
  }
  push("pageFooter", "pageFooter", ["bands", "pageFooter"], t(BAND_LABELS.pageFooter));
  push("reportFooter", "reportFooter", ["bands", "reportFooter"], t(BAND_LABELS.reportFooter));
  return rows;
}

/**
 * Starter band layout built from the data's fields: title band, column headers, one detail
 * row with the first few fields, page numbers and a total for the first measure.
 * @param {FieldInfo[]} fields
 * @param {{ title?: string, contentWidth?: number, t?: Translate }} [opts]
 */
export function defaultBands(fields, opts = {}) {
  const width = opts.contentWidth ?? 180;
  const t = opts.t ?? TR;
  const cols = fields.slice(0, 6);
  const colW = cols.length ? Math.floor((width / cols.length) * 10) / 10 : width;
  const headerItems = cols.map((f, i) => ({
    kind: "label",
    x: Math.round(i * colW * 10) / 10,
    y: 1,
    w: colW,
    h: 6,
    text: f.name,
    style: { bold: true, align: f.measure ? "right" : "left" },
  }));
  const detailItems = cols.map((f, i) => ({
    kind: "field",
    x: Math.round(i * colW * 10) / 10,
    y: 0,
    w: colW,
    h: 6,
    field: f.name,
    header: f.name,
    ...(f.measure ? { format: "number" } : f.type === "date" ? { format: "date" } : {}),
  }));
  const measure = cols.find((f) => f.measure);
  return {
    reportHeader: {
      height: 18,
      items: [
        {
          kind: "label",
          x: 0,
          y: 0,
          w: width,
          h: 9,
          text: "{{ title }}",
          style: { fontSize: 16, bold: true },
        },
        {
          kind: "label",
          x: 0,
          y: 10,
          w: width,
          h: 6,
          text: t("countRecords"),
          style: { color: "#64748b" },
        },
      ],
    },
    pageHeader: {
      height: 8,
      background: "#f1f5f9",
      items: [...headerItems, {
        kind: "line",
        x: 0,
        y: 7.6,
        w: width,
        h: 0,
        style: { lineWidth: 0.4 },
      }],
    },
    groups: [],
    detail: { height: 6, items: detailItems },
    pageFooter: {
      height: 8,
      items: [
        { kind: "label", x: 0, y: 1, w: 80, h: 6, text: "{{ date }}", style: { color: "#64748b" } },
        {
          kind: "label",
          x: width - 50,
          y: 1,
          w: 50,
          h: 6,
          text: t("pageOfPages"),
          style: { align: "right", color: "#64748b" },
        },
      ],
    },
    reportFooter: {
      height: 10,
      items: [
        { kind: "line", x: 0, y: 0.5, w: width, h: 0, style: { lineWidth: 0.8 } },
        { kind: "label", x: 0, y: 2, w: 40, h: 6, text: t("total"), style: { bold: true } },
        ...(measure
          ? [{
            kind: "field",
            x: width - colW,
            y: 2,
            w: colW,
            h: 6,
            expr: `sum(rows, '${measure.name}')`,
            format: "number",
            style: { bold: true, align: "right" },
          }]
          : []),
      ],
    },
    alternateBackground: "#f8fafc",
  };
}

/**
 * New group definition for a field.
 * @param {string} field
 * @param {number} contentWidth
 * @param {Translate} [t]
 */
export function newGroup(field, contentWidth, t = TR) {
  return {
    field,
    repeatHeader: true,
    header: {
      height: 7,
      items: [{
        kind: "field",
        x: 0,
        y: 0.5,
        w: contentWidth,
        h: 6,
        field: "group.keyText",
        style: { bold: true, background: "#e2e8f0", padding: 1 },
      }],
    },
    footer: {
      height: 7,
      items: [{
        kind: "label",
        x: 0,
        y: 0.5,
        w: 40,
        h: 6,
        text: t("subtotal"),
        style: { bold: true },
      }],
    },
  };
}

/* ------------------------------------------------------------------ property descriptors */

const ALIGN_OPTIONS = [
  { value: "left", label: "alignLeft" },
  { value: "center", label: "alignCenter" },
  { value: "right", label: "alignRight" },
];
const PAGE_BREAK_OPTIONS = [
  { value: "", label: "breakNone" },
  { value: "before", label: "breakBefore" },
  { value: "after", label: "breakAfter" },
];

/** @type {FieldDescriptor[]} */
export const BAND_ITEM_FIELDS = [
  {
    key: "kind",
    label: "itemKind",
    control: "select",
    group: "general",
    options: Object.entries(ITEM_LABELS).filter(([k]) => k !== "barcode").map(([value, label]) => ({
      value,
      label,
    })),
  },
  {
    key: "text",
    label: "propText",
    control: "textarea",
    group: "general",
    help: "itemTextHelp",
  },
  {
    key: "field",
    label: "propField",
    control: "field",
    group: "data",
    help: "itemFieldHelp",
  },
  {
    key: "expr",
    label: "propExpression",
    control: "expr",
    group: "data",
    placeholder: "sum(group.rows, 'amount')",
  },
  { key: "format", label: "propFormat", control: "format", group: "data" },
  {
    key: "header",
    label: "itemExcelHeader",
    control: "text",
    group: "data",
    help: "itemExcelHeaderHelp",
  },
  {
    key: "when",
    label: "itemCondition",
    control: "expr",
    group: "behavior",
    placeholder: "row.amount < 0",
  },
  { key: "src", label: "itemImageUrl", control: "text", group: "general" },
  {
    key: "fit",
    label: "itemFit",
    control: "select",
    group: "appearance",
    options: [{ value: "contain", label: "fitContain" }, { value: "cover", label: "fitCover" }, {
      value: "fill",
      label: "fitFill",
    }],
  },
  {
    key: "spec",
    label: "itemSpec",
    control: "json",
    group: "general",
    help: "itemSpecHelp",
  },
  { key: "x", label: "itemX", control: "number", group: "layout", step: 0.5 },
  { key: "y", label: "itemY", control: "number", group: "layout", step: 0.5 },
  { key: "w", label: "itemWidth", control: "number", group: "layout", step: 0.5, min: 0 },
  { key: "h", label: "itemHeight", control: "number", group: "layout", step: 0.5, min: 0 },
  {
    key: "style.fontSize",
    label: "itemFontSize",
    control: "number",
    group: "appearance",
    step: 0.5,
    min: 4,
  },
  { key: "style.bold", label: "itemBold", control: "checkbox", group: "appearance" },
  { key: "style.italic", label: "itemItalic", control: "checkbox", group: "appearance" },
  { key: "style.underline", label: "itemUnderline", control: "checkbox", group: "appearance" },
  {
    key: "style.align",
    label: "propAlign",
    control: "select",
    group: "appearance",
    options: ALIGN_OPTIONS,
  },
  {
    key: "style.valign",
    label: "itemValign",
    control: "select",
    group: "appearance",
    options: [{ value: "top", label: "valignTop" }, { value: "middle", label: "valignMiddle" }, {
      value: "bottom",
      label: "valignBottom",
    }],
  },
  {
    key: "style.wrap",
    label: "itemWrap",
    control: "checkbox",
    group: "appearance",
    defaultValue: true,
  },
  { key: "style.color", label: "itemColor", control: "color", group: "appearance" },
  { key: "style.background", label: "themeBackground", control: "color", group: "appearance" },
  {
    key: "style.border",
    label: "themeBorder",
    control: "text",
    group: "appearance",
    placeholder: "0.3pt #94a3b8",
  },
  {
    key: "style.padding",
    label: "itemPadding",
    control: "number",
    group: "appearance",
    step: 0.5,
    min: 0,
  },
  {
    key: "style.lineWidth",
    label: "itemLineWidth",
    control: "number",
    group: "appearance",
    step: 0.1,
    min: 0,
  },
  {
    key: "style.radius",
    label: "itemRadius",
    control: "number",
    group: "appearance",
    step: 0.5,
    min: 0,
  },
  {
    key: "style.opacity",
    label: "itemOpacity",
    control: "number",
    group: "appearance",
    step: 0.1,
    min: 0,
    max: 1,
  },
];

/** Keys relevant to each item kind (others are hidden). */
const KIND_KEYS = /** @type {Record<string, string[]>} */ ({
  label: [
    "kind",
    "text",
    "format",
    "when",
    "x",
    "y",
    "w",
    "h",
    "style.fontSize",
    "style.bold",
    "style.italic",
    "style.underline",
    "style.align",
    "style.valign",
    "style.wrap",
    "style.color",
    "style.background",
    "style.border",
    "style.padding",
    "style.radius",
    "style.opacity",
  ],
  field: [
    "kind",
    "field",
    "expr",
    "format",
    "header",
    "when",
    "x",
    "y",
    "w",
    "h",
    "style.fontSize",
    "style.bold",
    "style.italic",
    "style.underline",
    "style.align",
    "style.valign",
    "style.wrap",
    "style.color",
    "style.background",
    "style.border",
    "style.padding",
    "style.radius",
    "style.opacity",
  ],
  line: ["kind", "when", "x", "y", "w", "h", "style.lineWidth", "style.color", "style.opacity"],
  box: [
    "kind",
    "when",
    "x",
    "y",
    "w",
    "h",
    "style.background",
    "style.border",
    "style.radius",
    "style.opacity",
  ],
  image: ["kind", "src", "fit", "when", "x", "y", "w", "h", "style.border"],
  component: ["kind", "spec", "when", "x", "y", "w", "h", "style.background", "style.border"],
});

/** @type {FieldDescriptor[]} */
export const BAND_FIELDS = [
  { key: "height", label: "itemHeight", control: "number", group: "layout", step: 0.5, min: 1 },
  { key: "background", label: "themeBackground", control: "color", group: "appearance" },
  {
    key: "pageBreak",
    label: "propPageBreak",
    control: "select",
    group: "behavior",
    options: PAGE_BREAK_OPTIONS,
  },
  {
    key: "keepTogether",
    label: "bandKeepTogether",
    control: "checkbox",
    group: "behavior",
    help: "bandKeepTogetherHelp",
  },
  {
    key: "repeatHeader",
    label: "bandRepeatHeader",
    control: "checkbox",
    group: "behavior",
    defaultValue: true,
  },
];

/** @type {FieldDescriptor[]} */
export const GROUP_FIELDS = [
  { key: "field", label: "groupField", control: "field", group: "data" },
  {
    key: "sort",
    label: "propSort",
    control: "select",
    group: "data",
    options: [{ value: "asc", label: "ascending" }, { value: "desc", label: "descending" }],
  },
  {
    key: "dateUnit",
    label: "groupDateUnit",
    control: "select",
    group: "data",
    options: [
      { value: "", label: "—" },
      { value: "day", label: "unitDay" },
      { value: "month", label: "unitMonth" },
      { value: "quarter", label: "unitQuarter" },
      { value: "year", label: "unitYear" },
    ],
  },
  {
    key: "pageBreak",
    label: "propPageBreak",
    control: "select",
    group: "behavior",
    options: PAGE_BREAK_OPTIONS,
  },
  { key: "keepTogether", label: "groupKeepTogether", control: "checkbox", group: "behavior" },
  {
    key: "repeatHeader",
    label: "groupRepeatHeader",
    control: "checkbox",
    group: "behavior",
    defaultValue: true,
  },
];

/** @type {FieldDescriptor[]} */
export const BANDS_ROOT_FIELDS = [
  {
    key: "alternateBackground",
    label: "bandsZebra",
    control: "color",
    group: "appearance",
    help: "bandsZebraHelp",
  },
  {
    key: "reportFooterAtBottom",
    label: "bandsFooterAtBottom",
    control: "checkbox",
    group: "layout",
  },
  {
    key: "pageHeaderFirst",
    label: "bandsPageHeaderFirst",
    control: "checkbox",
    group: "layout",
    help: "bandsPageHeaderFirstHelp",
  },
  {
    key: "pageHeaderOnFirstPage",
    label: "bandsPageHeaderOnFirst",
    control: "checkbox",
    group: "layout",
    defaultValue: true,
  },
];

/**
 * Property groups for a selection inside `bands`.
 * @param {Path} path Selected path (starts with "bands").
 * @param {Node} node
 * @param {Translate} [t]
 * @returns {{ title: string, subtitle: string, groups: { id: string, label: string, fields: FieldDescriptor[] }[] }}
 */
export function bandFormFor(path, node, t = TR) {
  const groupsOf = (/** @type {FieldDescriptor[]} */ fields) => {
    const order = ["general", "data", "layout", "appearance", "behavior"];
    const labels = /** @type {Record<string, string>} */ ({
      general: t("general"),
      data: t("data"),
      layout: t("layout"),
      appearance: t("appearance"),
      behavior: t("behavior"),
    });
    return order
      .map((id) => ({
        id,
        label: labels[id],
        fields: localizeFields(fields.filter((f) => f.group === id), t),
      }))
      .filter((g) => g.fields.length);
  };
  if (path.length === 1) {
    return { title: t("bandLayout"), subtitle: "bands", groups: groupsOf(BANDS_ROOT_FIELDS) };
  }
  if (path[1] === "groups" && path.length === 3) {
    return {
      title: t("groupNamed", { field: String(node.field ?? "") }),
      subtitle: t("groupType"),
      groups: groupsOf(GROUP_FIELDS),
    };
  }
  if (path.includes("items")) {
    const kind = typeof node.kind === "string"
      ? node.kind
      : node.field || node.expr
      ? "field"
      : "label";
    const keys = KIND_KEYS[kind] ?? KIND_KEYS.label;
    const fields = BAND_ITEM_FIELDS.filter((f) => keys.includes(f.key));
    const title = kind === "component"
      ? t("componentNamed", { type: String(/** @type {any} */ (node.spec)?.type ?? "") })
      : kind === "field"
      ? t("fieldNamed", { field: String(node.field ?? node.expr ?? "") })
      : `${itemLabel(kind, t)}${node.text ? `: ${String(node.text).slice(0, 24)}` : ""}`;
    return { title, subtitle: t("bandItemType"), groups: groupsOf(fields) };
  }
  const type = String(path[path.length - 1]);
  const isGroupBand = path[1] === "groups";
  const label = t(
    isGroupBand
      ? (type === "header" ? BAND_LABELS.groupHeader : BAND_LABELS.groupFooter)
      : BAND_LABELS[/** @type {keyof typeof BAND_LABELS} */ (type)] ?? type,
  );
  const fields = BAND_FIELDS.filter((f) =>
    f.key !== "repeatHeader" || type === "pageHeader" || (isGroupBand && type === "header")
  ).filter((f) => f.key !== "pageBreak" || !["pageHeader", "pageFooter", "detail"].includes(type));
  return { title: label, subtitle: t("bandType"), groups: groupsOf(fields) };
}

/**
 * Human-readable preview text of an item on the design surface.
 * @param {Record<string, unknown>} item
 * @param {Translate} [t]
 */
export function itemPreview(item, t = TR) {
  const kind = typeof item.kind === "string"
    ? item.kind
    : item.field || item.expr
    ? "field"
    : "label";
  switch (kind) {
    case "field":
      return item.expr
        ? `{ ${String(item.expr)} }`
        : `[${String(item.field ?? t("fieldPlaceholder"))}]`;
    case "label":
      return String(item.text ?? "");
    case "image":
      return "🖼";
    case "component": {
      const spec = /** @type {any} */ (item.spec);
      return `⧉ ${String(spec?.type ?? t("componentPlaceholder"))}${
        spec?.format ? ` · ${spec.format}` : ""
      }`;
    }
    default:
      return "";
  }
}

/* ------------------------------------------------------------------------------- editor */

/**
 * @typedef {Object} BandEditorOptions
 * @property {() => Node} getDoc
 * @property {() => FieldInfo[]} getFields
 * @property {(doc: Node, label: string, coalesce?: boolean) => void} commit
 * @property {(path: Path|null) => void} select
 * @property {() => Path|null} getSelected
 * @property {Translate} t
 */

export class BandEditor {
  /** @type {number} px per mm */
  zoom = 3;
  /** @type {boolean} */
  fitZoom = true;
  snap = true;
  /** @type {(() => void)[]} */
  cleanup = [];

  /**
   * @param {HTMLElement} host
   * @param {BandEditorOptions} opts
   */
  constructor(host, opts) {
    this.host = host;
    this.opts = opts;
    this.t = opts.t;
    this.root = el("div", { class: "lcd-bands", attrs: { tabindex: "0" } });
    host.append(this.root);
    this.root.addEventListener("keydown", (e) => this.onKey(e));
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => {
        if (this.fitZoom) this.render();
      });
      ro.observe(host);
      this.cleanup.push(() => ro.disconnect());
    }
  }

  get doc() {
    return this.opts.getDoc();
  }

  /** @returns {Record<string, unknown>} */
  get bands() {
    const b = this.doc.bands;
    return isPlainObject(b) ? b : {};
  }

  get geometry() {
    return pageGeometry(isPlainObject(this.doc.page) ? this.doc.page : {});
  }

  /** @param {number} mm */
  px(mm) {
    return mm * this.zoom;
  }

  /** @param {number} px */
  mm(px) {
    const v = px / this.zoom;
    return this.snap ? Math.round(v / SNAP) * SNAP : Math.round(v * 10) / 10;
  }

  computeFitZoom() {
    const avail = this.host.clientWidth - LABEL_W - 32;
    if (avail <= 0) return this.zoom;
    const z = avail / this.geometry.width;
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor(z * 100) / 100));
  }

  render() {
    if (this.fitZoom) this.zoom = this.computeFitZoom();
    const root = this.root;
    root.replaceChildren();
    root.append(this.renderBar());
    const g = this.geometry;
    const paper = el("div", {
      class: "lcd-bands-paper",
      style: { width: `${LABEL_W + this.px(g.width)}px` },
    });
    paper.append(this.renderRuler(g));
    const rows = bandRows(this.bands, this.t);
    for (const row of rows) paper.append(this.renderBand(row, g));
    root.append(paper);
    this.renderSelection();
  }

  renderBar() {
    const bar = el("div", { class: "lcd-bands-bar" });
    const btn = (
      /** @type {string} */ text,
      /** @type {() => void} */ fn,
      /** @type {Record<string, string>} */ attrs = {},
    ) => {
      const b = el("button", { class: "lcd-btn", text, attrs: { type: "button", ...attrs } });
      b.addEventListener("click", fn);
      return b;
    };
    bar.append(el("span", { class: "lcd-bands-title", text: this.t("addItem") }));
    for (const [kind, label] of Object.entries(ITEM_LABELS)) {
      bar.append(btn(this.t(label), () => this.addItem(kind), { "data-add": kind }));
    }
    bar.append(el("span", { class: "lcd-sep" }));
    bar.append(
      btn(this.t("addGroup"), () => this.addGroup(), {
        "data-action": "add-group",
        title: this.t("addGroupTitle"),
      }),
    );
    bar.append(el("span", { class: "lcd-grow" }));
    const snap = /** @type {HTMLInputElement} */ (el("input", {
      attrs: { type: "checkbox", id: "lcd-snap" },
    }));
    snap.checked = this.snap;
    snap.addEventListener("change", () => {
      this.snap = snap.checked;
    });
    bar.append(
      el("label", {
        class: "lcd-bands-snap",
        children: [snap, el("span", { text: this.t("snapToGrid") })],
      }),
    );
    bar.append(
      btn("−", () => this.setZoom(this.zoom - 0.5), {
        "data-action": "zoom-out",
        title: this.t("zoomOut"),
      }),
      el("span", {
        class: "lcd-bands-zoom",
        text: `${Math.round((this.zoom / mmToPx(1)) * 100)}%`,
      }),
      btn("+", () => this.setZoom(this.zoom + 0.5), {
        "data-action": "zoom-in",
        title: this.t("zoomIn"),
      }),
      btn(this.t("fitToWidth"), () => {
        this.fitZoom = true;
        this.render();
      }, { "data-action": "zoom-fit" }),
    );
    return bar;
  }

  /**
   * Carries zoom, fit mode and snapping over from the editor this one replaces.
   * @param {BandEditor} prev
   */
  inheritView(prev) {
    this.zoom = prev.zoom;
    this.fitZoom = prev.fitZoom;
    this.snap = prev.snap;
  }

  /** @param {number} z */
  setZoom(z) {
    this.fitZoom = false;
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
    this.render();
  }

  /** @param {import("../core/page.js").PageGeometry} g */
  renderRuler(g) {
    const ruler = el("div", {
      class: "lcd-ruler",
      style: { "margin-left": `${LABEL_W}px`, width: `${this.px(g.width)}px` },
    });
    for (let mm = 0; mm <= g.contentWidth; mm += 10) {
      ruler.append(el("span", {
        class: "lcd-tick",
        text: String(mm),
        style: { left: `${this.px(g.margins.left + mm)}px` },
      }));
    }
    ruler.append(
      el("span", {
        class: "lcd-margin",
        style: { left: "0", width: `${this.px(g.margins.left)}px` },
      }),
      el("span", {
        class: "lcd-margin",
        style: { right: "0", width: `${this.px(g.margins.right)}px` },
      }),
    );
    return ruler;
  }

  /**
   * @param {BandRow} row
   * @param {import("../core/page.js").PageGeometry} g
   */
  renderBand(row, g) {
    const wrap = el("div", {
      class: `lcd-band lcd-band-${row.type}${row.band ? "" : " lcd-band-missing"}`,
      attrs: { "data-band": row.key, "data-path": pathKey(row.path) },
    });
    const label = el("div", { class: "lcd-band-label", style: { width: `${LABEL_W}px` } });
    if (row.band) {
      const h = Number(row.band.height ?? 10);
      label.append(el("strong", { text: row.label }), el("small", { text: `${h} mm` }));
      label.addEventListener("click", () => this.opts.select(row.path));
      const menu = el("button", {
        class: "lcd-band-del",
        text: "✕",
        attrs: {
          type: "button",
          title: row.group !== undefined ? this.t("removeGroup") : this.t("removeBand"),
          "data-action": "remove-band",
        },
      });
      menu.addEventListener("click", (e) => {
        e.stopPropagation();
        if (row.group !== undefined) this.removeGroup(row.group);
        else this.removeBand(row.path);
      });
      label.append(menu);
    } else {
      const add = el("button", {
        class: "lcd-band-add",
        text: `+ ${row.label}`,
        attrs: { type: "button", "data-action": "add-band" },
      });
      add.addEventListener("click", () => this.addBand(row.path));
      label.append(add);
      wrap.append(label);
      return wrap;
    }
    const band = row.band;
    const h = Math.max(1, Number(band.height ?? 10));
    const area = el("div", {
      class: "lcd-band-area",
      attrs: { "data-path": pathKey(row.path) },
      style: {
        width: `${this.px(g.width)}px`,
        height: `${this.px(h)}px`,
        "padding-left": `${this.px(g.margins.left)}px`,
        "padding-right": `${this.px(g.margins.right)}px`,
        "background-size": `${this.px(10)}px ${this.px(10)}px`,
        "background-position": `${this.px(g.margins.left)}px 0`,
      },
    });
    const inner = el("div", {
      class: "lcd-band-inner",
      style: {
        width: `${this.px(g.contentWidth)}px`,
        height: `${this.px(h)}px`,
        background: typeof band.background === "string" ? band.background : "",
      },
    });
    area.addEventListener("pointerdown", (e) => {
      if (e.target === area || e.target === inner) {
        this.root.focus({ preventScroll: true });
        this.opts.select(row.path);
      }
    });
    area.addEventListener("dblclick", (e) => {
      if (e.target !== area && e.target !== inner) return;
      const rect = inner.getBoundingClientRect();
      this.addItem(
        "label",
        row.path,
        this.mm(e.clientX - rect.left),
        this.mm(e.clientY - rect.top),
      );
    });
    const items = Array.isArray(band.items) ? band.items : [];
    items.forEach((item, i) => {
      if (!isPlainObject(item)) return;
      inner.append(this.renderItem(item, [...row.path, "items", i], h));
    });
    area.append(inner);
    const resize = el("div", { class: "lcd-band-rs", attrs: { title: this.t("bandHeight") } });
    resize.addEventListener("pointerdown", (e) => this.startBandResize(e, row.path, h));
    wrap.append(label, area, resize);
    return wrap;
  }

  /**
   * @param {Record<string, unknown>} item
   * @param {Path} path
   * @param {number} bandHeight
   */
  renderItem(item, path, bandHeight) {
    const kind = typeof item.kind === "string"
      ? item.kind
      : item.field || item.expr
      ? "field"
      : "label";
    const x = Number(item.x ?? 0);
    const y = Number(item.y ?? 0);
    const w = Number(item.w ?? 30);
    const h = Number(item.h ?? (kind === "line" ? 0 : 6));
    const style = isPlainObject(item.style) ? item.style : {};
    const node = el("div", {
      class: `lcd-bi lcd-bi-${kind}${y + h > bandHeight + 0.01 ? " lcd-bi-overflow" : ""}`,
      attrs: { "data-path": pathKey(path), title: `${kind} · ${x}, ${y} · ${w}×${h} mm` },
      style: {
        left: `${this.px(x)}px`,
        top: `${this.px(y)}px`,
        width: `${this.px(w)}px`,
        height: `${Math.max(4, this.px(h))}px`,
        "font-size": `${Math.max(7, (Number(style.fontSize ?? 9) / 72) * 25.4 * this.zoom)}px`,
        "font-weight": style.bold ? "700" : "",
        "font-style": style.italic ? "italic" : "",
        "text-align": typeof style.align === "string" ? style.align : "left",
        color: typeof style.color === "string" ? style.color : "",
        background: typeof style.background === "string" ? style.background : "",
        "align-items": style.valign === "middle"
          ? "center"
          : style.valign === "bottom"
          ? "flex-end"
          : "flex-start",
      },
    });
    if (kind === "line") {
      node.style.borderTop = `${Math.max(1, Number(style.lineWidth ?? 0.5) * 1.33)}px solid ${
        typeof style.color === "string" ? style.color : "#0f172a"
      }`;
      node.style.height = `${Math.max(6, this.px(h))}px`;
    } else {
      node.append(el("span", { text: itemPreview(item, this.t) }));
    }
    node.addEventListener("pointerdown", (e) => this.startItemDrag(e, path, item));
    const rs = el("div", { class: "lcd-bi-rs" });
    rs.addEventListener("pointerdown", (e) => this.startItemResize(e, path, item));
    node.append(rs);
    return node;
  }

  renderSelection() {
    const sel = this.opts.getSelected();
    const key = sel ? pathKey(sel) : null;
    for (const n of this.root.querySelectorAll(".lcd-bi, .lcd-band")) {
      n.classList.toggle("lcd-selected", /** @type {HTMLElement} */ (n).dataset.path === key);
    }
  }

  /* ------------------------------------------------------------------- interactions */

  /**
   * @param {PointerEvent} e
   * @param {Path} path
   * @param {Record<string, unknown>} item
   */
  startItemDrag(e, path, item) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    this.root.focus({ preventScroll: true });
    this.opts.select(path);
    const node = /** @type {HTMLElement} */ (e.currentTarget);
    const inner = /** @type {HTMLElement} */ (node.parentElement);
    const x0 = Number(item.x ?? 0);
    const y0 = Number(item.y ?? 0);
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    let nx = x0;
    let ny = y0;
    /** @type {HTMLElement|null} */
    let targetInner = null;
    const move = (/** @type {PointerEvent} */ ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      nx = Math.max(0, this.mm(this.px(x0) + dx));
      // Vertical drags may cross into another band: find the band area under the pointer.
      const hit = document.elementFromPoint(ev.clientX, ev.clientY);
      const overInner = /** @type {HTMLElement|null} */ (hit?.closest(".lcd-band-inner") ?? null);
      if (overInner && overInner !== inner) {
        targetInner = overInner;
        const r = overInner.getBoundingClientRect();
        ny = Math.max(0, this.mm(ev.clientY - r.top - (startY - node.getBoundingClientRect().top)));
        node.style.opacity = ".5";
      } else {
        targetInner = null;
        ny = Math.max(0, this.mm(this.px(y0) + dy));
        node.style.opacity = "";
      }
      node.style.left = `${this.px(nx)}px`;
      node.style.top = `${this.px(ny)}px`;
    };
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      node.style.opacity = "";
      if (!moved) return;
      if (targetInner) {
        const area = /** @type {HTMLElement} */ (targetInner.parentElement);
        const bandPath = /** @type {Path} */ (JSON.parse(area.dataset.path ?? "[]"));
        this.moveItem(path, bandPath, nx, ny);
      } else if (nx !== x0 || ny !== y0) {
        this.opts.commit(patchNode(this.doc, path, { x: nx, y: ny }), this.t("itemMoved"));
      }
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
  }

  /**
   * @param {PointerEvent} e
   * @param {Path} path
   * @param {Record<string, unknown>} item
   */
  startItemResize(e, path, item) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    this.opts.select(path);
    const node =
      /** @type {HTMLElement} */ (/** @type {HTMLElement} */ (e.currentTarget).parentElement);
    const w0 = Number(item.w ?? 30);
    const h0 = Number(item.h ?? 6);
    const startX = e.clientX;
    const startY = e.clientY;
    let nw = w0;
    let nh = h0;
    const move = (/** @type {PointerEvent} */ ev) => {
      nw = Math.max(1, this.mm(this.px(w0) + ev.clientX - startX));
      nh = Math.max(0, this.mm(this.px(h0) + ev.clientY - startY));
      node.style.width = `${this.px(nw)}px`;
      node.style.height = `${Math.max(4, this.px(nh))}px`;
    };
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      if (nw !== w0 || nh !== h0) {
        this.opts.commit(patchNode(this.doc, path, { w: nw, h: nh }), this.t("itemResized"));
      }
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
  }

  /**
   * @param {PointerEvent} e
   * @param {Path} bandPath
   * @param {number} h0
   */
  startBandResize(e, bandPath, h0) {
    if (e.button !== 0) return;
    e.preventDefault();
    this.opts.select(bandPath);
    const wrap =
      /** @type {HTMLElement} */ (/** @type {HTMLElement} */ (e.currentTarget).parentElement);
    const area = /** @type {HTMLElement} */ (wrap.querySelector(".lcd-band-area"));
    const inner = /** @type {HTMLElement} */ (wrap.querySelector(".lcd-band-inner"));
    const startY = e.clientY;
    let nh = h0;
    const move = (/** @type {PointerEvent} */ ev) => {
      nh = Math.max(1, this.mm(this.px(h0) + ev.clientY - startY));
      area.style.height = `${this.px(nh)}px`;
      inner.style.height = `${this.px(nh)}px`;
    };
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      if (nh !== h0) {
        this.opts.commit(patchNode(this.doc, bandPath, { height: nh }), this.t("bandHeight"));
      }
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
  }

  /** @param {KeyboardEvent} e */
  onKey(e) {
    const sel = this.opts.getSelected();
    if (!sel || sel[0] !== "bands" || !sel.includes("items")) return;
    const target = /** @type {HTMLElement} */ (e.target);
    if (target.matches("input, textarea, select")) return;
    const item = getNode(this.doc, sel);
    if (!item) return;
    const step = e.shiftKey ? 5 : SNAP;
    /** @type {Record<string, number>|null} */
    let patch = null;
    switch (e.key) {
      case "ArrowLeft":
        patch = { x: Math.max(0, Number(item.x ?? 0) - step) };
        break;
      case "ArrowRight":
        patch = { x: Number(item.x ?? 0) + step };
        break;
      case "ArrowUp":
        patch = { y: Math.max(0, Number(item.y ?? 0) - step) };
        break;
      case "ArrowDown":
        patch = { y: Number(item.y ?? 0) + step };
        break;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        this.removeItem(sel);
        return;
      case "Escape":
        e.preventDefault();
        this.opts.select(sel.slice(0, sel.indexOf("items")));
        return;
      default:
        return;
    }
    e.preventDefault();
    this.opts.commit(patchNode(this.doc, sel, patch), this.t("itemMoved"), true);
  }

  /* ---------------------------------------------------------------------- mutations */

  /** Band path the next item goes to: the selected band/item's band, else detail. */
  targetBandPath() {
    const sel = this.opts.getSelected();
    if (sel && sel[0] === "bands" && sel.length > 1) {
      const idx = sel.indexOf("items");
      const bandPath = idx >= 0 ? sel.slice(0, idx) : sel;
      if (
        isPlainObject(getNode(this.doc, bandPath)) && bandPath.length >= 2 &&
          bandPath[1] !== "groups" || bandPath.length === 4
      ) {
        return bandPath;
      }
    }
    return /** @type {Path} */ (["bands", "detail"]);
  }

  /**
   * Adds an item of `kind` to a band (default: the selected band or detail), at (x, y) or the
   * first free slot; selects it.
   * @param {string} kind
   * @param {Path} [bandPath]
   * @param {number} [x]
   * @param {number} [y]
   * @param {Record<string, unknown>} [overrides]
   */
  addItem(kind, bandPath = this.targetBandPath(), x, y, overrides = {}) {
    const defaults = itemDefaults(this.t);
    const def = defaults[kind] ?? defaults.label;
    let doc = this.doc;
    let band = getNode(doc, bandPath);
    if (!isPlainObject(band)) {
      doc = updateAt(doc, bandPath, () => ({ height: 10, items: [] }));
      band = getNode(doc, bandPath);
    }
    const items = Array.isArray(band?.items) ? band.items : [];
    const fields = this.opts.getFields();
    /** @type {Record<string, unknown>} */
    const item = {
      ...def,
      ...(kind === "field" && fields[0] ? { field: fields[0].name } : {}),
      ...(kind === "barcode" && fields[0]
        ? { spec: { type: "barcode", format: "code128", field: fields[0].name } }
        : {}),
      x: x ?? 0,
      y: y ?? 0,
      ...overrides,
    };
    if (x === undefined) {
      // Stack under the lowest existing item.
      const bottom = items.reduce(
        (m, it) => Math.max(m, Number(it?.y ?? 0) + Number(it?.h ?? 0)),
        0,
      );
      item.y = bottom;
    }
    const bandH = Number(band?.height ?? 10);
    const needed = Number(item.y) + Number(item.h);
    doc = updateAt(
      doc,
      [...bandPath, "items"],
      (old) => [...(Array.isArray(old) ? old : []), item],
    );
    if (needed > bandH) doc = patchNode(doc, bandPath, { height: Math.ceil(needed) });
    this.opts.commit(
      doc,
      this.t("itemAdded", { label: itemLabel(kind, this.t) }),
    );
    this.opts.select([...bandPath, "items", items.length]);
  }

  /**
   * Drops a library component (by spec) into a band as a component item.
   * @param {HTMLElement} area The `.lcd-band-area` under the pointer.
   * @param {Node} spec
   * @param {number} clientX
   * @param {number} clientY
   */
  dropComponent(area, spec, clientX, clientY) {
    const inner = /** @type {HTMLElement} */ (area.querySelector(".lcd-band-inner"));
    const r = inner.getBoundingClientRect();
    const bandPath = /** @type {Path} */ (JSON.parse(area.dataset.path ?? "[]"));
    const x = Math.max(0, this.mm(clientX - r.left));
    const y = Math.max(0, this.mm(clientY - r.top));
    const isBarcode = spec.type === "barcode";
    this.addItem(isBarcode ? "barcode" : "component", bandPath, x, y, {
      spec,
      ...(isBarcode ? {} : { w: 80, h: 40 }),
    });
  }

  /**
   * @param {Path} itemPath
   * @param {Path} toBand
   * @param {number} x
   * @param {number} y
   */
  moveItem(itemPath, toBand, x, y) {
    const item = getNode(this.doc, itemPath);
    if (!item) return;
    const fromBand = itemPath.slice(0, itemPath.indexOf("items"));
    const index = Number(itemPath[itemPath.length - 1]);
    let doc = updateAt(
      this.doc,
      [...fromBand, "items"],
      (old) => Array.isArray(old) ? old.filter((_, i) => i !== index) : old,
    );
    let n = 0;
    doc = updateAt(doc, [...toBand, "items"], (old) => {
      const list = Array.isArray(old) ? old : [];
      n = list.length;
      return [...list, { ...item, x, y }];
    });
    this.opts.commit(doc, this.t("itemMovedToBand"));
    this.opts.select([...toBand, "items", n]);
  }

  /** @param {Path} itemPath */
  removeItem(itemPath) {
    const bandPath = itemPath.slice(0, itemPath.indexOf("items"));
    const index = Number(itemPath[itemPath.length - 1]);
    const doc = updateAt(
      this.doc,
      [...bandPath, "items"],
      (old) => Array.isArray(old) ? old.filter((_, i) => i !== index) : old,
    );
    this.opts.commit(doc, this.t("itemRemoved"));
    this.opts.select(bandPath);
  }

  /** @param {Path} itemPath */
  duplicateItem(itemPath) {
    const item = getNode(this.doc, itemPath);
    if (!item) return;
    const bandPath = itemPath.slice(0, itemPath.indexOf("items"));
    let n = 0;
    const doc = updateAt(this.doc, [...bandPath, "items"], (old) => {
      const list = Array.isArray(old) ? old : [];
      n = list.length;
      return [...list, { ...structuredClone(item), y: Number(item.y ?? 0) + Number(item.h ?? 6) }];
    });
    this.opts.commit(doc, this.t("itemDuplicated"));
    this.opts.select([...bandPath, "items", n]);
  }

  /** @param {Path} bandPath */
  addBand(bandPath) {
    const type = String(bandPath[bandPath.length - 1]);
    const height = type === "detail" ? 6 : type === "reportHeader" ? 18 : 8;
    const doc = updateAt(this.doc, bandPath, () => ({ height, items: [] }));
    this.opts.commit(doc, this.t("bandAdded"));
    this.opts.select(bandPath);
  }

  /** @param {Path} bandPath */
  removeBand(bandPath) {
    if (bandPath[bandPath.length - 1] === "detail") {
      this.opts.commit(patchNode(this.doc, bandPath, { items: [] }), this.t("detailBandCleared"));
      return;
    }
    const parent = bandPath.slice(0, -1);
    const key = String(bandPath[bandPath.length - 1]);
    const doc = updateAt(this.doc, parent, (old) => {
      const next = { ...(isPlainObject(old) ? old : {}) };
      delete next[key];
      return next;
    });
    this.opts.commit(doc, this.t("bandRemoved"));
    this.opts.select(["bands"]);
  }

  addGroup() {
    const fields = this.opts.getFields();
    const groups = Array.isArray(this.bands.groups) ? this.bands.groups : [];
    const used = new Set(groups.map((g) => isPlainObject(g) ? g.field : null));
    const dim = fields.find((f) => !f.measure && f.type !== "date" && !used.has(f.name)) ??
      fields.find((f) => !used.has(f.name));
    const field = dim?.name ?? "field";
    const doc = updateAt(this.doc, ["bands", "groups"], (old) => [
      ...(Array.isArray(old) ? old : []),
      newGroup(field, this.geometry.contentWidth, this.t),
    ]);
    this.opts.commit(doc, this.t("groupAdded", { field }));
    this.opts.select(["bands", "groups", groups.length]);
  }

  /** @param {number} index */
  removeGroup(index) {
    const doc = updateAt(
      this.doc,
      ["bands", "groups"],
      (old) => Array.isArray(old) ? old.filter((_, i) => i !== index) : old,
    );
    this.opts.commit(doc, this.t("groupRemoved"));
    this.opts.select(["bands"]);
  }

  destroy() {
    for (const fn of this.cleanup) fn();
    this.cleanup = [];
    this.root.remove();
  }
}

/** True when `path` points inside the band layout. @param {Path|null} path */
export function isBandPath(path) {
  return Array.isArray(path) && path[0] === "bands";
}

/** @param {Path} a @param {Path} b */
export const sameBandPath = samePath;
