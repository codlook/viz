# Data Sources

In Codlook VIZ, data arrives in three ways: inline `data`, a `datasource` object, or a named source
in the `datasources` map. Sources are **adapters**; `rest`, `graphql`, `websocket`, `file` and
`odata` are built in, and new ones are added with `registerDataSource`. Whatever the source, rows
pass through the same data pipeline.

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

## File source (CSV, JSON, XLSX)

The `file` source reads tabular data from a file. The file is either fetched from `url` (relative or
`http(s)`; `data:` and `blob:` addresses are rejected) or is a `File`/`Blob` the application hands
over at `render` time: `render(target, spec, { files: { upload: file } })` with
`{ "type": "file", "name": "upload" }` in the spec. This is the shortest way to bind an Excel file
picked through an `<input type="file">` to a table.

```js
const input = document.querySelector("#file");
input.addEventListener("change", () => {
  render("#table", {
    type: "table",
    datasource: { type: "file", name: "upload", sheet: "Sales", infer: true },
  }, { files: { upload: input.files[0] } });
});
```

| Key                                                       | Description                                                                                                                      |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `url` / `name`                                            | Exactly one: the file address or the key inside `options.files`                                                                  |
| `format`                                                  | `csv`, `json`, `xlsx` or `auto` (default): extension, content type, then content (JSON if it parses, else CSV)                   |
| `sheet`, `range`                                          | XLSX: sheet name or 0-based index (default first sheet); a cell range such as `"A1:F200"`                                        |
| `header`                                                  | The first row holds column names (default `true`); `false` → `col1`, `col2`… Empty or duplicate headers become `colN` too        |
| `skipRows`                                                | Rows skipped before the header (title text, note lines)                                                                          |
| `path`                                                    | JSON: dotted path to the rows array (`"data.rows"`); omitted → the array or the first array field; arrays of arrays use a header |
| `delimiter`                                               | CSV delimiter (`;`, `,`, tab, pipe); omitted → detected from the first line                                                      |
| `encoding`                                                | Text encoding (`utf-8`, `windows-1254` …)                                                                                        |
| `infer`                                                   | `true` → numeric-looking text (`1.234,56` and `1,234.56`), `true`/`false` and `dd.MM.yyyy` dates are converted                   |
| `mapping`                                                 | Same field mapping / `transform` as REST                                                                                         |
| `cache`, `auth`, `headers`, `timeout`, `retry`, `refresh` | Same as REST for files fetched from `url`                                                                                        |

CSV cells stay text (without `infer`); column types or `computed` fields convert them. In XLSX,
numbers stay numbers, dates become ISO strings (date only when the time is 00:00), formulas yield
their cached result and rich text flattens to plain text. XLSX reading uses ExcelJS, loaded lazily
in the browser; in DOM-less environments such as Deno/Node, `xlsx` throws an explicit error.

```json
{
  "type": "table",
  "datasource": {
    "type": "file",
    "url": "/uploads/sales.csv",
    "delimiter": ";",
    "infer": true
  },
  "columns": [
    { "field": "date", "header": "Date", "type": "date" },
    { "field": "region", "header": "Region" },
    { "field": "amount", "header": "Amount", "type": "number", "format": "currency" }
  ]
}
```

```json fragment
{
  "type": "file",
  "url": "/exports/report.json",
  "path": "result.rows",
  "skipRows": 0,
  "mapping": { "fields": { "date": "date", "amount": "amount" } }
}
```

## OData

The `odata` source connects to OData v4 (JSON) services: `$select`, `$expand`, `$filter`,
`$orderby`, `$top`, `$skip` and `$count` are produced from the spec; `@odata.count` becomes the
total row count and `@odata.nextLink` the next page. With `pagination.mode: "server"` the table's
column filters, search box, sort and page travel to the server: filters as `contains(field,'text')`,
search as an `or` over `searchFields`, sort as `$orderby`, page as `$top`/`$skip`. Values are always
escaped (`'O''Reilly'`); a text such as `x' or 1 eq 1` cannot break the query. Property names are
validated and `Customer.Name` becomes the navigation path `Customer/Name`.

| Key                                               | Description                                                                                                    |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `url`, `entity`                                   | Service root (+ `entity`) or the entity set address itself                                                     |
| `select`, `expand`                                | `$select` (array or comma-separated text) and `$expand` (passed through)                                       |
| `filter`                                          | Raw `$filter`; joined to the other filters with `and`                                                          |
| `filters`                                         | Same shape as the pipeline's `filters` (`field/op/value`, `and`/`or`/`not`), translated to OData               |
| `orderby`, `top`, `skip`                          | `$orderby` when the component sends no sort; `$top`/`$skip` in client mode                                     |
| `count`                                           | `$count=true` (default); when `false` the total is inferred from the presence of `nextLink`                    |
| `searchFields`                                    | Fields the search box scans with `contains` in server mode (searching without them is an explicit error)       |
| `pagination`                                      | `{ mode, pageSize, maxPages }`; `mode`: `client`, `all` or `server`; `all` follows `nextLink` up to `maxPages` |
| `params`, `headers`, `auth`                       | Extra query parameters, headers and the auth provider (same as REST; secrets never go in the spec)             |
| `cache`, `timeout`, `retry`, `refresh`, `mapping` | Same as REST                                                                                                   |

Supported filter operators: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `nin`, `contains`,
`notContains`, `startsWith`, `endsWith`, `between`, `isNull`, `notNull`, `isEmpty`, `notEmpty`,
`isTrue`, `isFalse`. Numbers and booleans are written bare, ISO 8601 date strings and `Date` values
bare (`Edm.Date`/`DateTimeOffset`), other strings quoted. `expr` filters cannot be translated to
OData.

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
    { "field": "Date", "header": "Date", "type": "date" },
    { "field": "Customer/Name", "header": "Customer" },
    { "field": "Amount", "header": "Amount", "type": "number", "format": "currency" }
  ],
  "pagination": true,
  "pageSize": 25
}
```

The spec above produces
`$select=Id,Date,Customer/Name,Amount&$filter=Status in ('open','paid')&$count=true&$top=25`; when
the user sorts by "Amount" and filters the "Customer" column, `$orderby=Amount desc` and
`contains(Customer/Name,'...')` are added. `buildODataQuery(spec, query)` and `odataFilter(filter)`
are exported as pure helpers.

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

```cv-schema datasource:websocket
```

```cv-schema datasource:file
```

```cv-schema datasource:odata
```
