<p align="center">
  <img src="docs/assets/brand/mark.svg" alt="Codlook VIZ" width="440" />
</p>

# Codlook VIZ

[![CI](https://github.com/codlook/codlook-viz/actions/workflows/ci.yml/badge.svg)](https://github.com/codlook/codlook-viz/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-159b9d.svg)](LICENSE)
[![Docs](https://img.shields.io/badge/docs-TR%20%7C%20EN-0b2447.svg)](https://codlook.github.io/codlook-viz/docs/?lang=en)

**JSON in, dashboards out.** An open-source (MIT), browser-native reporting, BI and data
visualization engine. Describe charts, data grids, maps, financial calculations, printable reports
and dashboards as JSON; Codlook VIZ renders them with ES modules straight in the browser. No build
step, no Node.js, no server.

Türkçe: [README.tr.md](README.tr.md) · [Docs](docs/?lang=en) · [Release notes](RELEASE-NOTES.md) ·
[Changelog](CHANGELOG.md). The site opens in the first of the visitor's browser languages it
offers (Turkish or English today, English when none matches); the language menu in the navigation
bar switches, and the component UI follows the `locale` render option. Adding a language is one
dictionary file (`docs/i18n/<code>.json`) for the site and `addLanguage()` for the library; see
the [JSON configuration guide](docs/guides/json-configuration.en.md#language-and-localisation).

[![Dashboard example](docs/assets/screenshots/dashboard.png)](examples/dashboard.html)

## Why Codlook VIZ

- **One JSON, every component.** `render(el, spec)` draws `chart` (17 types, 7 financial presets),
  `table` (virtual scrolling, grouping, inline editing, 100k rows), `pivot` (rows × columns ×
  measures on the same grid), `map` (Leaflet / ECharts, 81 Turkish provinces built in), `report`
  (banded layout with groups and running totals, parameters, `subreport`, A4/A3/Letter,
  PDF/Excel/Word/HTML/CSV/PNG), `barcode` (Code128/EAN/UPC/QR), `dashboard` (grid layout, global
  filters, cross-filtering), `stat`, `text`, `html`, `row`, `column` and a visual `designer` with a
  band editor.
- **Money that adds up.** Financial functions run on decimal.js: VAT, discounts, withholding, FX,
  aging, installments, profit/loss, Decimal aggregators. No floating-point cents lost.
- **Any backend.** REST (pagination, retry, caching, auth providers), GraphQL (Relay connections),
  WebSocket streams; named sources are fetched once and shared between components.
- **Secure by construction.** No `eval`/`Function`, sandboxed expression engine, allow-listed HTML
  sanitizer, prototype-pollution guards, URL scheme checks. Secrets never live in a spec: auth
  providers are passed to `render`, not serialized.
- **Measured, not estimated.** 100k-row grid first paint 333 ms, 1M-row pipeline 2.0 s / 89 MB,
  100k-point chart 352 ms, 10k markers 103 ms. Every number comes from `benchmarks/` pages you can
  rerun; see [reports/BENCHMARKS.md](reports/BENCHMARKS.md).
- **Small and lazy.** Core is 53 KB gzip; engines and vendor libraries (ECharts, Leaflet,
  decimal.js, ExcelJS, pdfmake) load only when a spec uses them.

## Quick start

```html
<div id="app"></div>
<script type="module">
import { render } from "./codlook-viz/src/index.js";

render("#app", {
  type: "chart",
  chart: "bar",
  title: "Sales by month",
  data: [
    { month: "Jan", sales: 12000 },
    { month: "Feb", sales: 18000 },
    { month: "Mar", sales: 25000 },
  ],
  xField: "month",
  yField: "sales",
  format: { type: "currency", currency: "USD" },
});
</script>
```

Serve the folder with any static server (`deno task serve` in this repository) and open the page.
The `vendor/` folder must be published next to `src/`.

## Install

| How                                          | What you get                                                                                                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copy `src/` + `vendor/`                      | Readable source, no tooling at all; works from any static host                                                                                             |
| Git / GitHub release                         | `git clone` or the release tarball (`codlook-viz-x.y.z.tgz`): `src/`, `vendor/`, `dist/`                                                                   |
| `dist/codlook-viz/esm/index.js`              | Minified, code-split ESM built by `deno task build`; ships in every release                                                                                |
| `dist/codlook-viz/bundle/codlook-viz.min.js` | Single-file ESM                                                                                                                                            |
| npm                                          | Not published yet. The package is prepared (`package.json`, `deno task pack`); `npm install codlook-viz` will work once the first release is pushed to npm |

Using a framework? See `docs/guides/frameworks.md` (React, Vue, Svelte, Angular, Vite, SSR). How it
compares with DevExpress and Syncfusion, feature by feature, with scores:
[reports/COMPARISON.md](reports/COMPARISON.md) (Turkish).

`dist/integrity.json` carries SRI `sha384` hashes for every distributed file. Details and CDN usage:
`docs/guides/installation.md` (portal page **Kurulum**). There is intentionally no CommonJS build:
the library needs a DOM; the pure layers (expressions, data pipeline, finance) run under Deno and
are tested there.

## A taste of the JSON

```json
{
  "type": "dashboard",
  "columns": 12,
  "datasources": {
    "sales": {
      "type": "rest",
      "url": "/api/sales",
      "pagination": { "mode": "all", "pageSize": 500 },
      "mapping": { "items": "data.items", "total": "data.total" }
    }
  },
  "filters": [
    { "field": "date", "label": "Date", "type": "daterange", "default": "thisYear" },
    {
      "field": "region",
      "label": "Region",
      "optionsFrom": { "datasource": "sales", "field": "region" }
    }
  ],
  "widgets": [
    {
      "x": 0,
      "y": 0,
      "w": 3,
      "h": 2,
      "component": {
        "type": "stat",
        "datasource": "sales",
        "field": "amount",
        "fn": "sum",
        "format": "currency:TRY"
      }
    },
    {
      "x": 3,
      "y": 0,
      "w": 9,
      "h": 4,
      "component": {
        "type": "chart",
        "chart": "area",
        "datasource": "sales",
        "xField": "month",
        "yField": "amount"
      }
    },
    {
      "x": 0,
      "y": 4,
      "w": 12,
      "h": 6,
      "component": {
        "type": "table",
        "datasource": "sales",
        "columns": [
          { "field": "date", "format": "date" },
          { "field": "customer" },
          { "field": "amount", "format": "currency:TRY" }
        ],
        "groupBy": "region"
      }
    }
  ]
}
```

More: [examples/](examples/) (every engine has a page), the portal's Playground, and the
schema-generated API reference in `docs/`.

## Screenshots

| Charts                                                                | DataGrid                                                                    | Designer                                                                    |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [![Charts](docs/assets/screenshots/charts.png)](examples/charts.html) | [![DataGrid](docs/assets/screenshots/datagrid.png)](examples/datagrid.html) | [![Designer](docs/assets/screenshots/designer.png)](examples/designer.html) |

| Maps                                                            | Reports                                                                  | Docs portal                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------- |
| [![Maps](docs/assets/screenshots/maps.png)](examples/maps.html) | [![Reports](docs/assets/screenshots/reports.png)](examples/reports.html) | [![Docs](docs/assets/screenshots/docs.png)](docs/) |

## Development

Requires [Deno](https://deno.com) 2.x only (one binary; used for the dev server, tests, lint, type
checks and builds). The library itself never depends on it.

```
deno task serve          # http://127.0.0.1:4173/ – landing page, docs, examples, tests, benchmarks
deno task ci             # fmt + lint + strict JSDoc type check + Deno tests + vendor lock + size budget
deno task test:browser   # browser suite in headless Chromium (unit, integration, e2e, security, visual)
deno task build          # dist/: minified ESM, single bundle, vendor copy, .d.ts, SRI manifest
deno task release:check  # version/exports/changelog/integrity consistency
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [ARCHITECTURE.md](ARCHITECTURE.md) (design decisions),
[SECURITY.md](SECURITY.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Development reports for
each phase live in `reports/`.

## Status

**0.2.0** – adds the pivot table, schema-generated TypeScript spec types and the plugin guide on top
of 0.1.0, the first release in which all twelve development phases (core, charts, data grid,
finance, reports, maps, data sources & dashboards, designer, documentation, testing & optimization,
release) are complete. Roadmap: [ROADMAP.md](ROADMAP.md).

## License

MIT. Third-party libraries keep their own licenses (Apache-2.0, BSD-2-Clause, MIT), listed in
[LICENSE-AUDIT.md](LICENSE-AUDIT.md) and shipped under `vendor/`.
