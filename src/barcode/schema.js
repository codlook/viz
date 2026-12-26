// JSON schema for the "barcode" component (1D barcodes and QR codes).

/** Supported symbologies. 1D formats render with JsBarcode, "qr" with qrcode-svg. */
export const BARCODE_FORMATS = [
  "code128",
  "code39",
  "ean13",
  "ean8",
  "upc",
  "itf14",
  "msi",
  "pharmacode",
  "codabar",
  "qr",
];

/** QR error-correction levels (L ≈ 7 %, M ≈ 15 %, Q ≈ 25 %, H ≈ 30 % recoverable). */
export const QR_ERROR_CORRECTION = ["L", "M", "Q", "H"];

export const schema = {
  type: "object",
  properties: {
    type: { const: "barcode" },
    value: {
      type: "string",
      description:
        "Encoded text. `{{ }}` templates are interpolated with rows, totals, params and filters in scope.",
    },
    field: {
      type: "string",
      description: "Take the value from this field of the first row instead of `value`.",
    },
    format: {
      type: "string",
      enum: BARCODE_FORMATS,
      default: "code128",
      description: "Symbology.",
    },
    width: {
      type: "number",
      minimum: 0.5,
      maximum: 20,
      default: 2,
      description: "Bar width in px for 1D codes; module size in px for QR.",
    },
    height: {
      type: "number",
      minimum: 10,
      maximum: 600,
      default: 80,
      description: "Bar height in px (1D codes only; QR is square).",
    },
    displayValue: {
      type: "boolean",
      default: true,
      description: "Print the encoded text under the bars (1D) or under the QR code.",
    },
    text: { type: "string", description: "Text printed instead of the encoded value." },
    fontSize: { type: "number", minimum: 6, maximum: 48, default: 14 },
    margin: {
      type: "number",
      minimum: 0,
      maximum: 100,
      default: 10,
      description: "Quiet zone in px.",
    },
    background: { type: "string", default: "#ffffff" },
    lineColor: { type: "string", default: "#000000" },
    errorCorrection: {
      type: "string",
      enum: QR_ERROR_CORRECTION,
      default: "M",
      description: "QR error-correction level.",
    },
    label: { type: "string", description: "Caption shown under the code (template)." },
  },
};
