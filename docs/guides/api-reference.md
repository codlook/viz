# API Referansı

Bu sayfanın özellik tabloları çalışan kütüphanenin JSON şemalarından **anlık** üretilir ve DataGrid
bileşeniyle gösterilir; arama kutusuna yazarak süzebilirsiniz. `*` zorunlu alanı, `anahtar.alt` iç
içe nesneleri, `anahtar[].alt` dizi öğelerini gösterir.

## JavaScript API

### Çekirdek

| Dışa aktarım                                                                                       | Açıklama                                                                                              |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `render(target, spec, options)`                                                                    | Bileşeni çizer, `Handle` döndürür                                                                     |
| `Handle`                                                                                           | `ready`, `on`, `update`, `setData`, `setFilters`, `setParams`, `export`, `destroy`, `instance`, `ctx` |
| `prepareSpec(spec)` / `prepareSpecSync(spec)`                                                      | Doğrulama + geçiş + varsayılanlar (asenkron sürüm tembel bileşeni yükler)                             |
| `validate(schema, value)`                                                                          | `[{ path, message }]`                                                                                 |
| `assertValid(schema, value)`, `applyDefaults(schema, value)`, `jsonType(v)`                        | Şema yardımcıları                                                                                     |
| `BASE_SCHEMA`, `CURRENT_SPEC_VERSION`, `VERSION`                                                   | Sabitler                                                                                              |
| `migrate(spec)`, `registerMigration(from, fn)`                                                     | Spec sürüm geçişleri                                                                                  |
| `registerComponent`, `registerLazyComponent`, `resolveComponent`, `hasComponent`, `listComponents` | Bileşen registry'si                                                                                   |
| `registerDataSource`, `registerLazyDataSource`, `resolveDataSource`, `hasDataSource`               | Veri kaynağı registry'si                                                                              |
| `Component`, `RenderContext`, `mountChild`, `isVisible`                                            | Bileşen yazarları için temel sınıflar                                                                 |
| `Emitter`                                                                                          | Olay yayımlayıcı (`on`, `off`, `emit`, `once`)                                                        |
| `CodlookVizError`, `ErrorCodes`, `toCodlookVizError`                                               | Hata modeli                                                                                           |

### Veri ve ifadeler

| Dışa aktarım                                                                                 | Açıklama                                       |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `runPipeline(rows, spec, ctx)`                                                               | filtre → arama → hesap → grup → sırala → sayfa |
| `filter`, `compileFilter`, `search`, `foldCase`                                              | Filtreleme                                     |
| `sort`, `group`, `flattenGroups`, `aggregate`, `aggregateKey`, `page`, `compute`, `rowScope` | Hat adımları                                   |
| `registerAggregator(name, fn)`, `getAggregator`, `listAggregators`                           | Toplayıcılar                                   |
| `parseCsv(text, opts)`                                                                       | CSV → satırlar                                 |
| `evaluate(expr, scope)`, `compile(expr)`, `parse(expr)`, `tokenize(expr)`                    | İfade motoru                                   |
| `registerFunction(name, fn)`, `listFunctions()`                                              | İfade fonksiyonları                            |
| `renderTemplate(text, scope)`                                                                | `{{ }}` şablonu                                |

### Biçim, tema, DOM, güvenlik

| Dışa aktarım                                                                                                                                              | Açıklama              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `formatValue(value, format, { locale })`, `normalizeFormat`, `formatDatePattern`, `parseNumber`, `toDate`, `signClass`, `isDecimalLike`, `DEFAULT_LOCALE` | Biçimlendirme         |
| `applyTheme(el, theme)`, `resolveTheme`, `registerTheme`, `getTheme`, `listThemes`, `themeToCssVars`, `lightTheme`, `darkTheme`                           | Tema                  |
| `el`, `clear`, `download`, `ensureStyles`, `observeResize`, `resolveElement`, `setStyleNonce`                                                             | DOM                   |
| `sanitizeHtml`, `sanitizeToFragment`, `isSafeUrl`, `assertRequestUrl`                                                                                     | Temizleme             |
| `isPlainObject`, `isSafeKey`, `assertNoPollution`, `cloneJson`, `getPath`, `safeGet`, `splitPath`                                                         | Güvenli nesne erişimi |
| `loadVendor`, `loadVendorScript`, `loadVendorStyle`, `setVendorBase`, `vendorUrl`                                                                         | Vendor yükleme        |

### Modüller

| Modül      | Giriş                                        | Başlıca dışa aktarımlar                                                                                                                                |
| ---------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Charts     | `src/charts/index.js`                        | `ChartComponent`, `CHART_KINDS`, `PRESETS`, `buildOption`                                                                                              |
| DataGrid   | `src/datagrid/index.js`                      | `GridComponent`, `schema`                                                                                                                              |
| Maps       | `src/maps/index.js`                          | `MapComponent`, `LAYER_TYPES`, `BUILTIN_GEO`, `buildLayerModels`                                                                                       |
| Finance    | `src/finance/index.js`                       | [Financial Engine](#/financial-engine) sayfasındaki tüm fonksiyonlar, `Decimal`, `configure`, `registerDecimalAggregators`, `registerFinanceFunctions` |
| Reports    | `src/reports/index.js`                       | `ReportComponent`, `templates`, `buildModel`, `buildHtml`, `buildPdfDefinition`, `buildWorkbookModel`                                                  |
| Dashboard  | `src/dashboard/index.js`                     | `DashboardComponent`, `compact`, `moveWidget`, `resizeWidget`, `scaleLayout`, `findSlot`                                                               |
| DataSource | `src/datasource/{rest,graphql,websocket}.js` | `fetchRest`, `fetchGraphql`, `subscribeWebsocket`, `applyMapping`, `normalizePagination`, `clearCache`                                                 |
| Designer   | `src/designer/index.js`                      | `DesignerComponent`, `History`, `insertNode`/`moveNode`/`patchNode`/…, `formForNode`, `LIBRARY`, `TEMPLATES`, `inferFields`, `rowsFromText`            |

## Temel şema (tüm bileşenler)

```cv-schema base
```

## Bileşen şemaları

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

## Veri kaynağı şemaları

### rest

```cv-schema datasource:rest
```

### graphql

```cv-schema datasource:graphql
```

### websocket

```cv-schema datasource:websocket
```

## Olaylar

| Bileşen   | Olaylar                                                                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tümü      | `ready`, `data`, `error`, `retry`, `live`                                                                                                                         |
| chart     | `click`, `drill`                                                                                                                                                  |
| table     | `rowClick`, `cellClick`, `select`, `sort`, `filter`, `search`, `page`, `edit`, `editInvalid`, `copy`, `paste`, `columns`, `columnResize`, `groupToggle`, `expand` |
| map       | `click`, `select`                                                                                                                                                 |
| dashboard | `layout`, `page`, `filters`, `select`, `edit`, `refresh`                                                                                                          |
| designer  | `change`, `select`, `mode`                                                                                                                                        |

## Hata kodları

`SCHEMA_INVALID`, `UNSAFE_KEY`, `UNKNOWN_COMPONENT`, `UNKNOWN_DATASOURCE`, `UNKNOWN_AGGREGATOR`,
`UNKNOWN_FUNCTION`, `EXPRESSION_SYNTAX`, `EXPRESSION_RUNTIME`, `TARGET_NOT_FOUND`, `UNSAFE_URL`,
`DATASOURCE_FAILED`, `UNSUPPORTED_VERSION`, `COMPONENT_FAILED`, `EXPORT_FAILED`, `INVALID_AMOUNT`.
Açıklamalar için [Sorun Giderme](#/troubleshooting).
