# Dashboard

The `dashboard` component positions components on a grid: editing with drag-and-drop and resizing, a
global filter bar, cross-filtering by clicking charts/maps, pages, widget templates, periodic
refresh, saving the layout to `localStorage` and responsive column reduction.

```json live stack
{
  "type": "dashboard",
  "title": "Sales dashboard",
  "columns": 12,
  "rowHeight": 44,
  "data": [
    { "ay": "Oca", "bolge": "Ege", "satis": 120, "tahsilat": 90 },
    { "ay": "Oca", "bolge": "Marmara", "satis": 200, "tahsilat": 150 },
    { "ay": "Şub", "bolge": "Ege", "satis": 135, "tahsilat": 110 },
    { "ay": "Şub", "bolge": "Marmara", "satis": 220, "tahsilat": 190 },
    { "ay": "Mar", "bolge": "Ege", "satis": 150, "tahsilat": 140 },
    { "ay": "Mar", "bolge": "Marmara", "satis": 260, "tahsilat": 210 }
  ],
  "filters": [
    { "field": "bolge", "label": "Region", "type": "select" },
    { "field": "satis", "label": "Min. sales", "type": "number", "op": "gte" }
  ],
  "widgets": [
    {
      "id": "k1",
      "x": 0,
      "y": 0,
      "w": 4,
      "h": 2,
      "component": {
        "type": "stat",
        "label": "Sales",
        "field": "satis",
        "fn": "sum",
        "format": "currency"
      }
    },
    {
      "id": "k2",
      "x": 4,
      "y": 0,
      "w": 4,
      "h": 2,
      "component": {
        "type": "stat",
        "label": "Collections",
        "field": "tahsilat",
        "fn": "sum",
        "format": "currency"
      }
    },
    {
      "id": "k3",
      "x": 8,
      "y": 0,
      "w": 4,
      "h": 2,
      "component": {
        "type": "stat",
        "label": "Collection rate",
        "expr": "sum(rows, 'tahsilat') / sum(rows, 'satis')",
        "format": "percent"
      }
    },
    {
      "id": "c1",
      "x": 0,
      "y": 2,
      "w": 7,
      "h": 5,
      "title": "Monthly",
      "component": {
        "type": "chart",
        "chart": "bar",
        "xField": "ay",
        "yFields": ["satis", "tahsilat"],
        "aggregate": "sum",
        "animation": false
      }
    },
    {
      "id": "c2",
      "x": 7,
      "y": 2,
      "w": 5,
      "h": 5,
      "title": "Region (click)",
      "component": {
        "type": "chart",
        "chart": "donut",
        "groupBy": "bolge",
        "aggregates": [{ "field": "satis", "fn": "sum", "as": "satis" }],
        "nameField": "bolge",
        "valueField": "satis",
        "animation": false
      }
    }
  ]
}
```

Press **Düzenle** (Edit) in the toolbar: drag the widgets, resize them from the corner, and
**Kaydet** (Save) stores the layout. Clicking a slice in the donut chart turns the region filter
on/off.

## Layout

| Key                           | Description                                                                                                                                                                                                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columns`, `rowHeight`, `gap` | Grid: number of columns (default 12), row height (px), gap                                                                                                                                                                                                  |
| `breakpoints`                 | Width → column mapping such as `{ "768": 4, "1024": 8 }`; on narrow screens the layout reflows in reading order                                                                                                                                             |
| `compact`                     | Gravity: gaps close upwards (default `true`)                                                                                                                                                                                                                |
| `editable`                    | Starts with edit mode on                                                                                                                                                                                                                                    |
| `widgets[]`                   | `id`, `x`, `y`, `w`, `h`, `minW`, `minH`, `maxW`, `maxH`, `static` (cannot be moved), `title`, `subtitle`, `card` (card frame), `menu`, `visible` (expression), `applyFilters` (`false` exempts it from global filters), `component` or `template` + `with` |
| `pages[]`                     | `{ id, title, widgets }`; `page` is the initial page; tabs are in the toolbar                                                                                                                                                                               |

## Global filters

The `filters` array builds the filter bar; each filter targets a field and applies to all components
by default.

| Key                                             | Description                                                    |
| ----------------------------------------------- | -------------------------------------------------------------- |
| `field`, `label`, `type`                        | `select`, `multiselect`, `text`, `number`, `date`, `daterange` |
| `options`, `optionsFrom`                        | Fixed options, or distinct values from the data (default)      |
| `default`, `placeholder`, `allowEmpty`, `width` | Appearance and initial state                                   |
| `op`                                            | Comparison operator (`eq`, `gte`, `contains`, `between`…)      |
| `presets`                                       | Date range shortcuts (this month, last month, year to date)    |
| `apply`                                         | `"change"` (immediately) or `"button"` (an Apply button)       |

Filters can also be set from outside with `handle.setFilters({ bolge: "Ege" })`; the `filters` event
is emitted on every change. `filterBar: { position: "none" }` hides the bar and leaves only
programmatic filtering.

## Cross-filtering

While `crossFilter` (default `true`) is enabled, clicking a chart slice/bar or a map feature adds a
dashboard filter for the clicked field; clicking the same value again removes it. It appears as a
chip in the filter bar. Use `applyFilters: false` to exempt a component.

## Templates

Define repeating widgets under `templates`: a template carries widget fields (`w`, `h`, `title`…)
and `component`; `{{ tpl.* }}` placeholders are filled from `with`, and fields given on the widget
override the template.

```json live
{
  "type": "dashboard",
  "columns": 6,
  "rowHeight": 40,
  "toolbar": false,
  "data": [{ "satis": 120, "tahsilat": 90 }, { "satis": 80, "tahsilat": 85 }],
  "templates": {
    "kpi": {
      "w": 3,
      "h": 2,
      "component": {
        "type": "stat",
        "field": "{{ tpl.field }}",
        "fn": "sum",
        "label": "{{ tpl.label }}",
        "format": "currency"
      }
    }
  },
  "widgets": [
    {
      "id": "a",
      "x": 0,
      "y": 0,
      "template": "kpi",
      "with": { "field": "satis", "label": "Sales" }
    },
    {
      "id": "b",
      "x": 3,
      "y": 0,
      "template": "kpi",
      "with": { "field": "tahsilat", "label": "Collections" }
    }
  ]
}
```

## Data sharing and refresh

- With `inheritData: true` (default), the dashboard's `data`/`datasource` flows down to the
  components; named sources in the `datasources` map are selected in components with
  `datasource: "ad"`, and the same request is shared.
- `refresh: 30000` re-fetches all sources every 30 seconds; WebSocket sources stream live.
- Toolbar: the `edit`, `refresh`, `save`, `reset`, `export` (JSON) and `fullscreen` buttons can be
  turned off individually.

## Persistence

`storage: { key: "satis-panosu", mode: "local" | "session" | "none" }` stores the user's layout;
**Sıfırla** (Reset) returns to the layout in the definition. Only positions/sizes are stored;
component definitions always come from the JSON.

## Events

| Event     | Payload                                                                             |
| --------- | ----------------------------------------------------------------------------------- |
| `layout`  | `{ id, page, layout: [{ id, x, y, w, h }], reason: "move" \| "resize" \| "reset" }` |
| `page`    | `{ page }`                                                                          |
| `filters` | Current filter values                                                               |
| `select`  | Cross-filter change                                                                 |
| `edit`    | Edit mode turned on/off                                                             |
| `refresh` | A refresh was triggered                                                             |

Dashboard is also the foundation of the [Designer](#/designer) canvas: the designer turns on edit
mode and writes the `layout` event into the document.

## Performance

Dashboards with 12/24/48 widgets (a mix of KPIs and charts, 10,000 shared rows) are ready in
160/305/588 ms; on a filter change, 24 widgets are recalculated in 353 ms
(`benchmarks/dashboard.html`). Details: [Performance](#/performance).

## Schema

```cc-schema dashboard
```
