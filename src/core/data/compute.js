import { compile, layeredScope } from "../expression/evaluator.js";
import { isSafeKey } from "../safe.js";

/**
 * @typedef {Object} ComputedField
 * @property {string} field Output field name.
 * @property {string} expr Expression evaluated with row fields in scope (plus `row`, `index`, `rows`).
 */

/**
 * Adds computed fields to every row. Returns new row objects; input is not mutated.
 * Fields are evaluated in order so later fields can reference earlier ones.
 * @param {Record<string, unknown>[]} rows
 * @param {ComputedField[]|undefined|null} computed
 * @param {Record<string, unknown>} [scope] Extra variables (e.g. filters, params).
 */
export function compute(rows, computed, scope = {}) {
  if (!computed || computed.length === 0) return rows.slice();
  const compiled = computed.map((c) => {
    if (!isSafeKey(c.field)) throw new TypeError(`Unsafe computed field name "${c.field}"`);
    return { field: c.field, fn: compile(c.expr) };
  });
  return rows.map((row, index) => {
    const out = { ...row };
    // Row fields shadow the outer scope; computed fields become visible to later ones because
    // the layer references `out` itself.
    const rowScope = layeredScope([out, scope], { row: out, index, rows });
    for (const { field, fn } of compiled) out[field] = fn(rowScope);
    return out;
  });
}

/**
 * Builds the evaluation scope for a single row (used by filters and aggregates with `expr`).
 * @param {Record<string, unknown>} row
 * @param {Record<string, unknown>} [scope]
 */
export function rowScope(row, scope = {}) {
  return layeredScope([row, scope], { row });
}
