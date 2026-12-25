// CSV parsing shared by the REST adapter (responseType: "csv") and the designer's data import.

import { isSafeKey } from "../safe.js";

/**
 * Minimal RFC 4180 parser: `,` or `;` delimiter (whichever is more common in the header line),
 * quoted fields with doubled quotes, header row → objects. Numbers stay strings; the pipeline's
 * `computed` fields or column types convert them.
 * @param {string} text
 * @returns {Record<string, string>[]}
 */
export function parseCsv(text) {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.slice(0, src.indexOf("\n") === -1 ? undefined : src.indexOf("\n"));
  const delim = (firstLine.match(/;/g) ?? []).length > (firstLine.match(/,/g) ?? []).length
    ? ";"
    : ",";
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  const header = rows.shift() ?? [];
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== "")).map((r) => {
    /** @type {Record<string, string>} */
    const obj = {};
    header.forEach((h, i) => {
      if (isSafeKey(h)) obj[h.trim()] = r[i] ?? "";
    });
    return obj;
  });
}
