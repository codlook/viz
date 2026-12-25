// JSON schema for the "map" component. One map holds ordered layers; each layer maps row
// fields to geometry (points, paths, polygons) or joins rows to a GeoJSON (choropleth).

/** @type {string[]} */
export const LAYER_TYPES = [
  "markers",
  "cluster",
  "heat",
  "circles",
  "polylines",
  "polygons",
  "geojson",
  "choropleth",
];

/** @type {string[]} */
export const PROVIDERS = ["leaflet", "echarts"];

const color = { type: "string" };
const template = { type: "string", description: "Template with {{ expr }}; row fields in scope." };

export const scaleSchema = {
  type: "object",
  properties: {
    type: { enum: ["quantize", "quantile", "linear"], description: "Default quantize." },
    colors: {
      type: "array",
      items: color,
      description: "Ramp; default derived from theme primary.",
    },
    steps: { type: "integer", minimum: 2, maximum: 12 },
    min: { type: "number" },
    max: { type: "number" },
    nullColor: color,
  },
  additionalProperties: false,
};

export const layerSchema = {
  type: "object",
  required: ["type"],
  properties: {
    type: { enum: LAYER_TYPES },
    id: { type: "string" },
    name: { type: "string", description: "Shown in the layers control and legend." },
    visible: { type: "boolean" },
    data: {
      type: "array",
      description: "Rows for this layer only (default: the component's rows).",
    },
    // Point layers
    latField: { type: "string" },
    lngField: { type: "string" },
    valueField: { type: "string" },
    labelField: { type: "string" },
    colorField: {
      type: "string",
      description: "Categorical colouring; one palette colour per value.",
    },
    sizeField: { type: "string", description: "Marker radius scaled by this field." },
    minRadius: { type: "number" },
    maxRadius: { type: "number" },
    radius: { type: "number", description: "Marker px radius, circle metres, heat px radius." },
    color,
    fillColor: color,
    weight: { type: "number" },
    opacity: { type: "number" },
    fillOpacity: { type: "number" },
    dashArray: { type: "string" },
    icon: {
      type: "object",
      properties: {
        url: { type: "string" },
        size: { type: "array", items: { type: "number" } },
        anchor: { type: "array", items: { type: "number" } },
        html: { type: "string" },
        className: { type: "string" },
      },
      additionalProperties: false,
    },
    popup: template,
    tooltip: template,
    // Heat
    blur: { type: "number" },
    maxIntensity: { type: "number" },
    gradient: { type: "object" },
    // Paths
    pathField: { type: "string", description: "Field holding [[lat,lng], ...]." },
    groupField: { type: "string", description: "Build one path per group from point rows." },
    orderField: { type: "string" },
    // GeoJSON / choropleth
    geo: { type: ["string", "object"], description: "Built-in name, URL or inline GeoJSON." },
    keyProperty: { type: "string", description: "GeoJSON property matched to keyField." },
    nameProperty: { type: "string" },
    keyField: { type: "string" },
    aggregate: { enum: ["sum", "avg", "count", "min", "max"] },
    scale: scaleSchema,
    format: { type: ["string", "object"] },
    style: { type: "object" },
    highlight: { type: "object" },
  },
  additionalProperties: false,
};

export const schema = {
  type: "object",
  properties: {
    provider: {
      enum: PROVIDERS,
      description: "leaflet (tiles, all layers) or echarts (tile-less geo).",
    },
    height: { type: ["number", "string"] },
    center: { type: "array", items: { type: "number" }, description: "[lat, lng]" },
    zoom: { type: "number" },
    minZoom: { type: "number" },
    maxZoom: { type: "number" },
    fit: {
      type: "boolean",
      description: "Fit the view to layer data (default true without center).",
    },
    padding: { type: "number" },
    tiles: {
      type: ["string", "object", "null"],
      description: '"osm", "none"/null, or { url, attribution, subdomains, maxZoom }.',
    },
    layers: { type: "array", items: layerSchema },
    // Shorthand: a single markers layer from top-level fields.
    latField: { type: "string" },
    lngField: { type: "string" },
    valueField: { type: "string" },
    labelField: { type: "string" },
    format: {
      type: ["string", "object"],
      description: "Value format for the shorthand markers layer (tooltips, popups, legend).",
    },
    popup: template,
    tooltip: template,
    legend: {
      type: ["object", "boolean"],
      properties: {
        show: { type: "boolean" },
        position: { enum: ["topleft", "topright", "bottomleft", "bottomright"] },
        title: { type: "string" },
      },
      additionalProperties: false,
    },
    controls: {
      type: "object",
      properties: {
        zoom: { type: "boolean" },
        layers: { type: "boolean" },
        fullscreen: { type: "boolean" },
        scale: { type: "boolean" },
        export: { type: "boolean" },
        attribution: { type: "boolean" },
      },
      additionalProperties: false,
    },
    clickFilter: {
      type: "string",
      description: "Clicking a feature/point sets this context filter to its key (toggle).",
    },
    emptyText: { type: "string" },
    roam: { type: "boolean", description: "echarts: allow pan/zoom (default true)." },
  },
};
