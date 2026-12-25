// Integration tests against the dev server's mock API (scripts/mock-api.js). They need the
// page to be served by scripts/serve.js, so they only run in the browser runner.
import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";
import { clearRequestCache } from "../../src/datasource/http.js";

const tick = (/** @type {number} */ ms = 30) => new Promise((r) => setTimeout(r, ms));
const onMock = () => typeof location !== "undefined" && location.port === "4173";

test.browser("rest: real round trip with page pagination, server summary and CSV", async () => {
  if (!onMock()) return;
  clearRequestCache();
  const target = document.createElement("div");
  document.body.append(target);
  const h = render(target, {
    type: "stat",
    field: "amount",
    label: "Ege cirosu",
    format: "currency",
    datasource: {
      type: "rest",
      url: "/api/sales",
      params: { region: "Ege" },
      pagination: { mode: "all", pageSize: 500 },
      mapping: { items: "data.items", total: "data.total" },
    },
  });
  await h.ready;
  const rows = /** @type {any} */ (h.instance).rows;
  assert.ok(rows.length > 300, `fetched all Ege rows (${rows.length})`);
  assert.ok(rows.every((/** @type {any} */ r) => r.region === "Ege"));
  const csv = render(document.createElement("div"), {
    type: "text",
    text: "{{ count }} satır",
    datasource: { type: "rest", url: "/api/sales.csv", params: { limit: 25 }, responseType: "csv" },
  });
  await csv.ready;
  assert.equal(/** @type {any} */ (csv.instance).rows.length, 25);
  assert.equal(typeof /** @type {any} */ (csv.instance).rows[0].amount, "string");
  h.destroy();
  csv.destroy();
  target.remove();
});

test.browser("rest: auth providers against the secured endpoint, retry on the flaky endpoint, timeout on the slow one", async () => {
  if (!onMock()) return;
  clearRequestCache();
  /** @type {any[]} */
  const errors = [];
  const denied = render(document.createElement("div"), {
    type: "text",
    text: "x",
    datasource: { type: "rest", url: "/api/secure/sales", retry: false },
  }, { onError: (e) => errors.push(e) });
  await denied.ready.catch(() => {});
  assert.equal(errors.length, 1);
  assert.equal(errors[0].details?.status, 401);
  const ok = render(document.createElement("div"), {
    type: "text",
    text: "{{ count }}",
    datasource: { type: "rest", url: "/api/secure/sales", mapping: { items: "data.items" } },
  }, { auth: { type: "bearer", token: "demo-token" } });
  await ok.ready;
  assert.equal(/** @type {any} */ (ok.instance).rows.length, 10);
  const viaKey = render(document.createElement("div"), {
    type: "text",
    text: "{{ count }}",
    datasource: {
      type: "rest",
      url: "/api/secure/sales",
      mapping: { items: "data.items" },
      cache: false,
    },
  }, { auth: { type: "apiKey", key: "demo-key", in: "query", name: "api_key" } });
  await viaKey.ready;
  assert.equal(/** @type {any} */ (viaKey.instance).rows.length, 10);
  /** @type {any[]} */
  const retries = [];
  const flaky = render(document.createElement("div"), {
    type: "text",
    text: "{{ count }}",
    datasource: {
      type: "rest",
      url: "/api/flaky",
      params: { every: 3, key: String(Date.now()) },
      retry: { attempts: 4, delay: 5 },
      mapping: { items: "data.items" },
      cache: false,
    },
  });
  flaky.on("retry", (e) => retries.push(e));
  await flaky.ready;
  assert.equal(/** @type {any} */ (flaky.instance).rows.length, 5);
  assert.ok(retries.length >= 1 && retries.length <= 3, `retried ${retries.length} times`);
  /** @type {any[]} */
  const slowErrors = [];
  const slow = render(document.createElement("div"), {
    type: "text",
    text: "x",
    datasource: {
      type: "rest",
      url: "/api/slow",
      params: { ms: 1500 },
      timeout: 100,
      retry: false,
    },
  }, { onError: (e) => slowErrors.push(e) });
  await slow.ready.catch(() => {});
  assert.match(slowErrors[0]?.message ?? "", /timed out/);
  for (const x of [denied, ok, viaKey, flaky, slow]) x.destroy();
});

test.browser("graphql: query with variables, Relay connection pagination and a mutation", async () => {
  if (!onMock()) return;
  clearRequestCache();
  const regions = render(document.createElement("div"), {
    type: "text",
    text: "{{ count }}",
    datasource: {
      type: "graphql",
      url: "/graphql",
      query: "query Regions($year: Int) { regions(year: $year) { region total count } }",
      variables: { year: 2026 },
    },
  });
  await regions.ready;
  const rr = /** @type {any} */ (regions.instance).rows;
  assert.equal(rr.length, 7);
  assert.ok(rr[0].total >= rr[1].total);
  const conn = render(document.createElement("div"), {
    type: "text",
    text: "{{ count }}",
    datasource: {
      type: "graphql",
      url: "/graphql",
      query:
        "query($first: Int, $after: String, $region: String) { sales(first: $first, after: $after, region: $region) { totalCount edges { node { id amount customer { name city } } } pageInfo { endCursor hasNextPage } } }",
      variables: { region: "Akdeniz" },
      pagination: { mode: "all", type: "cursor", pageSize: 100 },
      mapping: {
        fields: { id: "id", amount: "amount", customer: "customer.name", city: "customer.city" },
      },
    },
  });
  await conn.ready;
  const cr = /** @type {any} */ (conn.instance).rows;
  assert.ok(cr.length > 200, `all Akdeniz rows via cursors (${cr.length})`);
  assert.equal(typeof cr[0].customer, "string");
  const mutation = render(document.createElement("div"), {
    type: "text",
    text: "{{ rows[0].id }}",
    datasource: {
      type: "graphql",
      url: "/graphql",
      query: "mutation($text: String!) { addNote(text: $text) { id text } }",
      variables: { text: "test notu" },
    },
  });
  await mutation.ready;
  assert.ok(/** @type {any} */ (mutation.instance).rows[0].id >= 1);
  /** @type {any[]} */
  const errs = [];
  const bad = render(document.createElement("div"), {
    type: "text",
    text: "x",
    datasource: { type: "graphql", url: "/graphql", query: "{ broken }" },
  }, { onError: (e) => errs.push(e) });
  await bad.ready.catch(() => {});
  assert.match(errs[0]?.message ?? "", /Cannot query field/);
  for (const x of [regions, conn, mutation, bad]) x.destroy();
});

test.browser("websocket: live ticks stream into a table and stop on destroy", async () => {
  if (!onMock()) return;
  const target = document.createElement("div");
  document.body.append(target);
  /** @type {any[]} */
  const live = [];
  const h = render(target, {
    type: "table",
    id: "ticks",
    columns: [{ field: "symbol" }, { field: "price", type: "number" }],
    datasource: {
      type: "websocket",
      url: "/ws/ticks",
      mode: "upsert",
      key: "symbol",
      mapping: { items: "items" },
      throttle: 50,
      send: { subscribe: ["THYAO", "ASELS"] },
    },
  });
  h.on("data", (e) => live.push(e));
  await h.ready;
  await tick(1800);
  const rows = /** @type {any} */ (h.instance).rows;
  assert.ok(rows.length >= 1 && rows.length <= 2, `only subscribed symbols (${rows.length})`);
  assert.ok(live.some((e) => e.live), "live data events emitted");
  assert.ok(target.querySelectorAll("table.lc-grid tbody tr").length >= 1);
  h.destroy();
  const count = live.length;
  await tick(800);
  assert.equal(live.length, count, "no updates after destroy");
  target.remove();
});
