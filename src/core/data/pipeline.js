// The shared data pipeline: compute -> filter -> search -> sort -> group/aggregate -> page.
// Every stage is a pure function; the input array is never mutated.

import { aggregate } from "./aggregate.js";
import { compute, rowScope } from "./compute.js";
import { filter, search } from "./filter.js";
import { group } from "./group.js";
import { page } from "./page.js";
import { sort } from "./sort.js";
import { evalExpression } from "../expression/evaluator.js";

/** @typedef {import("./filter.js").FilterSpec} FilterSpec */
/** @typedef {import("./sort.js").SortSpec} SortSpec */
/** @typedef {import("./group.js").GroupBySpec} GroupBySpec */
/** @typedef {import("./group.js").GroupNode} GroupNode */
/** @typedef {import("./aggregate.js").AggregateSpec} AggregateSpec */
/** @typedef {import("./compute.js").ComputedField} ComputedField */
/** @typedef {import("./page.js").PageSpec} PageSpec */

/**
 * @typedef {Object} PipelineSpec
 * @property {ComputedField[]} [computed]
 * @property {FilterSpec|FilterSpec[]} [filters]
 * @property {{ query: string, fields?: string[] }} [search]
 * @property {SortSpec|SortSpec[]|string} [sort]
 * @property {(GroupBySpec|string)[]|GroupBySpec|string} [groupBy]
 * @property {AggregateSpec[]} [aggregates]
 * @property {boolean} [totals] Compute grand totals from `aggregates`. Default true when aggregates given.
 * @property {PageSpec} [page]
 */

/**
 * @typedef {Object} PipelineResult
 * @property {Record<string, unknown>[]} rows Rows after compute/filter/sort (and paging when requested).
 * @property {Record<string, unknown>[]} allRows Rows before paging.
 * @property {GroupNode[]} [groups]
 * @property {Record<string, unknown>} [totals]
 * @property {{ page: number, pageSize: number, total: number, pageCount: number }} [paging]
 */

/**
 * Runs the full pipeline.
 * @param {Record<string, unknown>[]} rows
 * @param {PipelineSpec} spec
 * @param {{ scope?: Record<string, unknown>, locale?: string }} [opts]
 * @returns {PipelineResult}
 */
export function runPipeline(rows, spec, opts = {}) {
  const scope = opts.scope ?? {};
  /** @param {string} expr @param {Record<string, unknown>} row */
  const evaluate = (expr, row) => evalExpression(expr, rowScope(row, scope));

  let out = compute(rows, spec.computed, scope);
  out = filter(out, spec.filters, scope);
  if (spec.search?.query) out = search(out, spec.search.query, spec.search.fields);
  out = sort(out, spec.sort, { locale: opts.locale });

  /** @type {PipelineResult} */
  const result = { rows: out, allRows: out };

  const aggregates = spec.aggregates ?? [];
  if (spec.groupBy && (Array.isArray(spec.groupBy) ? spec.groupBy.length : true)) {
    result.groups = group(out, spec.groupBy, aggregates, { evaluate, locale: opts.locale });
  }
  if (aggregates.length && spec.totals !== false) {
    result.totals = aggregate(out, aggregates, { evaluate });
  }
  if (spec.page) {
    const p = page(out, spec.page);
    result.rows = p.rows;
    result.paging = { page: p.page, pageSize: p.pageSize, total: p.total, pageCount: p.pageCount };
  }
  return result;
}
