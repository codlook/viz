// Report parameters: definitions (`parameters[]`), value coercion per type, option lists and the
// header summary. Pure helpers shared by the report component and the designer.

import { DEFAULT_LOCALE, formatValue } from "../core/format.js";
import { translator } from "../core/i18n.js";
import { getPath, isPlainObject } from "../core/safe.js";
import { MESSAGES } from "./messages.js";

/**
 * @typedef {Object} ParameterDef
 * @property {string} name
 * @property {string} label
 * @property {"string"|"number"|"date"|"boolean"|"select"|"multiselect"} type
 * @property {unknown} [default]
 * @property {boolean} required
 * @property {string} [placeholder]
 * @property {string} [help]
 * @property {{ value: unknown, label: string }[]} [options]
 * @property {{ field?: string, datasource?: unknown, valueField?: string, labelField?: string }} [optionsFrom]
 * @property {number|string} [min]
 * @property {number|string} [max]
 * @property {number} [step]
 * @property {string} [pattern]
 * @property {boolean} hidden
 */

const TYPES = new Set(["string", "number", "date", "boolean", "select", "multiselect"]);

/**
 * @param {unknown} list
 * @returns {ParameterDef[]}
 */
export function normalizeParameters(list) {
  if (!Array.isArray(list)) return [];
  /** @type {ParameterDef[]} */
  const out = [];
  for (const p of list) {
    if (!isPlainObject(p) || typeof p.name !== "string" || !p.name) continue;
    const type = TYPES.has(/** @type {string} */ (p.type))
      ? /** @type {ParameterDef["type"]} */ (p.type)
      : "string";
    out.push({
      name: p.name,
      label: typeof p.label === "string" && p.label ? p.label : p.name,
      type,
      default: p.default,
      required: p.required === true,
      placeholder: typeof p.placeholder === "string" ? p.placeholder : undefined,
      help: typeof p.help === "string" ? p.help : undefined,
      options: Array.isArray(p.options) ? p.options.map(toOption) : undefined,
      optionsFrom: isPlainObject(p.optionsFrom) ? p.optionsFrom : undefined,
      min: typeof p.min === "number" || typeof p.min === "string" ? p.min : undefined,
      max: typeof p.max === "number" || typeof p.max === "string" ? p.max : undefined,
      step: typeof p.step === "number" ? p.step : undefined,
      pattern: typeof p.pattern === "string" ? p.pattern : undefined,
      hidden: p.hidden === true,
    });
  }
  return out;
}

/** @param {unknown} o @returns {{ value: unknown, label: string }} */
function toOption(o) {
  if (isPlainObject(o)) {
    return { value: o.value, label: String(o.label ?? o.value ?? "") };
  }
  return { value: o, label: String(o) };
}

/**
 * Converts a raw (form or JSON) value to the parameter's type. Empty strings become undefined.
 * @param {ParameterDef} def
 * @param {unknown} raw
 * @returns {unknown}
 */
export function coerceParam(def, raw) {
  if (raw === undefined || raw === null || raw === "") return undefined;
  switch (def.type) {
    case "number": {
      const n = typeof raw === "number" ? raw : Number(String(raw).replace(",", "."));
      return Number.isFinite(n) ? n : undefined;
    }
    case "boolean":
      return raw === true || raw === "true" || raw === "on" || raw === 1 || raw === "1";
    case "date": {
      if (raw instanceof Date) {
        return Number.isNaN(raw.getTime()) ? undefined : raw.toISOString().slice(0, 10);
      }
      const s = String(raw).trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
      const m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
      if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      return undefined;
    }
    case "multiselect": {
      const arr = Array.isArray(raw)
        ? raw
        : String(raw).split(",").map((s) => s.trim()).filter(Boolean);
      return arr.length ? arr : undefined;
    }
    default:
      return typeof raw === "string" ? raw : String(raw);
  }
}

/**
 * Initial values: provided values win over defaults; everything is coerced.
 * @param {ParameterDef[]} defs
 * @param {Record<string, unknown>} [provided]
 * @returns {Record<string, unknown>}
 */
export function initialParams(defs, provided = {}) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const d of defs) {
    const v = coerceParam(d, provided[d.name] !== undefined ? provided[d.name] : d.default);
    if (v !== undefined) out[d.name] = v;
  }
  return out;
}

/**
 * Names of required parameters that have no value.
 * @param {ParameterDef[]} defs
 * @param {Record<string, unknown>} values
 */
export function missingRequired(defs, values) {
  return defs.filter((d) =>
    d.required &&
    (values[d.name] === undefined || values[d.name] === "" ||
      (Array.isArray(values[d.name]) && !(/** @type {unknown[]} */ (values[d.name])).length))
  ).map((d) => d.name);
}

/**
 * Choices for select/multiselect parameters: static `options`, or distinct values of a field
 * (`optionsFrom.field`) over the given rows, or rows of a resolved datasource with value/label fields.
 * @param {ParameterDef} def
 * @param {Record<string, unknown>[]} rows
 * @param {Record<string, unknown>[]} [sourceRows] Rows fetched for optionsFrom.datasource.
 * @returns {{ value: unknown, label: string }[]}
 */
export function parameterOptions(def, rows, sourceRows) {
  if (def.options) return def.options;
  const from = def.optionsFrom;
  if (!from) return [];
  if (from.datasource && sourceRows) {
    const vf = from.valueField ?? "value";
    const lf = from.labelField ?? vf;
    return sourceRows.filter(isPlainObject).map((r) => ({
      value: getPath(r, vf),
      label: String(getPath(r, lf) ?? getPath(r, vf) ?? ""),
    }));
  }
  if (from.field) {
    const field = from.field;
    const seen = new Map();
    for (const r of rows) {
      if (!isPlainObject(r)) continue;
      const v = getPath(r, field);
      if (v === undefined || v === null || v === "") continue;
      const k = typeof v === "object" ? JSON.stringify(v) : String(v);
      if (!seen.has(k)) seen.set(k, { value: v, label: String(v) });
    }
    return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label, "tr"));
  }
  return [];
}

/**
 * Header lines `label: value` for the parameters that have a value.
 * @param {ParameterDef[]} defs
 * @param {Record<string, unknown>} values
 * @param {{ locale?: string }} [opts]
 * @returns {{ label: string, value: string }[]}
 */
export function parametersSummary(defs, values, opts = {}) {
  const t = translator(MESSAGES, opts.locale ?? DEFAULT_LOCALE);
  /** @type {{ label: string, value: string }[]} */
  const out = [];
  for (const d of defs) {
    if (d.hidden) continue;
    const v = values[d.name];
    if (v === undefined || v === null || v === "") continue;
    const options = d.options ?? [];
    const labelOf = (/** @type {unknown} */ x) =>
      options.find((o) => o.value === x)?.label ?? String(x);
    let text;
    if (Array.isArray(v)) text = v.map(labelOf).join(", ");
    else if (d.type === "date") text = formatValue(v, "date", { locale: opts.locale });
    else if (d.type === "number") text = formatValue(v, "number", { locale: opts.locale });
    else if (d.type === "boolean") text = v ? t("yes") : t("no");
    else text = labelOf(v);
    out.push({ label: d.label, value: text });
  }
  return out;
}
