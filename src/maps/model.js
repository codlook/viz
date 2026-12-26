// Pure map model: turns a spec plus rows (and resolved GeoJSON) into provider-independent
// layer models. No DOM, no Leaflet, so every join/scale/bounds rule is unit-tested in Deno.

import { foldCase } from "../core/data/filter.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { DEFAULT_LOCALE, formatValue, isDecimalLike } from "../core/format.js";
import { translate } from "../core/i18n.js";
import { safeGet } from "../core/safe.js";
import { MESSAGES } from "./messages.js";

/** @typedef {[number, number]} LatLng */
/** @typedef {{ type: "Feature", properties: Record<string, any>, geometry: any, id?: string|number }} Feature */
/** @typedef {{ type: "FeatureCollection", features: Feature[], name?: string }} FeatureCollection */

/**
 * @typedef {Object} PointModel
 * @property {number} lat
 * @property {number} lng
 * @property {number} index Row index within the layer's rows.
 * @property {string} label
 * @property {number|null} value
 * @property {string} [color]
 * @property {number} [radius]
 * @property {string} [category]
 */

/**
 * @typedef {Object} ScaleStep
 * @property {number} from
 * @property {number} to
 * @property {string} color
 * @property {string} label
 */

/**
 * @typedef {Object} ScaleModel
 * @property {"quantize"|"quantile"|"linear"} type
 * @property {number} min
 * @property {number} max
 * @property {string[]} colors
 * @property {ScaleStep[]} steps
 * @property {string} nullColor
 * @property {(v: number|null|undefined) => string} colorFor
 */

/**
 * @typedef {Object} LegendItem
 * @property {string} color
 * @property {string} label
 */
/**
 * @typedef {Object} LegendModel
 * @property {string} title
 * @property {"steps"|"categories"|"sizes"} kind
 * @property {LegendItem[]} items
 */

/**
 * @typedef {Object} LayerModel
 * @property {"points"|"heat"|"paths"|"geojson"|"choropleth"} kind
 * @property {string} id
 * @property {string} name
 * @property {boolean} visible
 * @property {Record<string, any>} spec Original layer spec (styles, templates).
 * @property {Record<string, unknown>[]} rows Rows that produced the layer (for popups/events).
 * @property {PointModel[]} [points]
 * @property {"markers"|"cluster"|"circles"} [mode]
 * @property {[number, number, number][]} [heat] [lat, lng, weight]
 * @property {{ latlngs: LatLng[], row: Record<string, unknown>|null, closed: boolean, color?: string, label: string }[]} [paths]
 * @property {FeatureCollection} [geo]
 * @property {ScaleModel} [scale]
 * @property {LegendModel|null} [legend]
 * @property {{ key: string, name: string, filterValue: string, value: number|null, text: string, color: string, rows: Record<string, unknown>[] }[]} [regions]
 * @property {string[]} [unmatchedKeys] Row keys with no feature (choropleth).
 * @property {[LatLng, LatLng]|null} bounds
 */

/**
 * @typedef {Object} MapModel
 * @property {LatLng|null} center
 * @property {number|null} zoom
 * @property {[LatLng, LatLng]|null} bounds
 * @property {boolean} fit
 * @property {{ url: string, attribution: string, subdomains?: string, maxZoom?: number }|null} tiles
 * @property {LayerModel[]} layers
 * @property {LegendModel|null} legend
 * @property {number} count Rows mapped to geometry.
 */

export const TILE_PRESETS = Object.freeze({
  osm: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  "osm-de": {
    url: "https://tile.openstreetmap.de/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 18,
  },
});

export const TURKEY_CENTER = /** @type {LatLng} */ ([39.0, 35.3]);

/**
 * Resolves the tile layer spec: preset name, "none"/null, or custom object.
 * @param {unknown} tiles * @returns {MapModel["tiles"]}
 */
export function resolveTiles(tiles) {
  if (tiles === null || tiles === "none" || tiles === false) return null;
  if (tiles === undefined || tiles === "auto") return TILE_PRESETS.osm;
  if (typeof tiles === "string") {
    const preset = /** @type {Record<string, MapModel["tiles"]>} */ (TILE_PRESETS)[tiles];
    if (!preset) {
      throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Unknown tile preset "${tiles}"`);
    }
    return preset;
  }
  const t = /** @type {Record<string, any>} */ (tiles);
  if (typeof t.url !== "string" || !/^https?:\/\//i.test(t.url)) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "tiles.url must be an http(s) template");
  }
  return {
    url: t.url,
    attribution: typeof t.attribution === "string" ? t.attribution : "",
    subdomains: typeof t.subdomains === "string" ? t.subdomains : undefined,
    maxZoom: typeof t.maxZoom === "number" ? t.maxZoom : undefined,
  };
}

/**
 * Parses a coordinate; accepts numbers and numeric strings (also "41,01" decimal comma).
 * @param {unknown} v
 * @returns {number|null}
 */
export function toCoord(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (isDecimalLike(v)) return Number(v.toFixed());
  if (typeof v === "string") {
    const s = v.trim().replace(",", ".");
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * [lat, lng] for a row or null when either coordinate is missing/out of range.
 * @param {Record<string, unknown>} row
 * @param {string} latField
 * @param {string} lngField
 * @returns {LatLng|null}
 */
export function toLatLng(row, latField, lngField) {
  const lat = toCoord(safeGet(row, latField));
  const lng = toCoord(safeGet(row, lngField));
  if (lat === null || lng === null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return [lat, lng];
}

/**
 * Bounding box of a list of coordinates.
 * @param {LatLng[]} latlngs
 * @returns {[LatLng, LatLng]|null}
 */
export function computeBounds(latlngs) {
  if (!latlngs.length) return null;
  let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
  for (const [lat, lng] of latlngs) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  return [[minLat, minLng], [maxLat, maxLng]];
}

/**
 * Union of bounds.
 * @param {([LatLng, LatLng]|null)[]} list
 * @returns {[LatLng, LatLng]|null}
 */
export function unionBounds(list) {
  /** @type {LatLng[]} */
  const pts = [];
  for (const b of list) if (b) pts.push(b[0], b[1]);
  return computeBounds(pts);
}

/**
 * Bounds of a GeoJSON geometry/feature/collection.
 * @param {any} geo
 * @returns {[LatLng, LatLng]|null}
 */
export function geoBounds(geo) {
  /** @type {LatLng[]} */
  const pts = [];
  /** @param {any} coords */
  const walk = (coords) => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number") {
      pts.push([coords[1], coords[0]]);
      return;
    }
    for (const c of coords) walk(c);
  };
  /** @param {any} g */
  const visit = (g) => {
    if (!g) return;
    if (g.type === "FeatureCollection") g.features.forEach(visit);
    else if (g.type === "Feature") visit(g.geometry);
    else if (g.type === "GeometryCollection") g.geometries.forEach(visit);
    else walk(g.coordinates);
  };
  visit(geo);
  return computeBounds(pts);
}

// ---- colours ---------------------------------------------------------------

/**
 * @param {string} hex
 * @returns {[number, number, number]}
 */
export function hexToRgb(hex) {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = Number.parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n) || h.length < 6) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Invalid colour "${hex}"`);
  }
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** @param {[number, number, number]} rgb */
export function rgbToHex([r, g, b]) {
  return "#" +
    [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0"))
      .join("");
}

/**
 * Linear mix of two hex colours, t in [0, 1].
 * @param {string} a
 * @param {string} b
 * @param {number} t
 */
export function mixColors(a, b, t) {
  const ca = hexToRgb(a), cb = hexToRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex([
    ca[0] + (cb[0] - ca[0]) * k,
    ca[1] + (cb[1] - ca[1]) * k,
    ca[2] + (cb[2] - ca[2]) * k,
  ]);
}

/**
 * n-step ramp from a light tint to the base colour.
 * @param {string} base
 * @param {number} n
 * @param {{ from?: string, dark?: boolean }} [opts]
 */
export function ramp(base, n, opts = {}) {
  const from = opts.from ?? (opts.dark ? "#262626" : "#eff6ff");
  const steps = Math.max(2, n);
  return Array.from(
    { length: steps },
    (_, i) => mixColors(from, base, 0.15 + (0.85 * i) / (steps - 1)),
  );
}

/**
 * @param {unknown} v
 * @returns {number|null}
 */
export function toNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (isDecimalLike(v)) return Number(v.toFixed());
  if (typeof v === "string") {
    const n = Number(v.trim().replace(/\s/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Builds a colour scale for numeric values.
 * @param {(number|null)[]} values
 * @param {Record<string, any>|undefined} spec scale spec
 * @param {{ colors: string[], locale?: string, format?: unknown }} defaults
 * @returns {ScaleModel}
 */
export function buildScale(values, spec, defaults) {
  const type = /** @type {ScaleModel["type"]} */ (spec?.type ?? "quantize");
  const nums = values.filter((v) => v !== null && v !== undefined && Number.isFinite(v)).map(Number)
    .sort((a, b) => a - b);
  const colors = Array.isArray(spec?.colors) && spec.colors.length >= 2
    ? spec.colors.map(String)
    : (spec?.steps
      ? ramp(defaults.colors[defaults.colors.length - 1], spec.steps, { from: defaults.colors[0] })
      : defaults.colors);
  const stepCount = typeof spec?.steps === "number" ? spec.steps : colors.length;
  const min = typeof spec?.min === "number" ? spec.min : (nums.length ? nums[0] : 0);
  const max = typeof spec?.max === "number" ? spec.max : (nums.length ? nums[nums.length - 1] : 0);
  const nullColor = typeof spec?.nullColor === "string" ? spec.nullColor : "#cbd5e1";
  const fmt = (/** @type {number} */ v) =>
    formatValue(v, defaults.format ?? { type: "number", precision: 0 }, {
      locale: defaults.locale,
    });

  /** @type {number[]} thresholds between bins (length stepCount - 1) */
  let cuts = [];
  if (type === "quantile" && nums.length) {
    for (let i = 1; i < stepCount; i++) {
      const pos = (i / stepCount) * (nums.length - 1);
      const lo = Math.floor(pos), hi = Math.ceil(pos);
      cuts.push(nums[lo] + (nums[hi] - nums[lo]) * (pos - lo));
    }
  } else {
    for (let i = 1; i < stepCount; i++) cuts.push(min + ((max - min) * i) / stepCount);
  }
  cuts = cuts.map((c) => Number.isFinite(c) ? c : min);

  /** @param {number} i */
  const colorAt = (i) => {
    if (colors.length === stepCount) return colors[i];
    const t = stepCount <= 1 ? 1 : i / (stepCount - 1);
    const pos = t * (colors.length - 1);
    const lo = Math.floor(pos), hi = Math.min(colors.length - 1, lo + 1);
    return mixColors(colors[lo], colors[hi], pos - lo);
  };
  /** @type {ScaleStep[]} */
  const steps = [];
  for (let i = 0; i < stepCount; i++) {
    const from = i === 0 ? min : cuts[i - 1];
    const to = i === stepCount - 1 ? max : cuts[i];
    steps.push({ from, to, color: colorAt(i), label: `${fmt(from)} – ${fmt(to)}` });
  }

  /** @param {number|null|undefined} v */
  const colorFor = (v) => {
    if (v === null || v === undefined || !Number.isFinite(v)) return nullColor;
    if (type === "linear") {
      if (max === min) return colors[colors.length - 1];
      const t = Math.max(0, Math.min(1, (v - min) / (max - min)));
      const pos = t * (colors.length - 1);
      const lo = Math.floor(pos), hi = Math.min(colors.length - 1, lo + 1);
      return mixColors(colors[lo], colors[hi], pos - lo);
    }
    let i = 0;
    while (i < cuts.length && v > cuts[i]) i++;
    return steps[Math.min(i, steps.length - 1)].color;
  };
  return { type, min, max, colors, steps, nullColor, colorFor };
}

/**
 * Normalises a region key: Turkish case folding, diacritics removed, non-alphanumerics dropped.
 * "İzmir", "IZMIR", "izmir " and "Izmır" all map to "izmir". Numbers keep their digits ("35").
 * @param {unknown} v
 */
export function geoKey(v) {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? String(v) : foldCase(String(v));
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(
    /[^a-z0-9]/g,
    "",
  );
}

/**
 * Groups rows by key and aggregates valueField.
 * @param {Record<string, unknown>[]} rows
 * @param {string} keyField
 * @param {string|undefined} valueField
 * @param {string} fn sum | avg | count | min | max
 * @returns {Map<string, { value: number|null, rows: Record<string, unknown>[], raw: unknown }>}
 */
export function aggregateByKey(rows, keyField, valueField, fn = "sum") {
  /** @type {Map<string, { value: number|null, rows: Record<string, unknown>[], raw: unknown, nums: number[] }>} */
  const groups = new Map();
  for (const row of rows) {
    const raw = safeGet(row, keyField);
    const key = geoKey(raw);
    if (!key) continue;
    let g = groups.get(key);
    if (!g) {
      g = { value: null, rows: [], raw, nums: [] };
      groups.set(key, g);
    }
    g.rows.push(row);
    const n = valueField ? toNumber(safeGet(row, valueField)) : 1;
    if (n !== null) g.nums.push(n);
  }
  /** @type {Map<string, { value: number|null, rows: Record<string, unknown>[], raw: unknown }>} */
  const out = new Map();
  for (const [key, g] of groups) {
    let value = null;
    if (fn === "count") value = valueField ? g.nums.length : g.rows.length;
    else if (g.nums.length) {
      if (fn === "sum") value = g.nums.reduce((a, b) => a + b, 0);
      else if (fn === "avg") value = g.nums.reduce((a, b) => a + b, 0) / g.nums.length;
      else if (fn === "min") value = Math.min(...g.nums);
      else if (fn === "max") value = Math.max(...g.nums);
      else {throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          `Unknown choropleth aggregate "${fn}"`,
        );}
    }
    out.set(key, { value, rows: g.rows, raw: g.raw });
  }
  return out;
}

/**
 * Joins rows onto a FeatureCollection and colours it. Feature properties get `lc` with
 * { key, name, value, text, color, matched }.
 * @param {FeatureCollection} geo
 * @param {Record<string, unknown>[]} rows
 * @param {Record<string, any>} layer choropleth layer spec
 * @param {{ colors: string[], locale?: string }} defaults
 */
export function joinChoropleth(geo, rows, layer, defaults) {
  if (!geo || geo.type !== "FeatureCollection" || !Array.isArray(geo.features)) {
    throw new CodlookVizError(
      ErrorCodes.SCHEMA_INVALID,
      "choropleth.geo must be a FeatureCollection",
    );
  }
  const keyProperty = layer.keyProperty ?? "name";
  const nameProperty = layer.nameProperty ?? "name";
  const keyField = layer.keyField;
  if (typeof keyField !== "string") {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "choropleth layer needs keyField");
  }
  const groups = aggregateByKey(rows, keyField, layer.valueField, layer.aggregate ?? "sum");
  const format = layer.format ?? (layer.valueField ? "number" : "integer");
  const scale = buildScale([...groups.values()].map((g) => g.value), layer.scale, {
    ...defaults,
    format,
  });
  const matched = new Set();
  /** @type {NonNullable<LayerModel["regions"]>} */
  const regions = [];
  const features = geo.features.map((f) => {
    const props = f.properties ?? {};
    const key = geoKey(props[keyProperty]);
    const name = String(props[nameProperty] ?? props[keyProperty] ?? "");
    const g = groups.get(key);
    if (g) matched.add(key);
    const value = g ? g.value : null;
    const text = value === null ? "" : formatValue(value, format, { locale: defaults.locale });
    const color = scale.colorFor(value);
    const filterValue = g ? String(g.raw) : name;
    regions.push({ key, name, filterValue, value, text, color, rows: g ? g.rows : [] });
    return {
      ...f,
      properties: {
        ...props,
        lc: { key, name, filterValue, value, text, color, matched: Boolean(g) },
      },
    };
  });
  const unmatchedKeys = [...groups.keys()].filter((k) => !matched.has(k));
  return {
    geo: /** @type {FeatureCollection} */ ({ type: "FeatureCollection", features }),
    scale,
    regions,
    unmatchedKeys,
  };
}

/**
 * Categorical colours: one palette entry per distinct value, insertion order.
 * @param {unknown[]} values
 * @param {string[]} palette
 * @returns {Map<string, string>}
 */
export function categoryColors(values, palette) {
  /** @type {Map<string, string>} */
  const out = new Map();
  for (const v of values) {
    const k = v === null || v === undefined ? "" : String(v);
    if (!out.has(k)) out.set(k, palette[out.size % palette.length]);
  }
  return out;
}

/**
 * Normalises `layers`: top-level latField/lngField shorthand becomes one markers layer.
 * @param {Record<string, any>} spec
 * @returns {Record<string, any>[]}
 */
export function layerSpecs(spec) {
  if (Array.isArray(spec.layers) && spec.layers.length) return spec.layers;
  if (spec.latField && spec.lngField) {
    const { latField, lngField, valueField, labelField, popup, tooltip, format } = spec;
    return [{
      type: "markers",
      latField,
      lngField,
      valueField,
      labelField,
      popup,
      tooltip,
      format,
    }];
  }
  return [];
}

/**
 * Builds the layer models.
 * @param {Record<string, any>} spec map spec
 * @param {Record<string, unknown>[]} allRows
 * @param {{ palette: string[], primary: string, locale?: string, geo?: Record<number, FeatureCollection>, dark?: boolean }} opts
 * @returns {MapModel}
 */
export function buildMapModel(spec, allRows, opts) {
  const palette = opts.palette.length
    ? opts.palette
    : ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed"];
  const specs = layerSpecs(spec);
  /** @type {LayerModel[]} */
  const layers = [];
  let count = 0;
  specs.forEach((layer, index) => {
    const rows = Array.isArray(layer.data)
      ? /** @type {Record<string, unknown>[]} */ (layer.data)
      : allRows;
    const id = typeof layer.id === "string" ? layer.id : `layer-${index}`;
    const name = typeof layer.name === "string"
      ? layer.name
      : defaultLayerName(layer.type, index, opts.locale);
    const base = { id, name, visible: layer.visible !== false, spec: layer, rows };
    switch (layer.type) {
      case "markers":
      case "cluster":
      case "circles": {
        const points = pointModels(rows, layer, palette, opts.primary);
        count += points.length;
        layers.push({
          ...base,
          kind: "points",
          mode: layer.type,
          points,
          bounds: computeBounds(points.map((p) => [p.lat, p.lng])),
          legend: pointLegend(layer, points, palette, name, opts.locale),
        });
        break;
      }
      case "heat": {
        const lat = layer.latField ?? "lat", lng = layer.lngField ?? "lng";
        /** @type {[number, number, number][]} */
        const heat = [];
        rows.forEach((row) => {
          const ll = toLatLng(row, lat, lng);
          if (!ll) return;
          const w = layer.valueField ? toNumber(safeGet(row, layer.valueField)) : 1;
          heat.push([ll[0], ll[1], w ?? 0]);
        });
        count += heat.length;
        layers.push({
          ...base,
          kind: "heat",
          heat,
          bounds: computeBounds(heat.map((h) => [h[0], h[1]])),
          legend: null,
        });
        break;
      }
      case "polylines":
      case "polygons": {
        const paths = pathModels(rows, layer, palette);
        count += paths.length;
        layers.push({
          ...base,
          kind: "paths",
          paths,
          bounds: computeBounds(paths.flatMap((p) => p.latlngs)),
          legend: null,
        });
        break;
      }
      case "geojson": {
        const geo = opts.geo?.[index];
        if (!geo) {
          throw new CodlookVizError(
            ErrorCodes.SCHEMA_INVALID,
            `geojson layer ${index}: geo not resolved`,
          );
        }
        count += geo.features?.length ?? 0;
        layers.push({ ...base, kind: "geojson", geo, bounds: geoBounds(geo), legend: null });
        break;
      }
      case "choropleth": {
        const geo = opts.geo?.[index];
        if (!geo) {
          throw new CodlookVizError(
            ErrorCodes.SCHEMA_INVALID,
            `choropleth layer ${index}: geo not resolved`,
          );
        }
        const joined = joinChoropleth(geo, rows, layer, {
          colors: ramp(opts.primary, layer.scale?.steps ?? 5, { dark: opts.dark }),
          locale: opts.locale,
        });
        count += joined.regions.filter((r) => r.value !== null).length;
        layers.push({
          ...base,
          kind: "choropleth",
          geo: joined.geo,
          scale: joined.scale,
          regions: joined.regions,
          unmatchedKeys: joined.unmatchedKeys,
          bounds: geoBounds(joined.geo),
          legend: {
            title: name,
            kind: "steps",
            items: joined.scale.steps.map((s) => ({ color: s.color, label: s.label })),
          },
        });
        break;
      }
      default:
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          `Unknown map layer type "${layer.type}"`,
        );
    }
  });
  const center = Array.isArray(spec.center) && spec.center.length === 2
    ? /** @type {LatLng} */ ([spec.center[0], spec.center[1]])
    : null;
  const bounds = unionBounds(layers.map((l) => l.bounds));
  const legendSpec = spec.legend === false
    ? { show: false }
    : (spec.legend === true || spec.legend === undefined ? {} : spec.legend);
  const firstLegend = layers.find((l) => l.legend)?.legend ?? null;
  const legend = legendSpec.show === false
    ? null
    : (firstLegend && legendSpec.title ? { ...firstLegend, title: legendSpec.title } : firstLegend);
  return {
    center,
    zoom: typeof spec.zoom === "number" ? spec.zoom : null,
    bounds,
    fit: spec.fit ?? !center,
    tiles: resolveTiles(spec.tiles),
    layers,
    legend,
    count,
  };
}

/**
 * @param {string} type
 * @param {number} index
 * @param {string} [locale]
 */
function defaultLayerName(type, index, locale = DEFAULT_LOCALE) {
  const key = `layer.${type}`;
  if (!(key in MESSAGES.tr)) return translate(MESSAGES, locale, "layer", { n: index + 1 });
  const name = translate(MESSAGES, locale, key);
  return index ? `${name} ${index + 1}` : name;
}

/**
 * @param {Record<string, unknown>[]} rows
 * @param {Record<string, any>} layer
 * @param {string[]} palette
 * @param {string} primary
 * @returns {PointModel[]}
 */
function pointModels(rows, layer, palette, primary) {
  const lat = layer.latField ?? "lat", lng = layer.lngField ?? "lng";
  const cats = layer.colorField
    ? categoryColors(rows.map((r) => safeGet(r, layer.colorField)), palette)
    : null;
  /** @type {PointModel[]} */
  const points = [];
  rows.forEach((row, index) => {
    const ll = toLatLng(row, lat, lng);
    if (!ll) return;
    const value = layer.valueField ? toNumber(safeGet(row, layer.valueField)) : null;
    const label = layer.labelField ? String(safeGet(row, layer.labelField) ?? "") : "";
    const category = layer.colorField ? String(safeGet(row, layer.colorField) ?? "") : undefined;
    points.push({
      lat: ll[0],
      lng: ll[1],
      index,
      label,
      value,
      category,
      color: cats && category !== undefined
        ? cats.get(category)
        : (typeof layer.color === "string" ? layer.color : primary),
    });
  });
  if (layer.sizeField) {
    const sizes = rows.map((r) => toNumber(safeGet(r, layer.sizeField)));
    const nums = points.map((p) => sizes[p.index]).filter((s) => s !== null).map(Number);
    const min = Math.min(...nums), max = Math.max(...nums);
    const rMin = layer.minRadius ?? 4, rMax = layer.maxRadius ?? 24;
    for (const p of points) {
      const s = sizes[p.index];
      p.radius = s === null || max === min
        ? rMin
        : rMin + Math.sqrt((s - min) / (max - min)) * (rMax - rMin);
    }
  }
  return points;
}

/**
 * @param {Record<string, any>} layer
 * @param {PointModel[]} points
 * @param {string[]} palette
 * @param {string} name
 * @param {string} [locale]
 * @returns {LegendModel|null}
 */
function pointLegend(layer, points, palette, name, locale = DEFAULT_LOCALE) {
  if (!layer.colorField) return null;
  const cats = categoryColors(points.map((p) => p.category), palette);
  return {
    title: typeof layer.legendTitle === "string" ? layer.legendTitle : name,
    kind: "categories",
    items: [...cats].map(([label, color]) => ({
      label: label || translate(MESSAGES, locale, "blank"),
      color,
    })),
  };
}

/**
 * Paths from a `pathField` ([[lat, lng], ...] per row) or from grouped point rows.
 * @param {Record<string, unknown>[]} rows
 * @param {Record<string, any>} layer
 * @param {string[]} palette
 * @returns {NonNullable<LayerModel["paths"]>}
 */
function pathModels(rows, layer, palette) {
  const closed = layer.type === "polygons";
  /** @type {NonNullable<LayerModel["paths"]>} */
  const paths = [];
  const label = (/** @type {Record<string, unknown>|null} */ row, /** @type {string} */ fallback) =>
    layer.labelField && row ? String(safeGet(row, layer.labelField) ?? fallback) : fallback;
  if (layer.pathField) {
    rows.forEach((row, i) => {
      const raw = safeGet(row, layer.pathField);
      if (!Array.isArray(raw)) return;
      /** @type {LatLng[]} */
      const latlngs = [];
      for (const pt of raw) {
        if (!Array.isArray(pt)) continue;
        const la = toCoord(pt[0]), ln = toCoord(pt[1]);
        if (la !== null && ln !== null) latlngs.push([la, ln]);
      }
      if (latlngs.length < 2) return;
      paths.push({
        latlngs,
        row,
        closed,
        color: typeof layer.color === "string" ? layer.color : palette[i % palette.length],
        label: label(row, `#${i + 1}`),
      });
    });
    return paths;
  }
  const lat = layer.latField ?? "lat", lng = layer.lngField ?? "lng";
  /** @type {Map<string, { rows: Record<string, unknown>[], latlngs: LatLng[] }>} */
  const groups = new Map();
  const ordered = layer.orderField
    ? rows.slice().sort((a, b) => {
      const x = /** @type {any} */ (safeGet(a, layer.orderField));
      const y = /** @type {any} */ (safeGet(b, layer.orderField));
      return x < y ? -1 : x > y ? 1 : 0;
    })
    : rows;
  for (const row of ordered) {
    const ll = toLatLng(row, lat, lng);
    if (!ll) continue;
    const k = layer.groupField ? String(safeGet(row, layer.groupField) ?? "") : "";
    let g = groups.get(k);
    if (!g) {
      g = { rows: [], latlngs: [] };
      groups.set(k, g);
    }
    g.rows.push(row);
    g.latlngs.push(ll);
  }
  let i = 0;
  for (const [k, g] of groups) {
    if (g.latlngs.length >= 2) {
      paths.push({
        latlngs: g.latlngs,
        row: g.rows[0],
        closed,
        color: typeof layer.color === "string" ? layer.color : palette[i % palette.length],
        label: k || label(g.rows[0], `#${i + 1}`),
      });
    }
    i++;
  }
  return paths;
}

/**
 * Export-friendly summary of a map model (no geometry blobs).
 * @param {MapModel} model
 */
export function summarize(model) {
  return {
    count: model.count,
    bounds: model.bounds,
    layers: model.layers.map((l) => ({
      id: l.id,
      name: l.name,
      kind: l.kind,
      items: l.points?.length ?? l.heat?.length ?? l.paths?.length ?? l.regions?.length ??
        l.geo?.features.length ?? 0,
      unmatchedKeys: l.unmatchedKeys,
    })),
  };
}
