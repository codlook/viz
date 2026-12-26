// file datasource adapter: tabular data from a CSV, JSON or XLSX file. The file comes either
// from a URL (relative or http(s), fetched with the shared policy) or from a File/Blob the host
// application passes at render time: `render(target, spec, { files: { upload: file } })` with
// `{ type: "file", name: "upload" }`. XLSX is read with the vendored ExcelJS build, loaded
// lazily in the browser; under Deno the adapter throws a clear error for xlsx.

import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { parseCsvRows } from "../core/data/csv.js";
import { parseNumber } from "../core/format.js";
import { getPath, isPlainObject, isSafeKey } from "../core/safe.js";
import { loadVendorScript } from "../core/vendor.js";
import {
  applyMapping,
  buildUrl,
  cacheTtl,
  dedupe,
  fetchWithPolicy,
  guessItems,
  requestKey,
  resolveAuth,
  stringMap,
} from "./http.js";

/** @typedef {import("../core/registry.js").DataRequest} DataRequest */
/** @typedef {"csv"|"json"|"xlsx"} FileFormat */

export const schema = {
  type: "object",
  properties: {
    type: { const: "file" },
    url: {
      type: "string",
      minLength: 1,
      description: "File URL (relative or http(s)); data:/blob: URLs are rejected.",
    },
    name: {
      type: "string",
      minLength: 1,
      description: "Key of a File/Blob passed via render options.files.",
    },
    format: {
      type: "string",
      enum: ["csv", "json", "xlsx", "auto"],
      default: "auto",
      description: "Explicit format; auto detects by extension, content type, then content.",
    },
    sheet: { type: ["string", "number"], description: "XLSX sheet name or 0-based index." },
    range: { type: "string", description: 'XLSX cell range such as "A1:F200".' },
    header: {
      type: "boolean",
      default: true,
      description: "First row holds column names; false → col1, col2… keys.",
    },
    skipRows: { type: "number", minimum: 0, description: "Rows skipped before the header." },
    path: {
      type: "string",
      description: "Dotted path to the rows array inside a JSON document.",
    },
    encoding: { type: "string", description: "Text encoding for CSV/JSON (default utf-8)." },
    delimiter: { type: "string", description: "CSV delimiter; omitted → auto-detected." },
    infer: {
      type: "boolean",
      description: "Convert numeric-looking strings, true/false and dd.MM.yyyy dates.",
    },
    mapping: { type: "object" },
    headers: { type: "object" },
    auth: { type: ["string", "boolean", "object"] },
    timeout: { type: "number", minimum: 0 },
    retry: { type: ["object", "boolean"] },
    cache: { type: ["number", "object", "boolean"] },
    refresh: { type: "number", minimum: 0, description: "Poll interval in ms for live updates." },
    credentials: { type: "string", enum: ["omit", "same-origin", "include"] },
  },
};

const XLSX_TYPES = ["spreadsheetml", "ms-excel", "octet-stream"];

/**
 * Picks the format from the spec, a file name/URL extension, a content type or the content.
 * @param {Record<string, unknown>} spec
 * @param {string} fileName
 * @param {string} contentType
 * @param {Uint8Array} bytes
 * @returns {FileFormat}
 */
export function detectFormat(spec, fileName, contentType, bytes) {
  if (typeof spec.format === "string" && spec.format !== "auto") {
    return /** @type {FileFormat} */ (spec.format);
  }
  const ext = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(fileName)?.[1]?.toLowerCase();
  if (ext === "csv" || ext === "tsv" || ext === "txt") return "csv";
  if (ext === "json") return "json";
  if (ext === "xlsx" || ext === "xlsm") return "xlsx";
  const ct = contentType.toLowerCase();
  if (ct.includes("csv")) return "csv";
  if (ct.includes("json")) return "json";
  if (XLSX_TYPES.some((t) => ct.includes(t)) && isZip(bytes)) return "xlsx";
  if (isZip(bytes)) return "xlsx";
  const head = new TextDecoder().decode(bytes.subarray(0, 4096)).replace(/^\uFEFF/, "").trim();
  if (/^[[{]/.test(head)) {
    try {
      JSON.parse(new TextDecoder().decode(bytes));
      return "json";
    } catch {
      return "csv";
    }
  }
  return "csv";
}

/** @param {Uint8Array} bytes */
function isZip(bytes) {
  return bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 &&
    bytes[3] === 4;
}

/**
 * Turns a header row into unique, safe object keys: empty, duplicate or forbidden names
 * become `col<n>` (1-based column number).
 * @param {unknown[]} header
 * @returns {string[]}
 */
export function headerKeys(header) {
  /** @type {string[]} */
  const keys = [];
  const seen = new Set();
  header.forEach((h, i) => {
    let key = h === null || h === undefined ? "" : String(h).trim();
    if (!key || !isSafeKey(key) || seen.has(key)) key = `col${i + 1}`;
    while (seen.has(key)) key = `${key}_${i + 1}`;
    seen.add(key);
    keys.push(key);
  });
  return keys;
}

/**
 * Builds row objects from a cell matrix, honouring `header` and `skipRows`.
 * @param {unknown[][]} matrix
 * @param {{ header?: boolean, skipRows?: number }} opts
 * @returns {Record<string, unknown>[]}
 */
export function rowsFromMatrix(matrix, opts) {
  const skip = typeof opts.skipRows === "number" && opts.skipRows > 0
    ? Math.floor(opts.skipRows)
    : 0;
  const body = matrix.slice(skip);
  const useHeader = opts.header !== false;
  const width = body.reduce((w, r) => Math.max(w, r.length), 0);
  const keys = useHeader
    ? headerKeys(body[0] ?? [])
    : Array.from({ length: width }, (_, i) => `col${i + 1}`);
  const data = useHeader ? body.slice(1) : body;
  return data.map((r) => {
    /** @type {Record<string, unknown>} */
    const obj = {};
    keys.forEach((k, i) => {
      obj[k] = r[i] === undefined ? null : r[i];
    });
    return obj;
  });
}

const NUMERIC = /^[-+]?\d[\d\s.,]*$/;
const TR_DATE = /^(\d{2})\.(\d{2})\.(\d{4})$/;

/**
 * Converts a CSV cell text to a number, boolean or ISO date when it clearly looks like one.
 * Other strings are returned unchanged.
 * @param {unknown} v
 * @returns {unknown}
 */
export function inferValue(v) {
  if (typeof v !== "string") return v;
  const s = v.trim();
  if (!s) return v;
  if (s === "true" || s === "false") return s === "true";
  if (NUMERIC.test(s)) {
    const n = parseNumber(s);
    if (n !== null) return n;
  }
  const tr = TR_DATE.exec(s);
  if (tr) return `${tr[3]}-${tr[2]}-${tr[1]}`;
  return v;
}

/**
 * @param {Record<string, unknown>[]} rows
 * @returns {Record<string, unknown>[]}
 */
export function inferRows(rows) {
  return rows.map((row) => {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const [k, v] of Object.entries(row)) out[k] = inferValue(v);
    return out;
  });
}

/**
 * Rows from a parsed JSON document: an array of objects, an array of arrays (header row when
 * `header` is on), or an object whose rows sit under `path` (else the first array found).
 * @param {unknown} doc
 * @param {Record<string, unknown>} spec
 * @returns {Record<string, unknown>[]}
 */
export function rowsFromJson(doc, spec) {
  let data = doc;
  if (typeof spec.path === "string" && spec.path) {
    data = getPath(doc, spec.path);
    if (data === undefined) {
      throw new CodlookVizError(
        ErrorCodes.DATASOURCE_FAILED,
        `JSON path "${spec.path}" not found in the file`,
        { path: "$.datasource.path" },
      );
    }
  }
  if (!Array.isArray(data)) {
    if (isPlainObject(data)) data = guessItems(data);
    else {
      throw new CodlookVizError(
        ErrorCodes.DATASOURCE_FAILED,
        "JSON file must contain an array of rows (or set `path` to the array)",
        { path: "$.datasource.path" },
      );
    }
  }
  const arr = /** @type {unknown[]} */ (data);
  if (arr.length && arr.every(Array.isArray)) {
    return rowsFromMatrix(/** @type {unknown[][]} */ (arr), {
      header: /** @type {boolean|undefined} */ (spec.header),
      skipRows: /** @type {number|undefined} */ (spec.skipRows),
    });
  }
  const skip = typeof spec.skipRows === "number" && spec.skipRows > 0 ? spec.skipRows : 0;
  return arr.slice(skip).map((item) => (isPlainObject(item) ? item : { value: item }));
}

/**
 * Rows from CSV text.
 * @param {string} text
 * @param {Record<string, unknown>} spec
 */
export function rowsFromCsv(text, spec) {
  const matrix = parseCsvRows(
    text,
    typeof spec.delimiter === "string" ? spec.delimiter : undefined,
  );
  return rowsFromMatrix(matrix, {
    header: /** @type {boolean|undefined} */ (spec.header),
    skipRows: /** @type {number|undefined} */ (spec.skipRows),
  });
}

/* ------------------------------------- xlsx ------------------------------------- */

/** @type {Promise<any>|null} */
let excelPromise = null;

/** Loads the vendored ExcelJS build once (browser only). */
function loadExcelJS() {
  if (typeof document === "undefined") {
    return Promise.reject(
      new CodlookVizError(
        ErrorCodes.DATASOURCE_FAILED,
        "xlsx files need the browser build of ExcelJS; convert the file to CSV/JSON for this environment",
        { path: "$.datasource.format" },
      ),
    );
  }
  if (!excelPromise) {
    excelPromise = loadVendorScript("exceljs/exceljs.min.js").then(() => {
      const x = /** @type {any} */ (globalThis).ExcelJS;
      if (!x) throw new CodlookVizError(ErrorCodes.DATASOURCE_FAILED, "ExcelJS did not load");
      return x;
    }).catch((err) => {
      excelPromise = null;
      throw err;
    });
  }
  return excelPromise;
}

/**
 * Parses "A1:F200" into 1-based row/column bounds.
 * @param {string} range
 * @returns {{ r1: number, c1: number, r2: number, c2: number }}
 */
export function parseRange(range) {
  const m = /^\s*\$?([A-Z]{1,3})\$?(\d+)\s*(?::\s*\$?([A-Z]{1,3})\$?(\d+))?\s*$/i.exec(range);
  if (!m) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Invalid cell range "${range}"`, {
      path: "$.datasource.range",
    });
  }
  const col = (/** @type {string} */ s) =>
    s.toUpperCase().split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const c1 = col(m[1]), r1 = Number(m[2]);
  const c2 = m[3] ? col(m[3]) : c1, r2 = m[4] ? Number(m[4]) : r1;
  return {
    r1: Math.min(r1, r2),
    c1: Math.min(c1, c2),
    r2: Math.max(r1, r2),
    c2: Math.max(c1, c2),
  };
}

/**
 * Converts an ExcelJS cell value to a plain JSON value: numbers stay numbers, dates become
 * ISO strings (date-only when the time is midnight), formulas use their cached result, rich
 * text and hyperlinks flatten to text, errors become null.
 * @param {unknown} value
 * @returns {unknown}
 */
export function cellValue(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
  }
  if (typeof value !== "object") return value;
  const v = /** @type {Record<string, unknown>} */ (value);
  if (Array.isArray(v.richText)) {
    return /** @type {{ text?: unknown }[]} */ (v.richText).map((p) => String(p.text ?? "")).join(
      "",
    );
  }
  if ("result" in v) return cellValue(v.result);
  if ("error" in v) return null;
  if ("text" in v) return cellValue(v.text);
  if ("hyperlink" in v) return String(v.hyperlink);
  return String(value);
}

/**
 * Reads one sheet of an ExcelJS workbook into a cell matrix.
 * @param {any} workbook
 * @param {Record<string, unknown>} spec
 * @returns {unknown[][]}
 */
export function sheetMatrix(workbook, spec) {
  /** @type {any[]} */
  const sheets = workbook.worksheets ?? [];
  /** @type {any} */
  let ws;
  if (typeof spec.sheet === "number") ws = sheets[spec.sheet];
  else if (typeof spec.sheet === "string") {
    ws = sheets.find((s) => s.name === spec.sheet) ??
      sheets.find((s) => String(s.name).toLowerCase() === String(spec.sheet).toLowerCase());
  } else ws = sheets[0];
  if (!ws) {
    throw new CodlookVizError(
      ErrorCodes.DATASOURCE_FAILED,
      `Sheet ${JSON.stringify(spec.sheet ?? 0)} not found (sheets: ${
        sheets.map((s) => s.name).join(", ")
      })`,
      { path: "$.datasource.sheet" },
    );
  }
  const bounds = typeof spec.range === "string" && spec.range.trim()
    ? parseRange(spec.range)
    : { r1: 1, c1: 1, r2: Number(ws.rowCount ?? 0), c2: Number(ws.columnCount ?? 0) };
  /** @type {unknown[][]} */
  const matrix = [];
  for (let r = bounds.r1; r <= bounds.r2; r++) {
    const row = ws.getRow(r);
    /** @type {unknown[]} */
    const cells = [];
    let any = false;
    for (let c = bounds.c1; c <= bounds.c2; c++) {
      const v = cellValue(row.getCell(c).value);
      if (v !== null && v !== "") any = true;
      cells.push(v);
    }
    if (any) matrix.push(cells);
  }
  return matrix;
}

/**
 * @param {ArrayBuffer} buffer
 * @param {Record<string, unknown>} spec
 */
async function rowsFromXlsx(buffer, spec) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch (err) {
    throw new CodlookVizError(ErrorCodes.DATASOURCE_FAILED, "Could not read the xlsx file", {
      path: "$.datasource",
      cause: err,
    });
  }
  const matrix = sheetMatrix(workbook, spec);
  return rowsFromMatrix(matrix, {
    header: /** @type {boolean|undefined} */ (spec.header),
    skipRows: /** @type {number|undefined} */ (spec.skipRows),
  });
}

/* ------------------------------------- input ------------------------------------- */

/**
 * @param {unknown} file
 * @param {string} name
 * @returns {Promise<{ bytes: Uint8Array, name: string, contentType: string }>}
 */
async function readProvidedFile(file, name) {
  if (typeof file === "string") {
    return { bytes: new TextEncoder().encode(file), name, contentType: "" };
  }
  if (file instanceof Uint8Array) return { bytes: file, name, contentType: "" };
  if (file instanceof ArrayBuffer) return { bytes: new Uint8Array(file), name, contentType: "" };
  if (typeof Blob !== "undefined" && file instanceof Blob) {
    const fileName = "name" in file && typeof file.name === "string" ? file.name : name;
    return {
      bytes: new Uint8Array(await file.arrayBuffer()),
      name: fileName,
      contentType: file.type ?? "",
    };
  }
  throw new CodlookVizError(
    ErrorCodes.DATASOURCE_FAILED,
    `options.files.${name} must be a File, Blob, ArrayBuffer, Uint8Array or string`,
    { path: "$.datasource.name" },
  );
}

/**
 * @param {string} encoding
 * @param {Uint8Array} bytes
 */
function decodeText(encoding, bytes) {
  try {
    return new TextDecoder(encoding || "utf-8").decode(bytes);
  } catch (err) {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Unknown encoding "${encoding}"`, {
      path: "$.datasource.encoding",
      cause: err,
    });
  }
}

/**
 * @param {DataRequest} request
 * @returns {Promise<import("../core/registry.js").DataResult>}
 */
export async function fetchFile({ spec, scope, signal, ctx }) {
  const hasUrl = typeof spec.url === "string" && spec.url.trim() !== "";
  const hasName = typeof spec.name === "string" && spec.name !== "";
  if (hasUrl === hasName) {
    throw new CodlookVizError(
      ErrorCodes.SCHEMA_INVALID,
      "file datasource needs exactly one of `url` or `name`",
      { path: "$.datasource" },
    );
  }
  const options = ctx?.options ?? {};
  /** @type {{ bytes: Uint8Array, name: string, contentType: string }} */
  let input;
  if (hasName) {
    const name = String(spec.name);
    const files = ctx?.files ?? {};
    if (!isSafeKey(name) || !Object.hasOwn(files, name)) {
      throw new CodlookVizError(
        ErrorCodes.DATASOURCE_FAILED,
        `No file named "${name}" in render options.files`,
        { path: "$.datasource.name" },
      );
    }
    input = await readProvidedFile(files[name], name);
  } else {
    const auth = await resolveAuth(spec, ctx);
    const url = buildUrl(
      String(spec.url),
      auth.query,
      typeof options.baseUrl === "string" ? options.baseUrl : undefined,
    );
    const headers = {
      ...stringMap(isPlainObject(spec.headers) ? spec.headers : {}),
      ...auth.headers,
    };
    /** @type {RequestInit} */
    const init = { method: "GET", headers };
    if (typeof spec.credentials === "string") {
      init.credentials = /** @type {RequestCredentials} */ (spec.credentials);
    }
    const retry = spec.retry === false
      ? false
      : isPlainObject(spec.retry)
      ? /** @type {any} */ (spec.retry)
      : undefined;
    const ttl = spec.cache === false ? 0 : cacheTtl(spec.cache);
    const key = requestKey("GET", url.href, null, headers);
    input = await dedupe(key, ttl, async (sig) => {
      const res = await fetchWithPolicy(url, init, {
        timeout: typeof spec.timeout === "number" ? spec.timeout : undefined,
        retry,
        fetchImpl: /** @type {typeof fetch|undefined} */ (options.fetch),
        signal: sig,
        onRetry: (info) => ctx?.events?.emit("retry", { url: spec.url, ...info }),
      });
      return {
        bytes: new Uint8Array(await res.arrayBuffer()),
        name: url.pathname,
        contentType: res.headers.get("content-type") ?? "",
      };
    }, signal);
  }
  const format = detectFormat(spec, input.name, input.contentType, input.bytes);
  const encoding = typeof spec.encoding === "string" ? spec.encoding : "utf-8";
  /** @type {Record<string, unknown>[]} */
  let rows;
  /** @type {unknown} */
  let raw;
  if (format === "xlsx") {
    const buf = input.bytes.buffer.slice(
      input.bytes.byteOffset,
      input.bytes.byteOffset + input.bytes.byteLength,
    );
    rows = await rowsFromXlsx(/** @type {ArrayBuffer} */ (buf), spec);
    raw = { format, name: input.name, sheet: spec.sheet ?? 0 };
  } else if (format === "json") {
    const text = decodeText(encoding, input.bytes);
    try {
      raw = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch (err) {
      throw new CodlookVizError(ErrorCodes.DATASOURCE_FAILED, "File is not valid JSON", {
        path: "$.datasource",
        details: { name: input.name, body: text.slice(0, 200) },
        cause: err,
      });
    }
    rows = rowsFromJson(raw, spec);
  } else if (format === "csv") {
    const text = decodeText(encoding, input.bytes);
    raw = text;
    rows = rowsFromCsv(text, spec);
  } else {
    throw new CodlookVizError(ErrorCodes.SCHEMA_INVALID, `Unknown file format "${format}"`, {
      path: "$.datasource.format",
    });
  }
  if (spec.infer === true) rows = inferRows(rows);
  if (isPlainObject(spec.mapping)) {
    rows = applyMapping(rows, /** @type {any} */ (spec.mapping), scope).rows;
  }
  return { rows, total: rows.length, raw };
}

/** @type {import("../core/registry.js").DataSourceAdapter} */
export default { schema, fetch: fetchFile };
