// DataGrid engine entry: the "table" and "pivot" components plus their pure helpers.

import { DataGridComponent } from "./component.js";
import { PivotComponent } from "./pivot.js";
import { pivotSchema, schema } from "./schema.js";

export { DataGridComponent, setPath } from "./component.js";
export {
  applyStyleRules,
  cellValue,
  columnFilter,
  defaultFormat,
  formatCell,
  humanize,
  inferType,
  normalizeColumns,
  parseEdit,
} from "./columns.js";
export {
  effectiveSpec,
  flattenDisplay,
  footerValue,
  formatFooter,
  initialState,
  normalizeSort,
  parsePasteText,
  toCsv,
  toggleSort,
  toTsv,
} from "./model.js";
export { buildOffsets, computeWindow, indexAt } from "./virtual.js";
export { COLUMN_TYPES, columnSchema, pivotSchema, schema } from "./schema.js";
export { PivotComponent } from "./pivot.js";

/** @type {import("../core/registry.js").ComponentDefinition} */
export const pivotDefinition = {
  schema: pivotSchema,
  create: (ctx, spec) => new PivotComponent(ctx, spec),
  description: "Pivot table: row × column dimensions with aggregated measures, on the DataGrid.",
};

/** @type {import("../core/registry.js").ComponentDefinition} */
export default {
  schema,
  create: (ctx, spec) => new DataGridComponent(ctx, spec),
  description: "Virtualized data grid with sorting, filtering, grouping, editing and export.",
};
