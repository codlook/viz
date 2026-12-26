// UI strings of the map component: toolbar, empty state, default layer names and legend.

import { defineMessages } from "../core/i18n.js";

export const MESSAGES = defineMessages("maps", {
  tr: {
    noLocations: "Gösterilecek konum yok",
    fullscreen: "Tam ekran",
    downloadPng: "PNG indir",
    blank: "(boş)",
    layer: "Katman {n}",
    "layer.markers": "Noktalar",
    "layer.cluster": "Kümeler",
    "layer.heat": "Yoğunluk",
    "layer.circles": "Daireler",
    "layer.polylines": "Çizgiler",
    "layer.polygons": "Alanlar",
    "layer.geojson": "GeoJSON",
    "layer.choropleth": "Bölgeler",
  },
  en: {
    noLocations: "No locations to display",
    fullscreen: "Full screen",
    downloadPng: "Download PNG",
    blank: "(blank)",
    layer: "Layer {n}",
    "layer.markers": "Points",
    "layer.cluster": "Clusters",
    "layer.heat": "Density",
    "layer.circles": "Circles",
    "layer.polylines": "Lines",
    "layer.polygons": "Areas",
    "layer.geojson": "GeoJSON",
    "layer.choropleth": "Regions",
  },
});
