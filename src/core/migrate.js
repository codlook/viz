// Spec versioning. Adding fields never bumps the version; removing or re-interpreting a field
// does, and a migration step is added here so old JSON keeps working.

import { CodlookChartError, ErrorCodes } from "./errors.js";

export const CURRENT_SPEC_VERSION = 1;

/** @type {Map<number, (spec: Record<string, unknown>) => Record<string, unknown>>} */
const migrations = new Map();

/**
 * Registers a migration from `fromVersion` to `fromVersion + 1`.
 * @param {number} fromVersion
 * @param {(spec: Record<string, unknown>) => Record<string, unknown>} fn
 */
export function registerMigration(fromVersion, fn) {
  migrations.set(fromVersion, fn);
}

/**
 * Upgrades a spec to the current version. Returns a new object; input is not mutated.
 * @param {Record<string, unknown>} spec
 * @returns {Record<string, unknown>}
 */
export function migrate(spec) {
  if (spec.version !== undefined && !Number.isInteger(spec.version)) {
    throw new CodlookChartError(
      ErrorCodes.SCHEMA_INVALID,
      `Spec version must be an integer, got ${JSON.stringify(spec.version)}`,
      { path: "$.version" },
    );
  }
  let version = typeof spec.version === "number" ? spec.version : CURRENT_SPEC_VERSION;
  if (version > CURRENT_SPEC_VERSION) {
    throw new CodlookChartError(
      ErrorCodes.UNSUPPORTED_VERSION,
      `Spec version ${version} is newer than supported version ${CURRENT_SPEC_VERSION}`,
      { path: "$.version" },
    );
  }
  let out = { ...spec };
  while (version < CURRENT_SPEC_VERSION) {
    const step = migrations.get(version);
    if (!step) {
      throw new CodlookChartError(
        ErrorCodes.UNSUPPORTED_VERSION,
        `No migration from version ${version}`,
        {
          path: "$.version",
        },
      );
    }
    out = step(out);
    version++;
  }
  out.version = CURRENT_SPEC_VERSION;
  return out;
}
