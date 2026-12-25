// Chart engine entry. Loads the vendored ECharts build once (top-level await keeps the lazy
// component registry simple) and exposes the component definition.

import { ChartComponent, useECharts } from "./component.js";
import { schema } from "./schema.js";

export { buildOption, mergeOption, resolveSeries } from "./option-builder.js";
export { applyPreset, presets } from "./presets.js";
export { toEChartsTheme } from "./theme.js";
export { ChartComponent, getECharts, useECharts } from "./component.js";
export { CHART_KINDS, PRESETS, schema } from "./schema.js";

import { loadVendor } from "../core/vendor.js";

const echarts = await loadVendor("echarts/echarts.esm.min.mjs");
useECharts(echarts);

/** @type {import("../core/registry.js").ComponentDefinition} */
export default {
  schema,
  create: (ctx, spec) => new ChartComponent(ctx, spec),
  description: "ECharts-backed chart: 17 chart kinds plus financial presets.",
};
