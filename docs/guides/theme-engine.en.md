# Theme Engine

A theme is a JSON object; it is turned into `--cc-*` CSS variables and applied to the root element.
Component styles look only at these variables, so a theme change updates everything at once, from
the chart palette to table zebra striping. This portal itself is colored with the same variables;
try it with the button at the top right.

## Built-in themes

`light` and `dark`. Select one with `theme` in the spec, with `theme` in the `render` options, or
with `handle.update({ theme })`.

```json live
{
  "type": "row",
  "theme": "dark",
  "data": [{ "a": 1200 }, { "a": 800 }],
  "components": [
    {
      "type": "stat",
      "label": "KPI in dark theme",
      "field": "a",
      "fn": "sum",
      "format": "currency"
    },
    {
      "type": "chart",
      "chart": "bar",
      "data": [{ "x": "A", "y": 3 }, { "x": "B", "y": 5 }],
      "xField": "x",
      "yField": "y",
      "height": 160,
      "animation": false
    }
  ]
}
```

## Theme object

```json fragment
{
  "name": "kurumsal",
  "mode": "light",
  "colors": {
    "primary": "#0f766e",
    "background": "#ffffff",
    "surface": "#f8fafc",
    "text": "#0f172a",
    "muted": "#64748b",
    "border": "#e2e8f0",
    "positive": "#15803d",
    "negative": "#b91c1c",
    "warning": "#b45309",
    "accent": "#7c3aed"
  },
  "typography": {
    "fontFamily": "Inter, system-ui, sans-serif",
    "monoFamily": "ui-monospace, monospace",
    "fontSize": "14px",
    "headingWeight": 600,
    "lineHeight": 1.5
  },
  "spacing": { "unit": "4px", "cell": "8px 12px", "card": "16px" },
  "radius": { "sm": "4px", "md": "8px", "lg": "12px" },
  "shadows": { "sm": "0 1px 2px rgba(15,23,42,.08)", "md": "0 4px 12px rgba(15,23,42,.10)" },
  "chart": {
    "palette": ["#0f766e", "#f59e0b", "#2563eb"],
    "background": "transparent",
    "textColor": "#0f172a",
    "axisColor": "#94a3b8",
    "splitLineColor": "#e2e8f0"
  },
  "table": {
    "headerBackground": "#f1f5f9",
    "stripe": "#f8fafc",
    "hover": "#eff6ff",
    "selected": "#dbeafe"
  },
  "report": { "pageBackground": "#ffffff", "headerBorder": "#0f172a" }
}
```

Every key becomes a `--cc-<group>-<key>` variable: `colors.primary` → `--cc-color-primary`,
`typography.fontFamily` → `--cc-font-font-family`, `chart.palette[0]` → `--cc-chart-palette-0`.

## Partial themes and inheritance

Derive from a built-in or registered theme with `extends`; write only the keys that change:

```json live
{
  "type": "chart",
  "chart": "donut",
  "theme": {
    "extends": "light",
    "colors": { "primary": "#0f766e" },
    "chart": { "palette": ["#0f766e", "#14b8a6", "#99f6e4", "#f59e0b"] }
  },
  "data": [
    { "k": "A", "v": 40 },
    { "k": "B", "v": 30 },
    { "k": "C", "v": 20 },
    { "k": "D", "v": 10 }
  ],
  "nameField": "k",
  "valueField": "v",
  "height": 220,
  "animation": false
}
```

## Registration and API

```js
import {
  applyTheme,
  listThemes,
  registerTheme,
  resolveTheme,
  themeToCssVars,
} from "./src/index.js";

registerTheme("kurumsal", { extends: "light", colors: { primary: "#0f766e" } });
listThemes(); // ["light", "dark", "kurumsal"]
const spec = resolveTheme("kurumsal"); // the fully merged theme
applyTheme(document.documentElement, "kurumsal"); // themes the whole page
themeToCssVars(spec); // { "--cc-color-primary": "#0f766e", ... }
```

`applyTheme` also writes the `data-cc-theme` and `data-cc-mode` attributes to the target element;
you can branch in your own CSS with `[data-cc-mode="dark"]`.

## Themes in components

- Charts take their palette and axis and grid colors from `chart.*`; the `colors` key overrides them
  per component.
- Tables take header, zebra, hover and selection colors from `table.*`.
- Reports use `report.pageBackground` and `report.headerBorder`; these carry over to PDF too.
- `positive`/`negative`/`muted` are used for the `stat` indicator colors.
- Dashboard and Designer surfaces use `surface`/`border`/`radius`.

## Following the system theme

```js
const mq = matchMedia("(prefers-color-scheme: dark)");
const apply = () => handle.update({ theme: mq.matches ? "dark" : "light" });
mq.addEventListener("change", apply);
apply();
```

## Theme editor

In the [Designer](#/designer) properties panel, the **Görünüm** (Appearance) group edits theme
colors, font, corner radius and chart palette; the result is written to the document's `theme` key
with `extends`.
