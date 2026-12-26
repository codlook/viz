// Dashboard filter bar model: filter definitions → default values, option lists, date-range
// presets, active "chips", and the expression filters injected into widget pipelines so a
// filter change re-runs every widget through the core `filters` event.

import { DEFAULT_LOCALE } from "../core/format.js";
import { translate } from "../core/i18n.js";
import { isPlainObject, safeGet } from "../core/safe.js";
import { MESSAGES } from "./messages.js";

/**
 * @typedef {Object} FilterDef
 * @property {string} field
 * @property {string} [label]
 * @property {"select"|"multiselect"|"text"|"number"|"date"|"daterange"} [type]
 * @property {unknown[]} [options]
 * @property {{ datasource?: string, field?: string, label?: string }} [optionsFrom]
 * @property {unknown} [default]
 * @property {string} [placeholder]
 * @property {"eq"|"gte"|"lte"|"gt"|"lt"|"contains"} [op]
 * @property {string} [from]
 * @property {string} [to]
 * @property {boolean|string[]} [presets]
 * @property {boolean|"auto"} [apply]
 * @property {number|string} [width]
 */

/** @typedef {{ value: string, label: string }} FilterOption */

export const PRESET_NAMES = [
  "today",
  "yesterday",
  "last7",
  "last30",
  "thisMonth",
  "lastMonth",
  "thisQuarter",
  "thisYear",
  "lastYear",
];

/**
 * Display name of a date-range preset; unknown names are returned as given.
 * @param {string} name
 * @param {string} [locale]
 */
export function presetLabel(name, locale = DEFAULT_LOCALE) {
  return PRESET_NAMES.includes(name) ? translate(MESSAGES, locale, `preset.${name}`) : name;
}

/** @param {Date} d */
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${
    String(d.getDate()).padStart(2, "0")
  }`;

/**
 * Resolves a date-range preset to ISO dates (local calendar).
 * @param {string} name
 * @param {Date} [now]
 * @returns {{ from: string, to: string }|null}
 */
export function presetRange(name, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const day = (/** @type {number} */ off) => new Date(y, m, d + off);
  switch (name) {
    case "today":
      return { from: iso(now), to: iso(now) };
    case "yesterday":
      return { from: iso(day(-1)), to: iso(day(-1)) };
    case "last7":
      return { from: iso(day(-6)), to: iso(now) };
    case "last30":
      return { from: iso(day(-29)), to: iso(now) };
    case "thisMonth":
      return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) };
    case "lastMonth":
      return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case "thisQuarter": {
      const q = Math.floor(m / 3) * 3;
      return { from: iso(new Date(y, q, 1)), to: iso(new Date(y, q + 3, 0)) };
    }
    case "thisYear":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "lastYear":
      return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    default:
      return null;
  }
}

/**
 * @param {FilterDef} def
 * @returns {Required<Pick<FilterDef, "type"|"label"|"apply">> & FilterDef & { fromKey: string, toKey: string }}
 */
export function normalizeFilter(def) {
  const type = def.type ?? "select";
  return {
    ...def,
    type,
    label: def.label ?? def.field,
    apply: def.apply === undefined ? "auto" : def.apply,
    fromKey: def.from ?? `${def.field}From`,
    toKey: def.to ?? `${def.field}To`,
  };
}

/**
 * Default filter values (`filters.*` patch) from definitions. Date-range defaults may be a
 * preset name or `{ from, to }`.
 * @param {FilterDef[]} defs
 * @returns {Record<string, unknown>}
 */
export function defaultFilterValues(defs) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const raw of defs) {
    const f = normalizeFilter(raw);
    if (f.type === "daterange") {
      const d = f.default;
      const range = typeof d === "string" ? presetRange(d) : isPlainObject(d) ? d : null;
      out[f.fromKey] = range && typeof range.from === "string" ? range.from : null;
      out[f.toKey] = range && typeof range.to === "string" ? range.to : null;
      continue;
    }
    if (f.type === "multiselect") out[f.field] = Array.isArray(f.default) ? f.default : [];
    else out[f.field] = f.default === undefined ? null : f.default;
  }
  return out;
}

/**
 * Option list from static `options` (strings or {value,label}) or distinct row values.
 * @param {FilterDef} def
 * @param {Record<string, unknown>[]} [rows]
 * @returns {FilterOption[]}
 */
export function filterOptions(def, rows) {
  if (Array.isArray(def.options)) {
    return def.options.map((o) =>
      isPlainObject(o)
        ? { value: String(o.value ?? o.label ?? ""), label: String(o.label ?? o.value ?? "") }
        : { value: String(o), label: String(o) }
    );
  }
  const field = def.optionsFrom?.field ?? def.field;
  const labelField = def.optionsFrom?.label;
  /** @type {Map<string, string>} */
  const seen = new Map();
  for (const row of rows ?? []) {
    const v = safeGet(row, field);
    if (v === null || v === undefined || v === "") continue;
    const key = String(v);
    if (!seen.has(key)) seen.set(key, labelField ? String(safeGet(row, labelField) ?? key) : key);
  }
  return [...seen.entries()].map(([value, label]) => ({ value, label })).sort((a, b) =>
    a.label.localeCompare(b.label, "tr-TR")
  );
}

/**
 * Active filters as chips for display.
 * @param {FilterDef[]} defs
 * @param {Record<string, unknown>} values
 * @returns {{ key: string, field: string, label: string, text: string, clear: Record<string, unknown> }[]}
 */
export function activeChips(defs, values) {
  /** @type {{ key: string, field: string, label: string, text: string, clear: Record<string, unknown> }[]} */
  const out = [];
  for (const raw of defs) {
    const f = normalizeFilter(raw);
    if (f.type === "daterange") {
      const from = values[f.fromKey];
      const to = values[f.toKey];
      if (from || to) {
        out.push({
          key: f.field,
          field: f.field,
          label: f.label,
          text: `${from ?? "…"} – ${to ?? "…"}`,
          clear: { [f.fromKey]: null, [f.toKey]: null },
        });
      }
      continue;
    }
    const v = values[f.field];
    if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) continue;
    out.push({
      key: f.field,
      field: f.field,
      label: f.label,
      text: Array.isArray(v) ? v.map(String).join(", ") : String(v),
      clear: { [f.field]: f.type === "multiselect" ? [] : null },
    });
  }
  return out;
}

/**
 * Expression filters to inject into a widget pipeline. Each one is a no-op while the filter
 * is empty and, in "auto" mode, while the row lacks the field; so a date range does not blank
 * a widget whose rows have no date column.
 * @param {FilterDef[]} defs
 * @returns {{ expr: string }[]}
 */
export function injectedFilters(defs) {
  /** @type {{ expr: string }[]} */
  const out = [];
  for (const raw of defs) {
    const f = normalizeFilter(raw);
    if (f.apply === false) continue;
    const guard = f.apply === "auto" ? `!in("${f.field}", keys(row)) || ` : "";
    const field = `row.${f.field}`;
    switch (f.type) {
      case "multiselect":
        out.push({
          expr: `isEmpty(filters.${f.field}) || ${guard}in(string(${field}), filters.${f.field})`,
        });
        break;
      case "text":
        out.push({
          expr: `isEmpty(filters.${f.field}) || ${guard}contains(${field}, filters.${f.field})`,
        });
        break;
      case "number": {
        const op = f.op === "gte"
          ? ">="
          : f.op === "lte"
          ? "<="
          : f.op === "gt"
          ? ">"
          : f.op === "lt"
          ? "<"
          : "==";
        out.push({
          expr:
            `isNull(filters.${f.field}) || ${guard}number(${field}) ${op} number(filters.${f.field})`,
        });
        break;
      }
      case "date":
        out.push({
          expr:
            `isEmpty(filters.${f.field}) || ${guard}formatDate(${field}, "yyyy-MM-dd") == filters.${f.field}`,
        });
        break;
      case "daterange":
        out.push({
          expr:
            `isEmpty(filters.${f.fromKey}) || ${guard}formatDate(${field}, "yyyy-MM-dd") >= filters.${f.fromKey}`,
        });
        out.push({
          expr:
            `isEmpty(filters.${f.toKey}) || ${guard}formatDate(${field}, "yyyy-MM-dd") <= filters.${f.toKey}`,
        });
        break;
      default:
        out.push({
          expr:
            `isEmpty(filters.${f.field}) || ${guard}string(${field}) == string(filters.${f.field})`,
        });
    }
  }
  return out;
}

/**
 * Merges injected filters into a component spec's `filters`.
 * @param {Record<string, unknown>} spec
 * @param {{ expr: string }[]} injected
 */
export function withInjectedFilters(spec, injected) {
  if (!injected.length) return spec;
  const own = spec.filters;
  /** @type {unknown[]} */
  const and = [];
  if (Array.isArray(own)) and.push(...own);
  else if (isPlainObject(own)) and.push(own);
  and.push(...injected);
  return { ...spec, filters: { and } };
}

/**
 * Builds the `setFilters` patch for a cross-filter click: toggles the value on/off.
 * @param {FilterDef[]} defs
 * @param {string} field
 * @param {unknown} value
 * @param {Record<string, unknown>} current
 * @returns {Record<string, unknown>|null}
 */
export function crossFilterPatch(defs, field, value, current) {
  const def = defs.map(normalizeFilter).find((f) => f.field === field);
  if (value === undefined || value === null || value === "") return null;
  if (def?.type === "multiselect") {
    const list = Array.isArray(current[field]) ? current[field].map(String) : [];
    const v = String(value);
    return { [field]: list.includes(v) ? list.filter((x) => x !== v) : [...list, v] };
  }
  if (def?.type === "daterange") return null;
  const same = current[field] !== null && current[field] !== undefined &&
    String(current[field]) === String(value);
  return { [field]: same ? null : value };
}
