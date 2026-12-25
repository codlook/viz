import { assert, test } from "../harness.js";
import {
  axisFormat,
  buildOption,
  mergeOption,
  resolveSeries,
} from "../../src/charts/option-builder.js";
import { applyPreset } from "../../src/charts/presets.js";
import { toEChartsTheme } from "../../src/charts/theme.js";
import { lightTheme } from "../../src/core/theme.js";

const env = { theme: lightTheme, locale: "tr-TR" };
/** Intl separates currency and compact suffixes with narrow no-break spaces. @param {string} s */
const plain = (s) => s.replace(/[\u202f\u00a0]/g, " ");
const sales = [
  { month: "Ocak", region: "Ege", sales: 100, cost: 60 },
  { month: "Şubat", region: "Ege", sales: 150, cost: 70 },
  { month: "Ocak", region: "Marmara", sales: 200, cost: 90 },
  { month: "Şubat", region: "Marmara", sales: 50, cost: 20 },
];

test("resolveSeries handles yField, yFields, series and long format", () => {
  assert.deepEqual(resolveSeries({ yField: "sales" }, sales).defs, [{
    field: "sales",
    name: "sales",
  }]);
  assert.equal(resolveSeries({ yFields: ["sales", "cost"] }, sales).defs.length, 2);
  assert.equal(
    resolveSeries({ series: [{ field: "sales", name: "Satış" }] }, sales).defs[0].name,
    "Satış",
  );
  const long = resolveSeries({ yField: "sales", seriesField: "region" }, sales);
  assert.equal(long.long, true);
  assert.deepEqual(long.defs.map((d) => d.name), ["Ege", "Marmara"]);
});

test("bar chart aggregates duplicates per category and formats axis", () => {
  const opt = buildOption(
    { chart: "bar", xField: "month", yField: "sales", format: "currency:TRY" },
    sales,
    env,
  );
  assert.deepEqual(opt.xAxis.data, ["Ocak", "Şubat"]);
  assert.deepEqual(opt.series[0].data, [300, 200]);
  assert.equal(opt.series[0].type, "bar");
  // Value axes are compact by default (Intl compact notation starts at 1000).
  assert.equal(plain(opt.yAxis[0].axisLabel.formatter(1500)), "₺1,5 B");
  assert.equal(plain(opt.yAxis[0].axisLabel.formatter(150)), "₺150");
  assert.equal(opt.tooltip.trigger, "axis");
  assert.equal(opt.tooltip.valueFormatter(null), "-");
  assert.equal(opt.color[0], "#2563eb");
});

test("long format splits series, stacked and percent stacked", () => {
  const opt = buildOption(
    { chart: "column", xField: "month", yField: "sales", seriesField: "region", stacked: true },
    sales,
    env,
  );
  assert.deepEqual(opt.series.map((/** @type {any} */ s) => s.name), ["Ege", "Marmara"]);
  assert.deepEqual(opt.series[0].data, [100, 150]);
  assert.deepEqual(opt.series[1].data, [200, 50]);
  assert.equal(opt.series[0].stack, "total");
  const pct = buildOption(
    {
      chart: "column",
      xField: "month",
      yField: "sales",
      seriesField: "region",
      stacked: true,
      percentStacked: true,
    },
    sales,
    env,
  );
  assert.deepEqual(pct.series[0].data, [33.33, 75]);
  assert.equal(pct.yAxis[0].max, 100);
});

test("line/area options: smooth, area, gradient, thresholds, dataZoom, multiple axes", () => {
  const opt = buildOption(
    {
      chart: "line",
      xField: "month",
      series: [{ field: "sales", name: "Satış", smooth: true, area: true }, {
        field: "cost",
        name: "Maliyet",
        yAxisIndex: 1,
        dashed: true,
      }],
      gradient: true,
      thresholds: [{ value: 250, label: "Hedef", color: "#f00" }],
      dataZoom: "slider",
      crosshair: true,
      yAxes: [{ name: "TL" }, { name: "Maliyet", position: "right", format: "integer" }],
      labels: true,
    },
    sales,
    env,
  );
  assert.equal(opt.series[0].smooth, true);
  assert.equal(opt.series[0].areaStyle.color.type, "linear");
  assert.equal(opt.series[1].yAxisIndex, 1);
  assert.equal(opt.series[1].lineStyle.type, "dashed");
  assert.equal(opt.series[0].markLine.data[0].yAxis, 250);
  const banded = buildOption(
    {
      chart: "line",
      xField: "month",
      yField: "sales",
      bands: [{ to: 0, color: "#f00", label: "Eksi" }],
    },
    sales,
    env,
  );
  assert.equal(banded.series[0].markArea.data[0][0].yAxis, "min");
  assert.equal(banded.series[0].markArea.data[0][1].yAxis, 0);
  assert.equal(opt.series[1].markLine, undefined);
  assert.equal(opt.dataZoom.length, 1);
  assert.equal(opt.dataZoom[0].type, "slider");
  assert.equal(opt.tooltip.axisPointer.type, "cross");
  assert.equal(opt.yAxis.length, 2);
  assert.equal(opt.yAxis[1].position, "right");
  assert.equal(opt.series[0].label.show, true);
  assert.equal(opt.xAxis.boundaryGap, false);
});

test("value axis labels are compact by default; tooltips keep the full format", () => {
  const spec = {
    chart: "bar",
    xField: "month",
    yField: "sales",
    format: { type: "currency", currency: "TRY" },
  };
  const opt = /** @type {any} */ (buildOption(spec, sales, env));
  const axis = Array.isArray(opt.yAxis) ? opt.yAxis[0] : opt.yAxis;
  assert.equal(plain(axis.axisLabel.formatter(600000)), "₺600 B");
  assert.equal(plain(axis.axisLabel.formatter(2500000)), "₺2,5 Mn");
  assert.equal(plain(axis.axisLabel.formatter(120)), "₺120");
  assert.deepEqual(axisFormat("currency:TRY"), {
    type: "currency",
    currency: "TRY",
    notation: "compact",
  });
  assert.deepEqual(axisFormat({ type: "number", notation: "standard" }), {
    type: "number",
    notation: "standard",
  });
  assert.deepEqual(axisFormat("percent"), { type: "percent" });
  const standard = /** @type {any} */ (buildOption(
    { ...spec, yAxis: { format: { type: "currency", currency: "TRY", notation: "standard" } } },
    sales,
    env,
  ));
  const sAxis = Array.isArray(standard.yAxis) ? standard.yAxis[0] : standard.yAxis;
  assert.equal(plain(sAxis.axisLabel.formatter(600000)), "₺600.000,00");
});

test("horizontal bar swaps axes; scatter and bubble use value axes", () => {
  const h = buildOption({ chart: "hbar", xField: "month", yField: "sales" }, sales, env);
  assert.equal(h.yAxis.type, "category");
  assert.equal(h.xAxis[0].type, "value");
  const pts = [{ x: 1, y: 2, z: 10 }, { x: 3, y: 4, z: 40 }];
  const sc = buildOption({ chart: "scatter", xField: "x", yField: "y" }, pts, env);
  assert.equal(sc.xAxis.type, "value");
  assert.deepEqual(sc.series[0].data, [[1, 2], [3, 4]]);
  const bb = buildOption({ chart: "bubble", xField: "x", yField: "y", sizeField: "z" }, pts, env);
  assert.deepEqual(bb.series[0].data[1], [3, 4, 40]);
  assert.equal(typeof bb.series[0].symbolSize, "function");
  assert.ok(bb.series[0].symbolSize([3, 4, 40]) > bb.series[0].symbolSize([1, 2, 10]));
});

test("pie, donut and funnel build name/value data with percent labels", () => {
  const pie = buildOption({ chart: "pie", nameField: "region", valueField: "sales" }, sales, env);
  assert.deepEqual(pie.series[0].data, [{ name: "Ege", value: 250 }, {
    name: "Marmara",
    value: 250,
  }]);
  assert.equal(pie.series[0].type, "pie");
  assert.equal(
    pie.series[0].label.formatter({ name: "Ege", value: 250, percent: 50 }),
    "Ege: 250 (50%)",
  );
  const donut = buildOption(
    { chart: "donut", nameField: "region", valueField: "sales" },
    sales,
    env,
  );
  assert.deepEqual(donut.series[0].radius, ["45%", "72%"]);
  const funnel = buildOption(
    { chart: "funnel", nameField: "month", valueField: "sales" },
    sales,
    env,
  );
  assert.equal(funnel.series[0].type, "funnel");
});

test("radar, gauge, treemap, heatmap, sankey, candlestick, waterfall", () => {
  const radar = buildOption(
    { chart: "radar", xField: "month", yField: "sales", seriesField: "region" },
    sales,
    env,
  );
  assert.equal(radar.radar.indicator.length, 2);
  assert.equal(radar.series[0].data.length, 2);

  const gauge = buildOption(
    {
      chart: "gauge",
      valueField: "sales",
      aggregate: "avg",
      max: 200,
      thresholds: [{ value: 100, color: "#f00" }],
    },
    sales,
    env,
  );
  assert.equal(gauge.series[0].data[0].value, 125);
  assert.equal(gauge.series[0].max, 200);
  assert.equal(gauge.series[0].axisLine.lineStyle.color[0][0], 0.5);

  const tree = buildOption(
    { chart: "treemap", nameField: "month", valueField: "sales", seriesField: "region" },
    sales,
    env,
  );
  assert.equal(tree.series[0].data.length, 2);
  assert.equal(tree.series[0].data[0].value, 250);
  assert.equal(tree.series[0].data[0].children.length, 2);
  const hier = buildOption({
    chart: "treemap",
    idField: "id",
    parentField: "parent",
    nameField: "n",
    valueField: "v",
  }, [
    { id: 1, parent: null, n: "Root", v: 0 },
    { id: 2, parent: 1, n: "A", v: 5 },
    { id: 3, parent: 1, n: "B", v: 7 },
  ], env);
  assert.equal(hier.series[0].data[0].value, 12);

  const heat = buildOption(
    { chart: "heatmap", xField: "month", yField: "region", valueField: "sales" },
    sales,
    env,
  );
  assert.deepEqual(heat.series[0].data[2], [0, 1, 200]);
  assert.equal(heat.visualMap.max, 200);

  const sankey = buildOption({ chart: "sankey" }, [{ source: "Satış", target: "Kasa", value: 10 }, {
    source: "Kasa",
    target: "Banka",
    value: 4,
  }], env);
  assert.equal(sankey.series[0].data.length, 3);
  assert.equal(sankey.series[0].links[1].value, 4);

  const candle = buildOption({ chart: "candlestick", dateField: "d" }, [{
    d: "2026-01-01",
    open: 10,
    close: 12,
    low: 9,
    high: 13,
  }], env);
  assert.deepEqual(candle.series[0].data[0], [10, 12, 9, 13]);
  assert.equal(candle.yAxis[0].scale, true);

  const wf = buildOption({ chart: "waterfall", xField: "name", yField: "value" }, [
    { name: "Açılış", value: 100 },
    { name: "Satış", value: 50 },
    { name: "Gider", value: -30 },
    { name: "Kapanış", total: true },
  ], env);
  assert.deepEqual(wf.series[0].data, [0, 100, 120, 0]);
  assert.deepEqual(wf.series[1].data, [100, 50, null, null]);
  assert.deepEqual(wf.series[2].data, [null, null, 30, null]);
  assert.deepEqual(wf.series[3].data, [null, null, null, 120]);
  assert.deepEqual(wf.xAxis.data, ["Açılış", "Satış", "Gider", "Kapanış"]);
});

test("large data switches to sampling/large mode and disables animation", () => {
  const big = Array.from({ length: 12000 }, (_, i) => ({ x: i, y: i % 100 }));
  const line = buildOption({ chart: "line", xField: "x", yField: "y" }, big, env);
  assert.equal(line.series[0].sampling, "lttb");
  assert.equal(line.series[0].showSymbol, false);
  assert.equal(line.animation, false);
  const sc = buildOption({ chart: "scatter", xField: "x", yField: "y" }, big, env);
  assert.equal(sc.series[0].large, true);
  const small = buildOption(
    { chart: "line", xField: "x", yField: "y", largeThreshold: 20000 },
    big,
    env,
  );
  assert.equal(small.series[0].sampling, undefined);
});

test("echarts escape hatch merges deeply; mergeOption ignores unsafe keys", () => {
  const opt = buildOption(
    {
      chart: "bar",
      xField: "month",
      yField: "sales",
      echarts: { grid: { left: 40 }, series: [{ barWidth: 10 }] },
    },
    sales,
    env,
  );
  assert.equal(opt.grid.left, 40);
  assert.equal(opt.grid.containLabel, true);
  assert.deepEqual(opt.series, [{ barWidth: 10 }]);
  assert.deepEqual(mergeOption({ a: { b: 1 } }, JSON.parse('{"a":{"c":2},"__proto__":{"x":1}}')), {
    a: { b: 1, c: 2 },
  });
});

test("presets derive series and running balances", () => {
  const theme = lightTheme;
  const rows = [{ m: "Ocak", debit: 100, credit: 40 }, { m: "Şubat", debit: 20, credit: 50 }];
  const dc = applyPreset({ preset: "debit-credit", xField: "m", opening: 10 }, rows, theme);
  assert.equal(dc.spec.preset, undefined);
  assert.deepEqual(dc.rows.map((r) => r.__net), [70, 40]);
  assert.deepEqual(dc.spec.series.map((/** @type {any} */ s) => s.name), [
    "Borç",
    "Alacak",
    "Bakiye",
  ]);
  const opt = buildOption(dc.spec, dc.rows, env);
  assert.deepEqual(opt.series[2].data, [70, 40]);
  assert.equal(opt.series[2].type, "line");

  const ie = applyPreset(
    {
      preset: "income-expense",
      xField: "m",
      fields: { income: "debit", expense: "credit" },
      labels: { income: "Gelir (TL)" },
    },
    rows,
    theme,
  );
  assert.deepEqual(ie.rows.map((r) => r.__net), [60, -30]);
  assert.equal(ie.spec.series[0].name, "Gelir (TL)");

  const cf = applyPreset(
    { preset: "cash-flow", xField: "m", fields: { inflow: "debit", outflow: "credit" } },
    rows,
    theme,
  );
  assert.equal(cf.spec.series[2].yAxisIndex, 1);
  assert.deepEqual(cf.rows.map((r) => r.__cumulative), [60, 30]);

  const pl = applyPreset(
    { preset: "profit-loss", xField: "m", fields: { revenue: "debit", cost: "credit" } },
    rows,
    theme,
  );
  assert.deepEqual(pl.rows.map((r) => r.__profit), [60, -30]);
  assert.equal(pl.spec.echarts.visualMap.seriesIndex, 2);

  const ba = applyPreset(
    { preset: "budget-actual", xField: "m", fields: { budget: "debit", actual: "credit" } },
    rows,
    theme,
  );
  assert.deepEqual(ba.rows.map((r) => r.__variance), [-60, 150]);
  const baOpt = buildOption(ba.spec, ba.rows, env);
  assert.equal(baOpt.yAxis[1].axisLabel.formatter(12), "12%");

  const bal = applyPreset(
    { preset: "balance", xField: "m", fields: { balance: "debit" } },
    rows,
    theme,
  );
  assert.equal(bal.spec.chart, "area");
  assert.equal(bal.spec.bands[0].to, 0);
  assert.equal(bal.spec.echarts, undefined);
  assert.throws(() => applyPreset({ preset: "nope" }, rows, theme), "Unknown chart preset");
});

test("toEChartsTheme maps palette and colors", () => {
  const t = toEChartsTheme(lightTheme);
  assert.deepEqual(t.color, lightTheme.chart?.palette);
  assert.equal(/** @type {any} */ (t.categoryAxis).axisLabel.color, lightTheme.chart?.textColor);
});

test("line charts auto-detect numeric and date x axes; bars stay categorical", () => {
  const numeric = [{ x: 3, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 3 }];
  const line = buildOption({ chart: "line", xField: "x", yField: "y" }, numeric, env);
  assert.equal(line.xAxis.type, "value");
  assert.deepEqual(line.series[0].data, [[1, 2], [2, 3], [3, 1]]);
  const bar = buildOption({ chart: "bar", xField: "x", yField: "y" }, numeric, env);
  assert.equal(bar.xAxis.type, "category");
  assert.deepEqual(bar.xAxis.data, ["3", "1", "2"]);
  const dated = [{ d: "2026-02-01", y: 1 }, { d: "2026-01-01", y: 2 }];
  const time = buildOption({ chart: "area", xField: "d", yField: "y" }, dated, env);
  assert.equal(time.xAxis.type, "time");
  assert.equal(time.series[0].data[0][1], 2);
  assert.ok(time.series[0].data[0][0] < time.series[0].data[1][0]);
  const forced = buildOption(
    { chart: "line", xField: "x", yField: "y", xAxisType: "category" },
    numeric,
    env,
  );
  assert.equal(forced.xAxis.type, "category");
  assert.deepEqual(forced.series[0].data, [1, 2, 3]);
});
