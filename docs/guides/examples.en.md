# Examples

Working example pages and benchmarks for every engine ship with the repository (`examples/`,
`benchmarks/`). The cards below are drawn with the `row` + `html` components; the links open in a
new tab. Further down this page you will find the component gallery and combined scenarios.

## Example pages

```cc-gallery
[
  { "title": "Core: KPI row and computed fields", "description": "stat, text, html, row, column; filter and expression templates.", "href": "../../examples/index.html", "tags": ["core"] },
  { "title": "Chart Engine", "description": "17 chart types, financial presets, thresholds, drill-down, export.", "href": "../../examples/charts.html", "tags": ["chart"] },
  { "title": "DataGrid", "description": "Virtual scrolling over 100,000 rows, grouping, editing, selection, detail rows.", "href": "../../examples/datagrid.html", "tags": ["table"] },
  { "title": "Financial Engine", "description": "Invoice, VAT/withholding, exchange difference, aging and due date calculations.", "href": "../../examples/finance.html", "tags": ["finance"] },
  { "title": "Report Engine", "description": "Account statement, aging, VAT report; PDF/Excel/HTML output.", "href": "../../examples/reports.html", "tags": ["report"] },
  { "title": "Map Engine", "description": "Marker, cluster, heat, route and Turkey province choropleth.", "href": "../../examples/maps.html", "tags": ["map"] },
  { "title": "DataSource", "description": "REST (pagination, authentication, retry, CSV), GraphQL, WebSocket, polling.", "href": "../../examples/datasource.html", "tags": ["rest", "graphql", "websocket"] },
  { "title": "Dashboard", "description": "KPI templates, global filters, cross-filtering, pages, live data, dark theme.", "href": "../../examples/dashboard.html", "tags": ["dashboard"] },
  { "title": "Designer", "description": "Drag-and-drop report and dashboard design, JSON import/export.", "href": "../../examples/designer.html", "tags": ["designer"] }
]
```

## Benchmark pages

```cc-gallery
[
  { "title": "Charts", "href": "../../benchmarks/charts.html", "description": "First render per type, large series mode." },
  { "title": "DataGrid", "href": "../../benchmarks/datagrid.html", "description": "Render, sorting, filtering, search, grouping, heap." },
  { "title": "Finance", "href": "../../benchmarks/finance.html", "description": "Number vs Decimal, pipeline, invoice, aging." },
  { "title": "Reports", "href": "../../benchmarks/reports.html", "description": "Model, HTML, PDF, Excel generation." },
  { "title": "Maps", "href": "../../benchmarks/maps.html", "description": "Markers, cluster, heat, choropleth." },
  { "title": "Dashboard", "href": "../../benchmarks/dashboard.html", "description": "Render by widget count, filtering, layout, REST." },
  { "title": "Designer", "href": "../../benchmarks/designer.html", "description": "Model, history, form generation, canvas." },
  { "title": "Docs", "href": "../../benchmarks/docs.html", "description": "Markdown parsing, search index, page transition." }
]
```

## Component gallery

Every registered component type, with its description and a small live example:

```cc-components
```

## Finance dashboard

The "Example 1" scenario from the spec: total sales, collections, payments, open account,
debit-credit balance, monthly income and expenses, a sales chart and recent transactions.

```json live stack
{
  "type": "dashboard",
  "title": "Finance board",
  "columns": 12,
  "rowHeight": 44,
  "toolbar": { "edit": false, "export": false },
  "data": [
    {
      "ay": "Oca",
      "tur": "satis",
      "cari": "Acme",
      "tutar": 42000,
      "tahsilat": 30000,
      "odeme": 12000
    },
    {
      "ay": "Şub",
      "tur": "satis",
      "cari": "Beta",
      "tutar": 38000,
      "tahsilat": 35000,
      "odeme": 15000
    },
    {
      "ay": "Mar",
      "tur": "satis",
      "cari": "Gama",
      "tutar": 51000,
      "tahsilat": 40000,
      "odeme": 18000
    },
    {
      "ay": "Nis",
      "tur": "satis",
      "cari": "Acme",
      "tutar": 47000,
      "tahsilat": 45000,
      "odeme": 20000
    }
  ],
  "templates": {
    "kpi": {
      "w": 3,
      "h": 2,
      "component": {
        "type": "stat",
        "label": "{{ tpl.label }}",
        "expr": "{{ tpl.expr }}",
        "format": "currency",
        "colorBySign": true
      }
    }
  },
  "widgets": [
    {
      "id": "s",
      "x": 0,
      "y": 0,
      "template": "kpi",
      "with": { "label": "Total sales", "expr": "sum(rows, 'tutar')" }
    },
    {
      "id": "t",
      "x": 3,
      "y": 0,
      "template": "kpi",
      "with": { "label": "Total collections", "expr": "sum(rows, 'tahsilat')" }
    },
    {
      "id": "o",
      "x": 6,
      "y": 0,
      "template": "kpi",
      "with": { "label": "Total payments", "expr": "sum(rows, 'odeme')" }
    },
    {
      "id": "a",
      "x": 9,
      "y": 0,
      "template": "kpi",
      "with": { "label": "Open account", "expr": "sum(rows, 'tutar') - sum(rows, 'tahsilat')" }
    },
    {
      "id": "c1",
      "x": 0,
      "y": 2,
      "w": 7,
      "h": 5,
      "title": "Monthly income and expenses",
      "component": {
        "type": "chart",
        "preset": "income-expense",
        "xField": "ay",
        "fields": { "income": "tahsilat", "expense": "odeme" },
        "format": "currency",
        "animation": false
      }
    },
    {
      "id": "c2",
      "x": 7,
      "y": 2,
      "w": 5,
      "h": 5,
      "title": "Sales",
      "component": {
        "type": "chart",
        "chart": "area",
        "xField": "ay",
        "yField": "tutar",
        "format": "currency",
        "animation": false
      }
    },
    {
      "id": "t1",
      "x": 0,
      "y": 7,
      "w": 12,
      "h": 5,
      "title": "Recent transactions",
      "component": {
        "type": "table",
        "sort": "-tutar",
        "columns": [
          { "field": "ay", "header": "Month" },
          { "field": "cari", "header": "Account" },
          { "field": "tutar", "header": "Sales", "type": "number", "format": "currency" },
          { "field": "tahsilat", "header": "Collections", "type": "number", "format": "currency" },
          {
            "field": "bakiye",
            "header": "Balance",
            "type": "number",
            "format": "currency",
            "expr": "tutar - tahsilat",
            "colorBySign": true
          }
        ],
        "compact": true,
        "pagination": false
      }
    }
  ]
}
```

## Account statement (report)

```json live stack
{
  "type": "report",
  "title": "Account Statement",
  "subtitle": "Acme Ltd. · 2026 Q1",
  "company": { "name": "Example Inc." },
  "page": { "size": "A4", "orientation": "landscape" },
  "footer": { "right": "Page {{ page }} / {{ pages }}" },
  "data": [
    {
      "tarih": "2026-01-05",
      "belge": "FT-2026-15",
      "aciklama": "Satış faturası",
      "borc": 12500,
      "alacak": 0
    },
    { "tarih": "2026-01-20", "belge": "HV-118", "aciklama": "Havale", "borc": 0, "alacak": 5000 },
    {
      "tarih": "2026-02-10",
      "belge": "FT-2026-41",
      "aciklama": "Satış faturası",
      "borc": 8400,
      "alacak": 0
    },
    {
      "tarih": "2026-03-02",
      "belge": "ÇK-77",
      "aciklama": "Çek tahsilatı",
      "borc": 0,
      "alacak": 10000
    }
  ],
  "components": [
    {
      "type": "row",
      "components": [
        { "type": "stat", "label": "Debit", "field": "borc", "fn": "sum", "format": "currency" },
        { "type": "stat", "label": "Credit", "field": "alacak", "fn": "sum", "format": "currency" },
        {
          "type": "stat",
          "label": "Balance",
          "expr": "sum(rows, 'borc') - sum(rows, 'alacak')",
          "format": "currency",
          "colorBySign": true
        }
      ]
    },
    {
      "type": "table",
      "sectionTitle": "Transactions",
      "columns": [
        { "field": "tarih", "header": "Date", "type": "date" },
        { "field": "belge", "header": "Document" },
        { "field": "aciklama", "header": "Description" },
        {
          "field": "borc",
          "header": "Debit",
          "type": "number",
          "format": "currency",
          "aggregate": "sum",
          "blankZero": true
        },
        {
          "field": "alacak",
          "header": "Credit",
          "type": "number",
          "format": "currency",
          "aggregate": "sum",
          "blankZero": true
        }
      ]
    }
  ]
}
```

## Stock heatmap

```json live
{
  "type": "chart",
  "chart": "heatmap",
  "title": "Stock turnover rate by warehouse × product group",
  "data": [
    { "depo": "İstanbul", "grup": "Elektronik", "devir": 8.2 },
    { "depo": "İstanbul", "grup": "Gıda", "devir": 14.1 },
    { "depo": "İstanbul", "grup": "Tekstil", "devir": 4.3 },
    { "depo": "Ankara", "grup": "Elektronik", "devir": 5.1 },
    { "depo": "Ankara", "grup": "Gıda", "devir": 11.7 },
    { "depo": "Ankara", "grup": "Tekstil", "devir": 3.2 },
    { "depo": "İzmir", "grup": "Elektronik", "devir": 6.4 },
    { "depo": "İzmir", "grup": "Gıda", "devir": 9.9 },
    { "depo": "İzmir", "grup": "Tekstil", "devir": 2.8 }
  ],
  "xField": "grup",
  "yField": "depo",
  "valueField": "devir",
  "labels": true,
  "height": 260,
  "animation": false
}
```

For more, open the ready-made examples in the [Playground](#/playground).
