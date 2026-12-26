// rest datasource adapter: GET/POST/PUT/PATCH/DELETE with query params, headers, auth
// providers, timeout, retry, request de-duplication, TTL cache, page/offset/cursor pagination
// (client, all, server modes) and response mapping. Tokens never come from the spec.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { isPlainObject } from "../core/safe.js";
import {
  appendParams,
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
  required: ["url"],
  properties: {
    type: { const: "rest" },
    url: { type: "string", minLength: 1 },
    method: {
      type: "string",
      enum: ["GET", "POST", "PUT", "PATCH", "DELETE", "get", "post", "put", "patch", "delete"],
    },
    params: { type: "object" },
    headers: { type: "object" },
    body: {},
    bodyType: { type: "string", enum: ["json", "form", "text"] },
    auth: { type: ["string", "boolean", "object"] },
    timeout: { type: "number", minimum: 0 },
    retry: { type: ["object", "boolean"] },
    cache: { type: ["number", "object", "boolean"] },
    refresh: { type: "number", minimum: 0, description: "Poll interval in ms for live updates." },
    responseType: { type: "string", enum: ["auto", "json", "text", "csv"] },
    pagination: { type: "object" },
    mapping: { type: "object" },
    credentials: { type: "string", enum: ["omit", "same-origin", "include"] },
  },
};

/**
 * Serialises a request body according to `bodyType`, setting content-type when absent.
 * @param {unknown} body
 * @param {string|undefined} bodyType
 * @param {Record<string, string>} headers
 * @returns {BodyInit|undefined}
 */
export function encodeBody(body, bodyType, headers) {
  if (body === undefined || body === null) return undefined;
  const has = Object.keys(headers).some((h) => h.toLowerCase() === "content-type");
  if (bodyType === "text" || typeof body === "string") {
    if (!has) headers["Content-Type"] = "text/plain;charset=UTF-8";
    return String(body);
  }
  if (bodyType === "form") {
    const p = new URLSearchParams();
    appendParams(p, isPlainObject(body) ? body : {});
    if (!has) headers["Content-Type"] = "application/x-www-form-urlencoded;charset=UTF-8";
    return p.toString();
  }
  if (!has) headers["Content-Type"] = "application/json";
  return JSON.stringify(body);
}

/**
 * @param {DataRequest} request
 * @returns {Promise<import("../core/registry.js").DataResult>}
 */
export async function fetchRest({ spec, scope, signal, ctx }) {
  if (typeof spec.url !== "string") {
    throw new CodlookChartError(ErrorCodes.SCHEMA_INVALID, "rest datasource needs a url", {
      path: "$.datasource.url",
    });
  }
  const specUrl = spec.url;
  const method = String(spec.method ?? "GET").toUpperCase();
  const options = ctx?.options ?? {};
  const auth = await resolveAuth(spec, ctx);
  const baseHeaders = {
    ...stringMap(isPlainObject(spec.headers) ? spec.headers : {}),
    ...auth.headers,
  };
  const pg = normalizePagination(spec.pagination);
  const query = queryFromScope(scope, pg);
  const ttl = spec.cache === false ? 0 : cacheTtl(spec.cache);
  const retry = spec.retry === false ? false : isPlainObject(spec.retry) ? spec.retry : undefined;
  /** @type {import("./http.js").FetchPolicy} */
  const policy = {
    timeout: typeof spec.timeout === "number" ? spec.timeout : undefined,
    retry: /** @type {any} */ (retry),
    fetchImpl: /** @type {typeof fetch|undefined} */ (options.fetch),
    onRetry: (info) => ctx?.events?.emit("retry", { url: spec.url, ...info }),
  };
  const hasPagination = isPlainObject(spec.pagination);
  const inBody = pg.in === "body";

  /** @param {import("./paging.js").PageRequest} req */
  const loadPage = async (req) => {
    const paging = hasPagination ? pageParams(pg, req, query) : {};
    const params = {
      ...(isPlainObject(spec.params) ? spec.params : {}),
      ...auth.query,
      ...(inBody ? {} : paging),
    };
    const url = buildUrl(
      specUrl,
      params,
      typeof options.baseUrl === "string" ? options.baseUrl : undefined,
    );
    const headers = { ...baseHeaders };
    /** @type {RequestInit} */
    const init = { method, headers };
    if (typeof spec.credentials === "string") {
      init.credentials = /** @type {RequestCredentials} */ (spec.credentials);
    }
    /** @type {unknown} */
    let bodyValue = spec.body;
    if (inBody) bodyValue = { ...(isPlainObject(spec.body) ? spec.body : {}), ...paging };
    if (method !== "GET" && method !== "HEAD") {
      init.body = encodeBody(
        bodyValue,
        typeof spec.bodyType === "string" ? spec.bodyType : undefined,
        headers,
      );
    }
    const key = requestKey(method, url.href, init.body ?? null, headers);
    const payload = await dedupe(key, ttl, async (sig) => {
      const res = await fetchWithPolicy(url, init, { ...policy, signal: sig });
      return parseBody(res, /** @type {any} */ (spec.responseType ?? "auto"));
    }, signal);
    return { ...applyMapping(payload, /** @type {any} */ (spec.mapping), scope), raw: payload };
  };
  return loadPages(pg, query, loadPage);
}

/** @type {import("../core/registry.js").DataSourceAdapter} */
export default { schema, fetch: fetchRest };
