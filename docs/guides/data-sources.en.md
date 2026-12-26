# Data Sources

In Codlook Chart, data arrives in three ways: inline `data`, a `datasource` object, or a named source in
the `datasources` map. Sources are **adapters**; `rest`, `graphql` and `websocket` are built in, and
new ones are added with `registerDataSource`. Whatever the source, rows pass through the same data
pipeline.

## Named sources

A report or dashboard defines several sources; components pick them by name. Components using the
same name share a single request.

```json live stack
{
  "type": "row",
  "datasources": {
    "satislar": {
      "type": "rest",
      "url": "/api/sales",
      "params": { "pageSize": 100 },
      "mapping": { "items": "data.items" }
    },
    "ozet": {
      "type": "rest",
      "url": "/api/sales/summary",
      "params": { "by": "region" },
      "mapping": { "items": "data" }
    }
  },
  "components": [
    { "type": "stat", "datasource": "satislar", "label": "Sales rows", "fn": "count" },
    {
      "type": "stat",
      "datasource": "satislar",
      "label": "Total",
      "field": "amount",
      "fn": "sum",
      "format": "currency"
    },
    {
      "type": "chart",
      "datasource": "ozet",
      "chart": "donut",
      "nameField": "region",
      "valueField": "amount",
      "height": 200,
      "animation": false
    }
  ]
}
```

## Static and function sources

```js
import { registerDataSource } from "./src/index.js";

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
});
```

An adapter's `fetch({ spec, scope, signal, ctx })` returns `{ rows, meta }`; if it defines
`subscribe(args, onData, onError)`, it provides a live stream and must return an unsubscribe
function. `scope` carries `query` (page, sort, filter, search) for server-side pagination, plus
`params` and `filters`.

## WebSocket

The `websocket` source provides a live row stream: it sends the `send` message once the connection
opens, converts incoming messages to rows, batches them within the `throttle` window and merges them
according to `mode`.

| Key                         | Description                                                    |
| --------------------------- | -------------------------------------------------------------- |
| `url`                       | `ws(s)://` or `http(s)://` (upgraded)                          |
| `protocols`, `send`         | Subprotocol and opening message (object → JSON)                |
| `mode`                      | `append` (default), `replace`, `upsert` (with the `key` field) |
| `maxRows`                   | Limit on retained rows (default 1000)                          |
| `throttle`                  | Batch update window (ms, default 100)                          |
| `mapping`                   | Row path inside the message and field mapping (same as REST)   |
| `initial`                   | Rows to show before the connection is established              |
| `reconnect`                 | `false` or `{ attempts, delay, factor, maxDelay }`             |
| `eventField`, `eventFilter` | Event name field in the message and the accepted events        |

```json live
{
  "type": "chart",
  "chart": "line",
  "title": "Live price (mock /ws/ticks)",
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
  "smooth": true,
  "animation": false,
  "height": 240
}
```

The `live` event emits `{ id, rows, added }` on every batch update; `error` events arrive when the
connection drops and `retry` events on reconnection.

## Periodic refresh

On REST and GraphQL sources, `refresh: <ms>` re-fetches at regular intervals; at dashboard level,
`refresh` refreshes all components at the same time. When used together with the cache (`cache`), no
request is made before the TTL expires.

## Parameters and templates

`{{ params.* }}`, `{{ filters.* }}` and date functions can be used in the URL, `params`,
`variables`, `headers` and `body`:

```json fragment
{
  "type": "rest",
  "url": "/api/sales",
  "params": {
    "from": "{{ formatDate(startOfMonth(today()), 'yyyy-MM-dd') }}",
    "region": "{{ filters.bolge }}"
  }
}
```

When a filter changes via `handle.setFilters()`, sources bound to the template are fetched again.

## CSV

`responseType: "csv"` (or the `text/csv` content type) converts CSV with a header row into rows; the
delimiter (`;`, `,`, tab) is detected automatically, and quoted fields and decimal commas are
supported. The same parser is exported from Core as `parseCsv` and is used by the Designer's sample
data loader.

## Cancellation and cleanup

Every source request receives an `AbortSignal`; when the component is destroyed or a new request
starts, the previous one is aborted. Identical concurrent requests are shared: if one caller aborts,
the others are unaffected.

## Security

- Only the `http(s)` and `ws(s)` schemes; relative paths are resolved against `baseUrl`.
- Credentials come only from the providers in the `render` options. A `token`/`key`/`password` in
  the spec is rejected.
- Rows are treated as untrusted: they are written as text, and HTML columns pass through the
  sanitizer.
- The library runs in the browser; SSRF protection is the responsibility of your server proxy.

## Schemas

```cc-schema datasource:websocket
```
