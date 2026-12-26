// Converts a Codlook Chart theme into an ECharts theme object.

/** @typedef {import("../core/theme.js").ThemeSpec} ThemeSpec */

/**
 * @param {ThemeSpec} theme
 * @returns {Record<string, unknown>}
 */
export function toEChartsTheme(theme) {
  const c = theme.colors ?? {};
  const ch = theme.chart ?? {};
  const axis = {
    axisLine: { show: true, lineStyle: { color: ch.axisColor } },
    axisTick: { show: false },
    axisLabel: { color: ch.textColor },
    splitLine: { show: true, lineStyle: { color: ch.splitLineColor } },
    nameTextStyle: { color: c.muted },
  };
  return {
    color: ch.palette,
    backgroundColor: ch.background ?? "transparent",
    textStyle: { color: ch.textColor, fontFamily: theme.typography?.fontFamily },
    title: { textStyle: { color: ch.textColor }, subtextStyle: { color: c.muted } },
    legend: { textStyle: { color: ch.textColor }, pageTextStyle: { color: c.muted } },
    tooltip: {
      backgroundColor: c.surface,
      borderColor: c.border,
      textStyle: { color: ch.textColor },
      extraCssText: "box-shadow: 0 4px 12px rgba(0,0,0,.12);",
    },
    categoryAxis: axis,
    valueAxis: axis,
    timeAxis: axis,
    logAxis: axis,
    dataZoom: { textStyle: { color: c.muted }, borderColor: c.border },
    toolbox: { iconStyle: { borderColor: c.muted } },
    visualMap: { textStyle: { color: ch.textColor } },
    line: { symbolSize: 6 },
    bar: { itemStyle: { borderRadius: [2, 2, 0, 0] } },
    pie: { itemStyle: { borderColor: c.background, borderWidth: 2 } },
  };
}
