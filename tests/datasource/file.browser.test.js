// Browser-only checks for the file datasource: a real .xlsx built with the vendored ExcelJS is
// handed to render() through options.files and read back through a table; url must be http(s).
import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";
import { loadVendorScript } from "../../src/core/vendor.js";

/** @type {Promise<any>|null} */
let excelPromise = null;
function loadExcelJS() {
  if (!excelPromise) {
    excelPromise = loadVendorScript("exceljs/exceljs.min.js").then(() => {
      const x = /** @type {any} */ (globalThis).ExcelJS;
      if (!x) throw new Error("ExcelJS did not load");
      return x;
    });
  }
  return excelPromise;
}

/** Builds a two-sheet workbook with dates, numbers, a formula and rich text. */
async function buildWorkbook() {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Satış");
  ws.addRow(["Tarih", "Müşteri", "Tutar", "", "Tutar"]);
  ws.addRow([new Date(Date.UTC(2026, 0, 5)), "Ak, Ali", 1234.5, "x", 1]);
  ws.addRow([
    new Date(Date.UTC(2026, 0, 6, 9, 30)),
    { richText: [{ text: "Çok " }, { text: "iyi" }] },
    { formula: "C2*2", result: 2469 },
    null,
    2,
  ]);
  ws.addRow([]);
  ws.addRow([new Date(Date.UTC(2026, 0, 7)), "Veli", 10, null, 3]);
  const other = wb.addWorksheet("Özet");
  other.addRow(["başlık satırı"]);
  other.addRow(["bolge", "toplam"]);
  other.addRow(["Ege", 100]);
  other.addRow(["Marmara", 200]);
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

test.browser("file: an uploaded xlsx renders through a table via render options.files", async () => {
  const blob = await buildWorkbook();
  const el = document.createElement("div");
  document.body.append(el);
  const handle = render(el, {
    type: "table",
    datasource: { type: "file", name: "upload", sheet: "Satış" },
    columns: [
      { field: "Tarih", header: "Tarih", type: "date" },
      { field: "Müşteri", header: "Müşteri" },
      { field: "Tutar", header: "Tutar", type: "number" },
    ],
    columnMenu: false,
  }, { files: { upload: blob } });
  await handle.ready;
  const rows = /** @type {any} */ (handle.instance).rows;
  assert.equal(rows.length, 3, "blank row skipped");
  assert.deepEqual(Object.keys(rows[0]), ["Tarih", "Müşteri", "Tutar", "col4", "col5"]);
  assert.equal(rows[0].Tarih, "2026-01-05", "midnight dates are date-only");
  assert.equal(rows[1].Tarih, "2026-01-06T09:30:00.000Z");
  assert.equal(rows[0].Tutar, 1234.5, "numbers stay numbers");
  assert.equal(rows[1].Tutar, 2469, "formulas use their cached result");
  assert.equal(rows[1].Müşteri, "Çok iyi", "rich text is flattened");
  assert.equal(rows[0].col4, "x");
  assert.equal(rows[1].col4, null);
  assert.equal(el.querySelectorAll("tbody tr.cv-grid-row").length, 3);
  assert.match(el.textContent ?? "", /Ak, Ali/);
  handle.destroy();
  el.remove();
});

test.browser("file: sheet by index, range, skipRows and a File detected by extension", async () => {
  const blob = await buildWorkbook();
  const file = new File([blob], "veri.xlsx");
  const el = document.createElement("div");
  const byIndex = render(el, {
    type: "text",
    text: "{{ count }}",
    datasource: { type: "file", name: "f", sheet: 1, skipRows: 1 },
  }, { files: { f: file } });
  await byIndex.ready;
  const rows = /** @type {any} */ (byIndex.instance).rows;
  assert.deepEqual(rows, [{ bolge: "Ege", toplam: 100 }, { bolge: "Marmara", toplam: 200 }]);
  byIndex.destroy();
  const ranged = render(document.createElement("div"), {
    type: "text",
    text: "{{ count }}",
    datasource: { type: "file", name: "f", range: "B1:C3", header: false },
  }, { files: { f: file } });
  await ranged.ready;
  assert.deepEqual(/** @type {any} */ (ranged.instance).rows, [
    { col1: "Müşteri", col2: "Tutar" },
    { col1: "Ak, Ali", col2: 1234.5 },
    { col1: "Çok iyi", col2: 2469 },
  ]);
  ranged.destroy();
  /** @type {any[]} */
  const errors = [];
  const missing = render(document.createElement("div"), {
    type: "text",
    text: "x",
    datasource: { type: "file", name: "f", sheet: "Yok" },
  }, { files: { f: file }, onError: (e) => errors.push(e) });
  await missing.ready.catch(() => {});
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /Sheet "Yok" not found/);
  missing.destroy();
});

test.browser("file: data: and blob: urls are rejected, only http(s)/relative are fetched", async () => {
  const blobUrl = URL.createObjectURL(new Blob(["a,b\n1,2"], { type: "text/csv" }));
  try {
    for (const url of ["data:text/csv,a%2Cb%0A1%2C2", blobUrl]) {
      /** @type {any[]} */
      const errors = [];
      const h = render(document.createElement("div"), {
        type: "text",
        text: "x",
        datasource: { type: "file", url },
      }, { onError: (e) => errors.push(e) });
      await h.ready.catch(() => {});
      assert.equal(errors.length, 1, url);
      assert.equal(errors[0].code, "UNSAFE_URL", url);
      h.destroy();
    }
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
  /** @type {typeof fetch} */
  const fakeFetch = () =>
    Promise.resolve(
      new Response("id;ad\n1;Ali\n", { headers: { "content-type": "text/csv" } }),
    );
  const ok = render(document.createElement("div"), {
    type: "text",
    text: "{{ count }}",
    datasource: { type: "file", url: "/uploads/musteri.csv", infer: true, cache: false },
  }, { fetch: fakeFetch });
  await ok.ready;
  assert.deepEqual(/** @type {any} */ (ok.instance).rows, [{ id: 1, ad: "Ali" }]);
  ok.destroy();
});
