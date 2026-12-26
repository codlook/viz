// The distributable build (`deno task build` → dist/) must work exactly like the source: the
// code-split ESM entry renders components and lazy-loads vendors from dist/vendor. Skipped when
// dist/ has not been built.
import { assert, test } from "../harness.js";

const DIST = "/dist/codlook-chart/esm/index.js";
const tick = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

async function built() {
  try {
    const res = await fetch("/dist/integrity.json", { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

test.browser("dist: code-split ESM build renders chart and table, loading vendors from dist/vendor", async () => {
  if (!(await built())) return;
  const mod = await import(DIST);
  assert.ok(
    typeof mod.render === "function" && typeof mod.VERSION === "string",
    "dist exports render + VERSION",
  );
  const integrity = await (await fetch("/dist/integrity.json", { cache: "no-store" })).json();
  assert.equal(mod.VERSION, integrity.version, "bundle VERSION matches integrity.json");
  const el = document.createElement("div");
  el.style.width = "600px";
  document.body.append(el);
  const rows = [{ ay: "Oca", tutar: 10 }, { ay: "Şub", tutar: 14 }];
  const h = mod.render(el, {
    type: "column",
    data: rows,
    components: [
      { type: "chart", chart: "bar", xField: "ay", yField: "tutar", animation: false, height: 200 },
      { type: "table", columns: [{ field: "ay" }, { field: "tutar", type: "number" }] },
      { type: "stat", field: "tutar", fn: "sum" },
    ],
  });
  await h.ready;
  // ECharts is lazy-loaded from dist/vendor after the chart component mounts; wait for the canvas.
  const start = performance.now();
  while (!el.querySelector(".cc-chart canvas") && performance.now() - start < 8000) await tick(50);
  assert.ok(el.querySelector(".cc-chart canvas"), "chart canvas drawn by the bundled engine");
  assert.equal(el.querySelectorAll(".cc-grid tbody tr").length, 2);
  assert.equal(el.querySelector(".cc-stat-value")?.textContent, "24");
  const echartsUrl = mod.vendorUrl("echarts/echarts.esm.min.mjs");
  assert.ok(
    echartsUrl.includes("/dist/vendor/echarts/"),
    `vendor resolved inside dist: ${echartsUrl}`,
  );
  assert.ok((await fetch(echartsUrl, { method: "HEAD" })).ok, "vendor file served from dist");
  h.destroy();
  el.remove();
});

test.browser("dist: single-file bundle exposes the same API", async () => {
  if (!(await built())) return;
  const single = await import("/dist/codlook-chart/bundle/codlook-chart.min.js");
  const split = await import(DIST);
  const names = Object.keys(split).sort();
  assert.deepEqual(Object.keys(single).sort(), names, "same export list");
  assert.ok(
    names.includes("render") && names.includes("validate") && names.includes("sanitizeHtml"),
  );
});
