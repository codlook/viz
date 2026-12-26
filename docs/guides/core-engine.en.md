# Core Engine

Core (`src/core/`) is the kernel that every component is built on: `render()`, schema validation,
the data pipeline, the expression engine, the theme engine, the registry, security helpers and five
built-in components (`stat`, `text`, `html`, `row`, `column`). It has no third-party dependencies at
all.

## render()

```js
import { render } from "./src/index.js";
const handle = render(target, spec, options);
```

| Parameter | Description                                                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `target`  | CSS selector or `HTMLElement`. `TARGET_NOT_FOUND` is thrown if it cannot be found.                                                 |
| `spec`    | JSON definition. `prepareSpecSync` applies the prototype pollution check, version migration, basic schema validation and defaults. |
| `options` | The table below.                                                                                                                   |

### Render options

| Option    | Type                                           | Description                                                                               |
| --------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `theme`   | `string \| ThemeSpec`                          | Theme name or object; `theme` in the spec takes precedence.                               |
| `locale`  | `string`                                       | Formatting locale (default `tr-TR`).                                                      |
| `data`    | `object[]`                                     | Rows to use if the spec has no `data`.                                                    |
| `filters` | `object`                                       | Filter values supplied from outside; visible as `filters.*` in expressions.               |
| `params`  | `object`                                       | `params.*` in data source URL/variable templates.                                         |
| `auth`    | `AuthProvider \| Record<string, AuthProvider>` | Authentication providers. **Never written into JSON.**                                    |
| `fetch`   | `typeof fetch`                                 | Custom `fetch` for test and proxy scenarios.                                              |
| `baseUrl` | `string`                                       | Base for relative data source URLs.                                                       |
| `onError` | `(err: CodlookChartError) => void`                | Every error ends up here; if not provided, it is written to the console.                  |
| `strict`  | `boolean`                                      | Not only show component runtime errors in place but also rethrow them (for tests and CI). |

### Handle

| Member                 | Description                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `ready`                | `Promise` that resolves when the root component (and the first data load) is done. |
| `on(event, fn)`        | Event subscription; returns an unsubscribe function.                               |
| `update(patch)`        | Partially changes the definition; if `theme` changes, the theme is reapplied.      |
| `setData(rows)`        | Replaces the data and reruns the pipeline.                                         |
| `setFilters(patch)`    | Merges external filters; bound components are recalculated.                        |
| `export(format, opts)` | Returns a `Blob` or `string` in a format the component supports.                   |
| `destroy()`            | Cleans up the DOM, observers, timers and open requests.                            |
| `instance`             | Component instance (advanced use).                                                 |
| `ctx`                  | `RenderContext`: `events`, `theme`, `filters`, `params`, `options`.                |

## Built-in components

```cc-components
```

### stat

```json live
{
  "type": "stat",
  "label": "Open balance",
  "data": [{ "debit": 1200.5 }, { "debit": 300 }, { "debit": -150.25 }],
  "field": "debit",
  "fn": "sum",
  "format": "currency",
  "colorBySign": true,
  "compare": { "value": 1000, "label": "last month" }
}
```

You can use `field` + `fn` (any aggregator), `expr` (an expression; `rows` and `totals` are in
scope) or `value` (a constant). `compare` shows the difference and the percentage.

### text and html

`text` supports `{{ }}` templates and always writes with `textContent`. `html` is for rich text that
passes through an allow-list sanitizer: only permitted tags and `http(s)`/`mailto`/relative URLs
remain; `script`, `on*` attributes and `javascript:` links are stripped.

```json live
{
  "type": "column",
  "data": [{ "customer": "Acme", "amount": 5400 }, { "customer": "Beta", "amount": 2100 }],
  "components": [
    {
      "type": "text",
      "as": "h3",
      "text": "{{ count }} customers, total {{ format(sum(rows, 'amount'), 'currency') }}"
    },
    {
      "type": "html",
      "html": "<p>Temizlenmiş <strong>HTML</strong>: <a href='https://example.com'>bağlantı</a> kalır, <script>alert(1)</script> atılır.</p>"
    }
  ]
}
```

### row and column

They arrange the `components` array horizontally (`row`) or vertically (`column`); they have the
`gap`, `minColumnWidth` and `inheritData` options. Child components use the container's data unless
they provide their own `data`/`datasource`.

## Data pipeline

`runPipeline(rows, spec, ctx)` runs in the same order for every component:

1. **filters** – structural filter objects (`{ field, op, value }`, `and`/`or`/`not` groups,
   `{ expr }`), external `filters` and dashboard filters.
2. **search** – text search (all fields or the given fields).
3. **computed** – derived fields via `[{ field, expr }]`; `Decimal` values are preserved.
4. **groupBy** + **aggregates** – `sum`, `avg`, `min`, `max`, `count`, `countDistinct`, `first`,
   `last`, `median`, `list`, plus `weightedAvg` and `balance` that come with the finance module; new
   ones are added with `registerAggregator`.
5. **sort** – `"-field"`, `"field:desc"`, `{ field, dir }` or an array; Turkish locale comparison.
6. **page** – `{ size, index }`.

Filter operators: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `nin`, `contains`, `notContains`,
`startsWith`, `endsWith`, `between`, `isNull`, `notNull`, `isEmpty`, `notEmpty`, `isTrue`,
`isFalse`.

## Expression engine

`{{ }}` templates and `expr` fields run on our own parser; `eval` or `Function` is not used, there
is no access to the prototype chain, and only allow-listed functions can be called.

| Group                                       | Functions                                                                                                                                                                              |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Logic                                       | `if`, `coalesce`, `isNull`, `isEmpty`, `defaultTo`                                                                                                                                     |
| Number                                      | `abs`, `round`, `floor`, `ceil`, `min`, `max`, `pct`, `number`                                                                                                                         |
| Aggregation (over `rows`)                   | `sum`, `avg`, `count`, `countDistinct`, `first`, `last`, `minOf`, `maxOf`, `pluck`, `filterBy`                                                                                         |
| Text                                        | `upper`, `lower`, `trim`, `len`, `concat`, `join`, `contains`, `startsWith`, `endsWith`, `replace`, `substring`, `padStart`, `split`, `string`                                         |
| Format                                      | `format(value, spec)`, `formatDate(value, pattern)`                                                                                                                                    |
| Date                                        | `now`, `today`, `date`, `year`, `month`, `day`, `weekday`, `daysBetween`, `addDays`, `startOfMonth`, `endOfMonth`                                                                      |
| Collection                                  | `in`, `at`, `keys`, `boolean`                                                                                                                                                          |
| Finance (when the finance module is loaded) | `money`, `addMoney`, `subMoney`, `mulMoney`, `divMoney`, `pctOf`, `pctChange`, `percentAmount`, `vatAmount`, `grossOf`, `netOf`, `vatIncluded`, `discounted`, `withheldVat`, `convert` |

Names in scope: row fields, `row`, `rows`, `totals`, `count`, `filters`, `params`, `theme`.

```js
import { compile, evaluate } from "./src/index.js";
evaluate("sum(rows, 'amount') * 1.2", { rows });
const fn = compile("amount > 1000 && region == 'Ege'");
fn({ amount: 1200, region: "Ege" }); // true
```

## Registry

```js
import { listComponents, registerComponent, registerLazyComponent } from "./src/index.js";

registerComponent("badge", {
  schema: { type: "object", properties: { type: { const: "badge" }, text: { type: "string" } } },
  create: (ctx, spec) => new BadgeComponent(ctx, spec),
  needsData: false,
  description: "Small badge",
});
registerLazyComponent("gantt", () => import("./my-gantt/index.js"));
```

A definition carries `schema`, `create`, and optionally `container`, `needsData` and `description`.
Lazy registration loads the module on first use. For data sources, `registerDataSource` /
`registerLazyDataSource` follow the same pattern.

## Errors

All errors are instances of `CodlookChartError`: `code` (`ErrorCodes`), `message`, `details` (such as
`path`). Codes: `SCHEMA_INVALID`, `UNSAFE_KEY`, `UNKNOWN_COMPONENT`, `UNKNOWN_DATASOURCE`,
`UNKNOWN_AGGREGATOR`, `UNKNOWN_FUNCTION`, `EXPRESSION_SYNTAX`, `EXPRESSION_RUNTIME`,
`TARGET_NOT_FOUND`, `UNSAFE_URL`, `DATASOURCE_FAILED`, `UNSUPPORTED_VERSION`, `COMPONENT_FAILED`,
`EXPORT_FAILED`, `INVALID_AMOUNT`. Errors inside a component are shown in an `.cc-error` box in the
component's place and passed to `onError`; no error is silently swallowed.

## DOM helpers

`el(tag, { class, text, attrs, style, children })`, `clear(node)`,
`download(content, filename, mime)`, `ensureStyles(id, css)`, `observeResize(el, fn)`,
`resolveElement(target)`. Use these instead of `innerHTML` when writing components.

Detailed feature list: [API Reference](#/api-reference).
