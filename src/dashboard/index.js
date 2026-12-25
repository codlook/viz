// Dashboard engine: public entry. Registers nothing itself; src/index.js wires it as the
// lazy "dashboard" component.
export * from "./layout.js";
export * from "./filters.js";
export { DashboardComponent } from "./component.js";
export { FILTER_TYPES, filterSchema, pageSchema, schema, widgetSchema } from "./schema.js";

import { DashboardComponent } from "./component.js";
import { schema } from "./schema.js";

/** @type {import("../core/registry.js").ComponentDefinition} */
export default {
  schema,
  container: true,
  create: (ctx, spec) => new DashboardComponent(ctx, spec),
  description:
    "Responsive widget grid with global filters, cross filtering, pages, drag/resize editing and layout persistence.",
};
