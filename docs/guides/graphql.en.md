# GraphQL

The `graphql` data source sends a query or mutation to a GraphQL endpoint. It shares the same HTTP
layer as the REST adapter (authentication providers, timeout, retry, cache, mapping); in addition,
it understands Relay connections (`edges`/`node`/`pageInfo`) and variable-based pagination.

```json live
{
  "type": "chart",
  "chart": "bar",
  "title": "Region summary (GraphQL)",
  "datasource": {
    "type": "graphql",
    "url": "/graphql",
    "query": "query Regions($year: Int) { regions(year: $year) { region total count } }",
    "variables": { "year": 2026 },
    "mapping": { "items": "regions" }
  },
  "xField": "region",
  "yField": "total",
  "format": "currency",
  "animation": false
}
```

## Options

| Key                                                             | Description                                                                                                                       |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `url`, `query`, `variables`, `operationName`                    | Query document and variables; `{{ params.x }}` and `{{ filters.x }}` templates inside `variables` are resolved                    |
| `headers`, `auth`, `credentials`, `timeout`, `cache`, `refresh` | Same as REST                                                                                                                      |
| `retry`                                                         | By default only **queries** are retried (even though they are POST); mutations are not. Can be forced with `retry.always: true`   |
| `mapping.items`                                                 | Path to the row array under `data` (`"regions"`, `"company.invoices[].lines"`)                                                    |
| `connection`                                                    | Path to the Relay connection; `edges[].node` becomes the row, `pageInfo.endCursor`/`hasNextPage` drive pagination                 |
| `pagination`                                                    | `first`/`after` variables (default names) for `type: "cursor"`; `page`/`pageSize`, `offset`/`first` for the `page`/`offset` types |
| `allowPartial`                                                  | Whether `data` is accepted while the `errors` array is non-empty (default: error)                                                 |

## Relay connection and cursor pagination

```json fragment
{
  "type": "graphql",
  "url": "/graphql",
  "query": "query($first: Int, $after: String) { sales(first: $first, after: $after) { edges { node { date customer { name } amount } } pageInfo { endCursor hasNextPage } } }",
  "connection": "sales",
  "pagination": { "mode": "all", "type": "cursor", "pageSize": 100 }
}
```

`mode: "all"` merges all pages; `mode: "server"` fetches the page the table asks for using the
`after` cursor.

## Mutation

If the query document starts with `mutation`, the adapter runs it as a one-off operation (no cache,
no retry). The returned object is converted to a row via `mapping.items`; this is handy for showing
the result in a `stat`.

```json fragment
{
  "type": "graphql",
  "url": "/graphql",
  "query": "mutation($id: ID!) { approveInvoice(id: $id) { id status } }",
  "variables": { "id": "{{ params.invoiceId }}" },
  "mapping": { "items": "approveInvoice" }
}
```

## Errors

The GraphQL `errors` array is reported as `DATASOURCE_FAILED`; the first error's message and `path`
are carried in `details`. HTTP errors and timeouts behave the same as in REST.

## Schema

```cv-schema datasource:graphql
```
