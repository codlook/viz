# Barcode and QR

The `barcode` component draws one-dimensional barcodes (Code128, Code39, EAN-13/8, UPC, ITF-14, MSI,
Pharmacode, Codabar) and QR codes as scalable inline SVG. The encoders (JsBarcode and qrcode-svg,
both MIT) load only when the first barcode is drawn; an invalid value (for example an EAN-13 with a
wrong check digit) produces a visible error box and a `COMPONENT_FAILED` error instead of a blank
area.

## Example

```json live
{
  "type": "barcode",
  "title": "Shipping label",
  "value": "ABC-123",
  "format": "code128",
  "height": 60,
  "label": "Parcel 1 / 3"
}
```

The value comes from one of three places:

- `value`: plain text or a `{{ }}` template. `rows`, `totals`, `count`, `params` and `filters` are
  in scope: `"value": "ORD-{{ params.order }}"` or `"value": "{{ rows[0].no }}"`.
- `field`: this field of the first row is encoded; the typical use is the single record inside a
  report or card.
- An empty value is an error: the component never silently draws an empty frame.

## Formats

| `format`     | Symbology              | Value rule                                                                   |
| ------------ | ---------------------- | ---------------------------------------------------------------------------- |
| `code128`    | Code 128 (auto subset) | Any ASCII; the default for shipping and logistics labels                     |
| `code39`     | Code 39                | Upper-case letters, digits, `- . $ / + %` and space                          |
| `ean13`      | EAN-13                 | 12 digits + check digit or 13 digits (check digit is verified)               |
| `ean8`       | EAN-8                  | 7 digits + check digit or 8 digits                                           |
| `upc`        | UPC-A                  | 11 digits + check digit or 12 digits                                         |
| `itf14`      | ITF-14 (cartons)       | 13 digits + check digit or 14 digits                                         |
| `msi`        | MSI Plessey            | Digits only                                                                  |
| `pharmacode` | Pharmacode             | Integer between 3 and 131070                                                 |
| `codabar`    | Codabar                | Digits and `- $ : / . +`; optional A–D start/stop                            |
| `qr`         | QR Code                | Any text (UTF-8); `errorCorrection` `L`/`M`/`Q`/`H` sets the recovery margin |

Appearance keys: `width` (bar width in px for 1D codes, module size for QR), `height` (1D only),
`displayValue` (print the text under the bars), `text` (text printed instead of the value),
`fontSize`, `margin` (quiet zone), `background`, `lineColor`, `label` (caption under the code, may
be a template).

## Inside a report

A barcode can be a report section or a dashboard widget. Use `field` to encode a single record from
the report rows; combine an order number and a counter with a template:

```json live stack
{
  "type": "report",
  "title": "Delivery note",
  "date": "2026-01-15",
  "data": [{ "no": "4006381333931", "musteri": "Acme" }],
  "components": [
    { "type": "text", "text": "Customer: {{ rows[0].musteri }}", "as": "h3" },
    { "type": "barcode", "field": "no", "format": "ean13", "sectionTitle": "Product barcode" },
    {
      "type": "barcode",
      "value": "https://example.com/delivery/{{ rows[0].no }}",
      "format": "qr",
      "width": 3,
      "sectionTitle": "Verification"
    }
  ]
}
```

## Export

`exportModel()` draws the SVG onto a canvas and returns `{ kind: "image", dataUrl }`, so the barcode
appears as an image in the report's PDF, HTML, DOCX and PNG outputs. The component's own
`handle.export()` formats:

| Format  | Returns                        |
| ------- | ------------------------------ |
| `png`   | `Blob` (`image/png`, 2× scale) |
| `svg`   | `Blob` (`image/svg+xml`)       |
| `value` | The encoded text (`string`)    |

Other formats are rejected with `EXPORT_FAILED`. See [Export Engine](#/export-engine) for details.

## Schema

```cv-schema barcode
```
