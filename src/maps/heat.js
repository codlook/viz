// Canvas heat layer for Leaflet (own implementation, same idea as simpleheat: additive alpha
// blobs recoloured through a gradient). Kept in-tree because the published Leaflet.heat ESM
// build imports the bare specifier "leaflet", which browsers cannot resolve without an import map.

/**
 * @typedef {Object} HeatOptions
 * @property {number} [radius] px, default 25
 * @property {number} [blur] px, default 15
 * @property {number} [max] weight mapped to full intensity, default: max weight in data
 * @property {number} [minOpacity] default 0.05
 * @property {Record<string, string>} [gradient] stop (0..1) → CSS colour
 */

export const DEFAULT_GRADIENT = Object.freeze({
  0.4: "#2563eb",
  0.6: "#06b6d4",
  0.7: "#84cc16",
  0.8: "#facc15",
  1.0: "#dc2626",
});

/**
 * Pure part of the renderer: merges points into grid cells so dense data draws in O(cells).
 * @param {{ x: number, y: number, w: number }[]} pts pixel positions with weights
 * @param {number} cell cell size in px
 * @param {number} width
 * @param {number} height
 * @param {number} radius
 */
export function gridMerge(pts, cell, width, height, radius) {
  /** @type {Map<number, { x: number, y: number, w: number, n: number }>} */
  const grid = new Map();
  const cols = Math.ceil(width / cell) + 2;
  for (const p of pts) {
    if (p.x < -radius || p.y < -radius || p.x > width + radius || p.y > height + radius) continue;
    const gx = Math.floor(p.x / cell) + 1, gy = Math.floor(p.y / cell) + 1;
    const key = gy * cols + gx;
    const c = grid.get(key);
    if (!c) grid.set(key, { x: p.x, y: p.y, w: p.w, n: 1 });
    else {
      c.x = (c.x * c.w + p.x * p.w) / (c.w + p.w || 1);
      c.y = (c.y * c.w + p.y * p.w) / (c.w + p.w || 1);
      c.w += p.w;
      c.n++;
    }
  }
  return [...grid.values()];
}

/**
 * Builds a 256-entry RGBA lookup from gradient stops using a 1×256 canvas.
 * @param {Record<string, string>} gradient
 * @param {Document} doc
 */
export function gradientLookup(gradient, doc) {
  const canvas = doc.createElement("canvas");
  canvas.width = 1;
  canvas.height = 256;
  const ctx =
    /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { willReadFrequently: true }));
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [stop, color] of Object.entries(gradient)) g.addColorStop(Number(stop), color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1, 256);
  return ctx.getImageData(0, 0, 1, 256).data;
}

/**
 * Creates the HeatLayer class bound to a Leaflet namespace.
 * @param {any} L
 */
export function createHeatLayer(L) {
  return L.Layer.extend({
    options: {
      radius: 25,
      blur: 15,
      minOpacity: 0.05,
      gradient: DEFAULT_GRADIENT,
      max: undefined,
      pane: "overlayPane",
    },

    /**
     * @param {[number, number, number][]} latlngs [lat, lng, weight]
     * @param {HeatOptions} options
     */
    initialize(latlngs, options) {
      this._latlngs = latlngs;
      L.Util.setOptions(this, options);
    },

    /** @param {[number, number, number][]} latlngs */
    setLatLngs(latlngs) {
      this._latlngs = latlngs;
      return this.redraw();
    },

    redraw() {
      if (this._map && !this._frame) {
        this._frame = L.Util.requestAnimFrame(this._redraw, this);
      }
      return this;
    },

    /** @param {any} map */
    onAdd(map) {
      this._map = map;
      if (!this._canvas) this._initCanvas();
      this.getPane().appendChild(this._canvas);
      map.on("moveend", this._reset, this);
      map.on("zoomanim", this._animateZoom, this);
      this._reset();
    },

    /** @param {any} map */
    onRemove(map) {
      L.DomUtil.remove(this._canvas);
      map.off("moveend", this._reset, this);
      map.off("zoomanim", this._animateZoom, this);
      if (this._frame) L.Util.cancelAnimFrame(this._frame);
      this._frame = null;
    },

    _initCanvas() {
      const canvas = this._canvas = L.DomUtil.create(
        "canvas",
        "lc-heat-layer leaflet-layer leaflet-zoom-animated",
      );
      canvas.style.position = "absolute";
      canvas.style.pointerEvents = "none";
      this._ctx = canvas.getContext("2d", { willReadFrequently: true });
    },

    _reset() {
      const topLeft = this._map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this._canvas, topLeft);
      const size = this._map.getSize();
      if (this._canvas.width !== size.x || this._canvas.height !== size.y) {
        this._canvas.width = size.x;
        this._canvas.height = size.y;
        this._circle = null;
        this._lookup = null;
      }
      this._redraw();
    },

    _circleTemplate() {
      if (this._circle) return this._circle;
      const r = this.options.radius, blur = this.options.blur, r2 = r + blur;
      const c = document.createElement("canvas");
      c.width = c.height = r2 * 2;
      const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
      ctx.shadowOffsetX = ctx.shadowOffsetY = r2 * 2;
      ctx.shadowBlur = blur;
      ctx.shadowColor = "black";
      ctx.beginPath();
      ctx.arc(-r2, -r2, r, 0, Math.PI * 2, true);
      ctx.closePath();
      ctx.fill();
      this._circle = c;
      this._r2 = r2;
      return c;
    },

    _redraw() {
      this._frame = null;
      if (!this._map) return;
      const size = this._map.getSize();
      const ctx = /** @type {CanvasRenderingContext2D} */ (this._ctx);
      ctx.clearRect(0, 0, size.x, size.y);
      const latlngs = /** @type {[number, number, number][]} */ (this._latlngs);
      if (!latlngs.length) return;
      const circle = this._circleTemplate();
      const r2 = this._r2;
      let maxW = this.options.max;
      if (!(maxW > 0)) {
        maxW = 0;
        for (const p of latlngs) if (p[2] > maxW) maxW = p[2];
        if (!(maxW > 0)) maxW = 1;
      }
      /** @type {{ x: number, y: number, w: number }[]} */
      const pts = [];
      for (const [lat, lng, w] of latlngs) {
        const p = this._map.latLngToContainerPoint([lat, lng]);
        pts.push({ x: p.x, y: p.y, w: w > 0 ? w : 1 });
      }
      const cells = gridMerge(pts, Math.max(2, this.options.radius / 2), size.x, size.y, r2);
      const minOpacity = this.options.minOpacity;
      for (const c of cells) {
        ctx.globalAlpha = Math.min(Math.max(c.w / maxW, minOpacity), 1);
        ctx.drawImage(circle, c.x - r2, c.y - r2);
      }
      ctx.globalAlpha = 1;
      // Colourise alpha through the gradient.
      if (!this._lookup) this._lookup = gradientLookup(this.options.gradient, document);
      const lookup = this._lookup;
      const image = ctx.getImageData(0, 0, size.x, size.y);
      const data = image.data;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (!a) continue;
        const j = a * 4;
        data[i] = lookup[j];
        data[i + 1] = lookup[j + 1];
        data[i + 2] = lookup[j + 2];
      }
      ctx.putImageData(image, 0, 0);
    },

    /** @param {any} e */
    _animateZoom(e) {
      const scale = this._map.getZoomScale(e.zoom);
      const offset =
        this._map._latLngBoundsToNewLayerBounds(this._map.getBounds(), e.zoom, e.center).min;
      L.DomUtil.setTransform(this._canvas, offset, scale);
    },
  });
}
