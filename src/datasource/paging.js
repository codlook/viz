// Pagination strategy shared by the rest and graphql adapters. Three modes:
// - client (default): one request, the pipeline pages locally;
// - all: follow page/offset/cursor until exhausted (bounded by maxPages) and concatenate;
// - server: one request for the page the component asked for (`scope.query`), server-side
//   sort/filter/search travel as params or variables.

import { CodlookChartError, ErrorCodes } from "../core/errors.js";
import { isPlainObject } from "../core/safe.js";

/**
 * @typedef {Object} PaginationSpec
 * @property {"client"|"server"|"all"} [mode]
 * @property {"page"|"offset"|"cursor"} [type]
 * @property {number} [pageSize]
 * @property {number} [startPage] First page number (1 or 0). Default 1.
 * @property {number} [maxPages] Safety bound for mode "all". Default 100.
 * @property {"query"|"body"|"variables"} [in] Where page params go. Default query (rest) / variables (graphql).
 * @property {string} [pageParam] Default "page".
 * @property {string} [sizeParam] Default "pageSize".
 * @property {string} [offsetParam] Default "offset".
 * @property {string} [limitParam] Default "limit".
 * @property {string} [cursorParam] Default "cursor".
 * @property {string} [sortParam] Server-side sort param; omitted → no sort param is sent.
 * @property {string} [sortFormat] Pattern per sort entry, tokens {field} {dir}. Default "{field}:{dir}".
 * @property {[string, string]} [sortDirs] Direction tokens. Default ["asc", "desc"].
 * @property {string} [searchParam] Server-side search param.
 * @property {boolean|string} [filterParams] true → each column filter as `<field>=<text>`; a string pattern with {field} names the param.
 */

/**
 * @typedef {Object} PageQuery The component's current request state (from `scope.query`).
 * @property {number} page 1-based.
 * @property {number} pageSize
 * @property {{ field: string, dir: "asc"|"desc" }[]} sort
 * @property {Record<string, string>} filters Column filters (field → text).
 * @property {string} search
 */

/**
 * @typedef {Object} PageRequest
 * @property {number} index 0-based page index within this load.
 * @property {number} number Page number as the server counts it (startPage + index, or the requested page).
 * @property {number} offset
 * @property {number} size
 * @property {string|null} cursor
 */

/** @typedef {{ rows: Record<string, unknown>[], total?: number, cursor?: string|null, hasMore?: boolean, raw?: unknown }} MappedPage */

/**
 * @param {unknown} spec
 * @returns {Required<Pick<PaginationSpec, "mode"|"type"|"pageSize"|"startPage"|"maxPages"|"pageParam"|"sizeParam"|"offsetParam"|"limitParam"|"cursorParam"|"sortFormat"|"sortDirs">> & PaginationSpec}
 */
export function normalizePagination(spec) {
  const p = isPlainObject(spec) ? /** @type {PaginationSpec} */ (spec) : {};
  const mode = p.mode === "server" || p.mode === "all" ? p.mode : "client";
  const type = p.type === "offset" || p.type === "cursor" ? p.type : "page";
  return {
    ...p,
    mode,
    type,
    pageSize: typeof p.pageSize === "number" && p.pageSize > 0 ? Math.floor(p.pageSize) : 100,
    startPage: p.startPage === 0 ? 0 : 1,
    maxPages: typeof p.maxPages === "number" && p.maxPages > 0 ? Math.floor(p.maxPages) : 100,
    pageParam: p.pageParam ?? "page",
    sizeParam: p.sizeParam ?? "pageSize",
    offsetParam: p.offsetParam ?? "offset",
    limitParam: p.limitParam ?? "limit",
    cursorParam: p.cursorParam ?? "cursor",
    sortFormat: p.sortFormat ?? "{field}:{dir}",
    sortDirs: Array.isArray(p.sortDirs) && p.sortDirs.length === 2 ? p.sortDirs : ["asc", "desc"],
  };
}

/**
 * Reads the component's request state from the interpolation scope.
 * @param {Record<string, unknown>} scope
 * @param {ReturnType<typeof normalizePagination>} pg
 * @returns {PageQuery}
 */
export function queryFromScope(scope, pg) {
  const q = isPlainObject(scope.query) ? scope.query : {};
  const page = typeof q.page === "number" && q.page >= 1 ? Math.floor(q.page) : 1;
  const pageSize = typeof q.pageSize === "number" && q.pageSize > 0
    ? Math.floor(q.pageSize)
    : pg.pageSize;
  const sort = Array.isArray(q.sort)
    ? q.sort.filter((s) => isPlainObject(s) && typeof s.field === "string").map((s) => ({
      field: String(/** @type {any} */ (s).field),
      dir: /** @type {any} */ (s).dir === "desc"
        ? /** @type {const} */ ("desc")
        : /** @type {const} */ ("asc"),
    }))
    : [];
  /** @type {Record<string, string>} */
  const filters = {};
  if (isPlainObject(q.filters)) {
    for (const [k, v] of Object.entries(q.filters)) {
      if (v !== "" && v !== null && v !== undefined) filters[k] = String(v);
    }
  }
  return { page, pageSize, sort, filters, search: typeof q.search === "string" ? q.search : "" };
}

/**
 * Params (rest) or variables (graphql) describing one page plus server-side sort/filter/search.
 * Names come from the pagination spec; for graphql the same names are used as variable names.
 * @param {ReturnType<typeof normalizePagination>} pg
 * @param {PageRequest} req
 * @param {PageQuery} query
 * @returns {Record<string, unknown>}
 */
export function pageParams(pg, req, query) {
  /** @type {Record<string, unknown>} */
  const out = {};
  if (pg.type === "cursor") {
    out[pg.limitParam] = req.size;
    if (req.cursor) out[pg.cursorParam] = req.cursor;
  } else if (pg.type === "offset") {
    out[pg.offsetParam] = req.offset;
    out[pg.limitParam] = req.size;
  } else {
    out[pg.pageParam] = req.number;
    out[pg.sizeParam] = req.size;
  }
  if (pg.mode !== "server") return out;
  if (pg.sortParam && query.sort.length) {
    const [asc, desc] = pg.sortDirs;
    out[pg.sortParam] = query.sort
      .map((s) =>
        pg.sortFormat.replace("{field}", s.field).replace("{dir}", s.dir === "desc" ? desc : asc)
      )
      .join(",");
  }
  if (pg.searchParam && query.search) out[pg.searchParam] = query.search;
  if (pg.filterParams) {
    const pattern = typeof pg.filterParams === "string" ? pg.filterParams : "{field}";
    for (const [field, text] of Object.entries(query.filters)) {
      out[pattern.replace("{field}", field)] = text;
    }
  }
  return out;
}

/**
 * Drives the page loop. `loadPage` performs one request and returns the mapped page.
 * @param {ReturnType<typeof normalizePagination>} pg
 * @param {PageQuery} query
 * @param {(req: PageRequest) => Promise<MappedPage>} loadPage
 * @returns {Promise<import("../core/registry.js").DataResult & { page?: number, pageSize?: number, pageCount?: number, hasMore?: boolean }>}
 */
export async function loadPages(pg, query, loadPage) {
  if (pg.mode === "client") {
    const first = await loadPage({
      index: 0,
      number: pg.startPage,
      offset: 0,
      size: pg.pageSize,
      cursor: null,
    });
    return {
      rows: first.rows,
      total: first.total ?? first.rows.length,
      cursor: first.cursor ?? null,
      raw: first.raw,
    };
  }
  if (pg.mode === "server") {
    const size = query.pageSize;
    const number = pg.startPage + (query.page - 1);
    const cursor = typeof /** @type {any} */ (query).cursor === "string"
      ? /** @type {any} */ (query).cursor
      : null;
    const page = await loadPage({
      index: 0,
      number,
      offset: (query.page - 1) * size,
      size,
      cursor,
    });
    const total = page.total ??
      (page.hasMore || page.cursor ? undefined : (query.page - 1) * size + page.rows.length);
    return {
      rows: page.rows,
      total,
      cursor: page.cursor ?? null,
      hasMore: page.hasMore ?? (page.cursor ? true : undefined),
      page: query.page,
      pageSize: size,
      pageCount: total === undefined ? undefined : Math.max(1, Math.ceil(total / size)),
      raw: page.raw,
    };
  }
  /** @type {Record<string, unknown>[]} */
  const rows = [];
  /** @type {string|null} */
  let cursor = null;
  /** @type {number|undefined} */
  let total;
  let index = 0;
  for (; index < pg.maxPages; index++) {
    const page = await loadPage({
      index,
      number: pg.startPage + index,
      offset: index * pg.pageSize,
      size: pg.pageSize,
      cursor,
    });
    rows.push(...page.rows);
    if (page.total !== undefined) total = page.total;
    cursor = page.cursor ?? null;
    const more = page.hasMore !== undefined
      ? page.hasMore
      : pg.type === "cursor"
      ? Boolean(cursor)
      : total !== undefined
      ? rows.length < total
      : page.rows.length >= pg.pageSize && page.rows.length > 0;
    if (!more) break;
  }
  if (index >= pg.maxPages) {
    throw new CodlookChartError(
      ErrorCodes.DATASOURCE_FAILED,
      `Pagination did not finish within maxPages=${pg.maxPages}; raise pagination.maxPages or fix the hasMore/total mapping`,
      { details: { loaded: rows.length } },
    );
  }
  return { rows, total: total ?? rows.length, cursor, pageCount: index + 1, pageSize: pg.pageSize };
}
