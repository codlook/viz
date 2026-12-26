// ECharts geo adapter: tile-less choropleth/scatter rendering. Useful for offline PDF reports
// and dashboards without a tile provider. Supports choropleth, points and paths layers.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { loadVendor } from "../core/vendor.js";

/** @typedef {import("./model.js").MapModel} MapModel */
/** @typedef {import("./component.js").AdapterOptions} AdapterOptions */

/** @type {any} */
let echartsLib = null;
const registered = new Map();

export async function ensureECharts() {
  if (!echartsLib) echartsLib = await loadVendor("echarts/echarts.esm.min.mjs");
  return echartsLib;
}

/** @param {any} lib */
export function useECharts(lib) {
  echartsLib = lib;
}

/**
 * Registers a FeatureCollection under a stable name (ECharts matches `properties.name`).
 * @param {import("./model.js").FeatureCollection} geo
 * @param {string} nameProperty
 */
function registerGeo(geo, nameProperty) {
  const key = `${nameProperty}:${geo.name ?? ""}:${geo.features.length}:${
    JSON.stringify(geo.features[0]?.properties ?? {})
  }`;
  let name = registered.get(key);
  if (name) return name;
  name = `cc-geo-${registered.size + 1}`;
  const copy = {
    type: "FeatureCollection",
    features: geo.features.map((f) => ({
      ...f,
      properties: {
        ...f.properties,
        name: String(f.properties?.[nameProperty] ?? f.properties?.name ?? ""),
      },
    })),
  };
  echartsLib.registerMap(name, copy);
  registered.set(key, name);
  return name;
}

export class EChartsGeoAdapter {
  /** @type {any} */
  chart = null;
  /** @type {HTMLElement|null} */
  container = null;
  /** @type {Record<string, any>} */
  option = {};

  /**
   * @param {HTMLElement} container
   * @param {MapModel} model
   * @param {AdapterOptions} opts
   */
  render(container, model, opts) {
    if (!echartsLib) {
      throw new CodlookChartError(ErrorCodes.COMPONENT_FAILED, "ECharts is not loaded");
    }
    this.destroy();
    this.container = container;
    const choropleth = model.layers.find((l) => l.kind === "choropleth" && l.geo);
    const geoLayer = choropleth ?? model.layers.find((l) => l.kind === "geojson" && l.geo);
    if (!geoLayer?.geo) {
      throw new CodlookChartError(
        ErrorCodes.SCHEMA_INVALID,
        'provider "echarts" needs a choropleth or geojson layer for the base map',
      );
    }
    const nameProp = geoLayer.spec.nameProperty ?? geoLayer.spec.keyProperty ?? "name";
    const mapName = registerGeo(geoLayer.geo, nameProp);
    const textColor = opts.dark ? "#e2e8f0" : "#0f172a";
    /** @type {any[]} */
    const series = [];
    for (const layer of model.layers) {
      if (!layer.visible) continue;
      if (layer.kind === "choropleth") {
        series.push({
          type: "map",
          name: layer.name,
          map: mapName,
          roam: opts.spec.roam !== false,
          selectedMode: false,
          label: { show: false },
          emphasis: {
            label: { show: true, color: textColor },
            itemStyle: { areaColor: undefined, borderColor: "#0f172a", borderWidth: 1.5 },
          },
          itemStyle: {
            borderColor: layer.spec.color ?? "#ffffff",
            borderWidth: layer.spec.weight ?? 1,
          },
          data: (layer.regions ?? []).map((r) => ({
            name: r.name,
            value: r.value ?? undefined,
            itemStyle: { areaColor: r.color },
            lc: r,
          })),
          tooltip: {
            formatter: (/** @type {any} */ p) => {
              const r = p.data?.lc;
              if (!r) return p.name;
              if (layer.spec.tooltip) {
                return opts.template(layer.spec.tooltip, {
                  name: r.name,
                  value: r.value,
                  text: r.text,
                  rows: r.rows,
                }) ?? "";
              }
              return `${r.name}: ${r.value === null ? "–" : r.text}`;
            },
          },
        });
      } else if (layer.kind === "geojson") {
        series.push({
          type: "map",
          name: layer.name,
          map: mapName,
          roam: opts.spec.roam !== false,
          itemStyle: { areaColor: "#e2e8f0", borderColor: "#fff" },
          data: [],
        });
      } else if (layer.kind === "points") {
        series.push({
          type: "scatter",
          coordinateSystem: "geo",
          name: layer.name,
          symbolSize: (/** @type {any[]} */ v) => v[3] ?? layer.spec.radius ?? 8,
          itemStyle: {
            color: layer.spec.color ?? opts.primary,
            borderColor: "#fff",
            borderWidth: 1,
          },
          data: (layer.points ?? []).map((p) => ({
            value: [p.lng, p.lat, p.value, p.radius ? p.radius * 1.5 : undefined],
            name: p.label,
            itemStyle: p.color ? { color: p.color } : undefined,
            lc: p,
          })),
          tooltip: {
            formatter: (/** @type {any} */ p) =>
              p.data?.lc?.label
                ? `${p.data.lc.label}${
                  p.data.lc.value !== null
                    ? ": " + opts.formatValue(p.data.lc.value, layer.spec.format)
                    : ""
                }`
                : "",
          },
        });
      } else if (layer.kind === "paths") {
        series.push({
          type: "lines",
          coordinateSystem: "geo",
          name: layer.name,
          polyline: true,
          lineStyle: { width: layer.spec.weight ?? 2, opacity: layer.spec.opacity ?? 0.8 },
          data: (layer.paths ?? []).map((p) => ({
            coords: p.latlngs.map(([lat, lng]) => [lng, lat]),
            lineStyle: { color: p.color },
            name: p.label,
          })),
        });
      } else {
        throw new CodlookChartError(
          ErrorCodes.SCHEMA_INVALID,
          `provider "echarts" does not support "${layer.spec.type}" layers (use provider "leaflet")`,
        );
      }
    }
    const hasGeoSeries = series.some((s) => s.type !== "map");
    this.option = {
      backgroundColor: "transparent",
      textStyle: { color: textColor },
      tooltip: {
        trigger: "item",
        backgroundColor: opts.dark ? "#1e293b" : "#fff",
        borderColor: opts.dark ? "#334155" : "#e2e8f0",
        textStyle: { color: textColor },
      },
      geo: hasGeoSeries
        ? {
          map: mapName,
          roam: opts.spec.roam !== false,
          itemStyle: { areaColor: "transparent", borderColor: "transparent" },
          emphasis: { disabled: true },
          silent: true,
        }
        : undefined,
      series,
      animation: false,
    };
    this.chart = echartsLib.init(container, null, { renderer: "canvas" });
    this.chart.setOption(this.option, { notMerge: true });
    this.chart.on("click", (/** @type {any} */ p) => {
      const lc = p.data?.lc;
      if (!lc) return;
      if (p.seriesType === "map") {
        opts.onClick({
          kind: "region",
          layer: p.seriesName,
          key: lc.filterValue,
          name: lc.name,
          label: lc.name,
          value: lc.value,
          rows: lc.rows,
        });
      } else {
        opts.onClick({
          kind: "point",
          layer: p.seriesName,
          row: lc.row ?? null,
          lat: lc.lat,
          lng: lc.lng,
          label: lc.label,
          value: lc.value,
          key: lc.label,
        });
      }
    });
  }

  /**
   * @param {string} _id
   * @param {boolean} _visible
   */
  setLayerVisible(_id, _visible) {
    throw new CodlookChartError(
      ErrorCodes.COMPONENT_FAILED,
      'Layer toggling needs a re-render with provider "echarts"',
    );
  }

  getView() {
    return { center: /** @type {[number, number]} */ ([0, 0]), zoom: 0 };
  }

  resize() {
    this.chart?.resize();
  }

  /** @returns {Promise<{ dataUrl: string, width: number, height: number }>} */
  exportImage() {
    if (!this.chart) throw new CodlookChartError(ErrorCodes.EXPORT_FAILED, "Map is not rendered");
    return Promise.resolve({
      dataUrl: this.chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#fff" }),
      width: this.chart.getWidth(),
      height: this.chart.getHeight(),
    });
  }

  destroy() {
    this.chart?.dispose();
    this.chart = null;
    this.container = null;
  }
}
