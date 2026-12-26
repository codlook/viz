# Export Engine

Exporting is each component's own `export(format, opts)` method; `handle.export()` forwards to it.
The heavy libraries (pdfmake, ExcelJS) are loaded only on the first PDF/Excel output.

## Formats

| Component   | Formats                                      | Returns                                     |
| ----------- | -------------------------------------------- | ------------------------------------------- |
| `report`    | `pdf`, `xlsx`, `html`, `csv`, `json`/`model` | `Blob` (pdf/xlsx/html), `string` (csv/json) |
| `table`     | `csv`, `tsv`, `json`, `rows`                 | `string` / row array                        |
| `chart`     | `png`, `svg`, `option`                       | `Blob` (png), `string` (svg/option)         |
| `map`       | `png`, `geojson`, `model`/`json`             | `Blob` / `string`                           |
| `dashboard` | `json` (definition + layout)                 | `string`                                    |
| `designer`  | `json`, `spec`                               | `string` / object                           |

```js
import { download } from "./src/index.js";

const pdf = await handle.export("pdf");
download(pdf, "rapor.pdf");

const csv = await handle.export("csv", { separator: ";" });
download(csv, "tablo.csv", "text/csv;charset=utf-8");

const png = await handle.export("png", { pixelRatio: 2, background: "#ffffff" });
```

`download(content, filename, mime)` downloads a `Blob` or a text from the browser and cleans up the
object URL.

## PDF

The report model is converted into a pdfmake document definition: page size/orientation/margins come
from `page`, the running header/footer from the `header`/`footer` templates (`{{ page }}`,
`{{ pages }}`), and the watermark from `watermark`. Tables are paginated as real PDF tables, the
header row repeats on every page and total rows are printed in bold. Charts are embedded as
high-resolution PNG, maps as a canvas image. The embedded Roboto font is used for Turkish
characters.

## Excel

Each table section becomes a separate worksheet (`sectionTitle` is the sheet name). Column types are
preserved: numbers are written with a number format (`#,##0.00`), dates as real date cells; the
header row is frozen and widths are derived from the content. KPI rows and texts are written to the
summary sheet.

## CSV / TSV

Written with a UTF-8 BOM (so Excel opens Turkish characters correctly); the default separator is `;`
(in the Turkish locale the comma is the decimal separator). Quoting and escaping follow RFC 4180. A
table export reflects the **visible** columns and the applied filtering/sorting; hidden columns are
not included.

## HTML

A standalone HTML document: theme variables and component styles are embedded; suitable for email
attachments or archiving. Charts are embedded as SVG/PNG.

## Report toolbar

The `report` component offers PDF, Excel, HTML and Print buttons in its toolbar; hide them with
`showToolbar: false`, and `fileName` sets the base name of the downloaded file. Export errors are
reported with the `EXPORT_FAILED` code (e.g. CSV for a report without a table).

## Live example

Download PDF and Excel from the toolbar of the report below:

```json live stack
{
  "type": "report",
  "title": "VAT Summary",
  "fileName": "kdv-ozeti",
  "data": [
    { "oran": "%1", "matrah": 5000, "kdv": 50 },
    { "oran": "%10", "matrah": 12000, "kdv": 1200 },
    { "oran": "%20", "matrah": 40000, "kdv": 8000 }
  ],
  "components": [
    {
      "type": "table",
      "sectionTitle": "By rate",
      "columns": [
        { "field": "oran", "header": "Rate" },
        {
          "field": "matrah",
          "header": "Tax base",
          "type": "number",
          "format": "currency",
          "aggregate": "sum"
        },
        {
          "field": "kdv",
          "header": "VAT",
          "type": "number",
          "format": "currency",
          "aggregate": "sum"
        }
      ]
    },
    {
      "type": "chart",
      "chart": "pie",
      "sectionTitle": "Distribution",
      "nameField": "oran",
      "valueField": "kdv",
      "height": 220,
      "animation": false
    }
  ]
}
```

## Limits

- PDF and Excel generation runs in the browser, on the main thread; server-side generation is
  recommended for tables with more than 50,000 rows.
- Map PNG output depends on the tile provider's CORS permissions; without permission only the vector
  layers are drawn, and this is stated in the `EXPORT_FAILED` details.
