# JSON Configuration

In Codlook VIZ everything is a JSON definition. This page explains the **base schema** shared by all
components, the data pipeline keys, expression templates and validation rules. Component-specific
keys are listed on the related engine pages and in the [API Reference](#/api-reference).

## Base schema

```cv-schema base
```

`type` is required and must be a registered component name. If `version` is not given, the current
spec version is assumed; older versions are upgraded automatically with `migrate()`.

## Data

There are three sources, in order of precedence:

1. `data` – an array of rows.
2. `datasource` – a single source object (`{ "type": "rest", ... }`) or the name of a source in
   `datasources`.
3. The `render(..., { data })` option.

```json fragment
{
  "datasources": {
    "satislar": { "type": "rest", "url": "/api/sales", "mapping": { "items": "data.items" } },
    "ozet": {
      "type": "graphql",
      "url": "/graphql",
      "query": "{ summary { region total } }",
      "mapping": { "items": "summary" }
    }
  },
  "datasource": "satislar"
}
```

Containers (`row`, `column`, `report`, `dashboard`) share data with their child components; if a
child component provides its own `data`/`datasource`, it uses that.

## Data pipeline keys

| Key          | Form                                                                                                      | Example                                                |
| ------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `filters`    | `{ field, op, value }`, `{ and: [...] }`, `{ or: [...] }`, `{ not: {...} }`, `{ expr }` or an array (AND) | `{ "field": "amount", "op": "gte", "value": 1000 }`    |
| `search`     | `string` or `{ query, fields }`                                                                           | `{ "query": "acme", "fields": ["customer"] }`          |
| `computed`   | `[{ field, expr }]`                                                                                       | `[{ "field": "net", "expr": "amount - discount" }]`    |
| `groupBy`    | field name, array of fields or `{ field, as }`                                                            | `["region", "month"]`                                  |
| `aggregates` | `[{ field, fn, as }]`                                                                                     | `[{ "field": "amount", "fn": "sum", "as": "amount" }]` |
| `totals`     | `boolean` – compute the `totals.*` scope                                                                  | `true`                                                 |
| `sort`       | `"field"`, `"-field"`, `"field:desc"`, `{ field, dir }` or an array                                       | `["region", "-amount"]`                                |
| `page`       | `{ size, index }`                                                                                         | `{ "size": 50, "index": 0 }`                           |

```json live
{
  "type": "table",
  "data": [
    { "region": "Ege", "customer": "Acme", "amount": 1200, "discount": 100 },
    { "region": "Ege", "customer": "Beta", "amount": 800, "discount": 0 },
    { "region": "Marmara", "customer": "Gama", "amount": 2600, "discount": 300 },
    { "region": "Marmara", "customer": "Delta", "amount": 400, "discount": 50 }
  ],
  "filters": {
    "and": [{ "field": "amount", "op": "gt", "value": 500 }, { "expr": "discount < amount * 0.5" }]
  },
  "computed": [{ "field": "net", "expr": "amount - discount" }],
  "groupBy": "region",
  "aggregates": [
    { "field": "net", "fn": "sum", "as": "net" },
    { "field": "customer", "fn": "countDistinct", "as": "customers" }
  ],
  "sort": "-net",
  "columns": [
    { "field": "region", "header": "Region" },
    { "field": "customers", "header": "Customers", "type": "number" },
    { "field": "net", "header": "Net", "type": "number", "format": "currency" }
  ]
}
```

## Templates and expressions

Text fields support `{{ ifade }}` (expression) templates; fields such as `expr`, `validate`,
`rowClass` and `visible` take an expression directly.

```json live
{
  "type": "text",
  "data": [{ "amount": 1250.5 }, { "amount": 980 }],
  "text": "{{ count }} records · total {{ format(sum(rows, 'amount'), 'currency') }} · average {{ format(avg(rows, 'amount'), { 'type': 'number', 'maximumFractionDigits': 1 }) }} · {{ formatDate(today(), 'dd.MM.yyyy') }}"
}
```

## Format definitions

`format` can be a short name (`"currency"`, `"percent"`, `"number"`, `"integer"`, `"date"`,
`"datetime"`, `"time"`, `"text"`, `"boolean"`, `"bytes"`) or an object:

```json fragment
{
  "type": "currency",
  "currency": "TRY",
  "minimumFractionDigits": 2,
  "negative": "parentheses",
  "nullText": "–"
}
```

Numeric fields: `precision`, `minimumFractionDigits`/`maximumFractionDigits`, `useGrouping`, `sign`
(`auto`/`always`/`never`), `negative` (`minus`/`parentheses`), `prefix`/`suffix` and `notation`:
`"compact"` abbreviates 2,500,000 as "2.5M" in en-US ("2,5 Mn" in tr-TR). Chart value axes show
compact notation by default; tooltips and labels keep the full format (turn it off with
`yAxis.format.notation: "standard"`). For dates, use `{ "type": "date", "pattern": "dd.MM.yyyy" }`
or `dateStyle`/`timeStyle`. The locale is determined by the `render` option `locale` or by `locale`
in the spec.

## Language and localisation

The site (docs, examples, benchmark pages) opens in the first of the visitor's browser languages
it offers, English when none matches. The language menu in the navigation bar switches and
remembers the choice; an address parameter such as `?lang=tr` overrides both. The offered languages
are the `LANGUAGES` list in `docs/assets/i18n.js`: Turkish is the source language (the texts live in
the pages), every other language comes as a `docs/i18n/<code>.json` dictionary (Turkish text →
translation). To add a language, add a line to the list, create the empty dictionary with
`deno task i18n --write` and fill it in; `deno task i18n` reports missing and unused entries, and
the same check runs as a test. A string without a translation falls back to English, then Turkish.

In the library the language comes from one place: the `render` option `locale` (or `locale` in the
spec). Number and date formats follow this locale, and the component UI strings (DataGrid's
"records"/"Columns" labels, the dashboard toolbar, Designer panels, validation messages) are chosen
by the locale's language prefix: `tr-*` Turkish, `en-*` English, any language added with
`addLanguage` when it matches; English otherwise. The default locale is `tr-TR`.

```js
render(el, spec, { locale: "en-US" }); // English UI, en-US number and date formats
```

A new UI language is added to the library with `addLanguage`. Each module's dictionary is given
separately (`core`, `charts`, `datagrid`, `dashboard`, `reports`, `maps`, `finance`,
`designer`); the keys are those of the `tr` block in `src/<module>/messages.js`, and keys left out
fall back to English. Modules load lazily, so the call can be made at application start; the
dictionary is merged when the module loads.

```js
import { addLanguage, render } from "codlook-viz";

addLanguage("de", {
  datagrid: { search: "Suchen", searchPlaceholder: "Suchen…", columns: "Spalten" },
  charts: { noData: "Keine Daten" },
});
render(el, spec, { locale: "de-DE" }); // German UI, de-DE number and date formats
```

Data content (column headers, labels, titles) is part of the spec and is not translated; a bilingual
application passes different spec titles per language.

## Visibility and style

`visible` can be a boolean or an expression (`"visible": "count > 0"`). `class` adds a class to the
root element; the `style` object applies CSS properties inline. `title`/`subtitle` are common to all
components.

## Theme

`theme` can be a theme name (`"light"`, `"dark"` or one added with `registerTheme`) or a partial
object carrying `extends`:

```json fragment
{
  "theme": {
    "extends": "light",
    "colors": { "primary": "#0f766e" },
    "chart": { "palette": ["#0f766e", "#f59e0b"] }
  }
}
```

## Validation and security

- The definition must be a plain object; the keys `__proto__`, `constructor` and `prototype` are
  rejected at every level (`UNSAFE_KEY`).
- The base schema and the component schema are validated with a JSON Schema subset: `type`, `enum`,
  `const`, `required`, `minimum`, `minLength`, `items`, `properties`, `anyOf`. Errors are reported
  with `$.yol` (path) notation.
- Unknown keys are not rejected by the schema (for forward compatibility); if you want to catch
  typos, compare the keys against the schema's `properties` list after `validate`. The content test
  of this portal does exactly that.
- Defaults are applied from the schema; only the keys you wrote remain in the exported JSON.

```js
import { BASE_SCHEMA, prepareSpecSync, validate } from "./src/index.js";
const problems = validate(BASE_SCHEMA, spec); // [{ path: "$.sort", message: "..." }]
const prepared = prepareSpecSync(spec); // throws: SCHEMA_INVALID / UNSAFE_KEY
```

## Version

The `version` field is the spec version (currently `1`). When a new version is released, the
migrations registered with `registerMigration(from, fn)` are applied in a chain; old definitions
keep working. Details: [Migration Guide](#/migration-guide).
