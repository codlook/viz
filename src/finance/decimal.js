// Decimal foundation of the finance module. Wraps the vendored decimal.js (MIT) in a private
// clone so library configuration never leaks into the host application's Decimal instances, and
// gives every other finance file one place to coerce, round and compare money values.
//
// Rules (see docs/finance): money is never a JavaScript Number during calculation; rounding is
// explicit (scale + mode) and happens at the boundaries defined by each function; null and empty
// values stay null instead of silently becoming 0 unless a function documents otherwise.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { isDecimalLike } from "../core/format.js";
import { vendorUrl } from "../core/vendor.js";

/**
 * Subset of the decimal.js instance API used by Codlook Chart.
 * @typedef {Object} Dec
 * @property {(v: DecInput) => Dec} plus
 * @property {(v: DecInput) => Dec} minus
 * @property {(v: DecInput) => Dec} times
 * @property {(v: DecInput) => Dec} div
 * @property {(v: DecInput) => Dec} mod
 * @property {(v: DecInput) => Dec} pow
 * @property {() => Dec} abs
 * @property {() => Dec} neg
 * @property {() => Dec} sqrt
 * @property {(dp: number, rm?: number) => Dec} toDecimalPlaces
 * @property {(dp?: number, rm?: number) => string} toFixed
 * @property {() => number} toNumber
 * @property {() => string} toString
 * @property {() => number} decimalPlaces
 * @property {(v: DecInput) => number} cmp
 * @property {(v: DecInput) => boolean} eq
 * @property {(v: DecInput) => boolean} lt
 * @property {(v: DecInput) => boolean} lte
 * @property {(v: DecInput) => boolean} gt
 * @property {(v: DecInput) => boolean} gte
 * @property {() => boolean} isZero
 * @property {() => boolean} isNeg
 * @property {() => boolean} isPos
 * @property {() => boolean} isNaN
 * @property {() => boolean} isFinite
 * @property {() => boolean} isInt
 */

/** @typedef {Dec|number|string|bigint} DecInput */
/** @typedef {DecInput|null|undefined|boolean|{ toFixed: () => string, toNumber: () => number }} MoneyInput */

/**
 * @typedef {Object} DecConstructor
 * @property {new (v: DecInput) => Dec} prototype
 * @property {(v: DecInput) => Dec} [call]
 * @property {(cfg: Record<string, unknown>) => DecConstructor} clone
 * @property {(cfg: Record<string, unknown>) => DecConstructor} set
 * @property {(...v: DecInput[]) => Dec} max
 * @property {(...v: DecInput[]) => Dec} min
 * @property {(...v: DecInput[]) => Dec} sum
 * @property {number} precision
 * @property {number} rounding
 */

const mod = await import(vendorUrl("decimal.js/decimal.mjs"));
/** @type {any} */
const Base = mod.default ?? mod.Decimal;

/**
 * Rounding modes by name. `halfUp` rounds ties away from zero (Turkish accounting practice and
 * the usual expectation for invoices); `halfEven` is banker's rounding.
 */
export const ROUNDING_MODES = Object.freeze({
  up: 0,
  down: 1,
  ceil: 2,
  floor: 3,
  halfUp: 4,
  halfDown: 5,
  halfEven: 6,
  halfCeil: 7,
  halfFloor: 8,
});

/** @typedef {keyof typeof ROUNDING_MODES} RoundingMode */
/** @typedef {{ scale?: number, rounding?: RoundingMode }} RoundOptions */

/** @type {{ precision: number, rounding: RoundingMode, scale: number }} */
const config = { precision: 34, rounding: "halfUp", scale: 2 };

/** Private Decimal class: 34 significant digits, plain (non-exponential) string output. */
export const Decimal = /** @type {any} */ (Base.clone({
  precision: config.precision,
  rounding: ROUNDING_MODES[config.rounding],
  toExpNeg: -9e15,
  toExpPos: 9e15,
}));

/**
 * Changes the global finance configuration. `precision` is the number of significant digits
 * carried through intermediate results, `scale` the default number of decimal places money is
 * rounded to, `rounding` the default rounding mode.
 * @param {{ precision?: number, rounding?: RoundingMode, scale?: number }} next
 */
export function configure(next) {
  if (next.rounding !== undefined && !(next.rounding in ROUNDING_MODES)) {
    throw new CodlookChartError(
      ErrorCodes.INVALID_AMOUNT,
      `Unknown rounding mode "${next.rounding}"`,
      { details: { modes: Object.keys(ROUNDING_MODES) } },
    );
  }
  if (next.precision !== undefined) {
    if (!Number.isInteger(next.precision) || next.precision < 1 || next.precision > 1000) {
      throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Invalid precision ${next.precision}`);
    }
    config.precision = next.precision;
  }
  if (next.scale !== undefined) {
    if (!Number.isInteger(next.scale) || next.scale < 0 || next.scale > 20) {
      throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Invalid scale ${next.scale}`);
    }
    config.scale = next.scale;
  }
  if (next.rounding !== undefined) config.rounding = next.rounding;
  Decimal.set({ precision: config.precision, rounding: ROUNDING_MODES[config.rounding] });
}

/** @returns {{ precision: number, rounding: RoundingMode, scale: number }} */
export function getConfig() {
  return { ...config };
}

/** @param {RoundingMode|undefined} mode */
export function roundingCode(mode) {
  const name = mode ?? config.rounding;
  const code = ROUNDING_MODES[name];
  if (code === undefined) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Unknown rounding mode "${name}"`);
  }
  return code;
}

/** @param {unknown} v @returns {v is Dec} */
export function isDecimal(v) {
  return v instanceof Decimal;
}

/**
 * Normalizes a human-entered numeric string to the canonical `-1234.56` form.
 * Rule (same as core `parseNumber`): when the last comma comes after the last dot the string is
 * read as Turkish (`1.234,56`), otherwise commas are thousands separators (`1,234.56`).
 * Accounting negatives `(1.234,56)`, currency symbols and whitespace are accepted.
 * @param {string} input
 * @returns {string|null} Canonical string or null when nothing numeric is left.
 */
export function normalizeNumeric(input) {
  let s = input.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[\s\u00a0₺$€£¥]|TL|TRY|USD|EUR|GBP/gi, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  if (!/^\d*(\.\d*)?$/.test(s) || !/\d/.test(s)) return null;
  if (s.startsWith(".")) s = "0" + s;
  if (s.endsWith(".")) s = s.slice(0, -1);
  return (negative ? "-" : "") + s;
}

/**
 * Converts any supported input to a Decimal. Empty values (`null`, `undefined`, `""`) return
 * null. Strings that are not numeric throw INVALID_AMOUNT; use `parseDecimal` for a lenient
 * variant.
 * @param {unknown} v
 * @returns {Dec|null}
 */
export function toDecimal(v) {
  const d = coerce(v);
  if (d === undefined) {
    throw new CodlookChartError(ErrorCodes.INVALID_AMOUNT, `Not a numeric value: ${describe(v)}`, {
      details: { value: v },
    });
  }
  return d;
}

/**
 * Lenient conversion for data pipelines: anything that is not numeric becomes null, matching how
 * core aggregators skip unparsable cells.
 * @param {unknown} v
 * @returns {Dec|null}
 */
export function parseDecimal(v) {
  const d = coerce(v);
  return d === undefined ? null : d;
}

/**
 * @param {unknown} v
 * @returns {Dec|null|undefined} undefined marks "not numeric".
 */
function coerce(v) {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Decimal) return /** @type {Dec} */ (v);
  if (typeof v === "number") return Number.isFinite(v) ? new Decimal(v) : undefined;
  if (typeof v === "bigint") return new Decimal(v.toString());
  if (typeof v === "boolean") return new Decimal(v ? 1 : 0);
  if (isDecimalLike(v)) return new Decimal(v.toFixed());
  if (typeof v === "string") {
    // Fast path for canonical JSON/API strings such as "1234.56"; everything else is normalized.
    if (CANONICAL.test(v)) return new Decimal(v);
    const n = normalizeNumeric(v);
    return n === null ? undefined : new Decimal(n);
  }
  return undefined;
}

const CANONICAL = /^-?\d{1,15}(\.\d{1,15})?$/;

/** @param {unknown} v */
function describe(v) {
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "object") return v === null ? "null" : Object.prototype.toString.call(v);
  return String(v);
}

/**
 * Rounds to `scale` decimal places with the given (or configured) rounding mode.
 * @param {unknown} v
 * @param {RoundOptions} [opts]
 * @returns {Dec|null}
 */
export function round(v, opts = {}) {
  const d = toDecimal(v);
  if (d === null) return null;
  return d.toDecimalPlaces(opts.scale ?? config.scale, roundingCode(opts.rounding));
}

/**
 * Shorthand for `round(v, { scale, rounding })`.
 * @param {unknown} v
 * @param {number} scale
 * @param {RoundingMode} [rounding]
 */
export function roundTo(v, scale, rounding) {
  return round(v, { scale, rounding });
}

/**
 * Fixed decimal string (`"1234.50"`) for storage and exact comparison; null stays null.
 * @param {unknown} v
 * @param {number} [scale]
 */
export function fixed(v, scale = config.scale) {
  const d = toDecimal(v);
  return d === null ? null : d.toFixed(scale, roundingCode(undefined));
}

/**
 * Converts to a Number for charting and other display-only uses. Never use the result for
 * further money arithmetic.
 * @param {unknown} v
 */
export function toNumber(v) {
  const d = toDecimal(v);
  return d === null ? null : d.toNumber();
}

/** Fresh zero. */
export const zero = () => new Decimal(0);

/**
 * Three-way comparison; null sorts before every number.
 * @param {unknown} a
 * @param {unknown} b
 */
export function compare(a, b) {
  const da = toDecimal(a);
  const db = toDecimal(b);
  if (da === null && db === null) return 0;
  if (da === null) return -1;
  if (db === null) return 1;
  return da.cmp(db);
}

/** @param {unknown} v */
export function isZero(v) {
  const d = toDecimal(v);
  return d === null ? false : d.isZero();
}

/** @param {unknown} v */
export function isNegative(v) {
  const d = toDecimal(v);
  return d === null ? false : d.isNeg() && !d.isZero();
}

/**
 * -1, 0, 1 or null.
 * @param {unknown} v
 */
export function sign(v) {
  const d = toDecimal(v);
  return d === null ? null : d.isZero() ? 0 : d.isNeg() ? -1 : 1;
}

/** @param {unknown} v */
export function abs(v) {
  const d = toDecimal(v);
  return d === null ? null : d.abs();
}

/** @param {unknown} v */
export function negate(v) {
  const d = toDecimal(v);
  return d === null ? null : d.neg();
}

/**
 * Largest of the non-null inputs, or null when all are null.
 * @param {...unknown} values
 */
export function max(...values) {
  return values.map(toDecimal).reduce(
    (m, d) => (d === null ? m : m === null || d.gt(m) ? d : m),
    /** @type {Dec|null} */ (null),
  );
}

/**
 * Smallest of the non-null inputs, or null when all are null.
 * @param {...unknown} values
 */
export function min(...values) {
  return values.map(toDecimal).reduce(
    (m, d) => (d === null ? m : m === null || d.lt(m) ? d : m),
    /** @type {Dec|null} */ (null),
  );
}
