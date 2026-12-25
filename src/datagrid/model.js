// Grid view model: merges user interaction state into the pipeline spec, flattens groups into
// display rows and builds export text. Pure functions, tested under Deno.

import { aggregateKey } from "../core/data/aggregate.js";
import { columnFilter, formatCell } from "./columns.js";
import { formatValue } from "../core/format.js";

/** @typedef {import("./columns.js").Column} Column */
/** @typedef {import("../core/data/pipeline.js").PipelineResult} PipelineResult */
/** @typedef {import("../core/data/group.js").GroupNode} GroupNode */
/** @typedef {import("../core/data/sort.js").SortSpec} SortSpec */

/**
 * Interaction state owned by the grid instance.
 * @typedef {Object} GridState
 * @property {SortSpec[]} sort
 * @property {Record<string, string>} columnFilters Keyed by column key.
 * @property {string} search
 * @property {number} page 1-based.
 * @property {number} pageSize 0 = no paging.
 * @property {Set<string>} collapsed Collapsed group paths.
 * @property {Set<Record<string, unknown>>} expanded Rows with an open detail panel.
 * @property {Set<Record<string, unknown>>} selected
 * @property {Record<string, number>} widths Column key -> px.
 * @property {Set<string>} hidden Column keys hidden by the user.
 * @property {boolean} allCollapsed
 */

/**
 * @param {Record<string, any>} spec
 * @returns {GridState}
 */
export function initialState(spec) {
  const pg = spec.pagination;
  const pageSize = typeof spec.pageSize === "number"
    ? spec.pageSize
    : pg && typeof pg === "object" && typeof pg.pageSize === "number"
    ? pg.pageSize
    : pg === true
    ? 50
    : spec.page?.pageSize ?? 0;
  const sort = spec.sort ? normalizeSort(spec.sort) : [];
  return {
    sort,
    columnFilters: {},
    search: "",
    page: spec.page?.page ?? 1,
    pageSize,
    collapsed: new Set(),
    expanded: new Set(),
    selected: new Set(),
    widths: {},
    hidden: new Set(),
    allCollapsed: spec.groupsCollapsed === true,
  };
}

/**
 * @param {unknown} sort
 * @returns {SortSpec[]}
 */
export function normalizeSort(sort) {
  if (!sort) return [];
  const list = Array.isArray(sort) ? sort : [sort];
  return list.map((s) => {
    if (typeof s === "string") {
      return s.startsWith("-") ? { field: s.slice(1), dir: "desc" } : { field: s, dir: "asc" };
    }
    return { dir: "asc", .../** @type {SortSpec} */ (s) };
  });
}

/**
 * Cycles the sort for a column: none -> asc -> desc -> none. With `multi`, other columns keep
 * their sort; otherwise the column becomes the only sort.
 * @param {SortSpec[]} current
 * @param {string} field
 * @param {boolean} multi
 * @returns {SortSpec[]}
 */
export function toggleSort(current, field, multi) {
  const existing = current.find((s) => s.field === field);
  /** @type {SortSpec|null} */
  let next = null;
  if (!existing) next = { field, dir: "asc" };
  else if (existing.dir === "asc") next = { field, dir: "desc" };
  const others = multi ? current.filter((s) => s.field !== field) : [];
  if (!next) return others;
  if (multi && existing) {
    return current.map((s) => (s.field === field ? /** @type {SortSpec} */ (next) : s));
  }
  return [...others, next];
}

/**
 * Builds the pipeline spec for the current state. Aggregates are derived from columns with an
 * `aggregate` when the spec gives none.
 * @param {Record<string, any>} spec
 * @param {GridState} state
 * @param {Column[]} columns
 * @returns {Record<string, any>}
 */
export function effectiveSpec(spec, state, columns) {
  /** @type {Record<string, any>} */
  const out = { ...spec };
  delete out.page;
  if (state.sort.length) out.sort = state.sort;
  const filters = [];
  if (spec.filters) filters.push(spec.filters);
  for (const col of columns) {
    const text = state.columnFilters[col.key];
    if (!text) continue;
    const f = columnFilter(col, text);
    if (f) filters.push(f);
  }
  if (filters.length === 1) out.filters = filters[0];
  else if (filters.length > 1) out.filters = { and: filters };
  else delete out.filters;
  if (state.search) {
    const fields = columns.filter((c) => !c.hidden && c.searchable !== false && !c.expr).map((c) =>
      c.field
    );
    out.search = { query: state.search, fields };
  }
  if (!Array.isArray(spec.aggregates) || !spec.aggregates.length) {
    const derived = columns.filter((c) => c.aggregate && !c.expr).map((c) => ({
      field: c.field,
      fn: /** @type {string} */ (c.aggregate),
      as: c.field,
    }));
    if (derived.length) out.aggregates = derived;
  }
  const grouped = Boolean(
    spec.groupBy && (Array.isArray(spec.groupBy) ? spec.groupBy.length : true),
  );
  if (!grouped && state.pageSize > 0) out.page = { page: state.page, pageSize: state.pageSize };
  return out;
}

/**
 * One row of the rendered body.
 * @typedef {Object} DisplayRow
 * @property {"row"|"group"|"subtotal"|"detail"} kind
 * @property {number} level
 * @property {Record<string, unknown>} [row]
 * @property {GroupNode} [node]
 * @property {number} [rowIndex] Index within result.allRows for data rows.
 */

/**
 * Flattens the pipeline result into display rows honoring collapsed groups, subtotals,
 * expanded detail panels and client-side paging for grouped data.
 * @param {PipelineResult} result
 * @param {Record<string, any>} spec
 * @param {GridState} state
 * @returns {{ rows: DisplayRow[], paging: { page: number, pageSize: number, total: number, pageCount: number }|null }}
 */
export function flattenDisplay(result, spec, state) {
  /** @type {DisplayRow[]} */
  let out = [];
  const subtotals = spec.subtotals !== false;
  /** @type {Map<Record<string, unknown>, number>} */
  const indexOf = new Map();
  result.allRows.forEach((r, i) => indexOf.set(r, i));
  /** @param {GroupNode} node */
  const isCollapsed = (node) =>
    state.allCollapsed ? !state.collapsed.has(node.path) : state.collapsed.has(node.path);
  /** @param {Record<string, unknown>} row @param {number} level */
  const pushRow = (row, level) => {
    out.push({ kind: "row", level, row, rowIndex: indexOf.get(row) });
    if (state.expanded.has(row)) out.push({ kind: "detail", level, row });
  };
  let paging = result.paging ?? null;
  if (result.groups) {
    /** @param {GroupNode[]} nodes */
    const walk = (nodes) => {
      for (const node of nodes) {
        out.push({ kind: "group", level: node.level, node });
        if (isCollapsed(node)) continue;
        if (node.groups) walk(node.groups);
        else for (const row of node.rows) pushRow(row, node.level + 1);
        if (subtotals) out.push({ kind: "subtotal", level: node.level, node });
      }
    };
    walk(result.groups);
    if (state.pageSize > 0) {
      const total = out.length;
      const pageCount = Math.max(1, Math.ceil(total / state.pageSize));
      const page = Math.min(Math.max(1, state.page), pageCount);
      const start = (page - 1) * state.pageSize;
      out = out.slice(start, start + state.pageSize);
      paging = { page, pageSize: state.pageSize, total, pageCount };
    }
  } else {
    for (const row of result.rows) pushRow(row, 0);
  }
  return { rows: out, paging };
}

/**
 * Looks up the aggregate for a column in a totals/aggregates record.
 * @param {Column} col
 * @param {Record<string, unknown>|undefined} totals
 * @param {{ field?: string, fn: string, as?: string }[]} aggregates
 */
export function footerValue(col, totals, aggregates) {
  if (!totals) return undefined;
  if (col.field in totals) return totals[col.field];
  for (const a of aggregates) {
    if (a.field === col.field) {
      const key = aggregateKey(a);
      if (key in totals) return totals[key];
    }
  }
  return undefined;
}

/**
 * Formats a footer/subtotal cell.
 * @param {Column} col
 * @param {unknown} value
 * @param {string} [locale]
 */
export function formatFooter(col, value, locale) {
  if (value === undefined || value === null) return "";
  const fmt = col.aggregateFormat ??
    (col.aggregate === "count" || col.aggregate === "countDistinct" ? "integer" : col.format);
  return formatValue(value, fmt, { locale });
}

/**
 * Serializes rows as CSV (UTF-8 BOM added by the caller). Values use the column formatter so
 * the file matches what the user sees.
 * @param {Column[]} columns
 * @param {Record<string, unknown>[]} rows
 * @param {{ separator?: string, locale?: string, raw?: boolean, scope?: Record<string, unknown> }} [opts]
 */
export function toCsv(columns, rows, opts = {}) {
  const sep = opts.separator ?? ";";
  /** @param {unknown} v */
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /["\n\r]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => esc(c.header)).join(sep)];
  for (const row of rows) {
    lines.push(
      columns.map((c) => {
        const cell = formatCell(c, row, { locale: opts.locale, scope: opts.scope });
        return esc(opts.raw ? cell.value : cell.text);
      }).join(sep),
    );
  }
  return lines.join("\r\n");
}

/**
 * Tab-separated text for the clipboard.
 * @param {Column[]} columns
 * @param {Record<string, unknown>[]} rows
 * @param {{ locale?: string, header?: boolean, scope?: Record<string, unknown> }} [opts]
 */
export function toTsv(columns, rows, opts = {}) {
  const lines = [];
  if (opts.header) lines.push(columns.map((c) => c.header).join("\t"));
  for (const row of rows) {
    lines.push(
      columns.map((c) =>
        formatCell(c, row, { locale: opts.locale, scope: opts.scope }).text.replace(
          /[\t\r\n]+/g,
          " ",
        )
      ).join("\t"),
    );
  }
  return lines.join("\n");
}

/**
 * Parses clipboard text (TSV, or CSV with ; or ,) into a matrix of strings.
 * @param {string} text
 * @returns {string[][]}
 */
export function parsePasteText(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").filter((l, i, a) =>
    l.length || i < a.length - 1
  );
  const sep = lines.some((l) => l.includes("\t"))
    ? "\t"
    : lines.some((l) => l.includes(";"))
    ? ";"
    : ",";
  return lines.map((l) => splitDelimited(l, sep));
}

/**
 * Splits one delimited line honoring double-quoted fields ("a;b" stays one field, "" is a quote).
 * @param {string} line
 * @param {string} sep
 */
function splitDelimited(line, sep) {
  /** @type {string[]} */
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"' && cur === "") quoted = true;
    else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
