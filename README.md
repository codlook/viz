<p align="center">
  <a href="https://viz.codlook.com/"><img src="docs/assets/brand/mark.svg" alt="Codlook VIZ" width="440" /></a>
</p>

<h1 align="center">Codlook VIZ</h1>

<p align="center">
  <strong>JSON in, dashboards out.</strong><br />
  An open-source, browser-native reporting, BI and data visualization engine.
</p>

<p align="center">
  <a href="https://github.com/codlook/viz/actions/workflows/ci.yml"><img src="https://github.com/codlook/viz/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-159b9d.svg" alt="License: MIT" /></a>
  <a href="https://viz.codlook.com/docs/?lang=en"><img src="https://img.shields.io/badge/docs-TR%20%7C%20EN-0b2447.svg" alt="Docs" /></a>
  <a href="https://viz.codlook.com/"><img src="https://img.shields.io/badge/live-viz.codlook.com-28d2c5.svg" alt="Live site" /></a>
</p>

<p align="center">
  <a href="https://viz.codlook.com/">Website</a> ·
  <a href="https://viz.codlook.com/docs/?lang=en">Docs</a> ·
  <a href="https://viz.codlook.com/examples/">Examples</a> ·
  <a href="https://viz.codlook.com/docs/#/playground">Playground</a> ·
  <a href="https://viz.codlook.com/benchmarks/">Benchmarks</a> ·
  <a href="README.tr.md">Türkçe</a>
</p>

---

Describe charts, data grids, pivot tables, maps, financial calculations, printable reports and
dashboards as **one JSON document**; Codlook VIZ renders it with plain ES modules, straight in the
browser. There is no build step, no Node.js and no server: a static file host is all it takes, and
the same JSON works from any backend (.NET, Java, PHP, Python, Node, a plain file).

[![Dashboard example](docs/assets/screenshots/dashboard.png)](https://viz.codlook.com/examples/dashboard.html)

## Highlights

|                                 |                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **One schema, every component** | `chart` (17 types, 7 financial presets), `table` (virtual scrolling, grouping, inline editing, 100k rows), `pivot`, `map` (Leaflet / ECharts, 81 Turkish provinces built in), `report` (banded layout, groups, running totals, parameters, `subreport`, A4/A3/Letter), `barcode` (Code128 / EAN / UPC / QR), `dashboard` (grid layout, global filters, cross-filtering), `stat`, `text`, `html`, `row`, `column` and a visual `designer` with a band editor. |
| **Exports**                     | PDF, Excel, Word (DOCX), HTML, CSV and PNG, generated in the browser.                                                                                                                                                                                                                                                                                                                                                                                        |
| **Money that adds up**          | Financial functions run on decimal.js: VAT, discounts, withholding, FX, aging, installments, profit and loss, Decimal aggregators. No floating-point cents lost.                                                                                                                                                                                                                                                                                             |
| **Any backend**                 | REST (pagination, retry, caching, auth providers), GraphQL (Relay connections), OData v4, WebSocket streams, CSV / JSON / XLSX files, static data. Named sources are fetched once and shared between components.                                                                                                                                                                                                                                             |
| **Secure by construction**      | No `eval` / `Function`, a sandboxed expression engine, an allow-listed HTML sanitizer, prototype-pollution guards, URL scheme checks. Secrets never live in a spec: auth providers are passed to `render`, never serialized.                                                                                                                                                                                                                                 |
| **Multilingual**                | The site and the component UI ship in Turkish and English and pick the visitor's browser language; a new language is one dictionary file for the site and `addLanguage()` for the library. Number and date formats follow any `Intl` locale.                                                                                                                                                                                                                 |
| **Measured, not estimated**     | 100k-row grid first paint 333 ms, 1M-row pipeline 2.0 s / 89 MB, 100k-point chart 352 ms, 10k markers 103 ms. Every number comes from the `benchmarks/` pages you can rerun; see [reports/BENCHMARKS.md](reports/BENCHMARKS.md).                                                                                                                                                                                                                             |
| **Small and lazy**              | Core is 53 KB gzip; engines and vendored libraries (ECharts, Leaflet, decimal.js, ExcelJS, pdfmake) load only when a spec uses them.                                                                                                                                                                                                                                                                                                                         |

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
The `vendor/` folder must be published next to `src/`. Pass `{ locale: "en-US" }` as the third
argument of `render` for an English UI and US formats; the default locale is `tr-TR`.

## A taste of the JSON

A dashboard with a shared REST source, two global filters, a KPI, a chart and a grouped table:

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
        "groupBy": "region",
        "columns": [
          { "field": "date", "format": "date" },
          { "field": "customer" },
          { "field": "amount", "format": "currency:TRY" }
        ]
      }
    }
  ]
}
```

Every example page shows the same card as JSON, plain HTML, React and Vue code, ready to copy:
[examples/](https://viz.codlook.com/examples/). The
[Playground](https://viz.codlook.com/docs/#/playground) renders any JSON live, and the docs portal
carries a schema-generated API reference for every component.

## Install

| How                                          | What you get                                                                                                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copy `src/` + `vendor/`                      | Readable source, no tooling at all; works from any static host                                                                                             |
| Git / GitHub release                         | `git clone https://github.com/codlook/viz.git` or the release tarball (`codlook-viz-x.y.z.tgz`): `src/`, `vendor/`, `dist/`                                |
| `dist/codlook-viz/esm/index.js`              | Minified, code-split ESM built by `deno task build`; ships in every release                                                                                |
| `dist/codlook-viz/bundle/codlook-viz.min.js` | Single-file ESM                                                                                                                                            |
| npm                                          | Not published yet. The package is prepared (`package.json`, `deno task pack`); `npm install codlook-viz` will work once the first release is pushed to npm |

`dist/integrity.json` carries SRI `sha384` hashes for every distributed file. Details and CDN usage:
[docs/guides/installation.en.md](docs/guides/installation.en.md). There is intentionally no CommonJS
build: the library needs a DOM; the pure layers (expressions, data pipeline, finance) run under Deno
and are tested there.

**Frameworks.** The library is framework-agnostic ESM.
[docs/guides/frameworks.en.md](docs/guides/frameworks.en.md) covers React, Vue, Svelte, Angular, Web
Components, Vite / webpack and SSR (Next.js, Nuxt, SvelteKit). Server stacks such as ASP.NET, Spring
or Laravel only need to serve the JSON and the data; Flutter and other native shells embed the page
in a WebView.

## Screenshots

| Charts                                                                                        | DataGrid                                                                                            | Designer                                                                                            |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [![Charts](docs/assets/screenshots/charts.png)](https://viz.codlook.com/examples/charts.html) | [![DataGrid](docs/assets/screenshots/datagrid.png)](https://viz.codlook.com/examples/datagrid.html) | [![Designer](docs/assets/screenshots/designer.png)](https://viz.codlook.com/examples/designer.html) |

| Maps                                                                                    | Reports                                                                                          | Docs portal                                                                        |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [![Maps](docs/assets/screenshots/maps.png)](https://viz.codlook.com/examples/maps.html) | [![Reports](docs/assets/screenshots/reports.png)](https://viz.codlook.com/examples/reports.html) | [![Docs](docs/assets/screenshots/docs.png)](https://viz.codlook.com/docs/?lang=en) |

## For AI agents

[skills/codlook-viz/SKILL.md](skills/codlook-viz/SKILL.md) is an
[Agent Skill](https://agentskills.io) that teaches Claude Code, Claude.ai and other skill-aware
assistants how to build and validate Codlook VIZ specs: component cheat sheets, data sources,
reports, expressions, framework snippets and a Deno script (`scripts/check-spec.js`) that validates
spec files with the real schemas. Copy the `skills/codlook-viz` folder into your project's skills
directory (for Claude Code: `.claude/skills/`) or install it from the repository.

## Development

Requires [Deno](https://deno.com) 2.x only (one binary; used for the dev server, tests, lint, type
checks and builds). The library itself never depends on it.

```
deno task serve          # http://127.0.0.1:4173/ – landing page, docs, examples, tests, benchmarks
deno task ci             # fmt + lint + strict JSDoc type check + Deno tests + vendor lock + size budget
deno task test:browser   # browser suite in headless Chromium (unit, integration, e2e, security, visual)
deno task i18n           # site translations: missing / unused entries per language
deno task build          # dist/: minified ESM, single bundle, vendor copy, .d.ts, SRI manifest
deno task release:check  # version/exports/changelog/integrity consistency
```

The test suite (271 Deno + 365 browser tests), the benchmark pages and the architecture test that
keeps modules from reaching into each other all live in the repository. See
[CONTRIBUTING.md](CONTRIBUTING.md), [ARCHITECTURE.md](ARCHITECTURE.md) (design decisions),
[SECURITY.md](SECURITY.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Development reports for
each phase live in `reports/`.

## Status

**0.2.0** – adds the pivot table, schema-generated TypeScript spec types and the plugin guide on top
of 0.1.0, the first release in which all twelve development phases (core, charts, data grid,
finance, reports, maps, data sources & dashboards, designer, documentation, testing & optimization,
release) are complete. Since then: banded report engine with parameters and subreports, Designer
band editor, file / OData sources, DOCX / PNG exports, barcodes, the multilingual site and UI. Full
list: [CHANGELOG.md](CHANGELOG.md) · [Release notes](RELEASE-NOTES.md) · [Roadmap](ROADMAP.md).

## License

MIT. Third-party libraries keep their own licenses (Apache-2.0, BSD-2-Clause, MIT, OFL-1.1), listed
in [LICENSE-AUDIT.md](LICENSE-AUDIT.md) and shipped under `vendor/`.
