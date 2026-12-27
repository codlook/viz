# Components

Every component also accepts the base keys (`title`, `subtitle`, `data`, `datasource`, `filters`,
`computed`, `groupBy`, `aggregates`, `sort`, `page`, `visible`, `theme`, `locale`, `class`,
`style`). Field names are yours: nothing is hard-coded to English or Turkish.

Contents: [chart](#chart) · [table](#table) · [pivot](#pivot) · [stat](#stat) ·
[text / html](#text-and-html) · [row / column](#row-and-column) · [map](#map) · [barcode](#barcode)
· [report](#report) · [dashboard](#dashboard) · [designer](#designer) · [events](#events)

## chart

`chart`: `line`, `area`, `bar`, `column`, `hbar`, `pie`, `donut`, `scatter`, `bubble`, `radar`,
`funnel`, `gauge`, `treemap`, `heatmap`, `waterfall`, `sankey`, `candlestick`.

| Type                                                                      | Required                                                        | Optional                                                                                         |
| ------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `line`, `area`, `bar`, `column`, `hbar`, `scatter`, `bubble`, `waterfall` | `xField` + `yField` / `yFields` / `series`                      | `seriesField` (long format), `sizeField` (bubble), `stacked`, `percentStacked`, `smooth`, `area` |
| `pie`, `donut`, `funnel`, `gauge`                                         | `nameField` + `valueField`                                      | `radius`, `roseType`, `min`/`max` (gauge)                                                        |
| `treemap`                                                                 | `nameField` + `valueField`                                      | `parentField` / `idField`                                                                        |
| `heatmap`                                                                 | `xField`, `yField`, `valueField`                                | `min`, `max`, `colors`                                                                           |
| `sankey`                                                                  | `sourceField`, `targetField`, `valueField`                      |                                                                                                  |
| `candlestick`                                                             | `dateField`, `openField`, `closeField`, `lowField`, `highField` | `dataZoom`                                                                                       |

Other keys: `aggregate` (summarise duplicate x values: `"sum"`), `format`, `xAxis`, `yAxis`, `yAxes`
(array for a second axis), `xAxisType` (`category` / `time` / `value`), `legend`, `tooltip`,
`crosshair`, `labels`, `dataZoom` (`true`, `"slider"`, `"inside"`), `toolbox`, `colors`,
`colorField`, `thresholds`, `referenceLines`, `bands`, `drillDown`, `animation` (`false` in tests
and print), `height` (px or `"100%"`), `renderer` (`canvas` / `svg`), `largeThreshold`, `echarts`
(raw ECharts option merged last: escape hatch).

Mixed series with a second axis:

```json
{
  "type": "chart",
  "chart": "bar",
  "data": [{ "m": "Jan", "sales": 120, "target": 110, "margin": 0.21 }],
  "xField": "m",
  "series": [
    { "field": "sales", "name": "Sales", "type": "bar" },
    { "field": "target", "name": "Target", "type": "line", "dashed": true },
    { "field": "margin", "name": "Margin", "type": "line", "yAxisIndex": 1 }
  ],
  "yAxes": [{ "format": "number" }, { "format": "percent", "position": "right" }],
  "labels": true
}
```

Long format (`(x, series, value)` rows):
`"xField": "month", "yField": "amount", "seriesField":
"channel", "stacked": true`.

Thresholds and bands: `"thresholds": [{ "value": 250, "label": "Critical", "color": "#dc2626" }]`,
`"referenceLines": [{ "value": 300, "label": "Target" }]`,
`"bands": [{ "from": 0, "to": 250, "color": "#dc2626", "opacity": 0.08 }]`.

Drill-down: `"drillDown": { "levels": ["region", "city", "customer"] }` with `aggregate: "sum"`; the
`drill` event fires per level and a breadcrumb goes back.

Financial presets (`preset` replaces `chart`; default field names in `fields`):

| `preset`             | Draws                               | `fields` keys                                |
| -------------------- | ----------------------------------- | -------------------------------------------- |
| `income-expense`     | income / expense columns + net line | `income`, `expense`                          |
| `collection-payment` | collection / payment + net          | `collection`, `payment`                      |
| `debit-credit`       | debit / credit + running balance    | `debit`, `credit`                            |
| `cash-flow`          | inflow / outflow + cumulative cash  | `inflow`, `outflow`, `cumulative`; `opening` |
| `profit-loss`        | revenue, cost, profit               | `revenue`, `cost`                            |
| `balance`            | balance area coloured by sign       | `balance`                                    |
| `budget-actual`      | budget / actual + variance          | `budget`, `actual`                           |

```json
{
  "type": "chart",
  "preset": "cash-flow",
  "xField": "month",
  "fields": { "inflow": "in", "outflow": "out" },
  "opening": 50,
  "format": "currency"
}
```

Export: `png` (`{ pixelRatio, background }`), `svg` (with `renderer: "svg"`), `option`.

## table

Dependency-free grid: virtual scrolling (default when `height` is set), multi-sort, column filters,
search, grouping with subtotals, pinned columns, inline editing, selection, clipboard, master-detail
rows, conditional styles, CSV/TSV/JSON export. Without `columns` they are derived from the data.

Column keys: `field`, `header`, `type` (`string` / `number` / `date` / `boolean`), `format`,
`width`, `minWidth`, `maxWidth`, `align`, `wrap`, `sortable`, `filterable`, `hidden`, `hideable`,
`pinned` (`"left"` / `"right"`), `expr` (computed cell), `template` (`{{ }}` text), `aggregate`,
`aggregateFormat`, `colorBySign`, `blankZero`, `styles`
(`[{ when, class, color, background, bold,
italic }]`), `editable`, `editor` (`text` / `number` /
`select` / `date` / `checkbox`), `options`, `validate` (expression over `value`). `columnDefaults`
applies to all columns.

Table keys: `height`, `maxHeight`, `virtual`, `overscan`, `striped`, `bordered`, `compact`,
`rowNumbers`, `sortable`, `multiSort`, `filterable`, `searchable`, `toolbar`, `columnMenu`,
`resizable`, `selection` (`"single"` / `"multiple"`), `checkbox`, `editable`, `copy`, `paste`,
`pagination`, `pageSize`, `pageSizes`, `subtotals`, `showTotals`, `totalsLabel`, `subtotalLabel`,
`groupsCollapsed`, `groupCount`, `rowStyles` (`[{ when, background, bold… }]`), `rowClass`, `detail`
(any component spec, row fields in scope), `detailHeight`, `emptyText`, `csvSeparator`, `currency`,
`autoColumns`.

```json
{
  "type": "table",
  "data": [{ "date": "2026-03-01", "account": "Acme", "debit": 12500, "credit": 0 }],
  "columns": [
    { "field": "date", "header": "Date", "type": "date", "width": 110 },
    { "field": "account", "header": "Account", "pinned": "left" },
    {
      "field": "debit",
      "header": "Debit",
      "type": "number",
      "format": "currency",
      "aggregate": "sum",
      "blankZero": true
    },
    {
      "field": "credit",
      "header": "Credit",
      "type": "number",
      "format": "currency",
      "aggregate": "sum",
      "blankZero": true
    },
    {
      "field": "balance",
      "header": "Balance",
      "type": "number",
      "format": "currency",
      "expr": "debit - credit",
      "colorBySign": true
    }
  ],
  "groupBy": "account",
  "subtotals": true,
  "showTotals": true,
  "searchable": true,
  "striped": true,
  "height": 420
}
```

`groupBy` on a table shows collapsible groups (rows stay); add `aggregates` to summarise first.
Server-side paging: put `pagination.mode: "server"` on the data source; the table forwards page,
sort, filter and search to it. Editing: the `edit` event carries `{ row, field, value, previous }`;
failed `validate` emits `editInvalid` and reverts. Export: `csv`, `tsv`, `json`, `rows`; for XLSX or
PDF wrap the table in a `report`.

## pivot

```json
{
  "type": "pivot",
  "rows": { "field": "region", "label": "Region" },
  "columns": { "field": "date", "dateUnit": "month" },
  "values": [{ "field": "amount", "fn": "sum", "header": "Amount" }],
  "format": "currency",
  "rowTotals": true,
  "columnTotals": true
}
```

`rows` / `columns`: a field name or `{ field, label, sort, dateUnit }` (`month` / `quarter` /
`year`); arrays nest levels. `values[]`: `{ field, fn, header, format, expr }`. Also `columnSort`,
`maxColumns` (default 100), `blankZero`, `pinRows`, `compact`, `toolbar`. `filters` / `computed`
apply to the raw rows before pivoting. Draws with the table engine, so search, sort and CSV work.

## stat

`field` + `fn` (any aggregator), or `expr` (`rows` and `totals` in scope), or `value` (constant).
`format`, `label`, `colorBySign`, `card`, `compare: { value, label }` (shows delta and percent).

```json
{
  "type": "stat",
  "label": "Gross profit",
  "expr": "sum(rows, 'sales') - sum(rows, 'cost')",
  "format": "currency",
  "colorBySign": true
}
```

## text and html

`text`: `text` with `{{ }}` templates, `as` (`p`, `h1`…`h6`, `small`, `span`), `align`; always
written as text. `html`: `html` string through the allow-list sanitizer (`script`, `on*`,
`javascript:` are stripped); `allowDataImage` permits base64 raster images.

```json
{
  "type": "text",
  "as": "h3",
  "text": "{{ count }} customers, total {{ format(sum(rows, 'amount'), 'currency') }}"
}
```

## row and column

`components[]` laid out horizontally (`row`) or vertically (`column`); `gap`, `minColumnWidth`,
`inheritData` (default true). Children use the container's rows unless they bring their own.

```json
{
  "type": "row",
  "data": [{ "sales": 12000, "cost": 9000 }],
  "components": [
    { "type": "stat", "label": "Sales", "field": "sales", "fn": "sum", "format": "currency" },
    { "type": "stat", "label": "Cost", "field": "cost", "fn": "sum", "format": "currency" }
  ]
}
```

## map

Single layer shortcut: `latField`, `lngField`, `labelField`, `valueField`, `format`, `popup`,
`tooltip`. Multiple layers: `layers[]` with `type`:

| Layer        | Required                                       | Options                                                                                                     |
| ------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `markers`    | `latField`, `lngField`                         | `labelField`, `valueField`, `colorField`, `sizeField` + `minRadius`/`maxRadius`, `icon`, `popup`, `tooltip` |
| `cluster`    | `latField`, `lngField`                         | marker clustering                                                                                           |
| `heat`       | `latField`, `lngField`                         | `valueField`, `radius`, `blur`, `maxIntensity`, `gradient`                                                  |
| `circles`    | `latField`, `lngField`                         | `radius` (m), `fillColor`, `fillOpacity`                                                                    |
| `polylines`  | `pathField` or `groupField` + `orderField`     | `color`, `weight`, `dashArray`                                                                              |
| `polygons`   | `pathField`                                    | `fillColor`, `fillOpacity`                                                                                  |
| `geojson`    | `geo` (URL or FeatureCollection)               | `style`, `highlight`, `popup`                                                                               |
| `choropleth` | `geo`, `keyProperty`, `keyField`, `valueField` | `aggregate`, `scale` (`quantize` / `quantile` / `linear`, `colors`, `steps`), `format`                      |

`geo: "turkey-provinces"` is built in (81 provinces, names matched ignoring Turkish case). View:
`center`, `zoom`, `minZoom`, `maxZoom`, `fit`, `padding`, `tiles` (default OpenStreetMap), `legend`,
`controls`, `roam`, `provider` (`leaflet` default, `echarts` for tile-less choropleth), `height`.
`clickFilter: "field"` turns clicks into a dashboard filter.

```json
{
  "type": "map",
  "height": 380,
  "data": [{ "province": "İstanbul", "amount": 420 }, { "province": "Ankara", "amount": 210 }],
  "layers": [
    {
      "type": "choropleth",
      "geo": "turkey-provinces",
      "keyProperty": "name",
      "keyField": "province",
      "valueField": "amount",
      "aggregate": "sum",
      "scale": { "type": "quantize", "steps": 5 },
      "format": "currency"
    }
  ],
  "legend": true
}
```

Export: `png` (needs tile CORS; vector layers always), `geojson`, `model`.

## barcode

`value` (text or `{{ }}` template; `rows`, `params`, `filters` in scope) or `field` (first row).
`format`: `code128` (default for logistics), `code39`, `ean13`, `ean8`, `upc`, `itf14`, `msi`,
`pharmacode`, `codabar`, `qr` (`errorCorrection` L/M/Q/H). Appearance: `width`, `height`,
`displayValue`, `text`, `fontSize`, `margin`, `background`, `lineColor`, `label`. Invalid values
(bad EAN check digit, empty value) are visible errors, never a blank frame. Inside a report the
barcode becomes an image in PDF / DOCX / PNG. Export: `png`, `svg`, `value`.

```json
{
  "type": "barcode",
  "value": "https://example.com/order/{{ params.order }}",
  "format": "qr",
  "width": 3
}
```

## report

See [reports.md](reports.md) for the full structure. Short form:

```json
{
  "type": "report",
  "title": "Monthly Sales",
  "company": { "name": "Example Inc." },
  "period": { "from": "2026-01-01", "to": "2026-01-31" },
  "page": { "size": "A4", "orientation": "portrait", "margins": 36 },
  "footer": { "left": "{{ date }}", "right": "Page {{ page }} / {{ pages }}" },
  "components": [
    {
      "type": "text",
      "text": "{{ count }} transactions totalling {{ format(sum(rows, 'amount'), 'currency') }}."
    },
    {
      "type": "chart",
      "chart": "bar",
      "sectionTitle": "By month",
      "xField": "month",
      "yField": "amount",
      "height": 220,
      "animation": false
    },
    {
      "type": "table",
      "sectionTitle": "Details",
      "pageBreak": "before",
      "columns": [
        { "field": "date", "type": "date" },
        { "field": "amount", "type": "number", "format": "currency", "aggregate": "sum" }
      ]
    }
  ]
}
```

Each child takes `sectionTitle` and `pageBreak` (`before` / `after` / `avoid`). Toolbar buttons
export PDF, Excel, HTML and print; `showToolbar: false`, `fileName`.

## dashboard

```json
{
  "type": "dashboard",
  "columns": 12,
  "rowHeight": 44,
  "datasources": {
    "sales": { "type": "rest", "url": "/api/sales", "mapping": { "items": "data.items" } }
  },
  "filters": [
    { "field": "region", "label": "Region", "type": "select" },
    { "field": "date", "label": "Period", "type": "daterange", "default": "thisYear" }
  ],
  "widgets": [
    {
      "id": "k1",
      "x": 0,
      "y": 0,
      "w": 3,
      "h": 2,
      "component": {
        "type": "stat",
        "datasource": "sales",
        "field": "amount",
        "fn": "sum",
        "format": "currency"
      }
    },
    {
      "id": "c1",
      "x": 3,
      "y": 0,
      "w": 9,
      "h": 4,
      "title": "Monthly",
      "component": {
        "type": "chart",
        "chart": "area",
        "datasource": "sales",
        "xField": "month",
        "yField": "amount"
      }
    },
    {
      "id": "t1",
      "x": 0,
      "y": 4,
      "w": 12,
      "h": 6,
      "component": { "type": "table", "datasource": "sales", "groupBy": "region" }
    }
  ],
  "storage": { "key": "sales-dashboard", "mode": "local" }
}
```

Widget keys: `id`, `x`, `y`, `w`, `h`, `minW`, `minH`, `maxW`, `maxH`, `static`, `title`,
`subtitle`, `card`, `menu`, `visible`, `applyFilters` (`false` exempts from global filters),
`component` or `template` + `with` (`{{ tpl.* }}` placeholders from `templates`). Layout: `columns`,
`rowHeight`, `gap`, `breakpoints` (`{ "768": 4, "1024": 8 }`), `compact`, `editable`, `pages[]` +
`page`. Filters: `field`, `label`, `type` (`select`, `multiselect`, `text`, `number`, `date`,
`daterange`), `options` / `optionsFrom`, `default`, `op`, `presets`, `apply` (`change` / `button`);
`filterBar: { position: "none" }` hides the bar. `crossFilter` (default true): clicking a chart
slice or map feature filters the rest. `refresh` (ms) re-fetches all sources; `toolbar` buttons
(`edit`, `refresh`, `save`, `reset`, `export`, `fullscreen`) can be switched off. Only positions are
persisted; definitions always come from the JSON.

## designer

```json
{
  "type": "designer",
  "height": 640,
  "data": [{ "region": "West", "amount": 1200 }],
  "document": { "type": "report", "title": "Draft", "components": [] }
}
```

Visual editor with component library, drag-and-drop canvas, property panel, band editor, data source
test, theme editor, preview and JSON import/export. `handle.export("spec")` returns the edited
document, ready for `render()`. `storage` keeps drafts in `localStorage` (`mode: "session"` or
`"none"` on shared devices).

## Events

`handle.on(event, fn)` returns an unsubscribe function.

| Component | Events                                                                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| all       | `ready`, `data`, `error`, `retry`, `live`                                                                                                                         |
| chart     | `click` (`{ name, value, row }`), `drill` (`{ level, path }`)                                                                                                     |
| table     | `rowClick`, `cellClick`, `select`, `sort`, `filter`, `search`, `page`, `edit`, `editInvalid`, `copy`, `paste`, `columns`, `columnResize`, `groupToggle`, `expand` |
| map       | `click`, `select`                                                                                                                                                 |
| dashboard | `layout`, `page`, `filters`, `select`, `edit`, `refresh`                                                                                                          |
| report    | `report:params`                                                                                                                                                   |
| designer  | `change`, `select`, `mode`                                                                                                                                        |
