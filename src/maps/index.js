// Map engine entry. Loads the vendored Leaflet build and stylesheet once; the ECharts geo
// provider and the marker-cluster plugin load on first use.

import { loadVendor, loadVendorStyle } from "../core/vendor.js";
import { MapComponent } from "./component.js";
import { useLeaflet } from "./leaflet-adapter.js";
import { schema } from "./schema.js";

export { MapComponent } from "./component.js";
export { EChartsGeoAdapter, ensureECharts } from "./echarts-adapter.js";
export { BUILTIN_GEO, clearGeoCache, resolveGeo, toFeatureCollection } from "./geo.js";
export { createHeatLayer, DEFAULT_GRADIENT, gradientLookup, gridMerge } from "./heat.js";
export { ensureCluster, getLeaflet, LeafletAdapter, useLeaflet } from "./leaflet-adapter.js";
export {
  aggregateByKey,
  buildMapModel,
  buildScale,
  categoryColors,
  computeBounds,
  geoBounds,
  geoKey,
  hexToRgb,
  joinChoropleth,
  layerSpecs,
  mixColors,
  ramp,
  resolveTiles,
  rgbToHex,
  summarize,
  TILE_PRESETS,
  toCoord,
  toLatLng,
  TURKEY_CENTER,
  unionBounds,
} from "./model.js";
export { LAYER_TYPES, layerSchema, PROVIDERS, scaleSchema, schema } from "./schema.js";

// Leaflet touches `window` at import time, so it is only loaded where a DOM exists. Without one
// (Deno tests, schema introspection) the module still exports its schema; rendering throws
// COMPONENT_FAILED ("Leaflet is not loaded") instead of failing at import.
if (typeof document !== "undefined") {
  const leaflet = await loadVendor("leaflet/leaflet-src.esm.js");
  loadVendorStyle("leaflet/leaflet.css");
  useLeaflet(leaflet);
}

/** @type {import("../core/registry.js").ComponentDefinition} */
export default {
  schema,
  create: (ctx, spec) => new MapComponent(ctx, spec),
  description:
    "Leaflet/ECharts map: markers, clusters, heat, GeoJSON, choropleth (Türkiye il sınırları dahil).",
};
