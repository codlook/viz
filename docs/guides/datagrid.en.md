# DataGrid

The `table` component is a dependency-free data table: virtual scrolling, multi-column sorting,
column filters, search, grouping and subtotals, pinned columns, inline editing, selection, clipboard
copy/paste, master-detail rows, conditional styles and CSV/TSV/JSON export.

## Basic usage

```json live
{
  "type": "table",
  "title": "Account transactions",
  "data": [
    {
      "tarih": "2026-03-01",
      "cari": "Acme Ltd.",
      "borc": 12500,
      "alacak": 0,
      "vade": "2026-04-01"
    },
    { "tarih": "2026-03-03", "cari": "Beta A.Ş.", "borc": 0, "alacak": 4000, "vade": "2026-03-20" },
    { "tarih": "2026-03-05", "cari": "Acme Ltd.", "borc": 0, "alacak": 7500, "vade": "2026-03-30" },
    { "tarih": "2026-03-09", "cari": "Gama San.", "borc": 9800, "alacak": 0, "vade": "2026-05-09" }
  ],
  "columns": [
    { "field": "tarih", "header": "Date", "type": "date", "width": 110 },
    { "field": "cari", "header": "Account", "pinned": "left" },
    {
      "field": "borc",
      "header": "Debit",
      "type": "number",
      "format": "currency",
      "aggregate": "sum",
      "blankZero": true
    },
    {
      "field": "alacak",
      "header": "Credit",
      "type": "number",
      "format": "currency",
      "aggregate": "sum",
      "blankZero": true
    },
    {
      "field": "bakiye",
      "header": "Balance",
      "type": "number",
      "format": "currency",
      "expr": "borc - alacak",
      "colorBySign": true
    },
    { "field": "vade", "header": "Due date", "type": "date" }
  ],
  "searchable": true,
  "showTotals": true,
  "striped": true,
  "rowNumbers": true
}
```

## Columns

| Key                                                      | Description                                                                                     |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `field`, `header`                                        | Data field and heading; without `columns`, they are derived from the data with `autoColumns`    |
| `type`                                                   | `string`, `number`, `date`, `boolean`; determines sorting, filtering and alignment              |
| `format`                                                 | Format name or object                                                                           |
| `width`, `minWidth`, `maxWidth`, `align`, `wrap`         | Sizing and alignment; with `resizable` the user changes it by dragging                          |
| `sortable`, `filterable`, `hidden`, `hideable`, `pinned` | Behavior; `pinned`: `"left"`/`"right"`                                                          |
| `expr`, `template`                                       | Computed cell value / `{{ }}` text                                                              |
| `aggregate`, `aggregateFormat`                           | Aggregator for footer and subtotals                                                             |
| `colorBySign`, `blankZero`                               | Sign coloring and zero hiding for financial columns                                             |
| `styles`                                                 | `[{ when, class, color, background, bold, italic }]` conditional cell styles                    |
| `editable`, `editor`, `options`, `validate`              | Editing: `text`, `number`, `select`, `date`, `checkbox`; the `validate` expression sees `value` |

`columnDefaults` holds the common settings applied to all columns.

## Grouping and subtotals

```json live
{
  "type": "table",
  "data": [
    { "bolge": "Ege", "sehir": "İzmir", "tutar": 400 },
    { "bolge": "Ege", "sehir": "Aydın", "tutar": 150 },
    { "bolge": "Marmara", "sehir": "İstanbul", "tutar": 900 },
    { "bolge": "Marmara", "sehir": "Bursa", "tutar": 300 },
    { "bolge": "Akdeniz", "sehir": "Antalya", "tutar": 250 }
  ],
  "groupBy": "bolge",
  "columns": [
    { "field": "bolge", "header": "Region" },
    { "field": "sehir", "header": "City" },
    {
      "field": "tutar",
      "header": "Amount",
      "type": "number",
      "format": "currency",
      "aggregate": "sum"
    }
  ],
  "subtotals": true,
  "showTotals": true,
  "groupCount": true,
  "groupsCollapsed": false
}
```

`groupBy` on a table shows the rows as collapsible groups (it does not summarize the data); when
used together with `aggregates`, the data is summarized first. Provide an array for multiple levels.

## Pivot table

The `pivot` component turns long rows into a row dimension × column dimension × measure matrix and
draws the result with DataGrid: virtual scrolling, sorting, search, the column menu, CSV and report
export all work the same way.

```json live
{
  "type": "pivot",
  "data": [
    { "bolge": "Ege", "urun": "A", "ay": "2026-01-10", "tutar": 100 },
    { "bolge": "Ege", "urun": "B", "ay": "2026-01-20", "tutar": 50 },
    { "bolge": "Ege", "urun": "A", "ay": "2026-02-05", "tutar": 70 },
    { "bolge": "Marmara", "urun": "A", "ay": "2026-01-15", "tutar": 300 },
    { "bolge": "Marmara", "urun": "B", "ay": "2026-03-01", "tutar": 20 },
    { "bolge": "Akdeniz", "urun": "B", "ay": "2026-02-11", "tutar": 90 }
  ],
  "rows": { "field": "bolge", "label": "Region" },
  "columns": { "field": "ay", "dateUnit": "month" },
  "values": [{ "field": "tutar", "fn": "sum", "header": "Amount" }],
  "format": "currency",
  "compact": true,
  "toolbar": false
}
```

| Key                              | Description                                                                                        |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| `rows`                           | Row dimensions: field name or `{ field, label, sort, dateUnit }`; an array gives nested levels     |
| `columns`                        | Column dimensions; each distinct value becomes a column group (month/quarter/year with `dateUnit`) |
| `values`                         | Measures: `{ field, fn, header, format, expr }`; `fn` is any registered aggregator                 |
| `rowTotals`, `columnTotals`      | Total column per measure and grand total row; non-additive measures (avg) stay empty in the footer |
| `columnSort`, `maxColumns`       | Column key order and safety limit (default 100)                                                    |
| `filters`, `computed`            | Applied to the raw rows **before** the pivot; table search/sorting works on the matrix             |
| `format`, `blankZero`, `pinRows` | Format of measure columns, showing zeros as blank, pinning dimension columns to the left           |

If the finance module is loaded, `sum`/`avg` are calculated with Decimal; dashboard filters and
named data sources work the same way as with the table. The pure operation is exported as
`pivot(rows, spec)`.

## Editing, selection and clipboard

```json live
{
  "type": "table",
  "data": [
    { "urun": "Kalem", "adet": 10, "birim": 4.5, "durum": "aktif" },
    { "urun": "Defter", "adet": 3, "birim": 22, "durum": "pasif" }
  ],
  "editable": true,
  "selection": "multiple",
  "checkbox": true,
  "paste": true,
  "columns": [
    { "field": "urun", "header": "Product", "editable": true },
    {
      "field": "adet",
      "header": "Quantity",
      "type": "number",
      "editor": "number",
      "editable": true,
      "validate": "value >= 0"
    },
    {
      "field": "birim",
      "header": "Unit",
      "type": "number",
      "format": "currency",
      "editable": true
    },
    {
      "field": "durum",
      "header": "Status",
      "editor": "select",
      "options": ["aktif", "pasif"],
      "editable": true
    },
    {
      "field": "toplam",
      "header": "Total",
      "type": "number",
      "format": "currency",
      "expr": "adet * birim"
    }
  ]
}
```

Double-click a cell or press Enter; the `edit` event carries `{ row, field, value, previous }`, and
if `validate` fails, `editInvalid` is emitted and the value is reverted. `copy` writes the selected
rows to the clipboard as TSV; `paste` distributes the rows on the clipboard into editable cells.

## Conditional row styles and master-detail

```json live
{
  "type": "table",
  "data": [
    {
      "cari": "Acme",
      "bakiye": -1200,
      "vadeGecikme": 35,
      "hareketler": [{ "t": "2026-01-10", "tutar": -1200 }]
    },
    {
      "cari": "Beta",
      "bakiye": 300,
      "vadeGecikme": 0,
      "hareketler": [{ "t": "2026-02-01", "tutar": 300 }]
    }
  ],
  "columns": [
    { "field": "cari", "header": "Account" },
    {
      "field": "bakiye",
      "header": "Balance",
      "type": "number",
      "format": "currency",
      "colorBySign": true
    },
    { "field": "vadeGecikme", "header": "Delay (days)", "type": "number" }
  ],
  "rowStyles": [{ "when": "vadeGecikme > 30", "background": "#fee2e2", "bold": true }],
  "detail": {
    "type": "text",
    "text": "{{ len(hareketler) }} transactions for {{ cari }}; first date {{ hareketler[0].t }}"
  },
  "detailHeight": 60
}
```

The arrow at the start of the row opens the `detail` component; `detail` can be any component
definition (a nested table, a chart), and the row fields are in the template scope.

## Virtual scrolling and pagination

- `virtual: true` (the default, when `height` is given) writes only the visible rows to the DOM;
  `overscan` is the number of buffer rows. 100,000 rows are no problem.
- `pagination: true` + `pageSize`, `pageSizes` adds client-side pagination.
- For server-side pagination/sorting/filtering, use `pagination.mode: "server"` on the data source;
  the table forwards the `page`, `sort`, `filter`, `search` events to the source and shows
  `meta.total` in the toolbar. Details: [REST API](#/rest-api).

## Toolbar, column menu, search

With `toolbar` (search box, record count, export, column chooser), `columnMenu` (hide/pin/filter),
`searchable`, `filterable`, `multiSort` (Shift + click) and `columnMenu`, column visibility can be
changed by the user; the `columns` event gives the new layout.

## Events

`rowClick`, `cellClick`, `select`, `sort`, `filter`, `search`, `page`, `edit`, `editInvalid`,
`copy`, `paste`, `columns`, `columnResize`, `groupToggle`, `expand`.

```js
handle.on("select", (e) => console.log(e.rows));
handle.on("edit", (e) => saveToServer(e.row, e.field, e.value));
```

## Export

`handle.export("csv" | "tsv" | "json" | "rows")`. CSV is written with the `csvSeparator` delimiter
(default `;`, compatible with Excel/Turkish settings) and a UTF-8 BOM. For Excel and PDF output, put
the table in a [report](#/report-engine).

## Performance

Measurements are on the [Performance](#/performance) page (first render of 10,000 rows 19 ms,
virtual window 117 ms, 2-level grouping 343 ms – Chromium, `benchmarks/datagrid.html`).

## Schema

```cc-schema table
```
