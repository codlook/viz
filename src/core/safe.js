import { CodlookChartError, ErrorCodes } from "./errors.js";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Immutable value objects such as decimal.js instances carry an own `constructor` property and
 * must be kept by reference: they are neither scanned for pollution nor deep-cloned.
 * @param {unknown} v
 * @returns {v is { toFixed: () => string, toNumber: () => number }}
 */
export function isOpaqueValue(v) {
  return (
    typeof v === "object" && v !== null &&
    typeof (/** @type {any} */ (v)).toFixed === "function" &&
    typeof (/** @type {any} */ (v)).toNumber === "function"
  );
}

/**
 * Returns true when a property name may be read from or written to a plain object
 * without touching the prototype chain.
 * @param {string|number} key
 */
export function isSafeKey(key) {
  return !FORBIDDEN_KEYS.has(String(key));
}

/**
 * Recursively scans a parsed JSON value and throws when a forbidden key is found.
 * Protects against prototype pollution through user-supplied specs.
 * @param {unknown} value
 * @param {string} [path]
 */
export function assertNoPollution(value, path = "$") {
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertNoPollution(item, `${path}[${i}]`));
    return;
  }
  if (value !== null && typeof value === "object" && !isOpaqueValue(value)) {
    for (const key of Object.keys(value)) {
      if (!isSafeKey(key)) {
        throw new CodlookChartError(ErrorCodes.UNSAFE_KEY, `Forbidden key "${key}"`, {
          path: `${path}.${key}`,
        });
      }
      assertNoPollution(/** @type {Record<string, unknown>} */ (value)[key], `${path}.${key}`);
    }
  }
}

/**
 * Reads an own property; never walks the prototype chain. Returns undefined for
 * missing or forbidden keys.
 * @param {unknown} obj
 * @param {string|number} key
 * @returns {unknown}
 */
export function safeGet(obj, key) {
  if (obj === null || obj === undefined) return undefined;
  if (!isSafeKey(key)) return undefined;
  if (Array.isArray(obj)) {
    const idx = typeof key === "number" ? key : Number(key);
    if (Number.isInteger(idx)) return obj[idx];
    if (key === "length") return obj.length;
    return undefined;
  }
  if (typeof obj === "string" && key === "length") return obj.length;
  if (typeof obj !== "object") return undefined;
  return Object.hasOwn(obj, key) ? /** @type {Record<string, unknown>} */ (obj)[key] : undefined;
}

/**
 * Resolves a dotted path such as "data.items[0].total" against an object.
 * Returns undefined when any segment is missing.
 * @param {unknown} obj
 * @param {string} path
 * @returns {unknown}
 */
export function getPath(obj, path) {
  if (!path) return obj;
  let current = obj;
  for (const segment of splitPath(path)) {
    current = safeGet(current, segment);
    if (current === undefined) return undefined;
  }
  return current;
}

/**
 * Splits "a.b[0].c" into ["a", "b", 0, "c"].
 * @param {string} path
 * @returns {(string|number)[]}
 */
export function splitPath(path) {
  /** @type {(string|number)[]} */
  const out = [];
  for (const part of path.split(".")) {
    const re = /([^[\]]+)|\[(\d+)\]/g;
    let m;
    while ((m = re.exec(part)) !== null) {
      if (m[1] !== undefined) out.push(m[1]);
      else out.push(Number(m[2]));
    }
  }
  return out;
}

/**
 * Creates a shallow clone with a null prototype so lookups cannot hit Object.prototype.
 * @template {object} T
 * @param {T} obj
 * @returns {T}
 */
export function nullProto(obj) {
  return Object.assign(Object.create(null), obj);
}

/**
 * Deep clones plain JSON data (objects, arrays, primitives). Dates are preserved.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function cloneJson(value) {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return /** @type {T} */ (new Date(value.getTime()));
  if (isOpaqueValue(value)) return value;
  if (Array.isArray(value)) return /** @type {T} */ (value.map(cloneJson));
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const key of Object.keys(value)) {
    if (isSafeKey(key)) out[key] = cloneJson(/** @type {Record<string, unknown>} */ (value)[key]);
  }
  return /** @type {T} */ (out);
}

/**
 * Returns true for plain data objects (not arrays, dates, class instances).
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
export function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
