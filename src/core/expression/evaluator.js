import { CodlookChartError, ErrorCodes } from "../errors.js";
import { safeGet } from "../safe.js";
import { getFunction } from "./functions.js";
import { parse } from "./parser.js";

/** @typedef {import("./parser.js").Node} Node */
/** @typedef {Record<string, unknown>} Scope */

/** @type {Map<string, Node>} */
const astCache = new Map();
const AST_CACHE_LIMIT = 2000;

/**
 * Parses with caching.
 * @param {string} src
 * @returns {Node}
 */
export function parseCached(src) {
  let ast = astCache.get(src);
  if (!ast) {
    ast = parse(src);
    if (astCache.size >= AST_CACHE_LIMIT) astCache.clear();
    astCache.set(src, ast);
  }
  return ast;
}

/**
 * @param {unknown} v
 * @returns {number}
 */
function toNum(v) {
  if (v === null || v === undefined) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "object" && typeof (/** @type {any} */ (v)).toNumber === "function") {
    return (/** @type {any} */ (v)).toNumber();
  }
  if (v instanceof Date) return v.getTime();
  const n = Number(v);
  if (Number.isNaN(n)) {
    throw new CodlookChartError(
      ErrorCodes.EXPRESSION_RUNTIME,
      `Cannot convert "${String(v)}" to number`,
    );
  }
  return n;
}

/**
 * Loose equality that treats null/undefined as equal and compares dates by time.
 * @param {unknown} a
 * @param {unknown} b
 */
export function looseEquals(a, b) {
  if (a === b) return true;
  if ((a === null || a === undefined) && (b === null || b === undefined)) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (typeof a === "number" && typeof b === "string") return a === Number(b);
  if (typeof a === "string" && typeof b === "number") return Number(a) === b;
  return false;
}

/**
 * @param {unknown} a
 * @param {unknown} b
 * @returns {number}
 */
export function compareValues(a, b) {
  if (a instanceof Date || b instanceof Date) return toNum(a) - toNum(b);
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  return toNum(a) - toNum(b);
}

/**
 * Layered scopes let the data pipeline evaluate an expression per row without copying the row
 * and the outer scope into a fresh object each time: identifiers resolve against the scope's own
 * keys first, then against each layer in order (row before filters/params). Own properties only.
 */
export const SCOPE_LAYERS = Symbol("codlook-chart.scopeLayers");

/**
 * @param {Record<string, unknown>[]} layers Looked up in order after the own keys of `own`.
 * @param {Record<string, unknown>} [own] Keys that win over every layer (e.g. `row`, `index`).
 * @returns {Scope}
 */
export function layeredScope(layers, own = {}) {
  /** @type {any} */ (own)[SCOPE_LAYERS] = layers;
  return own;
}

/**
 * @param {Scope} scope
 * @param {string} name
 */
function lookup(scope, name) {
  const own = safeGet(scope, name);
  if (own !== undefined) return own;
  const layers = /** @type {any} */ (scope)[SCOPE_LAYERS];
  if (layers) {
    for (const layer of layers) {
      const v = safeGet(layer, name);
      if (v !== undefined) return v;
    }
  }
  return undefined;
}

/**
 * Evaluates an AST against a scope. Identifier lookup uses own properties only.
 * @param {Node} node
 * @param {Scope} scope
 * @returns {unknown}
 */
export function evaluate(node, scope) {
  switch (node.type) {
    case "Literal":
      return node.value;
    case "Identifier": {
      const v = lookup(scope, node.name);
      return v === undefined ? null : v;
    }
    case "Member": {
      const obj = evaluate(node.object, scope);
      if (obj === null || obj === undefined) return null;
      const key = node.computed
        ? evaluate(node.property, scope)
        : /** @type {any} */ (node.property).value;
      if (typeof key !== "string" && typeof key !== "number") return null;
      const v = safeGet(obj, key);
      return v === undefined ? null : v;
    }
    case "Call": {
      const fn = getFunction(node.callee);
      const args = node.args.map((a) => evaluate(a, scope));
      return fn(...args);
    }
    case "Unary": {
      const v = evaluate(node.argument, scope);
      if (node.operator === "!") return !v;
      if (node.operator === "-") return -toNum(v);
      return toNum(v);
    }
    case "Logical": {
      const left = evaluate(node.left, scope);
      if (node.operator === "&&") return left ? evaluate(node.right, scope) : left;
      if (node.operator === "||") return left ? left : evaluate(node.right, scope);
      return left === null || left === undefined ? evaluate(node.right, scope) : left;
    }
    case "Binary": {
      const l = evaluate(node.left, scope);
      const r = evaluate(node.right, scope);
      switch (node.operator) {
        case "+":
          if (typeof l === "string" || typeof r === "string") {
            return `${l ?? ""}${r ?? ""}`;
          }
          return toNum(l) + toNum(r);
        case "-":
          return toNum(l) - toNum(r);
        case "*":
          return toNum(l) * toNum(r);
        case "/": {
          const d = toNum(r);
          if (d === 0) return null;
          return toNum(l) / d;
        }
        case "%": {
          const d = toNum(r);
          if (d === 0) return null;
          return toNum(l) % d;
        }
        case "==":
          return looseEquals(l, r);
        case "!=":
          return !looseEquals(l, r);
        case "<":
          return compareValues(l, r) < 0;
        case "<=":
          return compareValues(l, r) <= 0;
        case ">":
          return compareValues(l, r) > 0;
        case ">=":
          return compareValues(l, r) >= 0;
      }
      throw new CodlookChartError(
        ErrorCodes.EXPRESSION_RUNTIME,
        `Unknown operator ${node.operator}`,
      );
    }
    case "Conditional":
      return evaluate(node.test, scope)
        ? evaluate(node.consequent, scope)
        : evaluate(node.alternate, scope);
    case "Array":
      return node.elements.map((e) => evaluate(e, scope));
    case "Object": {
      /** @type {Record<string, unknown>} */
      const out = {};
      for (const { key, value } of node.entries) {
        if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
        out[key] = evaluate(value, scope);
      }
      return out;
    }
  }
}

/**
 * Compiles an expression string into a reusable evaluator function.
 * @param {string} src
 * @returns {(scope?: Scope) => unknown}
 */
export function compile(src) {
  const ast = parseCached(src);
  return (scope = {}) => evaluate(ast, scope);
}

/**
 * Evaluates an expression once.
 * @param {string} src
 * @param {Scope} [scope]
 */
export function evalExpression(src, scope = {}) {
  return evaluate(parseCached(src), scope);
}

const TEMPLATE_RE = /\{\{\s*([\s\S]+?)\s*\}\}/g;

/**
 * Interpolates `{{ expr }}` placeholders. When the whole string is a single placeholder the
 * raw value is returned (type preserved); otherwise the result is a string.
 * @param {unknown} template
 * @param {Scope} scope
 * @returns {unknown}
 */
export function interpolate(template, scope) {
  if (typeof template !== "string" || !template.includes("{{")) return template;
  const matches = [...template.matchAll(TEMPLATE_RE)];
  if (matches.length === 1 && matches[0].index === 0 && matches[0][0].length === template.length) {
    return evalExpression(matches[0][1], scope);
  }
  return template.replace(TEMPLATE_RE, (_, expr) => {
    const v = evalExpression(expr, scope);
    return v === null || v === undefined ? "" : String(v);
  });
}

/**
 * Recursively interpolates every string inside a JSON value. Keys are not interpolated.
 * @template T
 * @param {T} value
 * @param {Scope} scope
 * @returns {T}
 */
export function interpolateDeep(value, scope) {
  if (typeof value === "string") return /** @type {T} */ (interpolate(value, scope));
  if (Array.isArray(value)) return /** @type {T} */ (value.map((v) => interpolateDeep(v, scope)));
  if (value && typeof value === "object" && !(value instanceof Date)) {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = interpolateDeep(v, scope);
    return /** @type {T} */ (out);
  }
  return value;
}

/**
 * Returns true when a string contains template placeholders.
 * @param {unknown} value
 */
export function hasTemplate(value) {
  return typeof value === "string" && TEMPLATE_RE.test(value) &&
    ((TEMPLATE_RE.lastIndex = 0), true);
}
