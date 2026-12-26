# Report Engine

The `report` component lays out its child components as a printable document: company header, period
and filter summary, section headings, page breaks, running page header/footer, watermark; export to
PDF (pdfmake), Excel (ExcelJS), HTML and CSV. On screen it gives an A4/A5/Letter preview, and when
printed a real page layout.

## Example

```json live stack
{
  "type": "report",
  "title": "Account Statement",
  "subtitle": "Acme Ltd.",
  "company": {
    "name": "Örnek Yazılım A.Ş.",
    "address": "Ankara",
    "taxOffice": "Çankaya",
    "taxId": "1234567890"
  },
  "period": { "from": "2026-01-01", "to": "2026-03-31" },
  "currency": "TRY",
  "page": { "size": "A4", "orientation": "portrait", "margins": 36 },
  "header": { "right": "{{ title }}" },
  "footer": { "left": "{{ date }}", "right": "Page {{ page }} / {{ pages }}" },
  "data": [
    { "tarih": "2026-01-05", "aciklama": "Fatura 2026/15", "borc": 12500, "alacak": 0 },
    { "tarih": "2026-01-20", "aciklama": "Havale", "borc": 0, "alacak": 5000 },
    { "tarih": "2026-02-10", "aciklama": "Fatura 2026/41", "borc": 8400, "alacak": 0 },
    { "tarih": "2026-03-02", "aciklama": "Çek tahsilatı", "borc": 0, "alacak": 10000 }
  ],
  "components": [
    {
      "type": "row",
      "components": [
        {
          "type": "stat",
          "label": "Total debit",
          "field": "borc",
          "fn": "sum",
          "format": "currency"
        },
        {
          "type": "stat",
          "label": "Total credit",
          "field": "alacak",
          "fn": "sum",
          "format": "currency"
        },
        {
          "type": "stat",
          "label": "Balance",
          "expr": "sum(rows, 'borc') - sum(rows, 'alacak')",
          "format": "currency",
          "colorBySign": true
        }
      ]
    },
    {
      "type": "chart",
      "chart": "bar",
      "sectionTitle": "Monthly activity",
      "xField": "tarih",
      "yFields": ["borc", "alacak"],
      "height": 200,
      "animation": false
    },
    {
      "type": "table",
      "sectionTitle": "Transactions",
      "pageBreak": "before",
      "columns": [
        { "field": "tarih", "header": "Date", "type": "date" },
        { "field": "aciklama", "header": "Description" },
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
        }
      ]
    },
    {
      "type": "text",
      "text": "This statement was generated on {{ formatDate(today(), 'dd.MM.yyyy') }} from {{ count }} transactions.",
      "as": "small"
    }
  ]
}
```

The toolbar buttons produce PDF, Excel, HTML and print output; hide them with `showToolbar: false`,
and set the file name with `fileName`.

## Structure

| Key                         | Description                                                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`, `subtitle`, `logo` | Report heading; `logo` is a safe image URL                                                                                                          |
| `company`                   | `name`, `address`, `taxOffice`, `taxId`, `phone`, `email`, `web`                                                                                    |
| `date`, `period`            | Document date; `period: { from, to, label }`                                                                                                        |
| `currency`                  | Currency shown in the header                                                                                                                        |
| `filtersSummary`            | Summarizes the active filters in the header: `true` (automatic), a text, or `false`                                                                 |
| `meta`                      | Key/value lines below the heading (`[{ label, value }]`)                                                                                            |
| `header`, `footer`          | Running page header/footer `{ left, center, right }`; templates can see `page`, `pages`, `date`, `title`                                            |
| `watermark`                 | Diagonal text behind the page (e.g. "DRAFT")                                                                                                        |
| `page`                      | `size` (`A4`, `A5`, `A3`, `Letter`, `Legal`), `orientation`, `margins` (number or `{ top, right, bottom, left }`), `preview` (paper view on screen) |
| `components`                | Ordered sections; each one is a component definition                                                                                                |
| `bands`                     | Banded layout (below); when given, sections flow after the band pages                                                                               |
| `parameters`, `params`      | Report parameters (form) and initial values; `showParameters`, `autoApply`, `parametersSummary`                                                     |
| `embedded`                  | Embedded as a subreport: no toolbar, parameters stay local                                                                                          |
| `fontFamily`, `fontSize`    | Print typography                                                                                                                                    |

### Section keys

Every child component accepts two extra keys: `sectionTitle` (section heading) and `pageBreak`
(`"before"`, `"after"`, `"avoid"`). Child components share the report's data; they can also have
their own `data`/`datasource`.

## Banded layout

The **band** model of classic report designers (DevExpress, Crystal, Jasper): every band is a strip
on the paper, its items are absolutely positioned in millimetres, and the engine distributes rows
into bands and paginates. Bands: `reportHeader`, `pageHeader`, `groups[].header`, `detail`,
`groups[].footer`, `pageFooter`, `reportFooter`.

```json
{
  "type": "report",
  "title": "Sales list",
  "page": { "size": "A4", "margins": 15 },
  "aggregates": [{ "field": "amount", "fn": "sum" }],
  "bands": {
    "reportHeader": {
      "height": 18,
      "items": [
        {
          "kind": "label",
          "x": 0,
          "y": 0,
          "w": 120,
          "h": 9,
          "text": "{{ title }}",
          "style": { "fontSize": 16, "bold": true }
        }
      ]
    },
    "pageHeader": {
      "height": 8,
      "background": "#f1f5f9",
      "items": [
        { "kind": "label", "x": 0, "y": 1, "w": 40, "h": 6, "text": "Document" },
        {
          "kind": "label",
          "x": 40,
          "y": 1,
          "w": 40,
          "h": 6,
          "text": "Amount",
          "style": { "align": "right" }
        },
        {
          "kind": "label",
          "x": 130,
          "y": 1,
          "w": 50,
          "h": 6,
          "text": "Page {{ page }} / {{ pages }}",
          "style": { "align": "right" }
        }
      ]
    },
    "groups": [{
      "field": "customer",
      "repeatHeader": true,
      "header": {
        "height": 7,
        "items": [
          {
            "kind": "field",
            "x": 0,
            "y": 0,
            "w": 100,
            "h": 6,
            "field": "group.keyText",
            "style": { "bold": true }
          }
        ]
      },
      "footer": {
        "height": 7,
        "items": [
          {
            "kind": "field",
            "x": 40,
            "y": 0,
            "w": 40,
            "h": 6,
            "expr": "sum(group.rows, 'amount')",
            "format": "currency"
          }
        ]
      }
    }],
    "detail": {
      "height": 6,
      "items": [
        { "kind": "field", "x": 0, "y": 0, "w": 40, "h": 6, "field": "doc" },
        {
          "kind": "field",
          "x": 40,
          "y": 0,
          "w": 40,
          "h": 6,
          "field": "amount",
          "format": "currency"
        }
      ]
    },
    "pageFooter": {
      "height": 8,
      "items": [{ "kind": "label", "x": 0, "y": 1, "w": 80, "h": 6, "text": "{{ date }}" }]
    },
    "reportFooter": {
      "height": 10,
      "items": [
        {
          "kind": "field",
          "x": 40,
          "y": 2,
          "w": 40,
          "h": 6,
          "field": "totals.sum_amount",
          "format": "currency",
          "style": { "bold": true }
        }
      ]
    },
    "alternateBackground": "#f8fafc"
  }
}
```

| Key                                   | Description                                                                                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Band: `height`, `background`, `items` | Height in mm; items are positioned relative to the band                                                                                                           |
| Band: `pageBreak`, `keepTogether`     | `"before"`/`"after"` page break; `keepTogether` moves the band to the next page when it does not fit                                                              |
| `pageHeader.repeatHeader`             | Repeat on every page (default on); `pageHeaderOnFirstPage: false` hides it on the first page; `pageHeaderFirst: true` puts it above the report header on page 1   |
| `groups[]`                            | `field`, `sort`, `dateUnit`, `header`, `footer`, `pageBreak`, `keepTogether`, `repeatHeader` (group header repeats at the top of a page); nested groups supported |
| Item `kind`                           | `label` (text template), `field` (`field` or `expr` + `format`), `line`, `box`, `image` (`src`, `fit`), `component` (`spec`: chart, barcode, table…)              |
| Item position                         | `x`, `y`, `w`, `h` in mm; a `when` condition (e.g. `row.amount < 0`) hides the item                                                                               |
| Item `style`                          | `fontSize`, `bold`, `italic`, `underline`, `align`, `valign`, `wrap`, `color`, `background`, `border`, `padding`, `lineWidth`, `radius`, `opacity`                |
| `alternateBackground`                 | Background of even detail rows                                                                                                                                    |
| `reportFooterAtBottom`                | Pin the report footer to the bottom of the last page                                                                                                              |

Scope seen by items: in detail `row`, `index` (global), `rowInGroup`, `running.<field>` (running
total), `odd`; in group bands `group.key`, `group.keyText`, `group.count`, `group.rows`, aggregates
such as `group.sum_x` and `group.parent`; in report bands `rows`, `count`, `totals`; everywhere
`page`, `pages`, `date`, `title`, `params`. A `component` item receives the detail row, the group's
rows or all rows as `rows`.

On screen the pages are drawn as real-size paper (scaled down in narrow containers). PDF and HTML
use the same pagination and positions; for Excel/CSV the detail fields become columns and group
footers become subtotal rows. The **Bands** button in the Designer builds this layout visually (see
[Designer](#/designer)).

## Parameters

`parameters` draws a form above the report; values are visible as `params.*` in expressions and data
sources, summarized in the header and included in exports.

```json
{
  "type": "report",
  "title": "Regional sales",
  "parameters": [
    {
      "name": "region",
      "label": "Region",
      "type": "select",
      "required": true,
      "optionsFrom": { "field": "region" }
    },
    { "name": "from", "label": "From", "type": "date", "default": "2026-01-01" },
    { "name": "minAmount", "label": "Minimum amount", "type": "number", "default": 0 }
  ],
  "filters": [
    {
      "expr": "row.region == params.region && row.date >= params.from && row.amount >= params.minAmount"
    }
  ],
  "datasource": {
    "type": "rest",
    "url": "/api/sales?region={{ params.region }}&from={{ params.from }}"
  },
  "components": [{ "type": "table" }]
}
```

| Key                                                | Description                                                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `name`, `label`, `type`                            | `string`, `number`, `date`, `boolean`, `select`, `multiselect`                                           |
| `default`, `required`, `placeholder`, `help`       | When a required parameter is empty the report is not drawn and a notice is shown                         |
| `options`, `optionsFrom`                           | Static options or `{ field }` (distinct values from the data) / `{ datasource, valueField, labelField }` |
| `min`, `max`, `step`, `pattern`, `hidden`          | Input constraints; `hidden` is absent from the form but present in `params`                              |
| `showParameters`, `autoApply`, `parametersSummary` | Hide the form; apply on change (no Apply button); summary lines in the header                            |

Set values from outside with `handle.setParams({ region: "Ege" })`; the report refetches when its
data source uses `params`, otherwise it recomputes. The `report:params` event fires on every apply.

## Subreport

`subreport` embeds another report as a section (or as a `component` item inside a band). The report
definition is given inline or loaded from a JSON URL; the `params` mapping resolves templates
against the parent scope, and rows are inherited from the parent unless told otherwise.

```json
{
  "type": "report",
  "title": "Customer statements",
  "components": [
    {
      "type": "subreport",
      "sectionTitle": "Acme",
      "pageBreak": "after",
      "params": { "customer": "{{ rows[0].customer }}" },
      "report": "/reports/customer-statement.json"
    }
  ]
}
```

A subreport runs in `embedded` mode: it draws no toolbar, keeps its parameters local and joins the
parent's PDF/Excel/Word/HTML output. `inheritData: false` stops inheriting rows from the parent.

## Exporting

```js
const pdf = await handle.export("pdf"); // Blob (application/pdf)
const xlsx = await handle.export("xlsx"); // Blob; one sheet per table, number/date types preserved
const docx = await handle.export("docx"); // Blob; Word document (header/footer fields, tables, images)
const png = await handle.export("png", { scale: 2 }); // Blob; page image
const html = await handle.export("html"); // Blob; standalone HTML with embedded styles
const csv = await handle.export("csv", { separator: ";" }); // first table (EXPORT_FAILED if none)
const model = await handle.export("json"); // the resolved report model
download(pdf, "ekstre.pdf");
```

In PDF output, charts are embedded as PNG, tables are paginated as real PDF tables and header rows
repeat on every page. In Excel, money columns get a number format and total rows are written as
values rather than formulas.

## Ready-made report templates

`src/reports/templates.js` provides functions that generate accounting reports from parameters. Each
one returns a `report` definition that can be passed directly to `render()`:

| Template           | Content                                              |
| ------------------ | ---------------------------------------------------- |
| `ledgerStatement`  | Account statement (running balance)                  |
| `balanceReport`    | Debit/credit balance list                            |
| `agingReport`      | Due date aging                                       |
| `vatReport`        | VAT return summary (by rate)                         |
| `salesReport`      | Sales report (broken down by customer/item)          |
| `profitLossReport` | Income statement                                     |
| `cashBookReport`   | Cash book                                            |
| `stockReport`      | Stock status                                         |
| `movementReport`   | Stock movements                                      |
| `executiveSummary` | Executive summary (KPIs + charts)                    |
| `bandedListReport` | Banded list (column plan, group, totals, parameters) |
| `invoiceReport`    | Invoice (one page per invoice, VAT total)            |

```js
import { templates } from "./src/reports/index.js";
render(
  "#app",
  templates.agingReport({ title: "Yaşlandırma", data: openItems, asOf: "2026-03-31" }),
);
```

## Printing

`window.print()` or the Print button in the toolbar derives the `@page` size and margins from the
`page` setting; `pageBreak` rules are applied as CSS `break-before/after/inside`. Charts are frozen
with `animation: false` before printing.

## Schema

```cv-schema report
```
