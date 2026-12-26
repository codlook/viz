// Report engine entry: the "report" and "subreport" components plus the pure model, band,
// parameter, HTML, PDF and Excel builders (all unit-testable under Deno).

import { ReportComponent } from "./component.js";
import { SubreportComponent } from "./subreport.js";
import { schema, subreportSchema } from "./schema.js";

export { borderCss, ReportComponent, safeColor } from "./component.js";
export { loadReportSpec, SubreportComponent } from "./subreport.js";
export { buildHtml, renderPagesHtml } from "./html.js";
export {
  collectTables,
  describeFilters,
  distributeWidths,
  headerModel,
  mmToPt,
  pageGeometry,
  periodText,
  runningText,
  tableToCsv,
} from "./model.js";
export {
  BAND_NAMES,
  bandSequence,
  bandsToTable,
  describeBands,
  ITEM_KINDS,
  itemStyle,
  itemText,
  itemValue,
  layoutBands,
  normalizeBand,
  normalizeBands,
  paginate,
  resolvePages,
  runningTotals,
} from "./bands.js";
export {
  coerceParam,
  initialParams,
  missingRequired,
  normalizeParameters,
  parameterOptions,
  parametersSummary,
} from "./parameters.js";
export { buildPdfDefinition, itemToPdfNodes, pagesToPdfNodes, renderPdf } from "./pdf.js";
export {
  bandItemSchema,
  bandSchema,
  bandsSchema,
  PAGE_SIZES,
  parameterSchema,
  schema,
  subreportSchema,
} from "./schema.js";
export * from "./templates.js";
export { buildWorkbookModel, columnLetter, numberFormat, renderXlsx } from "./xlsx.js";

/** @type {import("../core/registry.js").ComponentDefinition} */
export const subreportDefinition = {
  schema: subreportSchema,
  container: true,
  create: (ctx, spec) => new SubreportComponent(ctx, spec),
  description: "Embeds another report with mapped parameters; exports with the parent.",
};

/** @type {import("../core/registry.js").ComponentDefinition} */
const definition = {
  schema,
  container: true,
  create: (ctx, spec) => new ReportComponent(ctx, spec),
  description:
    "Printable report: header band, sections or banded layout, parameters, running footer; exports PDF/XLSX/DOCX/HTML/CSV.",
};

export default definition;
