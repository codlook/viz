# Troubleshooting

Errors are thrown as `CodlookChartError` or passed to the `onError` option; errors inside a component
appear in place as a red `.cc-error` box. Look at the `code` field first.

## Error codes

| Code                  | Meaning                                                                                               | Solution                                                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SCHEMA_INVALID`      | The definition does not match the schema; `details.path` points to the offending key (`$.aggregates`) | Supply the expected type given in the message. Common cases: `aggregates` is an **array**, not an object (`[{ field, fn, as }]`), `computed` is an array (`[{ field, expr }]`), a wrong key instead of `chart` |
| `UNSAFE_KEY`          | A `__proto__`, `constructor` or `prototype` key                                                       | Fix the code that generates the definition; these keys are not accepted at any level                                                                                                                           |
| `UNKNOWN_COMPONENT`   | `type` is not registered                                                                              | Make sure you import through `src/index.js` or call `registerComponent`                                                                                                                                        |
| `UNKNOWN_DATASOURCE`  | `datasource.type` is not registered, or the name is missing from `datasources`                        | Check the name and the type                                                                                                                                                                                    |
| `UNKNOWN_AGGREGATOR`  | `fn` is not recognized                                                                                | `sum`, `avg`, `min`, `max`, `count`, `countDistinct`, `first`, `last`, `median`, `list`; for finance, import the module                                                                                        |
| `UNKNOWN_FUNCTION`    | Unknown function in an expression                                                                     | Check the spelling; for finance functions such as `vatAmount`, `import "./src/finance/index.js"`                                                                                                               |
| `EXPRESSION_SYNTAX`   | The expression could not be parsed                                                                    | Quotes and parentheses; use single quotes inside `{{ }}`                                                                                                                                                       |
| `EXPRESSION_RUNTIME`  | Runtime error (field on null, unsafe access)                                                          | Guard with `coalesce`, `isNull`, `defaultTo`                                                                                                                                                                   |
| `TARGET_NOT_FOUND`    | The `render` target does not exist                                                                    | Check the selector and that the DOM is ready                                                                                                                                                                   |
| `UNSAFE_URL`          | `javascript:`, `file:` and the like                                                                   | Only `http(s)`/`ws(s)`/relative                                                                                                                                                                                |
| `DATASOURCE_FAILED`   | HTTP error, timeout, GraphQL `errors`, dropped socket                                                 | `details.status`/`url`; CORS, authentication and `timeout`/`retry` settings                                                                                                                                    |
| `UNSUPPORTED_VERSION` | The spec version is newer than the library                                                            | Update the library                                                                                                                                                                                             |
| `COMPONENT_FAILED`    | Component rendering threw                                                                             | Look at the inner error in the console; usually a field name is wrong                                                                                                                                          |
| `EXPORT_FAILED`       | Export failed                                                                                         | Is the format supported by the component, does the report contain a table for CSV, do the map tiles allow CORS                                                                                                 |
| `INVALID_AMOUNT`      | Invalid amount or division by zero in a finance function                                              | Check the input with `parseDecimal`                                                                                                                                                                            |

## Symptoms

### Nothing shows up and the console is empty

- The height of the target element may be 0 (give a `height` for charts/maps).
- The page was opened with `file://`; use a server.
- `destroy` was called without waiting for `ready`.

### "Failed to fetch" / CORS

The browser sends the request to the API domain; the server must return
`Access-Control-Allow-Origin`, and if you use cookies, `credentials: "include"` +
`Allow-Credentials` must be set. During development, proxy from the same origin.

### A vendor file failed to load (404)

If the `vendor/` directory is not at the same root as `src/`, give its location with
`setVendorBase()`; check integrity with `deno task vendor:verify`.

### The chart stayed blank in a hidden tab

ECharts does not draw into a 0×0 area; `ResizeObserver` fires when the tab becomes visible. You can
also call `handle.instance.resize?.()` from your tab component.

### Turkish sorting / letter case

Sorting and search use `tr` locale comparison (`İ/ı`, `ş`, `ğ`). For a different locale, change the
`locale` option.

### A date column sorts incorrectly

Without `type: "date"` the values are sorted as text; for non-ISO formats, normalize them with
`computed`.

### Mixing Decimal and Number

Finance functions return `Decimal`; do not compare with `===` without converting to a number via
`toNumber`. Aggregators preserve `Decimal` values, and `formatValue` formats both.

### My dashboard layout is not being saved

`storage.key` was not given or `mode: "none"` is set; also, the Reset button deletes the saved
layout. In private browsing mode `localStorage` may be unavailable; the error goes to `onError`.

### The field picker in the Designer is empty

There is no sample data: paste JSON/CSV in the Data tab, **Test** a data source or provide `data`.
For remote sources the first 500 rows are sampled (`sampleLimit`).

### Tests do not run in the browser

Did you add the file to the `tests/manifest.js` list? Is the server on `http://localhost:4173`?
Tests that need a fake API run together with `scripts/mock-api.js`.

## Debugging tips

```js
render(el, spec, {
  strict: true, // throw component errors instead of only showing them in place
  onError: (err) => console.error(err.code, err.message, err.details),
});
handle.on("error", (e) => console.warn(e));
handle.on("retry", (e) => console.info("retry", e));
const prepared = prepareSpecSync(spec); // definition with defaults applied
```

If you still cannot resolve it, follow the steps on the [Contributing](#/contributing) page and open
an issue that includes the definition and the console output.
