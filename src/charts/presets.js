// Financial chart presets. Each preset turns a short spec ({ preset, xField, fields }) into a
// full generic chart spec (series definitions, colors, axes) and may derive extra rows
// (running balances). Presets are pure: (spec, rows, theme) -> { spec, rows }.

import { num } from "../core/expression/functions.js";
import { safeGet } from "../core/safe.js";

/** @typedef {import("../core/theme.js").ThemeSpec} ThemeSpec */
/** @typedef {Record<string, unknown>} Row */
/** @typedef {Record<string, any>} Spec */

/**
 * @param {Spec} spec
 * @param {string} key
 * @param {string} fallback
 */
const field = (
  spec,
  key,
  fallback,
) => (spec.fields && typeof spec.fields[key] === "string" ? spec.fields[key] : fallback);

/**
 * @param {Spec} spec
 * @param {string} key
 * @param {string} fallback
 */
const labelOf = (
  spec,
  key,
  fallback,
) => (spec.labels && typeof spec.labels === "object" && typeof spec.labels[key] === "string"
  ? spec.labels[key]
  : fallback);

/**
 * Adds a running-total field computed from (plus - minus) in row order.
 * @param {Row[]} rows
 * @param {string} plus
 * @param {string} minus
 * @param {string} as
 * @param {number} [opening]
 */
function withRunning(rows, plus, minus, as, opening = 0) {
  let running = opening;
  return rows.map((r) => {
    running += (num(safeGet(r, plus)) ?? 0) - (num(safeGet(r, minus)) ?? 0);
    return { ...r, [as]: Math.round(running * 100) / 100 };
  });
}

/**
 * Two bars (in/out) plus a net line.
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {ThemeSpec} theme
 * @param {{ inKey: string, outKey: string, inDefault: string, outDefault: string, inLabel: string, outLabel: string, netLabel: string, running?: boolean }} cfg
 */
function inOut(spec, rows, theme, cfg) {
  const inF = field(spec, cfg.inKey, cfg.inDefault);
  const outF = field(spec, cfg.outKey, cfg.outDefault);
  const netField = field(spec, "net", "__net");
  const derived = cfg.running
    ? withRunning(rows, inF, outF, netField, num(spec.opening) ?? 0)
    : rows.map((r) => ({
      ...r,
      [netField]: Math.round(((num(safeGet(r, inF)) ?? 0) - (num(safeGet(r, outF)) ?? 0)) * 100) /
        100,
    }));
  return {
    rows: derived,
    spec: {
      chart: "bar",
      legend: true,
      ...spec,
      series: [
        {
          field: inF,
          name: labelOf(spec, cfg.inKey, cfg.inLabel),
          type: "bar",
          color: theme.colors?.positive,
        },
        {
          field: outF,
          name: labelOf(spec, cfg.outKey, cfg.outLabel),
          type: "bar",
          color: theme.colors?.negative,
        },
        {
          field: netField,
          name: labelOf(spec, "net", cfg.netLabel),
          type: "line",
          color: theme.colors?.primary,
          smooth: false,
          lineWidth: 2,
        },
      ],
      referenceLines: spec.referenceLines ??
        [{ value: 0, color: theme.colors?.muted, style: "solid" }],
    },
  };
}

/** @type {Record<string, (spec: Spec, rows: Row[], theme: ThemeSpec) => { spec: Spec, rows: Row[] }>} */
export const presets = {
  "income-expense": (spec, rows, theme) =>
    inOut(spec, rows, theme, {
      inKey: "income",
      outKey: "expense",
      inDefault: "income",
      outDefault: "expense",
      inLabel: "Gelir",
      outLabel: "Gider",
      netLabel: "Net",
    }),

  "collection-payment": (spec, rows, theme) =>
    inOut(spec, rows, theme, {
      inKey: "collection",
      outKey: "payment",
      inDefault: "collection",
      outDefault: "payment",
      inLabel: "Tahsilat",
      outLabel: "Ödeme",
      netLabel: "Net",
    }),

  "debit-credit": (spec, rows, theme) =>
    inOut(spec, rows, theme, {
      inKey: "debit",
      outKey: "credit",
      inDefault: "debit",
      outDefault: "credit",
      inLabel: "Borç",
      outLabel: "Alacak",
      netLabel: "Bakiye",
      running: true,
    }),

  "cash-flow": (spec, rows, theme) => {
    const inF = field(spec, "inflow", "inflow");
    const outF = field(spec, "outflow", "outflow");
    const cum = field(spec, "cumulative", "__cumulative");
    const derived = withRunning(rows, inF, outF, cum, num(spec.opening) ?? 0);
    return {
      rows: derived,
      spec: {
        chart: "bar",
        ...spec,
        yAxes: spec.yAxes ??
          [{ name: labelOf(spec, "flow", "Nakit akışı") }, {
            name: labelOf(spec, "cumulative", "Kümülatif"),
            position: "right",
          }],
        series: [
          {
            field: inF,
            name: labelOf(spec, "inflow", "Giriş"),
            type: "bar",
            stack: "flow",
            color: theme.colors?.positive,
          },
          {
            field: outF,
            name: labelOf(spec, "outflow", "Çıkış"),
            type: "bar",
            stack: "flow",
            color: theme.colors?.negative,
          },
          {
            field: cum,
            name: labelOf(spec, "cumulative", "Kümülatif nakit"),
            type: "area",
            yAxisIndex: 1,
            color: theme.colors?.primary,
            smooth: true,
          },
        ],
      },
    };
  },

  "profit-loss": (spec, rows, theme) => {
    const revF = field(spec, "revenue", "revenue");
    const costF = field(spec, "cost", "cost");
    const profitF = field(spec, "profit", "__profit");
    const derived = rows.map((r) => ({
      ...r,
      [profitF]: Math.round(((num(safeGet(r, revF)) ?? 0) - (num(safeGet(r, costF)) ?? 0)) * 100) /
        100,
    }));
    return {
      rows: derived,
      spec: {
        chart: "bar",
        ...spec,
        series: [
          {
            field: revF,
            name: labelOf(spec, "revenue", "Gelir"),
            type: "bar",
            color: theme.colors?.primary,
          },
          {
            field: costF,
            name: labelOf(spec, "cost", "Maliyet"),
            type: "bar",
            color: theme.colors?.warning,
          },
          {
            field: profitF,
            name: labelOf(spec, "profit", "Kâr / Zarar"),
            type: "bar",
            color: theme.colors?.positive,
          },
        ],
        referenceLines: spec.referenceLines ??
          [{ value: 0, color: theme.colors?.muted, style: "solid" }],
        echarts: mergeVisual(spec, {
          visualMap: {
            show: false,
            seriesIndex: 2,
            pieces: [{ lt: 0, color: theme.colors?.negative }, {
              gte: 0,
              color: theme.colors?.positive,
            }],
          },
        }),
      },
    };
  },

  balance: (spec, rows, theme) => {
    const balF = field(spec, "balance", "balance");
    return {
      rows,
      spec: {
        chart: "area",
        smooth: false,
        ...spec,
        series: [{
          field: balF,
          name: labelOf(spec, "balance", "Bakiye"),
          type: "area",
          color: theme.colors?.primary,
        }],
        referenceLines: spec.referenceLines ??
          [{ value: 0, color: theme.colors?.negative, style: "solid" }],
        // ECharts 6 throws on piecewise visualMap for line series, so the negative region is
        // shaded with a band instead of recoloring the line.
        bands: spec.bands ?? [{
          to: 0,
          color: theme.colors?.negative,
          opacity: 0.1,
          label: labelOf(spec, "negative", "Eksi bakiye"),
        }],
      },
    };
  },

  "budget-actual": (spec, rows, theme) => {
    const budF = field(spec, "budget", "budget");
    const actF = field(spec, "actual", "actual");
    const varF = field(spec, "variance", "__variance");
    const derived = rows.map((r) => {
      const b = num(safeGet(r, budF)) ?? 0;
      const a = num(safeGet(r, actF)) ?? 0;
      return { ...r, [varF]: b === 0 ? null : Math.round(((a - b) / Math.abs(b)) * 10000) / 100 };
    });
    return {
      rows: derived,
      spec: {
        chart: "bar",
        ...spec,
        yAxes: spec.yAxes ??
          [{ name: labelOf(spec, "amount", "Tutar") }, {
            name: labelOf(spec, "variance", "Sapma %"),
            position: "right",
            format: { type: "number", precision: 0, suffix: "%" },
          }],
        series: [
          {
            field: budF,
            name: labelOf(spec, "budget", "Bütçe"),
            type: "bar",
            color: theme.colors?.muted,
          },
          {
            field: actF,
            name: labelOf(spec, "actual", "Gerçekleşen"),
            type: "bar",
            color: theme.colors?.primary,
          },
          {
            field: varF,
            name: labelOf(spec, "variance", "Sapma %"),
            type: "line",
            yAxisIndex: 1,
            color: theme.colors?.warning,
            format: { type: "number", precision: 1, suffix: "%" },
            dashed: true,
          },
        ],
      },
    };
  },
};

/**
 * @param {Spec} spec
 * @param {Record<string, any>} extra
 */
function mergeVisual(spec, extra) {
  return { ...(spec.echarts ?? {}), ...extra };
}

/**
 * Applies a preset when the spec names one.
 * @param {Spec} spec
 * @param {Row[]} rows
 * @param {ThemeSpec} theme
 * @returns {{ spec: Spec, rows: Row[] }}
 */
export function applyPreset(spec, rows, theme) {
  if (!spec.preset) return { spec, rows };
  const fn = presets[spec.preset];
  if (!fn) throw new TypeError(`Unknown chart preset "${spec.preset}"`);
  const out = fn(spec, rows, theme);
  delete out.spec.preset;
  return out;
}
