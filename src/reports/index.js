// Report engine entry: the "report" container plus export builders and templates.

import { ReportComponent } from "./component.js";
import { schema } from "./schema.js";

export { ReportComponent } from "./component.js";
export { buildHtml } from "./html.js";
export {
  collectTables,
  describeFilters,
  distributeWidths,
  headerModel,
  pageGeometry,
  periodText,
  runningText,
  tableToCsv,
} from "./model.js";
export { buildPdfDefinition, renderPdf } from "./pdf.js";
export { PAGE_SIZES, schema } from "./schema.js";
export * from "./templates.js";
export { buildWorkbookModel, columnLetter, numberFormat, renderXlsx } from "./xlsx.js";

/** @type {import("../core/registry.js").ComponentDefinition} */
export default {
  schema,
  create: (ctx, spec) => new ReportComponent(ctx, spec),
  container: true,
  description: "Printable report: header band, sections, running footer; PDF/Excel/HTML export.",
};
