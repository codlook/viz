import { assert, test } from "../harness.js";
import odata, {
  buildODataQuery,
  entityUrl,
  odataFilter,
  odataIdent,
  odataLiteral,
} from "../../src/datasource/odata.js";
import { clearRequestCache } from "../../src/datasource/http.js";
import { CodlookVizError } from "../../src/core/errors.js";

/** @param {unknown} body @param {ResponseInit} [init] */
const json = (body, init = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });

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

/** @param {Record<string, unknown>} options */
const ctxWith = (options) => /** @type {any} */ ({ options, events: { emit() {} } });

test("odata: literals — quoting, escaping, numbers, booleans, dates, null", () => {
  assert.equal(odataLiteral("Ali"), "'Ali'");
  assert.equal(odataLiteral("O'Reilly"), "'O''Reilly'");
  assert.equal(odataLiteral("x' or 1 eq 1"), "'x'' or 1 eq 1'", "injection attempt is escaped");
  assert.equal(odataLiteral("'; drop--"), "'''; drop--'");
  assert.equal(odataLiteral(42), "42");
  assert.equal(odataLiteral(-1.5), "-1.5");
  assert.equal(odataLiteral(true), "true");
  assert.equal(odataLiteral(false), "false");
  assert.equal(odataLiteral(null), "null");
  assert.equal(odataLiteral(undefined), "null");
  assert.equal(odataLiteral(new Date(Date.UTC(2026, 0, 5, 10))), "2026-01-05T10:00:00.000Z");
  assert.equal(odataLiteral("2026-01-05"), "2026-01-05", "ISO date strings stay bare");
  assert.equal(odataLiteral("2026-01-05T10:00:00Z"), "2026-01-05T10:00:00Z");
  assert.equal(odataLiteral("2026-01-05 10:00"), "'2026-01-05 10:00'", "non-ISO is quoted");
  assert.throws(() => odataLiteral(NaN), /finite/);
  assert.throws(() => odataLiteral({}), /Unsupported/);
  assert.equal(odataIdent("Customer.City"), "Customer/City");
  assert.equal(odataIdent("Address/City"), "Address/City");
  assert.throws(() => odataIdent("Name eq 'x' or 1"), /Invalid OData property/);
  assert.throws(() => odataIdent("1abc"), /Invalid OData property/);
  assert.throws(() => odataIdent(""), /Invalid OData property/);
});

test("odata: odataFilter translates every pipeline operator", () => {
  const f = (/** @type {any} */ spec) => odataFilter(spec);
  assert.equal(f({ field: "status", value: "paid" }), "status eq 'paid'");
  assert.equal(f({ field: "status", op: "neq", value: "paid" }), "status ne 'paid'");
  assert.equal(f({ field: "amount", op: "gt", value: 10 }), "amount gt 10");
  assert.equal(f({ field: "amount", op: "gte", value: 10 }), "amount ge 10");
  assert.equal(f({ field: "amount", op: "lt", value: 10 }), "amount lt 10");
  assert.equal(f({ field: "amount", op: "lte", value: 10 }), "amount le 10");
  assert.equal(
    f({ field: "region", op: "in", value: ["Ege", "O'Da"] }),
    "region in ('Ege','O''Da')",
  );
  assert.equal(f({ field: "id", op: "in", value: [1, 2] }), "id in (1,2)");
  assert.equal(f({ field: "id", op: "in", value: [] }), "false");
  assert.equal(f({ field: "id", op: "nin", value: [1] }), "not (id in (1))");
  assert.equal(f({ field: "id", op: "nin", value: [] }), "true");
  assert.equal(f({ field: "name", op: "contains", value: "al" }), "contains(name,'al')");
  assert.equal(f({ field: "name", op: "notContains", value: "al" }), "not contains(name,'al')");
  assert.equal(f({ field: "name", op: "startsWith", value: "A" }), "startswith(name,'A')");
  assert.equal(f({ field: "name", op: "endsWith", value: "z" }), "endswith(name,'z')");
  assert.equal(
    f({ field: "name", op: "contains", value: "AL", caseSensitive: false }),
    "contains(tolower(name),tolower('AL'))",
  );
  assert.equal(
    f({ field: "date", op: "between", value: ["2026-01-01", "2026-01-31"] }),
    "(date ge 2026-01-01 and date le 2026-01-31)",
  );
  assert.equal(
    f({ field: "amount", op: "between", value: [1, 5] }),
    "(amount ge 1 and amount le 5)",
  );
  assert.throws(() => f({ field: "amount", op: "between", value: [1] }), /\[from, to\]/);
  assert.equal(f({ field: "note", op: "isNull" }), "note eq null");
  assert.equal(f({ field: "note", op: "notNull" }), "note ne null");
  assert.equal(f({ field: "note", op: "isEmpty" }), "(note eq null or note eq '')");
  assert.equal(f({ field: "note", op: "notEmpty" }), "(note ne null and note ne '')");
  assert.equal(f({ field: "active", op: "isTrue" }), "active eq true");
  assert.equal(f({ field: "active", op: "isFalse" }), "active eq false");
  assert.throws(() => f({ field: "a", op: "like", value: 1 }), /Unknown filter operator/);
  assert.throws(() => f({ expr: "amount > 1" }), /expr/);
  assert.throws(() => f({ field: "a eq 1 or b", value: 1 }), /Invalid OData property/);
  assert.throws(() => f("a eq 1"), /object or array/);
  assert.throws(() => f({ and: "x" }), /needs an array/);
});

test("odata: nested and/or/not groups, arrays as AND, empty groups vanish", () => {
  /** @type {any} */
  const a = { field: "a", value: 1 };
  /** @type {any} */
  const b = { field: "b", value: "x' or 1 eq 1" };
  /** @type {any} */
  const c = { field: "c", op: "gt", value: 2 };
  assert.equal(odataFilter([a, b]), "(a eq 1 and b eq 'x'' or 1 eq 1')");
  assert.equal(odataFilter({ and: [a] }), "a eq 1", "single child needs no parens");
  assert.equal(
    odataFilter({ or: [a, { and: [b, c] }] }),
    "(a eq 1 or (b eq 'x'' or 1 eq 1' and c gt 2))",
  );
  assert.equal(odataFilter({ not: a }), "not (a eq 1)");
  assert.equal(odataFilter({ not: { or: [a, c] } }), "not ((a eq 1 or c gt 2))");
  assert.equal(odataFilter({ and: [] }), "");
  assert.equal(odataFilter({ not: { and: [] } }), "");
  assert.equal(odataFilter([]), "");
  assert.equal(odataFilter(null), "");
  assert.equal(odataFilter(undefined), "");
});

test("odata: buildODataQuery from the spec alone", () => {
  assert.deepEqual(buildODataQuery({ url: "x" }), { $count: "true" });
  assert.deepEqual(
    buildODataQuery({
      url: "x",
      select: ["id", "Customer.Name"],
      expand: "Items($select=Qty)",
      filter: "Status eq 'open'",
      filters: [{ field: "Amount", op: "gte", value: 100 }],
      orderby: "Date desc",
      top: 50,
      skip: 100,
      count: false,
    }),
    {
      $select: "id,Customer/Name",
      $expand: "Items($select=Qty)",
      $filter: "(Status eq 'open') and Amount ge 100",
      $orderby: "Date desc",
      $top: "50",
      $skip: "100",
    },
  );
  assert.deepEqual(buildODataQuery({ url: "x", select: "a, b", skip: 0, top: 0 }), {
    $select: "a,b",
    $count: "true",
  });
  assert.throws(() => buildODataQuery({ url: "x", select: ["a b"] }), /Invalid OData property/);
  assert.equal(entityUrl("https://s.test/odata/", "Orders"), "https://s.test/odata/Orders");
  assert.equal(entityUrl("/odata", "/Orders"), "/odata/Orders");
  assert.equal(entityUrl("/odata/Orders", undefined), "/odata/Orders");
  assert.throws(() => entityUrl("/odata", "Orders?x=1"), /Invalid entity set/);
});

test("odata: buildODataQuery maps the component's server-mode query", () => {
  const query = {
    page: 3,
    pageSize: 25,
    sort: [{ field: "Date", dir: /** @type {const} */ ("desc") }, {
      field: "Customer.Name",
      dir: /** @type {const} */ ("asc"),
    }],
    filters: { City: "İzmir", Note: "O'Reilly" },
    search: "ali",
  };
  const q = buildODataQuery(
    { url: "x", filter: "Active eq true", searchFields: ["Customer.Name", "Note"], orderby: "Id" },
    query,
    { top: 25, skip: 50 },
  );
  assert.deepEqual(q, {
    $filter:
      "(Active eq true) and contains(City,'İzmir') and contains(Note,'O''Reilly') and (contains(Customer/Name,'ali') or contains(Note,'ali'))",
    $orderby: "Date desc,Customer/Name asc",
    $top: "25",
    $skip: "50",
    $count: "true",
  });
  const noSort = buildODataQuery(
    { url: "x", orderby: "Id" },
    { ...query, sort: [], search: "" },
    {},
  );
  assert.equal(noSort.$orderby, "Id", "spec orderby when the component sends no sort");
  // Search without searchFields is an explicit error; grid column names are validated too.
  assert.throws(
    () => buildODataQuery({ url: "x" }, { ...query, filters: {} }, {}),
    /searchFields/,
  );
  assert.throws(
    () => buildODataQuery({ url: "x" }, { ...query, search: "", filters: { "a eq 1 or b": "x" } }),
    /Invalid OData property/,
  );
});

test("odata: client mode GET with params, auth and mapping; @odata.count as total", async () => {
  clearRequestCache();
  const { fetch, calls } = fakeFetch(() =>
    json({
      "@odata.context": "https://s.test/odata/$metadata#Orders",
      "@odata.count": 120,
      value: [{ Id: 1, Customer: { Name: "A" } }, { Id: 2, Customer: { Name: "B" } }],
    })
  );
  const ctx = ctxWith({ fetch, auth: { type: "bearer", token: "tok" } });
  const res = await odata.fetch({
    spec: {
      type: "odata",
      url: "https://s.test/odata/",
      entity: "Orders",
      select: ["Id", "Customer.Name"],
      top: 2,
      params: { "api-version": "1" },
      headers: { "X-App": "cv" },
      mapping: { fields: { id: "Id", name: "Customer.Name" } },
      cache: 1000,
    },
    scope: {},
    ctx,
  });
  assert.equal(calls.length, 1);
  const u = calls[0].url;
  assert.equal(u.origin + u.pathname, "https://s.test/odata/Orders");
  assert.equal(u.searchParams.get("$select"), "Id,Customer/Name");
  assert.equal(u.searchParams.get("$top"), "2");
  assert.equal(u.searchParams.get("$count"), "true");
  assert.equal(u.searchParams.get("api-version"), "1");
  const headers = /** @type {Record<string, string>} */ (calls[0].init.headers);
  assert.equal(headers.Authorization, "Bearer tok");
  assert.equal(headers.Accept, "application/json");
  assert.equal(headers["X-App"], "cv");
  assert.deepEqual(res.rows, [{ id: 1, name: "A" }, { id: 2, name: "B" }]);
  assert.equal(res.total, 120);
  await odata.fetch({
    spec: {
      type: "odata",
      url: "https://s.test/odata/",
      entity: "Orders",
      select: ["Id", "Customer.Name"],
      top: 2,
      params: { "api-version": "1" },
      headers: { "X-App": "cv" },
      cache: 1000,
    },
    scope: {},
    ctx,
  });
  assert.equal(calls.length, 1, "TTL cache answers the second call");
  clearRequestCache();
  const single = fakeFetch(() => json({ "@odata.context": "x", Id: 7, Name: "Tek" }));
  const one = await odata.fetch({
    spec: { type: "odata", url: "https://s.test/odata/Orders(7)" },
    scope: {},
    ctx: ctxWith({ fetch: single.fetch }),
  });
  assert.deepEqual(
    one.rows,
    [{ "@odata.context": "x", Id: 7, Name: "Tek" }],
    "single entity → one row",
  );
  assert.equal(one.total, 1);
  await assert.rejects(
    () => odata.fetch({ spec: { type: "odata", url: "javascript:1" }, scope: {}, ctx }),
    /not allowed/,
  );
  await assert.rejects(
    () => odata.fetch({ spec: { type: "odata" }, scope: {}, ctx }),
    /needs a url/,
  );
  const failing = fakeFetch(() => new Response("boom", { status: 500 }));
  const err = await assert.rejects(() =>
    odata.fetch({
      spec: { type: "odata", url: "https://s.test/odata/Orders", retry: false },
      scope: {},
      ctx: ctxWith({ fetch: failing.fetch }),
    })
  );
  assert.ok(err instanceof CodlookVizError && err.code === "DATASOURCE_FAILED");
  clearRequestCache();
});

test("odata: mode all follows @odata.nextLink (absolute and relative) and respects maxPages", async () => {
  clearRequestCache();
  const all = Array.from({ length: 7 }, (_, i) => ({ Id: i + 1 }));
  const { fetch, calls } = fakeFetch((u) => {
    const skip = Number(u.searchParams.get("$skiptoken") ?? 0);
    const page = all.slice(skip, skip + 3);
    const nextSkip = skip + 3;
    /** @type {Record<string, unknown>} */
    const body = { "@odata.count": all.length, value: page };
    if (nextSkip < all.length) {
      body["@odata.nextLink"] = nextSkip === 3
        ? `https://s.test/odata/Orders?$skiptoken=${nextSkip}`
        : `Orders?$skiptoken=${nextSkip}`;
    }
    return json(body);
  });
  const res = await odata.fetch({
    spec: {
      type: "odata",
      url: "https://s.test/odata/",
      entity: "Orders",
      pagination: { mode: "all" },
    },
    scope: {},
    ctx: ctxWith({ fetch, auth: { type: "apiKey", key: "K", in: "query", name: "key" } }),
  });
  assert.equal(res.rows.length, 7);
  assert.equal(res.total, 7);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url.searchParams.get("$top"), null, "no $top unless pageSize is set");
  // The api key travels with every nextLink request too (URLSearchParams re-encodes `$`).
  assert.equal(calls[1].url.origin + calls[1].url.pathname, "https://s.test/odata/Orders");
  assert.equal(calls[1].url.searchParams.get("$skiptoken"), "3");
  assert.equal(calls[1].url.searchParams.get("key"), "K");
  assert.equal(calls[2].url.origin + calls[2].url.pathname, "https://s.test/odata/Orders");
  assert.equal(calls[2].url.searchParams.get("$skiptoken"), "6", "relative nextLink resolved");
  assert.equal(calls[2].url.searchParams.get("key"), "K");
  assert.equal(/** @type {any} */ (res).pageCount, 3);
  clearRequestCache();
  const sized = fakeFetch(() => json({ value: [{ Id: 1 }] }));
  await odata.fetch({
    spec: {
      type: "odata",
      url: "https://s.test/odata/Orders",
      pagination: { mode: "all", pageSize: 500 },
    },
    scope: {},
    ctx: ctxWith({ fetch: sized.fetch }),
  });
  assert.equal(sized.calls[0].url.searchParams.get("$top"), "500");
  const endless = fakeFetch(() =>
    json({ value: [{ Id: 1 }], "@odata.nextLink": "https://s.test/odata/Orders?$skiptoken=1" })
  );
  await assert.rejects(
    () =>
      odata.fetch({
        spec: {
          type: "odata",
          url: "https://s.test/odata/Orders",
          pagination: { mode: "all", maxPages: 4 },
          cache: false,
        },
        scope: {},
        ctx: ctxWith({ fetch: endless.fetch }),
      }),
    /maxPages/,
  );
  assert.equal(endless.calls.length, 4);
  const unsafe = fakeFetch(() =>
    json({ value: [{ Id: 1 }], "@odata.nextLink": "javascript:alert(1)" })
  );
  await assert.rejects(
    () =>
      odata.fetch({
        spec: {
          type: "odata",
          url: "https://s.test/odata/Orders",
          pagination: { mode: "all" },
          cache: false,
        },
        scope: {},
        ctx: ctxWith({ fetch: unsafe.fetch }),
      }),
    /not allowed/,
  );
  clearRequestCache();
});

test("odata: server mode sends $filter/$orderby/$top/$skip from the grid state and returns page metadata", async () => {
  clearRequestCache();
  const { fetch, calls } = fakeFetch((u) =>
    json({ "@odata.count": 95, value: [{ Id: Number(u.searchParams.get("$skip")) }] })
  );
  const spec = {
    type: "odata",
    url: "https://s.test/odata/Orders",
    filter: "Active eq true",
    searchFields: ["Customer"],
    pagination: { mode: "server", pageSize: 20 },
  };
  const scope = {
    query: {
      page: 4,
      pageSize: 20,
      sort: [{ field: "Date", dir: "desc" }, { field: "Id", dir: "asc" }],
      filters: { Status: "paid", Customer: "O'Reilly" },
      search: "ali",
    },
  };
  const res = await odata.fetch({ spec, scope, ctx: ctxWith({ fetch }) });
  const p = calls[0].url.searchParams;
  assert.equal(p.get("$top"), "20");
  assert.equal(p.get("$skip"), "60");
  assert.equal(p.get("$orderby"), "Date desc,Id asc");
  assert.equal(
    p.get("$filter"),
    "(Active eq true) and contains(Status,'paid') and contains(Customer,'O''Reilly') and contains(Customer,'ali')",
  );
  assert.equal(p.get("$count"), "true");
  assert.deepEqual(res.rows, [{ Id: 60 }]);
  assert.equal(res.total, 95);
  assert.equal(res.page, 4);
  assert.equal(res.pageSize, 20);
  assert.equal(res.pageCount, 5);
  const first = await odata.fetch({ spec, scope: {}, ctx: ctxWith({ fetch }) });
  assert.equal(calls[1].url.searchParams.get("$skip"), null, "first page sends no $skip");
  assert.equal(calls[1].url.searchParams.get("$filter"), "(Active eq true)");
  assert.equal(first.page, 1);
  clearRequestCache();
  const noCount = fakeFetch(() =>
    json({ value: [{ Id: 1 }], "@odata.nextLink": "https://s.test/odata/Orders?$skip=20" })
  );
  const more = await odata.fetch({
    spec: { ...spec, count: false },
    scope: {},
    ctx: ctxWith({ fetch: noCount.fetch }),
  });
  assert.equal(noCount.calls[0].url.searchParams.get("$count"), null);
  assert.equal(more.hasMore, true, "nextLink without a count → hasMore");
  assert.equal(more.total, undefined);
  clearRequestCache();
});
