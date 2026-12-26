// Component and data source registries. Components may be registered eagerly (definition
// object) or lazily (async loader returning the definition), which is how heavy engines such as
// charts or maps are code-split without a bundler.

import { CodlookChartError, ErrorCodes } from "./errors.js";

/** @typedef {import("./schema.js").Schema} Schema */
/** @typedef {import("./context.js").RenderContext} RenderContext */

/**
 * Export models describe what a component shows without any DOM, so reports can be rendered to
 * PDF, Excel or standalone HTML from the same data the screen used.
 * @typedef {{ text: string, value?: unknown, align?: "left"|"center"|"right", classes?: string[] }} ExportCell
 * @typedef {{ key: string, header: string, type?: string, align?: "left"|"center"|"right", width?: number, format?: unknown }} ExportColumn
 * @typedef {{ kind: "row"|"group"|"subtotal"|"total", level: number, cells: ExportCell[], label?: string }} ExportRow
 * @typedef {{ kind: "table", title?: string, subtitle?: string, columns: ExportColumn[], rows: ExportRow[] }} TableModel
 * @typedef {{ kind: "image", title?: string, dataUrl: string, width: number, height: number }} ImageModel
 * @typedef {{ kind: "stat", title?: string, label?: string, text: string, value?: unknown, delta?: string }} StatModel
 * @typedef {{ kind: "text", text: string, as?: string, align?: string }} TextModel
 * @typedef {{ kind: "html", html: string }} HtmlModel
 * @typedef {{ kind: "group", layout: "row"|"column", title?: string, items: ExportModel[], pageBreak?: "before"|"after" }} GroupModel
 * @typedef {TableModel|ImageModel|StatModel|TextModel|HtmlModel|GroupModel} ExportModel
 */

/**
 * @typedef {Object} ComponentInstance
 * @property {(el: HTMLElement) => void|Promise<void>} mount
 * @property {(spec: Record<string, unknown>, rows?: Record<string, unknown>[]) => void|Promise<void>} update
 * @property {(rows: Record<string, unknown>[], meta?: DataMeta) => void|Promise<void>} [setData]
 * @property {() => void} [resize]
 * @property {(format: string, opts?: Record<string, unknown>) => Promise<Blob|string|Record<string, unknown>[]>} [export]
 * @property {() => Promise<ExportModel|null>|ExportModel|null} [exportModel] Data-only description of the rendered output, used by the report engine for PDF/Excel/HTML.
 * @property {() => void} destroy
 */

/**
 * @typedef {Object} ComponentDefinition
 * @property {Schema} schema JSON schema for the component spec (validated after base schema).
 * @property {(ctx: RenderContext, spec: Record<string, unknown>) => ComponentInstance} create
 * @property {boolean} [container] True when the component renders child `components`.
 * @property {boolean} [needsData] Whether the renderer should resolve a data source first. Default true.
 * @property {string} [description]
 */

/** @typedef {() => Promise<ComponentDefinition|{ default: ComponentDefinition }>} ComponentLoader */

/** @type {Map<string, ComponentDefinition>} */
const components = new Map();
/** @type {Map<string, ComponentLoader>} */
const loaders = new Map();
/** @type {Map<string, Promise<ComponentDefinition>>} */
const pending = new Map();

/**
 * @param {string} type
 * @param {ComponentDefinition} definition
 */
export function registerComponent(type, definition) {
  if (typeof definition.create !== "function") {
    throw new TypeError(`Component "${type}" must provide create()`);
  }
  components.set(type, definition);
  loaders.delete(type);
}

/**
 * Registers a lazy loader for a component type.
 * @param {string} type
 * @param {ComponentLoader} loader
 */
export function registerLazyComponent(type, loader) {
  if (!components.has(type)) loaders.set(type, loader);
}

/** @param {string} type */
export function hasComponent(type) {
  return components.has(type) || loaders.has(type);
}

/** @returns {string[]} */
export function listComponents() {
  return [...new Set([...components.keys(), ...loaders.keys()])].sort();
}

/**
 * Returns a registered component definition synchronously, or undefined when it is lazy and
 * not yet loaded.
 * @param {string} type
 */
export function peekComponent(type) {
  return components.get(type);
}

/**
 * Resolves a component definition, loading it when lazy.
 * @param {string} type
 * @returns {Promise<ComponentDefinition>}
 */
export async function resolveComponent(type) {
  const existing = components.get(type);
  if (existing) return existing;
  const loader = loaders.get(type);
  if (!loader) {
    throw new CodlookChartError(ErrorCodes.UNKNOWN_COMPONENT, `Unknown component type "${type}"`);
  }
  let promise = pending.get(type);
  if (!promise) {
    promise = loader().then((mod) => {
      const def = "create" in mod ? mod : mod.default;
      registerComponent(type, def);
      pending.delete(type);
      return def;
    }, (err) => {
      pending.delete(type);
      throw new CodlookChartError(
        ErrorCodes.UNKNOWN_COMPONENT,
        `Failed to load component "${type}"`,
        {
          cause: err,
        },
      );
    });
    pending.set(type, promise);
  }
  return await promise;
}

/* ---------------------------------- data sources --------------------------------- */

/**
 * @typedef {Object} DataRequest
 * @property {Record<string, unknown>} spec The datasource spec from the JSON definition.
 * @property {Record<string, unknown>} scope Interpolation scope (filters, params).
 * @property {AbortSignal} [signal]
 * @property {RenderContext} [ctx]
 */

/** @typedef {{ rows: Record<string, unknown>[], total?: number, cursor?: string|null, raw?: unknown, page?: number, pageSize?: number, pageCount?: number, hasMore?: boolean }} DataResult */
/** @typedef {{ total?: number, cursor?: string|null, page?: number, pageSize?: number, pageCount?: number, hasMore?: boolean, live?: boolean }} DataMeta */

/**
 * @typedef {Object} DataSourceAdapter
 * @property {(request: DataRequest) => Promise<DataResult>} fetch
 * @property {Schema} [schema]
 * @property {(request: DataRequest, onData: (result: DataResult) => void, onError: (err: unknown) => void) => () => void} [subscribe] For live sources.
 */

/** @type {Map<string, DataSourceAdapter>} */
const dataSources = new Map();
/** @type {Map<string, () => Promise<DataSourceAdapter|{ default: DataSourceAdapter }>>} */
const dataSourceLoaders = new Map();

/**
 * @param {string} type
 * @param {DataSourceAdapter} adapter
 */
export function registerDataSource(type, adapter) {
  dataSources.set(type, adapter);
  dataSourceLoaders.delete(type);
}

/**
 * @param {string} type
 * @param {() => Promise<DataSourceAdapter|{ default: DataSourceAdapter }>} loader
 */
export function registerLazyDataSource(type, loader) {
  if (!dataSources.has(type)) dataSourceLoaders.set(type, loader);
}

/** @param {string} type */
export function hasDataSource(type) {
  return dataSources.has(type) || dataSourceLoaders.has(type);
}

/**
 * @param {string} type
 * @returns {Promise<DataSourceAdapter>}
 */
export async function resolveDataSource(type) {
  const existing = dataSources.get(type);
  if (existing) return existing;
  const loader = dataSourceLoaders.get(type);
  if (!loader) {
    throw new CodlookChartError(ErrorCodes.UNKNOWN_DATASOURCE, `Unknown datasource type "${type}"`);
  }
  const mod = await loader();
  const adapter = "fetch" in mod ? mod : mod.default;
  registerDataSource(type, adapter);
  return adapter;
}

/** Built-in static data source: rows come from the spec itself. */
registerDataSource("static", {
  schema: {
    type: "object",
    properties: {
      type: { const: "static" },
      data: { type: "array", items: { type: "object" } },
    },
  },
  fetch({ spec }) {
    const data = Array.isArray(spec.data)
      ? /** @type {Record<string, unknown>[]} */ (spec.data)
      : [];
    return Promise.resolve({ rows: data, total: data.length });
  },
});
