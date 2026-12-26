// RenderContext: shared state for one render tree (events, theme, locale, filters, named data
// sources, auth provider). Child components receive the same context.

import { Emitter } from "./events.js";
import { joinShared, startShared } from "./shared.js";
import { CodlookVizError, ErrorCodes, toCodlookVizError } from "./errors.js";
import { interpolateDeep } from "./expression/evaluator.js";
import { DEFAULT_LOCALE } from "./format.js";
import { resolveDataSource } from "./registry.js";
import { isPlainObject } from "./safe.js";
import { validate } from "./schema.js";

/** @typedef {import("./theme.js").ThemeSpec} ThemeSpec */
/** @typedef {import("./registry.js").DataResult} DataResult */

/**
 * @typedef {Object} RenderOptions
 * @property {string|ThemeSpec} [theme]
 * @property {string} [locale]
 * @property {boolean} [strict] Rethrow component runtime errors instead of only rendering them. Default false.
 * @property {(err: CodlookVizError) => void} [onError]
 * @property {import("../datasource/http.js").AuthProvider} [auth] Credentials for rest/graphql sources: a function returning headers, a `{ type: "bearer"|"apiKey"|"basic"|"custom", ... }` object, or a map of named providers (tokens never live in the spec).
 * @property {typeof fetch} [fetch] Custom fetch implementation.
 * @property {typeof WebSocket} [webSocket] Custom WebSocket implementation (tests, custom transports).
 * @property {Record<string, unknown>} [params] Extra variables available to expressions as `params.*`.
 * @property {Record<string, unknown>} [filters] Initial filter state available as `filters.*`.
 * @property {Record<string, Record<string, unknown>[]>} [data] Named static data sets, referenced by `{ "ref": name }`.
 * @property {string} [baseUrl] Prefix for relative datasource URLs.
 * @property {Record<string, Blob|ArrayBuffer|Uint8Array|string>} [files] Files the host app hands to `file` datasources (`{ type: "file", name }`), e.g. a File from an `<input type="file">`.
 */

export class RenderContext {
  /**
   * @param {HTMLElement} root
   * @param {RenderOptions} options
   * @param {ThemeSpec} theme
   */
  constructor(root, options, theme) {
    this.root = root;
    this.options = options;
    this.theme = theme;
    this.locale = options.locale ?? DEFAULT_LOCALE;
    this.events = new Emitter();
    /** @type {Record<string, unknown>} */
    this.filters = { ...(options.filters ?? {}) };
    /** @type {Record<string, unknown>} */
    this.params = { ...(options.params ?? {}) };
    /** @type {Record<string, Blob|ArrayBuffer|Uint8Array|string>} Files for `file` datasources, by name. */
    this.files = { ...(options.files ?? {}) };
    /** @type {Map<string, Record<string, unknown>>} Named datasource specs declared on the root. */
    this.namedSources =
      new Map(); /** @type {Map<string, import("./shared.js").SharedWork<DataResult>>} */
    this.sourceCache = new Map();
    /** @type {Set<{ destroy(): void }>} */
    this.children = new Set();
    this.destroyed = false;
    for (const [name, rows] of Object.entries(options.data ?? {})) {
      this.namedSources.set(name, { type: "static", data: rows });
    }
  }

  /** Scope exposed to expressions. */
  get scope() {
    return {
      filters: this.filters,
      params: this.params,
      locale: this.locale,
      theme: this.theme.name,
    };
  }

  /**
   * Declares named data sources (from a root `datasources` map).
   * @param {Record<string, Record<string, unknown>>|undefined} sources
   */
  declareSources(sources) {
    if (!sources) return;
    for (const [name, spec] of Object.entries(sources)) this.namedSources.set(name, spec);
  }

  /**
   * Updates filter state, invalidates cached data and notifies listeners.
   * @param {Record<string, unknown>} patch
   */
  setFilters(patch) {
    Object.assign(this.filters, patch);
    this.sourceCache.clear();
    this.events.emit("filters", { ...this.filters });
  }

  /**
   * Updates global parameters (`params.*` in expressions and datasource templates) and notifies
   * mounted components, which refetch or re-run their pipeline like they do for filters.
   * @param {Record<string, unknown>} patch
   */
  setParams(patch) {
    Object.assign(this.params, patch);
    this.sourceCache.clear();
    this.events.emit("params", { ...this.params });
  }

  /**
   * Returns the datasource spec a component spec points at (inline object or named ref), or
   * null when it has none. Throws for unknown refs.
   * @param {Record<string, unknown>} spec
   * @returns {{ name: string|null, source: Record<string, unknown> }|null}
   */
  sourceOf(spec) {
    const ds = spec.datasource;
    if (!ds) return null;
    if (typeof ds === "string" || (isPlainObject(ds) && typeof ds.ref === "string")) {
      const name = typeof ds === "string" ? ds : /** @type {string} */ (ds.ref);
      const named = this.namedSources.get(name);
      if (!named) {
        throw new CodlookVizError(
          ErrorCodes.UNKNOWN_DATASOURCE,
          `Unknown datasource ref "${name}"`,
          {
            path: "$.datasource",
          },
        );
      }
      return { name, source: named };
    }
    if (isPlainObject(ds)) return { name: null, source: ds };
    throw new CodlookVizError(
      ErrorCodes.SCHEMA_INVALID,
      "datasource must be an object or a ref string",
      {
        path: "$.datasource",
      },
    );
  }

  /**
   * Resolves the data for a component spec. Order of precedence: inline `data`, `datasource`
   * (inline spec or `{ ref }`), nothing (empty rows). Results of named sources are shared
   * between components until filters change. `extra` adds request state (e.g. `query` for
   * server-side paging) to the interpolation scope.
   * @param {Record<string, unknown>} spec
   * @param {AbortSignal} [signal]
   * @param {Record<string, unknown>} [extra]
   * @returns {Promise<DataResult>}
   */
  async resolveData(spec, signal, extra) {
    if (Array.isArray(spec.data)) {
      return {
        rows: /** @type {Record<string, unknown>[]} */ (spec.data),
        total: spec.data.length,
      };
    }
    const found = this.sourceOf(spec);
    if (!found) return { rows: [], total: 0 };
    if (found.name === null) return await this.fetchSource(found.source, signal, extra);
    const key = extra ? `${found.name}\u0000${JSON.stringify(extra)}` : found.name;
    let entry = this.sourceCache.get(key);
    if (entry?.controller.signal.aborted) {
      // Every earlier caller left (e.g. widgets re-mounted mid-fetch); start over.
      this.sourceCache.delete(key);
      entry = undefined;
    }
    if (!entry) {
      // One request per named source and query state; each component joins with its own signal
      // so a component that re-fetches (or is destroyed) never fails the others' load.
      const created = startShared((sig) => this.fetchSource(found.source, sig, extra));
      created.promise.catch(() => {
        if (this.sourceCache.get(key) === created) this.sourceCache.delete(key);
      });
      this.sourceCache.set(key, created);
      entry = created;
    }
    return await joinShared(entry, signal);
  } /**
   * Resolves once every in-flight named-source request has settled (success or failure), so
   * callers of `setFilters` can await the refetch that the "filters" event triggered.
   * @returns {Promise<void>}
   */

  async settle() {
    for (let round = 0; round < 10; round++) {
      await new Promise((r) => setTimeout(r, 0));
      const pending = [...this.sourceCache.values()].map((e) => e.promise.catch(() => {}));
      if (!pending.length) return;
      await Promise.all(pending);
    }
  }

  /**
   * Subscribes to live updates of a component's datasource: adapters with `subscribe`
   * (websocket) stream rows; any other source with `refresh` (ms) is polled. Returns an
   * unsubscribe function, or null when the source is not live.
   * @param {Record<string, unknown>} spec
   * @param {(result: DataResult) => void} onData
   * @param {(err: unknown) => void} onError
   * @param {Record<string, unknown>} [extra]
   * @returns {(() => void)|null}
   */
  subscribe(spec, onData, onError, extra) {
    const found = this.sourceOf(spec);
    if (!found) return null;
    const source = found.source;
    const type = typeof source.type === "string" ? source.type : "static";
    const refresh = typeof source.refresh === "number" && source.refresh > 0 ? source.refresh : 0;
    if (type !== "websocket" && !refresh) return null;
    let stopped = false;
    /** @type {(() => void)|null} */
    let stop = null;
    /** @type {ReturnType<typeof setInterval>|null} */
    let timer = null;
    resolveDataSource(type).then((adapter) => {
      if (stopped) return;
      if (adapter.subscribe) {
        const interpolated = interpolateDeep(source, { ...this.scope, ...(extra ?? {}) });
        stop = adapter.subscribe(
          { spec: interpolated, scope: this.scope, ctx: this },
          onData,
          onError,
        );
        return;
      }
      let busy = false;
      timer = setInterval(() => {
        if (busy || this.destroyed) return;
        busy = true;
        if (found.name) {
          for (const k of [...this.sourceCache.keys()]) {
            if (k.split("\u0000")[0] === found.name) this.sourceCache.delete(k);
          }
        }
        this.fetchSource(source, undefined, extra).then((res) => {
          busy = false;
          if (!stopped) onData(res);
        }, (err) => {
          busy = false;
          if (!stopped) onError(err);
        });
      }, refresh);
    }, onError);
    return () => {
      stopped = true;
      stop?.();
      if (timer) clearInterval(timer);
    };
  }

  /**
   * @param {Record<string, unknown>} dsSpec
   * @param {AbortSignal} [signal]
   * @param {Record<string, unknown>} [extra]
   * @returns {Promise<DataResult>}
   */
  async fetchSource(dsSpec, signal, extra) {
    const type = typeof dsSpec.type === "string" ? dsSpec.type : "static";
    const adapter = await resolveDataSource(type);
    const scope = extra ? { ...this.scope, ...extra } : this.scope;
    const interpolated = interpolateDeep(dsSpec, scope);
    if (adapter.schema) {
      const errors = validate(adapter.schema, interpolated);
      if (errors.length) {
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          `Invalid ${type} datasource: ${errors[0].path}: ${errors[0].message}`,
          {
            path: "$.datasource",
            details: errors,
          },
        );
      }
    }
    try {
      return await adapter.fetch({ spec: interpolated, scope, signal, ctx: this });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err; // caller cancelled
      throw toCodlookVizError(err, ErrorCodes.DATASOURCE_FAILED, "$.datasource");
    }
  }

  /**
   * Reports an error: emits "error", calls onError, and rethrows in strict mode.
   * @param {unknown} err
   * @param {string} [path]
   */
  reportError(err, path) {
    const cvErr = toCodlookVizError(err, ErrorCodes.COMPONENT_FAILED, path);
    this.options.onError?.(cvErr);
    const handled = this.events.emit("error", cvErr);
    if (this.options.strict || (!handled && !this.options.onError)) {
      if (this.options.strict) throw cvErr;
      console.error(cvErr);
    }
    return cvErr;
  }

  destroy() {
    this.destroyed = true;
    for (const child of [...this.children]) child.destroy();
    this.children.clear();
    this.events.clear();
    this.sourceCache.clear();
  }
}
