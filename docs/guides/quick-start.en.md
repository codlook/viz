# Quick Start

This page draws your first chart, table, KPI row and report in five minutes. Every example is live:
edit the JSON and see the result immediately.

## 1. Chart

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

Try changing the `chart` key to `line`, `area`, `pie` or `donut`. For all types, see the
[Chart Engine](#/chart-engine).

## 2. Table

With `type: "table"`, the same data turns into a sortable, searchable table. If `columns` is not
given, the columns are derived from the data.

```json live
{
  "type": "table",
  "title": "Monthly sales",
  "data": [
    { "month": "Ocak", "sales": 12000, "region": "Ege" },
    { "month": "Şubat", "sales": 18000, "region": "Marmara" },
    { "month": "Mart", "sales": 25000, "region": "Ege" }
  ],
  "columns": [
    { "field": "month", "header": "Month" },
    { "field": "region", "header": "Region" },
    {
      "field": "sales",
      "header": "Sales",
      "type": "number",
      "format": "currency",
      "aggregate": "sum"
    }
  ],
  "searchable": true,
  "showTotals": true
}
```

## 3. KPI row

The `row` and `column` containers share data with their child components. `stat` sums a field or
evaluates an expression.

```json live
{
  "type": "row",
  "data": [
    { "month": "Ocak", "sales": 12000, "cost": 9000 },
    { "month": "Şubat", "sales": 18000, "cost": 12500 },
    { "month": "Mart", "sales": 25000, "cost": 16000 }
  ],
  "components": [
    {
      "type": "stat",
      "label": "Total sales",
      "field": "sales",
      "fn": "sum",
      "format": "currency"
    },
    {
      "type": "stat",
      "label": "Total cost",
      "field": "cost",
      "fn": "sum",
      "format": "currency"
    },
    {
      "type": "stat",
      "label": "Gross profit",
      "expr": "sum(rows, 'sales') - sum(rows, 'cost')",
      "format": "currency",
      "colorBySign": true
    },
    {
      "type": "stat",
      "label": "Profit margin",
      "expr": "(sum(rows, 'sales') - sum(rows, 'cost')) / sum(rows, 'sales')",
      "format": "percent"
    }
  ]
}
```

## 4. Data pipeline: filter, sort, group

Every component goes through the same data pipeline: `filters` → `computed` → `groupBy`/`aggregates`
→ `sort` → `page`. The keys stay the same even when the component type changes.

```json live
{
  "type": "table",
  "data": [
    { "region": "Ege", "month": "Ocak", "sales": 5000 },
    { "region": "Ege", "month": "Şubat", "sales": 7000 },
    { "region": "Marmara", "month": "Ocak", "sales": 9000 },
    { "region": "Marmara", "month": "Şubat", "sales": 11000 },
    { "region": "Akdeniz", "month": "Ocak", "sales": 2000 }
  ],
  "filters": { "field": "sales", "op": "gte", "value": 3000 },
  "groupBy": "region",
  "aggregates": [{ "field": "sales", "fn": "sum", "as": "sales" }],
  "sort": "-sales",
  "columns": [
    { "field": "region", "header": "Region" },
    { "field": "sales", "header": "Sales", "type": "number", "format": "currency" }
  ]
}
```

## 5. Report

`report` lays out components on a printable page; it is exported as PDF, Excel or HTML from the
toolbar.

```json live stack
{
  "type": "report",
  "title": "Monthly Sales Report",
  "subtitle": "March 2026",
  "company": { "name": "Example Inc." },
  "data": [
    { "month": "Ocak", "sales": 12000 },
    { "month": "Şubat", "sales": 18000 },
    { "month": "Mart", "sales": 25000 }
  ],
  "components": [
    {
      "type": "text",
      "text": "In this period, sales totaling {{ format(sum(rows, 'sales'), 'currency') }} were made over {{ count }} months."
    },
    {
      "type": "chart",
      "chart": "bar",
      "xField": "month",
      "yField": "sales",
      "height": 200,
      "sectionTitle": "Monthly sales"
    },
    {
      "type": "table",
      "sectionTitle": "Details",
      "columns": [
        { "field": "month", "header": "Month" },
        {
          "field": "sales",
          "header": "Sales",
          "type": "number",
          "format": "currency",
          "aggregate": "sum"
        }
      ]
    }
  ]
}
```

## 6. Remote data

Provide `datasource` instead of `data`; the REST, GraphQL and WebSocket adapters feed the same
pipeline. The example below uses the mock API in this repository (it comes with `deno task serve`).

```json live
{
  "type": "table",
  "title": "Sales from the mock API",
  "datasource": {
    "type": "rest",
    "url": "/api/sales",
    "params": { "pageSize": 20 },
    "mapping": { "items": "data.items", "total": "data.total" }
  },
  "columns": [
    { "field": "date", "header": "Date", "type": "date" },
    { "field": "customer", "header": "Customer" },
    { "field": "amount", "header": "Amount", "type": "number", "format": "currency" }
  ],
  "pagination": true,
  "pageSize": 5
}
```

## The JavaScript side

`render()` returns a **Handle**. Subscribe to events, change the data, export, destroy:

```js
import { render } from "./codlook-chart/src/index.js";

const handle = render("#app", spec, {
  theme: "dark",
  locale: "tr-TR",
  onError: (err) => console.error(err.code, err.message),
});

await handle.ready; // root component has been drawn
handle.on("rowClick", (e) => console.log(e.row));
handle.setFilters({ region: "Ege" }); // accessed with {{ filters.region }}
handle.setData(newRows); // replace the data, rerun the pipeline
handle.update({ title: "New title" }); // partially update the definition
const csv = await handle.export("csv"); // csv/xlsx/pdf/png/json depending on the component
handle.destroy();
```

Continue with [JSON Configuration](#/json-configuration) and [Core Engine](#/core-engine).
