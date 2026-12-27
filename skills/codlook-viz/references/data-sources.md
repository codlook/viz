# Data sources

Rows reach a component in three ways, in order of precedence: `data` (array of rows), `datasource`
(an object or the name of an entry in `datasources`), or the `render(..., { data })` option.
Whatever the source, rows go through the same pipeline
(`filters → search → computed → groupBy →
sort → page`).

Contents: [named sources](#named-sources) · [rest](#rest) · [mapping](#response-mapping) ·
[pagination](#pagination) · [auth](#authentication) · [graphql](#graphql) · [websocket](#websocket)
· [file](#file-csv-json-xlsx) · [odata](#odata) · [parameters](#parameters-and-templates) ·
[custom adapters](#custom-adapter)

## Named sources

Define sources once at the top (any container: `row`, `column`, `report`, `dashboard`) and pick them
by name; components that use the same name share one request.

```json
{
  "type": "row",
  "datasources": {
    "sales": { "type": "rest", "url": "/api/sales", "mapping": { "items": "data.items" } },
    "summary": {
      "type": "graphql",
      "url": "/graphql",
      "query": "{ regions { region total } }",
      "mapping": { "items": "regions" }
    }
  },
  "components": [
    { "type": "stat", "datasource": "sales", "field": "amount", "fn": "sum", "format": "currency" },
    {
      "type": "chart",
      "datasource": "summary",
      "chart": "donut",
      "nameField": "region",
      "valueField": "total"
    }
  ]
}
```

## rest

| Key                                               | Description                                                                                                                                                                             |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`                                             | Absolute or relative (to the `baseUrl` option or the page); `http(s)` only; `{{ params.x }}` templates resolve                                                                          |
| `method`, `params`, `headers`, `body`, `bodyType` | `GET` default; `bodyType`: `json`, `form`, `text`                                                                                                                                       |
| `credentials`                                     | `omit`, `same-origin`, `include` (cookie sessions)                                                                                                                                      |
| `auth`                                            | Provider **name** (`"api"`), `true` (default provider) or `false`. Never a token                                                                                                        |
| `timeout`                                         | ms, default 30000                                                                                                                                                                       |
| `retry`                                           | `false` or `{ attempts: 3, delay: 300, factor: 2, maxDelay: 10000, statuses: [408, 425, 429, 500, 502, 503, 504], methods: ["GET", "HEAD", "OPTIONS"], always }`; honours `Retry-After` |
| `cache`                                           | TTL ms or `{ ttl }`; identical concurrent requests share one `fetch`                                                                                                                    |
| `refresh`                                         | Periodic re-fetch (ms)                                                                                                                                                                  |
| `responseType`                                    | `auto`, `json`, `text`, `csv` (header row → rows)                                                                                                                                       |
| `mapping`, `pagination`                           | Below                                                                                                                                                                                   |

### Response mapping

| Key                          | Description                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------ |
| `items`                      | Path to the row array: `"data.items"`, `"result.rows[].lines"` (`[]` flattens nested arrays)     |
| `total`, `cursor`, `hasMore` | Paths to total count, next cursor, continuation flag                                             |
| `fields`                     | Output field → path or expression: `{ "customer": "customer.name", "total": "qty * unitPrice" }` |
| `keepFields`                 | Keep original fields alongside `fields`                                                          |
| `transform`                  | Per-row expression; an object result replaces the row                                            |

### Pagination

| `mode`             | Behaviour                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| `client` (default) | One request; paging, sorting, filtering on the client                                                    |
| `all`              | Follows `page` / `offset` / `cursor` pages up to `maxPages` (100) and merges them                        |
| `server`           | One request per page the component asks for; sort, filter and search travel as parameters; `total` shown |

```json
{
  "type": "rest",
  "url": "/api/sales",
  "pagination": {
    "mode": "server",
    "type": "page",
    "pageSize": 25,
    "pageParam": "page",
    "sizeParam": "pageSize",
    "sortParam": "sort",
    "sortFormat": "{field}:{dir}",
    "searchParam": "q",
    "filterParams": true
  },
  "mapping": { "items": "data.items", "total": "data.total" }
}
```

Cursor APIs: `type: "cursor"`, `cursorParam`, `mapping.cursor`. Offset APIs: `type: "offset"`,
`offsetParam` / `limitParam`. `in: "query" | "body"` chooses where the parameters go.

### Authentication

Providers live only in the `render()` options; the spec carries the provider name.

```js
render("#app", spec, {
  auth: {
    api: { type: "bearer", token: await getToken() },
    legacy: { type: "apiKey", key: "…", name: "X-API-Key", in: "header" },
    basicSvc: { type: "basic", username: "u", password: "p" },
    custom: async (spec) => ({ Authorization: `Bearer ${await refresh()}` }), // called per request
  },
});
```

Spec: `"auth": "api"`. A single provider can be passed as `auth: { type: "bearer", token }` with
`"auth": true` in the spec. If a `token`, `key` or `password` field appears in the spec, the adapter
stops with `SCHEMA_INVALID` before sending anything.

## graphql

Same HTTP layer as REST (`headers`, `auth`, `credentials`, `timeout`, `retry`, `cache`, `refresh`,
`mapping`) plus:

| Key                                          | Description                                                                               |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `url`, `query`, `variables`, `operationName` | `{{ params.x }}` / `{{ filters.x }}` inside `variables` resolve                           |
| `mapping.items`                              | Path under `data` (`"regions"`, `"company.invoices[].lines"`)                             |
| `connection`                                 | Path to a Relay connection; `edges[].node` → rows, `pageInfo` drives paging               |
| `pagination`                                 | `first` / `after` for `type: "cursor"`; `page` / `pageSize`, `offset` / `first` otherwise |
| `allowPartial`                               | Accept `data` while `errors` is non-empty (default: error)                                |
| `retry`                                      | Queries retried by default, mutations not (`retry.always: true` forces)                   |

```json
{
  "type": "graphql",
  "url": "/graphql",
  "query": "query($first: Int, $after: String) { sales(first: $first, after: $after) { edges { node { date customer { name } amount } } pageInfo { endCursor hasNextPage } } }",
  "connection": "sales",
  "pagination": { "mode": "all", "type": "cursor", "pageSize": 100 }
}
```

A document starting with `mutation` runs once (no cache, no retry); map its result with
`mapping.items` to show it in a `stat`.

## websocket

Live row stream: sends `send` on open, converts messages to rows, batches within `throttle`, merges
by `mode`.

| Key                         | Description                                            |
| --------------------------- | ------------------------------------------------------ |
| `url`                       | `ws(s)://` or `http(s)://` (upgraded)                  |
| `protocols`, `send`         | Subprotocol and opening message (object → JSON)        |
| `mode`                      | `append` (default), `replace`, `upsert` (with `key`)   |
| `maxRows`                   | Retained rows (default 1000)                           |
| `throttle`                  | Batch window ms (default 100)                          |
| `mapping`, `initial`        | Row path / field mapping; rows shown before connection |
| `reconnect`                 | `false` or `{ attempts, delay, factor, maxDelay }`     |
| `eventField`, `eventFilter` | Event name field and accepted events                   |

```json
{
  "type": "chart",
  "chart": "line",
  "datasource": {
    "type": "websocket",
    "url": "/ws/ticks",
    "mode": "append",
    "maxRows": 60,
    "mapping": { "items": "ticks" }
  },
  "xField": "time",
  "yField": "price",
  "xAxisType": "time",
  "animation": false,
  "height": 240
}
```

The `live` event emits `{ id, rows, added }` per batch; `error` on drop, `retry` on reconnect.

## file (CSV, JSON, XLSX)

Fetch from `url` (relative or `http(s)`; `data:` / `blob:` rejected) or hand a `File` / `Blob` in:
`render(target, spec, { files: { upload: file } })` with `{ "type": "file", "name": "upload" }`.

| Key                                                                  | Description                                                                                     |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `url` / `name`                                                       | Exactly one                                                                                     |
| `format`                                                             | `csv`, `json`, `xlsx`, `auto` (default: extension, content type, then content)                  |
| `sheet`, `range`                                                     | XLSX sheet name or 0-based index; cell range `"A1:F200"`                                        |
| `header`, `skipRows`                                                 | First row holds names (default true; `false` → `col1`, `col2`…); rows skipped before the header |
| `path`                                                               | JSON: dotted path to the rows array                                                             |
| `delimiter`, `encoding`                                              | CSV delimiter (auto-detected) and text encoding (`utf-8`, `windows-1254`…)                      |
| `infer`                                                              | `true` converts numeric text (`1.234,56` and `1,234.56`), booleans and `dd.MM.yyyy` dates       |
| `mapping`, `cache`, `auth`, `headers`, `timeout`, `retry`, `refresh` | Same as REST for URL files                                                                      |

```js
input.addEventListener("change", () => {
  render("#table", {
    type: "table",
    datasource: { type: "file", name: "upload", sheet: "Sales", infer: true },
  }, { files: { upload: input.files[0] } });
});
```

XLSX reading uses ExcelJS lazily in the browser; CSV cells stay text unless `infer` or column `type`
converts them.

## odata

OData v4 JSON services: `$select`, `$expand`, `$filter`, `$orderby`, `$top`, `$skip`, `$count` are
generated; `@odata.count` → total, `@odata.nextLink` → next page. With `pagination.mode: "server"`
the table's column filters, search, sort and page travel to the server as OData; values are always
escaped, so text like `x' or 1 eq 1` cannot break the query.

| Key                                                                            | Description                                                                               |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `url`, `entity`                                                                | Service root + entity set, or the entity set URL                                          |
| `select`, `expand`                                                             | `$select` (array or text), `$expand`                                                      |
| `filter`, `filters`                                                            | Raw `$filter`; pipeline-shaped `filters` translated (`expr` filters cannot be translated) |
| `orderby`, `top`, `skip`, `count`                                              | Defaults when the component sends nothing; `$count=true` default                          |
| `searchFields`                                                                 | Fields the search box scans with `contains` (required for server-side search)             |
| `pagination`                                                                   | `{ mode: client                                                                           |
| `params`, `headers`, `auth`, `cache`, `timeout`, `retry`, `refresh`, `mapping` | Same as REST                                                                              |

```json
{
  "type": "table",
  "datasource": {
    "type": "odata",
    "url": "https://example.test/odata/",
    "entity": "Orders",
    "select": ["Id", "Date", "Customer.Name", "Amount"],
    "filters": [{ "field": "Status", "op": "in", "value": ["open", "paid"] }],
    "searchFields": ["Customer.Name"],
    "pagination": { "mode": "server", "pageSize": 25 }
  },
  "columns": [
    { "field": "Date", "type": "date" },
    { "field": "Customer/Name", "header": "Customer" },
    { "field": "Amount", "type": "number", "format": "currency" }
  ],
  "pagination": true
}
```

## Parameters and templates

`{{ params.* }}`, `{{ filters.* }}` and date functions work in `url`, `params`, `variables`,
`headers` and `body`. When a bound filter changes through `handle.setFilters()` or a dashboard
filter, the source is fetched again; `handle.setParams()` does the same for `params`.

```json
{
  "type": "rest",
  "url": "/api/sales",
  "params": {
    "from": "{{ formatDate(startOfMonth(today()), 'yyyy-MM-dd') }}",
    "region": "{{ filters.region }}"
  }
}
```

`refresh: <ms>` on REST / GraphQL re-fetches periodically; combined with `cache`, no request goes
out before the TTL expires. Every request gets an `AbortSignal`: destroying the component or
starting a new request aborts the previous one.

## Custom adapter

```js
import { registerDataSource } from "codlook-viz";

registerDataSource("indexeddb", {
  schema: {
    type: "object",
    required: ["store"],
    properties: { type: { const: "indexeddb" }, store: { type: "string" } },
  },
  async fetch({ spec, scope, signal, ctx }) {
    const rows = await readStore(spec.store, signal);
    return { rows, meta: { total: rows.length } };
  },
  // optional: subscribe(args, onData, onError) → unsubscribe function, for live streams
});
```

`scope` carries `query` (page, sort, filter, search) for server-side paging plus `params` and
`filters`. Register lazily with `registerLazyDataSource(type, () => import("./adapter.js"))`.

## Security notes

Only `http(s)` and `ws(s)` schemes; relative paths resolve against `baseUrl`. Rows are untrusted:
written as text, HTML columns sanitized. The browser sends the requests, so CORS, row-level
authorization and SSRF protection belong to the server or proxy.
