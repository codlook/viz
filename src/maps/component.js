// "map" component: provider-independent map built from a JSON spec. Geometry comes from the
// pure model (model.js); drawing is delegated to an adapter (Leaflet or ECharts geo).

import { Component } from "../core/component.js";
import { clear, el, ensureStyles } from "../core/dom.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { interpolate } from "../core/expression/evaluator.js";
import { formatValue } from "../core/format.js";
import { translator } from "../core/i18n.js";
import { sanitizeHtml } from "../core/sanitize.js";
import { EChartsGeoAdapter, ensureECharts } from "./echarts-adapter.js";
import { resolveGeo } from "./geo.js";
import { ensureCluster, LeafletAdapter } from "./leaflet-adapter.js";
import { MESSAGES } from "./messages.js";
import { buildMapModel, layerSpecs, summarize } from "./model.js";

/** @typedef {import("./model.js").MapModel} MapModel */
/** @typedef {import("./model.js").FeatureCollection} FeatureCollection */

/**
 * @typedef {Object} ClickPayload
 * @property {"point"|"path"|"feature"|"region"|"map"} kind
 * @property {string} [layer]
 * @property {Record<string, unknown>|null} [row]
 * @property {string} [key] Value used for clickFilter.
 * @property {string} [name]
 * @property {string} [label]
 * @property {number|null} [value]
 * @property {number} [lat]
 * @property {number} [lng]
 * @property {Record<string, unknown>[]} [rows]
 */

/**
 * @typedef {Object} AdapterOptions
 * @property {Record<string, any>} spec
 * @property {Record<string, boolean|undefined>} controls
 * @property {string} primary
 * @property {boolean} dark
 * @property {string} locale
 * @property {(template: string, scope: Record<string, unknown>) => string|null} template Interpolates and sanitizes.
 * @property {(html: string) => string} sanitize
 * @property {(value: unknown, format?: unknown) => string} formatValue
 * @property {(payload: ClickPayload) => void} onClick
 */

/**
 * @typedef {Object} MapAdapter
 * @property {(container: HTMLElement, model: MapModel, opts: AdapterOptions) => void} render
 * @property {(id: string, visible: boolean) => void} setLayerVisible
 * @property {() => { center: [number, number], zoom: number }} getView
 * @property {() => void} resize
 * @property {() => Promise<{ dataUrl: string, width: number, height: number }>} exportImage
 * @property {() => void} destroy
 */

const CSS = `
.cv-map .cv-map-wrap{position:relative}
.cv-map .cv-map-canvas{width:100%;min-height:160px;background:var(--cv-color-surface);border-radius:var(--cv-radius-md);overflow:hidden;z-index:0}
.cv-map .cv-map-canvas.cv-map-notiles{background:color-mix(in srgb,var(--cv-color-primary) 4%,var(--cv-color-surface))}
.cv-map .cv-map-toolbar{position:absolute;top:10px;right:10px;z-index:800;display:flex;gap:4px}
.cv-map .cv-map-toolbar button{width:30px;height:30px;border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);background:var(--cv-color-background);color:var(--cv-color-text);cursor:pointer;font:inherit;font-size:14px;line-height:1;box-shadow:0 1px 3px rgba(0,0,0,.15)}
.cv-map .cv-map-toolbar button:hover{background:var(--cv-color-surface)}
.cv-map .cv-map-legend{position:absolute;z-index:800;background:color-mix(in srgb,var(--cv-color-background) 92%,transparent);color:var(--cv-color-text);border:1px solid var(--cv-color-border);border-radius:var(--cv-radius-sm);padding:6px 8px;font-size:.8em;max-width:220px;box-shadow:0 1px 3px rgba(0,0,0,.15)}
.cv-map .cv-map-legend.cv-pos-bottomright{right:10px;bottom:28px}
.cv-map .cv-map-legend.cv-pos-bottomleft{left:10px;bottom:28px}
.cv-map .cv-map-legend.cv-pos-topright{right:10px;top:48px}
.cv-map .cv-map-legend.cv-pos-topleft{left:50px;top:10px}
.cv-map .cv-map-legend .cv-map-legend-title{font-weight:600;margin-bottom:4px}
.cv-map .cv-map-legend div.cv-map-legend-item{display:flex;align-items:center;gap:6px;line-height:1.5}
.cv-map .cv-map-legend .cv-map-swatch{width:14px;height:14px;border-radius:3px;flex:none;border:1px solid rgba(0,0,0,.15)}
.cv-map .cv-map-legend .cv-map-legend-item.cv-active{font-weight:600}
.cv-map .cv-map-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:700;color:var(--cv-color-muted);pointer-events:none}
.cv-map:fullscreen{background:var(--cv-color-background);padding:8px}
.cv-map:fullscreen .cv-map-canvas{height:calc(100vh - 16px)!important}
.cv-map .leaflet-container{font:inherit}
.cv-map .leaflet-popup-content-wrapper,.cv-map .leaflet-popup-tip{background:var(--cv-color-background);color:var(--cv-color-text)}
.cv-map .leaflet-control-layers,.cv-map .leaflet-bar a{background:var(--cv-color-background);color:var(--cv-color-text)}
.cv-map .leaflet-tooltip{background:var(--cv-color-background);color:var(--cv-color-text);border-color:var(--cv-color-border)}
.cv-map .cv-map-divicon{display:flex;align-items:center;justify-content:center}
`;

export class MapComponent extends Component {
  static type = "map";
  /** @type {MapAdapter|null} */
  adapter = null;
  /** @type {MapModel|null} */
  model = null;
  /** @type {Record<number, FeatureCollection>} */
  geo = {};
  /** @type {HTMLElement|null} */
  canvas = null;
  /** @type {HTMLElement|null} */
  legendEl = null;
  /** @type {AbortController|null} */
  geoAbort = null;
  /** @type {(() => void)|null} */
  offFullscreen = null;
  /** @type {string|null} */
  activeKey = null;

  /** @param {HTMLElement} target */
  async mount(target) {
    ensureStyles("cv-map", CSS);
    await this.prepare();
    super.mount(target);
    const onFs = () => this.adapter?.resize();
    document.addEventListener("fullscreenchange", onFs);
    this.offFullscreen = () => document.removeEventListener("fullscreenchange", onFs);
  }

  /** Loads the provider, plugins and GeoJSON sources the spec needs (before first paint). */
  async prepare() {
    const specs = layerSpecs(this.spec);
    const provider = this.spec.provider ?? "leaflet";
    if (provider === "echarts") {
      await ensureECharts();
      this.adapter = new EChartsGeoAdapter();
    } else {
      if (specs.some((l) => l.type === "cluster")) await ensureCluster();
      this.adapter = new LeafletAdapter();
    }
    this.geoAbort?.abort();
    this.geoAbort = new AbortController();
    const signal = this.geoAbort.signal;
    /** @type {Promise<void>[]} */
    const loads = [];
    specs.forEach((layer, i) => {
      if (layer.type !== "geojson" && layer.type !== "choropleth") return;
      if (layer.geo === undefined) {
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          `layers[${i}]: ${layer.type} needs "geo"`,
        );
      }
      loads.push(
        resolveGeo(layer.geo, { signal }).then((fc) => {
          this.geo[i] = fc;
        }),
      );
    });
    await Promise.all(loads);
  }

  /** @returns {AdapterOptions} */
  adapterOptions() {
    const locale = this.ctx.locale;
    return {
      spec: this.spec,
      controls: /** @type {Record<string, boolean|undefined>} */ (this.spec.controls ?? {}),
      primary: this.ctx.theme.colors?.primary ?? "#2563eb",
      dark: this.ctx.theme.name === "dark",
      locale,
      sanitize: (html) => sanitizeHtml(html),
      template: (template, scope) => {
        const out = interpolate(template, { ...this.scope(), ...scope });
        if (out === null || out === undefined || out === "") return null;
        return sanitizeHtml(String(out));
      },
      formatValue: (value, format) =>
        formatValue(value, /** @type {any} */ (format ?? "number"), { locale }),
      onClick: (payload) => this.onClick(payload),
    };
  }

  /** @param {import("../core/data/pipeline.js").PipelineResult} result */
  renderContent(result) {
    if (!this.body || !this.adapter) return;
    const theme = this.ctx.theme;
    this.model = buildMapModel(this.spec, result.rows, {
      palette: theme.chart?.palette ?? [],
      primary: theme.colors?.primary ?? "#2563eb",
      locale: this.ctx.locale,
      geo: this.geo,
      dark: theme.name === "dark",
    });
    const height = this.spec.height ?? 400;
    const wrap = el("div", { class: "cv-map-wrap" });
    this.canvas = el("div", {
      class: "cv-map-canvas",
      style: { height: typeof height === "number" ? `${height}px` : String(height) },
    });
    wrap.append(this.canvas);
    this.body.append(wrap);
    this.adapter.render(this.canvas, this.model, this.adapterOptions());
    this.renderToolbar(wrap);
    this.renderLegend(wrap);
    if (this.model.count === 0 && !this.model.layers.some((l) => l.kind === "geojson")) {
      wrap.append(
        el("div", {
          class: "cv-map-empty",
          text: this.text(this.spec.emptyText) || this.t("noLocations"),
        }),
      );
    }
  }

  /** Translator for the module's UI strings in the render locale. */
  get t() {
    return translator(MESSAGES, this.ctx.locale);
  }

  /** @param {HTMLElement} wrap */
  renderToolbar(wrap) {
    const controls = /** @type {Record<string, boolean|undefined>} */ (this.spec.controls ?? {});
    const bar = el("div", { class: "cv-map-toolbar" });
    if (controls.fullscreen !== false && typeof document.exitFullscreen === "function") {
      const b = el("button", {
        text: "⛶",
        attrs: { type: "button", title: this.t("fullscreen"), "aria-label": this.t("fullscreen") },
      });
      b.addEventListener(
        "click",
        () => this.toggleFullscreen().catch((err) => this.ctx.reportError(err)),
      );
      bar.append(b);
    }
    if (controls.export) {
      const b = el("button", {
        text: "⤓",
        attrs: {
          type: "button",
          title: this.t("downloadPng"),
          "aria-label": this.t("downloadPng"),
        },
      });
      b.addEventListener(
        "click",
        () => this.download("png").catch((err) => this.ctx.reportError(err)),
      );
      bar.append(b);
    }
    if (bar.childElementCount) wrap.append(bar);
  }

  /** @param {HTMLElement} wrap */
  renderLegend(wrap) {
    const legend = this.model?.legend;
    if (!legend) return;
    const legendSpec =
      /** @type {{ position?: string }|null} */ (typeof this.spec.legend === "object"
        ? this.spec.legend
        : null);
    const pos = legendSpec?.position || "bottomright";
    const box = el("div", { class: `cv-map-legend cv-pos-${pos}`, attrs: { role: "list" } });
    if (legend.title) box.append(el("div", { class: "cv-map-legend-title", text: legend.title }));
    for (const item of legend.items) {
      box.append(el("div", {
        class: "cv-map-legend-item",
        attrs: { role: "listitem" },
        children: [
          el("span", { class: "cv-map-swatch", style: { background: item.color } }),
          el("span", { text: item.label }),
        ],
      }));
    }
    this.legendEl = box;
    wrap.append(box);
  }

  /** @param {ClickPayload} payload */
  onClick(payload) {
    this.ctx.events.emit("click", { id: this.spec.id, ...payload });
    const field = this.spec.clickFilter;
    if (typeof field === "string" && payload.kind !== "map" && payload.key !== undefined) {
      const current = this.ctx.filters[field];
      const next = current === payload.key ? null : payload.key;
      this.activeKey = next;
      this.ctx.setFilters({ [field]: next });
      this.ctx.events.emit("select", { id: this.spec.id, field, value: next, payload });
    }
  }

  async toggleFullscreen() {
    if (!this.el) return;
    if (document.fullscreenElement === this.el) await document.exitFullscreen();
    else await this.el.requestFullscreen();
  }

  /**
   * @param {string} format "png" | "geojson" | "model"
   * @returns {Promise<Blob|string>}
   */
  async export(format = "png") {
    if (!this.adapter || !this.model) {
      throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Map is not rendered");
    }
    switch (format) {
      case "png": {
        const img = await this.adapter.exportImage();
        const bin = atob(img.dataUrl.split(",")[1]);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        return new Blob([bytes], { type: "image/png" });
      }
      case "geojson": {
        const layers = this.model.layers.filter((l) => l.geo);
        if (!layers.length) {
          throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Map has no GeoJSON layer");
        }
        const fc = layers.length === 1
          ? layers[0].geo
          : { type: "FeatureCollection", features: layers.flatMap((l) => l.geo?.features ?? []) };
        return JSON.stringify(fc);
      }
      case "model":
      case "json":
        return JSON.stringify({ ...summarize(this.model), view: this.adapter.getView() }, null, 2);
      default:
        throw new CodlookVizError(
          ErrorCodes.EXPORT_FAILED,
          `Unsupported map export format "${format}"`,
        );
    }
  }

  /** @param {string} format */
  async download(format) {
    const { download } = await import("../core/dom.js");
    const out = await this.export(format);
    const base = (this.text(this.spec.title) || "harita").replace(/[^\p{L}\p{N}_-]+/gu, "_");
    download(
      out,
      `${base}.${format === "model" ? "json" : format}`,
      typeof out === "string" ? "application/json" : undefined,
    );
  }

  /** @returns {Promise<import("../core/registry.js").ImageModel|null>} */
  async exportModel() {
    if (!this.adapter || !this.model) return null;
    const img = await this.adapter.exportImage();
    return {
      kind: "image",
      title: this.text(this.spec.title),
      dataUrl: img.dataUrl,
      width: img.width,
      height: img.height,
    };
  }

  resize() {
    this.adapter?.resize();
  }

  destroy() {
    this.offFullscreen?.();
    this.offFullscreen = null;
    this.geoAbort?.abort();
    this.adapter?.destroy();
    this.adapter = null;
    this.model = null;
    if (this.body) clear(this.body);
    super.destroy();
  }
}
