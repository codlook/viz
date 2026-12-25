// Pure grid-layout maths for the dashboard: auto placement, collision pushing, gravity
// compaction, move/resize, responsive column scaling, (de)serialisation and templates.
// Positions are in grid cells: x (column), y (row), w (columns), h (rows).

import { interpolateDeep } from "../core/expression/evaluator.js";
import { isPlainObject } from "../core/safe.js";

/**
 * @typedef {Object} LayoutItem
 * @property {string} id
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {number} [minW]
 * @property {number} [minH]
 * @property {number} [maxW]
 * @property {number} [maxH]
 * @property {boolean} [static]
 */

/** @typedef {{ id: string, x: number, y: number, w: number, h: number }} SavedItem */

const DEFAULT_W = 4;
const DEFAULT_H = 3;

/**
 * @param {LayoutItem} a
 * @param {LayoutItem} b
 */
export function collides(a, b) {
  if (a === b || a.id === b.id) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * @param {LayoutItem[]} items
 * @param {LayoutItem} item
 */
export function firstCollision(items, item) {
  for (const other of items) if (collides(other, item)) return other;
  return null;
}

/** @param {LayoutItem[]} items */
export function sortByPosition(items) {
  return [...items].sort((a, b) => a.y - b.y || a.x - b.x);
}

/** @param {LayoutItem[]} items */
export function layoutHeight(items) {
  return items.reduce((m, it) => Math.max(m, it.y + it.h), 0);
}

/**
 * Clamps size within min/max and the column count; keeps x inside the grid.
 * @param {LayoutItem} item
 * @param {number} columns
 */
export function clampItem(item, columns) {
  const minW = Math.max(1, item.minW ?? 1);
  const minH = Math.max(1, item.minH ?? 1);
  let w = Math.max(minW, Math.min(item.maxW ?? columns, item.w));
  w = Math.min(w, columns);
  const h = Math.max(minH, Math.min(item.maxH ?? Infinity, item.h));
  const x = Math.max(0, Math.min(item.x, columns - w));
  return { ...item, x, y: Math.max(0, item.y), w, h };
}

/**
 * Normalises raw widget specs into layout items; widgets without x/y are placed in the first
 * free slot (reading order). Ids default to `w<index>`.
 * @param {Record<string, unknown>[]} widgets
 * @param {number} columns
 * @returns {LayoutItem[]}
 */
export function placeWidgets(widgets, columns) {
  /** @type {LayoutItem[]} */
  const placed = [];
  /** @type {LayoutItem[]} */
  const pending = [];
  widgets.forEach((w, i) => {
    /** @type {LayoutItem} */
    const item = clampItem({
      id: typeof w.id === "string" && w.id ? w.id : `w${i}`,
      x: typeof w.x === "number" ? w.x : 0,
      y: typeof w.y === "number" ? w.y : 0,
      w: typeof w.w === "number" ? w.w : DEFAULT_W,
      h: typeof w.h === "number" ? w.h : DEFAULT_H,
      minW: typeof w.minW === "number" ? w.minW : undefined,
      minH: typeof w.minH === "number" ? w.minH : undefined,
      maxW: typeof w.maxW === "number" ? w.maxW : undefined,
      maxH: typeof w.maxH === "number" ? w.maxH : undefined,
      static: w.static === true,
    }, columns);
    if (typeof w.x === "number" && typeof w.y === "number") placed.push(item);
    else pending.push(item);
  });
  // Explicit positions that overlap are pushed down in reading order.
  /** @type {LayoutItem[]} */
  const out = [];
  for (const item of sortByPosition(placed)) {
    let candidate = item;
    while (firstCollision(out, candidate)) candidate = { ...candidate, y: candidate.y + 1 };
    out.push(candidate);
  }
  for (const item of pending) out.push(findSlot(out, item, columns));
  return out;
}

/**
 * First free slot for `item`, scanning rows top to bottom, columns left to right.
 * @param {LayoutItem[]} items
 * @param {LayoutItem} item
 * @param {number} columns
 */
export function findSlot(items, item, columns) {
  const maxY = layoutHeight(items) + 1;
  for (let y = 0; y <= maxY; y++) {
    for (let x = 0; x + item.w <= columns; x++) {
      const candidate = { ...item, x, y };
      if (!firstCollision(items, candidate)) return candidate;
    }
  }
  return { ...item, x: 0, y: maxY };
}

/**
 * Gravity: every non-static item moves up as far as it can, in reading order.
 * @param {LayoutItem[]} items
 * @returns {LayoutItem[]}
 */
export function compact(items) {
  /** @type {LayoutItem[]} */
  const out = [];
  for (const item of sortByPosition(items)) {
    if (item.static) {
      out.push(item);
      continue;
    }
    let y = item.y;
    while (y > 0 && !firstCollision(out, { ...item, y: y - 1 })) y--;
    let candidate = { ...item, y };
    while (firstCollision(out, candidate)) candidate = { ...candidate, y: candidate.y + 1 };
    out.push(candidate);
  }
  return out;
}

/**
 * Pushes every item colliding with `moved` downwards (recursively), leaving static items put.
 * @param {LayoutItem[]} items
 * @param {LayoutItem} moved
 */
function resolveCollisions(items, moved) {
  let out = items.map((it) => (it.id === moved.id ? moved : it));
  const queue = [moved];
  let guard = 0;
  while (queue.length && guard++ < 10000) {
    const current = /** @type {LayoutItem} */ (queue.shift());
    for (const other of out) {
      if (other.id === current.id || other.static || !collides(other, current)) continue;
      const pushed = { ...other, y: current.y + current.h };
      out = out.map((it) => (it.id === other.id ? pushed : it));
      queue.push(pushed);
    }
  }
  return out;
}

/**
 * Moves an item to (x, y), pushing others down, then compacts when asked.
 * @param {LayoutItem[]} items
 * @param {string} id
 * @param {number} x
 * @param {number} y
 * @param {number} columns
 * @param {boolean} [doCompact]
 * @returns {LayoutItem[]}
 */
export function moveWidget(items, id, x, y, columns, doCompact = true) {
  const item = items.find((it) => it.id === id);
  if (!item || item.static) return items;
  const moved = clampItem({ ...item, x: Math.round(x), y: Math.round(y) }, columns);
  if (moved.x === item.x && moved.y === item.y) return items;
  // Static items block the move entirely.
  if (items.some((it) => it.static && it.id !== id && collides(it, moved))) return items;
  const out = resolveCollisions(items, moved);
  return doCompact ? compact(out) : out;
}

/**
 * Resizes an item to (w, h) within its limits, pushing others down.
 * @param {LayoutItem[]} items
 * @param {string} id
 * @param {number} w
 * @param {number} h
 * @param {number} columns
 * @param {boolean} [doCompact]
 * @returns {LayoutItem[]}
 */
export function resizeWidget(items, id, w, h, columns, doCompact = true) {
  const item = items.find((it) => it.id === id);
  if (!item || item.static) return items;
  const resized = clampItem({ ...item, w: Math.round(w), h: Math.round(h) }, columns);
  if (resized.w === item.w && resized.h === item.h) return items;
  if (items.some((it) => it.static && it.id !== id && collides(it, resized))) return items;
  const out = resolveCollisions(items, resized);
  return doCompact ? compact(out) : out;
}

/**
 * Adapts a layout designed for `fromCols` to `toCols`: one column stacks everything full
 * width; fewer columns scale widths and reflow items in reading order into the first free
 * slot (so four quarter-width KPIs become two rows of two instead of a ragged stagger); more
 * columns scale x/w proportionally. The result is compacted.
 * @param {LayoutItem[]} items
 * @param {number} fromCols
 * @param {number} toCols
 * @returns {LayoutItem[]}
 */
export function scaleLayout(items, fromCols, toCols) {
  if (fromCols === toCols) return items;
  if (toCols <= 1) {
    let y = 0;
    return sortByPosition(items).map((it) => {
      const out = { ...it, x: 0, y, w: 1 };
      y += it.h;
      return out;
    });
  }
  const ratio = toCols / fromCols;
  /** @type {LayoutItem[]} */
  const out = [];
  if (toCols < fromCols) {
    for (const it of sortByPosition(items)) {
      const w = Math.min(toCols, Math.max(1, Math.round(it.w * ratio)));
      out.push(findSlot(out, { ...it, w, x: 0, y: 0 }, toCols));
    }
    return compact(out);
  }
  for (const it of sortByPosition(items)) {
    const w = Math.max(1, Math.round(it.w * ratio));
    const x = Math.round(it.x * ratio);
    let candidate = clampItem({ ...it, x, w, minW: undefined, maxW: undefined }, toCols);
    candidate = { ...candidate, minW: it.minW, maxW: it.maxW };
    while (firstCollision(out, candidate)) candidate = { ...candidate, y: candidate.y + 1 };
    out.push(candidate);
  }
  return compact(out);
}

/**
 * @param {LayoutItem[]} items
 * @returns {SavedItem[]}
 */
export function serializeLayout(items) {
  return sortByPosition(items).map(({ id, x, y, w, h }) => ({ id, x, y, w, h }));
}

/**
 * Applies saved positions to the current items (unknown ids ignored, missing ids keep their
 * defaults) and resolves any overlap.
 * @param {LayoutItem[]} items
 * @param {SavedItem[]|undefined|null} saved
 * @param {number} columns
 * @returns {LayoutItem[]}
 */
export function applyLayout(items, saved, columns) {
  if (!Array.isArray(saved) || !saved.length) return items;
  const byId = new Map(
    saved.filter((s) => isPlainObject(s) && typeof s.id === "string").map((s) => [s.id, s]),
  );
  /** @type {LayoutItem[]} */
  const out = [];
  const merged = items.map((it) => {
    const s = byId.get(it.id);
    if (!s || it.static) return it;
    return clampItem({
      ...it,
      x: typeof s.x === "number" ? s.x : it.x,
      y: typeof s.y === "number" ? s.y : it.y,
      w: typeof s.w === "number" ? s.w : it.w,
      h: typeof s.h === "number" ? s.h : it.h,
    }, columns);
  });
  for (const item of sortByPosition(merged)) {
    let candidate = item;
    while (firstCollision(out, candidate)) candidate = { ...candidate, y: candidate.y + 1 };
    out.push(candidate);
  }
  return out;
}

/**
 * Picks the column count for a container width from breakpoints (first match by maxWidth).
 * @param {number} width
 * @param {number} base
 * @param {{ maxWidth: number, columns: number }[]|undefined} breakpoints
 */
export function columnsForWidth(width, base, breakpoints) {
  if (!Array.isArray(breakpoints) || width <= 0) return base;
  const sorted = [...breakpoints].sort((a, b) => a.maxWidth - b.maxWidth);
  for (const bp of sorted) if (width <= bp.maxWidth) return Math.max(1, Math.min(base, bp.columns));
  return base;
}

/**
 * Grid geometry helpers: cell size for a container width.
 * @param {number} width
 * @param {number} columns
 * @param {number} gap
 * @param {number} rowHeight
 */
export function cellGeometry(width, columns, gap, rowHeight) {
  const colWidth = (width - gap * (columns - 1)) / columns;
  return { colWidth, rowHeight, gap, columns };
}

/**
 * Converts a pixel delta into a cell delta.
 * @param {number} dx
 * @param {number} dy
 * @param {ReturnType<typeof cellGeometry>} geo
 */
export function cellDelta(dx, dy, geo) {
  return {
    cols: Math.round(dx / (geo.colWidth + geo.gap)),
    rows: Math.round(dy / (geo.rowHeight + geo.gap)),
  };
}

/**
 * Deep-merges a widget with its template; `{{ tpl.* }}` placeholders in the template are
 * filled from `widget.with`. Widget keys win over template keys.
 * @param {Record<string, unknown>} widget
 * @param {Record<string, unknown>|undefined} templates
 * @returns {Record<string, unknown>}
 */
export function resolveTemplate(widget, templates) {
  const name = widget.template;
  if (typeof name !== "string") return widget;
  const tpl = templates && isPlainObject(templates[name]) ? templates[name] : null;
  if (!tpl) throw new Error(`Unknown dashboard template "${name}"`);
  const filled = interpolateDeep(tpl, { tpl: isPlainObject(widget.with) ? widget.with : {} });
  const { template: _t, with: _w, ...rest } = widget;
  return deepMerge(/** @type {Record<string, unknown>} */ (filled), rest);
}

/**
 * @param {Record<string, unknown>} base
 * @param {Record<string, unknown>} over
 * @returns {Record<string, unknown>}
 */
export function deepMerge(base, over) {
  /** @type {Record<string, unknown>} */
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    if (isPlainObject(v) && isPlainObject(out[k])) {
      out[k] = deepMerge(/** @type {any} */ (out[k]), v);
    } else out[k] = v;
  }
  return out;
}
