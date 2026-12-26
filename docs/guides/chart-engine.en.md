# Chart Engine

The `chart` component is built on Apache ECharts (Apache-2.0) and is lazy-loaded. It provides 17
chart types, financial presets, threshold and reference lines, drill-down, a large-data mode and
PNG/SVG export. The data pipeline (`filters`, `groupBy`, `aggregates`, `sort`) is the same as in
other components.

## Chart types

`chart`: `line`, `area`, `bar`, `column`, `hbar`, `pie`, `donut`, `scatter`, `bubble`, `radar`,
`funnel`, `gauge`, `treemap`, `heatmap`, `waterfall`, `sankey`, `candlestick`.

```json live
{
  "type": "chart",
  "chart": "line",
  "title": "Income and expense",
  "data": [
    { "ay": "Oca", "gelir": 120, "gider": 90 },
    { "ay": "Şub", "gelir": 135, "gider": 100 },
    { "ay": "Mar", "gelir": 150, "gider": 95 },
    { "ay": "Nis", "gelir": 142, "gider": 110 }
  ],
  "xField": "ay",
  "yFields": ["gelir", "gider"],
  "smooth": true,
  "area": true,
  "format": "currency",
  "legend": true,
  "height": 280
}
```

Set the `chart` value to `bar`, `area`, `hbar` or `radar` to see the same data as different types.

## Field mapping

| Type                                                                      | Required fields                                                 | Optional                                                                                         |
| ------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `line`, `area`, `bar`, `column`, `hbar`, `scatter`, `bubble`, `waterfall` | `xField` + `yField`/`yFields` or `series`                       | `seriesField` (build series from long format), `sizeField` (bubble), `stacked`, `percentStacked` |
| `pie`, `donut`, `funnel`, `gauge`                                         | `nameField` + `valueField`                                      | `radius`, `roseType`, `min`/`max` (gauge)                                                        |
| `treemap`                                                                 | `nameField` + `valueField`                                      | `parentField`/`idField` (hierarchy)                                                              |
| `heatmap`                                                                 | `xField`, `yField`, `valueField`                                | `min`, `max`, `colors`                                                                           |
| `sankey`                                                                  | `sourceField`, `targetField`, `valueField`                      |                                                                                                  |
| `candlestick`                                                             | `dateField`, `openField`, `closeField`, `lowField`, `highField` | `dataZoom`                                                                                       |

### Series definitions

The `series` array gives each series a name, type, color, axis and style; this is how mixed charts
are made.

```json live
{
  "type": "chart",
  "chart": "bar",
  "title": "Sales (column) and target (line)",
  "data": [
    { "ay": "Oca", "satis": 120, "hedef": 110, "marj": 0.21 },
    { "ay": "Şub", "satis": 135, "hedef": 120, "marj": 0.24 },
    { "ay": "Mar", "satis": 118, "hedef": 130, "marj": 0.18 }
  ],
  "xField": "ay",
  "series": [
    { "field": "satis", "name": "Sales", "type": "bar" },
    { "field": "hedef", "name": "Target", "type": "line", "dashed": true },
    { "field": "marj", "name": "Margin", "type": "line", "yAxisIndex": 1, "smooth": true }
  ],
  "yAxes": [{ "format": "number" }, { "format": "percent", "position": "right" }],
  "labels": true
}
```

### Long format

If the rows are in `(x, series, value)` form, `seriesField` turns each category into a series; you
can also summarize first with `groupBy` + `aggregates`.

```json live
{
  "type": "chart",
  "chart": "bar",
  "stacked": true,
  "data": [
    { "ay": "Oca", "kanal": "Web", "tutar": 50 },
    { "ay": "Oca", "kanal": "Mağaza", "tutar": 70 },
    { "ay": "Şub", "kanal": "Web", "tutar": 65 },
    { "ay": "Şub", "kanal": "Mağaza", "tutar": 60 },
    { "ay": "Mar", "kanal": "Web", "tutar": 80 },
    { "ay": "Mar", "kanal": "Mağaza", "tutar": 55 }
  ],
  "xField": "ay",
  "yField": "tutar",
  "seriesField": "kanal",
  "height": 260
}
```

## Financial presets

`preset` sets up accounting charts with a single key. The default field names are in parentheses;
they are changed with `fields`.

| Preset               | What it draws                           | Fields                                       |
| -------------------- | --------------------------------------- | -------------------------------------------- |
| `income-expense`     | Income/expense columns + net line       | `income`, `expense`                          |
| `collection-payment` | Collection/payment + net                | `collection`, `payment`                      |
| `debit-credit`       | Debit/credit + running balance          | `debit`, `credit`                            |
| `cash-flow`          | Inflow/outflow + cumulative cash        | `inflow`, `outflow`, `cumulative`; `opening` |
| `profit-loss`        | Revenue, cost, profit                   | `revenue`, `cost`                            |
| `balance`            | Balance area; colored positive/negative | `balance`                                    |
| `budget-actual`      | Budget/actual + variance                | `budget`, `actual`                           |

```json live
{
  "type": "chart",
  "preset": "cash-flow",
  "title": "Cash flow",
  "data": [
    { "ay": "Oca", "giris": 100, "cikis": 80 },
    { "ay": "Şub", "giris": 90, "cikis": 110 },
    { "ay": "Mar", "giris": 140, "cikis": 95 },
    { "ay": "Nis", "giris": 120, "cikis": 100 }
  ],
  "xField": "ay",
  "fields": { "inflow": "giris", "outflow": "cikis" },
  "opening": 50,
  "format": "currency"
}
```

## Thresholds, reference lines, bands

```json live
{
  "type": "chart",
  "chart": "line",
  "data": [
    { "gun": "Pzt", "stok": 420 },
    { "gun": "Sal", "stok": 380 },
    { "gun": "Çar", "stok": 290 },
    { "gun": "Per", "stok": 240 },
    { "gun": "Cum", "stok": 180 }
  ],
  "xField": "gun",
  "yField": "stok",
  "thresholds": [{ "value": 250, "label": "Critical stock", "color": "#dc2626" }],
  "referenceLines": [{ "value": 300, "label": "Target" }],
  "bands": [{ "from": 0, "to": 250, "color": "#dc2626", "opacity": 0.08, "label": "Risk" }],
  "height": 260
}
```

`thresholds` colors the points that cross the threshold; `referenceLines` adds horizontal/vertical
marker lines, and `bands` adds shaded ranges.

## Drill-down

`drillDown.levels` regroups by the next field when clicked; a breadcrumb trail lets you go back. The
`drill` event is emitted at every level.

```json live
{
  "type": "chart",
  "chart": "bar",
  "title": "Region → city → customer (click)",
  "data": [
    { "bolge": "Ege", "sehir": "İzmir", "musteri": "A", "tutar": 40 },
    { "bolge": "Ege", "sehir": "İzmir", "musteri": "B", "tutar": 25 },
    { "bolge": "Ege", "sehir": "Aydın", "musteri": "C", "tutar": 15 },
    { "bolge": "Marmara", "sehir": "İstanbul", "musteri": "D", "tutar": 90 },
    { "bolge": "Marmara", "sehir": "Bursa", "musteri": "E", "tutar": 35 }
  ],
  "xField": "bolge",
  "yField": "tutar",
  "aggregate": "sum",
  "drillDown": { "levels": ["bolge", "sehir", "musteri"] }
}
```

## Axes, format, interaction

| Key                                        | Description                                                                                                                                                                |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xAxis`, `yAxis`, `yAxes`                  | Axis title, `format`, `min`/`max`, `position`, `xAxisType` (`category`/`time`/`value`)                                                                                     |
| `format`                                   | Value format: used in tooltips, labels and axes; value axis labels are compact by default ("600 B", "2,5 Mn"), use `yAxis.format.notation: "standard"` for the full format |
| `legend`, `tooltip`, `crosshair`, `labels` | `true`/`false` or an object                                                                                                                                                |
| `dataZoom`                                 | `true`, `"slider"`, `"inside"` or an object                                                                                                                                |
| `toolbox`                                  | ECharts toolbox (save, zoom)                                                                                                                                               |
| `colors`, `colorField`                     | Palette or a per-row color field                                                                                                                                           |
| `animation`                                | Default `true`; `false` in tests and report printing                                                                                                                       |
| `renderer`                                 | `canvas` (default) or `svg`                                                                                                                                                |
| `largeThreshold`                           | Series exceeding this row count switch to ECharts "large" mode (default 10,000)                                                                                            |
| `echarts`                                  | Raw ECharts object deep-merged last into the generated option (escape hatch)                                                                                               |

## Events and API

```js
handle.on("click", (e) => console.log(e.name, e.value, e.row));
handle.on("drill", (e) => console.log(e.level, e.path));
const png = await handle.export("png", { pixelRatio: 2, background: "#fff" });
const svg = await handle.export("svg"); // with renderer "svg"
const option = await handle.export("option"); // ECharts option (JSON text)
```

The chart redraws itself via `ResizeObserver` when its container is resized; `height` can be a
number (px) or `"100%"`.

## Performance

ECharts is lazy-loaded once (about 1.1 MB uncompressed). For measured values see
[Performance](#/performance). For series with more than 10,000 points, `largeThreshold` and
`sampling` kick in automatically; `animation: false` speeds up the first render.

## Schema

```cc-schema chart
```
