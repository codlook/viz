// Pivot: turns long rows into a wide matrix (row dimensions × column dimensions × measures).
// Pure: builds on group()/aggregate() so date bucketing, aggregator registry (Decimal sums once
// finance is loaded) and prototype-safe keys are shared with the rest of the pipeline.

import { aggregate } from "./aggregate.js";
import { translate } from "../i18n.js";
import { CORE_MESSAGES } from "../messages.js";
import { group } from "./group.js";

/** @typedef {import("./group.js").GroupBySpec} GroupBySpec */
/** @typedef {import("./aggregate.js").AggregateSpec} AggregateSpec */

/**
 * @typedef {Object} PivotValue
 * @property {string} [field] Source field (optional for count).
 * @property {string} fn Aggregator name (sum, avg, count, min, max, ... or a registered one).
 * @property {string} [header] Header text; defaults to "fn(field)".
 * @property {string|Record<string, unknown>} [format] Cell format for the generated columns.
 * @property {string} [expr] Expression evaluated per row instead of reading `field`.
 */

/**
 * @typedef {Object} PivotSpec
 * @property {(string|GroupBySpec)[]|string|GroupBySpec} rows Row dimension(s).
 * @property {(string|GroupBySpec)[]|string|GroupBySpec} [columns] Column dimension(s).
 * @property {PivotValue[]} values Measures.
 * @property {boolean} [rowTotals] Add a total column per measure (default true when columns exist).
 * @property {"asc"|"desc"} [columnSort] Order of the generated column keys. Default "asc".
 * @property {number} [maxColumns] Safety cap on distinct column keys (default 100).
 * @property {string} [totalsHeader] Header for the row-total columns. Default "Toplam".
 * @property {string} [separator] Joins column key parts and measure headers. Default " · ".
 */

/**
 * @typedef {Object} PivotColumn
 * @property {string} key Output row key (`r0`, `v3_1`, `t_0`).
 * @property {string} header
 * @property {"dimension"|"value"|"total"} role
 * @property {string} [field] Source field for dimensions.
 * @property {number} [measure] Index into `spec.values`.
 * @property {string[]} [path] Column key parts (value columns).
 * @property {string|Record<string, unknown>} [format]
 * @property {string} [fn]
 */

/**
 * @typedef {Object} PivotResult
 * @property {PivotColumn[]} columns
 * @property {Record<string, unknown>[]} rows One output row per row-dimension leaf.
 * @property {{ key: string, parts: string[] }[]} columnKeys Distinct column keys in display order.
 * @property {Record<string, unknown>} totals Grand totals keyed like the output rows.
 * @property {boolean} truncated True when `maxColumns` cut column keys.
 */

const SEP = "\u0001";

/**
 * @param {(string|GroupBySpec)[]|string|GroupBySpec|undefined} dims
 * @returns {GroupBySpec[]}
 */
function dimList(dims) {
  if (dims === undefined || dims === null) return [];
  const list = Array.isArray(dims) ? dims : [dims];
  return list.map((d) => typeof d === "string" ? { field: d } : d);
}

/**
 * @param {PivotValue} v
 * @param {number} i
 * @returns {AggregateSpec}
 */
function aggSpec(v, i) {
  return { fn: v.fn, field: v.field, expr: v.expr, as: `m${i}` };
}

/** @param {PivotValue} v */
function measureHeader(v) {
  return v.header ?? (v.field ? `${v.fn}(${v.field})` : v.fn);
}

/**
 * @param {Record<string, unknown>[]} rows
 * @param {PivotSpec} spec
 * @param {{ evaluate?: (expr: string, row: Record<string, unknown>) => unknown, locale?: string }} [opts]
 * @returns {PivotResult}
 */
export function pivot(rows, spec, opts = {}) {
  const rowDims = dimList(spec.rows);
  const colDims = dimList(spec.columns);
  const values = Array.isArray(spec.values) ? spec.values : [];
  if (!rowDims.length) throw new TypeError("pivot: at least one row dimension is required");
  if (!values.length) throw new TypeError("pivot: at least one value is required");
  const aggs = values.map(aggSpec);
  const sep = spec.separator ?? " · ";
  const maxColumns = spec.maxColumns ?? 100;
  const wantRowTotals = spec.rowTotals ?? colDims.length > 0;

  // One grouping pass: row levels first, then column levels. Leaf aggregates are the cells; the
  // node at the last row level already holds the row totals.
  const tree = group(rows, [...rowDims, ...colDims], aggs, opts);

  /** @type {Map<string, string[]>} */
  const keyParts = new Map();
  /** @type {Record<string, unknown>[]} */
  const out = [];
  const rowLevels = rowDims.length;

  /**
   * @param {import("./group.js").GroupNode} node
   * @param {string[]} labels
   */
  function walkRows(node, labels) {
    const nextLabels = [...labels, node.keyText];
    if (node.level < rowLevels - 1) {
      for (const child of node.groups ?? []) walkRows(child, nextLabels);
      return;
    }
    /** @type {Record<string, unknown>} */
    const row = {};
    rowDims.forEach((_, i) => row[`r${i}`] = nextLabels[i]);
    row.__count = node.rows.length;
    if (colDims.length) {
      walkCols(node, [], row);
    } else {
      values.forEach((_, m) => row[`v0_${m}`] = node.aggregates[`m${m}`]);
    }
    if (wantRowTotals && colDims.length) {
      values.forEach((_, m) => row[`t_${m}`] = node.aggregates[`m${m}`]);
    }
    out.push(row);
  }

  /**
   * @param {import("./group.js").GroupNode} node
   * @param {string[]} parts
   * @param {Record<string, unknown>} row
   */
  function walkCols(node, parts, row) {
    for (const child of node.groups ?? []) {
      const nextParts = [...parts, child.keyText];
      if (child.level < rowLevels + colDims.length - 1) {
        walkCols(child, nextParts, row);
        continue;
      }
      const key = nextParts.join(SEP);
      if (!keyParts.has(key)) keyParts.set(key, nextParts);
      const idx = keyIndex(key);
      values.forEach((_, m) => row[`v${idx}_${m}`] = child.aggregates[`m${m}`]);
    }
  }

  /** @type {Map<string, number>} */
  const keyIdx = new Map();
  /** @param {string} key */
  function keyIndex(key) {
    let i = keyIdx.get(key);
    if (i === undefined) {
      i = keyIdx.size;
      keyIdx.set(key, i);
    }
    return i;
  }

  for (const node of tree) walkRows(node, []);

  // Column keys in a stable global order (group() sorts within a parent only).
  const dir = spec.columnSort === "desc" ? -1 : 1;
  const collator = new Intl.Collator(opts.locale ?? "tr-TR", { numeric: true });
  let keys = [...keyParts.entries()].map(([key, parts]) => ({ key, parts }));
  keys.sort((a, b) => {
    for (let i = 0; i < a.parts.length; i++) {
      const c = collator.compare(a.parts[i], b.parts[i]);
      if (c) return c * dir;
    }
    return 0;
  });
  const truncated = keys.length > maxColumns;
  if (truncated) keys = keys.slice(0, maxColumns);

  // Renumber value keys in display order so consumers can rely on v0.. being left-to-right.
  /** @type {Map<number, number>} */
  const remap = new Map();
  keys.forEach((k, display) => remap.set(/** @type {number} */ (keyIdx.get(k.key)), display));
  const rowsOut = out.map((row) => {
    /** @type {Record<string, unknown>} */
    const r = {};
    for (const [k, v] of Object.entries(row)) {
      const m = /^v(\d+)_(\d+)$/.exec(k);
      if (!m) {
        r[k] = v;
        continue;
      }
      const display = colDims.length ? remap.get(Number(m[1])) : 0;
      if (display !== undefined) r[`v${display}_${m[2]}`] = v;
    }
    return r;
  });

  // Grand totals: per column key over the rows of that key, plus overall.
  /** @type {Record<string, unknown>} */
  const totals = { r0: "" };
  if (colDims.length) {
    const colTree = group(rows, colDims, aggs, opts);
    /** @param {import("./group.js").GroupNode} node @param {string[]} parts */
    const walk = (node, parts) => {
      const next = [...parts, node.keyText];
      if (node.level < colDims.length - 1) {
        for (const c of node.groups ?? []) walk(c, next);
        return;
      }
      const display = keys.findIndex((k) => k.key === next.join(SEP));
      if (display < 0) return;
      values.forEach((_, m) => totals[`v${display}_${m}`] = node.aggregates[`m${m}`]);
    };
    for (const node of colTree) walk(node, []);
  }
  const overall = aggregate(rows, aggs, opts);
  values.forEach((_, m) => {
    if (colDims.length) {
      if (wantRowTotals) totals[`t_${m}`] = overall[`m${m}`];
    } else totals[`v0_${m}`] = overall[`m${m}`];
  });
  totals.__count = rows.length;

  /** @type {PivotColumn[]} */
  const columns = rowDims.map((d, i) => ({
    key: `r${i}`,
    header: d.label ?? d.field,
    role: "dimension",
    field: d.field,
  }));
  const single = values.length === 1;
  if (colDims.length) {
    keys.forEach((k, display) => {
      values.forEach((v, m) => {
        columns.push({
          key: `v${display}_${m}`,
          header: single ? k.parts.join(sep) : `${k.parts.join(sep)}${sep}${measureHeader(v)}`,
          role: "value",
          measure: m,
          path: k.parts,
          format: v.format,
          fn: v.fn,
        });
      });
    });
    if (wantRowTotals) {
      values.forEach((v, m) => {
        // Direct callers without a locale keep the Turkish default; components pass ctx.locale.
        const label = spec.totalsHeader ??
          translate(CORE_MESSAGES, opts.locale ?? "tr-TR", "total");
        columns.push({
          key: `t_${m}`,
          header: single ? label : `${label}${sep}${measureHeader(v)}`,
          role: "total",
          measure: m,
          format: v.format,
          fn: v.fn,
        });
      });
    }
  } else {
    values.forEach((v, m) => {
      columns.push({
        key: `v0_${m}`,
        header: measureHeader(v),
        role: "value",
        measure: m,
        format: v.format,
        fn: v.fn,
      });
    });
  }
  return { columns, rows: rowsOut, columnKeys: keys, totals, truncated };
}
