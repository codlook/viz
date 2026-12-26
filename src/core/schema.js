// A small JSON Schema (draft 2020-12 subset) validator. Written in-house because the
// popular validators compile schemas with `new Function`, which breaks under strict CSP.
// Supported keywords: type, enum, const, properties, required, additionalProperties,
// items, minItems, maxItems, uniqueItems, minimum, maximum, exclusiveMinimum,
// exclusiveMaximum, multipleOf, minLength, maxLength, pattern, oneOf, anyOf, allOf, not,
// $ref (local "#/$defs/..." only), default, title, description.

import { CodlookChartError, ErrorCodes } from "./errors.js";
import { isPlainObject, isSafeKey } from "./safe.js";

/**
 * @typedef {Object} Schema
 * @property {string|string[]} [type]
 * @property {unknown[]} [enum]
 * @property {unknown} [const]
 * @property {Record<string, Schema>} [properties]
 * @property {string[]} [required]
 * @property {boolean|Schema} [additionalProperties]
 * @property {Schema} [items]
 * @property {number} [minItems]
 * @property {number} [maxItems]
 * @property {boolean} [uniqueItems]
 * @property {number} [minimum]
 * @property {number} [maximum]
 * @property {number} [exclusiveMinimum]
 * @property {number} [exclusiveMaximum]
 * @property {number} [multipleOf]
 * @property {number} [minLength]
 * @property {number} [maxLength]
 * @property {string} [pattern]
 * @property {Schema[]} [oneOf]
 * @property {Schema[]} [anyOf]
 * @property {Schema[]} [allOf]
 * @property {Schema} [not]
 * @property {string} [$ref]
 * @property {Record<string, Schema>} [$defs]
 * @property {unknown} [default]
 * @property {string} [title]
 * @property {string} [description]
 * @property {string} [$id]
 * @property {string} [$schema]
 */

/** @typedef {{ path: string, keyword: string, message: string }} SchemaError */

/**
 * @param {unknown} value
 * @returns {string}
 */
export function jsonType(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

/**
 * @param {string} expected
 * @param {unknown} value
 */
function matchesType(expected, value) {
  const actual = jsonType(value);
  if (expected === actual) return true;
  if (expected === "number" && actual === "integer") return true;
  return false;
}

/**
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every((k) =>
      deepEqual(
        /** @type {Record<string, unknown>} */ (a)[k],
        /** @type {Record<string, unknown>} */ (b)[k],
      )
    );
  }
  return false;
}

/**
 * Resolves a local "#/$defs/name" reference against the root schema.
 * @param {string} ref
 * @param {Schema} root
 * @returns {Schema}
 */
function resolveRef(ref, root) {
  if (!ref.startsWith("#/")) {
    throw new CodlookChartError(ErrorCodes.SCHEMA_INVALID, `Only local $ref is supported: ${ref}`);
  }
  /** @type {unknown} */
  let node = root;
  for (const seg of ref.slice(2).split("/")) {
    const key = seg.replace(/~1/g, "/").replace(/~0/g, "~");
    if (!isPlainObject(node) || !isSafeKey(key) || !Object.hasOwn(node, key)) {
      throw new CodlookChartError(ErrorCodes.SCHEMA_INVALID, `Unresolvable $ref: ${ref}`);
    }
    node = node[key];
  }
  return /** @type {Schema} */ (node);
}

const regexCache = new Map();
/** @param {string} source */
function regex(source) {
  let re = regexCache.get(source);
  if (!re) {
    re = new RegExp(source, "u");
    regexCache.set(source, re);
  }
  return re;
}

/**
 * Validates a value against a schema and returns a list of errors (empty when valid).
 * @param {Schema} schema
 * @param {unknown} value
 * @param {{ path?: string, root?: Schema }} [opts]
 * @returns {SchemaError[]}
 */
export function validate(schema, value, opts = {}) {
  const root = opts.root ?? schema;
  const path = opts.path ?? "$";
  /** @type {SchemaError[]} */
  const errors = [];
  walk(schema, value, path, root, errors);
  return errors;
}

/**
 * @param {Schema} schema
 * @param {unknown} value
 * @param {string} path
 * @param {Schema} root
 * @param {SchemaError[]} errors
 */
function walk(schema, value, path, root, errors) {
  if (schema.$ref) {
    walk(resolveRef(schema.$ref, root), value, path, root, errors);
    return;
  }
  /** @param {string} keyword @param {string} message */
  const fail = (keyword, message) => errors.push({ path, keyword, message });

  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(t, value))) {
      fail("type", `Expected ${types.join(" | ")}, got ${jsonType(value)}`);
      return;
    }
  }
  if (schema.enum && !schema.enum.some((e) => deepEqual(e, value))) {
    fail("enum", `Expected one of ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}`);
  }
  if (schema.const !== undefined && !deepEqual(schema.const, value)) {
    fail("const", `Expected ${JSON.stringify(schema.const)}`);
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      fail("minimum", `Must be >= ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      fail("maximum", `Must be <= ${schema.maximum}`);
    }
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
      fail("exclusiveMinimum", `Must be > ${schema.exclusiveMinimum}`);
    }
    if (schema.exclusiveMaximum !== undefined && value >= schema.exclusiveMaximum) {
      fail("exclusiveMaximum", `Must be < ${schema.exclusiveMaximum}`);
    }
    if (schema.multipleOf !== undefined && !Number.isInteger(value / schema.multipleOf)) {
      fail("multipleOf", `Must be a multiple of ${schema.multipleOf}`);
    }
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      fail("minLength", `Must have at least ${schema.minLength} characters`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      fail("maxLength", `Must have at most ${schema.maxLength} characters`);
    }
    if (schema.pattern !== undefined && !regex(schema.pattern).test(value)) {
      fail("pattern", `Must match ${schema.pattern}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      fail("minItems", `Must have at least ${schema.minItems} items`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      fail("maxItems", `Must have at most ${schema.maxItems} items`);
    }
    if (schema.uniqueItems) {
      const seen = new Set(value.map((v) => JSON.stringify(v)));
      if (seen.size !== value.length) fail("uniqueItems", "Items must be unique");
    }
    if (schema.items) {
      value.forEach((item, i) => walk(schema.items ?? {}, item, `${path}[${i}]`, root, errors));
    }
  }

  if (isPlainObject(value)) {
    const props = schema.properties ?? {};
    for (const req of schema.required ?? []) {
      if (!Object.hasOwn(value, req) || value[req] === undefined) {
        fail("required", `Missing required property "${req}"`);
      }
    }
    for (const key of Object.keys(value)) {
      if (value[key] === undefined) continue; // absent, same as a missing key
      if (!isSafeKey(key)) {
        errors.push({ path: `${path}.${key}`, keyword: "unsafeKey", message: "Forbidden key" });
        continue;
      }
      if (Object.hasOwn(props, key)) {
        walk(props[key], value[key], `${path}.${key}`, root, errors);
      } else if (schema.additionalProperties === false) {
        errors.push({
          path: `${path}.${key}`,
          keyword: "additionalProperties",
          message: `Unknown property "${key}"`,
        });
      } else if (isPlainObject(schema.additionalProperties)) {
        walk(schema.additionalProperties, value[key], `${path}.${key}`, root, errors);
      }
    }
  }

  if (schema.allOf) {
    for (const sub of schema.allOf) walk(sub, value, path, root, errors);
  }
  if (schema.anyOf) {
    const ok = schema.anyOf.some((sub) => validate(sub, value, { path, root }).length === 0);
    if (!ok) fail("anyOf", "Value does not match any allowed schema");
  }
  if (schema.oneOf) {
    const count = schema.oneOf.filter((sub) => validate(sub, value, { path, root }).length === 0)
      .length;
    if (count !== 1) fail("oneOf", `Value must match exactly one schema (matched ${count})`);
  }
  if (schema.not && validate(schema.not, value, { path, root }).length === 0) {
    fail("not", "Value matches a forbidden schema");
  }
}

/**
 * Validates and throws a CodlookChartError listing every problem when invalid.
 * @param {Schema} schema
 * @param {unknown} value
 * @param {string} [label]
 */
export function assertValid(schema, value, label = "spec") {
  const errors = validate(schema, value);
  if (errors.length) {
    const summary = errors.map((e) => `${e.path}: ${e.message}`).join("; ");
    throw new CodlookChartError(ErrorCodes.SCHEMA_INVALID, `Invalid ${label}: ${summary}`, {
      path: errors[0].path,
      details: errors,
    });
  }
}

/**
 * Returns a copy of `value` with schema defaults filled in (recursively for
 * object properties and array items). Never mutates the input.
 * @template T
 * @param {Schema} schema
 * @param {T} value
 * @param {Schema} [root]
 * @returns {T}
 */
export function applyDefaults(schema, value, root = schema) {
  if (schema.$ref) return applyDefaults(resolveRef(schema.$ref, root), value, root);
  if (value === undefined && schema.default !== undefined) {
    value = /** @type {T} */ (structuredClone(schema.default));
  }
  if (isPlainObject(value) && schema.properties) {
    /** @type {Record<string, unknown>} */
    const out = { ...value };
    for (const [key, sub] of Object.entries(schema.properties)) {
      if (!isSafeKey(key)) continue;
      const filled = applyDefaults(sub, out[key], root);
      if (filled !== undefined) out[key] = filled;
    }
    return /** @type {T} */ (out);
  }
  if (Array.isArray(value) && schema.items) {
    const items = schema.items;
    return /** @type {T} */ (value.map((item) => applyDefaults(items, item, root)));
  }
  if (schema.allOf && isPlainObject(value)) {
    let out = value;
    for (const sub of schema.allOf) out = applyDefaults(sub, out, root);
    return /** @type {T} */ (out);
  }
  return value;
}
