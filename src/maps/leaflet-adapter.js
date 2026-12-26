// Leaflet adapter: renders a MapModel onto a Leaflet map. Only this file (and heat.js) talk to
// Leaflet; the component and model stay provider independent.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { loadVendorScript, loadVendorStyle } from "../core/vendor.js";
import { createHeatLayer } from "./heat.js";

/** @typedef {import("./model.js").MapModel} MapModel */
/** @typedef {import("./model.js").LayerModel} LayerModel */
/** @typedef {import("./component.js").AdapterOptions} AdapterOptions */
/** @typedef {import("./component.js").ClickPayload} ClickPayload */

/** @type {any} */
let leaflet = null;
/** @type {any} */
let HeatLayer = null;
let clusterReady = false;

/** @param {any} L */
export function useLeaflet(L) {
  leaflet = L;
  HeatLayer = null;
}

export function getLeaflet() {
  if (!leaflet) throw new CodlookChartError(ErrorCodes.COMPONENT_FAILED, "Leaflet is not loaded");
  return leaflet;
}

/**
 * Loads the marker cluster plugin (UMD, expects a global `L`) once.
 */
export async function ensureCluster() {
  if (clusterReady) return;
  const L = getLeaflet();
  const g = /** @type {any} */ (globalThis);
  // The plugin extends `L.*`; module namespaces are frozen, so expose an extensible copy.
  if (!g.L || g.L.MarkerClusterGroup === undefined) g.L = Object.assign({}, L);
  loadVendorStyle("leaflet.markercluster/MarkerCluster.css");
  loadVendorStyle("leaflet.markercluster/MarkerCluster.Default.css");
  await loadVendorScript("leaflet.markercluster/leaflet.markercluster.js");
  if (typeof g.L.markerClusterGroup !== "function") {
    throw new CodlookChartError(
      ErrorCodes.COMPONENT_FAILED,
      "leaflet.markercluster did not register",
    );
  }
  clusterReady = true;
}

export class LeafletAdapter {
  /** @type {any} */
  map = null;
  /** @type {Map<string, any>} */
  layerHandles = new Map();
  /** @type {any} */
  layersControl = null;
  /** @type {HTMLElement|null} */
  container = null;

  /**
   * @param {HTMLElement} container
   * @param {MapModel} model
   * @param {AdapterOptions} opts
   */
  render(container, model, opts) {
    const L = getLeaflet();
    this.destroy();
    this.container = container;
    const controls = opts.controls;
    const map = this.map = L.map(container, {
      zoomControl: controls.zoom !== false,
      attributionControl: controls.attribution !== false,
      preferCanvas: true,
      minZoom: opts.spec.minZoom,
      // markercluster needs a map maxZoom even without tiles.
      maxZoom: opts.spec.maxZoom ?? model.tiles?.maxZoom ?? 19,
      worldCopyJump: true,
    });
    if (model.tiles) {
      L.tileLayer(model.tiles.url, {
        attribution: model.tiles.attribution,
        subdomains: model.tiles.subdomains ?? "abc",
        maxZoom: model.tiles.maxZoom ?? 19,
        crossOrigin: "anonymous",
      }).addTo(map);
    } else {
      container.classList.add("cc-map-notiles");
    }
    this.setView(model, opts);
    /** @type {Record<string, any>} */
    const overlays = {};
    for (const layer of model.layers) {
      const handle = this.buildLayer(layer, opts);
      if (!handle) continue;
      this.layerHandles.set(layer.id, handle);
      overlays[layer.name] = handle;
      if (layer.visible) handle.addTo(map);
    }
    if (controls.layers !== false && model.layers.length > 1) {
      this.layersControl = L.control.layers(null, overlays, { collapsed: true }).addTo(map);
    }
    if (controls.scale) L.control.scale({ imperial: false }).addTo(map);
    map.on("click", (/** @type {any} */ e) => {
      if (e.originalEvent?._lcHandled) return;
      opts.onClick({ kind: "map", lat: e.latlng.lat, lng: e.latlng.lng });
    });
  }

  /**
   * @param {MapModel} model
   * @param {AdapterOptions} opts
   */
  setView(model, opts) {
    const map = this.map;
    const padding = opts.spec.padding ?? 24;
    if (model.fit && model.bounds) {
      const b = model.bounds;
      if (b[0][0] === b[1][0] && b[0][1] === b[1][1]) map.setView(b[0], model.zoom ?? 12);
      else map.fitBounds(b, { padding: [padding, padding], maxZoom: model.zoom ?? 16 });
    } else {
      map.setView(model.center ?? [39, 35.3], model.zoom ?? 6);
    }
  }

  /**
   * @param {LayerModel} layer
   * @param {AdapterOptions} opts
   * @returns {any}
   */
  buildLayer(layer, opts) {
    const L = getLeaflet();
    const s = layer.spec;
    const style = {
      color: s.color,
      weight: s.weight,
      opacity: s.opacity,
      fillColor: s.fillColor,
      fillOpacity: s.fillOpacity,
      dashArray: s.dashArray,
    };
    for (const k of Object.keys(style)) {
      if (/** @type {any} */ (style)[k] === undefined) delete /** @type {any} */ (style)[k];
    }
    const click = (/** @type {ClickPayload} */ payload) => (/** @type {any} */ e) => {
      if (e.originalEvent) e.originalEvent._lcHandled = true;
      opts.onClick(payload);
    };
    switch (layer.kind) {
      case "points": {
        const points = layer.points ?? [];
        const group = layer.mode === "cluster"
          ? /** @type {any} */ (globalThis).L.markerClusterGroup({
            chunkedLoading: true,
            showCoverageOnHover: false,
          })
          : L.featureGroup();
        const renderer = layer.mode === "circles" ? undefined : L.canvas({ padding: 0.5 });
        for (const p of points) {
          const row = layer.rows[p.index];
          /** @type {any} */
          let marker;
          if (layer.mode === "circles") {
            marker = L.circle([p.lat, p.lng], {
              radius: p.radius !== undefined ? p.radius * 100 : (s.radius ?? 500),
              color: p.color,
              fillColor: s.fillColor ?? p.color,
              weight: s.weight ?? 1,
              fillOpacity: s.fillOpacity ?? 0.35,
              opacity: s.opacity ?? 1,
            });
          } else if (s.icon) {
            const icon = s.icon.html !== undefined
              ? L.divIcon({
                html: opts.sanitize(s.icon.html),
                className: s.icon.className ?? "cc-map-divicon",
                iconSize: s.icon.size,
                iconAnchor: s.icon.anchor,
              })
              : L.icon({ iconUrl: s.icon.url, iconSize: s.icon.size, iconAnchor: s.icon.anchor });
            marker = L.marker([p.lat, p.lng], { icon, title: p.label });
          } else {
            marker = L.circleMarker([p.lat, p.lng], {
              renderer,
              radius: p.radius ?? s.radius ?? 7,
              color: "#ffffff",
              weight: s.weight ?? 1.5,
              fillColor: p.color,
              fillOpacity: s.fillOpacity ?? 0.9,
            });
          }
          this.bindTexts(marker, layer, row, p.label, p.value, opts);
          marker.on(
            "click",
            click({
              kind: "point",
              layer: layer.id,
              row,
              lat: p.lat,
              lng: p.lng,
              label: p.label,
              value: p.value,
              key: p.label,
            }),
          );
          group.addLayer(marker);
        }
        return group;
      }
      case "heat": {
        if (!HeatLayer) {
          HeatLayer = createHeatLayer(L);
        }
        const heatOptions = /** @type {import("./heat.js").HeatOptions} */ ({
          radius: s.radius ?? 25,
          blur: s.blur ?? 15,
        });
        if (typeof s.maxIntensity === "number") heatOptions.max = s.maxIntensity;
        if (s.gradient && typeof s.gradient === "object") heatOptions.gradient = s.gradient;
        return new HeatLayer(layer.heat ?? [], heatOptions);
      }
      case "paths": {
        const group = L.featureGroup();
        for (const path of layer.paths ?? []) {
          const base = { ...style, color: style.color ?? path.color, weight: style.weight ?? 3 };
          const shape = path.closed
            ? L.polygon(path.latlngs, { ...base, fillOpacity: style.fillOpacity ?? 0.25 })
            : L.polyline(path.latlngs, base);
          this.bindTexts(shape, layer, path.row, path.label, null, opts);
          shape.on(
            "click",
            click({
              kind: "path",
              layer: layer.id,
              row: path.row,
              label: path.label,
              key: path.label,
            }),
          );
          group.addLayer(shape);
        }
        return group;
      }
      case "geojson": {
        return L.geoJSON(layer.geo, {
          style: () => ({
            ...(s.style ?? {}),
            color: style.color ?? s.style?.color ?? opts.primary,
            weight: style.weight ?? s.style?.weight ?? 2,
            fillOpacity: style.fillOpacity ?? s.style?.fillOpacity ?? 0.15,
          }),
          pointToLayer: (/** @type {any} */ _f, /** @type {any} */ latlng) =>
            L.circleMarker(latlng, {
              radius: s.radius ?? 6,
              fillColor: style.color ?? opts.primary,
              color: "#fff",
              weight: 1,
              fillOpacity: 0.9,
            }),
          onEachFeature: (/** @type {any} */ f, /** @type {any} */ lyr) => {
            const props = f.properties ?? {};
            const name = String(props[s.nameProperty ?? "name"] ?? "");
            this.bindTexts(lyr, layer, props, name, null, opts);
            lyr.on(
              "click",
              click({ kind: "feature", layer: layer.id, row: props, label: name, key: name }),
            );
          },
        });
      }
      case "choropleth": {
        const highlight = {
          weight: 2.5,
          color: "#0f172a",
          fillOpacity: 0.9,
          ...(s.highlight ?? {}),
        };
        const baseStyle = (/** @type {any} */ f) => ({
          color: style.color ?? "#ffffff",
          weight: style.weight ?? 1,
          fillOpacity: style.fillOpacity ?? 0.8,
          fillColor: f.properties.lc.color,
          ...(s.style ?? {}),
        });
        const group = L.geoJSON(layer.geo, {
          style: baseStyle,
          onEachFeature: (/** @type {any} */ f, /** @type {any} */ lyr) => {
            const lc = f.properties.lc;
            const text = lc.value === null ? `${lc.name}: –` : `${lc.name}: ${lc.text}`;
            const tip = s.tooltip
              ? opts.template(s.tooltip, {
                ...f.properties,
                name: lc.name,
                value: lc.value,
                text: lc.text,
                rows: this.rowsFor(layer, lc.key),
              })
              : text;
            if (tip) lyr.bindTooltip(tip, { sticky: true });
            if (s.popup) {
              lyr.bindPopup(() =>
                opts.template(s.popup, {
                  ...f.properties,
                  name: lc.name,
                  value: lc.value,
                  text: lc.text,
                  rows: this.rowsFor(layer, lc.key),
                }) ?? ""
              );
            }
            lyr.on("mouseover", () => lyr.setStyle(highlight));
            lyr.on("mouseout", () => group.resetStyle(lyr));
            lyr.on(
              "click",
              click({
                kind: "region",
                layer: layer.id,
                key: lc.filterValue,
                name: lc.name,
                label: lc.name,
                value: lc.value,
                rows: this.rowsFor(layer, lc.key),
              }),
            );
          },
        });
        return group;
      }
      default:
        return null;
    }
  }

  /**
   * @param {LayerModel} layer
   * @param {string} key
   */
  rowsFor(layer, key) {
    return layer.regions?.find((r) => r.key === key)?.rows ?? [];
  }

  /**
   * Popup/tooltip binding; templates are evaluated lazily (popups) so 10k markers stay cheap.
   * @param {any} target
   * @param {LayerModel} layer
   * @param {Record<string, unknown>|null} row
   * @param {string} label
   * @param {number|null} value
   * @param {AdapterOptions} opts
   */
  bindTexts(target, layer, row, label, value, opts) {
    const s = layer.spec;
    const scope = { ...(row ?? {}), row, label, value };
    if (s.popup) target.bindPopup(() => opts.template(s.popup, scope) ?? "");
    if (s.tooltip) {
      const t = opts.template(s.tooltip, scope);
      if (t) target.bindTooltip(t, { direction: "top", offset: [0, -6] });
    } else if (label || value !== null) {
      const text = value === null
        ? label
        : `${label ? label + ": " : ""}${opts.formatValue(value, s.format)}`;
      target.bindTooltip(text, { direction: "top", offset: [0, -6] });
    }
  }

  /**
   * @param {string} id
   * @param {boolean} visible
   */
  setLayerVisible(id, visible) {
    const h = this.layerHandles.get(id);
    if (!h || !this.map) return;
    if (visible) h.addTo(this.map);
    else this.map.removeLayer(h);
  }

  getView() {
    const c = this.map.getCenter();
    return { center: /** @type {[number, number]} */ ([c.lat, c.lng]), zoom: this.map.getZoom() };
  }

  resize() {
    this.map?.invalidateSize();
  }

  /**
   * Composites visible tiles, canvas overlays and image markers into a PNG data URL.
   * HTML markers (divIcon, cluster bubbles) and popups are DOM and are not captured.
   * @returns {Promise<{ dataUrl: string, width: number, height: number }>}
   */ exportImage() {
    try {
      return Promise.resolve(this.composeImage());
    } catch (err) {
      return Promise.reject(err);
    }
  }

  /** @returns {{ dataUrl: string, width: number, height: number }} */
  composeImage() {
    const container = this.container;
    if (!container || !this.map) {
      throw new CodlookChartError(ErrorCodes.EXPORT_FAILED, "Map is not rendered");
    }
    const size = this.map.getSize();
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(size.x * dpr);
    canvas.height = Math.round(size.y * dpr);
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    ctx.scale(dpr, dpr);
    ctx.fillStyle = getComputedStyle(container).backgroundColor || "#fff";
    ctx.fillRect(0, 0, size.x, size.y);
    const origin = container.getBoundingClientRect();
    /** @param {Element} node */
    const place = (node) => {
      const r = node.getBoundingClientRect();
      return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, size.x, size.y);
    ctx.clip();
    const nodes = container.querySelectorAll(
      "img.leaflet-tile-loaded, .leaflet-overlay-pane canvas, canvas.cc-heat-layer, img.leaflet-marker-icon",
    );
    for (const node of nodes) {
      const img = /** @type {HTMLImageElement|HTMLCanvasElement} */ (node);
      const { x, y, w, h } = place(img);
      if (!w || !h) continue;
      ctx.globalAlpha = Number(getComputedStyle(img).opacity) || 1;
      ctx.drawImage(img, x, y, w, h);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    try {
      return { dataUrl: canvas.toDataURL("image/png"), width: size.x, height: size.y };
    } catch (err) {
      throw new CodlookChartError(
        ErrorCodes.EXPORT_FAILED,
        'Map export blocked: the tile server does not allow cross-origin canvas reads (CORS); use a CORS-enabled tile provider or tiles: "none"',
        { cause: err },
      );
    }
  }

  destroy() {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    this.layerHandles.clear();
    this.layersControl = null;
    this.container = null;
  }
}
