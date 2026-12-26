// CSV parsing shared by the REST adapter (responseType: "csv"), the file datasource and the
// designer's data import.

import { isSafeKey } from "../safe.js";

/**
 * Picks `;` when the header line has more semicolons than commas, else `,`.
 * @param {string} src
 */
function detectDelimiter(src) {
  const firstLine = src.slice(0, src.indexOf("\n") === -1 ? undefined : src.indexOf("\n"));
  const semis = (firstLine.match(/;/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  const tabs = (firstLine.match(/\t/g) ?? []).length;
  if (tabs > semis && tabs > commas) return "\t";
  return semis > commas ? ";" : ",";
}

/**
 * Minimal RFC 4180 tokenizer: returns the raw string matrix (header row included, empty
 * trailing lines dropped). The delimiter is auto-detected from the first line unless given.
 * @param {string} text
 * @param {string} [delimiter] Explicit single-character delimiter (`,`, `;`, `\t`, `|`…).
 * @returns {string[][]}
 */
export function parseCsvRows(text, delimiter) {
  const src = text.replace(/^\uFEFF/, "");
  const delim = typeof delimiter === "string" && delimiter.length
    ? delimiter === "\\t" ? "\t" : delimiter[0]
    : detectDelimiter(src);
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
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ""));
}

/**
 * Minimal RFC 4180 parser: `,`, `;` or tab delimiter (whichever is more common in the header
 * line, or the explicit `delimiter`), quoted fields with doubled quotes, header row → objects.
 * Numbers stay strings; the pipeline's `computed` fields or column types convert them.
 * @param {string} text
 * @param {string} [delimiter] Explicit delimiter; omitted → auto-detect (previous behaviour).
 * @returns {Record<string, string>[]}
 */
export function parseCsv(text, delimiter) {
  const rows = parseCsvRows(text, delimiter);
  const header = rows.shift() ?? [];
  return rows.map((r) => {
    /** @type {Record<string, string>} */
    const obj = {};
    header.forEach((h, i) => {
      if (isSafeKey(h)) obj[h.trim()] = r[i] ?? "";
    });
    return obj;
  });
}
