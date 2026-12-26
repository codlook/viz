// Base class for components. Handles the mount/update/destroy lifecycle, title rendering,
// error display, loading state and resize observation so concrete components focus on content.

import { clear, el, observeResize } from "./dom.js";
import { translate } from "./i18n.js";
import { CORE_MESSAGES } from "./messages.js";
import { CodlookVizError } from "./errors.js";
import { interpolate } from "./expression/evaluator.js";
import { runPipeline } from "./data/pipeline.js";
import { isPlainObject } from "./safe.js";

/** @typedef {import("./context.js").RenderContext} RenderContext */
/** @typedef {import("./registry.js").ComponentInstance} ComponentInstance */

/**
 * @implements {ComponentInstance}
 */
export class Component {
  /**
   * @param {RenderContext} ctx
   * @param {Record<string, unknown>} spec
   */
  constructor(ctx, spec) {
    this.ctx = ctx;
    this.spec = spec;
    /** @type {HTMLElement|null} */
    this.el = null;
    /** @type {HTMLElement|null} */
    this.body = null;
    /** @type {Record<string, unknown>[]} */
    this.rows = [];
    /** @type {import("./data/pipeline.js").PipelineResult|null} */
    this.result = null; /** @type {(() => void)|null} */
    this.unobserve = null;
    /** @type {(() => void)|null} */
    this.offFilters = null;
    /** @type {(() => void)|null} */
    this.offParams = null;
    /** @type {(() => void)|null} */
    this.unsubscribeLive = null;
    /** @type {import("./registry.js").DataMeta} Server-side metadata of the last data result. */
    this.meta = {};
    /** @type {Record<string, unknown>|undefined} Request state sent to server-side sources as `query`. */
    this.query = undefined;
    /** @type {AbortController|null} */
    this.fetchAbort = null;
    /** @type {AbortController|null} */
    this.abort = null;
    this.mounted = false;
    /** @type {Component|null} Parent component when mounted inside a container. */
    this.parent = null;
  }

  /** Static type name, set by subclasses. */
  static type = "component";

  /** Whether the renderer should resolve a data source before mount. */
  static needsData = true;

  /**
   * @param {HTMLElement} el
   */
  mount(el) {
    this.el = el;
    el.classList.add(
      "cv-component",
      `cv-${/** @type {typeof Component} */ (this.constructor).type}`,
    );
    if (typeof this.spec.id === "string") el.dataset.cvId = this.spec.id;
    if (typeof this.spec.class === "string") {
      el.classList.add(...this.spec.class.split(/\s+/).filter(Boolean));
    }
    this.renderHeader();
    this.body = el.appendChild(document.createElement("div"));
    this.body.className = "cv-body";
    this.mounted = true;
    this.unobserve = observeResize(el, () => this.resize());
    if (this.usesContextFilters()) {
      this.offFilters = this.ctx.events.on("filters", () => {
        if (!this.mounted) return;
        if (this.datasourceUsesFilters()) this.refetch();
        else this.applyData(this.rows);
      });
    }
    if (this.usesContextParams()) {
      this.offParams = this.ctx.events.on("params", () => {
        if (!this.mounted) return;
        if (this.datasourceUsesParams()) this.refetch();
        else this.applyData(this.rows);
      });
    }
    this.applyData(this.rows);
    this.startLive();
  }

  /**
   * The datasource spec behind this component (inline or named), or null.
   * @returns {Record<string, unknown>|null}
   */
  datasourceSpec() {
    try {
      return this.ctx.sourceOf(this.spec)?.source ?? null;
    } catch {
      return null;
    }
  }

  /** True when the datasource interpolates `filters.` so a filter change needs a refetch. */
  datasourceUsesFilters() {
    const ds = this.datasourceSpec();
    return ds !== null && JSON.stringify(ds).includes("filters.");
  }

  /** True when the datasource interpolates `params.` so a parameter change needs a refetch. */
  datasourceUsesParams() {
    const ds = this.datasourceSpec();
    return ds !== null && JSON.stringify(ds).includes("params.");
  }

  /** True when the spec reads `params.x`, so the component reacts to `setParams`. */
  usesContextParams() {
    return JSON.stringify(this.spec).includes("params.");
  }

  /** True when the datasource pages, sorts and filters on the server (`pagination.mode: "server"`). */
  isServerSide() {
    const ds = this.datasourceSpec();
    const pg = ds && isPlainObject(ds.pagination) ? ds.pagination : null;
    return pg?.mode === "server";
  }

  /**
   * Re-resolves the datasource (with the current `query` state) and applies the rows. Errors
   * render in place and are reported; a superseded request is ignored.
   * @returns {Promise<void>}
   */
  async refetch() {
    this.fetchAbort?.abort();
    const controller = new AbortController();
    this.fetchAbort = controller;
    this.showLoading();
    try {
      const data = await this.ctx.resolveData(
        this.spec,
        controller.signal,
        this.query ? { query: this.query } : undefined,
      );
      if (controller.signal.aborted || !this.mounted) return;
      await this.setData(data.rows, data);
      this.ctx.events.emit("data", { id: this.spec.id, rows: data.rows, total: data.total });
    } catch (err) {
      if (controller.signal.aborted) return;
      this.renderError(err);
      this.ctx.reportError(err, this.spec.id ? `#${this.spec.id}` : undefined);
    }
  }

  /** Subscribes to a live datasource (websocket or polled `refresh`). */
  startLive() {
    if (this.unsubscribeLive || !this.spec.datasource) return;
    try {
      this.unsubscribeLive = this.ctx.subscribe(
        this.spec,
        (res) => {
          if (!this.mounted) return;
          this.setData(res.rows, res);
          this.ctx.events.emit("data", {
            id: this.spec.id,
            rows: res.rows,
            total: res.total,
            live: true,
          });
        },
        (err) => this.ctx.reportError(err, this.spec.id ? `#${this.spec.id}` : undefined),
        this.query ? { query: this.query } : undefined,
      );
    } catch (err) {
      this.ctx.reportError(err, this.spec.id ? `#${this.spec.id}` : undefined);
    }
  }

  /**
   * True when the spec reads the shared filter state (`filters.x` in an expression or template),
   * so the component re-runs its pipeline whenever `setFilters` is called.
   */
  usesContextFilters() {
    return JSON.stringify(this.spec).includes("filters.");
  }

  renderHeader() {
    if (!this.el) return;
    const title = this.text(this.spec.title);
    const subtitle = this.text(this.spec.subtitle);
    if (title) this.el.append(el("h3", { class: "cv-title", text: title }));
    if (subtitle) this.el.append(el("p", { class: "cv-subtitle", text: subtitle }));
  }

  /**
   * Interpolates `{{ }}` templates in a spec string with the current scope.
   * @param {unknown} value
   * @returns {string}
   */
  text(value) {
    if (value === undefined || value === null) return "";
    const v = interpolate(value, this.scope());
    return v === null || v === undefined ? "" : String(v);
  }

  /**
   * Expression scope: context scope + rows + totals. Inside a container the parent scope is
   * inherited, so a child without its own aggregates still sees the parent totals.
   * @returns {Record<string, unknown>}
   */
  scope() {
    /** @type {Record<string, unknown>} */
    const base = this.parent ? this.parent.scope() : this.ctx.scope;
    return {
      ...base,
      parent: base,
      rows: this.rows,
      totals: this.result?.totals ?? base.totals ?? {},
      groups: this.result?.groups ?? base.groups ?? [],
      count: this.rows.length,
    };
  }

  /**
   * Spec handed to the data pipeline. Subclasses whose spec reuses a pipeline key for another
   * purpose override this.
   * @returns {Record<string, unknown>}
   */
  pipelineSpec() {
    return this.spec;
  }

  /**
   * Scope the pipeline evaluates filters/computed fields against. Containers that override
   * `params` (reports with local parameters, subreports) make them visible here too.
   * @returns {Record<string, unknown>}
   */
  pipelineScope() {
    if (!this.parent && !("params" in this.spec)) return this.ctx.scope;
    const own = this.scope();
    return { ...this.ctx.scope, params: own.params ?? this.ctx.params };
  }

  /**
   * Runs the shared pipeline for this component's spec and renders.
   * @param {Record<string, unknown>[]} rows
   */
  applyData(rows) {
    this.rows = rows;
    if (!this.mounted || !this.body) return;
    try {
      this.result = runPipeline(rows, /** @type {any} */ (this.pipelineSpec()), {
        scope: this.pipelineScope(),
        locale: this.ctx.locale,
      });
      clear(this.body);
      this.renderContent(this.result);
    } catch (err) {
      this.renderError(err);
      this.ctx.reportError(err, this.spec.id ? `#${this.spec.id}` : undefined);
    }
  }

  /**
   * Subclasses render into `this.body` here.
   * @param {import("./data/pipeline.js").PipelineResult} _result
   */
  renderContent(_result) {}

  /**
   * @param {Record<string, unknown>[]} rows
   * @param {import("./registry.js").DataMeta} [meta]
   */
  setData(rows, meta) {
    if (meta) this.meta = meta;
    this.applyData(rows);
  }

  /**
   * @param {Record<string, unknown>} spec
   * @param {Record<string, unknown>[]} [rows]
   */
  update(spec, rows) {
    this.spec = spec;
    if (this.el) {
      clear(this.el);
      this.renderHeader();
      this.body = this.el.appendChild(document.createElement("div"));
      this.body.className = "cv-body";
    }
    this.applyData(rows ?? this.rows);
  }

  resize() {}

  /**
   * @param {unknown} err
   */
  renderError(err) {
    if (!this.body) return;
    clear(this.body);
    const e = err instanceof CodlookVizError ? err : null;
    this.body.append(
      el("div", {
        class: "cv-error",
        attrs: { role: "alert" },
        children: [
          el("div", {
            class: "cv-error-title",
            text: e ? `${e.code}${e.path ? ` (${e.path})` : ""}` : "Error",
          }),
          el("div", { text: err instanceof Error ? err.message : String(err) }),
        ],
      }),
    );
  }

  showLoading() {
    if (!this.body) return;
    clear(this.body);
    this.body.append(
      el("div", {
        class: "cv-loading",
        text: this.text(this.spec.loadingText) ||
          translate(CORE_MESSAGES, this.ctx.locale, "loading"),
      }),
    );
  }
  destroy() {
    this.unobserve?.();
    this.offFilters?.();
    this.offFilters = null;
    this.offParams?.();
    this.offParams = null;
    this.unsubscribeLive?.();
    this.unsubscribeLive = null;
    this.fetchAbort?.abort();
    this.abort?.abort();
    this.mounted = false;
    if (this.el) clear(this.el);
    this.el = null;
    this.body = null;
  }
}
