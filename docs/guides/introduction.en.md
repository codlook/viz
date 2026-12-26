# Introduction

Codlook Chart is an open-source (MIT), browser-native reporting, business intelligence and data
visualization engine that **runs on JSON definitions**. It needs no build step and no Node.js: the
ES modules run directly in the browser. It brings the charts, data tables, maps, financial
calculations, printable reports, dashboards and export capabilities that accounting, finance,
commerce and inventory software needs behind a single `render()` call. Pivot tables, TypeScript
types generated from the schema, and extension points (see Plugins) arrive with 0.2.0.

```cc-version
```

## Why Codlook Chart?

- **One JSON, every component.** Charts, tables, maps, reports and dashboards share the same base
  schema: `data`, `datasource`, `filters`, `sort`, `groupBy`, `aggregates`, `computed`, `theme`.
  Everything you learn on one component applies to the others.
- **Server independent.** REST, GraphQL, WebSocket or plain JSON; wherever the data comes from, it
  goes through the same data pipeline.
- **Secure defaults.** No `eval`, no `Function`; expressions run on our own parser, HTML passes
  through an allow list, URLs are checked, and credentials cannot be written into JSON.
- **Finance focused.** Decimal money arithmetic, VAT/withholding tax/withholding rules, exchange
  rate differences, account (customer/supplier account) aging and due date calculations are part of
  the engine.
- **No commercial license.** All dependencies are MIT, Apache-2.0 or BSD licensed and are locked
  with SHA-256 under `vendor/`.

## First example

Edit the definition below; the chart is redrawn on every keystroke. Every live example in this
portal is a real `render()` call of the library.

```json live
{
  "type": "chart",
  "chart": "bar",
  "title": "Sales Analysis",
  "data": [
    { "month": "Ocak", "sales": 12000 },
    { "month": "Şubat", "sales": 18000 },
    { "month": "Mart", "sales": 25000 }
  ],
  "xField": "month",
  "yField": "sales"
}
```

## Modules

| Module           | Type                                    | What it provides                                                                             |
| ---------------- | --------------------------------------- | -------------------------------------------------------------------------------------------- |
| Core Engine      | `stat`, `text`, `html`, `row`, `column` | `render()`, schema validation, data pipeline, expression engine, theme, registry             |
| Chart Engine     | `chart`                                 | 17 ECharts-based chart types, financial presets, drill-down                                  |
| DataGrid         | `table`                                 | Virtual scrolling, sorting, filtering, grouping, subtotals, editing, CSV/TSV/JSON            |
| Map Engine       | `map`                                   | Leaflet-based marker, cluster, heat, choropleth (Turkey province/district), route layers     |
| Financial Engine | library                                 | Decimal money, tax, exchange rate, account, interest, profitability and expression functions |
| Report Engine    | `report`                                | Page layout, header/footer, sections, PDF/Excel/HTML/CSV export                              |
| Dashboard        | `dashboard`                             | Grid layout, drag-and-drop editing, global filters, cross filtering, pages                   |
| DataSource       | `rest`, `graphql`, `websocket`          | Pagination, caching, retry, auth providers, live data                                        |
| Designer         | `designer`                              | Drag-and-drop designer, schema-based property panel, JSON editor, preview                    |

## How to proceed

1. Get the files into your project with [Installation](#/installation).
2. Draw your first chart, table and report with [Quick Start](#/quick-start).
3. Learn the keys shared by all components with [JSON Configuration](#/json-configuration).
4. Go to the page of the engine you need and try it in the [Playground](#/playground).

> **Note:** This portal is drawn with Codlook Chart's own components. The version cards at the top are
> `stat`, the property tables in the API reference are `table`, and the example gallery is the
> `row` + `html` components. No feature that the library does not support is shown here as if it
> existed; every JSON example is validated against the schema in the test suite.
