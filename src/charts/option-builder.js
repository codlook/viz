// Pure function: (spec, rows, env) -> ECharts option. No DOM, no ECharts import, so it is
// unit-tested under Deno. The chart component feeds the result to echarts.setOption().

import { DEFAULT_LOCALE, formatValue, normalizeFormat, toDate } from "../core/format.js";
import { translator } from "../core/i18n.js";
import { safeGet } from "../core/safe.js";
import { num } from "../core/expression/functions.js";
import { getAggregator } from "../core/data/aggregate.js";
import { MESSAGES } from "./messages.js";

/** @typedef {import("../core/theme.js").ThemeSpec} ThemeSpec */
/** @typedef {Record<string, unknown>} Row */
/** @typedef {Record<string, any>} Spec */
/** @typedef {{ theme: ThemeSpec, locale: string, largeThreshold?: number }} Env */

const CARTESIAN = new Set([
  "line",
  "area",
  "bar",
  "column",
  "hbar",
  "scatter",
  "bubble",
  "waterfall",
  "candlestick",
  "heatmap",
]);
const NAME_VALUE = new Set(["pie", "donut", "funnel", "treemap", "gauge"]);

/**
 * UI strings in the chart's locale.
 * @param {Env} env
 */
const messages = (env) => translator(MESSAGES, env.locale ?? DEFAULT_LOCALE);

/**
 * Value-axis labels use compact notation ("600 B", "2,5 Mn") unless the format says otherwise:
 * full currency strings with two decimals do not fit next to each other on an axis. Tooltips and
 * labels keep the full format.
 * @param {import("../core/format.js").FormatSpec | string | undefined} f
 * @returns {import("../core/format.js").FormatSpec}
 */
export function axisFormat(f) {
  const spec = normalizeFormat(f ?? "number");
  const type = spec.type ?? "number";
  if (spec.notation !== undefined || !["number", "integer", "currency"].includes(type)) return spec;
  return { ...spec, notation: "compact" };
}

/**
 * @param {Spec} spec
 * @param {"x"|"y"|"value"} axis
 * @returns {string|Record<string, unknown>|undefined}
 */
function formatFor(spec, axis) {
  const f = spec.format;
  if (!f) return undefined;
  if (typeof f === "string") return axis === "x" ? undefined : f;
  if (f.type) return axis === "x" ? undefined : f;
  return f[axis] ?? (axis === "value" ? f.y : undefined);
}

/**
 * @param {Spec} spec
 * @param {Env} env
 * @returns {(v: unknown) => string}
 */
function valueFormatter(spec, env, fmt = formatFor(spec, "y")) {
  return (
    v,
  ) => (v === null || v === undefined || v === "-"
    ? "-"
    : formatValue(v, fmt ?? "number", { locale: env.locale }));
}

/**
 * Unique values in order of first appearance.
 * @param {Row[]} rows
 * @param {string} field
 */
function categories(rows, field) {
  /** @type {unknown[]} */
  const out = [];
  const seen = new Set();
  for (const r of rows) {
    const v = safeGet(r, field);
    const key = v instanceof Date ? v.getTime() : v;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

/**
 * Numeric key for sorting/plotting continuous x values (numbers, dates, ISO strings).
 * @param {unknown} v
 */
function xKey(v) {
  if (typeof v === "number") return v;
  if (v instanceof Date) return v.getTime();
  const d = toDate(v);
  return d ? d.getTime() : Number(v);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

/**
 * Chooses the x axis type. Explicit `xAxisType` wins; otherwise numeric x values give a
 * "value" axis and dates a "time" axis for line/area/scatter charts (fast for large data),
 * while bars and everything else keep a category axis.
 * @param {Spec} spec
 * @param {unknown[]} cats
 * @returns {"category"|"value"|"time"|"log"}
 */
export function detectXType(spec, cats) {
  if (spec.xAxisType) return spec.xAxisType;
  const kind = spec.chart;
  if (kind === "scatter" || kind === "bubble") return "value";
  if (kind !== "line" && kind !== "area") return "category";
  if (!cats.length) return "category";
  const sample = cats.slice(0, 200);
  if (sample.every((v) => typeof v === "number" && Number.isFinite(v))) return "value";
  if (
    sample.every((v) =>
      v instanceof Date || (typeof v === "string" && ISO_DATE.test(v) && toDate(v))
    )
  ) {
    return "time";
  }
  return "category";
}

/** @param {unknown} v */
const label = (
  v,
) => (v === null || v === undefined
  ? ""
  : v instanceof Date
  ? v.toISOString().slice(0, 10)
  : String(v));

/**
 * Resolves series definitions from the various shorthand forms.
 * @param {Spec} spec
 * @param {Row[]} rows
 * @returns {{ defs: Record<string, any>[], long: boolean }}
 */
export function resolveSeries(spec, rows) {
  if (Array.isArray(spec.series) && spec.series.length) return { defs: spec.series, long: false };
  if (Array.isArray(spec.yFields) && spec.yFields.length) {
    return { defs: spec.yFields.map((f) => ({ field: f, name: f })), long: false };
  }
  if (spec.yField && spec.seriesField) {
    return {
      defs: categories(rows, spec.seriesField).map((s) => ({
        field: spec.yField,
        name: label(s),
        seriesValue: s,
      })),
      long: true,
    };
  }
  const field = spec.yField ?? spec.valueField ?? "value";
  return { defs: [{ field, name: spec.yField ? spec.yField : field }], long: false };
}

/**
 * Builds a [category][series] matrix aggregating duplicate x values.
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {unknown[]} cats
 * @param {Record<string, any>[]} defs
 * @param {boolean} long
 */
function matrix(spec, rows, cats, defs, long) {
  const index = new Map(cats.map((c, i) => [c instanceof Date ? c.getTime() : c, i]));
  /** @type {(number|null)[][]} */
  const values = defs.map(() => cats.map(() => null));
  /** @type {Row[][][]} */
  const buckets = defs.map(() => cats.map(() => []));
  const x = spec.xField;
  for (const row of rows) {
    const xv = safeGet(row, x);
    const i = index.get(xv instanceof Date ? xv.getTime() : xv);
    if (i === undefined) continue;
    defs.forEach((d, s) => {
      if (long && safeGet(row, spec.seriesField) !== d.seriesValue) return;
      buckets[s][i].push(row);
    });
  }
  const mode = spec.aggregate ?? "sum";
  defs.forEach((d, s) => {
    for (let i = 0; i < cats.length; i++) {
      const b = buckets[s][i];
      if (!b.length) continue;
      if (mode === "none") {
        values[s][i] = num(safeGet(b[b.length - 1], d.field));
      } else {
        const agg = getAggregator(mode);
        const v = agg(b.map((r) => safeGet(r, d.field)), { rows: b, field: d.field });
        values[s][i] = num(v);
      }
    }
  });
  return values;
}

/**
 * @param {ThemeSpec} theme
 * @param {Spec} spec
 */
function palette(theme, spec) {
  return spec.colors ?? theme.chart?.palette ??
    ["#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed"];
}

/**
 * @param {string} color
 * @param {boolean} vertical
 */
function gradientOf(color, vertical = true) {
  return {
    type: "linear",
    x: 0,
    y: 0,
    x2: vertical ? 0 : 1,
    y2: vertical ? 1 : 0,
    colorStops: [
      { offset: 0, color },
      { offset: 1, color: color + "22" },
    ],
  };
}

/**
 * Builds markLine data for thresholds and reference lines.
 * @param {Spec} spec
 * @param {boolean} horizontal
 */
function markLines(spec, horizontal) {
  const lines = [...(spec.thresholds ?? []), ...(spec.referenceLines ?? [])];
  if (!lines.length) return undefined;
  return {
    silent: true,
    symbol: "none",
    data: lines.map((l) => ({
      [horizontal ? "xAxis" : "yAxis"]: l.value,
      name: l.label ?? "",
      lineStyle: { color: l.color ?? "#dc2626", type: l.style ?? "dashed", width: l.width ?? 1 },
      label: { formatter: l.label ? "{b}" : "", position: "insideEndTop" },
    })),
  };
}

/**
 * Builds markArea data for shaded bands (e.g. the negative region of a balance chart).
 * @param {Spec} spec
 * @param {boolean} horizontal
 */
function markAreas(spec, horizontal) {
  const bands = Array.isArray(spec.bands) ? spec.bands : [];
  if (!bands.length) return undefined;
  const axis = horizontal ? "xAxis" : "yAxis";
  return {
    silent: true,
    data: bands.map((/** @type {any} */ b) => [
      {
        [axis]: b.from ?? "min",
        name: b.label ?? "",
        itemStyle: { color: b.color ?? "#dc2626", opacity: b.opacity ?? 0.12 },
        label: { show: Boolean(b.label), position: "insideTopLeft", color: b.color ?? "#dc2626" },
      },
      { [axis]: b.to ?? "max" },
    ]),
  };
}

/**
 * ECharts renders string tooltip results as HTML, so names that come from data are escaped
 * before interpolation (the default tooltip does the same internally).
 * @param {unknown} s
 */
function esc(s) {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
}

/**
 * @param {Spec} spec
 * @param {Env} _env
 * @param {(v: unknown) => string} fmt
 */
function labelOption(spec, _env, fmt, seriesLabels = spec.labels) {
  if (!seriesLabels) return { show: false };
  const cfg = typeof seriesLabels === "object" ? seriesLabels : {};
  return {
    show: true,
    position: cfg.position ?? "top",
    formatter: (/** @type {any} */ p) =>
      fmt(Array.isArray(p.value) ? p.value[p.value.length - 1] : p.value),
    fontSize: cfg.fontSize ?? 11,
  };
}

/**
 * Shared option skeleton.
 * @param {Spec} spec
 * @param {Env} env
 */
function base(spec, env) {
  const t = env.theme;
  /** @type {Record<string, any>} */
  const option = {
    color: palette(t, spec),
    animation: spec.animation !== false,
    textStyle: { color: t.chart?.textColor, fontFamily: t.typography?.fontFamily },
    backgroundColor: t.chart?.background ?? "transparent",
  };
  if (spec.legend !== false) {
    const cfg = typeof spec.legend === "object" ? spec.legend : {};
    option.legend = {
      show: true,
      type: "scroll",
      [cfg.position === "bottom" ? "bottom" : "top"]: 0,
      left: cfg.align ?? "center",
      textStyle: { color: t.chart?.textColor },
      ...(cfg.position === "right"
        ? { orient: "vertical", right: 0, top: "middle", left: undefined }
        : {}),
    };
  }
  if (spec.tooltip !== false) {
    const cfg = typeof spec.tooltip === "object" ? spec.tooltip : {};
    option.tooltip = {
      show: true,
      trigger: cfg.trigger ??
        (CARTESIAN.has(spec.chart) && spec.chart !== "scatter" && spec.chart !== "bubble" &&
            spec.chart !== "heatmap"
          ? "axis"
          : "item"),
      confine: true,
      appendToBody: false,
      ...(spec.crosshair ? { axisPointer: { type: "cross" } } : {}),
    };
  }
  if (spec.toolbox) {
    const cfg = typeof spec.toolbox === "object" ? spec.toolbox : {};
    const msg = messages(env);
    option.toolbox = {
      show: true,
      right: 8,
      feature: {
        saveAsImage: cfg.save !== false ? { title: "PNG" } : undefined,
        dataZoom: cfg.zoom ? { title: { zoom: msg("zoom"), back: msg("zoomBack") } } : undefined,
        restore: cfg.restore ? { title: msg("restore") } : undefined,
      },
    };
  }
  return option;
}

/**
 * @param {Spec} spec
 * @param {Env} env
 * @param {unknown[]} cats
 * @param {boolean} horizontal
 * @param {boolean} cartesian
 */
function axes(spec, env, cats, horizontal, cartesian, xType = detectXType(spec, cats)) {
  const t = env.theme;
  const axisStyle = {
    axisLine: { lineStyle: { color: t.chart?.axisColor } },
    axisLabel: { color: t.chart?.textColor },
    splitLine: { lineStyle: { color: t.chart?.splitLineColor } },
  };
  const xFmt = formatFor(spec, "x");
  const catAxis = {
    type: xType,
    data: xType === "category" ? cats.map(label) : undefined,
    ...axisStyle,
    boundaryGap: spec.chart === "line" || spec.chart === "area" ? spec.boundaryGap ?? false : true,
    axisLabel: {
      ...axisStyle.axisLabel,
      ...(xFmt
        ? { formatter: (/** @type {unknown} */ v) => formatValue(v, xFmt, { locale: env.locale }) }
        : {}),
      hideOverlap: true,
    },
    ...(spec.xAxis ?? {}),
  };
  const yFmt = formatFor(spec, "y");
  const yDefs = Array.isArray(spec.yAxes) && spec.yAxes.length ? spec.yAxes : [spec.yAxis ?? {}];
  const valueAxes = yDefs.map((y, i) => ({
    type: y.type ?? "value",
    name: y.name,
    position: y.position ?? (i === 0 ? "left" : "right"),
    min: y.min ?? spec.min,
    max: y.max ?? spec.max,
    ...axisStyle,
    splitLine: { show: i === 0, lineStyle: { color: t.chart?.splitLineColor } },
    axisLabel: {
      ...axisStyle.axisLabel,
      formatter: (/** @type {unknown} */ v) =>
        formatValue(v, axisFormat(y.format ?? yFmt), { locale: env.locale }),
    },
    ...(spec.percentStacked ? { max: 100, axisLabel: { formatter: "{value}%" } } : {}),
    ...y,
  }));
  if (!cartesian) return {};
  return horizontal ? { xAxis: valueAxes, yAxis: catAxis } : { xAxis: catAxis, yAxis: valueAxes };
}

/**
 * @param {Spec} spec
 */
function dataZoom(spec) {
  if (!spec.dataZoom) return undefined;
  const mode = typeof spec.dataZoom === "string"
    ? spec.dataZoom
    : typeof spec.dataZoom === "object"
    ? spec.dataZoom.type ?? "both"
    : "both";
  /** @type {Record<string, unknown>[]} */
  const out = [];
  if (mode === "inside" || mode === "both") out.push({ type: "inside" });
  if (mode === "slider" || mode === "both") out.push({ type: "slider", height: 20, bottom: 4 });
  return out;
}

/**
 * Cartesian charts: line, area, bar, column, hbar, scatter, bubble.
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function cartesianOption(spec, rows, env) {
  const horizontal = spec.chart === "hbar" || spec.horizontal === true;
  const kind = spec.chart;
  const option = base(spec, env);
  const { defs, long } = resolveSeries(spec, rows);
  const fmt = valueFormatter(spec, env);
  const colors = palette(env.theme, spec);
  const large = rows.length >= (spec.largeThreshold ?? env.largeThreshold ?? 10000);
  const isScatter = kind === "scatter" || kind === "bubble";

  /** @type {unknown[]} */
  let cats = [];
  /** @type {(number|null)[][]} */
  let values = [];
  /** @type {"category"|"value"|"time"|"log"} */
  let xType = "category";
  if (!isScatter) {
    cats = categories(rows, spec.xField);
    xType = detectXType(spec, cats);
    // Continuous axes need ascending x; category axes keep row order.
    if (xType !== "category") cats = cats.slice().sort((a, b) => xKey(a) - xKey(b));
    values = matrix(spec, rows, cats, defs, long);
    if (spec.percentStacked) {
      for (let i = 0; i < cats.length; i++) {
        const total = values.reduce((a, s) => a + Math.abs(s[i] ?? 0), 0);
        if (total) {
          values.forEach((s) => {
            const cur = s[i];
            s[i] = cur === null ? null : Math.round((Math.abs(cur) / total) * 10000) / 100;
          });
        }
      }
    }
  }

  const series = defs.map((d, s) => {
    const seriesKind = d.type ??
      (kind === "column" || kind === "hbar" ? "bar" : kind === "bubble" ? "scatter" : kind);
    const isArea = seriesKind === "area" || d.area || spec.area;
    const echartsType = seriesKind === "area" ? "line" : seriesKind;
    const color = d.color ?? colors[s % colors.length];
    const stack = spec.stacked || d.stack
      ? (typeof d.stack === "string"
        ? d.stack
        : typeof spec.stacked === "string"
        ? spec.stacked
        : "total")
      : undefined;
    /** @type {Record<string, any>} */
    const out = {
      name: d.name ?? d.field,
      type: echartsType,
      yAxisIndex: horizontal ? 0 : d.yAxisIndex ?? 0,
      xAxisIndex: horizontal ? d.yAxisIndex ?? 0 : 0,
      stack,
      smooth: d.smooth ?? spec.smooth ?? false,
      step: d.step,
      symbol: d.symbol ?? (large ? "none" : "circle"),
      symbolSize: 6,
      showSymbol: !large,
      emphasis: { focus: "series" },
      lineStyle: echartsType === "line"
        ? { width: d.lineWidth ?? 2, type: d.dashed ? "dashed" : "solid" }
        : undefined,
      itemStyle: {
        color: spec.gradient && echartsType === "bar" ? gradientOf(color, !horizontal) : color,
      },
      label: labelOption(
        spec,
        env,
        (v) => formatValue(v, d.format ?? formatFor(spec, "y") ?? "number", { locale: env.locale }),
        d.labels ?? spec.labels,
      ),
      markLine: s === 0 ? markLines(spec, horizontal) : undefined,
      markArea: s === 0 ? markAreas(spec, horizontal) : undefined,
    };
    if (isArea) {
      out.areaStyle = {
        opacity: spec.gradient ? 1 : 0.25,
        color: spec.gradient ? gradientOf(color, !horizontal) : color,
      };
    }
    if (isScatter) {
      out.data = rows
        .filter((r) => !long || safeGet(r, spec.seriesField) === d.seriesValue)
        .map((r) => {
          const point = [num(safeGet(r, spec.xField)), num(safeGet(r, d.field))];
          if (kind === "bubble" && spec.sizeField) point.push(num(safeGet(r, spec.sizeField)));
          return point;
        });
      if (kind === "bubble") {
        const sizes = out.data.map((/** @type {number[]} */ p) => p[2] ?? 0);
        const max = Math.max(1, ...sizes);
        out.symbolSize = (/** @type {number[]} */ p) => 6 + Math.sqrt((p[2] ?? 0) / max) * 40;
      }
      if (large) out.large = true;
    } else {
      out.data = xType === "category"
        ? values[s]
        : values[s].map((v, i) => [xType === "time" ? xKey(cats[i]) : cats[i], v]);
      if (large && echartsType === "line") out.sampling = "lttb";
      if (large && echartsType === "bar" && !stack) out.large = true;
    }
    if (spec.colorField && !long && echartsType === "bar") {
      const rowsByCat = cats.map((c) => rows.find((r) => safeGet(r, spec.xField) === c));
      out.data = out.data.map((/** @type {number|null} */ v, /** @type {number} */ i) => ({
        value: v,
        itemStyle: {
          color: rowsByCat[i] ? String(safeGet(rowsByCat[i], spec.colorField) ?? color) : color,
        },
      }));
    }
    if (spec.showZero === false) {
      out.data = out.data.map((/** @type {any} */ v) => (v === 0 ? null : v));
    }
    return out;
  });

  Object.assign(
    option,
    axes(spec, env, cats, horizontal, true, isScatter ? detectXType(spec, []) : xType),
    {
      grid: {
        left: 8,
        right: 16,
        top: spec.legend === false ? 16 : 40,
        bottom: spec.dataZoom ? 48 : 8,
        containLabel: true,
      },
      dataZoom: dataZoom(spec),
      series,
    },
  );
  if (option.tooltip) option.tooltip.valueFormatter = fmt;
  if (large) option.animation = false;
  return option;
}

/**
 * pie / donut / funnel.
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function nameValueOption(spec, rows, env) {
  const option = base(spec, env);
  const nameField = spec.nameField ?? spec.xField ?? "name";
  const valueField = spec.valueField ?? spec.yField ?? "value";
  const fmt = valueFormatter(spec, env);
  const agg = getAggregator(spec.aggregate === "none" ? "last" : spec.aggregate ?? "sum");
  const cats = categories(rows, nameField);
  const data = cats.map((c) => {
    const bucket = rows.filter((r) => safeGet(r, nameField) === c);
    return {
      name: label(c),
      value: num(agg(
        bucket.map((r) => safeGet(r, valueField)),
        { rows: bucket, field: valueField },
      )) ?? 0,
    };
  });
  const isDonut = spec.chart === "donut";
  /** @type {Record<string, any>} */
  const series = {
    name: spec.title ?? valueField,
    type: spec.chart === "funnel" ? "funnel" : "pie",
    data,
    label: {
      show: spec.labels !== false,
      formatter: (/** @type {any} */ p) => `${esc(p.name)}: ${fmt(p.value)} (${p.percent}%)`,
    },
    emphasis: { focus: "self" },
  };
  if (series.type === "pie") {
    series.radius = spec.radius ?? (isDonut ? ["45%", "72%"] : "70%");
    series.center = ["50%", spec.legend === false ? "50%" : "55%"];
    if (spec.roseType) series.roseType = spec.roseType === true ? "radius" : spec.roseType;
    series.itemStyle = {
      borderRadius: isDonut ? 4 : 0,
      borderColor: env.theme.colors?.background,
      borderWidth: 2,
    };
    if (isDonut) series.label = { ...series.label, position: "outside" };
  } else {
    series.sort = spec.sort === "ascending" ? "ascending" : "descending";
    series.gap = 2;
    series.left = "10%";
    series.width = "80%";
    series.label = {
      show: spec.labels !== false,
      position: "inside",
      formatter: (/** @type {any} */ p) => `${esc(p.name)}: ${fmt(p.value)}`,
    };
  }
  option.series = [series];
  if (option.tooltip) option.tooltip.valueFormatter = fmt;
  return option;
}

/**
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function radarOption(spec, rows, env) {
  const option = base(spec, env);
  const fmt = valueFormatter(spec, env);
  const { defs, long } = resolveSeries(spec, rows);
  const cats = categories(rows, spec.xField);
  const values = matrix(spec, rows, cats, defs, long);
  const max = Math.max(1, ...values.flat().map((v) => v ?? 0));
  option.radar = {
    indicator: cats.map((c) => ({ name: label(c), max: spec.max ?? Math.ceil(max * 1.1) })),
    axisName: { color: env.theme.chart?.textColor },
    splitLine: { lineStyle: { color: env.theme.chart?.splitLineColor } },
    splitArea: { show: false },
  };
  option.series = [{
    type: "radar",
    data: defs.map((d, s) => ({
      name: d.name ?? d.field,
      value: values[s].map((v) => v ?? 0),
      areaStyle: spec.area ? { opacity: 0.2 } : undefined,
    })),
  }];
  if (option.tooltip) {
    option.tooltip.trigger = "item";
    option.tooltip.valueFormatter = fmt;
  }
  return option;
}

/**
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function gaugeOption(spec, rows, env) {
  const option = base(spec, env);
  const fmt = valueFormatter(spec, env);
  const valueField = spec.valueField ?? spec.yField ?? "value";
  const agg = getAggregator(spec.aggregate === "none" ? "last" : spec.aggregate ?? "sum");
  const value = num(agg(rows.map((r) => safeGet(r, valueField)), { rows, field: valueField })) ?? 0;
  const min = spec.min ?? 0;
  const max = spec.max ?? Math.max(100, Math.ceil(value * 1.2));
  const t = env.theme;
  option.series = [{
    type: "gauge",
    min,
    max,
    progress: { show: true, width: 14 },
    axisLine: {
      lineStyle: {
        width: 14,
        color: spec.thresholds?.length
          ? spec.thresholds.map((
            /** @type {any} */ th,
          ) => [Math.min(1, (th.value - min) / (max - min)), th.color ?? t.colors?.negative])
          : [[1, t.colors?.border]],
      },
    },
    axisTick: { show: false },
    splitLine: { length: 8, lineStyle: { color: t.chart?.axisColor } },
    axisLabel: {
      color: t.chart?.textColor,
      fontSize: 10,
      formatter: (/** @type {number} */ v) =>
        formatValue(v, axisFormat(formatFor(spec, "y") ?? "integer"), { locale: env.locale }),
    },
    pointer: { show: true, width: 4 },
    title: {
      show: Boolean(spec.nameField || spec.label),
      color: t.colors?.muted,
      offsetCenter: [0, "70%"],
    },
    detail: {
      valueAnimation: true,
      formatter: (/** @type {number} */ v) => fmt(v),
      color: t.chart?.textColor,
      fontSize: 20,
      offsetCenter: [0, "40%"],
    },
    data: [{
      value,
      name: spec.label ?? (spec.nameField ? label(safeGet(rows[0] ?? {}, spec.nameField)) : ""),
    }],
  }];
  delete option.legend;
  return option;
}

/**
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function treemapOption(spec, rows, env) {
  const option = base(spec, env);
  const fmt = valueFormatter(spec, env);
  const nameField = spec.nameField ?? spec.xField ?? "name";
  const valueField = spec.valueField ?? spec.yField ?? "value";
  /** @type {Record<string, any>[]} */
  let data;
  if (spec.parentField && spec.idField) {
    /** @type {Map<unknown, Record<string, any>>} */
    const nodes = new Map();
    for (const r of rows) {
      nodes.set(safeGet(r, spec.idField), {
        name: label(safeGet(r, nameField)),
        value: num(safeGet(r, valueField)) ?? 0,
        children: [],
      });
    }
    data = [];
    for (const r of rows) {
      const node = nodes.get(safeGet(r, spec.idField));
      const parent = nodes.get(safeGet(r, spec.parentField));
      if (!node) continue;
      if (parent && parent !== node) parent.children.push(node);
      else data.push(node);
    }
    const sum = (/** @type {Record<string, any>} */ n) => {
      if (n.children.length) {
        n.value = n.children.reduce(
          (/** @type {number} */ a, /** @type {Record<string, any>} */ c) => a + sum(c),
          0,
        );
      } else delete n.children;
      return n.value;
    };
    data.forEach(sum);
  } else if (spec.seriesField) {
    const groups = categories(rows, spec.seriesField);
    data = groups.map((g) => {
      const children = rows.filter((r) => safeGet(r, spec.seriesField) === g).map((r) => ({
        name: label(safeGet(r, nameField)),
        value: num(safeGet(r, valueField)) ?? 0,
      }));
      return { name: label(g), value: children.reduce((a, c) => a + c.value, 0), children };
    });
  } else {
    data = rows.map((r) => ({
      name: label(safeGet(r, nameField)),
      value: num(safeGet(r, valueField)) ?? 0,
    }));
  }
  option.series = [{
    type: "treemap",
    data,
    roam: false,
    breadcrumb: { show: Boolean(spec.parentField || spec.seriesField) },
    label: { show: true, formatter: (/** @type {any} */ p) => `${p.name}\n${fmt(p.value)}` },
    upperLabel: { show: Boolean(spec.seriesField || spec.parentField), height: 22 },
    levels: [{
      itemStyle: { borderColor: env.theme.colors?.background, borderWidth: 2, gapWidth: 2 },
    }, { colorSaturation: [0.35, 0.6], itemStyle: { gapWidth: 1 } }],
  }];
  delete option.legend;
  if (option.tooltip) option.tooltip.valueFormatter = fmt;
  return option;
}

/**
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function heatmapOption(spec, rows, env) {
  const option = base(spec, env);
  const fmt = valueFormatter(spec, env);
  const valueField = spec.valueField ?? "value";
  const xs = categories(rows, spec.xField);
  const ys = categories(rows, spec.yField);
  const xi = new Map(xs.map((v, i) => [v, i]));
  const yi = new Map(ys.map((v, i) => [v, i]));
  const data = rows.map((
    r,
  ) => [
    xi.get(safeGet(r, spec.xField)),
    yi.get(safeGet(r, spec.yField)),
    num(safeGet(r, valueField)) ?? 0,
  ]);
  const vals = data.map((d) => /** @type {number} */ (d[2]));
  const t = env.theme;
  Object.assign(option, {
    grid: { left: 8, right: 16, top: 16, bottom: 48, containLabel: true },
    xAxis: {
      type: "category",
      data: xs.map(label),
      splitArea: { show: true },
      axisLabel: { color: t.chart?.textColor },
    },
    yAxis: {
      type: "category",
      data: ys.map(label),
      splitArea: { show: true },
      axisLabel: { color: t.chart?.textColor },
    },
    visualMap: {
      min: spec.min ?? Math.min(0, ...vals),
      max: spec.max ?? Math.max(1, ...vals),
      calculable: true,
      orient: "horizontal",
      left: "center",
      bottom: 0,
      inRange: { color: spec.colors ?? ["#eff6ff", "#93c5fd", "#2563eb", "#1e3a8a"] },
      textStyle: { color: t.chart?.textColor },
      formatter: (/** @type {number} */ v) => fmt(v),
    },
    series: [{
      type: "heatmap",
      data,
      label: {
        show: spec.labels !== false,
        formatter: (/** @type {any} */ p) => fmt(p.value[2]),
        fontSize: 10,
      },
      emphasis: { itemStyle: { shadowBlur: 8, shadowColor: "rgba(0,0,0,.3)" } },
    }],
  });
  delete option.legend;
  if (option.tooltip) {
    option.tooltip.trigger = "item";
    option.tooltip.formatter = (/** @type {any} */ p) =>
      `${label(xs[p.value[0]])} / ${label(ys[p.value[1]])}: ${fmt(p.value[2])}`;
  }
  return option;
}

/**
 * Waterfall via the stacked-bar technique: an invisible "base" series plus positive and
 * negative delta series. Rows: [{ name, value }], optionally { total: true } rows.
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function waterfallOption(spec, rows, env) {
  const option = base(spec, env);
  const fmt = valueFormatter(spec, env);
  const t = env.theme;
  const nameField = spec.xField ?? spec.nameField ?? "name";
  const valueField = spec.yField ?? spec.valueField ?? "value";
  const cats = rows.map((r) => label(safeGet(r, nameField)));
  /** @type {(number|null|string)[]} */
  const base_ = [];
  /** @type {(number|null)[]} */
  const up = [];
  /** @type {(number|null)[]} */
  const down = [];
  /** @type {(number|null)[]} */
  const totals = [];
  let running = 0;
  for (const r of rows) {
    const v = num(safeGet(r, valueField)) ?? 0;
    if (safeGet(r, "total") === true) {
      totals.push(running);
      base_.push(0);
      up.push(null);
      down.push(null);
      continue;
    }
    totals.push(null);
    if (v >= 0) {
      base_.push(running);
      up.push(v);
      down.push(null);
    } else {
      base_.push(running + v);
      up.push(null);
      down.push(-v);
    }
    running += v;
  }
  const msg = messages(env);
  const decrease = spec.labelsDecrease ?? msg("decrease");
  Object.assign(option, axes(spec, env, cats, false, true), {
    grid: { left: 8, right: 16, top: 40, bottom: 8, containLabel: true },
    series: [
      {
        name: "base",
        type: "bar",
        stack: "wf",
        itemStyle: { color: "transparent" },
        emphasis: { itemStyle: { color: "transparent" } },
        data: base_,
        tooltip: { show: false },
        silent: true,
      },
      {
        name: spec.labelsIncrease ?? msg("increase"),
        type: "bar",
        stack: "wf",
        itemStyle: { color: t.colors?.positive },
        data: up,
        label: labelOption(spec, env, fmt),
      },
      {
        name: decrease,
        type: "bar",
        stack: "wf",
        itemStyle: { color: t.colors?.negative },
        data: down,
        label: labelOption(spec, env, fmt),
      },
      {
        name: spec.labelsTotal ?? msg("total"),
        type: "bar",
        stack: "wf",
        itemStyle: { color: t.colors?.primary },
        data: totals,
        label: labelOption(spec, env, fmt),
      },
    ],
  });
  option.xAxis.data = cats;
  if (option.legend) {
    option.legend.data = option.series.slice(1).map((/** @type {any} */ s) => s.name);
  }
  if (option.tooltip) {
    option.tooltip.trigger = "axis";
    option.tooltip.formatter = (/** @type {any[]} */ params) => {
      const p = params.filter((x) =>
        x.seriesName !== "base" && x.value !== null && x.value !== undefined
      );
      return p.map((x) =>
        `${x.marker} ${esc(x.name)}: ${fmt(x.seriesName === decrease ? -x.value : x.value)}`
      ).join("<br>");
    };
  }
  return option;
}

/**
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function sankeyOption(spec, rows, env) {
  const option = base(spec, env);
  const fmt = valueFormatter(spec, env);
  const sf = spec.sourceField ?? "source";
  const tf = spec.targetField ?? "target";
  const vf = spec.valueField ?? "value";
  const names = new Set();
  const links = rows.map((r) => {
    const source = label(safeGet(r, sf));
    const target = label(safeGet(r, tf));
    names.add(source);
    names.add(target);
    return { source, target, value: num(safeGet(r, vf)) ?? 0 };
  });
  option.series = [{
    type: "sankey",
    data: [...names].map((name) => ({ name })),
    links,
    emphasis: { focus: "adjacency" },
    lineStyle: { color: "gradient", curveness: 0.5 },
    label: { color: env.theme.chart?.textColor },
    nodeAlign: spec.nodeAlign ?? "justify",
  }];
  delete option.legend;
  if (option.tooltip) {
    option.tooltip.trigger = "item";
    option.tooltip.valueFormatter = fmt;
  }
  return option;
}

/**
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 */
function candlestickOption(spec, rows, env) {
  const option = base(spec, env);
  const fmt = valueFormatter(spec, env);
  const t = env.theme;
  const dateField = spec.dateField ?? spec.xField ?? "date";
  const cats = rows.map((r) => label(safeGet(r, dateField)));
  const data = rows.map((r) => [
    num(safeGet(r, spec.openField ?? "open")),
    num(safeGet(r, spec.closeField ?? "close")),
    num(safeGet(r, spec.lowField ?? "low")),
    num(safeGet(r, spec.highField ?? "high")),
  ]);
  Object.assign(option, axes(spec, env, cats, false, true), {
    grid: { left: 8, right: 16, top: 24, bottom: spec.dataZoom ? 48 : 8, containLabel: true },
    dataZoom: dataZoom(spec),
    series: [{
      type: "candlestick",
      name: spec.title ?? "OHLC",
      data,
      itemStyle: {
        color: t.colors?.positive,
        color0: t.colors?.negative,
        borderColor: t.colors?.positive,
        borderColor0: t.colors?.negative,
      },
      markLine: markLines(spec, false),
    }],
  });
  option.xAxis.boundaryGap = true;
  option.yAxis[0].scale = true;
  if (option.tooltip) {
    const msg = messages(env);
    option.tooltip.trigger = "axis";
    option.tooltip.formatter = (/** @type {any[]} */ params) => {
      const p = params[0];
      const [open, close, low, high] = p.data.slice(1);
      return [
        esc(p.name),
        `${msg("open")}: ${fmt(open)}`,
        `${msg("close")}: ${fmt(close)}`,
        `${msg("low")}: ${fmt(low)}`,
        `${msg("high")}: ${fmt(high)}`,
      ].join("<br>");
    };
  }
  return option;
}

/**
 * Deep merge for plain objects (arrays and functions replaced).
 * @param {Record<string, any>} target
 * @param {Record<string, any>} source
 */
export function mergeOption(target, source) {
  const out = { ...target };
  for (const [k, v] of Object.entries(source)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    const cur = out[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && cur && typeof cur === "object" &&
        !Array.isArray(cur)
      ? mergeOption(cur, v)
      : v;
  }
  return out;
}

/**
 * Builds the ECharts option for a chart spec.
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {Env} env
 * @returns {Record<string, any>}
 */
export function buildOption(spec, rows, env) {
  const kind = spec.chart ?? "bar";
  /** @type {Record<string, any>} */
  let option;
  if (NAME_VALUE.has(kind)) {
    option = kind === "gauge"
      ? gaugeOption(spec, rows, env)
      : kind === "treemap"
      ? treemapOption(spec, rows, env)
      : nameValueOption(spec, rows, env);
  } else if (kind === "radar") option = radarOption(spec, rows, env);
  else if (kind === "heatmap") option = heatmapOption(spec, rows, env);
  else if (kind === "waterfall") option = waterfallOption(spec, rows, env);
  else if (kind === "sankey") option = sankeyOption(spec, rows, env);
  else if (kind === "candlestick") option = candlestickOption(spec, rows, env);
  else option = cartesianOption(spec, rows, env);
  if (spec.echarts && typeof spec.echarts === "object") option = mergeOption(option, spec.echarts);
  return option;
}

export { CARTESIAN, NAME_VALUE };
