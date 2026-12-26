// Barcode engine entry. The vendored encoders (JsBarcode, qrcode-svg) load on first mount, so
// importing this module is side-effect free and works under Deno (schema/type generation).

import { BarcodeComponent } from "./component.js";
import { schema } from "./schema.js";

export { BarcodeComponent, dataUrlToBlob, loadBarcodeLibs, rasterizeSvg } from "./component.js";
export { BARCODE_FORMATS, QR_ERROR_CORRECTION, schema } from "./schema.js";

/** @type {import("../core/registry.js").ComponentDefinition} */
export default {
  schema,
  create: (ctx, spec) => new BarcodeComponent(ctx, spec),
  description:
    "1D barcodes (Code128, Code39, EAN-13/8, UPC, ITF-14, MSI, Pharmacode, Codabar) and QR codes as scalable SVG; exports as PNG.",
};
