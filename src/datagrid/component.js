// DataGrid ("table") component: virtualized rows, sticky header/footer, pinned columns, sort,
// column filters, search, paging, grouping with subtotals, selection, inline editing,
// copy/paste, conditional formatting, master-detail and CSV export. The data work is delegated
// to the shared core pipeline; this file owns DOM and interaction state only.

import { Component } from "../core/component.js";
import { runPipeline } from "../core/data/pipeline.js";
import { clear, el, ensureStyles } from "../core/dom.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { evalExpression, interpolateDeep } from "../core/expression/evaluator.js";
import { rowScope } from "../core/data/compute.js";
import { formatValue } from "../core/format.js";
import { translator } from "../core/i18n.js";
import { mountChild } from "../core/render.js";
import { isSafeKey, splitPath } from "../core/safe.js";
import { applyStyleRules, formatCell, normalizeColumns, parseEdit } from "./columns.js";
import { MESSAGES } from "./messages.js";
import {
  effectiveSpec,
  flattenDisplay,
  footerValue,
  formatFooter,
  initialState,
  parsePasteText,
  toCsv,
  toggleSort,
  toTsv,
} from "./model.js";
import { buildOffsets, computeWindow } from "./virtual.js";

/** @typedef {import("./columns.js").Column} Column */
/** @typedef {import("./model.js").GridState} GridState */
/** @typedef {import("./model.js").DisplayRow} DisplayRow */
/** @typedef {import("../core/data/pipeline.js").PipelineResult} PipelineResult */

const CSS = `
.cv-table .cv-body{display:flex;flex-direction:column;gap:8px;min-width:0}
.cv-grid-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:.9em}
.cv-grid-toolbar input[type=search]{padding:5px 8px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-surface);color:inherit;font:inherit;min-width:200px}
.cv-grid-toolbar .cv-grid-spacer{flex:1}
.cv-grid-toolbar .cv-grid-count{color:var(--cv-color-muted)}
.cv-grid-menu{position:relative}
.cv-grid-menu>button,.cv-grid-pager button{padding:5px 10px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-surface);color:inherit;font:inherit;cursor:pointer}
.cv-grid-menu>button:hover,.cv-grid-pager button:hover:not(:disabled){border-color:var(--cv-color-primary)}
.cv-grid-pager button:disabled{opacity:.5;cursor:default}
.cv-grid-menu-panel{position:absolute;right:0;top:calc(100% + 4px);z-index:20;background:var(--cv-color-surface);border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-md);box-shadow:0 8px 24px rgba(0,0,0,.15);padding:8px 12px;min-width:180px;max-height:320px;overflow:auto}
.cv-grid-menu-panel label{display:flex;gap:8px;align-items:center;padding:3px 0;white-space:nowrap;cursor:pointer}
.cv-grid-scroll{position:relative;overflow:auto;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-md);background:var(--cv-color-surface);outline:none;-webkit-overflow-scrolling:touch}
.cv-grid-scroll:focus-visible{box-shadow:0 0 0 2px color-mix(in srgb,var(--cv-color-primary) 40%,transparent)}
table.cv-grid{border-collapse:separate;border-spacing:0;table-layout:fixed;min-width:100%;font-variant-numeric:tabular-nums}
table.cv-grid th,table.cv-grid td{padding:0 10px;border-bottom:1px solid var(--cv-color-border);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:var(--cv-color-surface);height:var(--cv-grid-row-h)}
table.cv-grid.cv-grid-wrap td.cv-wrap{white-space:normal}
table.cv-grid.cv-bordered th,table.cv-grid.cv-bordered td{border-right:1px solid var(--cv-color-border)}
table.cv-grid thead th{position:sticky;top:0;z-index:3;text-align:left;font-weight:600;background:var(--cv-color-background);user-select:none;height:var(--cv-grid-head-h)}
table.cv-grid thead tr.cv-grid-filters th{top:var(--cv-grid-head-h);height:var(--cv-grid-head-h);padding:0 4px;font-weight:400}
table.cv-grid thead tr.cv-grid-filters input{width:100%;box-sizing:border-box;padding:3px 6px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);font:inherit;font-size:.9em;background:var(--cv-color-surface);color:inherit}
table.cv-grid th.cv-sortable{cursor:pointer}
table.cv-grid th .cv-th-inner{display:flex;align-items:center;gap:4px;min-width:0}
table.cv-grid th .cv-th-label{flex:1;overflow:hidden;text-overflow:ellipsis}
table.cv-grid th .cv-sort-ind{font-size:.75em;color:var(--cv-color-primary);white-space:nowrap}
table.cv-grid th .cv-resize{position:absolute;right:0;top:0;bottom:0;width:6px;cursor:col-resize}
table.cv-grid th .cv-resize:hover,table.cv-grid th .cv-resize.cv-active{background:var(--cv-color-primary)}
table.cv-grid th.cv-align-right .cv-th-inner{flex-direction:row-reverse}
table.cv-grid th.cv-align-center .cv-th-inner{justify-content:center}
table.cv-grid tfoot td{position:sticky;bottom:0;z-index:3;font-weight:600;background:var(--cv-color-background);border-top:2px solid var(--cv-color-border)}
table.cv-grid .cv-align-right{text-align:right}
table.cv-grid .cv-align-center{text-align:center}
table.cv-grid .cv-pin-left{position:sticky;z-index:2}
table.cv-grid .cv-pin-right{position:sticky;z-index:2}
table.cv-grid thead .cv-pin-left,table.cv-grid thead .cv-pin-right,table.cv-grid tfoot .cv-pin-left,table.cv-grid tfoot .cv-pin-right{z-index:4}
table.cv-grid .cv-pin-left.cv-pin-last{box-shadow:2px 0 0 var(--cv-color-border)}
table.cv-grid .cv-pin-right.cv-pin-first{box-shadow:-2px 0 0 var(--cv-color-border)}
table.cv-grid.cv-striped tbody tr.cv-grid-row:nth-child(even) td{background:color-mix(in srgb,var(--cv-color-text) 3%,var(--cv-color-surface))}
table.cv-grid tbody tr.cv-grid-row:hover td{background:color-mix(in srgb,var(--cv-color-primary) 7%,var(--cv-color-surface))}
table.cv-grid tbody tr.cv-selected td{background:color-mix(in srgb,var(--cv-color-primary) 14%,var(--cv-color-surface))}
table.cv-grid tbody tr.cv-spacer td{padding:0;border:0;height:auto}
table.cv-grid td.cv-focus{outline:2px solid var(--cv-color-primary);outline-offset:-2px}
table.cv-grid td.cv-editing{padding:0}
table.cv-grid td.cv-editing input,table.cv-grid td.cv-editing select{width:100%;height:100%;box-sizing:border-box;border:2px solid var(--cv-color-primary);padding:0 8px;font:inherit;background:var(--cv-color-surface);color:inherit;outline:none}
table.cv-grid td.cv-editing input.cv-invalid{border-color:var(--cv-color-negative)}
table.cv-grid td.cv-editable{cursor:text}
table.cv-grid tr.cv-group td{font-weight:600;cursor:pointer;background:color-mix(in srgb,var(--cv-color-primary) 8%,var(--cv-color-surface))}
table.cv-grid tr.cv-group .cv-caret{display:inline-block;width:1em;color:var(--cv-color-muted)}
table.cv-grid tr.cv-group .cv-group-count{color:var(--cv-color-muted);font-weight:400;margin-left:6px}
table.cv-grid tr.cv-subtotal td{font-weight:600;background:color-mix(in srgb,var(--cv-color-text) 5%,var(--cv-color-surface));border-top:1px solid var(--cv-color-border)}
table.cv-grid tr.cv-detail td{padding:0;background:color-mix(in srgb,var(--cv-color-text) 2%,var(--cv-color-surface))}
table.cv-grid tr.cv-detail .cv-detail-host{height:var(--cv-grid-detail-h);overflow:auto;padding:12px 16px;box-sizing:border-box}
table.cv-grid td.cv-meta,table.cv-grid th.cv-meta{text-align:center;padding:0 4px;color:var(--cv-color-muted)}
table.cv-grid .cv-expander{border:0;background:none;cursor:pointer;color:var(--cv-color-primary);font:inherit;padding:0;width:100%}
table.cv-grid td.cv-empty-cell{text-align:center;color:var(--cv-color-muted);padding:24px}
table.cv-grid .cv-debit{color:var(--cv-color-negative)}
table.cv-grid .cv-credit{color:var(--cv-color-positive)}
.cv-grid-pager{display:flex;gap:8px;align-items:center;font-size:.9em;color:var(--cv-color-muted)}
.cv-grid-pager select{padding:4px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-surface);color:inherit;font:inherit}
.cv-grid-pager .cv-grid-spacer{flex:1}
.cv-mode-dark table.cv-grid th .cv-resize:hover{background:var(--cv-color-primary)}
@media print{.cv-grid-scroll{overflow:visible;max-height:none!important;height:auto!important}.cv-grid-toolbar,.cv-grid-pager,table.cv-grid th .cv-resize{display:none}}
`;

/** @typedef {{ kind: "checkbox"|"expander"|"rownum", width: number }} MetaColumn */

export class DataGridComponent extends Component {
  static type = "table";

  /**
   * @param {import("../core/context.js").RenderContext} ctx
   * @param {Record<string, unknown>} spec
   */
  constructor(ctx, spec) {
    super(ctx, spec);
    /** @type {Column[]} */
    this.columns = [];
    /** @type {GridState} */
    this.state = initialState(/** @type {any} */ (spec));
    /** @type {DisplayRow[]} */
    this.display = [];
    /** @type {Float64Array} */
    this.offsets = new Float64Array(1);
    /** @type {{ page: number, pageSize: number, total: number, pageCount: number }|null} */
    this.paging = null;
    /** @type {HTMLElement|null} */
    this.scroller = null;
    /** @type {HTMLTableElement|null} */
    this.table = null;
    /** @type {HTMLTableSectionElement|null} */
    this.thead = null;
    /** @type {HTMLTableSectionElement|null} */
    this.tbody = null;
    /** @type {HTMLTableSectionElement|null} */
    this.tfoot = null;
    /** @type {HTMLElement|null} */
    this.colgroup = null;
    /** @type {HTMLElement|null} */
    this.pager = null;
    /** @type {HTMLElement|null} */
    this.toolbar = null;
    /** @type {{ start: number, end: number }} */
    this.window = { start: -1, end: -1 };
    /** @type {{ r: number, c: number }|null} Focused cell (display index, visible column index). */
    this.focus = null;
    /** @type {{ td: HTMLElement, input: HTMLInputElement|HTMLSelectElement, col: Column, row: Record<string, unknown>, r: number, c: number }|null} */
    this.editing = null;
    /** @type {Map<Record<string, unknown>, HTMLElement>} Detail hosts kept alive while expanded. */
    this.detailHosts = new Map();
    /** @type {Map<Record<string, unknown>, import("../core/registry.js").ComponentInstance>} */
    this.detailInstances = new Map();
    /** @type {Record<string, unknown>|null} Anchor row for shift-selection. */
    this.anchor = null;
    this.frame = 0;
    /** @type {ReturnType<typeof setTimeout>|null} */
    this.filterTimer = null;
    /** @type {HTMLElement|null} */
    this.menuPanel = null;
    /** @type {(() => void)|null} */
    this.offDocClick = null;
  }

  /** @param {HTMLElement} target */
  mount(target) {
    ensureStyles("cv-table", CSS);
    super.mount(target);
  }

  get locale() {
    return this.ctx.locale;
  }

  /** Translator for the module's UI strings in the render locale. */
  get t() {
    return translator(MESSAGES, this.ctx.locale);
  }

  /** Visible columns in render order (left pinned, normal, right pinned). */
  visibleColumns() {
    const cols = this.columns.filter((c) => !c.hidden && !this.state.hidden.has(c.key));
    return [
      ...cols.filter((c) => c.pinned === "left"),
      ...cols.filter((c) => !c.pinned),
      ...cols.filter((c) => c.pinned === "right"),
    ];
  }

  /** @returns {MetaColumn[]} */
  metaColumns() {
    /** @type {MetaColumn[]} */
    const out = [];
    if (this.spec.checkbox && this.spec.selection === "multiple") {
      out.push({ kind: "checkbox", width: 36 });
    }
    if (this.spec.detail) out.push({ kind: "expander", width: 32 });
    if (this.spec.rowNumbers) out.push({ kind: "rownum", width: 56 });
    return out;
  }

  /** @param {Column} col */
  widthOf(col) {
    return this.state.widths[col.key] ?? col.width;
  }

  get rowHeight() {
    return typeof this.spec.rowHeight === "number"
      ? this.spec.rowHeight
      : this.spec.compact
      ? 26
      : 32;
  }

  get headerHeight() {
    return typeof this.spec.headerHeight === "number" ? this.spec.headerHeight : 36;
  }

  get detailHeight() {
    return typeof this.spec.detailHeight === "number" ? this.spec.detailHeight : 240;
  }

  /**
   * Overrides the base pipeline run: the grid merges its interaction state into the spec.
   * @param {Record<string, unknown>[]} rows
   */
  applyData(rows) {
    this.rows = rows;
    if (!this.mounted || !this.body) return;
    try {
      this.columns = normalizeColumns(/** @type {any} */ (this.spec), rows, this.locale);
      this.state.selected = new Set([...this.state.selected].filter((r) => rows.includes(r)));
      this.buildShell();
      this.refresh();
    } catch (err) {
      this.renderError(err);
      this.ctx.reportError(err, this.spec.id ? `#${this.spec.id}` : undefined);
    }
  }

  /** Recomputes the pipeline and re-renders body, footer and pager. */
  refresh() {
    if (!this.mounted) return;
    const server = this.isServerSide();
    const spec = effectiveSpec(
      /** @type {any} */ (this.spec),
      server ? { ...this.state, sort: [], columnFilters: {}, search: "", pageSize: 0 } : this.state,
      this.columns,
    );
    this.result = runPipeline(this.rows, spec, { scope: this.ctx.scope, locale: this.locale });
    const flat = flattenDisplay(
      this.result,
      /** @type {any} */ (this.spec),
      server ? { ...this.state, pageSize: 0 } : this.state,
    );
    this.display = flat.rows;
    this.paging = server ? this.serverPaging() : flat.paging;
    this.offsets = buildOffsets(this.display.length, (i) => this.heightOf(this.display[i]));
    this.renderHeaderRow();
    this.renderFooter();
    this.renderPager();
    this.renderToolbarCount();
    this.window = { start: -1, end: -1 };
    this.renderWindow();
  }

  /**
   * Paging info for server-side sources, from the last result's metadata.
   * @returns {{ page: number, pageSize: number, total: number, pageCount: number }|null}
   */
  serverPaging() {
    if (!this.state.pageSize) return null;
    const total = typeof this.meta.total === "number"
      ? this.meta.total
      : (this.state.page - 1) * this.state.pageSize + this.rows.length +
        (this.meta.hasMore ? this.state.pageSize : 0);
    return {
      page: this.state.page,
      pageSize: this.state.pageSize,
      total,
      pageCount: Math.max(1, Math.ceil(total / this.state.pageSize)),
    };
  }

  /**
   * Sends the grid's interaction state to a server-side source and refetches; local sources
   * just recompute.
   */
  requery() {
    if (!this.isServerSide()) {
      this.refresh();
      return;
    }
    this.query = {
      page: this.state.page,
      pageSize: this.state.pageSize,
      sort: this.state.sort.map((s) => ({ field: s.field, dir: s.dir })),
      filters: { ...this.state.columnFilters },
      search: this.state.search,
    };
    this.refetch();
  }

  /** @param {DisplayRow} d */
  heightOf(d) {
    return d.kind === "detail" ? this.detailHeight + 1 : this.rowHeight + 1;
  }

  /** Creates the static DOM once per mount/update. */
  buildShell() {
    if (!this.body) return;
    this.destroyDetails();
    clear(this.body);
    const spec = this.spec;
    this.body.style.setProperty("--cv-grid-row-h", `${this.rowHeight}px`);
    this.body.style.setProperty("--cv-grid-head-h", `${this.headerHeight}px`);
    this.body.style.setProperty("--cv-grid-detail-h", `${this.detailHeight}px`);

    const showToolbar = spec.toolbar ?? (spec.searchable || spec.columnMenu !== false);
    if (showToolbar) {
      this.toolbar = el("div", { class: "cv-grid-toolbar" });
      if (spec.searchable) {
        const input = /** @type {HTMLInputElement} */ (el("input", {
          attrs: {
            type: "search",
            placeholder: this.text(spec.searchPlaceholder) || this.t("searchPlaceholder"),
            "aria-label": this.t("search"),
          },
        }));
        input.value = this.state.search;
        input.addEventListener("input", () => {
          this.debounce(() => {
            this.state.search = input.value;
            this.state.page = 1;
            this.requery();
            this.ctx.events.emit("search", { id: spec.id, query: input.value });
          });
        });
        this.toolbar.append(input);
      }
      this.toolbar.append(el("span", { class: "cv-grid-spacer" }));
      this.toolbar.append(el("span", { class: "cv-grid-count" }));
      if (spec.columnMenu !== false) this.toolbar.append(this.buildColumnMenu());
      this.body.append(this.toolbar);
    }

    this.scroller = el("div", { class: "cv-grid-scroll", attrs: { tabindex: "0", role: "grid" } });
    const h = spec.height;
    if (h !== undefined && h !== null) {
      this.scroller.style.height = typeof h === "number" ? `${h}px` : String(h);
    } else {
      const mh = spec.maxHeight ?? 480;
      this.scroller.style.maxHeight = typeof mh === "number" ? `${mh}px` : String(mh);
    }
    this.table = /** @type {HTMLTableElement} */ (el("table", { class: "cv-grid" }));
    if (spec.striped !== false) this.table.classList.add("cv-striped");
    if (spec.bordered) this.table.classList.add("cv-bordered");
    if (this.columns.some((c) => c.wrap)) this.table.classList.add("cv-grid-wrap");
    this.colgroup = el("colgroup");
    this.thead = /** @type {HTMLTableSectionElement} */ (el("thead"));
    this.tbody = /** @type {HTMLTableSectionElement} */ (el("tbody"));
    this.tfoot = /** @type {HTMLTableSectionElement} */ (el("tfoot"));
    this.table.append(this.colgroup, this.thead, this.tbody, this.tfoot);
    this.scroller.append(this.table);
    this.body.append(this.scroller);
    this.pager = el("div", { class: "cv-grid-pager" });
    this.body.append(this.pager);

    this.scroller.addEventListener("scroll", () => this.scheduleWindow());
    this.scroller.addEventListener("keydown", (e) => this.onKeyDown(e));
    this.tbody.addEventListener("click", (e) => this.onBodyClick(e));
    this.tbody.addEventListener("dblclick", (e) => this.onBodyDblClick(e));
    this.renderHeader();
  }

  /** @param {() => void} fn */
  debounce(fn) {
    if (this.filterTimer) clearTimeout(this.filterTimer);
    this.filterTimer = setTimeout(fn, 150);
  }

  buildColumnMenu() {
    const wrap = el("div", { class: "cv-grid-menu" });
    const btn = el("button", {
      text: this.text(this.spec.columnMenuLabel) || this.t("columns"),
      attrs: { type: "button" },
    });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (this.menuPanel) this.closeMenu();
      else this.openMenu(wrap);
    });
    wrap.append(btn);
    return wrap;
  }

  /** @param {HTMLElement} wrap */
  openMenu(wrap) {
    const panel = el("div", { class: "cv-grid-menu-panel" });
    for (const col of this.columns) {
      if (col.hideable === false) continue;
      const cb = /** @type {HTMLInputElement} */ (el("input", { attrs: { type: "checkbox" } }));
      cb.checked = !col.hidden && !this.state.hidden.has(col.key);
      cb.addEventListener("change", () => {
        if (cb.checked) this.state.hidden.delete(col.key);
        else this.state.hidden.add(col.key);
        col.hidden = false;
        this.renderHeader();
        this.renderFooter();
        this.window = { start: -1, end: -1 };
        this.renderWindow();
        this.ctx.events.emit("columns", {
          id: this.spec.id,
          visible: this.visibleColumns().map((c) => c.field),
        });
      });
      panel.append(el("label", { children: [cb, col.header] }));
    }
    panel.addEventListener("click", (e) => e.stopPropagation());
    wrap.append(panel);
    this.menuPanel = panel;
    const off = () => this.closeMenu();
    document.addEventListener("click", off, { once: true });
    this.offDocClick = () => document.removeEventListener("click", off);
  }

  closeMenu() {
    this.menuPanel?.remove();
    this.menuPanel = null;
    this.offDocClick?.();
    this.offDocClick = null;
  }

  /** Total width of all rendered columns. */
  totalWidth() {
    return this.metaColumns().reduce((a, m) => a + m.width, 0) +
      this.visibleColumns().reduce((a, c) => a + this.widthOf(c), 0);
  }

  /**
   * Sticky offsets for pinned columns.
   * @returns {{ left: Map<string, number>, right: Map<string, number>, lastLeft: string|null, firstRight: string|null }}
   */
  pinOffsets() {
    const cols = this.visibleColumns();
    /** @type {Map<string, number>} */
    const left = new Map();
    /** @type {Map<string, number>} */
    const right = new Map();
    let x = this.metaColumns().reduce((a, m) => a + m.width, 0);
    let lastLeft = null;
    for (const c of cols) {
      if (c.pinned !== "left") break;
      left.set(c.key, x);
      x += this.widthOf(c);
      lastLeft = c.key;
    }
    let r = 0;
    let firstRight = null;
    for (let i = cols.length - 1; i >= 0; i--) {
      const c = cols[i];
      if (c.pinned !== "right") break;
      right.set(c.key, r);
      r += this.widthOf(c);
      firstRight = c.key;
    }
    return { left, right, lastLeft, firstRight };
  }

  /**
   * @param {HTMLElement} cell
   * @param {Column} col
   * @param {ReturnType<DataGridComponent["pinOffsets"]>} pins
   */
  applyPin(cell, col, pins) {
    if (pins.left.has(col.key)) {
      cell.classList.add("cv-pin-left");
      cell.style.left = `${pins.left.get(col.key)}px`;
      if (pins.lastLeft === col.key) cell.classList.add("cv-pin-last");
    } else if (pins.right.has(col.key)) {
      cell.classList.add("cv-pin-right");
      cell.style.right = `${pins.right.get(col.key)}px`;
      if (pins.firstRight === col.key) cell.classList.add("cv-pin-first");
    }
  }

  /** Rebuilds colgroup + header rows. */
  renderHeader() {
    if (!this.thead || !this.colgroup || !this.table) return;
    clear(this.colgroup);
    const metas = this.metaColumns();
    const cols = this.visibleColumns();
    for (const m of metas) this.colgroup.append(el("col", { style: { width: `${m.width}px` } }));
    for (const c of cols) {
      this.colgroup.append(el("col", { style: { width: `${this.widthOf(c)}px` } }));
    }
    this.table.style.width = `${this.totalWidth()}px`;
    this.renderHeaderRow();
  }

  renderHeaderRow() {
    if (!this.thead) return;
    clear(this.thead);
    const metas = this.metaColumns();
    const cols = this.visibleColumns();
    const pins = this.pinOffsets();
    const tr = el("tr", { class: "cv-grid-head" });
    let metaX = 0;
    for (const m of metas) {
      const th = el("th", { class: "cv-meta cv-pin-left", style: { left: `${metaX}px` } });
      metaX += m.width;
      if (m.kind === "checkbox") {
        const cb = /** @type {HTMLInputElement} */ (el("input", {
          attrs: { type: "checkbox", "aria-label": this.t("selectAll") },
        }));
        const all = this.result?.allRows ?? [];
        cb.checked = all.length > 0 && all.every((r) => this.state.selected.has(r));
        cb.indeterminate = !cb.checked && all.some((r) => this.state.selected.has(r));
        cb.addEventListener(
          "change",
          () => (cb.checked ? this.selectAll() : this.clearSelection()),
        );
        th.append(cb);
      } else if (m.kind === "rownum") th.textContent = "#";
      tr.append(th);
    }
    cols.forEach((col) => {
      const th = el("th", {
        class: `cv-align-${col.align}`,
        attrs: { "data-col": col.key, scope: "col" },
      });
      this.applyPin(th, col, pins);
      const inner = el("div", { class: "cv-th-inner" });
      inner.append(
        el("span", { class: "cv-th-label", text: col.header, attrs: { title: col.header } }),
      );
      const idx = this.state.sort.findIndex((s) => s.field === col.field);
      if (idx >= 0) {
        const s = this.state.sort[idx];
        const ind = s.dir === "desc" ? "▼" : "▲";
        inner.append(
          el("span", {
            class: "cv-sort-ind",
            text: this.state.sort.length > 1 ? `${ind}${idx + 1}` : ind,
          }),
        );
        th.setAttribute("aria-sort", s.dir === "desc" ? "descending" : "ascending");
      }
      th.append(inner);
      if (col.sortable) {
        th.classList.add("cv-sortable");
        th.addEventListener("click", (e) => {
          if (/** @type {HTMLElement} */ (e.target).classList.contains("cv-resize")) return;
          this.sortBy(col.field, this.spec.multiSort !== false && e.shiftKey);
        });
      }
      if (col.resizable) th.append(this.resizeHandle(col));
      tr.append(th);
    });
    this.thead.append(tr);
    if (this.spec.filterable) this.thead.append(this.renderFilterRow(metas, cols, pins));
  }

  /**
   * @param {MetaColumn[]} metas
   * @param {Column[]} cols
   * @param {ReturnType<DataGridComponent["pinOffsets"]>} pins
   */
  renderFilterRow(metas, cols, pins) {
    const tr = el("tr", { class: "cv-grid-filters" });
    let metaX = 0;
    for (const m of metas) {
      tr.append(el("th", { class: "cv-meta cv-pin-left", style: { left: `${metaX}px` } }));
      metaX += m.width;
    }
    for (const col of cols) {
      const th = el("th");
      this.applyPin(th, col, pins);
      if (col.filterable) {
        const input = /** @type {HTMLInputElement} */ (el("input", {
          attrs: {
            type: "text",
            "aria-label": this.t("filterFor", { column: col.header }),
            placeholder: col.numeric ? "= > < .." : "",
          },
        }));
        input.value = this.state.columnFilters[col.key] ?? "";
        input.addEventListener("input", () => {
          this.debounce(() => {
            this.state.columnFilters[col.key] = input.value;
            this.state.page = 1;
            this.requery();
            this.ctx.events.emit("filter", {
              id: this.spec.id,
              filters: { ...this.state.columnFilters },
            });
          });
        });
        input.addEventListener("keydown", (e) => e.stopPropagation());
        th.append(input);
      }
      tr.append(th);
    }
    return tr;
  }

  /** @param {Column} col */
  resizeHandle(col) {
    const handle = el("div", { class: "cv-resize", attrs: { "aria-hidden": "true" } });
    handle.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startW = this.widthOf(col);
      handle.classList.add("cv-active");
      handle.setPointerCapture(e.pointerId);
      /** @param {PointerEvent} ev */
      const move = (ev) => {
        const w = Math.max(
          col.minWidth,
          Math.min(col.maxWidth ?? 2000, startW + ev.clientX - startX),
        );
        this.setColumnWidth(col, w);
      };
      const up = () => {
        handle.classList.remove("cv-active");
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        this.ctx.events.emit("columnResize", {
          id: this.spec.id,
          field: col.field,
          width: this.widthOf(col),
        });
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
    });
    handle.addEventListener("click", (e) => e.stopPropagation());
    return handle;
  }

  /**
   * @param {Column} col
   * @param {number} width
   */
  setColumnWidth(col, width) {
    this.state.widths[col.key] = width;
    if (!this.colgroup || !this.table) return;
    const index = this.metaColumns().length + this.visibleColumns().indexOf(col);
    const c = /** @type {HTMLElement|undefined} */ (this.colgroup.children[index]);
    if (c) c.style.width = `${width}px`;
    this.table.style.width = `${this.totalWidth()}px`;
    if (col.pinned) {
      this.renderHeaderRow();
      this.renderFooter();
      this.window = { start: -1, end: -1 };
      this.renderWindow();
    }
  }

  /**
   * @param {string} field
   * @param {boolean} multi
   */
  sortBy(field, multi) {
    this.state.sort = toggleSort(this.state.sort, field, multi);
    this.requery();
    this.ctx.events.emit("sort", { id: this.spec.id, sort: [...this.state.sort] });
  }

  scheduleWindow() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.renderWindow();
    });
  }

  /** Renders the visible slice of display rows (all rows when virtualization is off). */
  renderWindow() {
    if (!this.tbody || !this.scroller) return;
    const count = this.display.length;
    const virtual = this.spec.virtual !== false;
    let start = 0;
    let end = count;
    let topPad = 0;
    let bottomPad = 0;
    if (virtual && count) {
      // The scroller may not have its final height yet (empty body on first paint, or a
      // max-height that grows with content), so never size the window below the configured limit.
      const limit = parseFloat(this.scroller.style.height) ||
        parseFloat(this.scroller.style.maxHeight) || 480;
      const viewport = Math.max(this.scroller.clientHeight, limit);
      const overscan = typeof this.spec.overscan === "number" ? this.spec.overscan : 6;
      const w = computeWindow(this.offsets, this.scroller.scrollTop, viewport, overscan);
      start = w.start;
      end = w.end;
      topPad = w.topPad;
      bottomPad = w.bottomPad;
    }
    if (start === this.window.start && end === this.window.end) return;
    this.window = { start, end };
    this.cancelEdit();
    clear(this.tbody);
    const span = this.metaColumns().length + this.visibleColumns().length;
    if (!count) {
      const tr = el("tr", { class: "cv-empty-row" });
      tr.append(
        el("td", {
          class: "cv-empty-cell",
          attrs: { colspan: String(span) },
          text: this.text(this.spec.emptyText) || this.t("noData"),
        }),
      );
      this.tbody.append(tr);
      return;
    }
    const frag = document.createDocumentFragment();
    if (topPad > 0) frag.append(this.spacer(topPad, span));
    const pins = this.pinOffsets();
    const cols = this.visibleColumns();
    const metas = this.metaColumns();
    for (let i = start; i < end; i++) {
      frag.append(this.renderRow(this.display[i], i, cols, metas, pins, span));
    }
    if (bottomPad > 0) frag.append(this.spacer(bottomPad, span));
    this.tbody.append(frag);
    this.paintFocus();
  }

  /**
   * @param {number} height
   * @param {number} span
   */
  spacer(height, span) {
    const tr = el("tr", { class: "cv-spacer", attrs: { "aria-hidden": "true" } });
    tr.append(el("td", { attrs: { colspan: String(span) }, style: { height: `${height}px` } }));
    return tr;
  }

  /**
   * @param {DisplayRow} d
   * @param {number} index
   * @param {Column[]} cols
   * @param {MetaColumn[]} metas
   * @param {ReturnType<DataGridComponent["pinOffsets"]>} pins
   * @param {number} span
   */
  renderRow(d, index, cols, metas, pins, span) {
    const tr = el("tr", { attrs: { "data-index": String(index) } });
    if (d.kind === "group" && d.node) {
      tr.className = "cv-group";
      const node = d.node;
      const collapsed = this.state.allCollapsed
        ? !this.state.collapsed.has(node.path)
        : this.state.collapsed.has(node.path);
      const td = el("td", {
        attrs: { colspan: String(span) },
        style: { "padding-left": `${10 + node.level * 18}px` },
      });
      td.append(el("span", { class: "cv-caret", text: collapsed ? "▸" : "▾" }));
      const groupSpec = this.groupSpecs()[node.level];
      const label = groupSpec?.label ? `${groupSpec.label}: ` : "";
      td.append(document.createTextNode(`${label}${node.keyText || this.t("blank")}`));
      if (this.spec.groupCount !== false) {
        td.append(
          el("span", {
            class: "cv-group-count",
            text: `(${formatValue(node.rows.length, "integer", { locale: this.locale })})`,
          }),
        );
      }
      tr.append(td);
      return tr;
    }
    if (d.kind === "subtotal" && d.node) {
      tr.className = "cv-subtotal";
      const node = d.node;
      let metaX = 0;
      for (const m of metas) {
        tr.append(el("td", { class: "cv-meta cv-pin-left", style: { left: `${metaX}px` } }));
        metaX += m.width;
      }
      const aggregates = /** @type {any[]} */ (effectiveSpec(
        /** @type {any} */ (this.spec),
        this.state,
        this.columns,
      ).aggregates ?? []);
      cols.forEach((col, i) => {
        const value = footerValue(col, node.aggregates, aggregates);
        const td = el("td", { class: `cv-align-${col.align}` });
        this.applyPin(td, col, pins);
        if (value !== undefined) td.textContent = formatFooter(col, value, this.locale);
        else if (i === 0) {
          td.textContent = `${
            this.text(this.spec.subtotalLabel) || this.t("subtotal")
          } – ${node.keyText}`;
          td.style.paddingLeft = `${10 + node.level * 18}px`;
        }
        tr.append(td);
      });
      return tr;
    }
    if (d.kind === "detail" && d.row) {
      tr.className = "cv-detail";
      const td = el("td", { attrs: { colspan: String(span) } });
      td.append(this.detailHost(d.row));
      tr.append(td);
      return tr;
    }
    const row = /** @type {Record<string, unknown>} */ (d.row);
    tr.className = "cv-grid-row";
    if (this.state.selected.has(row)) tr.classList.add("cv-selected");
    tr.setAttribute("aria-selected", String(this.state.selected.has(row)));
    const scope = rowScope(row, this.scope());
    if (this.spec.rowClass) {
      const cls = evalExpression(/** @type {string} */ (this.spec.rowClass), scope);
      if (typeof cls === "string" && cls) tr.classList.add(...cls.split(/\s+/).filter(Boolean));
    }
    if (Array.isArray(this.spec.rowStyles)) {
      /** @type {string[]} */
      const classes = [];
      /** @type {Record<string, string>} */
      const style = {};
      applyStyleRules(/** @type {any} */ (this.spec.rowStyles), scope, classes, style);
      if (classes.length) tr.classList.add(...classes);
      for (const [k, v] of Object.entries(style)) tr.style.setProperty(k, v);
    }
    let metaX = 0;
    for (const m of metas) {
      const td = el("td", { class: "cv-meta cv-pin-left", style: { left: `${metaX}px` } });
      metaX += m.width;
      if (m.kind === "checkbox") {
        const cb = /** @type {HTMLInputElement} */ (el("input", {
          attrs: { type: "checkbox", "aria-label": this.t("select") },
        }));
        cb.checked = this.state.selected.has(row);
        cb.addEventListener("click", (e) => {
          e.stopPropagation();
          this.toggleSelect(row, /** @type {MouseEvent} */ (e).shiftKey);
        });
        td.append(cb);
      } else if (m.kind === "expander") {
        const open = this.state.expanded.has(row);
        const b = el("button", {
          class: "cv-expander",
          text: open ? "▾" : "▸",
          attrs: { type: "button", "aria-expanded": String(open), "aria-label": this.t("detail") },
        });
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          this.toggleDetail(row);
        });
        td.append(b);
      } else if (m.kind === "rownum") {
        td.textContent = String((d.rowIndex ?? index) + 1);
      }
      tr.append(td);
    }
    cols.forEach((col, c) => {
      const cell = formatCell(col, row, { locale: this.locale, scope: this.scope() });
      const td = el("td", {
        class: `cv-cell cv-align-${col.align}`,
        attrs: { "data-col": String(c) },
      });
      if (col.type === "debit" || col.type === "credit") td.classList.add(`cv-${col.type}`);
      if (cell.classes.length) td.classList.add(...cell.classes);
      if (col.wrap) td.classList.add("cv-wrap");
      if (col.editable) td.classList.add("cv-editable");
      for (const [k, v] of Object.entries(cell.style)) td.style.setProperty(k, v);
      this.applyPin(td, col, pins);
      if (d.level > 0 && c === 0) td.style.paddingLeft = `${10 + d.level * 18}px`;
      if (col.type === "boolean" && !col.template) {
        const cb = /** @type {HTMLInputElement} */ (el("input", {
          attrs: { type: "checkbox", "aria-label": col.header },
        }));
        cb.checked = Boolean(cell.value);
        cb.disabled = !col.editable;
        if (col.editable) {
          cb.addEventListener("click", (e) => e.stopPropagation());
          cb.addEventListener("change", () => this.commitValue(row, col, cb.checked, index, c));
        }
        td.append(cb);
      } else {
        td.textContent = cell.text;
        if (cell.text.length > 24) td.title = cell.text;
      }
      tr.append(td);
    });
    return tr;
  }

  /** @returns {{ field: string, label?: string }[]} */
  groupSpecs() {
    const g = this.spec.groupBy;
    if (!g) return [];
    const list = Array.isArray(g) ? g : [g];
    return list.map((s) => (typeof s === "string" ? { field: s } : /** @type {any} */ (s)));
  }

  renderFooter() {
    if (!this.tfoot) return;
    clear(this.tfoot);
    const totals = this.result?.totals;
    if (!totals || this.spec.showTotals === false) return;
    const cols = this.visibleColumns();
    const aggregates =
      /** @type {any[]} */ (effectiveSpec(/** @type {any} */ (this.spec), this.state, this.columns)
        .aggregates ?? []);
    const values = cols.map((c) => footerValue(c, totals, aggregates));
    if (!values.some((v) => v !== undefined)) return;
    const pins = this.pinOffsets();
    const tr = el("tr", { class: "cv-totals" });
    let metaX = 0;
    for (const m of this.metaColumns()) {
      tr.append(el("td", { class: "cv-meta cv-pin-left", style: { left: `${metaX}px` } }));
      metaX += m.width;
    }
    cols.forEach((col, i) => {
      const td = el("td", { class: `cv-align-${col.align}` });
      this.applyPin(td, col, pins);
      if (values[i] !== undefined) td.textContent = formatFooter(col, values[i], this.locale);
      else if (i === 0) td.textContent = this.text(this.spec.totalsLabel) || this.t("grandTotal");
      tr.append(td);
    });
    this.tfoot.append(tr);
  }

  renderToolbarCount() {
    const count = this.toolbar?.querySelector(".cv-grid-count");
    if (!count) return;
    const total = this.isServerSide() && typeof this.meta.total === "number"
      ? this.meta.total
      : this.result?.allRows.length ?? 0;
    const sel = this.state.selected.size;
    const fmt = (/** @type {number} */ n) => formatValue(n, "integer", { locale: this.locale });
    count.textContent = sel
      ? this.t("selectedRecords", { n: fmt(sel), m: fmt(total) })
      : this.t("records", { n: fmt(total) });
  }

  renderPager() {
    if (!this.pager) return;
    clear(this.pager);
    const p = this.paging;
    if (!p || !this.state.pageSize) {
      this.pager.hidden = true;
      return;
    }
    this.pager.hidden = false;
    const fmt = (/** @type {number} */ n) => formatValue(n, "integer", { locale: this.locale });
    const first = p.total ? (p.page - 1) * p.pageSize + 1 : 0;
    const last = Math.min(p.total, p.page * p.pageSize);
    this.pager.append(el("span", { text: `${fmt(first)}–${fmt(last)} / ${fmt(p.total)}` }));
    this.pager.append(el("span", { class: "cv-grid-spacer" }));
    const sizes = /** @type {number[]} */ (this.spec.pageSizes ??
      (typeof this.spec.pagination === "object" && this.spec.pagination && /** @type {any} */
        (this.spec.pagination).pageSizes) ??
      [25, 50, 100, 250]);
    if (sizes.length > 1) {
      const sel = /** @type {HTMLSelectElement} */ (el("select", {
        attrs: { "aria-label": this.t("pageSize") },
      }));
      for (const s of [...new Set([...sizes, this.state.pageSize])].sort((a, b) => a - b)) {
        const o = /** @type {HTMLOptionElement} */ (el("option", {
          text: this.t("perPage", { n: fmt(s) }),
          attrs: { value: String(s) },
        }));
        o.selected = s === this.state.pageSize;
        sel.append(o);
      }
      sel.addEventListener("change", () => this.setPage(1, Number(sel.value)));
      this.pager.append(sel);
    }
    const prev = el("button", {
      text: "‹",
      attrs: { type: "button", "aria-label": this.t("previousPage") },
    });
    const next = el("button", {
      text: "›",
      attrs: { type: "button", "aria-label": this.t("nextPage") },
    });
    /** @type {HTMLButtonElement} */ (prev).disabled = p.page <= 1;
    /** @type {HTMLButtonElement} */ (next).disabled = p.page >= p.pageCount;
    prev.addEventListener("click", () => this.setPage(p.page - 1));
    next.addEventListener("click", () => this.setPage(p.page + 1));
    this.pager.append(prev, el("span", { text: `${fmt(p.page)} / ${fmt(p.pageCount)}` }), next);
  }

  /**
   * @param {number} page
   * @param {number} [pageSize]
   */
  setPage(page, pageSize) {
    if (pageSize !== undefined) this.state.pageSize = pageSize;
    this.state.page = Math.max(1, page);
    this.requery();
    if (this.scroller) this.scroller.scrollTop = 0;
    this.ctx.events.emit("page", {
      id: this.spec.id,
      page: this.state.page,
      pageSize: this.state.pageSize,
    });
  }

  // ---- selection -------------------------------------------------------------------------

  /** @param {Event} e */
  onBodyClick(e) {
    const target = /** @type {HTMLElement} */ (e.target);
    if (target.closest("input,button,select,a,.cv-detail")) return;
    const tr = /** @type {HTMLElement|null} */ (target.closest("tr"));
    if (!tr || !tr.dataset.index) return;
    const index = Number(tr.dataset.index);
    const d = this.display[index];
    if (!d) return;
    if (d.kind === "group" && d.node) {
      this.toggleGroup(d.node.path);
      return;
    }
    if (d.kind !== "row" || !d.row) return;
    const td = /** @type {HTMLElement|null} */ (target.closest("td[data-col]"));
    const c = td ? Number(td.dataset.col) : 0;
    this.setFocus(index, c);
    const me = /** @type {MouseEvent} */ (e);
    const mode = this.spec.selection;
    if (mode === "single") {
      this.state.selected = new Set([d.row]);
      this.anchor = d.row;
      this.afterSelectionChange();
    } else if (mode === "multiple") {
      if (me.shiftKey && this.anchor) {
        this.selectRange(this.anchor, d.row, me.ctrlKey || me.metaKey);
      } else if (me.ctrlKey || me.metaKey) this.toggleSelect(d.row, false);
      else {
        this.state.selected = new Set([d.row]);
        this.anchor = d.row;
        this.afterSelectionChange();
      }
    }
    this.ctx.events.emit("rowClick", { id: this.spec.id, row: d.row, rowIndex: d.rowIndex });
    if (td) {
      const col = this.visibleColumns()[c];
      this.ctx.events.emit("cellClick", {
        id: this.spec.id,
        row: d.row,
        field: col?.field,
        value: col
          ? formatCell(col, d.row, { locale: this.locale, scope: this.scope() }).value
          : undefined,
      });
    }
  }

  /** @param {Event} e */
  onBodyDblClick(e) {
    const target = /** @type {HTMLElement} */ (e.target);
    const td = /** @type {HTMLElement|null} */ (target.closest("td[data-col]"));
    const tr = /** @type {HTMLElement|null} */ (target.closest("tr"));
    if (!td || !tr || !tr.dataset.index) return;
    this.startEdit(Number(tr.dataset.index), Number(td.dataset.col));
  }

  /**
   * @param {Record<string, unknown>} row
   * @param {boolean} shift
   */
  toggleSelect(row, shift) {
    if (this.spec.selection === "single") {
      this.state.selected = this.state.selected.has(row) ? new Set() : new Set([row]);
    } else if (shift && this.anchor) {
      this.selectRange(this.anchor, row, true);
      return;
    } else if (this.state.selected.has(row)) this.state.selected.delete(row);
    else this.state.selected.add(row);
    this.anchor = row;
    this.afterSelectionChange();
  }

  /**
   * @param {Record<string, unknown>} from
   * @param {Record<string, unknown>} to
   * @param {boolean} additive
   */
  selectRange(from, to, additive) {
    const rows = this.display.filter((d) => d.kind === "row").map((
      d,
    ) => /** @type {Record<string, unknown>} */ (d.row));
    const a = rows.indexOf(from);
    const b = rows.indexOf(to);
    if (a < 0 || b < 0) return;
    const range = rows.slice(Math.min(a, b), Math.max(a, b) + 1);
    this.state.selected = additive ? new Set([...this.state.selected, ...range]) : new Set(range);
    this.afterSelectionChange();
  }

  selectAll() {
    if (this.spec.selection !== "multiple") return;
    this.state.selected = new Set(this.result?.allRows ?? []);
    this.afterSelectionChange();
  }

  clearSelection() {
    this.state.selected = new Set();
    this.afterSelectionChange();
  }

  /** @returns {Record<string, unknown>[]} */
  getSelected() {
    return [...this.state.selected];
  }

  afterSelectionChange() {
    if (this.tbody) {
      for (const tr of this.tbody.querySelectorAll("tr.cv-grid-row")) {
        const d = this.display[Number(/** @type {HTMLElement} */ (tr).dataset.index)];
        const on = Boolean(d?.row && this.state.selected.has(d.row));
        tr.classList.toggle("cv-selected", on);
        tr.setAttribute("aria-selected", String(on));
        const cb = /** @type {HTMLInputElement|null} */ (tr.querySelector(
          "td.cv-meta input[type=checkbox]",
        ));
        if (cb) cb.checked = on;
      }
    }
    const head = /** @type {HTMLInputElement|null} */ (this.thead?.querySelector(
      "th.cv-meta input[type=checkbox]",
    ));
    if (head) {
      const all = this.result?.allRows ?? [];
      head.checked = all.length > 0 && all.every((r) => this.state.selected.has(r));
      head.indeterminate = !head.checked && this.state.selected.size > 0;
    }
    this.renderToolbarCount();
    this.ctx.events.emit("select", { id: this.spec.id, rows: this.getSelected() });
  }

  // ---- groups & detail -------------------------------------------------------------------

  /** @param {string} path */
  toggleGroup(path) {
    if (this.state.collapsed.has(path)) this.state.collapsed.delete(path);
    else this.state.collapsed.add(path);
    this.refresh();
    this.ctx.events.emit("groupToggle", {
      id: this.spec.id,
      path,
      collapsed: this.state.allCollapsed
        ? !this.state.collapsed.has(path)
        : this.state.collapsed.has(path),
    });
  }

  expandAllGroups() {
    this.state.allCollapsed = false;
    this.state.collapsed = new Set();
    this.refresh();
  }

  collapseAllGroups() {
    this.state.allCollapsed = true;
    this.state.collapsed = new Set();
    this.refresh();
  }

  /** @param {Record<string, unknown>} row */
  toggleDetail(row) {
    if (this.state.expanded.has(row)) this.collapseRow(row);
    else this.expandRow(row);
  }

  /** @param {Record<string, unknown>} row */
  expandRow(row) {
    if (!this.spec.detail) return;
    this.state.expanded.add(row);
    this.refresh();
    this.ctx.events.emit("expand", { id: this.spec.id, row, expanded: true });
  }

  /** @param {Record<string, unknown>} row */
  collapseRow(row) {
    this.state.expanded.delete(row);
    this.detailInstances.get(row)?.destroy();
    this.detailInstances.delete(row);
    this.detailHosts.delete(row);
    this.refresh();
    this.ctx.events.emit("expand", { id: this.spec.id, row, expanded: false });
  }

  /** @param {Record<string, unknown>} row */
  detailHost(row) {
    let host = this.detailHosts.get(row);
    if (host) return host;
    host = el("div", { class: "cv-detail-host" });
    this.detailHosts.set(row, host);
    const childSpec = interpolateDeep(
      /** @type {Record<string, unknown>} */ (this.spec.detail),
      rowScope(row, this.scope()),
    );
    mountChild(this.ctx, childSpec, host, this).then((instance) => {
      if (instance) this.detailInstances.set(row, instance);
    });
    return host;
  }

  destroyDetails() {
    for (const inst of this.detailInstances.values()) inst.destroy();
    this.detailInstances.clear();
    this.detailHosts.clear();
  }

  // ---- focus, keyboard, editing ----------------------------------------------------------

  /**
   * @param {number} r
   * @param {number} c
   */
  setFocus(r, c) {
    const cols = this.visibleColumns();
    if (!cols.length || !this.display.length) return;
    this.focus = {
      r: Math.max(0, Math.min(this.display.length - 1, r)),
      c: Math.max(0, Math.min(cols.length - 1, c)),
    };
    this.paintFocus();
  }

  paintFocus() {
    if (!this.tbody) return;
    for (const td of this.tbody.querySelectorAll("td.cv-focus")) td.classList.remove("cv-focus");
    const f = this.focus;
    if (!f) return;
    const td = this.tbody.querySelector(`tr[data-index="${f.r}"] td[data-col="${f.c}"]`);
    td?.classList.add("cv-focus");
  }

  /** Scrolls so display row `r` is inside the viewport. */
  /** @param {number} r */
  scrollToRow(r) {
    if (!this.scroller) return;
    const top = this.offsets[r] ?? 0;
    const bottom = this.offsets[r + 1] ?? top;
    const headH = this.thead?.offsetHeight ?? this.headerHeight;
    const footH = this.tfoot?.offsetHeight ?? 0;
    const viewTop = this.scroller.scrollTop;
    const viewBottom = viewTop + this.scroller.clientHeight - headH - footH;
    if (top < viewTop) this.scroller.scrollTop = top;
    else if (bottom > viewBottom) {
      this.scroller.scrollTop = bottom - (this.scroller.clientHeight - headH - footH);
    }
    this.renderWindow();
  }

  /** @param {KeyboardEvent} e */
  onKeyDown(e) {
    if (this.editing) return;
    const key = e.key;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && (key === "c" || key === "C")) {
      if (this.spec.copy !== false) {
        e.preventDefault();
        this.copySelection();
      }
      return;
    }
    if (ctrl && (key === "v" || key === "V")) {
      if (this.spec.paste && navigator.clipboard?.readText) {
        e.preventDefault();
        navigator.clipboard.readText().then((t) => this.pasteText(t)).catch((err) =>
          this.ctx.reportError(err)
        );
      }
      return;
    }
    if (ctrl && (key === "a" || key === "A") && this.spec.selection === "multiple") {
      e.preventDefault();
      this.selectAll();
      return;
    }
    const f = this.focus ?? { r: 0, c: 0 };
    const cols = this.visibleColumns();
    const pageRows = Math.max(
      1,
      Math.floor(
        ((this.scroller?.clientHeight ?? 400) - this.headerHeight) / (this.rowHeight + 1),
      ) - 1,
    );
    /** @param {number} dr */
    const nextDataRow = (dr) => {
      let r = f.r;
      do r += dr; while (r >= 0 && r < this.display.length && this.display[r].kind === "detail");
      return Math.max(0, Math.min(this.display.length - 1, r));
    };
    switch (key) {
      case "ArrowDown":
        this.moveFocus(nextDataRow(1), f.c);
        break;
      case "ArrowUp":
        this.moveFocus(nextDataRow(-1), f.c);
        break;
      case "ArrowRight":
        this.moveFocus(f.r, Math.min(cols.length - 1, f.c + 1));
        break;
      case "ArrowLeft":
        this.moveFocus(f.r, Math.max(0, f.c - 1));
        break;
      case "PageDown":
        this.moveFocus(Math.min(this.display.length - 1, f.r + pageRows), f.c);
        break;
      case "PageUp":
        this.moveFocus(Math.max(0, f.r - pageRows), f.c);
        break;
      case "Home":
        this.moveFocus(ctrl ? 0 : f.r, ctrl ? f.c : 0);
        break;
      case "End":
        this.moveFocus(ctrl ? this.display.length - 1 : f.r, ctrl ? f.c : cols.length - 1);
        break;
      case "Enter":
      case "F2": {
        const d = this.display[f.r];
        if (d?.kind === "group" && d.node) this.toggleGroup(d.node.path);
        else if (!this.startEdit(f.r, f.c)) return;
        break;
      }
      case " ": {
        const d = this.display[f.r];
        if (d?.kind === "row" && d.row && this.spec.selection !== "none") {
          this.toggleSelect(d.row, e.shiftKey);
        } else return;
        break;
      }
      default:
        return;
    }
    e.preventDefault();
  }

  /**
   * @param {number} r
   * @param {number} c
   */
  moveFocus(r, c) {
    this.setFocus(r, c);
    if (this.focus) this.scrollToRow(this.focus.r);
    this.paintFocus();
  }

  /**
   * Opens an inline editor. Returns false when the cell is not editable.
   * @param {number} r
   * @param {number} c
   */
  startEdit(r, c) {
    const d = this.display[r];
    const col = this.visibleColumns()[c];
    if (!d || d.kind !== "row" || !d.row || !col || !col.editable || !this.tbody) return false;
    this.cancelEdit();
    const td = /** @type {HTMLElement|null} */ (this.tbody.querySelector(
      `tr[data-index="${r}"] td[data-col="${c}"]`,
    ));
    if (!td) return false;
    const row = d.row;
    const current = formatCell(col, row, { locale: this.locale, scope: this.scope() });
    /** @type {HTMLInputElement|HTMLSelectElement} */
    let input;
    if (col.editor === "select" || Array.isArray(col.options)) {
      const sel = /** @type {HTMLSelectElement} */ (el("select"));
      for (const opt of col.options ?? []) {
        const o = typeof opt === "object" && opt !== null
          ? /** @type {any} */ (opt)
          : { value: opt, label: String(opt) };
        const option = /** @type {HTMLOptionElement} */ (el("option", {
          text: String(o.label ?? o.value),
          attrs: { value: String(o.value) },
        }));
        option.selected = String(o.value) === String(current.value ?? "");
        sel.append(option);
      }
      input = sel;
    } else if (col.type === "boolean" || col.editor === "checkbox") {
      return false; // boolean cells edit through their checkbox
    } else {
      const inp = /** @type {HTMLInputElement} */ (el("input"));
      if (col.type === "date" || col.editor === "date") {
        inp.type = "date";
        const v = current.value;
        inp.value = typeof v === "string"
          ? v.slice(0, 10)
          : v instanceof Date
          ? v.toISOString().slice(0, 10)
          : "";
      } else {
        inp.type = "text";
        if (col.numeric) inp.inputMode = "decimal";
        const v = current.value;
        inp.value = v === null || v === undefined
          ? ""
          : col.numeric
          ? String(typeof v === "object" ? /** @type {any} */ (v).toString() : v).replace(".", ",")
          : String(v);
      }
      input = inp;
    }
    clear(td);
    td.classList.add("cv-editing");
    td.append(input);
    this.editing = { td, input, col, row, r, c };
    input.addEventListener("keydown", (ev) => {
      const e = /** @type {KeyboardEvent} */ (ev);
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        if (this.commitEdit()) this.moveFocus(Math.min(this.display.length - 1, r + 1), c);
      } else if (e.key === "Tab") {
        e.preventDefault();
        if (this.commitEdit()) {
          const nc = e.shiftKey ? c - 1 : c + 1;
          this.moveFocus(r, nc);
          if (this.focus) this.startEdit(this.focus.r, this.focus.c);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.cancelEdit();
        this.scroller?.focus();
      }
    });
    input.addEventListener("blur", () => {
      if (this.editing && this.editing.input === input) this.commitEdit();
    });
    input.focus();
    if (input instanceof HTMLInputElement && input.type === "text") input.select();
    return true;
  }

  /** Commits the open editor. Returns false when validation failed (editor stays open). */
  commitEdit() {
    const ed = this.editing;
    if (!ed) return true;
    const raw = ed.input instanceof HTMLSelectElement ? ed.input.value : ed.input.value;
    const parsed = parseEdit(ed.col, raw, this.locale);
    if (!parsed.ok) {
      ed.input.classList.add("cv-invalid");
      ed.input.title = parsed.message ?? this.t("invalidValue");
      this.ctx.events.emit("editInvalid", {
        id: this.spec.id,
        row: ed.row,
        field: ed.col.field,
        input: raw,
        message: parsed.message,
      });
      return false;
    }
    if (ed.col.validate) {
      const ok = evalExpression(ed.col.validate, {
        ...rowScope(ed.row, this.scope()),
        value: parsed.value,
      });
      if (!ok) {
        ed.input.classList.add("cv-invalid");
        ed.input.title = this.t("validationFailed");
        this.ctx.events.emit("editInvalid", {
          id: this.spec.id,
          row: ed.row,
          field: ed.col.field,
          input: raw,
          message: "validate",
        });
        return false;
      }
    }
    this.editing = null;
    this.commitValue(ed.row, ed.col, parsed.value, ed.r, ed.c);
    return true;
  }

  cancelEdit() {
    const ed = this.editing;
    if (!ed) return;
    this.editing = null;
    const cell = formatCell(ed.col, ed.row, { locale: this.locale, scope: this.scope() });
    clear(ed.td);
    ed.td.classList.remove("cv-editing");
    ed.td.textContent = cell.text;
  }

  /**
   * Writes a value into the row (mutating the caller's data), emits "edit" and re-renders.
   * @param {Record<string, unknown>} row
   * @param {Column} col
   * @param {unknown} value
   * @param {number} r
   * @param {number} c
   */
  commitValue(row, col, value, r, c) {
    const oldValue = formatCell(col, row, { locale: this.locale, scope: this.scope() }).value;
    if (oldValue === value) {
      this.window = { start: -1, end: -1 };
      this.renderWindow();
      return;
    }
    setPath(row, col.field, value);
    this.ctx.events.emit("edit", { id: this.spec.id, row, field: col.field, value, oldValue });
    this.focus = { r, c };
    this.refresh();
    this.scroller?.focus();
  }

  /** Copies the selection (or the focused row) as TSV. Returns the text. */
  async copySelection() {
    const rows = this.state.selected.size
      ? this.display.filter((d) => d.kind === "row" && d.row && this.state.selected.has(d.row)).map(
        (d) => /** @type {Record<string, unknown>} */ (d.row),
      )
      : this.focus && this.display[this.focus.r]?.row
      ? [/** @type {Record<string, unknown>} */ (this.display[this.focus.r].row)]
      : [];
    const text = toTsv(this.visibleColumns(), rows, {
      locale: this.locale,
      scope: this.scope(),
      header: this.spec.copyHeader === true,
    });
    // The async clipboard API throws when the document is not focused (e.g. automated runs).
    if (rows.length && navigator.clipboard?.writeText && document.hasFocus()) {
      try {
        await navigator.clipboard.writeText(text);
      } catch (err) {
        this.ctx.reportError(err);
      }
    }
    this.ctx.events.emit("copy", { id: this.spec.id, rows, text });
    return text;
  }

  /**
   * Pastes a TSV/CSV block starting at the focused cell into editable columns.
   * @param {string} text
   * @returns {{ row: Record<string, unknown>, field: string, value: unknown, oldValue: unknown }[]}
   */
  pasteText(text) {
    const matrix = parsePasteText(text);
    const start = this.focus ?? { r: 0, c: 0 };
    const cols = this.visibleColumns();
    /** @type {{ row: Record<string, unknown>, field: string, value: unknown, oldValue: unknown }[]} */
    const changes = [];
    let r = start.r;
    for (const line of matrix) {
      while (r < this.display.length && this.display[r].kind !== "row") r++;
      const d = this.display[r];
      if (!d || !d.row) break;
      line.forEach((cell, i) => {
        const col = cols[start.c + i];
        if (!col || !col.editable || !d.row) return;
        const parsed = parseEdit(col, cell, this.locale);
        if (!parsed.ok) return;
        if (
          col.validate &&
          !evalExpression(col.validate, { ...rowScope(d.row, this.scope()), value: parsed.value })
        ) return;
        const oldValue = formatCell(col, d.row, { locale: this.locale, scope: this.scope() }).value;
        if (oldValue === parsed.value) return;
        setPath(d.row, col.field, parsed.value);
        changes.push({ row: d.row, field: col.field, value: parsed.value, oldValue });
      });
      r++;
    }
    if (changes.length) {
      for (const ch of changes) this.ctx.events.emit("edit", { id: this.spec.id, ...ch });
      this.ctx.events.emit("paste", { id: this.spec.id, changes });
      this.refresh();
    }
    return changes;
  }

  // ---- public helpers ---------------------------------------------------------------------

  /** Rows after filters/search/sort (before paging). */
  getRows() {
    return this.result?.allRows ?? [];
  }

  getState() {
    return {
      sort: [...this.state.sort],
      columnFilters: { ...this.state.columnFilters },
      search: this.state.search,
      page: this.state.page,
      pageSize: this.state.pageSize,
      hidden: [...this.state.hidden],
      widths: { ...this.state.widths },
      collapsed: [...this.state.collapsed],
      allCollapsed: this.state.allCollapsed,
    };
  }

  /**
   * @param {Partial<{ sort: import("../core/data/sort.js").SortSpec[], columnFilters: Record<string, string>, search: string, page: number, pageSize: number, hidden: string[], widths: Record<string, number>, collapsed: string[], allCollapsed: boolean }>} patch
   */
  setState(patch) {
    if (patch.sort) this.state.sort = patch.sort;
    if (patch.columnFilters) this.state.columnFilters = { ...patch.columnFilters };
    if (patch.search !== undefined) this.state.search = patch.search;
    if (patch.page !== undefined) this.state.page = patch.page;
    if (patch.pageSize !== undefined) this.state.pageSize = patch.pageSize;
    if (patch.hidden) this.state.hidden = new Set(patch.hidden);
    if (patch.widths) this.state.widths = { ...patch.widths };
    if (patch.collapsed) this.state.collapsed = new Set(patch.collapsed);
    if (patch.allCollapsed !== undefined) this.state.allCollapsed = patch.allCollapsed;
    this.renderHeader();
    this.refresh();
  }

  resize() {
    this.window = { start: -1, end: -1 };
    this.renderWindow();
    for (const inst of this.detailInstances.values()) inst.resize?.();
  }

  /**
   * Data-only description of the grid for the report engine: every row after the current
   * filters/sort (no paging, groups expanded), subtotal and total rows included.
   * @returns {import("../core/registry.js").TableModel|null}
   */
  exportModel() {
    const result = this.result;
    if (!result) return null;
    const cols = this.visibleColumns();
    const spec = /** @type {any} */ (this.spec);
    const scope = this.scope();
    const aggregates =
      /** @type {any[]} */ (effectiveSpec(spec, this.state, this.columns).aggregates ?? []);
    const env = { locale: this.locale, scope };
    /** @type {import("../core/registry.js").ExportRow[]} */
    const rows = []; // Export covers every filtered row, not only the current page.
    const flat = flattenDisplay({ ...result, rows: result.allRows, paging: undefined }, spec, {
      ...this.state,
      collapsed: new Set(),
      allCollapsed: false,
      expanded: new Set(),
      pageSize: 0,
    });
    /** @returns {import("../core/registry.js").ExportCell[]} */
    const blank = () => cols.map(() => ({ text: "" }));
    /**
     * @param {import("./model.js").GroupNode} node
     * @returns {import("../core/registry.js").ExportCell[]}
     */
    const aggregateCells = (node) =>
      cols.map((/** @returns {import("../core/registry.js").ExportCell} */ col) => {
        const v = footerValue(col, node.aggregates, aggregates);
        return {
          text: v === undefined ? "" : formatFooter(col, v, this.locale),
          value: v,
          align: col.align,
        };
      });
    for (const d of flat.rows) {
      if (d.kind === "group" && d.node) {
        const groupCol = this.columns.find((c) => c.field === d.node?.field);
        const cells = blank();
        const label = `${groupCol?.header ?? d.node.field}: ${d.node.keyText || this.t("blank")}`;
        cells[0] = { text: label };
        rows.push({ kind: "group", level: d.level, cells, label });
      } else if (d.kind === "subtotal" && d.node) {
        const label = `${this.text(spec.subtotalLabel) || this.t("subtotal")} – ${d.node.keyText}`;
        const cells = aggregateCells(d.node);
        if (!cells[0].text) cells[0] = { text: label };
        rows.push({ kind: "subtotal", level: d.level, cells, label });
      } else if (d.kind === "row" && d.row) {
        const row = d.row;
        rows.push({
          kind: "row",
          level: d.level,
          cells: cols.map((col) => {
            const f = formatCell(col, row, env);
            return { text: f.text, value: f.value, align: col.align, classes: f.classes };
          }),
        });
      }
    }
    if (result.totals && spec.showTotals !== false) {
      const totals = result.totals;
      /** @type {import("../core/registry.js").ExportCell[]} */
      const cells = cols.map((col) => {
        const v = footerValue(col, totals, aggregates);
        return {
          text: v === undefined ? "" : formatFooter(col, v, this.locale),
          value: v,
          align: col.align,
        };
      });
      const label = this.text(spec.totalsLabel) || this.t("grandTotal");
      if (!cells[0].text) cells[0] = { text: label };
      rows.push({ kind: "total", level: 0, cells, label });
    }
    return {
      kind: "table",
      title: this.text(spec.title) || undefined,
      subtitle: this.text(spec.subtitle) || undefined,
      columns: cols.map((c) => ({
        key: c.key,
        header: c.header ?? c.field,
        type: c.type,
        align: c.align,
        width: typeof c.width === "number" ? c.width : undefined,
        format: c.format,
      })),
      rows,
    };
  }

  /**
   * @param {string} format "csv" | "tsv" | "json" | "rows"
   * @param {{ all?: boolean, selected?: boolean, separator?: string, raw?: boolean }} [opts]
   * @returns {Promise<Blob|string|Record<string, unknown>[]>}
   */
  async export(format = "csv", opts = {}) {
    await Promise.resolve();
    const rows = opts.selected ? this.getSelected() : opts.all ? this.rows : this.getRows();
    const cols = this.visibleColumns();
    switch (format) {
      case "rows":
        return rows;
      case "json":
        return new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
      case "tsv":
        return toTsv(cols, rows, { locale: this.locale, scope: this.scope(), header: true });
      case "csv": {
        const sep = opts.separator ??
          (typeof this.spec.csvSeparator === "string" ? this.spec.csvSeparator : ";");
        const text = "\ufeff" +
          toCsv(cols, rows, {
            separator: sep,
            locale: this.locale,
            raw: opts.raw,
            scope: this.scope(),
          });
        return new Blob([text], { type: "text/csv;charset=utf-8" });
      }
      default:
        throw new CodlookVizError(
          ErrorCodes.EXPORT_FAILED,
          `Unsupported table export format "${format}"`,
        );
    }
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    if (this.filterTimer) clearTimeout(this.filterTimer);
    this.closeMenu();
    this.destroyDetails();
    super.destroy();
  }
}

/**
 * Sets a dotted path on a row, refusing unsafe keys. Intermediate objects are created.
 * @param {Record<string, unknown>} row
 * @param {string} path
 * @param {unknown} value
 */
export function setPath(row, path, value) {
  const parts = splitPath(path);
  if (!parts.length || parts.some((p) => !isSafeKey(String(p)))) {
    throw new CodlookVizError(ErrorCodes.UNSAFE_KEY, `Unsafe path "${path}"`);
  }
  /** @type {any} */
  let obj = row;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (obj[k] === null || typeof obj[k] !== "object") obj[k] = {};
    obj = obj[k];
  }
  obj[parts[parts.length - 1]] = value;
}
