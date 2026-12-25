import { assert, test } from "../harness.js";
import { buildIndex, search, tokenize } from "../../docs/assets/search.js";

const PAGES = [
  {
    id: "chart-engine",
    title: "Chart Engine",
    group: "Motorlar",
    markdown:
      "# Chart Engine\n\nGrafik türleri.\n\n## Mum grafik\n\n`candlestick` türü OHLC verisi ister: openField, closeField.\n\n## Çizgi\n\nsmooth seçeneği.",
  },
  {
    id: "datagrid",
    title: "DataGrid",
    group: "Motorlar",
    markdown: "# DataGrid\n\nSayfalama için `pagination` ve `pageSize`.",
  },
  { id: "faq", title: "SSS", group: "Diğer", markdown: "# SSS\n\nİSTANBUL büyük harfle yazılmış." },
];

test("search: tokenizer is Turkish-aware and splits dotted keys", () => {
  assert.deepEqual(tokenize("İSTANBUL pageSize page.size"), [
    "istanbul",
    "pagesize",
    "page",
    "size",
    "page.size",
  ]);
  assert.deepEqual(tokenize("ve bir the"), []);
});

test("search: index sections by heading and rank title/heading matches first", () => {
  const index = buildIndex(PAGES);
  assert.equal(index.sections.filter((s) => s.page === "chart-engine").length, 3);
  const r = search(index, "candlestick");
  assert.equal(r.length, 1);
  assert.equal(r[0].page, "chart-engine");
  assert.equal(r[0].anchor, "mum-grafik");
  assert.ok(r[0].snippet.includes("candlestick"));
  const t = search(index, "chart engine");
  assert.equal(t[0].anchor, "", "page title match ranks the page root first");
  assert.equal(search(index, "istanbul")[0].page, "faq", "case-insensitive with Turkish İ");
  assert.equal(search(index, "pagin")[0].page, "datagrid", "prefix match");
  assert.deepEqual(search(index, "yok-böyle-şey"), []);
  assert.deepEqual(search(index, "  "), []);
});
