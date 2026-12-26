// Chart component: wraps an ECharts instance, builds the option from the JSON spec, handles
// responsive resize, click events, drill down/up and PNG/SVG export.

import { Component } from "../core/component.js";
import { filter } from "../core/data/filter.js";
import { clear, el, ensureStyles } from "../core/dom.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { translator } from "../core/i18n.js";
import { safeGet } from "../core/safe.js";
import { MESSAGES } from "./messages.js";
import { buildOption } from "./option-builder.js";
import { applyPreset } from "./presets.js";
import { toEChartsTheme } from "./theme.js";

/** @typedef {import("../core/data/pipeline.js").PipelineResult} PipelineResult */

const CSS = `
.cv-chart .cv-chart-canvas{width:100%;min-height:120px}
.cv-chart .cv-breadcrumb{display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-size:.85em;color:var(--cv-color-muted);margin-bottom:4px}
.cv-chart .cv-breadcrumb button{background:none;border:0;padding:2px 4px;color:var(--cv-color-primary);cursor:pointer;font:inherit;border-radius:var(--cv-radius-sm)}
.cv-chart .cv-breadcrumb button:hover{background:var(--cv-color-surface)}
.cv-chart .cv-breadcrumb span.cv-sep{opacity:.6}
`;

/** @type {any} */
let echartsLib = null;
const registeredThemes = new Set();

/**
 * Supplies the ECharts module (loaded lazily by index.js, or injected by the application).
 * @param {any} lib
 */
export function useECharts(lib) {
  echartsLib = lib;
}

export function getECharts() {
  if (!echartsLib) {
    throw new CodlookVizError(ErrorCodes.COMPONENT_FAILED, "ECharts is not loaded");
  }
  return echartsLib;
}

export class ChartComponent extends Component {
  static type = "chart";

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
    /** @type {any} */
    this.chart = null;
    /** @type {HTMLElement|null} */
    this.canvas = null;
    /** @type {HTMLElement|null} */
    this.breadcrumb = null;
    /** @type {{ field: string, value: unknown, label: string }[]} */
    this.drillStack = [];
    /** @type {Record<string, any>} */
    this.lastOption = {};
  }

  /** @param {HTMLElement} target */
  mount(target) {
    ensureStyles("cv-chart", CSS);
    super.mount(target);
  }

  /** The theme name registered with ECharts for the current Codlook VIZ theme. */
  themeName() {
    const echarts = getECharts();
    const name = `cv-${this.ctx.theme.name ?? "custom"}`;
    if (!registeredThemes.has(name)) {
      echarts.registerTheme(name, toEChartsTheme(this.ctx.theme));
      registeredThemes.add(name);
    }
    return name;
  }

  ensureChart() {
    if (this.chart || !this.body) return;
    const height = this.spec.height ?? 320;
    this.breadcrumb = el("div", { class: "cv-breadcrumb" });
    this.breadcrumb.hidden = true;
    this.canvas = el("div", {
      class: "cv-chart-canvas",
      style: { height: typeof height === "number" ? `${height}px` : String(height) },
    });
    this.body.append(this.breadcrumb, this.canvas);
    const echarts = getECharts();
    this.chart = echarts.init(this.canvas, this.themeName(), {
      renderer: this.spec.renderer ?? "canvas",
    });
    this.chart.on("click", (/** @type {any} */ params) => this.onClick(params));
  }

  /**
   * Current drill-down level configuration.
   */
  drill() {
    const dd =
      /** @type {{ levels: string[], breadcrumb?: boolean }|undefined} */ (this.spec.drillDown);
    if (!dd || !dd.levels?.length) return null;
    const depth = this.drillStack.length;
    return {
      levels: dd.levels,
      depth,
      field: dd.levels[Math.min(depth, dd.levels.length - 1)],
      canDrill: depth < dd.levels.length - 1,
      breadcrumb: dd.breadcrumb !== false,
    };
  }

  /**
   * @param {PipelineResult} result
   */
  renderContent(result) {
    if (!this.body) return;
    // Base class cleared the body; recreate the chart container.
    this.chart?.dispose();
    this.chart = null;
    this.ensureChart();
    let rows = result.rows;
    /** @type {Record<string, any>} */
    let spec = { ...this.spec };
    const drill = this.drill();
    if (drill) {
      for (const level of this.drillStack) {
        rows = filter(rows, { field: level.field, value: level.value });
      }
      spec.xField = drill.field;
      this.renderBreadcrumb(drill);
    }
    const preset = applyPreset(spec, rows, this.ctx.theme, this.ctx.locale);
    spec = preset.spec;
    rows = preset.rows;
    if (!rows.length) {
      this.lastOption = {};
      this.chart.clear();
      this.canvas?.replaceChildren(
        el("div", {
          class: "cv-empty",
          text: this.text(this.spec.emptyText) || this.t("noData"),
        }),
      );
      return;
    }
    this.lastOption = buildOption(spec, rows, { theme: this.ctx.theme, locale: this.ctx.locale });
    this.chart.setOption(this.lastOption, { notMerge: true });
  }

  /**
   * @param {{ levels: string[], depth: number, breadcrumb: boolean }} drill
   */
  renderBreadcrumb(drill) {
    if (!this.breadcrumb) return;
    clear(this.breadcrumb);
    if (!drill.breadcrumb || this.drillStack.length === 0) {
      this.breadcrumb.hidden = true;
      return;
    }
    this.breadcrumb.hidden = false;
    const root = el("button", {
      text: this.text(this.spec.drillRootLabel) || this.t("all"),
      attrs: { type: "button" },
    });
    root.addEventListener("click", () => this.drillTo(0));
    this.breadcrumb.append(root);
    this.drillStack.forEach((level, i) => {
      this.breadcrumb?.append(el("span", { class: "cv-sep", text: "›" }));
      const b = el("button", { text: level.label, attrs: { type: "button" } });
      b.addEventListener("click", () => this.drillTo(i + 1));
      this.breadcrumb?.append(b);
    });
  }

  /**
   * @param {number} depth
   */
  drillTo(depth) {
    this.drillStack = this.drillStack.slice(0, depth);
    this.ctx.events.emit("drill", { id: this.spec.id, path: [...this.drillStack] });
    if (this.result) {
      if (this.body) clear(this.body);
      this.renderContent(this.result);
    }
  }

  /**
   * @param {any} params
   */
  onClick(params) {
    const payload = {
      id: this.spec.id,
      name: params.name,
      value: params.value,
      seriesName: params.seriesName,
      dataIndex: params.dataIndex,
      field: this.drill()?.field ?? this.spec.xField,
    };
    this.ctx.events.emit("click", payload);
    const drill = this.drill();
    if (drill && drill.canDrill && params.name !== undefined && params.name !== "") {
      // Resolve the raw category value from the current rows so filters compare correctly.
      let rows = this.result?.rows ?? [];
      for (const level of this.drillStack) {
        rows = filter(rows, { field: level.field, value: level.value });
      }
      const match = rows.find((r) => String(safeGet(r, drill.field) ?? "") === String(params.name));
      const value = match ? safeGet(match, drill.field) : params.name;
      this.drillStack.push({ field: drill.field, value, label: String(params.name) });
      this.ctx.events.emit("drill", { id: this.spec.id, path: [...this.drillStack] });
      if (this.body) clear(this.body);
      if (this.result) this.renderContent(this.result);
    }
  }

  resize() {
    this.chart?.resize();
  }

  /** @returns {import("../core/registry.js").ImageModel|null} */
  exportModel() {
    if (!this.chart || !this.canvas) return null;
    const background = this.ctx.theme.colors?.background ?? "#ffffff";
    return {
      kind: "image",
      title: this.text(this.spec.title) || undefined,
      dataUrl: this.chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: background }),
      width: this.canvas.clientWidth || 600,
      height: this.canvas.clientHeight || 320,
    };
  }

  /**
   * Exports the chart. "png" (default) uses the live instance; "svg" renders an offscreen copy
   * with the SVG renderer; "option" returns the ECharts option as JSON text.
   * @param {string} format
   * @param {{ pixelRatio?: number, background?: string, width?: number, height?: number }} [opts]
   * @returns {Promise<Blob|string>}
   */
  async export(format = "png", opts = {}) {
    const echarts = getECharts();
    if (format === "option") return JSON.stringify(this.lastOption, null, 2);
    const background = opts.background ?? (this.ctx.theme.colors?.background ?? "#ffffff");
    if (format === "svg") {
      const host = el("div", {
        style: {
          width: `${opts.width ?? this.canvas?.clientWidth ?? 800}px`,
          height: `${opts.height ?? this.canvas?.clientHeight ?? 320}px`,
          position: "absolute",
          left: "-10000px",
        },
      });
      document.body.append(host);
      try {
        const tmp = echarts.init(host, this.themeName(), { renderer: "svg" });
        tmp.setOption({ ...this.lastOption, animation: false });
        const url = tmp.getDataURL({ type: "svg", backgroundColor: background });
        tmp.dispose();
        const svg = decodeURIComponent(url.replace(/^data:image\/svg\+xml;charset=UTF-8,/, ""));
        return new Blob([svg], { type: "image/svg+xml" });
      } finally {
        host.remove();
      }
    }
    if (format === "png" || format === "jpeg") {
      if (!this.chart) {
        throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Chart is not mounted");
      }
      const url = this.chart.getDataURL({
        type: format,
        pixelRatio: opts.pixelRatio ?? 2,
        backgroundColor: background,
      });
      const res = await fetch(url);
      return res.blob();
    }
    throw new CodlookVizError(
      ErrorCodes.EXPORT_FAILED,
      `Unsupported chart export format "${format}"`,
    );
  }

  destroy() {
    this.chart?.dispose();
    this.chart = null;
    super.destroy();
  }
}
