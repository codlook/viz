# REST API

The `rest` data source connects any HTTP/JSON (or CSV) endpoint to the data pipeline: parameters,
body, authentication providers, timeout, retry with exponential backoff, response mapping, three
pagination modes, TTL cache, deduplication of concurrent requests and periodic refresh.

## Basic usage

```json live
{
  "type": "table",
  "title": "Sales (mock API)",
  "datasource": {
    "type": "rest",
    "url": "/api/sales",
    "params": { "pageSize": 50 },
    "mapping": { "items": "data.items", "total": "data.total" }
  },
  "columns": [
    { "field": "date", "header": "Date", "type": "date" },
    { "field": "customer", "header": "Customer" },
    { "field": "region", "header": "Region" },
    {
      "field": "amount",
      "header": "Amount",
      "type": "number",
      "format": "currency",
      "aggregate": "sum"
    }
  ],
  "pagination": true,
  "pageSize": 8,
  "showTotals": true
}
```

This portal uses the mock API that ships with `deno task serve` (`scripts/mock-api.js`:
`/api/sales`, `/api/sales/summary`, `/api/sales.csv`, `/api/notes`, `/graphql`, `/ws/ticks`).

## Options

| Key                                               | Description                                                                                                                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`                                             | Absolute or relative (to the `baseUrl` option or the page). `http(s)` only; `{{ params.x }}` templates are resolved                                                                               |
| `method`, `params`, `headers`, `body`, `bodyType` | `GET` by default; `bodyType`: `json`, `form`, `text`                                                                                                                                              |
| `credentials`                                     | `omit`, `same-origin`, `include` (cookie-based sessions)                                                                                                                                          |
| `auth`                                            | Provider name (`"api"`), `true` (default provider) or `false`. **Credentials are never written into JSON**; a `token`, `key` or `password` found in the spec raises `SCHEMA_INVALID`              |
| `timeout`                                         | ms, default 30000                                                                                                                                                                                 |
| `retry`                                           | `false` or `{ attempts: 3, delay: 300, factor: 2, maxDelay: 10000, statuses: [408, 425, 429, 500, 502, 503, 504], methods: ["GET", "HEAD", "OPTIONS"], always }`; `Retry-After` header is honored |
| `cache`                                           | TTL in ms (`60000`) or `{ ttl }`; concurrent requests with the same key share a single `fetch`                                                                                                    |
| `refresh`                                         | Periodic refresh (ms)                                                                                                                                                                             |
| `responseType`                                    | `auto` (from the content type), `json`, `text`, `csv` (CSV with a header row is converted to rows)                                                                                                |
| `mapping`                                         | See below                                                                                                                                                                                         |
| `pagination`                                      | See below                                                                                                                                                                                         |

## Response mapping

| Key                          | Description                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `items`                      | Path to the row array: `"data.items"`, `"result.rows[].lines"` (`[]` flattens nested arrays) |
| `total`, `cursor`, `hasMore` | Paths to the total record count, next page cursor and continuation flag                      |
| `fields`                     | Output field → path inside the item: `{ "musteri": "customer.name", "il": "address.city" }`  |
| `keepFields`                 | Also keep the original fields when `fields` is given                                         |
| `transform`                  | Per-row expression; if it returns an object, that object replaces the row                    |

```json fragment
{
  "type": "rest",
  "url": "/api/orders",
  "mapping": {
    "items": "data.orders[].lines",
    "fields": { "siparis": "orderNo", "urun": "product.name", "tutar": "qty * unitPrice" },
    "total": "data.total"
  }
}
```

## Authentication

Providers live in the `render()` options:

```js
render("#app", spec, {
  auth: {
    api: { type: "bearer", token: await getToken() },
    legacy: { type: "apiKey", key: "…", name: "X-API-Key", in: "header" },
    basicSvc: { type: "basic", username: "u", password: "p" },
    custom: async (spec) => ({ Authorization: `Bearer ${await refresh()}` }),
  },
});
```

The spec carries only the **name** of the provider: `"auth": "api"`. For a single provider,
`auth: { type: "bearer", token }` can be passed directly, with `auth: true` in the spec. Function
providers are called on every request, which makes them suitable for refreshing expired tokens.

## Pagination

| Mode               | Behavior                                                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `client` (default) | Single request; pagination, sorting and filtering happen on the client                                                      |
| `all`              | Follows pages according to the `page`/`offset`/`cursor` type, up to the `maxPages` (100) limit, and merges them             |
| `server`           | One request for the page the component asks for; sorting/filtering/search go as parameters, `total` is shown in the toolbar |

```json fragment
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

For cursor-based APIs use `type: "cursor"`, `cursorParam` and `mapping.cursor`; for offset,
`type: "offset"` and `offsetParam`/`limitParam`. `in: "query" | "body"` determines where the
parameters are placed.

### Server-side table

```json live
{
  "type": "table",
  "title": "Server-side pagination",
  "datasource": {
    "type": "rest",
    "url": "/api/sales",
    "pagination": { "mode": "server", "pageSize": 10, "sortParam": "sort", "searchParam": "q" },
    "mapping": { "items": "data.items", "total": "data.total" }
  },
  "columns": [
    { "field": "date", "header": "Date", "type": "date" },
    { "field": "customer", "header": "Customer" },
    { "field": "amount", "header": "Amount", "type": "number", "format": "currency" }
  ],
  "pagination": true,
  "searchable": true
}
```

## Errors

HTTP 4xx/5xx, timeouts and network errors are shown in the component as `DATASOURCE_FAILED` and
forwarded to `onError` (`details.status`, `details.url`). Unsafe URLs (`javascript:`, `file:`) are
rejected with `UNSAFE_URL`. The `retry` event is emitted on every retry.

## Programmatic usage

```js
import { fetchRest } from "./src/datasource/rest.js";
const { rows, meta } = await fetchRest({ spec: { url: "/api/sales" }, scope: {}, ctx });
```

## Schema

```cc-schema datasource:rest
```
