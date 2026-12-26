import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

const sandbox = () => {
  const host = document.getElementById("sandbox") ?? document.body;
  const el = document.createElement("div");
  el.style.width = "600px";
  host.append(el);
  return el;
};

const rows = [
  { month: "Ocak", region: "Ege", city: "İzmir", sales: 100 },
  { month: "Ocak", region: "Ege", city: "Aydın", sales: 40 },
  { month: "Şubat", region: "Marmara", city: "İstanbul", sales: 200 },
];

test.browser("chart renders with ECharts and exports PNG/SVG/option", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "chart",
    chart: "bar",
    title: "Satış",
    xField: "month",
    yField: "sales",
    data: rows,
    animation: false,
  });
  await handle.ready;
  assert.ok(el.querySelector(".cv-chart-canvas canvas"), "canvas rendered");
  assert.equal(el.querySelector(".cv-title")?.textContent, "Satış");
  const png = await handle.export("png");
  assert.ok(png instanceof Blob && png.type === "image/png" && png.size > 100);
  const svg = await handle.export("svg");
  assert.ok(svg instanceof Blob && svg.type === "image/svg+xml");
  assert.ok((await /** @type {Blob} */ (svg).text()).includes("<svg"));
  const option = JSON.parse(String(await handle.export("option")));
  assert.deepEqual(option.series[0].data, [140, 200]);
  handle.destroy();
});

test.browser("chart drill down filters rows and shows breadcrumb", async () => {
  const el = sandbox();
  /** @type {any[]} */
  const drills = [];
  const handle = render(el, {
    type: "chart",
    chart: "bar",
    xField: "region",
    yField: "sales",
    data: rows,
    animation: false,
    drillDown: { levels: ["region", "city"] },
  });
  handle.on("drill", (e) => drills.push(e));
  await handle.ready;
  const chart = /** @type {any} */ (handle.instance);
  chart.onClick({ name: "Ege", value: 140, seriesName: "sales", dataIndex: 0 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(drills.length, 1);
  assert.deepEqual(chart.lastOption.xAxis.data, ["İzmir", "Aydın"]);
  assert.equal(/** @type {HTMLElement} */ (el.querySelector(".cv-breadcrumb")).hidden, false);
  assert.equal(el.querySelectorAll(".cv-breadcrumb button").length, 2);
  /** @type {HTMLButtonElement} */ (el.querySelector(".cv-breadcrumb button")).click();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(chart.lastOption.xAxis.data, ["Ege", "Marmara"]);
  handle.destroy();
});

test.browser("chart with no rows shows empty state and dark theme applies", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "chart",
    chart: "line",
    xField: "month",
    yField: "sales",
    data: [],
    theme: "dark",
    emptyText: "Veri yok",
  });
  await handle.ready;
  assert.equal(el.querySelector(".cv-empty")?.textContent, "Veri yok");
  assert.equal(el.dataset.cvMode, "dark");
  handle.destroy();
});

test.browser("chart empty state follows the render locale", async () => {
  for (
    const [locale, text] of [[undefined, "Gösterilecek veri yok"], ["en-US", "No data to display"]]
  ) {
    const el = sandbox();
    const spec = { type: "chart", chart: "bar", xField: "month", yField: "sales", data: [] };
    const handle = render(el, spec, { locale });
    await handle.ready;
    assert.equal(el.querySelector(".cv-empty")?.textContent, text);
    handle.destroy();
  }
});
