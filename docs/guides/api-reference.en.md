# API Reference

The property tables on this page are generated **on the fly** from the JSON schemas of the running
library and displayed with the DataGrid component; you can filter them by typing in the search box.
`*` marks a required field, `anahtar.alt` shows nested objects and `anahtar[].alt` shows array
items.

## JavaScript API

### Core

| Export                                                                                             | Description                                                                                           |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `render(target, spec, options)`                                                                    | Renders the component, returns a `Handle`                                                             |
| `Handle`                                                                                           | `ready`, `on`, `update`, `setData`, `setFilters`, `setParams`, `export`, `destroy`, `instance`, `ctx` |
| `prepareSpec(spec)` / `prepareSpecSync(spec)`                                                      | Validation + migration + defaults (the async version loads the lazy component)                        |
| `validate(schema, value)`                                                                          | `[{ path, message }]`                                                                                 |
| `assertValid(schema, value)`, `applyDefaults(schema, value)`, `jsonType(v)`                        | Schema helpers                                                                                        |
| `BASE_SCHEMA`, `CURRENT_SPEC_VERSION`, `VERSION`                                                   | Constants                                                                                             |
| `migrate(spec)`, `registerMigration(from, fn)`                                                     | Spec version migrations                                                                               |
| `registerComponent`, `registerLazyComponent`, `resolveComponent`, `hasComponent`, `listComponents` | Component registry                                                                                    |
| `registerDataSource`, `registerLazyDataSource`, `resolveDataSource`, `hasDataSource`               | Data source registry                                                                                  |
| `Component`, `RenderContext`, `mountChild`, `isVisible`                                            | Base classes for component authors                                                                    |
| `Emitter`                                                                                          | Event emitter (`on`, `off`, `emit`, `once`)                                                           |
| `CodlookVizError`, `ErrorCodes`, `toCodlookVizError`                                               | Error model                                                                                           |

### Data and expressions

| Export                                                                                       | Description                                     |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `runPipeline(rows, spec, ctx)`                                                               | filter → search → compute → group → sort → page |
| `filter`, `compileFilter`, `search`, `foldCase`                                              | Filtering                                       |
| `sort`, `group`, `flattenGroups`, `aggregate`, `aggregateKey`, `page`, `compute`, `rowScope` | Pipeline steps                                  |
| `registerAggregator(name, fn)`, `getAggregator`, `listAggregators`                           | Aggregators                                     |
| `parseCsv(text, opts)`                                                                       | CSV → rows                                      |
| `evaluate(expr, scope)`, `compile(expr)`, `parse(expr)`, `tokenize(expr)`                    | Expression engine                               |
| `registerFunction(name, fn)`, `listFunctions()`                                              | Expression functions                            |
| `renderTemplate(text, scope)`                                                                | `{{ }}` template                                |

### Formatting, theme, DOM, security

| Export                                                                                                                                                    | Description        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `formatValue(value, format, { locale })`, `normalizeFormat`, `formatDatePattern`, `parseNumber`, `toDate`, `signClass`, `isDecimalLike`, `DEFAULT_LOCALE` | Formatting         |
| `applyTheme(el, theme)`, `resolveTheme`, `registerTheme`, `getTheme`, `listThemes`, `themeToCssVars`, `lightTheme`, `darkTheme`                           | Theme              |
| `el`, `clear`, `download`, `ensureStyles`, `observeResize`, `resolveElement`, `setStyleNonce`                                                             | DOM                |
| `sanitizeHtml`, `sanitizeToFragment`, `isSafeUrl`, `assertRequestUrl`                                                                                     | Sanitization       |
| `isPlainObject`, `isSafeKey`, `assertNoPollution`, `cloneJson`, `getPath`, `safeGet`, `splitPath`                                                         | Safe object access |
| `loadVendor`, `loadVendorScript`, `loadVendorStyle`, `setVendorBase`, `vendorUrl`                                                                         | Vendor loading     |

### Modules

| Module     | Entry                                        | Main exports                                                                                                                                       |
| ---------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Charts     | `src/charts/index.js`                        | `ChartComponent`, `CHART_KINDS`, `PRESETS`, `buildOption`                                                                                          |
| DataGrid   | `src/datagrid/index.js`                      | `GridComponent`, `schema`                                                                                                                          |
| Maps       | `src/maps/index.js`                          | `MapComponent`, `LAYER_TYPES`, `BUILTIN_GEO`, `buildLayerModels`                                                                                   |
| Finance    | `src/finance/index.js`                       | All functions on the [Financial Engine](#/financial-engine) page, `Decimal`, `configure`, `registerDecimalAggregators`, `registerFinanceFunctions` |
| Reports    | `src/reports/index.js`                       | `ReportComponent`, `templates`, `buildModel`, `buildHtml`, `buildPdfDefinition`, `buildWorkbookModel`                                              |
| Dashboard  | `src/dashboard/index.js`                     | `DashboardComponent`, `compact`, `moveWidget`, `resizeWidget`, `scaleLayout`, `findSlot`                                                           |
| DataSource | `src/datasource/{rest,graphql,websocket}.js` | `fetchRest`, `fetchGraphql`, `subscribeWebsocket`, `applyMapping`, `normalizePagination`, `clearCache`                                             |
| Designer   | `src/designer/index.js`                      | `DesignerComponent`, `History`, `insertNode`/`moveNode`/`patchNode`/…, `formForNode`, `LIBRARY`, `TEMPLATES`, `inferFields`, `rowsFromText`        |

## Base schema (all components)

```cv-schema base
```

## Component schemas

### chart

```cv-schema chart
```

### table

```cv-schema table
```

### map

```cv-schema map
```

### report

```cv-schema report
```

### dashboard

```cv-schema dashboard
```

### designer

```cv-schema designer
```

### stat

```cv-schema stat
```

### text

```cv-schema text
```

### html

```cv-schema html
```

### row

```cv-schema row
```

### column

```cv-schema column
```

## Data source schemas

### rest

```cv-schema datasource:rest
```

### graphql

```cv-schema datasource:graphql
```

### websocket

```cv-schema datasource:websocket
```

## Events

| Component | Events                                                                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All       | `ready`, `data`, `error`, `retry`, `live`                                                                                                                         |
| chart     | `click`, `drill`                                                                                                                                                  |
| table     | `rowClick`, `cellClick`, `select`, `sort`, `filter`, `search`, `page`, `edit`, `editInvalid`, `copy`, `paste`, `columns`, `columnResize`, `groupToggle`, `expand` |
| map       | `click`, `select`                                                                                                                                                 |
| dashboard | `layout`, `page`, `filters`, `select`, `edit`, `refresh`                                                                                                          |
| designer  | `change`, `select`, `mode`                                                                                                                                        |

## Error codes

`SCHEMA_INVALID`, `UNSAFE_KEY`, `UNKNOWN_COMPONENT`, `UNKNOWN_DATASOURCE`, `UNKNOWN_AGGREGATOR`,
`UNKNOWN_FUNCTION`, `EXPRESSION_SYNTAX`, `EXPRESSION_RUNTIME`, `TARGET_NOT_FOUND`, `UNSAFE_URL`,
`DATASOURCE_FAILED`, `UNSUPPORTED_VERSION`, `COMPONENT_FAILED`, `EXPORT_FAILED`, `INVALID_AMOUNT`.
For explanations, see [Troubleshooting](#/troubleshooting).
