// Usage snippets generated for the example galleries (examples/assets/snippets.js).
import { assert, test } from "../harness.js";
import { pascalCase, snippetsFor, TABS } from "../../examples/assets/snippets.js";

const rows = Array.from({ length: 12 }, (_, i) => ({ month: `M${i + 1}`, sales: (i + 1) * 100 }));
const spec = { type: "chart", chart: "line", data: rows, xField: "month", yField: "sales" };

test("snippets: pascalCase makes ASCII identifiers from Turkish titles", () => {
  assert.equal(pascalCase("Line – Aylık satış"), "LineAylikSatis");
  assert.equal(pascalCase("Şube/İl choropleth"), "SubeIlChoropleth");
  assert.equal(pascalCase("2026 özet"), "Ozet");
  assert.equal(pascalCase("–––", "Fallback"), "Fallback");
});

test("snippets: every tab is generated from the spec, data trimmed to a sample", () => {
  const out = snippetsFor(spec, { title: "Aylık satış", minHeight: 280 });
  assert.deepEqual(Object.keys(out).sort(), [...TABS].sort());
  const json = JSON.parse(out.json);
  assert.equal(json.data.length, 3, "JSON tab keeps the first rows only");
  assert.equal(json.chart, "line");
  for (const tab of /** @type {const} */ (["html", "react", "vue"])) {
    const code = out[tab];
    assert.ok(/import \{ render \} from "codlook-viz"/.test(code), tab + " imports render");
    assert.ok(/\/\/ … \+9 rows/.test(code), tab + " notes the omitted rows");
    assert.ok(/"xField": "month"/.test(code), tab + " carries the spec");
    assert.equal(code.includes('"data": ['), false, tab + " references the data variable instead");
  }
  assert.match(out.html, /render\("#viz", \{/);
  assert.match(out.react, /export function AylikSatis\(\)/);
  assert.match(out.react, /minHeight: 280/);
  assert.match(out.vue, /onBeforeUnmount\(\(\) => handle\?\.destroy\(\)\)/);
  assert.match(out.vue, /min-height: 280px/);
});

test("snippets: specs without data still produce valid literals", () => {
  const out = snippetsFor({ type: "stat", title: "Toplam", value: 42 });
  assert.match(out.html, /const data = \[\];/);
  assert.match(out.react, /export function Toplam\(\)/);
  assert.equal(JSON.parse(out.json).data.length, 0);
});
