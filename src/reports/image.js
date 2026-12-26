// Image export. `renderImage` lays a standalone HTML document (from `buildHtml`) out in a hidden
// same-origin iframe sized to the page width and rasterises it with the vendored html2canvas
// build; `elementToImage` does the same for any mounted element (banded pages, dashboards).

import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { loadVendorScript } from "../core/vendor.js";

/**
 * @typedef {Object} ImageOptions
 * @property {number} [width] CSS width of the rendered page in px (default 794 ≈ A4 at 96 dpi).
 * @property {number} [height] Capture height in px (default: the laid-out document height).
 * @property {number} [scale] Device pixel ratio of the bitmap (default 2).
 * @property {"png"|"jpeg"} [type] Output type (default "png").
 * @property {number} [quality] JPEG quality 0..1.
 * @property {string} [background] Background colour (default white).
 */

/** @type {Promise<any>|null} */
let h2cPromise = null;

/** Loads html2canvas once (global `html2canvas`). */
export function loadHtml2Canvas() {
  if (!h2cPromise) {
    h2cPromise = loadVendorScript("html2canvas/html2canvas.min.js").then(() => {
      const fn = /** @type {any} */ (globalThis).html2canvas;
      if (typeof fn !== "function") {
        throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "html2canvas did not load");
      }
      return fn;
    }).catch((err) => {
      h2cPromise = null;
      throw err;
    });
  }
  return h2cPromise;
}

/**
 * Rasterises a mounted element to a PNG/JPEG Blob.
 * @param {HTMLElement} el
 * @param {ImageOptions} [opts]
 * @returns {Promise<Blob>}
 */
export async function elementToImage(el, opts = {}) {
  const html2canvas = await loadHtml2Canvas();
  const view = el.ownerDocument.defaultView ?? window;
  /** @type {HTMLCanvasElement} */
  let canvas;
  try {
    canvas = await html2canvas(el, {
      backgroundColor: opts.background ?? "#ffffff",
      scale: opts.scale ?? 2,
      logging: false,
      useCORS: true,
      scrollX: 0,
      scrollY: 0,
      width: opts.width,
      height: opts.height,
      windowWidth: opts.width ?? view.innerWidth,
      windowHeight: opts.height ?? view.innerHeight,
    });
  } catch (err) {
    throw new CodlookVizError(
      ErrorCodes.EXPORT_FAILED,
      `Image rendering failed: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }
  if (!canvas || !canvas.width || !canvas.height) {
    throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Image rendering produced an empty canvas");
  }
  const type = opts.type === "jpeg" ? "image/jpeg" : "image/png";
  /** @type {Blob|null} */
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, opts.quality));
  if (!blob || !blob.size) {
    throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Canvas could not be encoded");
  }
  return blob;
}

/**
 * Renders a standalone HTML document string to an image Blob.
 * @param {string} html Complete document, e.g. from `buildHtml(model)`.
 * @param {ImageOptions} [opts]
 * @returns {Promise<Blob>}
 */
export async function renderImage(html, opts = {}) {
  if (typeof html !== "string" || !html.trim()) {
    throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "renderImage needs an HTML document");
  }
  const width = Math.max(1, Math.round(opts.width ?? 794));
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.setAttribute("tabindex", "-1");
  iframe.style.cssText =
    `position:fixed;left:-20000px;top:0;width:${width}px;height:600px;border:0;opacity:0;pointer-events:none`;
  document.body.append(iframe);
  try {
    await new Promise((resolve, reject) => {
      iframe.addEventListener("load", () => resolve(undefined), { once: true });
      iframe.addEventListener(
        "error",
        () => reject(new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Preview frame failed to load")),
        { once: true },
      );
      iframe.srcdoc = html;
    });
    const doc = iframe.contentDocument;
    if (!doc?.body) {
      throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "Preview frame has no document");
    }
    await Promise.all(
      Array.from(doc.images).map((img) =>
        img.complete ? null : new Promise((r) => {
          img.addEventListener("load", r, { once: true });
          img.addEventListener("error", r, { once: true });
        })
      ),
    );
    if (doc.fonts?.ready) await doc.fonts.ready;
    const height = Math.max(
      1,
      opts.height ?? Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight),
    );
    iframe.style.height = `${height}px`;
    return await elementToImage(doc.body, { ...opts, width, height });
  } finally {
    iframe.remove();
  }
}
