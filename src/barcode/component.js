// Barcode component: 1D symbologies (Code128, EAN, UPC, ITF-14, MSI, Pharmacode, Codabar) through
// the vendored JsBarcode build and QR codes through qrcode-svg. Both render into an inline <svg>
// built with DOM APIs, so the code scales with the page and is rasterised to PNG for exports.

import { Component } from "../core/component.js";
import { el, ensureStyles } from "../core/dom.js";
import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { getPath } from "../core/safe.js";
import { loadVendorScript } from "../core/vendor.js";
import { BARCODE_FORMATS } from "./schema.js";

const SVG_NS = "http://www.w3.org/2000/svg";

const CSS = `
.cv-barcode .cv-body{display:flex;flex-direction:column;align-items:center;gap:6px}
.cv-barcode svg{max-width:100%;height:auto;display:block}
.cv-barcode .cv-barcode-label{font-size:.9em;color:var(--cv-color-muted);text-align:center}
.cv-barcode .cv-barcode-text{font-family:monospace;font-size:.95em;text-align:center}
`;

/** Spec format → JsBarcode format name. */
const JSBARCODE_FORMAT = /** @type {Record<string, string>} */ ({
  code128: "CODE128",
  code39: "CODE39",
  ean13: "EAN13",
  ean8: "EAN8",
  upc: "UPC",
  itf14: "ITF14",
  msi: "MSI",
  pharmacode: "pharmacode",
  codabar: "codabar",
});

/** @type {Promise<void>|null} */
let libsPromise = null;

/**
 * Loads JsBarcode and qrcode-svg once (classic scripts exposing `JsBarcode` and `QRCode`).
 * @returns {Promise<void>}
 */
export function loadBarcodeLibs() {
  if (!libsPromise) {
    libsPromise = Promise.all([
      loadVendorScript("jsbarcode/JsBarcode.all.min.js"),
      loadVendorScript("qrcode-svg/qrcode.min.js"),
    ]).then(() => {
      const g = /** @type {any} */ (globalThis);
      if (typeof g.JsBarcode !== "function" || typeof g.QRCode !== "function") {
        throw new CodlookVizError(ErrorCodes.COMPONENT_FAILED, "Barcode libraries did not load");
      }
    }).catch((err) => {
      libsPromise = null;
      throw err;
    });
  }
  return libsPromise;
}

/**
 * Serialises an inline SVG and draws it on a canvas; returns a PNG data URL plus the CSS size.
 * @param {SVGSVGElement} svg
 * @param {number} [pixelRatio]
 * @returns {Promise<{ dataUrl: string, width: number, height: number }>}
 */
export function rasterizeSvg(svg, pixelRatio = 2) {
  const width = Number(svg.getAttribute("width")) || svg.clientWidth || 200;
  const height = Number(svg.getAttribute("height")) || svg.clientHeight || 100;
  const copy = /** @type {SVGSVGElement} */ (svg.cloneNode(true));
  copy.setAttribute("xmlns", SVG_NS);
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  const text = new XMLSerializer().serializeToString(copy);
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Canvas 2D context unavailable"));
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve({ dataUrl: canvas.toDataURL("image/png"), width, height });
    };
    img.onerror = () =>
      reject(new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Barcode SVG could not be rasterised"));
    img.src = src;
  });
}

/**
 * Decodes a `data:` URL into a Blob (no fetch, so it works under strict CSP connect-src).
 * @param {string} dataUrl
 */
export function dataUrlToBlob(dataUrl) {
  const match = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Malformed data URL");
  const [, mime, b64, payload] = match;
  const binary = b64 ? atob(payload) : decodeURIComponent(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export class BarcodeComponent extends Component {
  static type = "barcode";

  /**
   * Loads the vendored encoders before the first render so `renderContent` stays synchronous.
   * @param {HTMLElement} target
   */
  async mount(target) {
    ensureStyles("cv-barcode", CSS);
    await loadBarcodeLibs();
    super.mount(target);
  }

  /**
   * The encoded text: `field` of the first row wins over the (interpolated) `value` template.
   * @param {import("../core/data/pipeline.js").PipelineResult} result
   * @returns {string}
   */
  resolveValue(result) {
    if (typeof this.spec.field === "string" && this.spec.field) {
      const row = result.allRows[0] ?? this.rows[0];
      const v = row ? getPath(row, this.spec.field) : undefined;
      return v === undefined || v === null ? "" : String(v);
    }
    return this.text(this.spec.value);
  }

  /** @returns {string} */
  format() {
    const f = String(this.spec.format ?? "code128");
    if (!BARCODE_FORMATS.includes(f)) {
      throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Unknown barcode format "${f}"`, {
        path: "$.format",
      });
    }
    return f;
  }

  /** @param {import("../core/data/pipeline.js").PipelineResult} result */
  renderContent(result) {
    if (!this.body) return;
    const value = this.resolveValue(result);
    const format = this.format();
    if (!value) {
      throw new CodlookVizError(
        ErrorCodes.COMPONENT_FAILED,
        this.spec.field
          ? `Barcode field "${this.spec.field}" has no value in the first row`
          : "Barcode value is empty",
        { path: this.spec.field ? "$.field" : "$.value" },
      );
    }
    const svg = format === "qr" ? this.renderQr(value) : this.renderLinear(value, format);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", this.text(this.spec.text) || value);
    this.body.append(svg);
    if (format === "qr" && this.spec.displayValue === true) {
      this.body.append(
        el("div", { class: "cv-barcode-text", text: this.text(this.spec.text) || value }),
      );
    }
    const label = this.text(this.spec.label);
    if (label) this.body.append(el("div", { class: "cv-barcode-label", text: label }));
  }

  /**
   * @param {string} value
   * @param {string} format
   * @returns {SVGSVGElement}
   */
  renderLinear(value, format) {
    const JsBarcode = /** @type {any} */ (globalThis).JsBarcode;
    const svg = /** @type {SVGSVGElement} */ (document.createElementNS(SVG_NS, "svg"));
    let valid = true;
    /** @type {Record<string, unknown>} */
    const options = {
      format: JSBARCODE_FORMAT[format],
      width: num(this.spec.width, 2),
      height: num(this.spec.height, 80),
      displayValue: this.spec.displayValue !== false,
      fontSize: num(this.spec.fontSize, 14),
      margin: num(this.spec.margin, 10),
      background: String(this.spec.background ?? "#ffffff"),
      lineColor: String(this.spec.lineColor ?? "#000000"),
      valid: (/** @type {boolean} */ ok) => {
        valid = ok;
      },
    };
    const text = this.text(this.spec.text);
    if (text) options.text = text;
    try {
      JsBarcode(svg, value, options);
    } catch (err) {
      valid = false;
      if (!(err instanceof Error && /invalid|not valid/i.test(err.message))) {
        throw new CodlookVizError(
          ErrorCodes.COMPONENT_FAILED,
          `Barcode render failed: ${err instanceof Error ? err.message : String(err)}`,
          { cause: err },
        );
      }
    }
    if (!valid || !svg.querySelector("rect")) {
      throw new CodlookVizError(
        ErrorCodes.COMPONENT_FAILED,
        `"${value}" is not a valid ${format} value`,
        { path: this.spec.field ? "$.field" : "$.value" },
      );
    }
    return svg;
  }

  /**
   * QR modules → one <rect> per dark module, drawn in a viewBox of module units so it scales.
   * @param {string} value
   * @returns {SVGSVGElement}
   */
  renderQr(value) {
    const QRCode = /** @type {any} */ (globalThis).QRCode;
    const ecl = String(this.spec.errorCorrection ?? "M");
    /** @type {boolean[][]} */
    let modules;
    try {
      const qr = new QRCode({ content: value, ecl, padding: 0, width: 100, height: 100 });
      modules = qr.qrcode.modules;
    } catch (err) {
      throw new CodlookVizError(
        ErrorCodes.COMPONENT_FAILED,
        `QR code could not encode the value: ${err instanceof Error ? err.message : String(err)}`,
        { path: this.spec.field ? "$.field" : "$.value", cause: err },
      );
    }
    const count = modules.length;
    const module = num(this.spec.width, 2) * 2; // QR modules are drawn twice the 1D bar width
    const quiet = Math.round(num(this.spec.margin, 10) / module);
    const units = count + quiet * 2;
    const px = Math.round(units * module);
    const svg = /** @type {SVGSVGElement} */ (document.createElementNS(SVG_NS, "svg"));
    svg.setAttribute("viewBox", `0 0 ${units} ${units}`);
    svg.setAttribute("width", String(px));
    svg.setAttribute("height", String(px));
    svg.setAttribute("shape-rendering", "crispEdges");
    const bg = document.createElementNS(SVG_NS, "rect");
    bg.setAttribute("width", String(units));
    bg.setAttribute("height", String(units));
    bg.setAttribute("fill", String(this.spec.background ?? "#ffffff"));
    svg.append(bg);
    const g = document.createElementNS(SVG_NS, "g");
    g.setAttribute("fill", String(this.spec.lineColor ?? "#000000"));
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (!modules[row][col]) continue;
        const r = document.createElementNS(SVG_NS, "rect");
        r.setAttribute("x", String(col + quiet));
        r.setAttribute("y", String(row + quiet));
        r.setAttribute("width", "1");
        r.setAttribute("height", "1");
        g.append(r);
      }
    }
    svg.append(g);
    return svg;
  }

  /** @returns {SVGSVGElement|null} */
  svgElement() {
    return this.body?.querySelector("svg") ?? null;
  }

  /** @returns {Promise<import("../core/registry.js").ImageModel|null>} */
  async exportModel() {
    const svg = this.svgElement();
    if (!svg) return null;
    const { dataUrl, width, height } = await rasterizeSvg(svg, 2);
    return {
      kind: "image",
      title: this.text(this.spec.title) || undefined,
      dataUrl,
      width,
      height,
    };
  }

  /**
   * "png" (default) rasterises the SVG; "svg" returns the markup; "value" the encoded text.
   * @param {string} format
   * @param {{ pixelRatio?: number }} [opts]
   * @returns {Promise<Blob|string>}
   */
  async export(format = "png", opts = {}) {
    const svg = this.svgElement();
    if (!svg) throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Barcode is not rendered");
    if (format === "value") return svg.getAttribute("aria-label") ?? "";
    if (format === "svg") {
      const copy = /** @type {SVGSVGElement} */ (svg.cloneNode(true));
      copy.setAttribute("xmlns", SVG_NS);
      return new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" });
    }
    if (format === "png") {
      const { dataUrl } = await rasterizeSvg(svg, opts.pixelRatio ?? 2);
      return dataUrlToBlob(dataUrl);
    }
    throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, `Unsupported barcode export "${format}"`);
  }
}

/** @param {unknown} v @param {number} d */
function num(v, d) {
  return typeof v === "number" && Number.isFinite(v) ? v : d;
}
