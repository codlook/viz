// Public entry: render(target, spec, options) -> Handle.

import { RenderContext } from "./context.js";
import { el, resolveElement } from "./dom.js";
import { CodlookVizError, ErrorCodes, toCodlookVizError } from "./errors.js";
import { evalExpression } from "./expression/evaluator.js";
import { migrate } from "./migrate.js";
import { hasComponent, peekComponent, resolveComponent } from "./registry.js";
import { assertNoPollution, isPlainObject } from "./safe.js";
import { applyDefaults, assertValid } from "./schema.js";
import { applyTheme } from "./theme.js";

/** @typedef {import("./context.js").RenderOptions} RenderOptions */
/** @typedef {import("./registry.js").ComponentInstance} ComponentInstance */
/** @typedef {import("./registry.js").ComponentDefinition} ComponentDefinition */

/** Schema shared by every component spec. */
export const BASE_SCHEMA = /** @type {import("./schema.js").Schema} */ ({
  type: "object",
  required: ["type"],
  properties: {
    version: { type: "integer", minimum: 1 },
    type: { type: "string", minLength: 1 },
    id: { type: "string" },
    class: { type: "string" },
    title: { type: ["string", "null"] },
    subtitle: { type: ["string", "null"] },
    visible: { type: ["boolean", "string"] },
    theme: { type: ["string", "object"] },
    locale: { type: "string" },
    data: { type: "array", items: { type: "object" } },
    datasource: { type: ["object", "string"] },
    datasources: { type: "object" },
    computed: { type: "array", items: { type: "object", required: ["field", "expr"] } },
    filters: { type: ["object", "array"] },
    search: { type: "object" },
    sort: { type: ["string", "object", "array"] },
    groupBy: { type: ["string", "object", "array"] },
    aggregates: { type: "array", items: { type: "object", required: ["fn"] } },
    totals: { type: "boolean" },
    page: { type: "object" },
    loadingText: { type: "string" },
    emptyText: { type: "string" },
    style: { type: "object" },
  },
});

/**
 * Handle returned by render(). `ready` resolves when the root component has mounted.
 */
export class Handle {
  /**
   * @param {HTMLElement} el
   * @param {RenderContext} ctx
   */
  constructor(el, ctx) {
    this.el = el;
    this.ctx = ctx;
    /** @type {ComponentInstance|null} */
    this.instance = null;
    /** @type {Record<string, unknown>} */
    this.spec = {};
    /** @type {Promise<Handle>} */
    this.ready = Promise.resolve(this);
    /** @type {AbortController} */
    this.abort = new AbortController();
  }

  /**
   * Subscribe to context events: "error", "filters", "select", "click", "data".
   * @param {string} event
   * @param {(payload: any) => void} fn
   */
  on(event, fn) {
    return this.ctx.events.on(event, fn);
  }

  /**
   * Re-renders with a new (or patched) spec.
   * @param {Record<string, unknown>} spec
   */ update(spec) {
    const merged = { ...this.spec, ...spec };
    this.ready = this.ready.then(async () => {
      if ("theme" in spec && spec.theme !== this.spec.theme) {
        this.ctx.theme = applyTheme(
          this.el,
          /** @type {any} */ (spec.theme) ?? this.ctx.options.theme,
        );
      }
      const prepared = await prepareSpec(merged);
      this.spec = prepared.spec;
      const data = await this.ctx.resolveData(this.spec, this.abort.signal);
      await this.instance?.setData?.([], data);
      await this.instance?.update(this.spec, data.rows);
      return this;
    });
    return this.ready;
  }

  /**
   * Replaces the data without touching the spec.
   * @param {Record<string, unknown>[]} rows
   */
  setData(rows) {
    this.ready = this.ready.then(async () => {
      await this.instance?.setData?.(rows);
      return this;
    });
    return this.ready;
  }

  /**
   * Updates global filter state and refetches/re-renders.
   * @param {Record<string, unknown>} patch
   */
  setFilters(patch) {
    this.ctx.setFilters(patch);
    // Mounted components react to the "filters" event themselves (refetch or re-run their
    // pipeline); re-rendering the tree here would destroy widgets mid-fetch.
    this.ready = this.ready.then(() => this.ctx.settle()).then(() => this);
    return this.ready;
  }

  /**
   * Updates report/datasource parameters (`params.*`) and refetches/re-renders.
   * @param {Record<string, unknown>} patch
   */
  setParams(patch) {
    this.ctx.setParams(patch);
    this.ready = this.ready.then(() => this.ctx.settle()).then(() => this);
    return this.ready;
  }

  /**
   * @param {string} format
   * @param {Record<string, unknown>} [opts]
   */
  async export(format, opts) {
    await this.ready;
    if (!this.instance?.export) {
      throw new CodlookVizError(
        ErrorCodes.EXPORT_FAILED,
        `Component "${String(this.spec.type)}" cannot export`,
      );
    }
    return this.instance.export(format, opts);
  }

  destroy() {
    this.abort.abort();
    this.instance?.destroy();
    this.instance = null;
    this.ctx.destroy();
    this.el.classList.remove("cv-root");
    delete this.el.dataset.cvTheme;
    delete this.el.dataset.cvMode;
  }
}

/**
 * Validates and normalizes a spec: pollution check, migration, base schema, component schema
 * (loading the component when lazy) and defaults.
 * @param {Record<string, unknown>} rawSpec
 * @returns {Promise<{ spec: Record<string, unknown>, definition: ComponentDefinition }>}
 */
export async function prepareSpec(rawSpec) {
  const spec = prepareSpecSync(rawSpec);
  const definition = await resolveComponent(/** @type {string} */ (spec.type));
  return { spec: finishSpec(spec, definition), definition };
}

/**
 * The synchronous part of validation, so obviously broken specs throw from render() itself.
 * @param {unknown} rawSpec
 * @returns {Record<string, unknown>}
 */
export function prepareSpecSync(rawSpec) {
  if (!isPlainObject(rawSpec)) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "Spec must be a plain object", {
      path: "$",
    });
  }
  assertNoPollution(rawSpec);
  const spec = migrate(rawSpec);
  assertValid(BASE_SCHEMA, spec, "spec");
  if (!hasComponent(/** @type {string} */ (spec.type))) {
    throw new CodlookVizError(
      ErrorCodes.UNKNOWN_COMPONENT,
      `Unknown component type "${String(spec.type)}"`,
      {
        path: "$.type",
      },
    );
  }
  const def = peekComponent(/** @type {string} */ (spec.type));
  return def ? finishSpec(spec, def) : spec;
}

/**
 * @param {Record<string, unknown>} spec
 * @param {ComponentDefinition} definition
 */
function finishSpec(spec, definition) {
  if (definition.schema) {
    assertValid(definition.schema, spec, `${String(spec.type)} spec`);
    return applyDefaults(definition.schema, spec);
  }
  return spec;
}

/**
 * Evaluates the `visible` field (boolean or expression) against the context scope.
 * @param {Record<string, unknown>} spec
 * @param {RenderContext} ctx
 */
export function isVisible(spec, ctx) {
  if (spec.visible === undefined || spec.visible === true) return true;
  if (spec.visible === false) return false;
  return Boolean(evalExpression(String(spec.visible), ctx.scope));
}

/**
 * Renders a JSON spec into a DOM target.
 * @param {string|HTMLElement} target
 * @param {Record<string, unknown>} spec
 * @param {RenderOptions} [options]
 * @returns {Handle}
 */
export function render(target, spec, options = {}) {
  const element = resolveElement(target);
  if (!element) {
    throw new CodlookVizError(ErrorCodes.TARGET_NOT_FOUND, `Target not found: ${String(target)}`);
  }
  const prepared = prepareSpecSync(spec);
  const theme = applyTheme(element, /** @type {any} */ (prepared.theme) ?? options.theme);
  const ctx = new RenderContext(element, {
    ...options,
    locale: options.locale ?? /** @type {string|undefined} */ (prepared.locale),
  }, theme);
  ctx.declareSources(/** @type {any} */ (prepared.datasources));
  const handle = new Handle(element, ctx);
  handle.spec = prepared;
  handle.ready = mountRoot(handle, prepared).then(() => handle);
  return handle;
}

/**
 * @param {Handle} handle
 * @param {Record<string, unknown>} spec
 */
async function mountRoot(handle, spec) {
  const { el: element, ctx } = handle;
  try {
    const { spec: full, definition } = await prepareSpec(spec);
    handle.spec = full;
    element.replaceChildren();
    if (!isVisible(full, ctx)) return;
    const instance = definition.create(ctx, full);
    handle.instance = instance;
    ctx.children.add(instance);
    if (definition.needsData !== false) {
      const data = await ctx.resolveData(full, handle.abort.signal);
      await instance.setData?.(data.rows, data);
      await instance.mount(element);
      ctx.events.emit("data", { rows: data.rows, total: data.total });
    } else {
      await instance.mount(element);
    }
    ctx.events.emit("ready", handle);
  } catch (err) {
    const cvErr = toCodlookVizError(err, ErrorCodes.COMPONENT_FAILED, "$");
    element.replaceChildren(
      el("div", {
        class: "cv-error",
        attrs: { role: "alert" },
        children: [
          el("div", {
            class: "cv-error-title",
            text: `${cvErr.code}${cvErr.path ? ` (${cvErr.path})` : ""}`,
          }),
          el("div", { text: cvErr.message }),
        ],
      }),
    );
    ctx.options.onError?.(cvErr);
    ctx.events.emit("error", cvErr);
    throw cvErr;
  }
}

/**
 * Mounts a child spec inside a container component, sharing the parent's context.
 * @param {RenderContext} ctx
 * @param {Record<string, unknown>} childSpec
 * @param {HTMLElement} target
 * @param {import("./component.js").Component} [parent]
 * @returns {Promise<ComponentInstance|null>}
 */
export async function mountChild(ctx, childSpec, target, parent) {
  const { spec, definition } = await prepareSpec(childSpec);
  if (!isVisible(spec, ctx)) return null;
  const instance = definition.create(ctx, spec);
  if (parent && "parent" in instance) /** @type {{ parent: unknown }} */ (instance).parent = parent;
  ctx.children.add(instance);
  try {
    if (definition.needsData !== false) {
      const data = await ctx.resolveData(spec);
      await instance.setData?.(data.rows, data);
    }
    await instance.mount(target);
  } catch (err) {
    const cvErr = toCodlookVizError(
      err,
      ErrorCodes.COMPONENT_FAILED,
      spec.id ? `#${spec.id}` : "$.components",
    );
    target.replaceChildren(
      el("div", {
        class: "cv-error",
        attrs: { role: "alert" },
        children: [
          el("div", { class: "cv-error-title", text: cvErr.code }),
          el("div", { text: cvErr.message }),
        ],
      }),
    );
    ctx.reportError(cvErr);
  }
  return instance;
}
