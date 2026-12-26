// "pivot" component: a DataGrid whose rows and columns are produced by the core pivot()
// operation. Everything the grid already does (virtual scrolling, sort, search, column menu,
// CSV export, report export model) works on the pivoted matrix unchanged; the raw rows are
// pivoted again whenever data or spec change.

import { runPipeline } from "../core/data/pipeline.js";
import { pivot } from "../core/data/pivot.js";
import { DataGridComponent } from "./component.js";

/** Aggregators whose column-wise re-aggregation over pivot rows equals the true grand total. */
const ADDITIVE = new Set(["sum", "count", "min", "max"]);
/** Keys that drive the pre-pivot pipeline and must not reach the grid's own pipeline. */
const PRE_PIVOT_KEYS = ["computed", "filters", "search", "sort", "groupBy", "aggregates", "page"];

export class PivotComponent extends DataGridComponent {
  /**
   * @param {import("../core/context.js").RenderContext} ctx
   * @param {Record<string, unknown>} spec
   */
  constructor(ctx, spec) {
    super(ctx, PivotComponent.gridSpec(spec, null));
    /** The user's spec; `this.spec` is the derived grid spec. */
    this.pivotSpec = spec;
    /** @type {import("../core/data/pivot.js").PivotResult|null} */
    this.pivotResult = null;
    /** @type {Record<string, unknown>[]} */
    this.sourceRows = [];
  }

  /**
   * Builds the grid spec for a pivot result: generated columns, totals row from additive
   * measures, and no pipeline keys (those were applied before pivoting).
   * @param {Record<string, any>} spec
   * @param {import("../core/data/pivot.js").PivotResult|null} result
   * @returns {Record<string, unknown>}
   */
  static gridSpec(spec, result) {
    /** @type {Record<string, any>} */
    const out = { ...spec, type: "table", autoColumns: false, subtotals: false };
    for (const k of PRE_PIVOT_KEYS) delete out[k];
    delete out.rows;
    delete out.values;
    out.columns = (result?.columns ?? []).map((c) => {
      if (c.role === "dimension") {
        return {
          field: c.key,
          header: c.header,
          pinned: spec.pinRows === false ? undefined : "left",
        };
      }
      const additive = ADDITIVE.has(String(c.fn));
      return {
        field: c.key,
        header: c.header,
        type: c.fn === "count" ? "integer" : "number",
        format: c.format ?? (c.fn === "count" ? "integer" : spec.format ?? "number"),
        align: "right",
        aggregate: spec.columnTotals === false ? false : additive ? String(c.fn) : false,
        blankZero: spec.blankZero ?? false,
        ...(c.role === "total" ? { class: "cc-pivot-total" } : {}),
      };
    });
    out.showTotals = spec.columnTotals !== false;
    out.totalsLabel = spec.totalsLabel ?? "Genel toplam";
    return out;
  }

  /**
   * Pivot-level pipeline (computed fields, filters) runs on the raw rows; the grid then only
   * sorts/searches/pages the matrix.
   * @param {Record<string, unknown>[]} rows
   */
  applyData(rows) {
    // The grid re-applies its current rows on mount; those are already the pivoted matrix.
    if (this.pivotResult && rows === this.pivotResult.rows) {
      super.applyData(rows);
      return;
    }
    this.sourceRows = rows;
    const spec = /** @type {Record<string, any>} */ (this.pivotSpec);
    /** @type {Record<string, unknown>} */
    const pre = {};
    for (const k of ["computed", "filters", "search"]) if (spec[k] !== undefined) pre[k] = spec[k];
    try {
      const prepared = Object.keys(pre).length
        ? runPipeline(rows, pre, { scope: this.ctx.scope, locale: this.locale }).rows
        : rows;
      this.pivotResult = pivot(prepared, {
        rows: spec.rows,
        columns: spec.columns,
        values: spec.values,
        rowTotals: spec.rowTotals,
        columnSort: spec.columnSort,
        maxColumns: spec.maxColumns,
        totalsHeader: spec.totalsHeader,
        separator: spec.separator,
      }, { locale: this.locale });
    } catch (err) {
      this.renderError(err);
      this.ctx.reportError(err, spec.id ? `#${spec.id}` : undefined);
      return;
    }
    this.spec = PivotComponent.gridSpec(spec, this.pivotResult);
    super.applyData(this.pivotResult.rows);
  }

  /**
   * @param {Record<string, unknown>} spec
   * @param {Record<string, unknown>[]} [rows]
   */
  update(spec, rows) {
    this.pivotSpec = spec;
    super.update(PivotComponent.gridSpec(spec, this.pivotResult), rows ?? this.sourceRows);
  }
}
