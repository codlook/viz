import { assert, test } from "../harness.js";
import rest, { encodeBody } from "../../src/datasource/rest.js";
import {
  applyMapping,
  buildUrl,
  clearRequestCache,
  dedupe,
  fetchWithPolicy,
  getDeep,
  parseCsv,
  resolveAuth,
} from "../../src/datasource/http.js";
import {
  loadPages,
  normalizePagination,
  pageParams,
  queryFromScope,
} from "../../src/datasource/paging.js";
import { CodlookChartError } from "../../src/core/errors.js";

/** @param {unknown} body @param {ResponseInit & { url?: string }} [init] */
const json = (body, init = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });

/**
 * Fake fetch that records calls and answers from a handler.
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

/** @param {Record<string, unknown>} options */
const ctxWith = (options) => /** @type {any} */ ({ options, events: { emit() {} } });
const noSleep = () => Promise.resolve();

test("buildUrl: params, arrays, dates, relative with baseUrl, unsafe schemes", () => {
  const u = buildUrl("https://api.example.com/v1/sales", {
    region: "Ege",
    ids: [1, 2],
    d: new Date("2026-01-02T00:00:00Z"),
    skip: null,
  });
  assert.equal(
    u.href,
    "https://api.example.com/v1/sales?region=Ege&ids=1&ids=2&d=2026-01-02T00%3A00%3A00.000Z",
  );
  assert.equal(
    buildUrl("/api/x", { a: 1 }, "https://host.test/app/").href,
    "https://host.test/api/x?a=1",
  );
  assert.throws(() => buildUrl("javascript:alert(1)"), /not allowed/);
  assert.throws(() => buildUrl("file:///etc/passwd"), /not allowed/);
  assert.throws(() => buildUrl("ftp://x/y"), /not allowed/);
});

test("resolveAuth: providers from options, never from the spec", async () => {
  const bearer = await resolveAuth(
    { type: "rest" },
    ctxWith({ auth: { type: "bearer", token: "T1" } }),
  );
  assert.equal(bearer.headers.Authorization, "Bearer T1");
  const key = await resolveAuth(
    { type: "rest" },
    ctxWith({ auth: { type: "apiKey", key: "K", in: "query", name: "api_key" } }),
  );
  assert.deepEqual(key.query, { api_key: "K" });
  const basic = await resolveAuth(
    { type: "rest" },
    ctxWith({ auth: { type: "basic", username: "ali", password: "şifre" } }),
  );
  assert.match(basic.headers.Authorization, /^Basic /);
  const fn = await resolveAuth({ type: "rest" }, ctxWith({ auth: () => ({ "X-Token": "abc" }) }));
  assert.equal(fn.headers["X-Token"], "abc");
  const named = await resolveAuth(
    { type: "rest", auth: "crm" },
    ctxWith({
      auth: { crm: { type: "bearer", token: "C" }, default: { type: "bearer", token: "D" } },
    }),
  );
  assert.equal(named.headers.Authorization, "Bearer C");
  const def = await resolveAuth(
    { type: "rest" },
    ctxWith({
      auth: { crm: { type: "bearer", token: "C" }, default: { type: "bearer", token: "D" } },
    }),
  );
  assert.equal(def.headers.Authorization, "Bearer D");
  const off = await resolveAuth(
    { type: "rest", auth: false },
    ctxWith({ auth: { type: "bearer", token: "T1" } }),
  );
  assert.deepEqual(off.headers, {});
  await assert.rejects(
    () => resolveAuth({ type: "rest", auth: { type: "bearer", token: "leak" } }, ctxWith({})),
    /must not be in the spec/,
  );
  await assert.rejects(
    () => resolveAuth({ type: "rest", auth: "missing" }, ctxWith({ auth: {} })),
    /No auth provider/,
  );
});

test("fetchWithPolicy: retries retryable statuses with back-off, honours Retry-After, gives up", async () => {
  /** @type {number[]} */
  const delays = [];
  const { fetch, calls } = fakeFetch((_u, _i, n) =>
    n < 3
      ? new Response("busy", { status: 503, headers: n === 1 ? { "retry-after": "1" } : {} })
      : json({ ok: true })
  );
  const res = await fetchWithPolicy("https://x.test/a", { method: "GET" }, {
    fetchImpl: fetch,
    retry: { attempts: 3, delay: 10, factor: 3 },
    sleep: (ms) => {
      delays.push(ms);
      return Promise.resolve();
    },
  });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 3);
  assert.deepEqual(delays, [1000, 30]);
  const fail = fakeFetch(() => new Response("nope", { status: 500 }));
  const err = await assert.rejects(() =>
    fetchWithPolicy("https://x.test/b", { method: "GET" }, {
      fetchImpl: fail.fetch,
      retry: { attempts: 2, delay: 1 },
      sleep: noSleep,
    })
  );
  assert.ok(err instanceof CodlookChartError && err.code === "DATASOURCE_FAILED");
  assert.equal(/** @type {any} */ (err).details.status, 500);
  assert.equal(fail.calls.length, 2);
});

test("fetchWithPolicy: POST is not retried, 404 is not retried, network errors retry", async () => {
  const post = fakeFetch(() => new Response("x", { status: 503 }));
  await assert.rejects(() =>
    fetchWithPolicy("https://x.test/p", { method: "POST" }, {
      fetchImpl: post.fetch,
      sleep: noSleep,
    })
  );
  assert.equal(post.calls.length, 1);
  const nf = fakeFetch(() => new Response("x", { status: 404 }));
  await assert.rejects(
    () =>
      fetchWithPolicy("https://x.test/n", { method: "GET" }, {
        fetchImpl: nf.fetch,
        sleep: noSleep,
      }),
    /HTTP 404/,
  );
  assert.equal(nf.calls.length, 1);
  let n = 0;
  /** @type {typeof fetch} */
  const flaky =
    () => (++n < 2 ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve(json([1])));
  const res = await fetchWithPolicy("https://x.test/f", {}, {
    fetchImpl: flaky,
    retry: { delay: 1 },
    sleep: noSleep,
  });
  assert.equal(res.ok, true);
  assert.equal(n, 2);
});

test("fetchWithPolicy: timeout and caller cancellation", async () => {
  /** @type {typeof fetch} */
  const hang = (_u, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")));
    });
  const err = await assert.rejects(() =>
    fetchWithPolicy("https://x.test/slow", {}, { fetchImpl: hang, timeout: 20, retry: false })
  );
  assert.match(String(err), /timed out/);
  const ac = new AbortController();
  const p = fetchWithPolicy("https://x.test/slow", {}, {
    fetchImpl: hang,
    timeout: 0,
    retry: false,
    signal: ac.signal,
  });
  ac.abort();
  const cancelled = await assert.rejects(() => p);
  assert.equal(/** @type {Error} */ (cancelled).name, "AbortError");
});

test("mapping: items/total/cursor paths, [] flattening, fields, transform, csv, guessItems", () => {
  const payload = {
    data: {
      items: [{ id: 1, attrs: { name: "A" } }, { id: 2, attrs: { name: "B" } }],
      total: 20,
      next: "c2",
    },
  };
  const m = applyMapping(payload, {
    items: "data.items",
    total: "data.total",
    cursor: "data.next",
    fields: { id: "id", name: "attrs.name" },
  });
  assert.deepEqual(m.rows, [{ id: 1, name: "A" }, { id: 2, name: "B" }]);
  assert.equal(m.total, 20);
  assert.equal(m.cursor, "c2");
  const nested = {
    data: {
      users: {
        edges: [{ node: { id: 1, orders: [{ n: 1 }, { n: 2 }] } }, {
          node: { id: 2, orders: [{ n: 3 }] },
        }],
      },
    },
  };
  assert.deepEqual(getDeep(nested, "data.users.edges[].node.orders[]"), [{ n: 1 }, { n: 2 }, {
    n: 3,
  }]);
  const t = applyMapping([{ v: 1 }, { v: -1 }, { v: 2 }], {
    transform: "v > 0 ? { value: v * 10 } : null",
  });
  assert.deepEqual(t.rows, [{ value: 10 }, { value: 20 }]);
  assert.deepEqual(applyMapping({ results: [{ a: 1 }] }, undefined).rows, [{ a: 1 }]);
  assert.deepEqual(applyMapping({ data: { rows: [{ a: 2 }] } }, undefined).rows, [{ a: 2 }]);
  assert.deepEqual(applyMapping([1, 2], undefined).rows, [{ value: 1 }, { value: 2 }]);
  const csv = parseCsv('id;name;note\n1;"Ak, Ali";"çok ""iyi"""\r\n2;Veli;\n');
  assert.deepEqual(csv, [{ id: "1", name: "Ak, Ali", note: 'çok "iyi"' }, {
    id: "2",
    name: "Veli",
    note: "",
  }]);
});

test("pagination helpers: normalize, query from scope, params per type", () => {
  const pg = normalizePagination({
    mode: "server",
    type: "offset",
    pageSize: 25,
    sortParam: "sort",
    searchParam: "q",
    filterParams: "f_{field}",
  });
  const q = queryFromScope({
    query: {
      page: 3,
      pageSize: 10,
      sort: [{ field: "amount", dir: "desc" }],
      filters: { city: "İzmir", empty: "" },
      search: "ali",
    },
  }, pg);
  assert.deepEqual(q, {
    page: 3,
    pageSize: 10,
    sort: [{ field: "amount", dir: "desc" }],
    filters: { city: "İzmir" },
    search: "ali",
  });
  assert.deepEqual(pageParams(pg, { index: 0, number: 3, offset: 20, size: 10, cursor: null }, q), {
    offset: 20,
    limit: 10,
    sort: "amount:desc",
    q: "ali",
    f_city: "İzmir",
  });
  const cur = normalizePagination({ mode: "all", type: "cursor", pageSize: 2 });
  assert.deepEqual(
    pageParams(
      cur,
      { index: 1, number: 2, offset: 2, size: 2, cursor: "abc" },
      queryFromScope({}, cur),
    ),
    { limit: 2, cursor: "abc" },
  );
  assert.equal(normalizePagination(undefined).mode, "client");
});

test("rest: GET with params, headers and auth; mapping; dedupe shares one request", async () => {
  clearRequestCache();
  const { fetch, calls } = fakeFetch(() =>
    json({ data: { items: [{ id: 1 }, { id: 2 }], total: 2 } })
  );
  const ctx = ctxWith({
    fetch,
    auth: { type: "bearer", token: "tok" },
    baseUrl: "https://api.test/",
  });
  const spec = {
    type: "rest",
    url: "/sales",
    params: { region: "Ege" },
    headers: { "X-App": "lc" },
    mapping: { items: "data.items", total: "data.total" },
    cache: 1000,
  };
  const [a, b] = await Promise.all([
    rest.fetch({ spec, scope: {}, ctx }),
    rest.fetch({ spec, scope: {}, ctx }),
  ]);
  assert.equal(calls.length, 1, "concurrent identical requests are de-duplicated");
  assert.equal(calls[0].url.href, "https://api.test/sales?region=Ege");
  assert.equal(/** @type {any} */ (calls[0].init.headers).Authorization, "Bearer tok");
  assert.equal(/** @type {any} */ (calls[0].init.headers)["X-App"], "lc");
  assert.deepEqual(a.rows, [{ id: 1 }, { id: 2 }]);
  assert.equal(b.total, 2);
  await rest.fetch({ spec, scope: {}, ctx });
  assert.equal(calls.length, 1, "TTL cache answers the third call");
  await rest.fetch({ spec: { ...spec, cache: false }, scope: {}, ctx });
  assert.equal(calls.length, 2, "cache: false bypasses");
  clearRequestCache();
});

test("rest: POST json body, form body, server error details, non-JSON response", async () => {
  clearRequestCache();
  const { fetch, calls } = fakeFetch((u) =>
    u.pathname === "/bad"
      ? new Response("<html>boom</html>", { status: 400 })
      : u.pathname === "/text"
      ? new Response("plain", { headers: { "content-type": "text/plain" } })
      : json([{ ok: 1 }])
  );
  const ctx = ctxWith({ fetch });
  await rest.fetch({
    spec: { type: "rest", url: "https://a.test/create", method: "post", body: { name: "x" } },
    scope: {},
    ctx,
  });
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.body, '{"name":"x"}');
  assert.equal(/** @type {any} */ (calls[0].init.headers)["Content-Type"], "application/json");
  await rest.fetch({
    spec: {
      type: "rest",
      url: "https://a.test/create",
      method: "POST",
      body: { a: 1, b: "ç" },
      bodyType: "form",
    },
    scope: {},
    ctx,
  });
  assert.equal(calls[1].init.body, "a=1&b=%C3%A7");
  const err = await assert.rejects(() =>
    rest.fetch({ spec: { type: "rest", url: "https://a.test/bad", retry: false }, scope: {}, ctx })
  );
  assert.equal(/** @type {any} */ (err).details.status, 400);
  assert.match(/** @type {any} */ (err).details.body, /boom/);
  const textRes = await rest.fetch({
    spec: { type: "rest", url: "https://a.test/text", responseType: "text" },
    scope: {},
    ctx,
  });
  assert.deepEqual(textRes.rows, [{ value: "plain" }]);
  await assert.rejects(
    () =>
      rest.fetch({
        spec: { type: "rest", url: "https://a.test/text", responseType: "json" },
        scope: {},
        ctx,
      }),
    /not valid JSON/,
  );
  const h = { "Content-Type": "text/csv" };
  assert.equal(encodeBody({ a: 1 }, "json", h), '{"a":1}');
  assert.equal(h["Content-Type"], "text/csv", "existing content-type is kept");
  clearRequestCache();
});

test("rest: pagination mode all (page, offset, cursor) and maxPages guard", async () => {
  clearRequestCache();
  const all = Array.from({ length: 7 }, (_, i) => ({ id: i + 1 }));
  const byPage = fakeFetch((u) => {
    const page = Number(u.searchParams.get("page"));
    const size = Number(u.searchParams.get("pageSize"));
    return json({ items: all.slice((page - 1) * size, page * size), total: all.length });
  });
  const r1 = await rest.fetch({
    spec: {
      type: "rest",
      url: "https://p.test/x",
      pagination: { mode: "all", pageSize: 3 },
      mapping: { items: "items", total: "total" },
    },
    scope: {},
    ctx: ctxWith({ fetch: byPage.fetch }),
  });
  assert.equal(r1.rows.length, 7);
  assert.equal(byPage.calls.length, 3);
  assert.equal(r1.total, 7);
  const byOffset = fakeFetch((u) => {
    const off = Number(u.searchParams.get("offset"));
    const lim = Number(u.searchParams.get("limit"));
    return json(all.slice(off, off + lim));
  });
  const r2 = await rest.fetch({
    spec: {
      type: "rest",
      url: "https://p.test/y",
      pagination: { mode: "all", type: "offset", pageSize: 3 },
    },
    scope: {},
    ctx: ctxWith({ fetch: byOffset.fetch }),
  });
  assert.equal(r2.rows.length, 7);
  assert.equal(byOffset.calls.length, 3, "stops when a short page arrives");
  const byCursor = fakeFetch((u) => {
    const c = Number(u.searchParams.get("cursor") ?? 0);
    const lim = Number(u.searchParams.get("limit"));
    const slice = all.slice(c, c + lim);
    return json({ items: slice, next: c + lim < all.length ? String(c + lim) : null });
  });
  const r3 = await rest.fetch({
    spec: {
      type: "rest",
      url: "https://p.test/z",
      pagination: { mode: "all", type: "cursor", pageSize: 4 },
      mapping: { items: "items", cursor: "next" },
    },
    scope: {},
    ctx: ctxWith({ fetch: byCursor.fetch }),
  });
  assert.equal(r3.rows.length, 7);
  assert.equal(byCursor.calls.length, 2);
  assert.equal(byCursor.calls[1].url.searchParams.get("cursor"), "4");
  const endless = fakeFetch(() => json({ items: [{ id: 1 }], next: "again" }));
  await assert.rejects(
    () =>
      rest.fetch({
        spec: {
          type: "rest",
          url: "https://p.test/loop",
          pagination: { mode: "all", type: "cursor", maxPages: 5 },
          mapping: { items: "items", cursor: "next" },
        },
        scope: {},
        ctx: ctxWith({ fetch: endless.fetch }),
      }),
    /maxPages/,
  );
  assert.equal(endless.calls.length, 5);
  clearRequestCache();
});

test("rest: server mode sends the component's query state and returns page metadata", async () => {
  clearRequestCache();
  const { fetch, calls } = fakeFetch((u) =>
    json({ rows: [{ id: Number(u.searchParams.get("page")) }], count: 95 })
  );
  const spec = {
    type: "rest",
    url: "https://s.test/orders",
    pagination: {
      mode: "server",
      pageSize: 20,
      sortParam: "sort",
      sortFormat: "{dir}{field}",
      sortDirs: ["", "-"],
      searchParam: "q",
      filterParams: true,
    },
    mapping: { items: "rows", total: "count" },
  };
  const scope = {
    query: {
      page: 4,
      pageSize: 20,
      sort: [{ field: "date", dir: "desc" }, { field: "id", dir: "asc" }],
      filters: { status: "paid" },
      search: "ali",
    },
  };
  const res = await rest.fetch({ spec, scope, ctx: ctxWith({ fetch }) });
  const p = calls[0].url.searchParams;
  assert.equal(p.get("page"), "4");
  assert.equal(p.get("pageSize"), "20");
  assert.equal(p.get("sort"), "-date,id");
  assert.equal(p.get("q"), "ali");
  assert.equal(p.get("status"), "paid");
  assert.deepEqual(res.rows, [{ id: 4 }]);
  assert.equal(res.total, 95);
  assert.equal(res.pageCount, 5);
  assert.equal(res.page, 4);
  clearRequestCache();
});

test("dedupe: one caller aborting does not cancel the shared request", async () => {
  let aborted = false;
  let resolveWork = /** @type {(v: string) => void} */ (() => {});
  /** @param {AbortSignal} sig */
  const work = (sig) => {
    sig.addEventListener("abort", () => (aborted = true));
    return new Promise((r) => (resolveWork = r));
  };
  const a = new AbortController();
  const b = new AbortController();
  const pa = dedupe("k1", 0, work, a.signal);
  const pb = dedupe("k1", 0, work, b.signal);
  a.abort();
  await assert.rejects(() => pa);
  assert.equal(aborted, false);
  resolveWork("done");
  assert.equal(await pb, "done");
  const c = new AbortController();
  const pc = dedupe("k2", 0, work, c.signal);
  c.abort();
  await assert.rejects(() => pc);
  assert.equal(aborted, true, "last caller aborting cancels the request");
});

test("loadPages: client mode passes rows through with total fallback", async () => {
  const pg = normalizePagination(undefined);
  const r = await loadPages(
    pg,
    queryFromScope({}, pg),
    () => Promise.resolve({ rows: [{ a: 1 }] }),
  );
  assert.deepEqual(r, { rows: [{ a: 1 }], total: 1, cursor: null, raw: undefined });
});
