// Shared HTTP plumbing for the rest and graphql adapters: URL building, auth providers,
// timeout + retry policy, response parsing, response mapping, request de-duplication and a
// small TTL cache. Nothing here knows about components; everything is injectable for tests.

import { registerCacheClearer } from "../core/cache.js";
import { joinShared, startShared } from "../core/shared.js";
import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { evalExpression } from "../core/expression/evaluator.js";
import { assertRequestUrl } from "../core/sanitize.js";
import { getPath, isPlainObject, isSafeKey } from "../core/safe.js";
import { parseCsv } from "../core/data/csv.js";
export { parseCsv };

/** @typedef {import("../core/context.js").RenderContext} RenderContext */

/**
 * Auth providers live in `render()` options, never in the JSON spec. Forms:
 * - function returning (a promise of) a header map;
 * - `{ type: "bearer", token }`;
 * - `{ type: "apiKey", key, name?: "X-API-Key", in?: "header"|"query" }`;
 * - `{ type: "basic", username, password }`;
 * - `{ type: "custom", headers?, query? }`;
 * - a map of named providers, selected by the spec's `auth: "<name>"`.
 * @typedef {Record<string, unknown>|((spec: Record<string, unknown>) => Record<string, string>|Promise<Record<string, string>>)} AuthProvider
 */

/**
 * @typedef {Object} RetryPolicy
 * @property {number} [attempts] Total attempts including the first. Default 3.
 * @property {number} [delay] First back-off delay in ms. Default 300.
 * @property {number} [factor] Exponential factor. Default 2.
 * @property {number} [maxDelay] Cap for a single delay. Default 10000.
 * @property {number[]} [statuses] Retryable HTTP statuses. Default 408, 425, 429, 500, 502, 503, 504.
 * @property {string[]} [methods] Methods that may be retried. Default GET, HEAD, OPTIONS.
 * @property {boolean} [always] Retry regardless of method (for idempotent POSTs such as GraphQL queries).
 */

/**
 * @typedef {Object} FetchPolicy
 * @property {number} [timeout] Milliseconds; 0 disables. Default 30000.
 * @property {RetryPolicy|false} [retry]
 * @property {AbortSignal} [signal]
 * @property {typeof fetch} [fetchImpl]
 * @property {(info: { attempt: number, delay: number, status?: number, error?: unknown }) => void} [onRetry]
 * @property {(ms: number) => Promise<void>} [sleep] Injectable for tests.
 */

/**
 * @typedef {Object} MappingSpec
 * @property {string} [items] Path to the row array. Supports `[]` to flatten nested arrays
 *   (e.g. `data.users.edges[].node`). Default: the payload itself when it is an array, else the
 *   first array found under `data`, `items`, `results`, `rows`, `records`, `value`.
 * @property {string} [total] Path to the total row count.
 * @property {string} [cursor] Path to the next-page cursor.
 * @property {string} [hasMore] Path to a boolean "more pages" flag.
 * @property {Record<string, string>} [fields] Output field → path inside each item (nested data mapping).
 * @property {boolean} [keepFields] Keep the original item fields next to mapped ones. Default false when `fields` given.
 * @property {string} [transform] Expression evaluated per row (`row` and its fields in scope); the result replaces the row when it is an object, and drops it when it is `null`/`false`.
 */

const DEFAULT_RETRY_STATUSES = [408, 425, 429, 500, 502, 503, 504];
const DEFAULT_RETRY_METHODS = ["GET", "HEAD", "OPTIONS"];
const DEFAULT_TIMEOUT = 30000;
const ITEM_KEYS = ["data", "items", "results", "rows", "records", "value"];

/** @param {number} ms */
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {unknown} v
 * @returns {string|null}
 */
function paramText(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/**
 * Builds an absolute http(s) URL from a spec URL, query params and an optional base.
 * Relative URLs resolve against `baseUrl`, then the page origin; without either they fail.
 * @param {string} url
 * @param {Record<string, unknown>} [params]
 * @param {string} [baseUrl]
 * @returns {URL}
 */
export function buildUrl(url, params, baseUrl) {
  const raw = String(url ?? "").trim();
  assertRequestUrl(raw, "$.datasource.url");
  const pageHref = typeof globalThis.location?.href === "string" ? globalThis.location.href : "";
  const base = baseUrl ?? pageHref ?? undefined;
  /** @type {URL} */
  let out;
  try {
    out = /^https?:/i.test(raw) ? new URL(raw) : new URL(raw, base || undefined);
  } catch {
    throw new CodlookChartError(
      ErrorCodes.DATASOURCE_FAILED,
      base ? `Invalid URL "${raw}"` : `Relative URL "${raw}" needs options.baseUrl`,
      { path: "$.datasource.url" },
    );
  }
  if (!/^https?:$/.test(out.protocol)) {
    throw new CodlookChartError(ErrorCodes.UNSAFE_URL, `URL not allowed: ${out.href}`, {
      path: "$.datasource.url",
    });
  }
  appendParams(out.searchParams, params);
  return out;
}

/**
 * Appends params; arrays repeat the key, null/undefined are skipped.
 * @param {URLSearchParams} target
 * @param {Record<string, unknown>} [params]
 */
export function appendParams(target, params) {
  if (!isPlainObject(params)) return;
  for (const [key, value] of Object.entries(params)) {
    if (!isSafeKey(key)) continue;
    if (Array.isArray(value)) {
      for (const v of value) {
        const t = paramText(v);
        if (t !== null) target.append(key, t);
      }
      continue;
    }
    const t = paramText(value);
    if (t !== null) target.set(key, t);
  }
}

/**
 * Resolves the auth provider for a datasource spec into headers and query params.
 * Secrets found inside the spec itself are rejected so they never ship in JSON definitions.
 * @param {Record<string, unknown>} spec
 * @param {RenderContext|{ options?: Record<string, unknown> }|undefined} ctx
 * @returns {Promise<{ headers: Record<string, string>, query: Record<string, string> }>}
 */
export async function resolveAuth(spec, ctx) {
  /** @type {{ headers: Record<string, string>, query: Record<string, string> }} */
  const out = { headers: {}, query: {} };
  const declared = spec.auth;
  if (declared === false || declared === "none") return out;
  if (isPlainObject(declared)) {
    for (const secret of ["token", "key", "password", "secret", "apiKey"]) {
      if (secret in declared) {
        throw new CodlookChartError(
          ErrorCodes.SCHEMA_INVALID,
          `datasource.auth.${secret} must not be in the spec; pass credentials via render options.auth`,
          { path: "$.datasource.auth" },
        );
      }
    }
  }
  /** @type {unknown} */
  let provider = ctx?.options?.auth;
  if (typeof declared === "string" && declared !== "default") {
    if (!isPlainObject(provider) || !(declared in provider)) {
      throw new CodlookChartError(
        ErrorCodes.DATASOURCE_FAILED,
        `No auth provider named "${declared}" in render options.auth`,
        { path: "$.datasource.auth" },
      );
    }
    provider = /** @type {Record<string, unknown>} */ (provider)[declared];
  } else if (
    isPlainObject(provider) && typeof provider.type !== "string" && !("headers" in provider)
  ) {
    // A map of named providers: use "default" when present.
    provider = "default" in provider ? provider.default : undefined;
  }
  if (!provider) return out;
  if (typeof provider === "function") {
    const headers = await provider(spec);
    if (isPlainObject(headers)) Object.assign(out.headers, stringMap(headers));
    return out;
  }
  if (!isPlainObject(provider)) return out;
  const type = typeof provider.type === "string" ? provider.type : "custom";
  switch (type) {
    case "bearer":
      if (provider.token) out.headers.Authorization = `Bearer ${String(provider.token)}`;
      break;
    case "apiKey": {
      const name = typeof provider.name === "string" ? provider.name : "X-API-Key";
      const key = String(provider.key ?? "");
      if (provider.in === "query") out.query[name] = key;
      else out.headers[name] = key;
      break;
    }
    case "basic": {
      const pair = `${String(provider.username ?? "")}:${String(provider.password ?? "")}`;
      out.headers.Authorization = `Basic ${toBase64(pair)}`;
      break;
    }
    default:
      if (isPlainObject(provider.headers)) Object.assign(out.headers, stringMap(provider.headers));
      if (isPlainObject(provider.query)) Object.assign(out.query, stringMap(provider.query));
  }
  return out;
}

/** @param {string} s */
function toBase64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * @param {Record<string, unknown>} obj
 * @returns {Record<string, string>}
 */
export function stringMap(obj) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && v !== undefined && isSafeKey(k)) out[k] = String(v);
  }
  return out;
}

/**
 * @param {RetryPolicy|false|undefined} retry
 * @returns {Required<Omit<RetryPolicy, "always">> & { always: boolean }}
 */
export function normalizeRetry(retry) {
  const r = retry === false ? { attempts: 1 } : (retry ?? {});
  return {
    attempts: Math.max(1, Math.floor(r.attempts ?? 3)),
    delay: Math.max(0, r.delay ?? 300),
    factor: r.factor ?? 2,
    maxDelay: r.maxDelay ?? 10000,
    statuses: r.statuses ?? DEFAULT_RETRY_STATUSES,
    methods: (r.methods ?? DEFAULT_RETRY_METHODS).map((m) => m.toUpperCase()),
    always: r.always === true,
  };
}

/**
 * Combines the caller's signal with a timeout. Returns the signal and a cleanup function.
 * @param {AbortSignal|undefined} signal
 * @param {number} timeout
 * @returns {{ signal: AbortSignal, cleanup: () => void, timedOut: () => boolean }}
 */
export function withTimeout(signal, timeout) {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  const timer = timeout > 0
    ? setTimeout(() => {
      timedOut = true;
      controller.abort(new DOMException(`Request timed out after ${timeout} ms`, "TimeoutError"));
    }, timeout)
    : null;
  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    },
    timedOut: () => timedOut,
  };
}

/** @param {unknown} err */
export function isAbortError(err) {
  return err instanceof Error && err.name === "AbortError";
}

/**
 * Parses a Retry-After header (seconds or HTTP date) into milliseconds, or null.
 * @param {Response} res
 */
function retryAfterMs(res) {
  const h = res.headers.get("retry-after");
  if (!h) return null;
  const secs = Number(h);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const at = Date.parse(h);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : null;
}

/**
 * fetch() with timeout, exponential back-off retry and Codlook Chart errors. Resolves with a
 * successful Response; throws DATASOURCE_FAILED (status, url and body excerpt in `details`)
 * after the last attempt, or rethrows the caller's AbortError untouched.
 * @param {string|URL} url
 * @param {RequestInit} init
 * @param {FetchPolicy} [policy]
 * @returns {Promise<Response>}
 */
export async function fetchWithPolicy(url, init, policy = {}) {
  const fetchImpl = policy.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new CodlookChartError(ErrorCodes.DATASOURCE_FAILED, "fetch is not available");
  }
  const retry = normalizeRetry(policy.retry);
  const timeout = policy.timeout ?? DEFAULT_TIMEOUT;
  const sleep = policy.sleep ?? defaultSleep;
  const method = String(init.method ?? "GET").toUpperCase();
  const canRetry = retry.always || retry.methods.includes(method);
  const href = String(url);
  let delay = retry.delay;
  /** @type {unknown} */
  let lastError;
  for (let attempt = 1; attempt <= retry.attempts; attempt++) {
    if (policy.signal?.aborted) {
      throw policy.signal.reason ?? new DOMException("Aborted", "AbortError");
    }
    const t = withTimeout(policy.signal, timeout);
    /** @type {Response|undefined} */
    let res;
    try {
      res = await fetchImpl(href, { ...init, signal: t.signal });
    } catch (err) {
      t.cleanup();
      if (isAbortError(err) && !t.timedOut()) throw err; // caller cancelled
      lastError = t.timedOut()
        ? new CodlookChartError(
          ErrorCodes.DATASOURCE_FAILED,
          `Request timed out after ${timeout} ms`,
          {
            details: { url: href, reason: "timeout", attempt },
          },
        )
        : new CodlookChartError(
          ErrorCodes.DATASOURCE_FAILED,
          `Network error: ${err instanceof Error ? err.message : String(err)}`,
          { details: { url: href, reason: "network", attempt }, cause: err },
        );
      if (!canRetry || attempt === retry.attempts) throw lastError;
      policy.onRetry?.({ attempt, delay, error: err });
      await sleep(delay);
      delay = Math.min(retry.maxDelay, delay * retry.factor);
      continue;
    }
    t.cleanup();
    if (res.ok) return res;
    const retryable = canRetry && attempt < retry.attempts && retry.statuses.includes(res.status);
    if (!retryable) {
      const body = await res.text().catch(() => "");
      throw new CodlookChartError(
        ErrorCodes.DATASOURCE_FAILED,
        `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""} for ${method} ${href}`,
        { details: { url: href, status: res.status, body: body.slice(0, 2000), attempt } },
      );
    }
    await res.body?.cancel().catch(() => {});
    const wait = retryAfterMs(res) ?? delay;
    policy.onRetry?.({ attempt, delay: wait, status: res.status });
    await sleep(Math.min(retry.maxDelay, wait));
    delay = Math.min(retry.maxDelay, delay * retry.factor);
  }
  throw lastError instanceof Error
    ? lastError
    : new CodlookChartError(ErrorCodes.DATASOURCE_FAILED, `Request failed: ${href}`);
}

/**
 * Reads a response body as json (default), text or csv (auto-detected delimiter, header row).
 * @param {Response} res
 * @param {"json"|"text"|"csv"|"auto"} [type]
 * @returns {Promise<unknown>}
 */
export async function parseBody(res, type = "auto") {
  const ct = res.headers.get("content-type") ?? "";
  const kind = type === "auto"
    ? (ct.includes("csv") ? "csv" : ct.includes("json") || !ct.includes("text/") ? "json" : "text")
    : type;
  const text = await res.text();
  if (kind === "text") return text;
  if (kind === "csv") return parseCsv(text);
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new CodlookChartError(ErrorCodes.DATASOURCE_FAILED, "Response is not valid JSON", {
      details: { url: res.url, body: text.slice(0, 200) },
    });
  }
}

/**
 * Resolves a path that may contain `[]` segments, flattening arrays at each one.
 * `data.users.edges[].node` → every edge's node.
 * @param {unknown} obj
 * @param {string} path
 * @returns {unknown}
 */
export function getDeep(obj, path) {
  const idx = path.indexOf("[]");
  if (idx === -1) return getPath(obj, path);
  const head = path.slice(0, idx).replace(/\.$/, "");
  const tail = path.slice(idx + 2).replace(/^\./, "");
  const arr = head ? getPath(obj, head) : obj;
  if (!Array.isArray(arr)) return undefined;
  /** @type {unknown[]} */
  const out = [];
  for (const item of arr) {
    const v = tail ? getDeep(item, tail) : item;
    if (Array.isArray(v) && tail.includes("[]")) out.push(...v);
    else if (v !== undefined) out.push(v);
  }
  return out;
}

/**
 * Finds the row array in a payload without an explicit `items` path.
 * @param {unknown} payload
 * @returns {unknown[]}
 */
export function guessItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (!isPlainObject(payload)) return [];
  for (const key of ITEM_KEYS) {
    const v = payload[key];
    if (Array.isArray(v)) return v;
    if (isPlainObject(v)) {
      const inner = guessItems(v);
      if (inner.length || Object.values(v).some(Array.isArray)) return inner;
    }
  }
  const arrays = Object.values(payload).filter(Array.isArray);
  return arrays.length === 1 ? /** @type {unknown[]} */ (arrays[0]) : [];
}

/**
 * Applies a mapping spec to a parsed payload.
 * @param {unknown} payload
 * @param {MappingSpec|undefined} mapping
 * @param {Record<string, unknown>} [scope]
 * @returns {{ rows: Record<string, unknown>[], total?: number, cursor?: string|null, hasMore?: boolean }}
 */
export function applyMapping(payload, mapping, scope = {}) {
  const m = mapping ?? {};
  const itemsRaw = m.items
    ? getDeep(payload, m.items)
    : Array.isArray(payload) || isPlainObject(payload)
    ? guessItems(payload)
    : payload;
  const items = Array.isArray(itemsRaw)
    ? itemsRaw
    : itemsRaw === undefined || itemsRaw === null
    ? []
    : [itemsRaw];
  /** @type {Record<string, unknown>[]} */
  let rows = items.map((item) => (isPlainObject(item) ? item : { value: item }));
  if (m.fields && isPlainObject(m.fields)) {
    const fields = Object.entries(m.fields);
    rows = rows.map((row) => {
      /** @type {Record<string, unknown>} */
      const out = m.keepFields ? { ...row } : {};
      for (const [name, path] of fields) {
        if (isSafeKey(name)) out[name] = getDeep(row, String(path)) ?? null;
      }
      return out;
    });
  }
  if (typeof m.transform === "string" && m.transform.trim()) {
    const expr = m.transform;
    /** @type {Record<string, unknown>[]} */
    const next = [];
    for (const row of rows) {
      const v = evalExpression(expr, { ...scope, ...row, row });
      if (v === null || v === false || v === undefined) continue;
      next.push(isPlainObject(v) ? v : row);
    }
    rows = next;
  }
  /** @type {{ rows: Record<string, unknown>[], total?: number, cursor?: string|null, hasMore?: boolean }} */
  const out = { rows };
  if (m.total) {
    const t = Number(getPath(payload, m.total));
    if (Number.isFinite(t)) out.total = t;
  }
  if (m.cursor) {
    const c = getPath(payload, m.cursor);
    out.cursor = c === undefined || c === null || c === "" ? null : String(c);
  }
  if (m.hasMore) out.hasMore = Boolean(getPath(payload, m.hasMore));
  return out;
}

/* ----------------------------- de-duplication and cache ----------------------------- */

/** @type {Map<string, { expires: number, value: unknown }>} */
const cache = new Map();

/**
 * Stable key for a request: method, URL, body and auth-relevant headers.
 * @param {string} method
 * @param {string} url
 * @param {unknown} body
 * @param {Record<string, string>} headers
 */
export function requestKey(method, url, body, headers) {
  const h = Object.entries(headers).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify([method, url, body ?? null, h]);
}

/** @type {Map<string, import("../core/shared.js").SharedWork<unknown>>} */
const shared = new Map();

/**
 * Runs `work` once per key at a time (concurrent callers share the promise) and caches the
 * result for `ttl` ms when `ttl > 0`. Each caller may pass its own signal: the underlying
 * request is aborted only when every caller has aborted, and an aborting caller gets its own
 * AbortError without disturbing the others.
 * @template T
 * @param {string} key
 * @param {number} ttl
 * @param {(signal: AbortSignal) => Promise<T>} work
 * @param {AbortSignal} [signal]
 * @returns {Promise<T>}
 */
export function dedupe(key, ttl, work, signal) {
  const hit = ttl > 0 ? cache.get(key) : undefined;
  if (hit && hit.expires > Date.now()) return Promise.resolve(/** @type {T} */ (hit.value));
  if (hit) cache.delete(key);
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
  }
  let entry = shared.get(key);
  if (!entry) {
    const created = startShared((sig) =>
      work(sig).then((value) => {
        shared.delete(key);
        if (ttl > 0) cache.set(key, { expires: Date.now() + ttl, value });
        return /** @type {unknown} */ (value);
      }, (err) => {
        shared.delete(key);
        throw err;
      })
    );
    shared.set(key, created);
    entry = created;
  }
  return /** @type {Promise<T>} */ (joinShared(entry, signal));
}

/** Clears the response cache (all entries, or those whose key contains `match`). */
export function clearRequestCache(match = "") {
  for (const key of [...cache.keys()]) if (!match || key.includes(match)) cache.delete(key);
}
registerCacheClearer(clearRequestCache);

/** @param {unknown} v */
export function cacheTtl(v) {
  if (typeof v === "number") return Math.max(0, v);
  if (isPlainObject(v) && typeof v.ttl === "number") return Math.max(0, v.ttl);
  return 0;
}
