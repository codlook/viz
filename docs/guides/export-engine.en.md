# Export Engine

Exporting is each component's own `export(format, opts)` method; `handle.export()` forwards to it.
The heavy libraries (pdfmake, ExcelJS, docx, html2canvas) are loaded only on the first
PDF/Excel/Word/PNG output.

## Formats

| Component   | Formats                                                     | Returns                                              |
| ----------- | ----------------------------------------------------------- | ---------------------------------------------------- |
| `report`    | `pdf`, `xlsx`, `docx`, `html`, `png`, `csv`, `json`/`model` | `Blob` (pdf/xlsx/docx/html/png), `string` (csv/json) |
| `table`     | `csv`, `tsv`, `json`, `rows`                                | `string` / row array                                 |
| `chart`     | `png`, `svg`, `option`                                      | `Blob` (png), `string` (svg/option)                  |
| `map`       | `png`, `geojson`, `model`/`json`                            | `Blob` / `string`                                    |
| `dashboard` | `json` (definition + layout)                                | `string`                                             |
| `designer`  | `json`, `spec`                                              | `string` / object                                    |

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

## Word (DOCX)

The report model is converted with `buildDocxModel(model)` into a library-independent document model
(page setup, paragraphs, tables, images, header/footer with page-number fields); `renderDocx(model)`
writes that model with the vendored `docx` (MIT) build and returns a `Blob`. Page size, orientation
and margins come from `page`; `{{ page }}` and `{{ pages }}` in the `header`/`footer` templates
become real Word fields (PAGE / NUMPAGES), and the watermark becomes a light grey header paragraph.
Tables are written with a shaded header row, bold group/subtotal/total rows and right-aligned
numeric cells; the `cv-negative`/`cv-positive` cell classes map to red/green font colours. Charts
and barcodes are embedded as PNG scaled to the content width. `handle.export("docx")` uses this
path; the library loads only on the first Word output.

```js
import { buildDocxModel, renderDocx } from "./src/reports/index.js";

const docx = await handle.export("docx");
download(docx, "rapor.docx");

// Or through the model: inspect and adjust the intermediate model first.
const model = await handle.instance.buildModel();
const doc = buildDocxModel(model);
download(await renderDocx(doc), "rapor.docx");
```

## Image (PNG)

`renderImage(html, opts)` lays the standalone HTML document (the output of `buildHtml(model)`) out
in a hidden same-origin `iframe` at page width, rasterises it with the vendored `html2canvas` (MIT)
and returns an `image/png` (or `type: "jpeg"`) `Blob`; the frame is always removed. Options: `width`
(px, default 794 ≈ A4), `scale` (default 2), `type`, `quality`, `background`. Use
`elementToImage(el, opts)` to capture any mounted element. When the canvas stays empty or
html2canvas fails, `EXPORT_FAILED` is thrown. `handle.export("png")` on the report component calls
`renderImage(buildHtml(model))`.

```js
import { buildHtml, renderImage } from "./src/reports/index.js";

const png = await handle.export("png");
download(png, "rapor.png");

const jpeg = await renderImage(buildHtml(model), { width: 1000, scale: 1, type: "jpeg" });
```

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
