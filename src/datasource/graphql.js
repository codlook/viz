// graphql datasource adapter: POST { query, variables, operationName }, custom headers, auth
// providers, timeout/retry (queries only unless retry.always), GraphQL `errors` handling,
// Relay-style connection mapping (edges/node/pageInfo), cursor/offset/page pagination and
// nested data mapping through the shared mapping spec.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { getPath, isPlainObject } from "../core/safe.js";
import {
  applyMapping,
  buildUrl,
  cacheTtl,
  dedupe,
  fetchWithPolicy,
  parseBody,
  requestKey,
  resolveAuth,
  stringMap,
} from "./http.js";
import { loadPages, normalizePagination, pageParams, queryFromScope } from "./paging.js";

/** @typedef {import("../core/registry.js").DataRequest} DataRequest */

export const schema = {
  type: "object",
  required: ["url", "query"],
  properties: {
    type: { const: "graphql" },
    url: { type: "string", minLength: 1 },
    query: { type: "string", minLength: 1, description: "GraphQL document (query or mutation)." },
    variables: { type: "object" },
    operationName: { type: "string" },
    headers: { type: "object" },
    auth: { type: ["string", "boolean", "object"] },
    timeout: { type: "number", minimum: 0 },
    retry: { type: ["object", "boolean"] },
    cache: { type: ["number", "object", "boolean"] },
    refresh: { type: "number", minimum: 0 },
    connection: {
      type: "string",
      description: "Path to a Relay connection (edges/node/pageInfo).",
    },
    mapping: { type: "object" },
    pagination: { type: "object" },
    allowPartial: { type: "boolean", description: "Accept data when errors are present." },
    credentials: { type: "string", enum: ["omit", "same-origin", "include"] },
  },
};

/** Default variable names when pagination variables are not named explicitly. */
const GQL_DEFAULTS = {
  pageParam: "page",
  sizeParam: "pageSize",
  offsetParam: "offset",
  limitParam: "first",
  cursorParam: "after",
};

/** @param {string} doc */
export function isMutation(doc) {
  return /^\s*mutation\b/.test(doc.replace(/#[^\n]*/g, ""));
}

/**
 * Mapping for a Relay connection at `path`: rows are the nodes, cursor/hasMore from pageInfo,
 * total from `totalCount` when present.
 * @param {string} path
 * @param {Record<string, unknown>|undefined} mapping
 */
export function connectionMapping(path, mapping) {
  const base = path ? `data.${path}` : "data";
  return {
    items: `${base}.edges[].node`,
    cursor: `${base}.pageInfo.endCursor`,
    hasMore: `${base}.pageInfo.hasNextPage`,
    total: `${base}.totalCount`,
    ...(mapping ?? {}),
  };
}

/**
 * When no items path is given, use the single root field under `data` (or the payload's data).
 * @param {unknown} payload
 * @param {Record<string, unknown>|undefined} mapping
 */
function defaultMapping(payload, mapping) {
  if (typeof mapping?.items === "string") {
    // Documented contract: mapping paths are relative to the GraphQL `data` object.
    const under = (/** @type {unknown} */ p) =>
      typeof p === "string" && !/^data(\.|\[|$)/.test(p) ? `data.${p}` : p;
    return {
      ...mapping,
      items: under(mapping.items),
      ...(typeof mapping.total === "string" ? { total: under(mapping.total) } : {}),
    };
  }
  const data = getPath(payload, "data");
  if (isPlainObject(data)) {
    const keys = Object.keys(data);
    if (keys.length === 1) {
      const v = data[keys[0]];
      if (isPlainObject(v) && Array.isArray(v.edges)) return connectionMapping(keys[0], mapping);
      return { ...(mapping ?? {}), items: `data.${keys[0]}` };
    }
  }
  return { ...(mapping ?? {}), items: "data" };
}

/**
 * @param {DataRequest} request
 * @returns {Promise<import("../core/registry.js").DataResult>}
 */
export async function fetchGraphql({ spec, scope, signal, ctx }) {
  if (typeof spec.url !== "string" || typeof spec.query !== "string") {
    throw new CodlookChartError(
      ErrorCodes.SCHEMA_INVALID,
      "graphql datasource needs url and query",
      {
        path: "$.datasource",
      },
    );
  }
  const document = spec.query;
  const mutation = isMutation(document);
  const options = ctx?.options ?? {};
  const auth = await resolveAuth(spec, ctx);
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...stringMap(isPlainObject(spec.headers) ? spec.headers : {}),
    ...auth.headers,
  };
  const url = buildUrl(
    spec.url,
    auth.query,
    typeof options.baseUrl === "string" ? options.baseUrl : undefined,
  );
  const pgSpec = isPlainObject(spec.pagination)
    ? { ...GQL_DEFAULTS, ...spec.pagination }
    : undefined;
  const pg = normalizePagination(pgSpec);
  const query = queryFromScope(scope, pg);
  const ttl = mutation || spec.cache === false ? 0 : cacheTtl(spec.cache);
  /** @type {import("./http.js").RetryPolicy|false|undefined} */
  const retry = spec.retry === false
    ? false
    : isPlainObject(spec.retry)
    ? /** @type {any} */ ({ always: !mutation, ...spec.retry })
    : mutation
    ? false
    : { always: true };
  /** @type {import("./http.js").FetchPolicy} */
  const policy = {
    timeout: typeof spec.timeout === "number" ? spec.timeout : undefined,
    retry,
    fetchImpl: /** @type {typeof fetch|undefined} */ (options.fetch),
    onRetry: (info) => ctx?.events?.emit("retry", { url: spec.url, ...info }),
  };
  const baseMapping = typeof spec.connection === "string"
    ? connectionMapping(spec.connection, /** @type {any} */ (spec.mapping))
    : /** @type {Record<string, unknown>|undefined} */ (spec.mapping);

  /** @param {import("./paging.js").PageRequest} req */
  const loadPage = async (req) => {
    const variables = {
      ...(isPlainObject(spec.variables) ? spec.variables : {}),
      ...(pgSpec ? pageParams(pg, req, query) : {}),
    };
    /** @type {Record<string, unknown>} */
    const body = { query: document, variables };
    if (typeof spec.operationName === "string") body.operationName = spec.operationName;
    const text = JSON.stringify(body);
    /** @type {RequestInit} */
    const init = { method: "POST", headers: { ...headers }, body: text };
    if (typeof spec.credentials === "string") {
      init.credentials = /** @type {RequestCredentials} */ (spec.credentials);
    }
    const key = requestKey("POST", url.href, text, headers);
    const payload = await dedupe(key, ttl, async (sig) => {
      const res = await fetchWithPolicy(url, init, { ...policy, signal: sig });
      return parseBody(res, "json");
    }, signal);
    const errors = isPlainObject(payload) && Array.isArray(payload.errors) ? payload.errors : [];
    const hasData = isPlainObject(payload) && payload.data !== null && payload.data !== undefined;
    if (errors.length && !(spec.allowPartial && hasData)) {
      const msg = errors.map((
        e,
      ) => (isPlainObject(e) && typeof e.message === "string" ? e.message : String(e))).join("; ");
      throw new CodlookChartError(ErrorCodes.DATASOURCE_FAILED, `GraphQL error: ${msg}`, {
        details: { errors, url: url.href },
      });
    }
    const mapping = defaultMapping(payload, baseMapping);
    return { ...applyMapping(payload, /** @type {any} */ (mapping), scope), raw: payload };
  };
  return loadPages(pg, query, loadPage);
}

/** @type {import("../core/registry.js").DataSourceAdapter} */
export default { schema, fetch: fetchGraphql };
