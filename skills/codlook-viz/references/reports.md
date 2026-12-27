# Reports

The `report` component lays out child components as a printable document (company header, period,
filter summary, section headings, page breaks, running header/footer, watermark) and exports it to
PDF (pdfmake), Excel (ExcelJS), Word (docx), HTML, PNG and CSV, all in the browser. On screen it
previews real page sizes.

Contents: [structure](#structure) · [sections](#sections) · [banded layout](#banded-layout) ·
[parameters](#parameters) · [subreport](#subreport) · [templates](#ready-made-templates) ·
[export](#export) · [printing](#printing)

## Structure

| Key                         | Description                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `title`, `subtitle`, `logo` | Heading; `logo` is a safe image URL                                                                                          |
| `company`                   | `name`, `address`, `taxOffice`, `taxId`, `phone`, `email`, `web`                                                             |
| `date`, `period`            | Document date; `period: { from, to, label }`                                                                                 |
| `currency`                  | Currency shown in the header                                                                                                 |
| `filtersSummary`            | `true` (automatic), text, or `false`                                                                                         |
| `meta`                      | `[{ label, value }]` lines under the heading                                                                                 |
| `header`, `footer`          | Running `{ left, center, right }`; templates see `page`, `pages`, `date`, `title`                                            |
| `watermark`                 | Diagonal text behind the page ("DRAFT")                                                                                      |
| `page`                      | `size` (`A4`, `A5`, `A3`, `Letter`, `Legal`), `orientation`, `margins` (number or `{ top, right, bottom, left }`), `preview` |
| `components`                | Ordered sections (any component)                                                                                             |
| `bands`                     | Banded layout; sections flow after the band pages                                                                            |
| `parameters`, `params`      | Parameter form and initial values; `showParameters`, `autoApply`, `parametersSummary`                                        |
| `embedded`                  | Subreport mode: no toolbar, parameters stay local                                                                            |
| `fontFamily`, `fontSize`    | Print typography                                                                                                             |
| `showToolbar`, `fileName`   | Toolbar (PDF, Excel, HTML, Print buttons) and download base name                                                             |

```json
{
  "type": "report",
  "title": "Account Statement",
  "subtitle": "Acme Ltd.",
  "company": {
    "name": "Example Software Inc.",
    "address": "Ankara",
    "taxOffice": "Çankaya",
    "taxId": "1234567890"
  },
  "period": { "from": "2026-01-01", "to": "2026-03-31" },
  "currency": "TRY",
  "page": { "size": "A4", "orientation": "portrait", "margins": 36 },
  "header": { "right": "{{ title }}" },
  "footer": { "left": "{{ date }}", "right": "Page {{ page }} / {{ pages }}" },
  "data": [{ "date": "2026-01-05", "doc": "Invoice 2026/15", "debit": 12500, "credit": 0 }],
  "components": [
    {
      "type": "row",
      "components": [
        {
          "type": "stat",
          "label": "Total debit",
          "field": "debit",
          "fn": "sum",
          "format": "currency"
        },
        {
          "type": "stat",
          "label": "Total credit",
          "field": "credit",
          "fn": "sum",
          "format": "currency"
        },
        {
          "type": "stat",
          "label": "Balance",
          "expr": "sum(rows, 'debit') - sum(rows, 'credit')",
          "format": "currency",
          "colorBySign": true
        }
      ]
    },
    {
      "type": "chart",
      "chart": "bar",
      "sectionTitle": "Monthly activity",
      "xField": "date",
      "yFields": ["debit", "credit"],
      "height": 200,
      "animation": false
    },
    {
      "type": "table",
      "sectionTitle": "Transactions",
      "pageBreak": "before",
      "columns": [
        { "field": "date", "header": "Date", "type": "date" },
        { "field": "doc", "header": "Document" },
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
        }
      ]
    },
    {
      "type": "text",
      "as": "small",
      "text": "Generated on {{ formatDate(today(), 'dd.MM.yyyy') }} from {{ count }} transactions."
    }
  ]
}
```

## Sections

Every child accepts `sectionTitle` and `pageBreak` (`"before"`, `"after"`, `"avoid"`). Children
share the report's rows; a child with its own `data` / `datasource` uses that. In PDF, charts are
embedded as PNG, tables paginate as real tables with repeating header rows and bold totals. In
Excel, each table section becomes a worksheet named after `sectionTitle`, numbers keep a number
format and dates are real date cells; KPIs and texts go to a summary sheet. Set `animation: false`
on charts inside reports.

## Banded layout

Classic band model: each band is a strip on the paper, items are positioned in millimetres, the
engine distributes rows into bands and paginates. Bands: `reportHeader`, `pageHeader`,
`groups[].header`, `detail`, `groups[].footer`, `pageFooter`, `reportFooter`.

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
    "groups": [
      {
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
      }
    ],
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

| Key                                  | Description                                                                                                                                          |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Band `height`, `background`, `items` | Height in mm; items relative to the band                                                                                                             |
| Band `pageBreak`, `keepTogether`     | `before` / `after`; `keepTogether` moves the band to the next page when it does not fit                                                              |
| `pageHeader.repeatHeader`            | Repeat on every page (default); `pageHeaderOnFirstPage: false` hides it on page 1; `pageHeaderFirst: true` puts it above the report header           |
| `groups[]`                           | `field`, `sort`, `dateUnit`, `header`, `footer`, `pageBreak`, `keepTogether`, `repeatHeader`; nested groups allowed                                  |
| Item `kind`                          | `label` (text template), `field` (`field` or `expr` + `format`), `line`, `box`, `image` (`src`, `fit`), `component` (`spec`: chart, barcode, table…) |
| Item position                        | `x`, `y`, `w`, `h` in mm; `when` expression hides the item (`row.amount < 0`)                                                                        |
| Item `style`                         | `fontSize`, `bold`, `italic`, `underline`, `align`, `valign`, `wrap`, `color`, `background`, `border`, `padding`, `lineWidth`, `radius`, `opacity`   |
| `alternateBackground`                | Even detail rows                                                                                                                                     |
| `reportFooterAtBottom`               | Pin the report footer to the bottom of the last page                                                                                                 |

Scope inside items: detail → `row`, `index`, `rowInGroup`, `running.<field>`, `odd`; group bands →
`group.key`, `group.keyText`, `group.count`, `group.rows`, `group.sum_x`, `group.parent`; report
bands → `rows`, `count`, `totals`; everywhere `page`, `pages`, `date`, `title`, `params`. For
Excel/CSV the detail fields become columns and group footers subtotal rows. The Designer's **Bands**
button builds this visually.

## Parameters

`parameters` draws a form above the report; values are `params.*` in expressions and data sources,
summarised in the header and included in exports.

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

Parameter keys: `name`, `label`, `type` (`string`, `number`, `date`, `boolean`, `select`,
`multiselect`), `default`, `required` (empty → report not drawn, notice shown), `placeholder`,
`help`, `options` / `optionsFrom` (`{ field }` or `{ datasource, valueField, labelField }`), `min`,
`max`, `step`, `pattern`, `hidden`. Report-level: `showParameters`, `autoApply`,
`parametersSummary`. `handle.setParams({ region: "West" })` sets values from code; `report:params`
fires on apply.

## Subreport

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

`report` is an inline definition or a JSON URL; `params` templates resolve against the parent scope;
rows are inherited unless `inheritData: false`. Runs `embedded` (no toolbar) and joins the parent's
PDF / Excel / Word / HTML output. Also usable as a band `component` item.

## Ready-made templates

`src/reports/templates.js` exports functions that return a complete `report` spec from parameters:
`ledgerStatement` (running balance), `balanceReport`, `agingReport`, `vatReport`, `salesReport`,
`profitLossReport`, `cashBookReport`, `stockReport`, `movementReport`, `executiveSummary`,
`bandedListReport`, `invoiceReport` (one page per invoice with VAT totals).

```js
import { templates } from "codlook-viz/src/reports/index.js";
render("#app", templates.agingReport({ title: "Aging", data: openItems, asOf: "2026-03-31" }));
```

## Export

```js
const pdf = await handle.export("pdf"); // Blob application/pdf
const xlsx = await handle.export("xlsx"); // Blob; one sheet per table section
const docx = await handle.export("docx"); // Blob; Word with real PAGE/NUMPAGES fields
const png = await handle.export("png", { scale: 2 }); // Blob; page image (html2canvas)
const html = await handle.export("html"); // Blob; standalone HTML
const csv = await handle.export("csv", { separator: ";" }); // first table; EXPORT_FAILED if none
const model = await handle.export("json"); // resolved report model
download(pdf, "statement.pdf");
```

Heavy libraries load only on first use. Generation runs on the main thread; for tables beyond
roughly 50,000 rows prefer server-side generation. Map PNGs need tile CORS, otherwise only vector
layers are drawn (stated in `EXPORT_FAILED` details).

## Printing

`window.print()` or the toolbar button derives `@page` size and margins from `page`; `pageBreak`
becomes CSS `break-before/after/inside`; charts are frozen before printing.
