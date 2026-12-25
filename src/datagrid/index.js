// DataGrid engine entry: the "table" component plus its pure helpers.

import { DataGridComponent } from "./component.js";
import { schema } from "./schema.js";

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
export { COLUMN_TYPES, columnSchema, schema } from "./schema.js";

/** @type {import("../core/registry.js").ComponentDefinition} */
export default {
  schema,
  create: (ctx, spec) => new DataGridComponent(ctx, spec),
  description: "Virtualized data grid with sorting, filtering, grouping, editing and export.",
};
