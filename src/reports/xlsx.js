// Excel export. `buildWorkbookModel` turns the report model into a neutral workbook description
// (sheets, typed cells, number formats, outline levels, SUBTOTAL formulas) that is unit tested
// under Deno; `renderXlsx` writes it with the vendored ExcelJS build.

import { CodlookVizError, ErrorCodes } from "../core/errors.js";
import { DEFAULT_LOCALE, isDecimalLike, toDate } from "../core/format.js";
import { translator } from "../core/i18n.js";
import { loadVendorScript } from "../core/vendor.js";
import { MESSAGES } from "./messages.js";
import { collectTables } from "./model.js";

/** @typedef {import("./component.js").ReportModel} ReportModel */
/** @typedef {{ value: unknown, numFmt?: string, bold?: boolean, fill?: string, align?: "left"|"center"|"right", formula?: string, color?: string }} SheetCell */
/** @typedef {{ cells: SheetCell[], outlineLevel?: number, kind: string }} SheetRow */
/** @typedef {{ name: string, title?: string, columns: { header: string, width: number, numFmt?: string }[], headerRowIndex: number, rows: SheetRow[], meta: string[][] }} SheetModel */

/**
 * Excel number format for a column type.
 * @param {string|undefined} type
 * @param {unknown} format
 * @param {string} currency
 */
export function numberFormat(type, format, currency) {
  const sym = currencySymbol(
    typeof format === "object" && format && "currency" in format
      ? String(/** @type {any} */ (format).currency)
      : currency,
  );
  switch (type) {
    case "currency":
    case "debit":
    case "credit":
    case "balance":
    case "amount":
      return `#,##0.00 "${sym}";[Red]-#,##0.00 "${sym}"`;
    case "number":
      return "#,##0.00";
    case "integer":
      return "0";
    case "percent":
      return "0.00%";
    case "date":
      return "dd.mm.yyyy";
    case "datetime":
      return "dd.mm.yyyy hh:mm";
    default:
      return undefined;
  }
}

/** @param {string} code */
function currencySymbol(code) {
  return /** @type {Record<string, string>} */ ({
    TRY: "₺",
    USD: "$",
    EUR: "€",
    GBP: "£",
    JPY: "¥",
  })[code] ?? code;
}

/**
 * Raw value for a cell: numbers stay numbers (Decimal → Number, Excel has no decimal type),
 * dates become Date objects, everything else is the displayed text.
 * @param {import("../core/registry.js").ExportCell} cell
 * @param {string|undefined} type
 */
export function cellValue(cell, type) {
  const v = cell.value;
  if (v === null || v === undefined || v === "") return cell.text || null;
  if (type === "date" || type === "datetime") return toDate(v) ?? cell.text;
  if (type === "boolean") return typeof v === "boolean" ? v : cell.text;
  if (typeof v === "number") return v;
  if (isDecimalLike(v)) return v.toNumber();
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && NUMERIC.has(type ?? "")) {
    return Number(v);
  }
  if (type === "percent" && typeof v === "number") return v;
  return cell.text;
}

const NUMERIC = new Set([
  "number",
  "integer",
  "currency",
  "percent",
  "debit",
  "credit",
  "balance",
  "amount",
]);

/**
 * @param {ReportModel} model
 * @returns {{ sheets: SheetModel[] }}
 */
export function buildWorkbookModel(model) {
  const msg = translator(MESSAGES, model.locale ?? DEFAULT_LOCALE);
  const tables = collectTables(model.sections);
  const used = new Set();
  const sheets = tables.map((t, i) => {
    const fallback = msg("sheetTable", { n: i + 1 });
    const base = (t.title || fallback).replace(/[\\/*?:[\]]/g, " ").slice(0, 28).trim() ||
      fallback;
    let name = base;
    let k = 2;
    while (used.has(name)) name = `${base} (${k++})`;
    used.add(name);
    return buildSheet(t, name, model);
  });
  if (!sheets.length) {
    sheets.push({
      name: msg("sheetReport"),
      columns: [{ header: msg("sheetInfo"), width: 40 }],
      headerRowIndex: 1,
      rows: [],
      meta: [[model.header.title], ...model.header.meta.map((m) => [m.label, m.value])],
    });
  }
  return { sheets };
}

/**
 * @param {import("../core/registry.js").TableModel} t
 * @param {string} name
 * @param {ReportModel} model
 * @returns {SheetModel}
 */
function buildSheet(t, name, model) {
  const currency = model.currency ?? "TRY";
  const columns = t.columns.map((c) => ({
    header: c.header,
    width: Math.max(
      8,
      Math.min(
        60,
        typeof c.width === "number"
          ? c.width / 7
          : NUMERIC.has(c.type ?? "")
          ? 16
          : Math.max(12, c.header.length + 4),
      ),
    ),
    numFmt: numberFormat(c.type, c.format, currency),
  }));
  const meta = [
    [model.header.title],
    ...(t.title && t.title !== model.header.title ? [[t.title]] : []),
    ...model.header.meta.map((m) => [m.label, m.value]),
  ];
  const headerRowIndex = meta.length + 2; // blank line after meta
  /** @type {SheetRow[]} */
  const rows = [];
  // Track data row ranges for SUBTOTAL formulas: stack of group start indexes.
  /** @type {number[]} */
  const groupStart = [];
  const firstDataRow = headerRowIndex + 1;
  t.rows.forEach((r, idx) => {
    const excelRow = firstDataRow + idx;
    if (r.kind === "group") {
      groupStart[r.level] = excelRow + 1;
      rows.push({
        kind: "group",
        outlineLevel: r.level,
        cells: [
          { value: r.label ?? "", bold: true, fill: "F1F5F9" },
          ...t.columns.slice(1).map(() => ({ value: null, fill: "F1F5F9" })),
        ],
      });
      return;
    }
    const isAgg = r.kind === "subtotal" || r.kind === "total";
    const start = r.kind === "subtotal" ? groupStart[r.level] ?? firstDataRow : firstDataRow;
    rows.push({
      kind: r.kind,
      outlineLevel: r.kind === "row" ? r.level : r.kind === "subtotal" ? r.level : undefined,
      cells: r.cells.map((cell, ci) => {
        const col = t.columns[ci];
        const numeric = NUMERIC.has(col.type ?? "");
        /** @type {SheetCell} */
        const out = {
          value: cellValue(cell, col.type),
          numFmt: columns[ci].numFmt,
          align: col.align,
          bold: isAgg,
        };
        if (
          isAgg && numeric && cell.value !== undefined && cell.value !== null && excelRow > start
        ) {
          const colLetter = columnLetter(ci + 1);
          out.formula = `SUBTOTAL(9,${colLetter}${start}:${colLetter}${excelRow - 1})`;
        }
        if (cell.classes?.includes("cv-negative")) out.color = "B91C1C";
        else if (cell.classes?.includes("cv-positive")) out.color = "15803D";
        return out;
      }),
    });
  });
  return { name, title: t.title, columns, headerRowIndex, rows, meta };
}

/** 1-based column index to Excel letters. @param {number} n */
export function columnLetter(n) {
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** @type {Promise<any>|null} */
let excelPromise = null;

export function loadExcelJS() {
  if (!excelPromise) {
    excelPromise = loadVendorScript("exceljs/exceljs.min.js").then(() => {
      const x = /** @type {any} */ (globalThis).ExcelJS;
      if (!x) throw new CodlookVizError(ErrorCodes.EXPORT_FAILED, "ExcelJS did not load");
      return x;
    }).catch((err) => {
      excelPromise = null;
      throw err;
    });
  }
  return excelPromise;
}

/**
 * Writes the workbook model with ExcelJS and returns an .xlsx Blob.
 * @param {{ sheets: SheetModel[] }} wb
 * @returns {Promise<Blob>}
 */
export async function renderXlsx(wb) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Codlook VIZ";
  workbook.created = new Date();
  for (const sheet of wb.sheets) {
    const ws = workbook.addWorksheet(sheet.name, {
      views: [{ state: "frozen", ySplit: sheet.headerRowIndex }],
    });
    sheet.meta.forEach((line, i) => {
      const row = ws.addRow(line);
      if (i === 0) row.font = { bold: true, size: 14 };
    });
    ws.addRow([]);
    const header = ws.addRow(sheet.columns.map((c) => c.header));
    header.font = { bold: true };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    sheet.columns.forEach((c, i) => {
      ws.getColumn(i + 1).width = c.width;
    });
    for (const r of sheet.rows) {
      const row = ws.addRow(r.cells.map((c) => c.value));
      if (r.outlineLevel) row.outlineLevel = r.outlineLevel;
      r.cells.forEach((c, i) => {
        const cell = row.getCell(i + 1);
        if (c.formula) cell.value = { formula: c.formula, result: c.value };
        if (c.numFmt && typeof c.value !== "string") cell.numFmt = c.numFmt;
        if (c.align) cell.alignment = { horizontal: c.align };
        const font = /** @type {Record<string, unknown>} */ ({});
        if (c.bold) font.bold = true;
        if (c.color) font.color = { argb: "FF" + c.color };
        if (Object.keys(font).length) cell.font = font;
        if (c.fill) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + c.fill } };
        }
      });
      if (r.kind === "total") {
        row.eachCell((/** @type {any} */ cell) => {
          cell.border = { top: { style: "thin" }, bottom: { style: "double" } };
        });
      }
    }
    if (sheet.rows.length) {
      ws.autoFilter = {
        from: { row: sheet.headerRowIndex, column: 1 },
        to: { row: sheet.headerRowIndex + sheet.rows.length, column: sheet.columns.length },
      };
    }
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
