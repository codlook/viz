import { assert, test } from "../harness.js";
import graphql, { connectionMapping, isMutation } from "../../src/datasource/graphql.js";
import { clearRequestCache } from "../../src/datasource/http.js";

/** @param {unknown} body @param {number} [status] */
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** @param {(body: any, n: number) => Response} handler */
function gqlFetch(handler) {
  /** @type {{ url: string, body: any, headers: any }[]} */
  const calls = [];
  /** @type {typeof fetch} */
  const f = (input, init = {}) => {
    const body = JSON.parse(String(init.body));
    calls.push({ url: String(input), body, headers: init.headers });
    return Promise.resolve(handler(body, calls.length));
  };
  return { fetch: f, calls };
}
/** @param {Record<string, unknown>} options */
const ctxWith = (options) => /** @type {any} */ ({ options, events: { emit() {} } });

test("graphql: posts query/variables/operationName with headers and auth; single root field maps to rows", async () => {
  clearRequestCache();
  const { fetch, calls } = gqlFetch(() =>
    json({ data: { regions: [{ name: "Ege", total: 10 }, { name: "Marmara", total: 20 }] } })
  );
  const ctx = ctxWith({ fetch, auth: { type: "apiKey", key: "K9" } });
  const res = await graphql.fetch({
    spec: {
      type: "graphql",
      url: "https://g.test/graphql",
      query: "query Regions($year: Int) { regions(year: $year) { name total } }",
      variables: { year: 2026 },
      operationName: "Regions",
      headers: { "X-Tenant": "t1" },
    },
    scope: {},
    ctx,
  });
  assert.deepEqual(res.rows, [{ name: "Ege", total: 10 }, { name: "Marmara", total: 20 }]);
  assert.equal(calls[0].body.operationName, "Regions");
  assert.deepEqual(calls[0].body.variables, { year: 2026 });
  assert.equal(calls[0].headers["X-API-Key"], "K9");
  assert.equal(calls[0].headers["X-Tenant"], "t1");
  assert.equal(calls[0].headers["Content-Type"], "application/json");
});

test("graphql: errors array fails, allowPartial keeps data, HTTP 500 retried for queries", async () => {
  clearRequestCache();
  const errs = gqlFetch(() =>
    json({ data: null, errors: [{ message: "Not authorised" }, { message: "Bad field" }] })
  );
  const err = await assert.rejects(() =>
    graphql.fetch({
      spec: { type: "graphql", url: "https://g.test/graphql", query: "{ a }" },
      scope: {},
      ctx: ctxWith({ fetch: errs.fetch }),
    })
  );
  assert.match(String(err), /Not authorised; Bad field/);
  assert.equal(/** @type {any} */ (err).details.errors.length, 2);
  const partial = gqlFetch(() =>
    json({ data: { a: [{ x: 1 }] }, errors: [{ message: "partial" }] })
  );
  const ok = await graphql.fetch({
    spec: { type: "graphql", url: "https://g.test/graphql", query: "{ a }", allowPartial: true },
    scope: {},
    ctx: ctxWith({ fetch: partial.fetch }),
  });
  assert.deepEqual(ok.rows, [{ x: 1 }]);
  const flaky = gqlFetch((_b, n) =>
    n === 1 ? new Response("down", { status: 503 }) : json({ data: { a: [] } })
  );
  const r = await graphql.fetch({
    spec: {
      type: "graphql",
      url: "https://g.test/graphql",
      query: "query { a }",
      retry: { delay: 1 },
    },
    scope: {},
    ctx: ctxWith({ fetch: flaky.fetch }),
  });
  assert.equal(flaky.calls.length, 2);
  assert.equal(r.rows.length, 0);
  clearRequestCache();
});

test("graphql: mutations are never retried or cached", async () => {
  clearRequestCache();
  assert.equal(isMutation("  # comment\n mutation Add { add }"), true);
  assert.equal(isMutation("query { x }"), false);
  const m = gqlFetch(() => new Response("down", { status: 503 }));
  await assert.rejects(() =>
    graphql.fetch({
      spec: {
        type: "graphql",
        url: "https://g.test/graphql",
        query: 'mutation { addNote(text: "x") { id } }',
      },
      scope: {},
      ctx: ctxWith({ fetch: m.fetch }),
    })
  );
  assert.equal(m.calls.length, 1);
  const ok = gqlFetch((_b, n) => json({ data: { addNote: { id: n } } }));
  const spec = {
    type: "graphql",
    url: "https://g.test/graphql",
    query: "mutation { addNote { id } }",
    cache: 60000,
  };
  const a = await graphql.fetch({ spec, scope: {}, ctx: ctxWith({ fetch: ok.fetch }) });
  const b = await graphql.fetch({ spec, scope: {}, ctx: ctxWith({ fetch: ok.fetch }) });
  assert.deepEqual([a.rows[0].id, b.rows[0].id], [1, 2]);
});

test("graphql: Relay connection auto-detected and paginated with cursors", async () => {
  clearRequestCache();
  const nodes = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: `N${i + 1}` }));
  const { fetch, calls } = gqlFetch((body) => {
    const first = body.variables.first;
    const start = body.variables.after ? Number(body.variables.after) : 0;
    const slice = nodes.slice(start, start + first);
    return json({
      data: {
        customers: {
          totalCount: nodes.length,
          edges: slice.map((n) => ({ cursor: String(n.id), node: n })),
          pageInfo: {
            endCursor: String(start + slice.length),
            hasNextPage: start + slice.length < nodes.length,
          },
        },
      },
    });
  });
  const res = await graphql.fetch({
    spec: {
      type: "graphql",
      url: "https://g.test/graphql",
      query:
        "query($first: Int, $after: String) { customers(first: $first, after: $after) { edges { node { id name } } pageInfo { endCursor hasNextPage } } }",
      pagination: { mode: "all", type: "cursor", pageSize: 2 },
    },
    scope: {},
    ctx: ctxWith({ fetch }),
  });
  assert.equal(res.rows.length, 5);
  assert.equal(res.total, 5);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[1].body.variables, { first: 2, after: "2" });
  assert.deepEqual(connectionMapping("x.y", { total: "data.x.y.count" }), {
    items: "data.x.y.edges[].node",
    cursor: "data.x.y.pageInfo.endCursor",
    hasMore: "data.x.y.pageInfo.hasNextPage",
    total: "data.x.y.count",
  });
});

test("graphql: nested data mapping with fields and explicit connection path", async () => {
  clearRequestCache();
  const { fetch } = gqlFetch(() =>
    json({
      data: {
        org: {
          teams: {
            edges: [{ node: { id: "t1", lead: { name: "Ayşe" }, members: [{}, {}] } }],
            pageInfo: { endCursor: null, hasNextPage: false },
          },
        },
      },
    })
  );
  const res = await graphql.fetch({
    spec: {
      type: "graphql",
      url: "https://g.test/graphql",
      query: "{ org { teams { edges { node { id } } } } }",
      connection: "org.teams",
      mapping: { fields: { id: "id", lead: "lead.name", size: "members.length" } },
    },
    scope: {},
    ctx: ctxWith({ fetch }),
  });
  assert.deepEqual(res.rows, [{ id: "t1", lead: "Ayşe", size: 2 }]);
  assert.equal(res.cursor, null);
});

test("graphql: server mode variables carry page, sort and filters", async () => {
  clearRequestCache();
  const { fetch, calls } = gqlFetch(() =>
    json({ data: { orders: { items: [{ id: 1 }], total: 40 } } })
  );
  const res = await graphql.fetch({
    spec: {
      type: "graphql",
      url: "https://g.test/graphql",
      query:
        "query($page: Int, $pageSize: Int, $sort: String, $q: String) { orders { items { id } total } }",
      pagination: { mode: "server", pageSize: 10, sortParam: "sort", searchParam: "q" },
      mapping: { items: "data.orders.items", total: "data.orders.total" },
    },
    scope: {
      query: {
        page: 2,
        pageSize: 10,
        sort: [{ field: "id", dir: "desc" }],
        filters: {},
        search: "x",
      },
    },
    ctx: ctxWith({ fetch }),
  });
  assert.deepEqual(calls[0].body.variables, { page: 2, pageSize: 10, sort: "id:desc", q: "x" });
  assert.equal(res.pageCount, 4);
});

test("graphql: mapping.items is relative to data, as documented", async () => {
  clearRequestCache();
  const payload = {
    data: {
      regions: [{ region: "Ege", total: 5 }, { region: "Marmara", total: 3 }],
      meta: { count: 2 },
    },
  };
  /** @type {typeof fetch} */
  const fetchImpl = () =>
    Promise.resolve(
      new Response(JSON.stringify(payload), { headers: { "Content-Type": "application/json" } }),
    );
  const ctx = /** @type {any} */ ({ options: { fetch: fetchImpl }, events: { emit() {} } });
  const run = (/** @type {Record<string, unknown>} */ mapping) =>
    graphql.fetch({
      spec: {
        type: "graphql",
        url: "https://api.test/graphql",
        query: "{ regions { region total } meta { count } }",
        mapping,
        cache: false,
      },
      scope: {},
      ctx,
    });
  const relative = await run({ items: "regions", total: "meta.count" });
  assert.equal(relative.rows.length, 2);
  assert.equal(relative.total, 2);
  const absolute = await run({ items: "data.regions" });
  assert.equal(absolute.rows.length, 2);
});
