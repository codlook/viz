import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";
import { CodlookChartError } from "../../src/core/errors.js";
import { registerLazyComponent } from "../../src/core/registry.js";

const sandbox = () => {
  const host = document.getElementById("sandbox") ?? document.body;
  const el = document.createElement("div");
  host.append(el);
  return el;
};

const rows = [
  { customer: "Acme", sales: 1200.5, prev: 1000 },
  { customer: "Beta", sales: 800, prev: 1000 },
];

test.browser("render stat with inline data, formatting and comparison", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "stat",
    title: "Toplam Satış",
    field: "sales",
    format: { type: "currency", currency: "TRY" },
    compare: { field: "prev", label: "önceki dönem" },
    data: rows,
  });
  await handle.ready;
  assert.ok(el.classList.contains("cc-root"));
  assert.equal(el.dataset.ccTheme, "light");
  assert.equal(el.querySelector(".cc-title")?.textContent, "Toplam Satış");
  assert.equal(
    el.querySelector(".cc-stat-value")?.textContent?.replace(/\u00a0/g, " "),
    "₺2.000,50",
  );
  const delta = el.querySelector(".cc-stat-delta");
  assert.ok(delta?.classList.contains("cc-zero") === false);
  assert.ok(delta?.textContent?.startsWith("%0,0") || delta?.textContent?.startsWith("+%0,0"));
  handle.destroy();
  assert.equal(el.children.length, 0);
});

test.browser("render throws synchronously on invalid specs", () => {
  const el = sandbox();
  assert.throws(() => render(el, /** @type {any} */ ({ title: "no type" })), "SCHEMA_INVALID");
  assert.throws(() => render(el, { type: "nope" }), "UNKNOWN_COMPONENT");
  assert.throws(() => render(el, JSON.parse('{"type":"stat","__proto__":{"x":1}}')), "UNSAFE_KEY");
  assert.throws(() => render(el, { type: "stat", fn: 5 }), "SCHEMA_INVALID");
  assert.throws(() => render("#does-not-exist", { type: "stat" }), "TARGET_NOT_FOUND");
});

test.browser("text and html components interpolate and sanitize", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "column",
    data: rows,
    components: [
      {
        type: "text",
        as: "h2",
        text: "{{ count }} müşteri, toplam {{ format(sum(rows, 'sales'), 'number:2') }}",
      },
      { type: "html", html: "<b>kalın</b><script>alert(1)</script>" },
    ],
  });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(el.querySelector("h2")?.textContent, "2 müşteri, toplam 2.000,50");
  assert.equal(el.querySelector(".cc-html b")?.textContent, "kalın");
  assert.equal(el.querySelector("script"), null);
  handle.destroy();
});

test.browser("row container inherits data, respects visible, and reports child errors", async () => {
  const el = sandbox();
  /** @type {CodlookChartError[]} */
  const errors = [];
  const handle = render(el, {
    type: "row",
    data: rows,
    components: [
      { type: "stat", id: "a", field: "sales", fn: "avg", format: "number:1" },
      { type: "stat", id: "hidden", field: "sales", visible: "params.show == true" },
      { type: "stat", id: "bad", field: "sales", fn: "nope" },
    ],
  }, { params: { show: false }, onError: (e) => errors.push(e) });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(el.querySelector('[data-cc-id="a"] .cc-stat-value')?.textContent, "1.000,3");
  assert.equal(el.querySelector('[data-cc-id="hidden"]'), null);
  assert.ok(el.querySelector('[data-cc-id="bad"] .cc-error'));
  assert.equal(errors.length, 1);
  assert.equal(errors[0].code, "UNKNOWN_AGGREGATOR");
  handle.destroy();
});

test.browser("handle.update, setData and setFilters re-render", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "stat",
    field: "sales",
    format: "integer",
    data: rows,
    filters: { field: "customer", op: "eq", value: "{{ filters.customer }}" },
  }, { filters: { customer: "Acme" } });
  await handle.ready;
  // filters in spec are structural; interpolation of filter values happens through expr filters, so expect all rows here
  assert.equal(el.querySelector(".cc-stat-value")?.textContent, "0");
  await handle.update({ filters: { expr: "customer == filters.customer" } });
  assert.equal(el.querySelector(".cc-stat-value")?.textContent, "1.201");
  await handle.setFilters({ customer: "Beta" });
  assert.equal(el.querySelector(".cc-stat-value")?.textContent, "800");
  await handle.setData([{ customer: "Beta", sales: 5 }]);
  assert.equal(el.querySelector(".cc-stat-value")?.textContent, "5");
  handle.destroy();
});

test.browser("named datasources are shared and theme can be dark", async () => {
  const el = sandbox();
  const handle = render(el, {
    type: "row",
    theme: "dark",
    datasources: { sales: { type: "static", data: rows } },
    components: [
      { type: "stat", id: "s1", datasource: "sales", field: "sales", format: "integer" },
      { type: "stat", id: "s2", datasource: { ref: "sales" }, fn: "count", format: "integer" },
    ],
  });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(el.dataset.ccMode, "dark");
  assert.equal(el.querySelector('[data-cc-id="s1"] .cc-stat-value')?.textContent, "2.001");
  assert.equal(el.querySelector('[data-cc-id="s2"] .cc-stat-value')?.textContent, "2");
  handle.destroy();
});

test.browser("lazy component failure renders an error and rejects ready", async () => {
  const el = sandbox();
  registerLazyComponent("broken-lazy", () => Promise.reject(new Error("boom")));
  const handle = render(el, { type: "broken-lazy" });
  const err = await assert.rejects(() => handle.ready, CodlookChartError);
  assert.equal(/** @type {CodlookChartError} */ (err).code, "UNKNOWN_COMPONENT");
  assert.ok(el.querySelector(".cc-error"));
  handle.destroy();
});
