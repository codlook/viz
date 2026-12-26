# FAQ

## General

### Do I need Node.js, npm or a bundler?

No. The source files are ES modules that run directly in the browser. Deno is only for development
tasks (tests, lint, type checking) and is not required for people who use the library.

### What is the license? Can I use it in a commercial project?

Codlook Chart is MIT licensed. Its dependencies are permissively licensed too: ECharts (Apache-2.0),
Leaflet (BSD-2-Clause), Leaflet.markercluster, decimal.js, ExcelJS, pdfmake (MIT), Turkey GeoJSON
(Apache-2.0). The full list is on the [Installation](#/installation) page and in the
`LICENSE-AUDIT.md` file. There are no commercially licensed dependencies.

### Which browsers are supported?

Current Chromium, Firefox and Safari versions that support ES modules, `ResizeObserver`,
`IntersectionObserver` and CSS `color-mix()`. Internet Explorer is not supported.

### Can I open it from the file system (`file://`)?

No; browsers do not allow ES modules or `fetch` under `file://`. Use `deno task serve` or any static
server.

## JSON and data

### Can I supply the data later instead of using `data`?

Yes: `render(el, spec, { data })` or `handle.setData(rows)`. For remote data, use `datasource`.

### How do I share the same data across several components?

Put the components inside a `row`, `column`, `report` or `dashboard` and give the data to the
container; or name it in the `datasources` map and select it in the components with
`datasource: "ad"`. Components that use the same name share a single request.

### How do I control filters from outside?

`handle.setFilters({ bolge: "Ege" })`. The values are visible in expressions as `filters.bolge`, are
merged with the dashboard filter bar and re-trigger templated data sources.

### Date fields arrive as text. What should I do?

ISO (`2026-03-01`) and `dd.MM.yyyy` formats are parsed in `type: "date"` columns and by the `date`
function. For a different format, use `date(alan)` or `formatDate` with `computed`.

### Numbers with a decimal comma ("1.234,56")?

`parseNumber` recognizes the Turkish format; `type: "number"` columns in tables and the finance
functions parse these strings correctly.

## Components

### How do I change the chart type at runtime?

`handle.update({ chart: "line" })`. `update` applies a partial patch and redraws the component.

### Can I show 100,000 rows in a table?

Yes, give it a `height`; virtual scrolling draws only the visible rows. Grouping and search run on
the client; for very large data, server-side pagination is recommended ([REST API](#/rest-api)).

### Does the chart update when its container is resized?

Yes, via `ResizeObserver`. In a hidden tab (`display: none`) the first render is deferred; it
completes once the tab becomes visible.

### Do Turkish characters show up in PDFs?

Yes; the Roboto font embedded with pdfmake is used.

### Do map tiles require an internet connection?

The default tiles come from OpenStreetMap. On a closed network, supply your own server with `tiles`,
or use `provider: "echarts"` for a choropleth (it needs no tiles).

### How do I add my own component?

Extend the `Component` class and register it with `registerComponent(type, { schema, create })`; the
Designer recognizes it automatically from its schema. See [Core Engine](#/core-engine).

## Security

### Can the end user write the JSON definition?

The definition is validated against the schema, expressions are sandboxed, HTML is sanitized and
URLs are checked; still, validate definitions on the server as well and reject keys you do not
expect. Credentials are never part of the definition. Details: [Security](#/security).

### Does it work with CSP?

Yes; `unsafe-eval` is not required. For inline styles, supply a nonce with `setStyleNonce`.

## Project

### Roadmap and releases?

The [Roadmap](#/roadmap) and [Changelog](#/changelog) are loaded directly from the files in the
repository. The first release is **0.1.0** (all 12 phases); **0.2.0** adds the pivot table,
TypeScript spec types and the plugin guide; the release notes are on the
[Release Notes](#/release-notes) page. Semantic Versioning applies: a breaking change to the JSON
spec comes only in a major release, together with a `migrate.js` migration.

### How can I contribute?

Follow the steps on the [Contributing](#/contributing) page; `deno task ci` must be green and every
feature must come with a test.
