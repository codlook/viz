// Umbrella entry: exports the Core API and registers every engine as a lazy component so
// heavy dependencies load only when a spec uses them.

export * from "./core/index.js";
import { registerLazyComponent, registerLazyDataSource } from "./core/registry.js";

registerLazyComponent("chart", () => import("./charts/index.js"));
registerLazyComponent("table", () => import("./datagrid/index.js"));
registerLazyComponent("pivot", () => import("./datagrid/index.js").then((m) => m.pivotDefinition));
registerLazyComponent("map", () => import("./maps/index.js"));
registerLazyComponent("report", () => import("./reports/index.js"));
registerLazyComponent("dashboard", () => import("./dashboard/index.js"));
registerLazyComponent("designer", () => import("./designer/index.js"));

registerLazyDataSource("rest", () => import("./datasource/rest.js"));
registerLazyDataSource("graphql", () => import("./datasource/graphql.js"));
registerLazyDataSource("websocket", () => import("./datasource/websocket.js"));
