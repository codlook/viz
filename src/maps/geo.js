// GeoJSON sources: built-in data shipped with the library, http(s) URLs, or inline objects.
// Results are cached per URL/name so several layers (or re-renders) share one download.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { assertRequestUrl } from "../core/sanitize.js";

/** @typedef {import("./model.js").FeatureCollection} FeatureCollection */

export const BUILTIN_GEO = Object.freeze({
  "turkey-provinces": new URL("./data/turkey-provinces.json", import.meta.url).href,
});

/** @type {Map<string, Promise<FeatureCollection>>} */
const cache = new Map();

/**
 * Accepts FeatureCollection, Feature or bare Geometry and returns a FeatureCollection.
 * @param {any} geo
 * @param {string} [label]
 * @returns {FeatureCollection}
 */
export function toFeatureCollection(geo, label = "geo") {
  if (!geo || typeof geo !== "object") {
    throw new CodlookChartError(ErrorCodes.SCHEMA_INVALID, `${label}: not a GeoJSON object`);
  }
  if (geo.type === "FeatureCollection") {
    if (!Array.isArray(geo.features)) {
      throw new CodlookChartError(ErrorCodes.SCHEMA_INVALID, `${label}: features missing`);
    }
    return geo;
  }
  if (geo.type === "Feature") return { type: "FeatureCollection", features: [geo] };
  if (typeof geo.type === "string" && (geo.coordinates || geo.geometries)) {
    return {
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: {}, geometry: geo }],
    };
  }
  throw new CodlookChartError(
    ErrorCodes.SCHEMA_INVALID,
    `${label}: unsupported GeoJSON type "${geo.type}"`,
  );
}

/**
 * @param {unknown} ref built-in name, URL or object
 * @param {{ signal?: AbortSignal, fetch?: typeof fetch }} [opts]
 * @returns {Promise<FeatureCollection>}
 */
export function resolveGeo(ref, opts = {}) {
  if (ref && typeof ref === "object") return Promise.resolve(toFeatureCollection(ref));
  if (typeof ref !== "string" || !ref) {
    return Promise.reject(
      new CodlookChartError(
        ErrorCodes.SCHEMA_INVALID,
        "geo: expected a name, URL or GeoJSON object",
      ),
    );
  }
  const builtin = /** @type {Record<string, string>} */ (BUILTIN_GEO)[ref];
  const url = builtin ?? ref;
  if (!builtin) {
    try {
      assertRequestUrl(url, "geo");
    } catch (err) {
      return Promise.reject(err);
    }
  }
  let p = cache.get(url);
  if (!p) {
    const f = opts.fetch ?? globalThis.fetch;
    p = f(url, { signal: opts.signal }).then(async (res) => {
      if (!res.ok) {
        throw new CodlookChartError(
          ErrorCodes.DATASOURCE_FAILED,
          `geo: ${res.status} ${res.statusText} for ${url}`,
        );
      }
      return toFeatureCollection(await res.json(), url);
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** Clears the download cache (tests). */
export function clearGeoCache() {
  cache.clear();
}
