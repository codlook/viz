import { assert, test } from "../harness.js";
import file, {
  cellValue,
  detectFormat,
  headerKeys,
  inferValue,
  parseRange,
  rowsFromJson,
  rowsFromMatrix,
  sheetMatrix,
} from "../../src/datasource/file.js";
import { parseCsv, parseCsvRows } from "../../src/core/data/csv.js";
import { clearRequestCache } from "../../src/datasource/http.js";
import { CodlookVizError } from "../../src/core/errors.js";
import { RenderContext } from "../../src/core/context.js";

/** @param {string} body @param {string} type */
const textResponse = (body, type) =>
  new Response(body, { status: 200, headers: { "content-type": type } });

/**
 * @param {(url: URL, init: RequestInit, n: number) => Response|Promise<Response>} handler
 */
function fakeFetch(handler) {
  /** @type {{ url: URL, init: RequestInit }[]} */
  const calls = [];
  /** @type {typeof fetch} */
  const f = (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    return Promise.resolve(handler(url, init, calls.length));
  };
  return { fetch: f, calls };
}

/** @param {Record<string, unknown>} options @param {Record<string, unknown>} [files] */
const ctxWith = (options, files = {}) => /** @type {any} */ ({
  options,
  files,
  events: { emit() {} },
});

const CSV = 'id;name;amount\n1;Ali;1.234,50\n2;"Ak, Veli";99\n';

test("parseCsv: explicit delimiter overrides detection; parseCsvRows keeps the raw matrix", () => {
  assert.deepEqual(parseCsv("a|b\n1|2\n", "|"), [{ a: "1", b: "2" }]);
  assert.deepEqual(parseCsv("a,b;c\n1,2;3\n"), [{ a: "1", "b;c": "2;3" }], "default: commas");
  assert.deepEqual(parseCsv("a\tb\n1\t2\n"), [{ a: "1", b: "2" }], "tab auto-detected");
  assert.deepEqual(parseCsvRows("a;b\n1;2\n\n3;4", ";"), [["a", "b"], ["1", "2"], ["3", "4"]]);
  assert.deepEqual(parseCsvRows("x,y\n1,2", "\\t"), [["x,y"], ["1,2"]], "\\\\t spells a tab");
});

test("file: header keys, matrix rows, header:false and skipRows", () => {
  assert.deepEqual(headerKeys(["id", "", "id", "__proto__", " name "]), [
    "id",
    "col2",
    "col3",
    "col4",
    "name",
  ]);
  const matrix = [["title row"], ["id", "name"], [1, "a"], [2]];
  assert.deepEqual(rowsFromMatrix(matrix, { skipRows: 1 }), [{ id: 1, name: "a" }, {
    id: 2,
    name: null,
  }]);
  assert.deepEqual(rowsFromMatrix([[1, "a"], [2, "b"]], { header: false }), [
    { col1: 1, col2: "a" },
    { col1: 2, col2: "b" },
  ]);
  assert.deepEqual(rowsFromMatrix([], {}), []);
});

test("file: infer converts numbers (both decimal styles), booleans and dd.MM.yyyy dates only", () => {
  assert.equal(inferValue("1.234,56"), 1234.56);
  assert.equal(inferValue("1,234.56"), 1234.56);
  assert.equal(inferValue("42"), 42);
  assert.equal(inferValue("-3,5"), -3.5);
  assert.equal(inferValue("true"), true);
  assert.equal(inferValue("false"), false);
  assert.equal(inferValue("05.01.2026"), "2026-01-05");
  assert.equal(inferValue("2026-01-05"), "2026-01-05");
  assert.equal(inferValue("1.2.3"), "1.2.3");
  assert.equal(inferValue("Ali"), "Ali");
  assert.equal(inferValue(""), "");
  assert.equal(inferValue(7), 7);
});

test("file: rowsFromJson handles arrays, path, array-of-arrays and guesses the row array", () => {
  assert.deepEqual(rowsFromJson([{ a: 1 }], {}), [{ a: 1 }]);
  assert.deepEqual(rowsFromJson({ data: { rows: [{ a: 2 }] } }, { path: "data.rows" }), [{
    a: 2,
  }]);
  assert.deepEqual(rowsFromJson({ items: [{ a: 3 }], meta: 1 }, {}), [{ a: 3 }]);
  assert.deepEqual(rowsFromJson([["id", "name"], [1, "x"]], {}), [{ id: 1, name: "x" }]);
  assert.deepEqual(rowsFromJson([[1, "x"]], { header: false }), [{ col1: 1, col2: "x" }]);
  assert.deepEqual(rowsFromJson([1, 2], {}), [{ value: 1 }, { value: 2 }]);
  assert.throws(() => rowsFromJson({ a: 1 }, { path: "missing" }), /not found/);
  assert.throws(() => rowsFromJson("text", {}), /array of rows/);
});

test("file: format detection by spec, extension, content type and content", () => {
  const enc = (/** @type {string} */ s) => new TextEncoder().encode(s);
  assert.equal(detectFormat({ format: "json" }, "x.csv", "", enc("a")), "json");
  assert.equal(detectFormat({}, "data.CSV", "", enc("a")), "csv");
  assert.equal(detectFormat({}, "data.json?v=2", "", enc("a")), "json");
  assert.equal(detectFormat({}, "report.xlsx", "", enc("a")), "xlsx");
  assert.equal(detectFormat({}, "/api/export", "text/csv; charset=utf-8", enc("a")), "csv");
  assert.equal(detectFormat({}, "/api/export", "application/json", enc("a")), "json");
  assert.equal(detectFormat({}, "blob", "", enc('[{"a":1}]')), "json");
  assert.equal(detectFormat({}, "blob", "", enc("a,b\n1,2")), "csv");
  assert.equal(detectFormat({}, "blob", "", enc("{not json")), "csv");
  assert.equal(detectFormat({}, "upload", "", new Uint8Array([0x50, 0x4b, 3, 4, 0])), "xlsx");
});

test("file: xlsx helpers — range parsing and cell value conversion", () => {
  assert.deepEqual(parseRange("A1:F200"), { r1: 1, c1: 1, r2: 200, c2: 6 });
  assert.deepEqual(parseRange("$B$2:$AA$10"), { r1: 2, c1: 2, r2: 10, c2: 27 });
  assert.deepEqual(parseRange("C3"), { r1: 3, c1: 3, r2: 3, c2: 3 });
  assert.throws(() => parseRange("1A"), /Invalid cell range/);
  assert.equal(cellValue(12.5), 12.5);
  assert.equal(cellValue("x"), "x");
  assert.equal(cellValue(null), null);
  assert.equal(cellValue(new Date(Date.UTC(2026, 0, 5))), "2026-01-05");
  assert.equal(cellValue(new Date(Date.UTC(2026, 0, 5, 9, 30))), "2026-01-05T09:30:00.000Z");
  assert.equal(cellValue({ formula: "A1*2", result: 84 }), 84);
  assert.equal(
    cellValue({ sharedFormula: "A1", result: new Date(Date.UTC(2026, 1, 1)) }),
    "2026-02-01",
  );
  assert.equal(cellValue({ richText: [{ text: "Çok " }, { text: "iyi" }] }), "Çok iyi");
  assert.equal(cellValue({ text: "Site", hyperlink: "https://x.test" }), "Site");
  assert.equal(cellValue({ error: "#DIV/0!" }), null);
  // sheetMatrix over a minimal ExcelJS-like workbook: sheet by index/name, range, blank rows.
  const cells = [
    ["id", "name", null],
    [1, { richText: [{ text: "A" }] }, null],
    [null, null, null],
    [
      2,
      "B",
      null,
    ],
  ];
  const ws = {
    name: "Satış",
    rowCount: cells.length,
    columnCount: 3,
    getRow: (/** @type {number} */ r) => ({
      getCell: (/** @type {number} */ c) => ({ value: cells[r - 1]?.[c - 1] ?? null }),
    }),
  };
  const wb = {
    worksheets: [{ name: "Empty", rowCount: 0, columnCount: 0, getRow: ws.getRow }, ws],
  };
  assert.deepEqual(sheetMatrix(wb, { sheet: "satış" }), [["id", "name", null], [1, "A", null], [
    2,
    "B",
    null,
  ]]);
  assert.deepEqual(sheetMatrix(wb, { sheet: 1, range: "A1:B2" }), [["id", "name"], [1, "A"]]);
  assert.deepEqual(sheetMatrix(wb, {}), []);
  assert.throws(() => sheetMatrix(wb, { sheet: "Yok" }), /Sheet "Yok" not found/);
});

test("file: fetches a CSV url with delimiter, infer and mapping; caches by url", async () => {
  clearRequestCache();
  const { fetch, calls } = fakeFetch(() => textResponse(CSV, "text/csv"));
  const ctx = ctxWith({ fetch, baseUrl: "https://files.test/" });
  const res = await file.fetch({
    spec: { type: "file", url: "/exports/sales.csv", infer: true, cache: 1000 },
    scope: {},
    ctx,
  });
  assert.equal(calls[0].url.href, "https://files.test/exports/sales.csv");
  assert.deepEqual(res.rows, [{ id: 1, name: "Ali", amount: 1234.5 }, {
    id: 2,
    name: "Ak, Veli",
    amount: 99,
  }]);
  assert.equal(res.total, 2);
  assert.equal(typeof res.raw, "string");
  const plain = await file.fetch({
    spec: { type: "file", url: "/exports/sales.csv", cache: 1000 },
    scope: {},
    ctx,
  });
  assert.equal(calls.length, 1, "same url served from the TTL cache");
  assert.equal(plain.rows[0].amount, "1.234,50", "strings stay strings without infer");
  const mapped = await file.fetch({
    spec: {
      type: "file",
      url: "/exports/sales.csv",
      cache: false,
      mapping: { fields: { kimlik: "id", ad: "name" } },
    },
    scope: {},
    ctx,
  });
  assert.deepEqual(mapped.rows, [{ kimlik: "1", ad: "Ali" }, { kimlik: "2", ad: "Ak, Veli" }]);
  const piped = await file.fetch({
    spec: { type: "file", url: "/pipe.txt", delimiter: "|", header: false, cache: false },
    scope: {},
    ctx: ctxWith({
      fetch: fakeFetch(() => textResponse("1|a;b\n2|c", "text/plain")).fetch,
      baseUrl: "https://files.test/",
    }),
  });
  assert.deepEqual(piped.rows, [{ col1: "1", col2: "a;b" }, { col1: "2", col2: "c" }]);
  clearRequestCache();
});

test("file: JSON url with path and skipRows, content sniffing without extension", async () => {
  clearRequestCache();
  const doc = { result: { rows: [{ id: 1 }, { id: 2 }, { id: 3 }] } };
  const { fetch } = fakeFetch((u) =>
    u.pathname.endsWith("/sniff")
      ? textResponse(JSON.stringify([{ a: 1 }]), "application/octet-stream")
      : textResponse(JSON.stringify(doc), "application/json")
  );
  const ctx = ctxWith({ fetch });
  const res = await file.fetch({
    spec: { type: "file", url: "https://f.test/data.json", path: "result.rows", skipRows: 1 },
    scope: {},
    ctx,
  });
  assert.deepEqual(res.rows, [{ id: 2 }, { id: 3 }]);
  assert.deepEqual(res.raw, doc);
  const sniffed = await file.fetch({
    spec: { type: "file", url: "https://f.test/sniff" },
    scope: {},
    ctx,
  });
  assert.deepEqual(sniffed.rows, [{ a: 1 }]);
  await assert.rejects(
    () =>
      file.fetch({
        spec: { type: "file", url: "https://f.test/sniff", format: "json", path: "nope" },
        scope: {},
        ctx,
      }),
    /not found/,
  );
  await assert.rejects(
    () =>
      file.fetch({
        spec: { type: "file", url: "https://f.test/data.json", format: "csv", header: false },
        scope: {},
        ctx: ctxWith({ fetch: fakeFetch(() => textResponse("{oops", "application/json")).fetch }),
      }).then((r) => {
        assert.deepEqual(r.rows, [{ col1: "{oops" }], "forced csv parses anything");
        return file.fetch({
          spec: { type: "file", url: "https://f.test/data.json", format: "json" },
          scope: {},
          ctx: ctxWith({
            fetch: fakeFetch(() => textResponse("{oops", "application/json")).fetch,
          }),
        });
      }),
    /not valid JSON/,
  );
  clearRequestCache();
});

test("file: files passed through render options by name (string, bytes, Blob)", async () => {
  const ctx = ctxWith({}, {
    csv: CSV,
    bytes: new TextEncoder().encode('[{"x":1}]'),
    blob: new Blob([CSV], { type: "text/csv" }),
  });
  const a = await file.fetch({ spec: { type: "file", name: "csv" }, scope: {}, ctx });
  assert.equal(a.rows.length, 2);
  assert.equal(a.rows[1].name, "Ak, Veli");
  const b = await file.fetch({ spec: { type: "file", name: "bytes" }, scope: {}, ctx });
  assert.deepEqual(b.rows, [{ x: 1 }]);
  const c = await file.fetch({ spec: { type: "file", name: "blob", infer: true }, scope: {}, ctx });
  assert.equal(c.rows[0].amount, 1234.5);
  const missing = await assert.rejects(() =>
    file.fetch({ spec: { type: "file", name: "nope" }, scope: {}, ctx })
  );
  assert.ok(missing instanceof CodlookVizError);
  assert.match(missing.message, /No file named "nope"/);
  await assert.rejects(
    () => file.fetch({ spec: { type: "file", name: "n" }, scope: {}, ctx: ctxWith({}, { n: 42 }) }),
    /must be a File, Blob/,
  );
  const rc = new RenderContext(/** @type {any} */ ({}), { files: { up: CSV } }, {
    name: "light",
  });
  assert.deepEqual(Object.keys(rc.files), ["up"], "RenderContext exposes options.files");
});

test("file: spec errors — url+name, neither, unsafe urls, unknown encoding, xlsx without a DOM", async () => {
  const ctx = ctxWith({ fetch: fakeFetch(() => textResponse(CSV, "text/csv")).fetch }, { f: CSV });
  await assert.rejects(
    () => file.fetch({ spec: { type: "file" }, scope: {}, ctx }),
    /exactly one of `url` or `name`/,
  );
  await assert.rejects(
    () =>
      file.fetch({
        spec: { type: "file", url: "https://x.test/a.csv", name: "f" },
        scope: {},
        ctx,
      }),
    /exactly one of/,
  );
  for (
    const bad of [
      "data:text/csv,a%2Cb",
      "blob:https://x.test/1",
      "file:///C:/x.csv",
      "javascript:1",
    ]
  ) {
    const err = await assert.rejects(() =>
      file.fetch({ spec: { type: "file", url: bad }, scope: {}, ctx })
    );
    assert.equal(/** @type {any} */ (err).code, "UNSAFE_URL", bad);
  }
  await assert.rejects(
    () => file.fetch({ spec: { type: "file", name: "f", encoding: "klingon" }, scope: {}, ctx }),
    /Unknown encoding/,
  );
  if (typeof document === "undefined") {
    const err = await assert.rejects(() =>
      file.fetch({ spec: { type: "file", name: "f", format: "xlsx" }, scope: {}, ctx })
    );
    assert.ok(err instanceof CodlookVizError && err.code === "DATASOURCE_FAILED");
    assert.match(err.message, /ExcelJS/);
  }
  const http = fakeFetch(() => new Response("gone", { status: 404 }));
  const err = await assert.rejects(() =>
    file.fetch({
      spec: { type: "file", url: "https://x.test/missing.csv", retry: false },
      scope: {},
      ctx: ctxWith({ fetch: http.fetch }),
    })
  );
  assert.equal(/** @type {any} */ (err).details.status, 404);
});
