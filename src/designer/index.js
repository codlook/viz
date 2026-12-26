// Designer module entry: visual editor whose output is a Codlook Chart spec.

import { schema } from "./schema.js";
import { DesignerComponent } from "./component.js";

export { schema } from "./schema.js";
export { DesignerComponent, ensureIds } from "./component.js";
export * from "./model.js";
export { History } from "./history.js";
export * from "./forms.js";
export * from "./library.js";
export { coerceRows, inferFields, pickDefaults, rowsFromText } from "./data.js";

/** @type {import("../core/registry.js").ComponentDefinition} */
const definition = {
  schema,
  needsData: false,
  create: (ctx, spec) => new DesignerComponent(ctx, spec),
  description: "Visual designer: drag & drop components, property panel, JSON editor, preview.",
};

export default definition;
