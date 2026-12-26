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
| `fontFamily`, `fontSize`    | Print typography                                                                                                                                    |

### Section keys

Every child component accepts two extra keys: `sectionTitle` (section heading) and `pageBreak`
(`"before"`, `"after"`, `"avoid"`). Child components share the report's data; they can also have
their own `data`/`datasource`.

## Exporting

```js
const pdf = await handle.export("pdf"); // Blob (application/pdf)
const xlsx = await handle.export("xlsx"); // Blob; one sheet per table, number/date types preserved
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

| Template           | Content                                     |
| ------------------ | ------------------------------------------- |
| `ledgerStatement`  | Account statement (running balance)         |
| `balanceReport`    | Debit/credit balance list                   |
| `agingReport`      | Due date aging                              |
| `vatReport`        | VAT return summary (by rate)                |
| `salesReport`      | Sales report (broken down by customer/item) |
| `profitLossReport` | Income statement                            |
| `cashBookReport`   | Cash book                                   |
| `stockReport`      | Stock status                                |
| `movementReport`   | Stock movements                             |
| `executiveSummary` | Executive summary (KPIs + charts)           |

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

```cc-schema report
```
