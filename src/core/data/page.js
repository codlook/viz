/**
 * @typedef {Object} PageSpec
 * @property {number} [page] 1-based page number. Default 1.
 * @property {number} [pageSize] Rows per page. Default 50. 0 disables paging.
 */

/**
 * @template T
 * @param {T[]} rows
 * @param {PageSpec|undefined|null} spec
 * @returns {{ rows: T[], page: number, pageSize: number, total: number, pageCount: number }}
 */
export function page(rows, spec) {
  const total = rows.length;
  const pageSize = spec?.pageSize ?? 50;
  if (!spec || pageSize <= 0) {
    return { rows: rows.slice(), page: 1, pageSize: total, total, pageCount: 1 };
  }
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, spec.page ?? 1), pageCount);
  const start = (current - 1) * pageSize;
  return { rows: rows.slice(start, start + pageSize), page: current, pageSize, total, pageCount };
}
