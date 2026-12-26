# Designer

The `designer` component is a visual editor that lets non-technical users design reports and
dashboards. Its output is JSON that is passed straight to `render()`; there is no extra runtime. It
includes a component library, a drag-and-drop canvas, a schema-based property panel,
filter/sort/column builders, data source selection, a theme editor, preview, a JSON editor and
import/export.

## Live example

```json live stack
{
  "type": "designer",
  "height": 640,
  "data": [
    { "bolge": "Ege", "kanal": "Web", "tarih": "2026-01-10", "tutar": 1200, "adet": 3 },
    { "bolge": "Marmara", "kanal": "Bayi", "tarih": "2026-01-18", "tutar": 2600, "adet": 5 },
    { "bolge": "Ege", "kanal": "Mağaza", "tarih": "2026-02-02", "tutar": 900, "adet": 2 },
    { "bolge": "Akdeniz", "kanal": "Web", "tarih": "2026-02-20", "tutar": 1500, "adet": 4 }
  ],
  "document": {
    "type": "report",
    "title": "Sales summary",
    "components": [
      { "type": "text", "text": "This report was prepared from {{ count }} records." },
      {
        "type": "row",
        "components": [
          {
            "type": "stat",
            "label": "Total",
            "field": "tutar",
            "fn": "sum",
            "format": "currency"
          },
          {
            "type": "chart",
            "chart": "bar",
            "xField": "bolge",
            "yField": "tutar",
            "height": 180,
            "animation": false
          }
        ]
      },
      {
        "type": "table",
        "columns": [
          { "field": "bolge" },
          { "field": "tutar", "type": "number", "format": "currency" }
        ]
      }
    ]
  }
}
```

Drag a component from the palette on the left onto the canvas, or click it; edit its properties on
the right; switch to the **Preview** and **JSON** tabs at the top.

## Interface

| Area                    | Contents                                                                                                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toolbar                 | **New ▾** (templates: blank report, summary report, blank dashboard, KPI board), **Import** (JSON file), **Export ▾** (download JSON, download without data, copy to clipboard), Undo / Redo, Design / Preview / JSON, theme selection, Reset |
| Left panel – Components | Content (heading, text, HTML), Data (KPI, table), Charts (column, horizontal bar, line, area, pie, donut, scatter, gauge, funnel, heatmap), Layout (row, column), Map                                                                         |
| Left panel – Structure  | Document tree; click to select                                                                                                                                                                                                                |
| Left panel – Data       | Paste sample data (JSON/CSV) or load it from a file; add a named data source (REST/GraphQL/static), test it, delete it                                                                                                                        |
| Canvas                  | For report/component documents, a block tree on paper; each leaf is drawn with a real `render()`. For banded reports, the band editor (below). For dashboard documents, the dashboard's own edit mode                                         |
| Properties              | Grouped form generated from the selected node's schema: General, Data, Appearance, Behavior, Layout, Advanced                                                                                                                                 |
| Status bar              | Schema validity and selection path (`$.components.1`)                                                                                                                                                                                         |

## Band editor

The **Bands** button in the toolbar adds a starter band layout to the report (title, column headers,
detail, page number, total) or removes the existing one; the **New ▾ › Banded list** template builds
the same layout with a group. The canvas draws the paper band by band with a mm ruler:

- The **Add item** bar (Label, Field, Line, Box, Image, Component, Barcode) adds an item to the
  selected band; double-clicking a band area places a label at that point; a chart/KPI/table dragged
  from the library onto a band becomes a `component` item.
- Items are dragged (also into another band), resized from the bottom-right corner and snap to a 1
  mm grid; arrow keys move 1 mm (5 mm with Shift), `Delete` removes, `Esc` selects the band.
- The bottom edge of a band changes its height; missing bands are added with buttons such as "+ Page
  header"; **+ Group** opens a group header/footer for the first dimension field, ✕ in the band
  label removes it.
- The property panel shows fields by item kind: text/field/expression/format, position (mm), font,
  alignment, colors, border, `when` condition; for bands height, background, page break, keep
  together, repeat; for groups field, sort, date unit.
- The **Preview** tab shows the real pagination (`cv-rb-page`); exports use the same layout.

## Property panel

The form is generated from the component's JSON schema, so when you register a new component the
Designer recognizes it automatically. Controls: text, number, checkbox, select, **field picker**
(fields inferred from the sample data; numeric fields are marked as measures), multi-field
selection, expression, format (datalist), color, tag list, JSON, **list editor** (columns, series,
thresholds, layers), **filter builder** (field / operator / value rows, 19 operators), **sort
builder**, **data source picker**, theme fields.

## Document types

| `document.type`             | Canvas                                              | Children                                                                                                                   |
| --------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `report`                    | Paper + block tree; band editor when `bands` exists | `components[]`; `sectionTitle`, `pageBreak` in the property panel; `bands` paths (`$.bands.detail.items.0`) are selectable |
| `dashboard`                 | Dashboard edit mode                                 | `widgets[]` (pages via `pages[]`); a component dropped from the palette is wrapped in a widget (`id`, `x`, `y`, `w`, `h`)  |
| other (e.g. `row`, `chart`) | Single component                                    | `components[]`, if any                                                                                                     |

## Keyboard

`Ctrl+Z` / `Ctrl+Y` undo/redo, `Delete` deletes the selection, `Ctrl+D` duplicates, `Esc` clears the
selection, `Ctrl+Enter` applies in the JSON editor. The ↑ ↓ ⧉ ✕ buttons in the block header move,
duplicate and delete. On band items the arrow keys move 1 mm (Shift: 5 mm).

## JSON editor and validation

The **JSON** tab shows the document as editable text; **Apply** validates it against the base schema
and the component schemas, rejecting an invalid document and showing the error line. The document is
validated on every change; the status bar says "Valid spec" or shows the first error.

## Spec

| Key             | Description                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `document`      | Initial document (any component definition)                                                        |
| `kind`          | `report`, `dashboard`, `component` (default: from the document)                                    |
| `mode`          | `design`, `preview`, `json`                                                                        |
| `height`        | px or `"100%"`                                                                                     |
| `data`          | Sample data; written into the exported JSON, skipped with the "without data" option                |
| `storage`       | `{ key, mode }` draft saving (`localStorage`/`sessionStorage`); **Reset** returns to the beginning |
| `library`       | Restrict the palette with `{ include, exclude }`                                                   |
| `panels`        | Hide the `{ palette, outline, data, properties }` panels                                           |
| `sampleLimit`   | Row limit for inferring fields from a remote source (500)                                          |
| `renderOptions` | `render` options passed to the leaves on the canvas                                                |

## API and events

```js
const d = render("#designer", { type: "designer", document }, { theme: "light" });
const inst = d.instance;
inst.getDocument(); // current document (ready as JSON)
inst.setDocument(doc, { label: "Load" });
inst.select(["components", 1]);
inst.addComponent("chart-bar", [], 0); // library entry or spec
inst.undo();
inst.redo();
inst.setMode("preview");
inst.applyTemplate("kpi-dashboard");
inst.importJson(text);
inst.loadSample(rows);
await d.export("json", { includeData: false });

d.on("change", (e) => console.log(e.label, e.document));
d.on("select", (e) => console.log(e.path, e.node));
d.on("mode", (e) => console.log(e.mode));
```

The Designer's output contains no credentials: the data source form writes only the provider
**name**.

## Limitations

- Block dragging is pointer-based; keyboard reordering is done with the ↑/↓ buttons.
- Report page geometry (margins, page breaks) is visible only in Preview.
- Adding/removing dashboard pages is done from the JSON tab.
- `or`/`not` filter groups and some nested objects are edited as JSON fields.

## Schema

```cv-schema designer
```
