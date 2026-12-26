// Banded report engine: a report page is composed of bands (report header, page header, group
// headers, detail, group footers, page footer, report footer). Every band has a fixed height in
// millimetres and absolutely positioned items (labels, fields, lines, boxes, images, embedded
// components). This module is pure: it turns rows + band definitions into paginated pages with
// resolved texts and styles. The DOM, PDF, HTML and DOCX renderers all consume that output, so
// screen and print agree on page breaks.

import { aggregate } from "../core/data/aggregate.js";
import { group as groupRows } from "../core/data/group.js";
import { evalExpression, interpolate } from "../core/expression/evaluator.js";
import { formatValue } from "../core/format.js";
import { getPath, isPlainObject } from "../core/safe.js";
import { pageGeometry } from "./model.js";

/**
 * @typedef {Object} BandItemStyle
 * @property {number} [fontSize] Points.
 * @property {string} [font]
 * @property {boolean} [bold]
 * @property {boolean} [italic]
 * @property {boolean} [underline]
 * @property {string} [color]
 * @property {string} [background]
 * @property {"left"|"center"|"right"} [align]
 * @property {"top"|"middle"|"bottom"} [valign]
 * @property {string|{ width?: number, color?: string, sides?: string[] }} [border]
 * @property {number} [padding] Millimetres.
 * @property {boolean} [wrap]
 * @property {number} [lineWidth] For `line` items (points).
 * @property {number} [radius] Box corner radius (mm).
 * @property {number} [opacity]
 */

/**
 * @typedef {Object} BandItem
 * @property {"label"|"field"|"line"|"box"|"image"|"component"} kind
 * @property {number} x Left, mm (relative to the band).
 * @property {number} y Top, mm.
 * @property {number} w Width, mm.
 * @property {number} h Height, mm.
 * @property {string} [id]
 * @property {string} [text] Label text or template (`{{ row.account }}`).
 * @property {string} [field] Field read from the row (detail) or from group/report aggregates.
 * @property {string} [expr] Expression evaluated instead of `field`.
 * @property {unknown} [format] Format spec passed to formatValue.
 * @property {string} [header] Column header used by the Excel/CSV conversion.
 * @property {string} [when] Expression; the item is skipped when falsy.
 * @property {string} [src] Image URL (image items).
 * @property {"contain"|"cover"|"fill"} [fit]
 * @property {Record<string, unknown>} [spec] Component spec (component items).
 * @property {BandItemStyle} [style]
 */

/**
 * @typedef {Object} BandSpec
 * @property {number} height mm
 * @property {BandItem[]} items
 * @property {string} [background]
 * @property {boolean} [visible]
 */

/**
 * @typedef {Object} GroupBandSpec
 * @property {string} field
 * @property {"asc"|"desc"|"none"} [sort]
 * @property {"year"|"quarter"|"month"|"week"|"day"} [dateUnit]
 * @property {BandSpec} [header]
 * @property {BandSpec} [footer]
 * @property {"before"|"after"|false} [pageBreak]
 * @property {boolean} [keepTogether] Start a new page when the whole group fits on one but not on the rest of the current page.
 * @property {boolean} [repeatHeader] Repeat the group header at the top of continuation pages. Default true.
 */

/**
 * @typedef {Object} BandsSpec
 * @property {BandSpec} [reportHeader]
 * @property {BandSpec} [pageHeader]
 * @property {GroupBandSpec[]} groups
 * @property {BandSpec} [detail]
 * @property {BandSpec} [pageFooter]
 * @property {BandSpec} [reportFooter]
 * @property {string} [alternateBackground] Background of every second detail row.
 * @property {boolean} [reportFooterAtBottom]
 * @property {boolean} [pageHeaderOnFirstPage] Default true.
 * @property {boolean} [pageHeaderFirst] First page: page header above the report header (DevExpress order). Default false: report header first (Crystal order).
 */

/**
 * @typedef {Object} BandInstance
 * @property {"reportHeader"|"groupHeader"|"detail"|"groupFooter"|"reportFooter"} band
 * @property {BandSpec} spec
 * @property {number} height
 * @property {Record<string, unknown>} scope
 * @property {number} level Group nesting level (0 for report-level bands).
 * @property {number} [groupId]
 * @property {boolean} [repeated] Header re-emitted at the top of a continuation page.
 * @property {boolean} [pageBreakBefore]
 * @property {boolean} [pageBreakAfter]
 * @property {boolean} [keepTogether]
 * @property {boolean} [repeatHeader]
 * @property {number} [blockHeight] Height of the whole group (header..footer) for keepTogether.
 * @property {number} [y] Set by paginate: top inside the content box, mm.
 * @property {number} [seq] Position in the sequence.
 */

/**
 * @typedef {Object} LayoutPage
 * @property {number} number 1-based
 * @property {BandInstance[]} bands Body bands placed on this page (y set).
 * @property {number} bodyTop mm from the content box top where the body starts.
 */

/**
 * @typedef {Object} BandLayout
 * @property {LayoutPage[]} pages
 * @property {import("./model.js").PageGeometry} geometry
 * @property {BandsSpec} bands Normalized bands.
 * @property {Record<string, unknown>} scope Report-level scope (rows, totals, params…).
 */

/**
 * @typedef {Object} ResolvedItem
 * @property {"text"|"line"|"box"|"image"|"component"} kind
 * @property {number} x Absolute mm from the paper's left edge.
 * @property {number} y Absolute mm from the paper's top edge.
 * @property {number} w
 * @property {number} h
 * @property {string} [text]
 * @property {unknown} [value]
 * @property {string} [src]
 * @property {"contain"|"cover"|"fill"} [fit]
 * @property {Record<string, unknown>} [spec]
 * @property {string} [key] Stable key of a component item (page:band:item).
 * @property {BandItemStyle} style
 * @property {string} band
 */

/**
 * @typedef {Object} ResolvedPage
 * @property {number} number
 * @property {number} pages
 * @property {number} width mm
 * @property {number} height mm
 * @property {{ top: number, right: number, bottom: number, left: number }} margins
 * @property {{ band: string, x: number, y: number, w: number, h: number, background?: string }[]} bandBoxes
 * @property {ResolvedItem[]} items
 */

export const BAND_NAMES = Object.freeze([
  "reportHeader",
  "pageHeader",
  "groupHeader",
  "detail",
  "groupFooter",
  "pageFooter",
  "reportFooter",
]);
export const ITEM_KINDS = Object.freeze(["label", "field", "line", "box", "image", "component"]);

const NUMERIC_FORMATS = new Set([
  "number",
  "integer",
  "currency",
  "percent",
  "debit",
  "credit",
  "balance",
  "amount",
  "decimal",
]);

/** @param {unknown} v @param {number} d */
const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/**
 * Normalizes a band: numbers, arrays and item defaults.
 * @param {unknown} band
 * @returns {BandSpec|undefined}
 */
export function normalizeBand(band) {
  if (!isPlainObject(band)) return undefined;
  if (band.visible === false) return undefined;
  const items = Array.isArray(band.items) ? band.items : [];
  const normalized = items.filter(isPlainObject).map((it) => normalizeItem(it));
  const height = num(band.height, Math.max(0, ...normalized.map((i) => i.y + i.h), 0));
  return {
    height,
    items: normalized,
    background: typeof band.background === "string" ? band.background : undefined,
  };
}

/**
 * @param {Record<string, unknown>} it
 * @returns {BandItem}
 */
function normalizeItem(it) {
  const kind = ITEM_KINDS.includes(/** @type {string} */ (it.kind))
    ? /** @type {BandItem["kind"]} */ (it.kind)
    : it.field !== undefined || it.expr !== undefined
    ? "field"
    : "label";
  return {
    .../** @type {BandItem} */ (it),
    kind,
    x: num(it.x, 0),
    y: num(it.y, 0),
    w: num(it.w, kind === "line" ? 50 : 30),
    h: num(it.h, kind === "line" ? 0 : 6),
    style: isPlainObject(it.style) ? /** @type {BandItemStyle} */ (it.style) : {},
  };
}

/**
 * Fills defaults so renderers never branch on missing keys.
 * @param {unknown} bands
 * @returns {BandsSpec}
 */
export function normalizeBands(bands) {
  const b = isPlainObject(bands) ? bands : {};
  const groups = (Array.isArray(b.groups) ? b.groups : []).filter(isPlainObject)
    .filter((g) => typeof g.field === "string" && g.field)
    .map((g) => /** @type {GroupBandSpec} */ ({
      field: g.field,
      sort: g.sort === "desc" || g.sort === "none" ? g.sort : "asc",
      dateUnit: typeof g.dateUnit === "string" ? g.dateUnit : undefined,
      header: normalizeBand(g.header),
      footer: normalizeBand(g.footer),
      pageBreak: g.pageBreak === "before" || g.pageBreak === "after" ? g.pageBreak : false,
      keepTogether: g.keepTogether === true,
      repeatHeader: g.repeatHeader !== false,
    }));
  return {
    reportHeader: normalizeBand(b.reportHeader),
    pageHeader: normalizeBand(b.pageHeader),
    groups,
    detail: normalizeBand(b.detail),
    pageFooter: normalizeBand(b.pageFooter),
    reportFooter: normalizeBand(b.reportFooter),
    alternateBackground: typeof b.alternateBackground === "string"
      ? b.alternateBackground
      : undefined,
    reportFooterAtBottom: b.reportFooterAtBottom === true,
    pageHeaderOnFirstPage: b.pageHeaderOnFirstPage !== false,
    pageHeaderFirst: b.pageHeaderFirst === true,
  };
}

/**
 * Cumulative sums of every numeric field, one frozen snapshot per row.
 * @param {Record<string, unknown>[]} rows
 * @returns {Record<string, number>[]}
 */
export function runningTotals(rows) {
  /** @type {Record<string, number>} */
  const acc = { count: 0 };
  return rows.map((row) => {
    acc.count += 1;
    for (const [k, v] of Object.entries(row)) {
      const n = typeof v === "number"
        ? v
        : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))
        ? Number(v)
        : v && typeof v === "object" && typeof (/** @type {any} */ (v)).toNumber === "function"
        ? (/** @type {any} */ (v)).toNumber()
        : null;
      if (n === null) continue;
      acc[k] = (acc[k] ?? 0) + n;
    }
    return { ...acc };
  });
}

/**
 * Linear band sequence for a data set: report header, nested group headers, detail rows, group
 * footers and the report footer. Page header/footer are per page and emitted by `paginate`.
 * @param {Record<string, unknown>[]} rows Rows after the report's own pipeline (filters, sort).
 * @param {BandsSpec} bands Normalized bands.
 * @param {{ scope?: Record<string, unknown>, aggregates?: import("../core/data/aggregate.js").AggregateSpec[], locale?: string, evaluate?: (expr: string, row: Record<string, unknown>) => unknown }} [opts]
 * @returns {BandInstance[]}
 */
export function bandSequence(rows, bands, opts = {}) {
  const base = opts.scope ?? {};
  const aggregates = opts.aggregates ?? [];
  /** @type {BandInstance[]} */
  const seq = [];
  if (bands.reportHeader) {
    seq.push({
      band: "reportHeader",
      spec: bands.reportHeader,
      height: bands.reportHeader.height,
      scope: base,
      level: 0,
    });
  }
  const running = runningTotals(rows);
  const rowIndex = new Map(rows.map((r, i) => [r, i]));
  let groupId = 0;
  let detailCount = 0;
  const detail = bands.detail;

  /**
   * @param {Record<string, unknown>[]} list
   * @param {Record<string, unknown>} scope
   * @param {number} level
   */
  const emitDetails = (list, scope, level) => {
    if (!detail) return;
    const groupRun = runningTotals(list);
    list.forEach((row, i) => {
      const gi = rowIndex.get(row) ?? i;
      detailCount++;
      seq.push({
        band: "detail",
        spec: detail,
        height: detail.height,
        level,
        scope: {
          ...scope,
          row,
          index: gi + 1,
          rowInGroup: i + 1,
          odd: detailCount % 2 === 1,
          running: running[gi] ?? {},
          groupRunning: groupRun[i] ?? {},
        },
      });
    });
  };

  /**
   * @param {import("../core/data/group.js").GroupNode[]} nodes
   * @param {Record<string, unknown>} scope
   * @param {number} level
   */
  const walk = (nodes, scope, level) => {
    const g = bands.groups[level];
    nodes.forEach((node, gIndex) => {
      const id = ++groupId;
      const groupScope = {
        ...scope,
        group: {
          field: node.field,
          key: node.key,
          keyText: node.keyText,
          level: node.level,
          rows: node.rows,
          count: node.rows.length,
          index: gIndex + 1,
          aggregates: node.aggregates,
          ...node.aggregates,
          parent: /** @type {any} */ (scope).group,
        },
        row: node.rows[0] ?? {},
      };
      const block = groupHeight(node, bands, level);
      if (g.header) {
        seq.push({
          band: "groupHeader",
          spec: g.header,
          height: g.header.height,
          level: level + 1,
          scope: groupScope,
          groupId: id,
          pageBreakBefore: g.pageBreak === "before" && !(level === 0 && gIndex === 0),
          keepTogether: g.keepTogether,
          repeatHeader: g.repeatHeader,
          blockHeight: block,
        });
      } else if (g.pageBreak === "before" && !(level === 0 && gIndex === 0)) {
        // No header band: the break attaches to the first body band of the group.
        const marker = seq.length;
        queueBreak(marker);
      }
      if (node.groups && node.groups.length) walk(node.groups, groupScope, level + 1);
      else emitDetails(node.rows, groupScope, level + 1);
      if (g.footer) {
        seq.push({
          band: "groupFooter",
          spec: g.footer,
          height: g.footer.height,
          level: level + 1,
          scope: groupScope,
          groupId: id,
          pageBreakAfter: g.pageBreak === "after",
        });
      } else if (g.pageBreak === "after" && seq.length) {
        seq[seq.length - 1].pageBreakAfter = true;
      }
    });
  };
  /** @type {number[]} */
  const pendingBreaks = [];
  /** @param {number} at */
  const queueBreak = (at) => pendingBreaks.push(at);

  if (bands.groups.length) {
    const nodes = groupRows(
      rows,
      bands.groups.map((g) => ({ field: g.field, sort: g.sort, dateUnit: g.dateUnit })),
      aggregates,
      { locale: opts.locale, evaluate: opts.evaluate },
    );
    walk(nodes, base, 0);
  } else {
    emitDetails(rows, base, 0);
  }
  for (const at of pendingBreaks) if (seq[at]) seq[at].pageBreakBefore = true;
  if (bands.reportFooter) {
    seq.push({
      band: "reportFooter",
      spec: bands.reportFooter,
      height: bands.reportFooter.height,
      scope: base,
      level: 0,
    });
  }
  seq.forEach((s, i) => s.seq = i);
  return seq;
}

/**
 * Total height of a group block (its header, nested content and footer), used by keepTogether.
 * @param {import("../core/data/group.js").GroupNode} node
 * @param {BandsSpec} bands
 * @param {number} level
 */
function groupHeight(node, bands, level) {
  const g = bands.groups[level];
  let h = (g.header?.height ?? 0) + (g.footer?.height ?? 0);
  if (node.groups && node.groups.length) {
    for (const child of node.groups) h += groupHeight(child, bands, level + 1);
  } else h += node.rows.length * (bands.detail?.height ?? 0);
  return h;
}

/**
 * Splits the band sequence into pages.
 * @param {BandInstance[]} seq
 * @param {BandsSpec} bands
 * @param {import("./model.js").PageGeometry} g
 * @returns {LayoutPage[]}
 */
export function paginate(seq, bands, g) {
  const headH = bands.pageHeader?.height ?? 0;
  const footH = bands.pageFooter?.height ?? 0;
  const avail = Math.max(1, g.contentHeight - headH - footH);
  /** @type {LayoutPage[]} */
  const pages = [];
  /** @type {LayoutPage} */
  let cur = { number: 1, bands: [], bodyTop: headH };
  let y = 0;
  /** @type {BandInstance[]} Open groups whose header repeats on continuation pages. */
  const open = [];
  let breakPending = false;

  const startPage = () => {
    pages.push(cur);
    cur = { number: pages.length + 1, bands: [], bodyTop: headH };
    y = 0;
    for (const h of open) {
      if (!h.repeatHeader) continue;
      const rep = { ...h, repeated: true, y, pageBreakBefore: false, pageBreakAfter: false };
      cur.bands.push(rep);
      y += h.height;
    }
  };

  for (let i = 0; i < seq.length; i++) {
    const inst = seq[i];
    // A break after the last group does not push the report footer onto a page of its own.
    if (breakPending && inst.band !== "reportFooter") {
      if (cur.bands.length || y > 0) startPage();
      breakPending = false;
    }
    if (inst.pageBreakBefore && (cur.bands.length || y > 0)) startPage();
    let need = inst.height;
    if (inst.band === "groupHeader") {
      if (inst.keepTogether && inst.blockHeight !== undefined && inst.blockHeight <= avail) {
        need = inst.blockHeight;
      } else {
        // Never leave a group header alone at the bottom of a page.
        const next = seq[i + 1];
        if (next && next.band !== "groupHeader") need += next.height;
      }
    }
    if (inst.band === "reportFooter" && bands.reportFooterAtBottom) {
      if (y + inst.height > avail && y > 0) startPage();
      inst.y = avail - inst.height;
      cur.bands.push(inst);
      continue;
    }
    if (y + need > avail && y > 0) startPage();
    inst.y = y;
    cur.bands.push(inst);
    y += inst.height;
    if (inst.band === "groupHeader") open.push(inst);
    if (inst.band === "groupFooter") {
      const idx = open.findIndex((h) => h.groupId === inst.groupId);
      if (idx >= 0) open.splice(idx, 1);
    }
    if (inst.pageBreakAfter) breakPending = true;
  }
  pages.push(cur);
  return pages;
}

/**
 * Builds the complete layout for a report spec.
 * @param {Record<string, unknown>[]} rows
 * @param {Record<string, any>} spec Report spec (uses `bands`, `page`, `aggregates`).
 * @param {{ scope?: Record<string, unknown>, locale?: string, evaluate?: (expr: string, row: Record<string, unknown>) => unknown }} [opts]
 * @returns {BandLayout}
 */
export function layoutBands(rows, spec, opts = {}) {
  const bands = normalizeBands(spec.bands);
  const geometry = pageGeometry(spec.page);
  const aggregates = Array.isArray(spec.aggregates) ? spec.aggregates : [];
  const totals = aggregates.length ? aggregate(rows, aggregates, { evaluate: opts.evaluate }) : {};
  const scope = {
    ...(opts.scope ?? {}),
    rows,
    count: rows.length,
    totals: { ...(/** @type {any} */ (opts.scope)?.totals ?? {}), ...totals },
  };
  const seq = bandSequence(rows, bands, {
    scope,
    aggregates,
    locale: opts.locale,
    evaluate: opts.evaluate,
  });
  const pages = paginate(seq, bands, geometry);
  return { pages, geometry, bands, scope };
}

/**
 * Reads the value an item shows: `expr`, then `field` from the row, the group aggregates, the
 * report totals and finally the scope itself (`params.x`, `title`…).
 * @param {BandItem} item
 * @param {Record<string, unknown>} scope
 */
export function itemValue(item, scope) {
  if (typeof item.expr === "string" && item.expr) return evalExpression(item.expr, scope);
  if (typeof item.field === "string" && item.field) {
    const row = /** @type {Record<string, unknown>|undefined} */ (scope.row);
    const candidates = [
      row,
      /** @type {any} */ (scope.group)?.aggregates,
      /** @type {any} */ (scope.group),
      scope.totals,
      scope,
    ];
    for (const src of candidates) {
      if (!src || typeof src !== "object") continue;
      const v = getPath(/** @type {Record<string, unknown>} */ (src), item.field);
      if (v !== undefined) return v;
    }
    return null;
  }
  if (item.text !== undefined) return interpolate(item.text, scope);
  return "";
}

/**
 * @param {BandItem} item
 * @param {Record<string, unknown>} scope
 * @param {{ locale?: string }} [opts]
 * @returns {{ text: string, value: unknown }}
 */
export function itemText(item, scope, opts = {}) {
  const value = itemValue(item, scope);
  if (item.kind === "label") {
    return { text: value === null || value === undefined ? "" : String(value), value };
  }
  if (item.format !== undefined && item.format !== null) {
    return {
      text: formatValue(value, /** @type {any} */ (item.format), { locale: opts.locale }),
      value,
    };
  }
  if (typeof value === "number" || (value && typeof value === "object" && "toNumber" in value)) {
    return { text: formatValue(value, "number", { locale: opts.locale }), value };
  }
  if (value instanceof Date) {
    return { text: formatValue(value, "date", { locale: opts.locale }), value };
  }
  return { text: value === null || value === undefined ? "" : String(value), value };
}

/**
 * Effective style of an item (format-aware alignment default).
 * @param {BandItem} item
 * @returns {BandItemStyle}
 */
export function itemStyle(item) {
  const s = item.style ?? {};
  const fmt = typeof item.format === "string"
    ? item.format
    : isPlainObject(item.format)
    ? String(item.format.type ?? "")
    : "";
  const numeric = NUMERIC_FORMATS.has(fmt);
  return {
    fontSize: num(s.fontSize, 9),
    font: s.font,
    bold: s.bold === true,
    italic: s.italic === true,
    underline: s.underline === true,
    color: s.color,
    background: s.background,
    align: s.align ?? (item.kind === "field" && numeric ? "right" : "left"),
    valign: s.valign ?? "top",
    border: s.border,
    padding: num(s.padding, item.kind === "box" ? 0 : 0.5),
    wrap: s.wrap !== false,
    lineWidth: num(s.lineWidth, 0.5),
    radius: num(s.radius, 0),
    opacity: s.opacity,
  };
}

/**
 * Resolves every item of a layout page to absolute paper coordinates with final texts.
 * @param {BandLayout} layout
 * @param {{ locale?: string, title?: string, dateText?: string }} [opts]
 * @returns {ResolvedPage[]}
 */
export function resolvePages(layout, opts = {}) {
  const g = layout.geometry;
  const pages = layout.pages.length;
  return layout.pages.map((page) => {
    const pageScope = {
      ...layout.scope,
      page: page.number,
      pages,
      title: opts.title ?? "",
      date: opts.dateText ?? "",
    };
    /** @type {ResolvedItem[]} */
    const items = [];
    /** @type {ResolvedPage["bandBoxes"]} */
    const boxes = [];
    /** @type {(band: string, spec: BandSpec, top: number, scope: Record<string, unknown>, key: string, background?: string) => void} */
    const place = (band, spec, top, scope, key, background) => {
      boxes.push({
        band,
        x: g.margins.left,
        y: g.margins.top + top,
        w: g.contentWidth,
        h: spec.height,
        background: background ?? spec.background,
      });
      spec.items.forEach((item, idx) => {
        if (typeof item.when === "string" && item.when && !evalExpression(item.when, scope)) return;
        const style = itemStyle(item);
        const common = {
          x: g.margins.left + item.x,
          y: g.margins.top + top + item.y,
          w: item.w,
          h: item.h,
          style,
          band,
        };
        switch (item.kind) {
          case "line":
            items.push({ kind: "line", ...common });
            break;
          case "box":
            items.push({ kind: "box", ...common });
            break;
          case "image":
            items.push({
              kind: "image",
              ...common,
              src: typeof item.src === "string" ? String(interpolate(item.src, scope)) : undefined,
              fit: item.fit ?? "contain",
            });
            break;
          case "component":
            items.push({ kind: "component", ...common, spec: item.spec, key: `${key}:${idx}` });
            break;
          default: {
            const { text, value } = itemText(item, scope, { locale: opts.locale });
            items.push({ kind: "text", ...common, text, value });
          }
        }
      });
    };
    const showHead = layout.bands.pageHeader &&
      (page.number > 1 || layout.bands.pageHeaderOnFirstPage);
    // First page: the report header sits above the page header unless `pageHeaderFirst`.
    const first = page.bands[0];
    const reportHeaderFirst = page.number === 1 && first?.band === "reportHeader" &&
      !layout.bands.pageHeaderFirst;
    if (showHead && layout.bands.pageHeader) {
      place(
        "pageHeader",
        layout.bands.pageHeader,
        reportHeaderFirst ? first.height : 0,
        pageScope,
        `${page.number}:ph`,
      );
    }
    page.bands.forEach((inst, bi) => {
      const scope = {
        ...inst.scope,
        page: page.number,
        pages,
        title: pageScope.title,
        date: pageScope.date,
      };
      const bg = inst.band === "detail" && layout.bands.alternateBackground && !inst.scope.odd
        ? layout.bands.alternateBackground
        : undefined;
      place(
        inst.band,
        inst.spec,
        reportHeaderFirst && bi === 0 ? 0 : page.bodyTop + (inst.y ?? 0),
        scope,
        `${page.number}:${inst.seq ?? bi}`,
        bg,
      );
    });
    if (layout.bands.pageFooter) {
      place(
        "pageFooter",
        layout.bands.pageFooter,
        g.contentHeight - layout.bands.pageFooter.height,
        pageScope,
        `${page.number}:pf`,
      );
    }
    return {
      number: page.number,
      pages,
      width: g.width,
      height: g.height,
      margins: g.margins,
      bandBoxes: boxes,
      items,
    };
  });
}

/**
 * Tabular view of a banded layout for Excel/CSV/DOCX: detail fields become columns (ordered by
 * x), group headers become group rows, group/report footers become subtotal/total rows whose
 * cells are matched to columns by horizontal overlap.
 * @param {BandLayout} layout
 * @param {{ locale?: string, title?: string }} [opts]
 * @returns {import("../core/registry.js").TableModel|null}
 */
export function bandsToTable(layout, opts = {}) {
  const detail = layout.bands.detail;
  if (!detail) return null;
  const fields = detail.items.filter((i) => i.kind === "field" || (i.kind === "label" && i.field))
    .sort((a, b) => a.x - b.x);
  if (!fields.length) return null;
  const headerBands = [layout.bands.pageHeader, layout.bands.reportHeader].filter((b) =>
    b !== undefined
  );
  /** @param {BandItem} f */
  const headerFor = (f) => {
    if (f.header) return f.header;
    const cx = f.x + f.w / 2;
    for (const b of headerBands) {
      const lab = b?.items.find((i) =>
        i.kind === "label" && i.x <= cx && cx <= i.x + i.w && typeof i.text === "string"
      );
      if (lab) return String(lab.text);
    }
    return f.field ?? f.id ?? "";
  };
  const columns = fields.map((f, i) => {
    const type = typeof f.format === "string"
      ? f.format
      : isPlainObject(f.format)
      ? String(f.format.type ?? "text")
      : undefined;
    return {
      key: f.field ?? f.id ?? `c${i + 1}`,
      header: headerFor(f),
      type,
      align: itemStyle(f).align,
      format: f.format,
    };
  });
  /** @param {BandItem} item */
  const columnIndex = (item) => {
    const cx = item.x + item.w / 2;
    let idx = fields.findIndex((f) => f.x <= cx && cx <= f.x + f.w);
    if (idx < 0) {
      idx = fields.findIndex((f) => item.x <= f.x + f.w / 2 && f.x + f.w / 2 <= item.x + item.w);
    }
    return idx;
  };
  /** @type {import("../core/registry.js").ExportRow[]} */
  const rows = [];
  /** @param {BandSpec} spec @param {Record<string, unknown>} scope @param {"subtotal"|"total"} kind @param {number} level */
  const footerRow = (spec, scope, kind, level) => {
    /** @type {import("../core/registry.js").ExportCell[]} */
    const cells = columns.map((c) => ({ text: "", value: undefined, align: c.align }));
    let label = "";
    for (const it of spec.items) {
      if (it.kind !== "field" && it.kind !== "label") continue;
      const idx = columnIndex(it);
      const { text, value } = itemText(it, scope, opts);
      if (idx >= 0) {
        cells[idx] = {
          text: cells[idx].text ? `${cells[idx].text} ${text}` : text,
          value,
          align: columns[idx].align,
        };
      } else if (it.kind === "label" && !label) label = text;
    }
    if (label && !cells[0].text) cells[0] = { ...cells[0], text: label };
    rows.push({ kind, level, cells });
  };
  for (const page of layout.pages) {
    for (const inst of page.bands) {
      if (inst.repeated) continue;
      const scope = {
        ...inst.scope,
        page: page.number,
        pages: layout.pages.length,
        title: opts.title ?? "",
      };
      if (inst.band === "detail") {
        rows.push({
          kind: "row",
          level: inst.level,
          cells: fields.map((f, i) => {
            const { text, value } = itemText(f, scope, opts);
            return { text, value, align: columns[i].align };
          }),
        });
      } else if (inst.band === "groupHeader") {
        const label = inst.spec.items.filter((i) => i.kind === "label" || i.kind === "field")
          .sort((a, b) => a.x - b.x).map((i) => itemText(i, scope, opts).text).filter(Boolean).join(
            " ",
          );
        rows.push({
          kind: "group",
          level: inst.level - 1,
          cells: [],
          label: label || String(/** @type {any} */ (inst.scope.group)?.keyText ?? ""),
        });
      } else if (inst.band === "groupFooter") {
        footerRow(inst.spec, scope, "subtotal", inst.level - 1);
      } else if (inst.band === "reportFooter") footerRow(inst.spec, scope, "total", 0);
    }
  }
  return { kind: "table", title: opts.title, columns, rows };
}

/**
 * Column-like summary used by the designer and the docs: band names with heights and item counts.
 * @param {unknown} bands
 */
export function describeBands(bands) {
  const b = normalizeBands(bands);
  /** @type {{ band: string, height: number, items: number }[]} */
  const out = [];
  const push = (/** @type {string} */ name, /** @type {BandSpec|undefined} */ spec) => {
    if (spec) out.push({ band: name, height: spec.height, items: spec.items.length });
  };
  push("reportHeader", b.reportHeader);
  push("pageHeader", b.pageHeader);
  b.groups.forEach((g) => push(`groupHeader:`, g.header));
  push("detail", b.detail);
  [...b.groups].reverse().forEach((g) => push(`groupFooter:${g.field}`, g.footer));
  push("pageFooter", b.pageFooter);
  push("reportFooter", b.reportFooter);
  return out;
}
