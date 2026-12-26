// odata datasource adapter (OData v4, JSON): $select/$expand/$filter/$orderby/$top/$skip/$count
// built from the spec and, in server mode, from the component's query state (column filters,
// search, sort, page), `@odata.count` → total, `@odata.nextLink` followed in mode "all".
// Literals are escaped so filter values can never break out of the query ('O''Reilly').

import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { isPlainObject } from "../core/safe.js";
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
import { loadPages, normalizePagination, queryFromScope } from "./paging.js";

/** @typedef {import("../core/registry.js").DataRequest} DataRequest */
/** @typedef {import("../core/data/filter.js").FilterSpec} FilterSpec */
/** @typedef {import("./paging.js").PageQuery} PageQuery */

export const schema = {
  type: "object",
  required: ["url"],
  properties: {
    type: { const: "odata" },
    url: {
      type: "string",
      minLength: 1,
      description: "Service root or entity set URL (relative or http(s)).",
    },
    entity: { type: "string", description: "Entity set appended to the service root." },
    select: {
      type: ["array", "string"],
      items: { type: "string" },
      description: "$select fields.",
    },
    expand: { type: "string", description: "$expand expression, passed through." },
    filter: { type: "string", description: "Raw $filter appended with `and`." },
    filters: {
      type: ["object", "array"],
      description:
        "Structured filters (same shape as the pipeline's `filters`), translated to $filter.",
    },
    orderby: { type: "string", description: "$orderby when the component sends no sort." },
    top: { type: "number", minimum: 0 },
    skip: { type: "number", minimum: 0 },
    count: { type: "boolean", default: true, description: "$count=true → total rows." },
    searchFields: {
      type: "array",
      items: { type: "string" },
      description: "Fields the component's search box matches with contains() in server mode.",
    },
    params: { type: "object" },
    headers: { type: "object" },
    auth: { type: ["string", "boolean", "object"] },
    timeout: { type: "number", minimum: 0 },
    retry: { type: ["object", "boolean"] },
    cache: { type: ["number", "object", "boolean"] },
    refresh: { type: "number", minimum: 0, description: "Poll interval in ms for live updates." },
    pagination: {
      type: "object",
      description: "{ mode: client|all|server, pageSize, maxPages }",
    },
    mapping: { type: "object" },
    credentials: { type: "string", enum: ["omit", "same-origin", "include"] },
  },
};

const IDENT = /^[A-Za-z_][\w]*(?:[./][A-Za-z_][\w]*)*$/;
const ISO_DATE =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,7})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/**
 * Validates a property path and converts dotted paths to OData navigation (`a.b` → `a/b`).
 * @param {unknown} field
 * @returns {string}
 */
export function odataIdent(field) {
  if (typeof field !== "string" || !IDENT.test(field)) {
    throw new CodlookVizError(
      ErrorCodes.SCHEMA_INVALID,
      `Invalid OData property name ${JSON.stringify(field)}`,
      { path: "$.datasource.filters" },
    );
  }
  return field.replace(/\./g, "/");
}

/** @param {string} s */
const quote = (s) => `'${s.replace(/'/g, "''")}'`;

/**
 * OData literal for a JS value: strings are quoted with doubled apostrophes, numbers and
 * booleans are bare, Dates and ISO 8601 date strings are bare (Edm.Date / DateTimeOffset),
 * null is `null`.
 * @param {unknown} value
 * @returns {string}
 */
export function odataLiteral(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "OData filter value must be finite", {
        path: "$.datasource.filters",
      });
    }
    return String(value);
  }
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "null";
    return value.toISOString();
  }
  if (typeof value === "string") return ISO_DATE.test(value) ? value : quote(value);
  throw new CodlookVizError(
    ErrorCodes.SCHEMA_INVALID,
    `Unsupported OData filter value of type ${typeof value}`,
    { path: "$.datasource.filters" },
  );
}

/**
 * @param {unknown} list
 * @param {"and"|"or"} op
 */
function joinGroup(list, op) {
  if (!Array.isArray(list)) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `\`${op}\` filter needs an array`, {
      path: "$.datasource.filters",
    });
  }
  const parts = list.map((s) => odataFilter(/** @type {FilterSpec} */ (s))).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return `(${parts.join(` ${op} `)})`;
}

/**
 * Translates a pipeline filter spec (field/op/value, and/or/not groups, arrays as AND) into an
 * OData v4 `$filter` expression. Property names are validated, values are escaped.
 * @param {FilterSpec|FilterSpec[]|null|undefined} spec
 * @returns {string}
 */
export function odataFilter(spec) {
  if (spec === null || spec === undefined) return "";
  if (Array.isArray(spec)) return joinGroup(spec, "and");
  if (!isPlainObject(spec)) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "Filter must be an object or array", {
      path: "$.datasource.filters",
    });
  }
  if ("and" in spec) return joinGroup(spec.and, "and");
  if ("or" in spec) return joinGroup(spec.or, "or");
  if ("not" in spec) {
    const inner = odataFilter(/** @type {FilterSpec} */ (spec.not));
    return inner ? `not (${inner})` : "";
  }
  if ("expr" in spec) {
    throw new CodlookVizError(
      ErrorCodes.SCHEMA_INVALID,
      "`expr` filters cannot be translated to OData; use field/op/value filters",
      { path: "$.datasource.filters" },
    );
  }
  const f = /** @type {import("../core/data/filter.js").FieldFilter} */ (spec);
  const field = odataIdent(f.field);
  const op = f.op ?? "eq";
  const fold = f.caseSensitive === false;
  const textFn = (/** @type {string} */ fn) => {
    const v = quote(String(f.value ?? ""));
    return fold ? `${fn}(tolower(${field}),tolower(${v}))` : `${fn}(${field},${v})`;
  };
  const list = () => {
    const values = Array.isArray(f.value) ? f.value : [f.value];
    return values.map(odataLiteral).join(",");
  };
  switch (op) {
    case "eq":
      return `${field} eq ${odataLiteral(f.value)}`;
    case "neq":
      return `${field} ne ${odataLiteral(f.value)}`;
    case "gt":
      return `${field} gt ${odataLiteral(f.value)}`;
    case "gte":
      return `${field} ge ${odataLiteral(f.value)}`;
    case "lt":
      return `${field} lt ${odataLiteral(f.value)}`;
    case "lte":
      return `${field} le ${odataLiteral(f.value)}`;
    case "in":
      return Array.isArray(f.value) && f.value.length === 0 ? "false" : `${field} in (${list()})`;
    case "nin":
      return Array.isArray(f.value) && f.value.length === 0
        ? "true"
        : `not (${field} in (${list()}))`;
    case "contains":
      return textFn("contains");
    case "notContains":
      return `not ${textFn("contains")}`;
    case "startsWith":
      return textFn("startswith");
    case "endsWith":
      return textFn("endswith");
    case "between": {
      if (!Array.isArray(f.value) || f.value.length !== 2) {
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          "`between` filter needs a [from, to] value",
          { path: "$.datasource.filters" },
        );
      }
      return `(${field} ge ${odataLiteral(f.value[0])} and ${field} le ${
        odataLiteral(f.value[1])
      })`;
    }
    case "isNull":
      return `${field} eq null`;
    case "notNull":
      return `${field} ne null`;
    case "isEmpty":
      return `(${field} eq null or ${field} eq '')`;
    case "notEmpty":
      return `(${field} ne null and ${field} ne '')`;
    case "isTrue":
      return `${field} eq true`;
    case "isFalse":
      return `${field} eq false`;
    default:
      throw new CodlookVizError(
        ErrorCodes.SCHEMA_INVALID,
        `Unknown filter operator "${String(op)}"`,
        { path: "$.datasource.filters" },
      );
  }
}

/**
 * Builds the `$`-prefixed query options for one request. `query` is the component's state in
 * server mode (column filters → contains(), search → searchFields, sort → $orderby) or null;
 * `page` overrides the spec's `top`/`skip`.
 * @param {Record<string, unknown>} spec
 * @param {PageQuery|null} [query]
 * @param {{ top?: number, skip?: number }} [page]
 * @returns {Record<string, string>}
 */
export function buildODataQuery(spec, query = null, page = {}) {
  /** @type {Record<string, string>} */
  const out = {};
  if (Array.isArray(spec.select) && spec.select.length) {
    out.$select = spec.select.map(odataIdent).join(",");
  } else if (typeof spec.select === "string" && spec.select.trim()) {
    out.$select = spec.select.split(",").map((s) => odataIdent(s.trim())).join(",");
  }
  if (typeof spec.expand === "string" && spec.expand.trim()) out.$expand = spec.expand.trim();
  /** @type {string[]} */
  const parts = [];
  if (typeof spec.filter === "string" && spec.filter.trim()) parts.push(`(${spec.filter.trim()})`);
  const structured = odataFilter(/** @type {FilterSpec|FilterSpec[]|undefined} */ (spec.filters));
  if (structured) parts.push(structured);
  if (query) {
    for (const [field, text] of Object.entries(query.filters)) {
      parts.push(`contains(${odataIdent(field)},${quote(text)})`);
    }
    if (query.search) {
      const fields = Array.isArray(spec.searchFields) ? spec.searchFields : [];
      if (!fields.length) {
        throw new CodlookVizError(
          ErrorCodes.SCHEMA_INVALID,
          "Set `searchFields` on the odata datasource to use the search box in server mode",
          { path: "$.datasource.searchFields" },
        );
      }
      const q = quote(query.search);
      const any = fields.map((f) => `contains(${odataIdent(f)},${q})`);
      parts.push(any.length === 1 ? any[0] : `(${any.join(" or ")})`);
    }
  }
  if (parts.length) out.$filter = parts.join(" and ");
  if (query && query.sort.length) {
    out.$orderby = query.sort.map((s) => `${odataIdent(s.field)} ${s.dir}`).join(",");
  } else if (typeof spec.orderby === "string" && spec.orderby.trim()) {
    out.$orderby = spec.orderby.trim();
  }
  const top = page.top ?? (typeof spec.top === "number" ? spec.top : undefined);
  const skip = page.skip ?? (typeof spec.skip === "number" ? spec.skip : undefined);
  if (typeof top === "number" && top > 0) out.$top = String(Math.floor(top));
  if (typeof skip === "number" && skip > 0) out.$skip = String(Math.floor(skip));
  if (spec.count !== false) out.$count = "true";
  return out;
}

/**
 * Joins the service root and an entity set into one URL string.
 * @param {string} url
 * @param {unknown} entity
 */
export function entityUrl(url, entity) {
  if (typeof entity !== "string" || !entity.trim()) return url;
  const e = entity.trim();
  if (!/^[^\s?#]+$/.test(e)) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Invalid entity set "${e}"`, {
      path: "$.datasource.entity",
    });
  }
  return `${url.replace(/\/+$/, "")}/${e.replace(/^\/+/, "")}`;
}

/**
 * @param {DataRequest} request
 * @returns {Promise<import("../core/registry.js").DataResult>}
 */
export async function fetchOData({ spec, scope, signal, ctx }) {
  if (typeof spec.url !== "string" || !spec.url.trim()) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, "odata datasource needs a url", {
      path: "$.datasource.url",
    });
  }
  const options = ctx?.options ?? {};
  const auth = await resolveAuth(spec, ctx);
  const baseHeaders = {
    Accept: "application/json",
    ...stringMap(isPlainObject(spec.headers) ? spec.headers : {}),
    ...auth.headers,
  };
  const pagination = isPlainObject(spec.pagination) ? spec.pagination : {};
  const pg = normalizePagination({
    ...pagination,
    type: pagination.mode === "all" ? "cursor" : "offset",
  });
  const query = queryFromScope(scope, pg);
  const ttl = spec.cache === false ? 0 : cacheTtl(spec.cache);
  const retry = spec.retry === false
    ? false
    : isPlainObject(spec.retry)
    ? /** @type {any} */ (spec.retry)
    : undefined;
  /** @type {import("./http.js").FetchPolicy} */
  const policy = {
    timeout: typeof spec.timeout === "number" ? spec.timeout : undefined,
    retry,
    fetchImpl: /** @type {typeof fetch|undefined} */ (options.fetch),
    onRetry: (info) => ctx?.events?.emit("retry", { url: spec.url, ...info }),
  };
  const baseUrl = typeof options.baseUrl === "string" ? options.baseUrl : undefined;
  const target = entityUrl(spec.url, spec.entity);
  const mapping = isPlainObject(spec.mapping) ? spec.mapping : {};
  const explicitPage = isPlainObject(spec.pagination) && typeof pagination.pageSize === "number";

  /** @param {import("./paging.js").PageRequest} req */
  const loadPage = async (req) => {
    /** @type {URL} */
    let url;
    if (req.cursor) {
      // @odata.nextLink: absolute or relative to the entity URL; same scheme rules apply.
      const first = buildUrl(target, {}, baseUrl);
      url = buildUrl(req.cursor, auth.query, first.href);
    } else {
      const window = pg.mode === "server"
        ? { top: req.size, skip: req.offset }
        : pg.mode === "all"
        ? {
          top: explicitPage ? pg.pageSize : undefined,
          skip: typeof spec.skip === "number" ? spec.skip : undefined,
        }
        : {};
      const odata = buildODataQuery(spec, pg.mode === "server" ? query : null, window);
      url = buildUrl(target, {
        ...(isPlainObject(spec.params) ? spec.params : {}),
        ...auth.query,
        ...odata,
      }, baseUrl);
    }
    const headers = { ...baseHeaders };
    /** @type {RequestInit} */
    const init = { method: "GET", headers };
    if (typeof spec.credentials === "string") {
      init.credentials = /** @type {RequestCredentials} */ (spec.credentials);
    }
    const key = requestKey("GET", url.href, null, headers);
    const payload = await dedupe(key, ttl, async (sig) => {
      const res = await fetchWithPolicy(url, init, { ...policy, signal: sig });
      return parseBody(res, "json");
    }, signal);
    const doc = isPlainObject(payload) ? payload : {};
    const items = typeof mapping.items === "string"
      ? payload
      : Array.isArray(doc.value)
      ? doc.value
      : Array.isArray(payload)
      ? payload
      : isPlainObject(payload)
      ? [payload]
      : [];
    const mapped = applyMapping(items, /** @type {any} */ (mapping), scope);
    let total = mapped.total;
    if (total === undefined && spec.count !== false) {
      const c = Number(doc["@odata.count"]);
      if (doc["@odata.count"] !== undefined && Number.isFinite(c)) total = c;
    }
    const next = typeof doc["@odata.nextLink"] === "string" ? doc["@odata.nextLink"] : null;
    return {
      rows: mapped.rows,
      total,
      cursor: next,
      hasMore: next ? true : undefined,
      raw: payload,
    };
  };
  return loadPages(pg, query, loadPage);
}

/** @type {import("../core/registry.js").DataSourceAdapter} */
export default { schema, fetch: fetchOData };
