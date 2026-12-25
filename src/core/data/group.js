import { aggregate } from "./aggregate.js";
import { sort } from "./sort.js";
import { safeGet } from "../safe.js";

/** @typedef {import("./aggregate.js").AggregateSpec} AggregateSpec */

/**
 * @typedef {Object} GroupBySpec
 * @property {string} field
 * @property {"asc"|"desc"|"none"} [sort] Sort groups by key. Default "asc".
 * @property {string} [label] Display label for the group level.
 * @property {"year"|"quarter"|"month"|"week"|"day"} [dateUnit] Bucket dates by unit.
 */

/**
 * @typedef {Object} GroupNode
 * @property {string} field
 * @property {unknown} key
 * @property {string} keyText
 * @property {number} level
 * @property {Record<string, unknown>[]} rows All leaf rows under this node.
 * @property {GroupNode[]} [groups] Child groups (absent on leaf level).
 * @property {Record<string, unknown>} aggregates
 * @property {string} path Stable path like "field=value/field2=value2".
 */

/**
 * @param {unknown} v
 * @param {GroupBySpec} spec
 * @returns {{ key: unknown, text: string }}
 */
function bucket(v, spec) {
  if (spec.dateUnit && v !== null && v !== undefined) {
    const d = v instanceof Date ? v : new Date(String(v));
    if (!Number.isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      switch (spec.dateUnit) {
        case "year":
          return { key: `${y}`, text: `${y}` };
        case "quarter":
          return { key: `${y}-Q${Math.ceil(m / 3)}`, text: `${y} Q${Math.ceil(m / 3)}` };
        case "month":
          return {
            key: `${y}-${String(m).padStart(2, "0")}`,
            text: `${y}-${String(m).padStart(2, "0")}`,
          };
        case "week": {
          const tmp = new Date(Date.UTC(y, d.getMonth(), d.getDate()));
          const day = tmp.getUTCDay() || 7;
          tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
          const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
          const week = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
          return {
            key: `${tmp.getUTCFullYear()}-W${String(week).padStart(2, "0")}`,
            text: `${tmp.getUTCFullYear()} W${week}`,
          };
        }
        case "day":
          return {
            key: `${y}-${String(m).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
            text: `${String(d.getDate()).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`,
          };
      }
    }
  }
  const key = v === undefined ? null : v instanceof Date ? v.getTime() : v;
  return { key, text: v === null || v === undefined ? "" : String(v) };
}

/**
 * Groups rows into a tree. Single pass per level using Map; stable within groups.
 * @param {Record<string, unknown>[]} rows
 * @param {(GroupBySpec|string)[]|GroupBySpec|string} groupBy
 * @param {AggregateSpec[]} [aggregates]
 * @param {{ evaluate?: (expr: string, row: Record<string, unknown>) => unknown, locale?: string }} [opts]
 * @returns {GroupNode[]}
 */
export function group(rows, groupBy, aggregates = [], opts = {}) {
  const specs = (Array.isArray(groupBy) ? groupBy : [groupBy]).map((g) =>
    typeof g === "string" ? { field: g } : g
  );
  return build(rows, specs, 0, aggregates, opts, "");
}

/**
 * @param {Record<string, unknown>[]} rows
 * @param {GroupBySpec[]} specs
 * @param {number} level
 * @param {AggregateSpec[]} aggregates
 * @param {{ evaluate?: (expr: string, row: Record<string, unknown>) => unknown, locale?: string }} opts
 * @param {string} parentPath
 * @returns {GroupNode[]}
 */
function build(rows, specs, level, aggregates, opts, parentPath) {
  const spec = specs[level];
  /** @type {Map<unknown, { key: unknown, text: string, rows: Record<string, unknown>[] }>} */
  const map = new Map();
  for (const row of rows) {
    const b = bucket(safeGet(row, spec.field), spec);
    let entry = map.get(b.key);
    if (!entry) {
      entry = { key: b.key, text: b.text, rows: [] };
      map.set(b.key, entry);
    }
    entry.rows.push(row);
  }
  let entries = [...map.values()];
  if (spec.sort !== "none") {
    const sorted = sort(
      entries.map((e) => ({ k: e.key, e })),
      { field: "k", dir: spec.sort === "desc" ? "desc" : "asc" },
      { locale: opts.locale },
    );
    entries = sorted.map((
      s,
    ) => /** @type {{ key: unknown, text: string, rows: Record<string, unknown>[] }} */ (s.e));
  }
  return entries.map((e) => {
    const path = `${parentPath}${parentPath ? "/" : ""}${spec.field}=${e.text}`;
    /** @type {GroupNode} */
    const node = {
      field: spec.field,
      key: e.key,
      keyText: e.text,
      level,
      rows: e.rows,
      aggregates: aggregate(e.rows, aggregates, opts),
      path,
    };
    if (level + 1 < specs.length) {
      node.groups = build(e.rows, specs, level + 1, aggregates, opts, path);
    }
    return node;
  });
}

/**
 * Flattens a group tree into display rows: group header rows, leaf rows and optional
 * subtotal rows. Useful for grids and reports.
 * @param {GroupNode[]} groups
 * @param {{ subtotals?: boolean, leafRows?: boolean }} [opts]
 * @returns {Array<{ kind: "group"|"row"|"subtotal", level: number, node?: GroupNode, row?: Record<string, unknown> }>}
 */
export function flattenGroups(groups, opts = {}) {
  const { subtotals = true, leafRows = true } = opts;
  /** @type {Array<{ kind: "group"|"row"|"subtotal", level: number, node?: GroupNode, row?: Record<string, unknown> }>} */
  const out = [];
  /** @param {GroupNode[]} nodes */
  const walk = (nodes) => {
    for (const node of nodes) {
      out.push({ kind: "group", level: node.level, node });
      if (node.groups) walk(node.groups);
      else if (leafRows) {
        for (const row of node.rows) out.push({ kind: "row", level: node.level + 1, row });
      }
      if (subtotals) out.push({ kind: "subtotal", level: node.level, node });
    }
  };
  walk(groups);
  return out;
}
