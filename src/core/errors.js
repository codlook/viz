/**
 * Error type used across Codlook Chart. Every error carries a machine-readable `code`
 * and, where relevant, the JSON path of the offending spec node.
 */
export class CodlookChartError extends Error {
  /**
   * @param {string} code Machine-readable code, e.g. "SCHEMA_INVALID".
   * @param {string} message Human-readable message.
   * @param {{ path?: string, details?: unknown, cause?: unknown }} [info]
   */
  constructor(code, message, info = {}) {
    super(message, info.cause !== undefined ? { cause: info.cause } : undefined);
    this.name = "CodlookChartError";
    this.code = code;
    this.path = info.path ?? "";
    this.details = info.details;
  }

  toString() {
    return `${this.name} [${this.code}]${this.path ? ` at ${this.path}` : ""}: ${this.message}`;
  }
}

/** Error codes used by the core engine. */
export const ErrorCodes = Object.freeze({
  SCHEMA_INVALID: "SCHEMA_INVALID",
  UNSAFE_KEY: "UNSAFE_KEY",
  UNKNOWN_COMPONENT: "UNKNOWN_COMPONENT",
  UNKNOWN_DATASOURCE: "UNKNOWN_DATASOURCE",
  UNKNOWN_AGGREGATOR: "UNKNOWN_AGGREGATOR",
  UNKNOWN_FUNCTION: "UNKNOWN_FUNCTION",
  EXPRESSION_SYNTAX: "EXPRESSION_SYNTAX",
  EXPRESSION_RUNTIME: "EXPRESSION_RUNTIME",
  TARGET_NOT_FOUND: "TARGET_NOT_FOUND",
  UNSAFE_URL: "UNSAFE_URL",
  DATASOURCE_FAILED: "DATASOURCE_FAILED",
  UNSUPPORTED_VERSION: "UNSUPPORTED_VERSION",
  COMPONENT_FAILED: "COMPONENT_FAILED",
  EXPORT_FAILED: "EXPORT_FAILED",
  INVALID_AMOUNT: "INVALID_AMOUNT",
});

/**
 * Wraps an unknown thrown value in a CodlookChartError if it is not one already.
 * @param {unknown} err
 * @param {string} code
 * @param {string} [path]
 * @returns {CodlookChartError}
 */
export function toCodlookChartError(err, code, path) {
  if (err instanceof CodlookChartError) return err;
  const message = err instanceof Error ? err.message : String(err);
  return new CodlookChartError(code, message, { path, cause: err });
}
