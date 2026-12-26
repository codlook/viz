// Paper geometry shared by the report engine (pagination, PDF, HTML) and the designer's band
// editor: named sizes, orientation and margins in millimetres.

export const PAGE_SIZES = Object.freeze({
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  A5: { width: 148, height: 210 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
});

/**
 * @typedef {Object} PageGeometry
 * @property {string} size
 * @property {"portrait"|"landscape"} orientation
 * @property {number} width Paper width in mm.
 * @property {number} height Paper height in mm.
 * @property {{ top: number, right: number, bottom: number, left: number }} margins
 * @property {number} contentWidth
 * @property {number} contentHeight
 */

/**
 * Resolves a `page` spec (size, orientation, margins) to millimetre geometry.
 * @param {Record<string, unknown>} [page]
 * @returns {PageGeometry}
 */
export function pageGeometry(page = {}) {
  const sizeName = typeof page.size === "string" && page.size in PAGE_SIZES ? page.size : "A4";
  const base = PAGE_SIZES[/** @type {keyof typeof PAGE_SIZES} */ (sizeName)];
  const landscape = page.orientation === "landscape";
  const width = landscape ? base.height : base.width;
  const height = landscape ? base.width : base.height;
  const m = page.margins;
  const margins = typeof m === "number" ? { top: m, right: m, bottom: m, left: m } : {
    top: num(/** @type {any} */ (m)?.top, 15),
    right: num(/** @type {any} */ (m)?.right, 15),
    bottom: num(/** @type {any} */ (m)?.bottom, 15),
    left: num(/** @type {any} */ (m)?.left, 15),
  };
  return {
    size: sizeName,
    orientation: landscape ? "landscape" : "portrait",
    width,
    height,
    margins,
    contentWidth: width - margins.left - margins.right,
    contentHeight: height - margins.top - margins.bottom,
  };
}

/** @param {unknown} v @param {number} d */
const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** Millimetres to PDF points. @param {number} mm */
export const mmToPt = (mm) => (mm * 72) / 25.4;

/** Millimetres to CSS pixels (96 dpi). @param {number} mm */
export const mmToPx = (mm) => (mm * 96) / 25.4;
