// "dashboard": a responsive CSS-grid of widgets (any registered component) with a global
// filter bar, cross filtering, pages, templates, drag/resize editing, layout persistence,
// periodic refresh and JSON export. Layout maths live in layout.js, filter logic in
// filters.js; this file is the DOM and event glue.

import { Component } from "../core/component.js";
import { clear, download, el, ensureStyles, observeResize } from "../core/dom.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { clearCaches } from "../core/cache.js";
import { translator } from "../core/i18n.js";
import { mountChild } from "../core/render.js";
import { isPlainObject } from "../core/safe.js";
import {
  activeChips,
  crossFilterPatch,
  defaultFilterValues,
  filterOptions,
  injectedFilters,
  normalizeFilter,
  PRESET_NAMES,
  presetLabel,
  presetRange,
  withInjectedFilters,
} from "./filters.js";
import {
  applyLayout,
  cellDelta,
  cellGeometry,
  columnsForWidth,
  compact,
  findSlot,
  layoutHeight,
  moveWidget,
  placeWidgets,
  resizeWidget,
  resolveTemplate,
  scaleLayout,
  serializeLayout,
} from "./layout.js";
import { MESSAGES } from "./messages.js";

/** @typedef {import("./layout.js").LayoutItem} LayoutItem */
/** @typedef {import("./layout.js").SavedItem} SavedItem */
/** @typedef {import("./filters.js").FilterDef} FilterDef */
/** @typedef {import("../core/registry.js").ComponentInstance} ComponentInstance */

/**
 * @typedef {Object} WidgetState
 * @property {Record<string, unknown>} spec Resolved widget spec (template merged).
 * @property {HTMLElement} el
 * @property {HTMLElement} body
 * @property {ComponentInstance|null} instance
 * @property {Promise<void>} ready
 */

const CSS = `
.cv-dashboard>.cv-body{display:flex;flex-direction:column;gap:10px}
.cv-dash-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.cv-dash-bar.cv-sticky{position:sticky;top:0;z-index:30;background:var(--cv-color-background);padding:6px 0}
.cv-dash-tabs{display:flex;gap:4px;border-bottom:1px solid var(--cv-color-border)}
.cv-dash-tabs button{font:inherit;padding:6px 12px;border:0;border-bottom:2px solid transparent;background:none;color:var(--cv-color-muted);cursor:pointer}
.cv-dash-tabs button[aria-selected="true"]{color:var(--cv-color-primary);border-bottom-color:var(--cv-color-primary);font-weight:600}
.cv-dash-filter{display:flex;flex-direction:column;gap:2px;font-size:.85em}
.cv-dash-filter>span{color:var(--cv-color-muted)}
.cv-dash-filter input,.cv-dash-filter select,.cv-dash-filter button.cv-dash-multi{font:inherit;font-size:.95em;padding:4px 8px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-surface);color:inherit;min-width:120px;box-sizing:border-box}
.cv-dash-range{display:flex;gap:4px;align-items:center}
.cv-dash-range input{min-width:0;width:132px}
.cv-dash-multi{position:relative;text-align:left;cursor:pointer}
.cv-dash-multi-panel{position:absolute;z-index:40;top:calc(100% + 4px);left:0;min-width:180px;max-height:260px;overflow:auto;background:var(--cv-color-surface);border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-md);box-shadow:0 8px 24px rgba(0,0,0,.15);padding:6px 10px;display:flex;flex-direction:column;gap:4px}
.cv-dash-multi-panel label{display:flex;gap:6px;align-items:center;cursor:pointer;white-space:nowrap}
.cv-dash-actions{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap}
.cv-dash-actions button,.cv-dash-chips button{font:inherit;font-size:.9em;padding:4px 10px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-surface);color:inherit;cursor:pointer}
.cv-dash-actions button[aria-pressed="true"]{border-color:var(--cv-color-primary);color:var(--cv-color-primary)}
.cv-dash-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:.85em}
.cv-dash-chips .cv-chip{display:inline-flex;gap:6px;align-items:center;padding:2px 4px 2px 10px;border-radius:999px;background:color-mix(in srgb,var(--cv-color-primary) 12%,transparent);color:var(--cv-color-primary)}
.cv-dash-chips .cv-chip button{border:0;background:none;padding:0 4px;color:inherit;font-size:1.1em;line-height:1}
.cv-dash-grid{display:grid;grid-template-columns:repeat(var(--cv-dash-cols,12),minmax(0,1fr));grid-auto-rows:var(--cv-dash-row,72px);gap:var(--cv-dash-gap,12px);position:relative;min-height:var(--cv-dash-row,72px)}
.cv-dash-grid.cv-editing{background-image:linear-gradient(to right,var(--cv-color-border) 1px,transparent 1px),linear-gradient(to bottom,var(--cv-color-border) 1px,transparent 1px);background-size:calc((100% + var(--cv-dash-gap,12px)) / var(--cv-dash-cols,12)) calc(var(--cv-dash-row,72px) + var(--cv-dash-gap,12px))}
.cv-widget{display:flex;flex-direction:column;min-width:0;min-height:0;position:relative;background:var(--cv-color-surface);border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-md);overflow:hidden;transition:transform .12s ease}
.cv-widget.cv-plain{background:transparent;border:0}
.cv-widget-head{display:flex;align-items:center;gap:6px;padding:8px 10px 0;min-height:18px}
.cv-widget-head .cv-widget-title{font-weight:600;font-size:.95em;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cv-widget-head .cv-widget-sub{color:var(--cv-color-muted);font-size:.8em}
.cv-widget-handle{cursor:grab;color:var(--cv-color-muted);user-select:none;padding:0 4px;font-size:1.1em;touch-action:none}
.cv-widget-handle:active{cursor:grabbing}
.cv-widget-menu{position:relative}
.cv-widget-menu>button,.cv-widget-head>button{border:0;background:none;color:var(--cv-color-muted);cursor:pointer;font:inherit;font-size:1em;padding:0 4px;line-height:1}
.cv-widget-menu>button:hover,.cv-widget-head>button:hover{color:var(--cv-color-text)}
.cv-widget-menu-panel{position:absolute;right:0;top:100%;z-index:35;background:var(--cv-color-surface);border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-md);box-shadow:0 8px 24px rgba(0,0,0,.15);display:flex;flex-direction:column;min-width:150px;padding:4px 0}
.cv-widget-menu-panel button{font:inherit;text-align:left;border:0;background:none;color:inherit;padding:6px 12px;cursor:pointer}
.cv-widget-menu-panel button:hover{background:color-mix(in srgb,var(--cv-color-primary) 10%,transparent)}
.cv-widget-body{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 10px 10px}
.cv-widget-body>.cv-component{flex:1;min-height:0;display:flex;flex-direction:column}
.cv-widget-body.cv-component>.cv-body,.cv-widget-body>.cv-component>.cv-body{flex:1;min-height:0;display:flex;flex-direction:column}
.cv-widget-body .cv-chart-canvas{height:100%!important;min-height:80px;flex:1}
.cv-widget-body .cv-map .cv-map-wrap{flex:1;min-height:0;display:flex}
.cv-widget-body .cv-map .cv-map-canvas{height:100%!important;flex:1;min-height:120px}
.cv-widget-body .cv-grid-scroll{max-height:none!important;height:auto!important;flex:1 1 auto;min-height:0}
.cv-widget-body .cv-stat .cv-body{justify-content:center}
.cv-widget-body.cv-component>.cv-title,.cv-widget-body.cv-component>.cv-subtitle,.cv-widget-body>.cv-component>.cv-title{display:none}
.cv-widget.cv-dragging{z-index:20;opacity:.85;box-shadow:0 12px 32px rgba(0,0,0,.25);transition:none}
.cv-widget.cv-resizing{z-index:20;transition:none}
.cv-dash-ghost{border:2px dashed var(--cv-color-primary);border-radius:var(--cv-radius-md);background:color-mix(in srgb,var(--cv-color-primary) 8%,transparent);pointer-events:none}
.cv-widget-resize{position:absolute;right:2px;bottom:2px;width:14px;height:14px;cursor:nwse-resize;touch-action:none;border-right:2px solid var(--cv-color-muted);border-bottom:2px solid var(--cv-color-muted);opacity:.7}
.cv-widget.cv-max{position:fixed;inset:12px;z-index:1000;box-shadow:0 20px 60px rgba(0,0,0,.35)}
.cv-dashboard:fullscreen{background:var(--cv-color-background);padding:12px;overflow:auto}
.cv-dash-empty{color:var(--cv-color-muted);padding:24px;text-align:center;border:1px dashed var(--cv-color-border);border-radius:var(--cv-radius-md);grid-column:1 / -1}
@media print{.cv-dash-actions,.cv-widget-handle,.cv-widget-resize,.cv-widget-menu{display:none!important}.cv-dash-grid{display:block}.cv-widget{break-inside:avoid;margin-bottom:12px}}
`;

export class DashboardComponent extends Component {
  static type = "dashboard";

  /** Translator for the module's UI strings in the render locale. */
  get t() {
    return translator(MESSAGES, this.ctx.locale);
  }

  /**
   * @param {import("../core/context.js").RenderContext} ctx
   * @param {Record<string, unknown>} spec
   */
  constructor(ctx, spec) {
    super(ctx, spec);
    /** @type {Map<string, WidgetState>} */
    this.widgets = new Map();
    /** @type {LayoutItem[]} Layout for the base column count. */
    this.baseLayout = [];
    /** @type {LayoutItem[]} Layout currently displayed (scaled when responsive). */
    this.layout = [];
    this.columns = this.baseColumns;
    /** Column count the current width asks for; edit mode always shows the base grid instead. */
    this.responsiveColumns = this.baseColumns;
    this.editable = spec.editable === true;
    /** @type {string|null} */
    this.pageId = null;
    /** @type {HTMLElement|null} */
    this.grid = null;
    /** @type {HTMLElement|null} */
    this.bar = null;
    /** @type {HTMLElement|null} */
    this.chips = null;
    /** @type {HTMLElement|null} */
    this.tabs = null;
    /** @type {(() => void)[]} */
    this.cleanup = [];
    /** @type {ReturnType<typeof setInterval>|null} */
    this.refreshTimer = null;
    /** @type {Record<string, import("./filters.js").FilterOption[]>} */
    this.optionCache = {};
    /** @type {Map<string, SavedItem[]>} Saved layouts per page (from storage or edits). */
    this.savedLayouts = new Map();
    this.gridWidth = 0;
    // Filter defaults must exist before any widget resolves data.
    const defaults = defaultFilterValues(this.filterDefs);
    for (const [k, v] of Object.entries(defaults)) if (!(k in ctx.filters)) ctx.filters[k] = v;
  }

  get baseColumns() {
    return typeof this.spec.columns === "number" ? this.spec.columns : 12;
  }

  /** @returns {FilterDef[]} */
  get filterDefs() {
    return Array.isArray(this.spec.filters) ? /** @type {FilterDef[]} */ (this.spec.filters) : [];
  }

  /** @returns {{ id: string, title: string, widgets: Record<string, unknown>[] }[]} */
  get pages() {
    if (Array.isArray(this.spec.pages) && this.spec.pages.length) {
      return this.spec.pages.map((p) => ({
        id: String(p.id),
        title: typeof p.title === "string" ? p.title : String(p.id),
        widgets: Array.isArray(p.widgets) ? p.widgets : [],
      }));
    }
    return [{
      id: "default",
      title: "",
      widgets: Array.isArray(this.spec.widgets) ? this.spec.widgets : [],
    }];
  }

  get currentPage() {
    return this.pages.find((p) => p.id === this.pageId) ?? this.pages[0];
  }

  /** The dashboard's own pipeline is irrelevant: `filters` here are filter definitions. */
  pipelineSpec() {
    const { filters: _f, ...rest } = this.spec;
    return rest;
  }

  /** @param {HTMLElement} target */
  mount(target) {
    ensureStyles("cv-dashboard", CSS);
    this.pageId = typeof this.spec.page === "string" ? this.spec.page : this.pages[0].id;
    this.loadStorage();
    super.mount(target);
    const offClick = this.ctx.events.on("click", (payload) => this.onCrossFilter(payload));
    const offFilters = this.ctx.events.on("filters", () => this.renderChips());
    const onDoc = (/** @type {Event} */ e) => this.closeMenus(/** @type {Node} */ (e.target));
    document.addEventListener("pointerdown", onDoc);
    this.cleanup.push(
      offClick,
      offFilters,
      () => document.removeEventListener("pointerdown", onDoc),
    );
    const refresh = typeof this.spec.refresh === "number" ? this.spec.refresh : 0;
    if (refresh > 0) this.refreshTimer = setInterval(() => this.refreshAll(), refresh);
  }

  /** @param {import("../core/data/pipeline.js").PipelineResult} _result */
  renderContent(_result) {
    if (!this.body) return;
    this.body.classList.add("cv-dash");
    this.renderTabs();
    this.renderBar();
    this.chips = el("div", { class: "cv-dash-chips" });
    this.body.append(this.chips);
    this.renderChips();
    this.grid = el("div", { class: "cv-dash-grid", attrs: { role: "list" } });
    this.body.append(this.grid);
    const gap = typeof this.spec.gap === "number" ? this.spec.gap : 12;
    const rowH = typeof this.spec.rowHeight === "number" ? this.spec.rowHeight : 72;
    this.grid.style.setProperty("--cv-dash-gap", `${gap}px`);
    this.grid.style.setProperty("--cv-dash-row", `${rowH}px`);
    this.cleanup.push(observeResize(this.grid, () => this.onGridResize()));
    this.mountPage();
  }

  /* ----------------------------------- pages ----------------------------------- */

  renderTabs() {
    if (!this.body || this.pages.length < 2) return;
    this.tabs = el("div", { class: "cv-dash-tabs", attrs: { role: "tablist" } });
    for (const page of this.pages) {
      const b = el("button", {
        text: page.title,
        attrs: { role: "tab", type: "button", "aria-selected": String(page.id === this.pageId) },
      });
      b.addEventListener("click", () => this.setPage(page.id));
      this.tabs.append(b);
    }
    this.body.append(this.tabs);
  }

  /** @param {string} id */
  setPage(id) {
    if (!this.pages.some((p) => p.id === id) || id === this.pageId) return;
    this.rememberLayout();
    this.pageId = id;
    this.tabs?.querySelectorAll("button").forEach((b, i) =>
      b.setAttribute("aria-selected", String(this.pages[i]?.id === id))
    );
    this.mountPage();
    this.ctx.events.emit("page", { id: this.spec.id, page: id });
  }

  /** Builds layout + DOM for the current page. */
  mountPage() {
    if (!this.grid) return;
    this.unmountWidgets();
    const page = this.currentPage;
    const specs = page.widgets.map((w) => this.resolveWidget(w));
    this.baseLayout = applyLayout(
      placeWidgets(specs, this.baseColumns),
      this.savedLayouts.get(page.id),
      this.baseColumns,
    );
    if (this.spec.compact !== false) this.baseLayout = compact(this.baseLayout);
    // Layout order differs from spec order after placement; ids are derived the same way.
    specs.forEach((spec, i) =>
      this.createWidget(spec, typeof spec.id === "string" && spec.id ? spec.id : `w${i}`)
    );
    this.responsiveColumns = columnsForWidth(
      this.gridWidth || this.grid.clientWidth,
      this.baseColumns,
      /** @type {any} */ (this.spec.breakpoints),
    );
    this.columns = this.editable ? this.baseColumns : this.responsiveColumns;
    this.applyColumns();
  }

  /**
   * @param {Record<string, unknown>} raw
   * @returns {Record<string, unknown>}
   */
  resolveWidget(raw) {
    const spec = resolveTemplate(raw, /** @type {any} */ (this.spec.templates));
    if (!isPlainObject(spec.component)) {
      throw new CodlookVizError(
        ErrorCodes.SCHEMA_INVALID,
        `Widget "${String(spec.id ?? "?")}" has no component`,
        {
          path: "$.widgets",
        },
      );
    }
    return spec;
  }

  unmountWidgets() {
    for (const w of this.widgets.values()) {
      w.instance?.destroy();
      if (w.instance) this.ctx.children.delete(w.instance);
      w.el.remove();
    }
    this.widgets.clear();
    if (this.grid) clear(this.grid);
  }

  /* ---------------------------------- widgets ---------------------------------- */

  /**
   * Component spec handed to a widget: dashboard filters injected, parent rows inherited.
   * @param {Record<string, unknown>} widget
   */
  componentSpec(widget) {
    let spec =
      /** @type {Record<string, unknown>} */ ({ ...(/** @type {any} */ (widget.component)) });
    if (widget.applyFilters !== false) {
      spec = withInjectedFilters(spec, injectedFilters(this.filterDefs));
    }
    if (this.spec.inheritData !== false && !spec.data && !spec.datasource && this.rows.length) {
      spec = { ...spec, data: this.rows };
    }
    return spec;
  }

  /**
   * @param {Record<string, unknown>} widget
   * @param {string} id
   */
  createWidget(widget, id) {
    if (!this.grid) return;
    const card = el("div", {
      class: `cv-widget${widget.card === false ? " cv-plain" : ""}`,
      attrs: { role: "listitem", "data-widget": id },
    });
    const head = el("div", { class: "cv-widget-head" });
    const handle = el("span", {
      class: "cv-widget-handle",
      text: "⠿",
      attrs: { title: this.t("move"), "aria-hidden": "true" },
    });
    handle.hidden = !this.editable || widget.static === true;
    handle.addEventListener("pointerdown", (e) => this.startDrag(e, id));
    head.append(handle);
    const title = this.text(widget.title ?? /** @type {any} */ (widget.component).title);
    head.append(el("span", { class: "cv-widget-title", text: title }));
    const sub = this.text(widget.subtitle);
    if (sub) head.append(el("span", { class: "cv-widget-sub", text: sub }));
    if (widget.menu !== false) head.append(this.buildMenu(id));
    card.append(head);
    const body = el("div", { class: "cv-widget-body" });
    card.append(body);
    const resize = el("div", { class: "cv-widget-resize", attrs: { title: this.t("resize") } });
    resize.hidden = !this.editable || widget.static === true;
    resize.addEventListener("pointerdown", (e) => this.startResize(e, id));
    card.append(resize);
    this.grid.append(card);
    /** @type {WidgetState} */
    const state = { spec: widget, el: card, body, instance: null, ready: Promise.resolve() };
    state.ready = mountChild(this.ctx, this.componentSpec(widget), body, this).then((instance) => {
      state.instance = instance;
    });
    this.widgets.set(id, state);
  }

  /** @param {string} id */
  buildMenu(id) {
    const wrap = el("div", { class: "cv-widget-menu" });
    const btn = el("button", {
      text: "⋯",
      attrs: { type: "button", "aria-label": this.t("widgetMenu"), "aria-haspopup": "true" },
    });
    wrap.append(btn);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = wrap.querySelector(".cv-widget-menu-panel");
      this.closeMenus();
      if (open) return;
      const panel = el("div", { class: "cv-widget-menu-panel", attrs: { role: "menu" } });
      /** @param {string} label @param {() => void} fn */
      const item = (label, fn) => {
        const b = el("button", { text: label, attrs: { type: "button", role: "menuitem" } });
        b.addEventListener("click", () => {
          this.closeMenus();
          fn();
        });
        panel.append(b);
      };
      item(this.t("refresh"), () => this.refreshWidget(id));
      item(this.t("fullscreen"), () => this.toggleMaximize(id));
      const inst = this.widgets.get(id)?.instance;
      if (inst?.export) {
        item(this.t("downloadPng"), () => this.exportWidget(id, "png"));
        item(this.t("downloadCsv"), () => this.exportWidget(id, "csv"));
      }
      if (this.editable && this.widgets.get(id)?.spec.static !== true) {
        item(this.t("remove"), () => this.removeWidget(id));
      }
      wrap.append(panel);
    });
    return wrap;
  }

  /** @param {Node} [except] */
  closeMenus(except) {
    this.el?.querySelectorAll(".cv-widget-menu-panel,.cv-dash-multi-panel").forEach((p) => {
      if (except && p.parentElement?.contains(except)) return;
      p.remove();
    });
  }

  /**
   * @param {string} id
   * @param {string} format
   */
  async exportWidget(id, format) {
    const w = this.widgets.get(id);
    if (!w?.instance?.export) return;
    try {
      const out = await w.instance.export(format);
      const name = `${id}.${format}`;
      if (out instanceof Blob) download(out, name);
      else if (typeof out === "string") {
        download(out, name, format === "png" ? "image/png" : "text/plain");
      } else download(JSON.stringify(out), `${id}.json`, "application/json");
    } catch (err) {
      this.ctx.reportError(err, `#${id}`);
    }
  }

  /** @param {string} id */
  toggleMaximize(id) {
    const w = this.widgets.get(id);
    if (!w) return;
    const on = w.el.classList.toggle("cv-max");
    if (on) {
      const esc = (/** @type {KeyboardEvent} */ e) => {
        if (e.key === "Escape") this.toggleMaximize(id);
      };
      document.addEventListener("keydown", esc, { once: true });
    }
    w.instance?.resize?.();
  }

  /**
   * Refetches one widget (datasource) or re-runs its pipeline.
   * @param {string} id
   */
  refreshWidget(id) {
    const w = this.widgets.get(id);
    const inst = /** @type {any} */ (w?.instance);
    if (!inst) return;
    if (
      w?.spec.component && /** @type {any} */ (w.spec.component).datasource &&
      typeof inst.refetch === "function"
    ) inst.refetch();
    else inst.update?.(this.componentSpec(/** @type {Record<string, unknown>} */ (w?.spec)));
  }

  /** Clears caches and refetches every widget with a datasource. */
  refreshAll() {
    this.ctx.sourceCache.clear();
    clearCaches();
    for (const id of this.widgets.keys()) this.refreshWidget(id);
    this.ctx.events.emit("refresh", { id: this.spec.id });
  }

  /**
   * Adds a widget to the current page at the first free slot (or its x/y) and returns its id.
   * @param {Record<string, unknown>} widget
   */
  addWidget(widget) {
    const spec = this.resolveWidget(widget);
    const id = typeof spec.id === "string" && spec.id ? spec.id : `w${Date.now().toString(36)}`;
    if (this.widgets.has(id)) {
      throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Widget id "${id}" already exists`);
    }
    const item = placeWidgets([{ ...spec, id }], this.baseColumns)[0];
    const placed = typeof spec.x === "number" && typeof spec.y === "number"
      ? item
      : findSlot(this.baseLayout, item, this.baseColumns);
    this.baseLayout = this.spec.compact !== false
      ? compact([...this.baseLayout, placed])
      : [...this.baseLayout, placed];
    this.currentPage.widgets.push({ ...spec, id });
    this.createWidget({ ...spec, id }, id);
    this.applyColumns();
    this.commitLayout("add");
    return id;
  }

  /** @param {string} id */
  removeWidget(id) {
    const w = this.widgets.get(id);
    if (!w) return;
    w.instance?.destroy();
    if (w.instance) this.ctx.children.delete(w.instance);
    w.el.remove();
    this.widgets.delete(id);
    this.baseLayout = this.baseLayout.filter((it) => it.id !== id);
    if (this.spec.compact !== false) this.baseLayout = compact(this.baseLayout);
    const page = this.currentPage;
    page.widgets = page.widgets.filter((p, i) =>
      (typeof p.id === "string" ? p.id : `w${i}`) !== id
    );
    this.applyColumns();
    this.commitLayout("remove");
    if (!this.widgets.size) this.renderEmpty();
  }

  renderEmpty() {
    if (!this.grid || this.grid.querySelector(".cv-dash-empty")) return;
    this.grid.append(
      el("div", {
        class: "cv-dash-empty",
        text: this.text(this.spec.emptyText) || this.t("empty"),
      }),
    );
  }

  /* ----------------------------------- layout ---------------------------------- */

  onGridResize() {
    if (!this.grid) return;
    const width = this.grid.clientWidth;
    if (!width || width === this.gridWidth) return;
    this.gridWidth = width;
    const cols = columnsForWidth(
      width,
      this.baseColumns,
      /** @type {any} */ (this.spec.breakpoints),
    );
    this.responsiveColumns = cols;
    const next = this.editable ? this.baseColumns : cols;
    if (next !== this.columns) {
      this.columns = next;
      this.applyColumns();
    }
  }

  /** Recomputes the displayed layout for the current column count and positions the DOM. */
  applyColumns() {
    if (!this.grid) return;
    this.layout = scaleLayout(this.baseLayout, this.baseColumns, this.columns);
    this.grid.style.setProperty("--cv-dash-cols", String(this.columns));
    this.grid.classList.toggle("cv-editing", this.editable && this.columns === this.baseColumns);
    this.positionAll();
    if (!this.widgets.size) this.renderEmpty();
    else this.grid.querySelector(".cv-dash-empty")?.remove();
  }

  positionAll() {
    for (const item of this.layout) {
      const w = this.widgets.get(item.id);
      if (!w) continue;
      w.el.style.gridColumn = `${item.x + 1} / span ${item.w}`;
      w.el.style.gridRow = `${item.y + 1} / span ${item.h}`;
      const editable = this.editable && this.columns === this.baseColumns && w.spec.static !== true;
      const handle = w.el.querySelector(".cv-widget-handle");
      const resize = w.el.querySelector(".cv-widget-resize");
      if (handle) /** @type {HTMLElement} */ (handle).hidden = !editable;
      if (resize) /** @type {HTMLElement} */ (resize).hidden = !editable;
    }
  }

  /** @returns {SavedItem[]} */
  getLayout() {
    return serializeLayout(this.baseLayout);
  }

  /**
   * Replaces the current page's layout.
   * @param {SavedItem[]} saved
   */
  setLayout(saved) {
    this.baseLayout = applyLayout(this.baseLayout, saved, this.baseColumns);
    if (this.spec.compact !== false) this.baseLayout = compact(this.baseLayout);
    this.applyColumns();
    this.commitLayout("set");
  }

  /** @param {boolean} on */ setEditable(on) {
    this.editable = on;
    // Editing happens on the base grid so saved positions stay exact; narrow screens get smaller cells.
    this.columns = on ? this.baseColumns : this.responsiveColumns;
    this.applyColumns();
    this.bar?.querySelector("[data-action=edit]")?.setAttribute("aria-pressed", String(on));
    this.ctx.events.emit("edit", { id: this.spec.id, editable: on });
  }

  /**
   * Records a layout change: remembers it per page, persists when storage is configured and
   * emits "layout".
   * @param {string} reason
   */
  commitLayout(reason) {
    this.rememberLayout();
    const auto = isPlainObject(this.spec.storage) && this.spec.storage.autosave !== false;
    if (auto) this.saveLayout();
    this.ctx.events.emit("layout", {
      id: this.spec.id,
      page: this.currentPage.id,
      layout: this.getLayout(),
      reason,
    });
  }

  rememberLayout() {
    if (this.baseLayout.length) {
      this.savedLayouts.set(this.currentPage.id, serializeLayout(this.baseLayout));
    }
  }

  /** @returns {Storage|null} */
  storageArea() {
    const s = isPlainObject(this.spec.storage) ? this.spec.storage : null;
    if (!s || typeof s.key !== "string" || s.mode === "none") return null;
    try {
      return s.mode === "session" ? globalThis.sessionStorage : globalThis.localStorage;
    } catch {
      return null;
    }
  }

  loadStorage() {
    const area = this.storageArea();
    const key = /** @type {any} */ (this.spec.storage)?.key;
    if (!area || typeof key !== "string") return;
    try {
      const raw = area.getItem(`codlook-viz:dashboard:${key}`);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed) && isPlainObject(parsed.pages)) {
        for (const [pid, layout] of Object.entries(parsed.pages)) {
          if (Array.isArray(layout)) this.savedLayouts.set(pid, layout);
        }
      }
    } catch (err) {
      this.ctx.reportError(
        new CodlookVizError(
          ErrorCodes.COMPONENT_FAILED,
          `Saved layout could not be read: ${String(err)}`,
        ),
      );
    }
  }

  /** Persists every page's layout. Returns false when storage is not configured. */
  saveLayout() {
    const area = this.storageArea();
    const key = /** @type {any} */ (this.spec.storage)?.key;
    if (!area || typeof key !== "string") return false;
    this.rememberLayout();
    area.setItem(
      `codlook-viz:dashboard:${key}`,
      JSON.stringify({
        pages: Object.fromEntries(this.savedLayouts),
        savedAt: new Date().toISOString(),
      }),
    );
    return true;
  }

  /** Drops saved layouts and returns to the spec's positions. */
  resetLayout() {
    const area = this.storageArea();
    const key = /** @type {any} */ (this.spec.storage)?.key;
    if (area && typeof key === "string") area.removeItem(`codlook-viz:dashboard:${key}`);
    this.savedLayouts.clear();
    this.mountPage();
    this.ctx.events.emit("layout", {
      id: this.spec.id,
      page: this.currentPage.id,
      layout: this.getLayout(),
      reason: "reset",
    });
  }

  /** Current geometry of the grid in pixels. */
  geometry() {
    const gap = typeof this.spec.gap === "number" ? this.spec.gap : 12;
    const rowH = typeof this.spec.rowHeight === "number" ? this.spec.rowHeight : 72;
    return cellGeometry(this.grid?.clientWidth ?? 0, this.columns, gap, rowH);
  }

  /**
   * @param {PointerEvent} e
   * @param {string} id
   */
  startDrag(e, id) {
    if (!this.editable || this.columns !== this.baseColumns || e.button !== 0) return;
    const w = this.widgets.get(id);
    const item = this.baseLayout.find((it) => it.id === id);
    if (!w || !item || item.static) return;
    e.preventDefault();
    const handle = /** @type {HTMLElement} */ (e.currentTarget);
    capturePointer(handle, e.pointerId);
    const geo = this.geometry();
    const startX = e.clientX;
    const startY = e.clientY;
    const ghost = el("div", { class: "cv-dash-ghost" });
    let working = this.baseLayout;
    let last = { x: item.x, y: item.y };
    const place = (/** @type {LayoutItem} */ it) => {
      ghost.style.gridColumn = `${it.x + 1} / span ${it.w}`;
      ghost.style.gridRow = `${it.y + 1} / span ${it.h}`;
    };
    w.el.classList.add("cv-dragging");
    this.grid?.append(ghost);
    place(item);
    const move = (/** @type {PointerEvent} */ ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      w.el.style.transform = `translate(${dx}px, ${dy}px)`;
      const d = cellDelta(dx, dy, geo);
      const target = { x: item.x + d.cols, y: Math.max(0, item.y + d.rows) };
      if (target.x === last.x && target.y === last.y) return;
      last = target;
      working = moveWidget(
        this.baseLayout,
        id,
        target.x,
        target.y,
        this.baseColumns,
        this.spec.compact !== false,
      );
      const moved = working.find((it) => it.id === id);
      if (moved) place(moved);
      this.previewLayout(working, id);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      w.el.classList.remove("cv-dragging");
      w.el.style.transform = "";
      ghost.remove();
      const changed = working !== this.baseLayout;
      this.baseLayout = working;
      this.applyColumns();
      if (changed) this.commitLayout("move");
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  /**
   * @param {PointerEvent} e
   * @param {string} id
   */
  startResize(e, id) {
    if (!this.editable || this.columns !== this.baseColumns || e.button !== 0) return;
    const w = this.widgets.get(id);
    const item = this.baseLayout.find((it) => it.id === id);
    if (!w || !item || item.static) return;
    e.preventDefault();
    const handle = /** @type {HTMLElement} */ (e.currentTarget);
    capturePointer(handle, e.pointerId);
    const geo = this.geometry();
    const startX = e.clientX;
    const startY = e.clientY;
    let working = this.baseLayout;
    let last = { w: item.w, h: item.h };
    w.el.classList.add("cv-resizing");
    const move = (/** @type {PointerEvent} */ ev) => {
      const d = cellDelta(ev.clientX - startX, ev.clientY - startY, geo);
      const target = { w: Math.max(1, item.w + d.cols), h: Math.max(1, item.h + d.rows) };
      if (target.w === last.w && target.h === last.h) return;
      last = target;
      working = resizeWidget(
        this.baseLayout,
        id,
        target.w,
        target.h,
        this.baseColumns,
        this.spec.compact !== false,
      );
      this.previewLayout(working, id);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      w.el.classList.remove("cv-resizing");
      const changed = working !== this.baseLayout;
      this.baseLayout = working;
      this.applyColumns();
      if (changed) this.commitLayout("resize");
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  /**
   * Shows a candidate layout while dragging without committing it.
   * @param {LayoutItem[]} items
   * @param {string} activeId
   */
  previewLayout(items, activeId) {
    for (const it of items) {
      const w = this.widgets.get(it.id);
      if (!w) continue;
      w.el.style.gridColumn = `${it.x + 1} / span ${it.w}`;
      w.el.style.gridRow = `${it.y + 1} / span ${it.h}`;
      if (it.id === activeId) w.el.style.zIndex = "20";
    }
  }

  /* -------------------------------- filter bar --------------------------------- */

  renderBar() {
    if (!this.body) return;
    const barSpec = isPlainObject(this.spec.filterBar) ? this.spec.filterBar : {};
    const toolbar = this.spec.toolbar === false
      ? null
      : isPlainObject(this.spec.toolbar)
      ? this.spec.toolbar
      : {};
    if (barSpec.position === "none" && !toolbar) return;
    this.bar = el("div", { class: `cv-dash-bar${barSpec.sticky ? " cv-sticky" : ""}` });
    if (barSpec.position !== "none") {
      for (const def of this.filterDefs) this.bar.append(this.buildFilter(normalizeFilter(def)));
    }
    if (toolbar) this.bar.append(this.buildActions(toolbar));
    this.body.append(this.bar);
  }

  /** @param {Record<string, unknown>} toolbar */
  buildActions(toolbar) {
    const actions = el("div", { class: "cv-dash-actions" });
    /** @param {string} key @param {string} label @param {() => void} fn @param {Record<string, string>} [attrs] */
    const add = (key, label, fn, attrs = {}) => {
      if (toolbar[key] === false) return;
      const b = el("button", {
        text: label,
        attrs: { type: "button", "data-action": key, ...attrs },
      });
      b.addEventListener("click", fn);
      actions.append(b);
    };
    add("refresh", this.t("refresh"), () => this.refreshAll(), { title: this.t("refreshAll") });
    const editLabel = () => this.editable ? this.t("editDone") : this.t("edit");
    add("edit", editLabel(), () => {
      this.setEditable(!this.editable);
      const b = actions.querySelector("[data-action=edit]");
      if (b) b.textContent = editLabel();
    }, { "aria-pressed": String(this.editable) });
    if (isPlainObject(this.spec.storage)) {
      add("save", this.t("save"), () => {
        this.saveLayout();
        this.ctx.events.emit("layout", {
          id: this.spec.id,
          page: this.currentPage.id,
          layout: this.getLayout(),
          reason: "save",
        });
      });
      add("reset", this.t("reset"), () => this.resetLayout());
    }
    add(
      "export",
      "JSON",
      () =>
        this.export("json").then((s) =>
          download(String(s), `${String(this.spec.id ?? "dashboard")}.json`, "application/json")
        ),
    );
    add("fullscreen", "⛶", () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else this.el?.requestFullscreen?.();
    }, { title: this.t("fullscreen"), "aria-label": this.t("fullscreen") });
    return actions;
  }

  /** @param {ReturnType<typeof normalizeFilter>} def */
  buildFilter(def) {
    const wrap = el("label", { class: "cv-dash-filter" });
    wrap.append(el("span", { text: def.label }));
    if (typeof def.width === "number") wrap.style.width = `${def.width}px`;
    else if (typeof def.width === "string") wrap.style.width = def.width;
    const values = this.ctx.filters;
    const set = (/** @type {Record<string, unknown>} */ patch) => this.ctx.setFilters(patch);
    switch (def.type) {
      case "text":
      case "number": {
        const input = /** @type {HTMLInputElement} */ (el("input", {
          attrs: {
            type: def.type === "number" ? "number" : "search",
            placeholder: def.placeholder ?? "",
          },
        }));
        const v = values[def.field];
        input.value = v === null || v === undefined ? "" : String(v);
        let timer = 0;
        input.addEventListener("input", () => {
          clearTimeout(timer);
          timer = setTimeout(
            () =>
              set({
                [def.field]: input.value === ""
                  ? null
                  : def.type === "number"
                  ? Number(input.value)
                  : input.value,
              }),
            250,
          );
        });
        wrap.append(input);
        break;
      }
      case "date": {
        const input = /** @type {HTMLInputElement} */ (el("input", { attrs: { type: "date" } }));
        input.value = typeof values[def.field] === "string"
          ? /** @type {string} */ (values[def.field])
          : "";
        input.addEventListener("change", () => set({ [def.field]: input.value || null }));
        wrap.append(input);
        break;
      }
      case "daterange": {
        const row = el("div", { class: "cv-dash-range" });
        const from = /** @type {HTMLInputElement} */ (el("input", {
          attrs: { type: "date", "aria-label": this.t("rangeStart", { label: def.label }) },
        }));
        const to = /** @type {HTMLInputElement} */ (el("input", {
          attrs: { type: "date", "aria-label": this.t("rangeEnd", { label: def.label }) },
        }));
        from.value = typeof values[def.fromKey] === "string"
          ? /** @type {string} */ (values[def.fromKey])
          : "";
        to.value = typeof values[def.toKey] === "string"
          ? /** @type {string} */ (values[def.toKey])
          : "";
        from.addEventListener("change", () => set({ [def.fromKey]: from.value || null }));
        to.addEventListener("change", () => set({ [def.toKey]: to.value || null }));
        row.append(from, el("span", { text: "–" }), to);
        if (def.presets !== false) {
          const names = Array.isArray(def.presets) ? def.presets : PRESET_NAMES;
          const sel = /** @type {HTMLSelectElement} */ (el("select", {
            attrs: { "aria-label": this.t("rangePresets", { label: def.label }) },
          }));
          sel.append(el("option", { text: this.t("range"), attrs: { value: "" } }));
          for (const n of names) {
            sel.append(
              el("option", { text: presetLabel(n, this.ctx.locale), attrs: { value: n } }),
            );
          }
          sel.addEventListener("change", () => {
            const r = presetRange(sel.value);
            if (!r) return;
            from.value = r.from;
            to.value = r.to;
            set({ [def.fromKey]: r.from, [def.toKey]: r.to });
            sel.value = "";
          });
          row.append(sel);
        }
        wrap.append(row);
        break;
      }
      case "multiselect": {
        const btn = el("button", {
          class: "cv-dash-multi",
          attrs: { type: "button", "aria-haspopup": "listbox" },
        });
        const label = () => {
          const v = Array.isArray(values[def.field])
            ? /** @type {unknown[]} */ (values[def.field])
            : [];
          btn.textContent = v.length
            ? this.t("selected", { n: v.length })
            : def.placeholder ?? this.t("all");
        };
        label();
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const open = btn.querySelector(".cv-dash-multi-panel");
          this.closeMenus();
          if (open) return;
          const panel = el("div", { class: "cv-dash-multi-panel", attrs: { role: "listbox" } });
          panel.addEventListener("click", (ev) => ev.stopPropagation());
          this.optionsFor(def).then((opts) => {
            for (const o of opts) {
              const cb = /** @type {HTMLInputElement} */ (el("input", {
                attrs: { type: "checkbox", value: o.value },
              }));
              const current = Array.isArray(values[def.field])
                ? /** @type {unknown[]} */ (values[def.field]).map(String)
                : [];
              cb.checked = current.includes(o.value);
              cb.addEventListener("change", () => {
                const now = Array.isArray(values[def.field])
                  ? /** @type {unknown[]} */ (values[def.field]).map(String)
                  : [];
                set({
                  [def.field]: cb.checked ? [...now, o.value] : now.filter((x) => x !== o.value),
                });
                label();
              });
              const l = el("label");
              l.append(cb, document.createTextNode(o.label));
              panel.append(l);
            }
          });
          btn.append(panel);
        });
        this.cleanup.push(this.ctx.events.on("filters", label));
        wrap.append(btn);
        break;
      }
      default: {
        const sel = /** @type {HTMLSelectElement} */ (el("select"));
        sel.append(el("option", { text: def.placeholder ?? this.t("all"), attrs: { value: "" } }));
        this.optionsFor(def).then((opts) => {
          for (const o of opts) {
            sel.append(el("option", { text: o.label, attrs: { value: o.value } }));
          }
          const v = values[def.field];
          sel.value = v === null || v === undefined ? "" : String(v);
        });
        sel.addEventListener(
          "change",
          () => set({ [def.field]: sel.value === "" ? null : sel.value }),
        );
        this.cleanup.push(this.ctx.events.on("filters", () => {
          const v = this.ctx.filters[def.field];
          sel.value = v === null || v === undefined ? "" : String(v);
        }));
        wrap.append(sel);
      }
    }
    return wrap;
  }

  /**
   * Option list for a filter: static, from a named datasource, or from the dashboard rows.
   * @param {FilterDef} def
   * @returns {Promise<import("./filters.js").FilterOption[]>}
   */
  async optionsFor(def) {
    if (Array.isArray(def.options)) return filterOptions(def);
    const key = `${def.field}:${def.optionsFrom?.datasource ?? ""}`;
    if (this.optionCache[key]) return this.optionCache[key];
    let rows = this.rows;
    if (def.optionsFrom?.datasource) {
      try {
        rows = (await this.ctx.resolveData({ datasource: def.optionsFrom.datasource })).rows;
      } catch (err) {
        this.ctx.reportError(err, `$.filters.${def.field}`);
        rows = [];
      }
    }
    const opts = filterOptions(def, rows);
    this.optionCache[key] = opts;
    return opts;
  }

  renderChips() {
    if (!this.chips) return;
    clear(this.chips);
    const barSpec = isPlainObject(this.spec.filterBar) ? this.spec.filterBar : {};
    if (barSpec.chips === false) return;
    const chips = activeChips(this.filterDefs, this.ctx.filters);
    if (!chips.length) return;
    for (const c of chips) {
      const chip = el("span", { class: "cv-chip", text: `${c.label}: ${c.text}` });
      const x = el("button", {
        text: "×",
        attrs: { type: "button", "aria-label": this.t("removeFilter", { label: c.label }) },
      });
      x.addEventListener("click", () => this.ctx.setFilters(c.clear));
      chip.append(x);
      this.chips.append(chip);
    }
    const all = el("button", {
      text: String(barSpec.clearLabel ?? this.t("clear")),
      attrs: { type: "button" },
    });
    all.addEventListener("click", () => {
      /** @type {Record<string, unknown>} */
      const patch = {};
      for (const c of chips) Object.assign(patch, c.clear);
      this.ctx.setFilters(patch);
    });
    this.chips.append(all);
  }

  /**
   * Chart/map click → toggle the matching dashboard filter.
   * @param {{ field?: string, name?: unknown, value?: unknown, id?: string }} payload
   */
  onCrossFilter(payload) {
    const cf = this.spec.crossFilter;
    if (cf === false || !payload || typeof payload.field !== "string") return;
    const fields = isPlainObject(cf) && Array.isArray(cf.fields)
      ? cf.fields.map(String)
      : this.filterDefs.map((f) => f.field);
    if (!fields.includes(payload.field)) return;
    const value = payload.name ?? payload.value;
    const patch = crossFilterPatch(this.filterDefs, payload.field, value, this.ctx.filters);
    if (patch) {
      this.ctx.setFilters(patch);
      this.ctx.events.emit("select", {
        id: this.spec.id,
        field: payload.field,
        value: patch[payload.field],
        source: payload.id,
      });
    }
  }

  /* ---------------------------------- export ----------------------------------- */

  /**
   * "json": the spec with the current layout baked in; "model": export models of all widgets.
   * @param {string} format
   */
  async export(format) {
    if (format === "json") {
      this.rememberLayout();
      const pages = this.pages.map((p) => {
        const saved = this.savedLayouts.get(p.id);
        const byId = new Map((saved ?? []).map((s) => [s.id, s]));
        return {
          ...p,
          widgets: p.widgets.map((w, i) => {
            const id = typeof w.id === "string" ? w.id : `w${i}`;
            const s = byId.get(id);
            return s ? { ...w, id, x: s.x, y: s.y, w: s.w, h: s.h } : { ...w, id };
          }),
        };
      });
      const spec = Array.isArray(this.spec.pages) && this.spec.pages.length
        ? { ...this.spec, pages }
        : { ...this.spec, widgets: pages[0].widgets };
      return JSON.stringify(spec, null, 2);
    }
    if (format === "model") return /** @type {any} */ (await this.exportModel());
    throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, `Dashboard cannot export "${format}"`);
  }

  /** @returns {Promise<import("../core/registry.js").GroupModel>} */
  async exportModel() {
    const items = [];
    for (const item of this.layout) {
      const w = this.widgets.get(item.id);
      await w?.ready;
      const m = await w?.instance?.exportModel?.();
      if (m) items.push(m);
    }
    return {
      kind: "group",
      layout: "column",
      title: this.text(this.spec.title) || undefined,
      items,
    };
  }

  resize() {
    for (const w of this.widgets.values()) w.instance?.resize?.();
  }

  /**
   * Rows reaching the dashboard are passed to widgets without their own data.
   * @param {Record<string, unknown>[]} rows
   */
  applyData(rows) {
    const first = !this.grid;
    this.rows = rows;
    if (first) {
      super.applyData(rows);
      return;
    }
    for (const w of this.widgets.values()) {
      const comp = /** @type {any} */ (w.spec.component);
      if (!comp.data && !comp.datasource) w.instance?.update?.(this.componentSpec(w.spec), rows);
    }
  }

  /**
   * @param {Record<string, unknown>} spec
   * @param {Record<string, unknown>[]} [rows]
   */
  update(spec, rows) {
    this.spec = spec;
    this.unmountWidgets();
    this.cleanupAll();
    if (this.el) {
      clear(this.el);
      this.renderHeader();
      this.body = this.el.appendChild(document.createElement("div"));
      this.body.className = "cv-body";
    }
    this.grid = null;
    this.rows = rows ?? this.rows;
    super.applyData(this.rows);
  }

  cleanupAll() {
    for (const fn of this.cleanup.splice(0)) fn();
  }

  destroy() {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = null;
    this.unmountWidgets();
    this.cleanupAll();
    super.destroy();
  }

  /**
   * Returns the number of rows the grid currently spans (for tests and export sizing).
   */
  get rowCount() {
    return layoutHeight(this.layout);
  }
}

/**
 * Routes further pointer events to `el` for the gesture. Synthetic events (tests, automation)
 * carry pointer ids the browser does not track, and `setPointerCapture` throws for those; the
 * gesture then falls back to bubbling, so the failure is ignored on purpose.
 * @param {HTMLElement} el
 * @param {number} pointerId
 */
function capturePointer(el, pointerId) {
  try {
    el.setPointerCapture?.(pointerId);
  } catch {
    // No active pointer with this id: listeners on `el` still receive events dispatched to it.
  }
}
