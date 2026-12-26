# Testing

In Codlook Chart, an untested feature is not considered "done". The pure (DOM-free) layer of every
module is tested under Deno and the DOM-dependent layer in a real browser; the same test files run
in both environments.

## Commands

```sh
deno task test          # Deno tests (browser tests are reported as "ignored")
deno task check         # JSDoc type checking (strict, checkJs) – src, tests, scripts, docs/assets
deno lint               # lint
deno fmt --check        # formatting
deno task vendor:verify # vendor SHA-256 verification
deno task size          # source size budget (raw + gzip)
deno task coverage      # Deno test coverage report (src/)
deno task audit         # checks vendor packages against the OSV vulnerability database
deno task ci            # fmt:check + lint + check + test + vendor:verify + size
```

For browser tests, start the server and open `http://localhost:4173/tests/`; all files in the
`tests/manifest.js` list are loaded and the result is summarized at the top of the page.

## Test harness

`tests/harness.js` is small and dependency-free:

```js
import { assert, test } from "../harness.js";

test("pure: sum aggregates", () => {
  assert.equal(aggregate(rows, [{ field: "a", fn: "sum", as: "a" }])[0].a, 6);
});

test.browser("dom: table renders rows", async () => {
  const el = document.createElement("div");
  document.body.append(el);
  const h = render(el, { type: "table", data: rows });
  await h.ready;
  assert.equal(el.querySelectorAll("tbody tr").length, 3);
  h.destroy();
  el.remove();
});
```

`test` runs in both environments, `test.browser` only in the browser (in Deno it is reported with
`ignore`). `assert`: `ok`, `equal`, `notEqual`, `deepEqual`, `close`, `throws`, `rejects`, `match`.

## Coverage

| Area         | Deno                                                                                  | Browser                                                                                   |
| ------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Core         | safe, schema, events, format, expression, data pipeline, migrate, theme, registry     | render/handle, sanitize                                                                   |
| Charts       | option-builder (spec → ECharts option)                                                | real ECharts rendering, events, export                                                    |
| DataGrid     | model (sorting, filtering, grouping, pagination)                                      | virtual scrolling, editing, selection, clipboard, detail                                  |
| Finance      | decimal, money, tax, ledger, integration (real invoice scenarios)                     | –                                                                                         |
| Reports      | model (sections, page breaks)                                                         | toolbar, PDF/Excel/HTML generation                                                        |
| Maps         | model (coordinates, scale, join)                                                      | Leaflet layers, choropleth, events                                                        |
| DataSource   | rest, graphql, websocket (fake fetch/socket)                                          | end to end with the fake API (`live.browser.test.js`)                                     |
| Dashboard    | layout (compact, collision, scale)                                                    | drag/resize, filters, cross-filtering, pages                                              |
| Designer     | model, history, forms, library                                                        | palette/drag-and-drop, property panel, JSON, preview, storage                             |
| Docs         | markdown, search, content validation (all JSON examples against the schema)           | portal: routing, live example, search, theme, all pages                                   |
| Security     | expression escapes, URL schemes, prototype pollution, broken JSON (`tests/security/`) | XSS corpus of 43 payloads, every component and report export with a canary                |
| Integration  | –                                                                                     | REST/GraphQL → table/chart/stat, dashboard filter, report → PDF/XLSX, designer end to end |
| Visual       | –                                                                                     | chart PNG thumbnails, table/dashboard/report DOM digests (`tests/visual/`)                |
| Architecture | module boundaries, dynamic import, forbidden APIs, schema requirement                 | –                                                                                         |

Current count (0.1.0): 203 Deno tests, 259 browser tests (with headless Chromium via
`deno task test:browser`); all of them pass.

The fake API (`scripts/mock-api.js`) provides REST pagination, GraphQL, WebSocket and error
scenarios deterministically; browser tests work with real `fetch` and `WebSocket`.

## Documentation validation

`tests/docs/content.test.js` validates **every** JSON example in this portal (including nested
components) against the real schemas, and checks that every internal link leads to a page and a
heading, and that every `cc-schema` block points to a registered type. As a result, the
documentation cannot show a feature that the library does not support.

## Visual regression

`tests/visual/visual.browser.test.js` compares charts using a 32×18 grayscale thumbnail of the real
PNG export (mean difference ≤ 6, "strongly changed" pixels ≤ 3%), and tables/dashboards/reports
using the FNV-1a hash of a normalized DOM structure digest that contains no ids or inline styles.
The references are in `tests/visual/baselines.js`. After an intentional appearance change, open
`http://localhost:4173/tests/?visual=record`, copy `window.__visualSignatures` in the console and
write it to the file. The thumbnail approach tolerates font/antialiasing differences; the baseline
may need to be regenerated on different operating systems.

## Security tests

The suite under `tests/security/` runs every XSS payload with a canary (`window.__xss`): the payload
is passed through the sanitizer, the `text`/`html`/`stat`/`table` components, the chart tooltip, the
report DOM and HTML export, and dashboard filters/titles; if the canary is triggered even once, the
test fails. Details: [Security](#/security).

## Adding a new test

1. Create `tests/<modül>/<ad>.test.js` (pure) or `<ad>.browser.test.js` (DOM).
2. If it is to run in the browser, add it to the `tests/manifest.js` list.
3. A change is not considered complete until `deno task ci` passes.

## Performance tests

The `benchmarks/*.html` pages measure with `window.runBenchmark()` and write the results to a table;
phase reports only carry over these measurements. See [Performance](#/performance).
