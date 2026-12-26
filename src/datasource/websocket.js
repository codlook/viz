// websocket datasource adapter: a live row stream. `fetch` returns the initial rows (from
// `initial`) so the component renders immediately; `subscribe` opens the socket, maps every
// message to rows, merges them (append / replace / upsert), batches updates and reconnects
// with exponential back-off. The WebSocket class is injectable through render options.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { getPath, isPlainObject, safeGet } from "../core/safe.js";
import { applyMapping } from "./http.js";

/** @typedef {import("../core/registry.js").DataRequest} DataRequest */
/** @typedef {import("../core/registry.js").DataResult} DataResult */

export const schema = {
  type: "object",
  required: ["url"],
  properties: {
    type: { const: "websocket" },
    url: {
      type: "string",
      minLength: 1,
      description: "ws(s):// URL, or http(s):// which is upgraded.",
    },
    protocols: { type: ["string", "array"] },
    send: { description: "Message sent once the socket opens (object → JSON)." },
    mode: { type: "string", enum: ["append", "replace", "upsert"], default: "append" },
    key: { type: "string", description: "Row key for upsert mode." },
    maxRows: { type: "integer", minimum: 1, default: 1000 },
    throttle: { type: "number", minimum: 0, default: 100, description: "Batch window in ms." },
    mapping: { type: "object" },
    initial: { type: "array", items: { type: "object" } },
    reconnect: { type: ["object", "boolean"] },
    eventField: {
      type: "string",
      description: "Message field naming the event; `eventFilter` keeps matching ones.",
    },
    eventFilter: { type: ["string", "array"] },
  },
};

/**
 * Validates and normalises the socket URL: ws/wss pass, http/https are rewritten, anything
 * else (javascript:, file:, data:) is rejected.
 * @param {string} url
 * @param {string} [base]
 */
export function socketUrl(url, base) {
  const raw = String(url ?? "").trim();
  if (/^(javascript|vbscript|file|data|blob):/i.test(raw)) {
    throw new CodlookChartError(ErrorCodes.UNSAFE_URL, `URL not allowed: ${raw}`, {
      path: "$.datasource.url",
    });
  }
  const pageHref = typeof globalThis.location?.href === "string"
    ? globalThis.location.href
    : undefined;
  /** @type {URL} */
  let u;
  try {
    u = new URL(raw, base ?? pageHref);
  } catch {
    throw new CodlookChartError(ErrorCodes.DATASOURCE_FAILED, `Invalid websocket URL "${raw}"`, {
      path: "$.datasource.url",
    });
  }
  if (u.protocol === "http:") u.protocol = "ws:";
  else if (u.protocol === "https:") u.protocol = "wss:";
  if (u.protocol !== "ws:" && u.protocol !== "wss:") {
    throw new CodlookChartError(ErrorCodes.UNSAFE_URL, `URL not allowed: ${u.href}`, {
      path: "$.datasource.url",
    });
  }
  return u.href;
}

/**
 * Merges incoming rows into the current buffer.
 * @param {Record<string, unknown>[]} current
 * @param {Record<string, unknown>[]} incoming
 * @param {{ mode: string, key?: string, maxRows: number }} opts
 * @returns {Record<string, unknown>[]}
 */
export function mergeRows(current, incoming, opts) {
  if (opts.mode === "replace") return incoming.slice(-opts.maxRows);
  if (opts.mode === "upsert" && opts.key) {
    const key = opts.key;
    const out = [...current];
    const index = new Map(out.map((r, i) => [String(safeGet(r, key)), i]));
    for (const row of incoming) {
      const k = String(safeGet(row, key));
      const at = index.get(k);
      if (at === undefined) {
        index.set(k, out.length);
        out.push(row);
      } else out[at] = { ...out[at], ...row };
    }
    return out.length > opts.maxRows ? out.slice(out.length - opts.maxRows) : out;
  }
  const out = current.length + incoming.length > opts.maxRows
    ? [...current, ...incoming].slice(-opts.maxRows)
    : [...current, ...incoming];
  return out;
}

/**
 * Parses one socket message into rows.
 * @param {unknown} data
 * @param {Record<string, unknown>} spec
 * @param {Record<string, unknown>} scope
 * @returns {Record<string, unknown>[]}
 */
export function messageRows(data, spec, scope) {
  /** @type {unknown} */
  let payload = data;
  if (typeof data === "string") {
    try {
      payload = JSON.parse(data);
    } catch {
      throw new CodlookChartError(
        ErrorCodes.DATASOURCE_FAILED,
        "WebSocket message is not valid JSON",
        {
          details: { message: data.slice(0, 200) },
        },
      );
    }
  }
  if (typeof spec.eventField === "string" && spec.eventFilter !== undefined) {
    const ev = getPath(payload, spec.eventField);
    const allowed = Array.isArray(spec.eventFilter) ? spec.eventFilter : [spec.eventFilter];
    if (!allowed.includes(ev)) return [];
  }
  const mapping = /** @type {any} */ (spec.mapping);
  if (!mapping?.items) {
    if (Array.isArray(payload)) return applyMapping(payload, mapping, scope).rows;
    if (isPlainObject(payload)) {
      const nested = ["rows", "items", "data"].find((k) => Array.isArray(payload[k]));
      if (nested) return applyMapping(payload[nested], mapping, scope).rows;
      return applyMapping([payload], mapping, scope).rows;
    }
    return [];
  }
  return applyMapping(payload, mapping, scope).rows;
}

/**
 * @param {DataRequest} request
 * @returns {Promise<DataResult>}
 */
export function fetchWebsocket({ spec, ctx }) {
  const options = ctx?.options ?? {};
  socketUrl(String(spec.url), typeof options.baseUrl === "string" ? options.baseUrl : undefined); // validate early
  const rows = Array.isArray(spec.initial)
    ? /** @type {Record<string, unknown>[]} */ (spec.initial)
    : [];
  return Promise.resolve({ rows, total: rows.length });
}

/**
 * Opens the socket and streams merged rows to `onData`. Returns an unsubscribe function.
 * @param {DataRequest} request
 * @param {(result: DataResult & { live: true, message?: unknown }) => void} onData
 * @param {(err: unknown) => void} onError
 * @returns {() => void}
 */
export function subscribeWebsocket({ spec, scope, ctx }, onData, onError) {
  const options = ctx?.options ?? {};
  const WS = /** @type {typeof WebSocket|undefined} */ (options.webSocket ?? globalThis.WebSocket);
  if (typeof WS !== "function") {
    throw new CodlookChartError(ErrorCodes.DATASOURCE_FAILED, "WebSocket is not available");
  }
  const url = socketUrl(
    String(spec.url),
    typeof options.baseUrl === "string" ? options.baseUrl : undefined,
  );
  const mode = typeof spec.mode === "string" ? spec.mode : "append";
  const maxRows = typeof spec.maxRows === "number" ? spec.maxRows : 1000;
  const throttle = typeof spec.throttle === "number" ? spec.throttle : 100;
  const key = typeof spec.key === "string" ? spec.key : undefined;
  const rc = spec.reconnect === false ? null : {
    delay: 1000,
    maxDelay: 30000,
    factor: 2,
    attempts: Infinity,
    ...(isPlainObject(spec.reconnect) ? spec.reconnect : {}),
  };
  let rows = Array.isArray(spec.initial)
    ? /** @type {Record<string, unknown>[]} */ (spec.initial)
    : [];
  /** @type {Record<string, unknown>[]} */
  let pendingRows = [];
  /** @type {unknown} */
  let lastMessage;
  /** @type {ReturnType<typeof setTimeout>|null} */
  let flushTimer = null;
  /** @type {ReturnType<typeof setTimeout>|null} */
  let reconnectTimer = null;
  /** @type {WebSocket|null} */
  let socket = null;
  let closed = false;
  let attempt = 0;

  const flush = () => {
    flushTimer = null;
    if (!pendingRows.length) return;
    rows = mergeRows(rows, pendingRows, { mode, key, maxRows });
    pendingRows = [];
    onData({ rows, total: rows.length, live: true, message: lastMessage });
  };

  const open = () => {
    if (closed) return;
    const protocols = Array.isArray(spec.protocols)
      ? spec.protocols.map(String)
      : typeof spec.protocols === "string"
      ? spec.protocols
      : undefined;
    const ws = protocols ? new WS(url, protocols) : new WS(url);
    socket = ws;
    ws.addEventListener("open", () => {
      attempt = 0;
      ctx?.events?.emit("live", { state: "open", url });
      if (spec.send !== undefined) {
        ws.send(typeof spec.send === "string" ? spec.send : JSON.stringify(spec.send));
      }
    });
    ws.addEventListener("message", (event) => {
      if (closed) return;
      try {
        lastMessage = event.data;
        const incoming = messageRows(event.data, spec, scope);
        if (!incoming.length) return;
        pendingRows.push(...incoming);
        if (throttle <= 0) flush();
        else if (!flushTimer) flushTimer = setTimeout(flush, throttle);
      } catch (err) {
        onError(err);
      }
    });
    ws.addEventListener("error", () => {
      onError(
        new CodlookChartError(ErrorCodes.DATASOURCE_FAILED, `WebSocket error: ${url}`, {
          details: { url },
        }),
      );
    });
    ws.addEventListener("close", () => {
      if (socket !== ws) return;
      socket = null;
      ctx?.events?.emit("live", { state: "closed", url });
      if (closed || !rc || attempt >= Number(rc.attempts)) return;
      const delay = Math.min(
        Number(rc.maxDelay),
        Number(rc.delay) * Math.pow(Number(rc.factor), attempt),
      );
      attempt++;
      ctx?.events?.emit("live", { state: "reconnecting", url, attempt, delay });
      reconnectTimer = setTimeout(open, delay);
    });
  };
  open();

  return () => {
    closed = true;
    if (flushTimer) clearTimeout(flushTimer);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    const ws = socket;
    socket = null;
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) ws.close();
  };
}

/** @type {import("../core/registry.js").DataSourceAdapter} */
export default { schema, fetch: fetchWebsocket, subscribe: subscribeWebsocket };
