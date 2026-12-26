# Installation

Codlook Chart consists of ES modules that require no build. Installing it amounts to copying the files
into your project and serving them from a static server; no package manager, bundler or Node.js is
needed.

## Requirements

| Requirement            | Detail                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser                | Current Chromium, Firefox and Safari versions that support ES modules, `fetch`, `IntersectionObserver`, `ResizeObserver`, CSS `color-mix()` |
| Server                 | Any static file server (modules cannot be loaded over `file://`)                                                                            |
| Development (optional) | The single-file [Deno](https://deno.com) binary, only for tests, lint, formatting and type checking                                         |

## Distribution formats

| Format                   | Path                                             | When                                                                                                                         |
| ------------------------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Source ES modules        | `src/index.js` (+ `vendor/`)                     | Development, readable source, your own bundler                                                                               |
| Minified, code-split ESM | `dist/codlook-chart/esm/index.js` (+ `dist/vendor/`) | Production; engines are lazy loaded as separate chunks (~128 KB gzip in total)                                               |
| Single-file ESM          | `dist/codlook-chart/bundle/codlook-chart.min.js`         | Pages that want a single request (~118 KB gzip; vendor is still lazy)                                                        |
| TypeScript declarations  | `dist/types/**/*.d.ts`                           | Editor support; resolved automatically through the `types` fields of `package.json` `exports`                                |
| Spec types               | `dist/types/specs.d.ts`                          | Generated from the JSON schemas: `ChartSpec`, `TableSpec`, `PivotSpec`, …, the `CodlookChartSpec` union, `RestDataSourceSpec` … |
| Integrity                | `dist/integrity.json`                            | An `sha384-…` SRI digest and raw/gzip size for every dist file                                                               |

`dist/` is not kept in the repository; it is produced with `deno task build` and included in the
release archive (GitHub Release, npm tarball). The npm package (`npm install codlook-chart`; until the
first npm release, install from the repository or the release archive) ships the `src/`, `dist/` and
`vendor/` directories together; `import { render } from "codlook-chart"` points to the source ESM and
`"codlook-chart/dist/codlook-chart/esm/index.js"` to the minified chunks. When using it from a CDN, publish
the package's `dist/` folder as is; the bundles find `dist/vendor/` by relative path.

To narrow specs with TypeScript:

```ts
import { render } from "codlook-chart";
import type { CodlookChartSpec, PivotSpec } from "codlook-chart";

const spec: PivotSpec = { type: "pivot", rows: "bolge", values: [{ field: "tutar", fn: "sum" }] };
const specs: CodlookChartSpec[] = [spec];
render(document.getElementById("app")!, specs[0]);
```

```html
<script type="module">
import { render } from "https://cdn.example.com/codlook-chart@0.2.0/dist/codlook-chart/esm/index.js";
</script>
```

Codlook Chart is a browser library: a CommonJS/Node.js build is deliberately not provided (a DOM is
required); the pure layers (expression engine, data pipeline, finance) run and are tested under
Deno.

## Get the files

Clone the repository or extract the archive; publish the `src/` and `vendor/` directories together.
The third-party libraries under `vendor/` (ECharts, Leaflet, decimal.js, ExcelJS, pdfmake) are lazy
loaded only when the related component is used, and are locked with the SHA-256 digests in
`vendor/MANIFEST.lock.json`.

```cc-vendors
```

```sh
# Get the repository and start the local server (http://localhost:4173)
git clone https://example.com/codlook-chart.git
cd codlook-chart
deno task serve
```

`deno task serve` serves the repository root and makes the `examples/`, `docs/` and `tests/` pages
accessible. If you use your own server, make sure that `.js` files are served with the content type
`text/javascript` and `.json` files with `application/json`.

## Add it to your project

```html
<div id="app"></div>
<script type="module">
import { render } from "./codlook-chart/src/index.js";

render("#app", {
  type: "chart",
  chart: "line",
  data: [{ ay: "Ocak", tutar: 10 }, { ay: "Şubat", tutar: 14 }],
  xField: "ay",
  yField: "tutar",
});
</script>
```

`src/index.js` is the umbrella entry point: it exports the Core API and registers every engine as a
**lazy component**. The Chart Engine and ECharts are loaded when the first definition containing
`type: "chart"` is drawn; a page that uses no charts never downloads these files.

### Core only

If you do not need charts, tables or maps, you can import just the core:

```js
import { registerComponent, render } from "./codlook-chart/src/core/index.js";
```

Core includes the `stat`, `text`, `html`, `row` and `column` components, the data pipeline, the
expression engine, the theme engine and schema validation.

### Vendor location

If you cannot keep the `vendor/` directory under the same root as `src/`, register its path:

```js
import { setVendorBase } from "./codlook-chart/src/index.js";
setVendorBase("https://cdn.example.com/codlook-chart-vendor/");
```

## Source sizes

Output of `deno task size` (uncompressed source, KB):

| Module     |   Raw | gzip | When it is loaded                                                 |
| ---------- | ----: | ---: | ----------------------------------------------------------------- |
| core       | 158.8 | 52.9 | Always                                                            |
| charts     |  59.3 | 16.6 | First `chart` (+ ECharts 1,095 KB)                                |
| datagrid   |  98.1 | 25.9 | First `table`                                                     |
| maps       |  81.0 | 25.2 | First `map` (+ Leaflet 429 KB)                                    |
| finance    |  58.8 | 19.4 | First finance function / Decimal aggregator (+ decimal.js 125 KB) |
| reports    |  71.1 | 22.9 | First `report` (pdfmake / ExcelJS on PDF/Excel export)            |
| dashboard  |  74.1 | 19.9 | First `dashboard`                                                 |
| datasource |  51.2 | 17.2 | First `rest` / `graphql` / `websocket` source                     |
| designer   | 168.1 | 43.8 | First `designer`                                                  |

Minified distribution (`deno task build`): code-split ESM totals 378 KB raw / 127 KB gzip; the
single file is 377 KB / 118 KB gzip.

## Content Security Policy (CSP)

Codlook Chart uses neither `eval` nor `new Function`; `unsafe-eval` is not required. Component styles
are injected with `<style>` tags; if you use a strict `style-src`, provide a nonce with
`setStyleNonce("…")`.

```js
import { setStyleNonce } from "./codlook-chart/src/index.js";
setStyleNonce(document.querySelector("meta[name=csp-nonce]").content);
```

## Version information

```cc-version
```

The library version is read from the `VERSION` constant and the JSON spec version from the
`CURRENT_SPEC_VERSION` constant. For transitions between spec versions, see the
[Migration Guide](#/migration-guide).

Next step: [Quick Start](#/quick-start).
