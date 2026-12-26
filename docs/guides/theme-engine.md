# Theme Engine

Tema bir JSON nesnesidir; `--cv-*` CSS değişkenlerine çevrilip kök öğeye uygulanır. Bileşen stilleri
yalnızca bu değişkenlere bakar, bu yüzden bir tema değişikliği grafik paletinden tablo zebrasına
kadar her şeyi aynı anda günceller. Bu portalın kendisi de aynı değişkenlerle renklenir; sağ üstteki
düğmeyle deneyin.

## Yerleşik temalar

`light` ve `dark`. Spec'te `theme`, `render` seçeneğinde `theme` ya da `handle.update({ theme })`
ile seçilir.

```json live
{
  "type": "row",
  "theme": "dark",
  "data": [{ "a": 1200 }, { "a": 800 }],
  "components": [
    { "type": "stat", "label": "Koyu temada KPI", "field": "a", "fn": "sum", "format": "currency" },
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

## Tema nesnesi

```json fragment
{
  "name": "kurumsal",
  "mode": "light",
  "colors": {
    "primary": "#0f766e",
    "background": "#ffffff",
    "surface": "#fafafa",
    "text": "#171717",
    "muted": "#737373",
    "border": "#e5e5e5",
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
    "textColor": "#171717",
    "axisColor": "#a3a3a3",
    "splitLineColor": "#e5e5e5"
  },
  "table": {
    "headerBackground": "#f1f5f9",
    "stripe": "#f8fafc",
    "hover": "#eff6ff",
    "selected": "#dbeafe"
  },
  "report": { "pageBackground": "#ffffff", "headerBorder": "#171717" }
}
```

Her anahtar `--cv-<grup>-<anahtar>` değişkenine dönüşür: `colors.primary` → `--cv-color-primary`,
`typography.fontFamily` → `--cv-font-font-family`, `chart.palette[0]` → `--cv-chart-palette-0`.

## Kısmi tema ve miras

`extends` ile yerleşik ya da kayıtlı bir temadan türetin; yalnızca değişen anahtarları yazın:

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

## Kayıt ve API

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
const spec = resolveTheme("kurumsal"); // birleştirilmiş tam tema
applyTheme(document.documentElement, "kurumsal"); // sayfanın tamamını temalandır
themeToCssVars(spec); // { "--cv-color-primary": "#0f766e", ... }
```

`applyTheme` hedef öğeye `data-cv-theme` ve `data-cv-mode` özniteliklerini de yazar; kendi
CSS'inizde `[data-cv-mode="dark"]` ile dallanabilirsiniz.

## Bileşenlerde tema

- Grafikler paleti, eksen ve ızgara renklerini `chart.*`'tan alır; `colors` anahtarı bileşen bazında
  geçersiz kılar.
- Tablolar `table.*` ile başlık, zebra, üzerine gelme ve seçim renklerini alır.
- Raporlar `report.pageBackground` ve `report.headerBorder` kullanır; PDF'e de yansır.
- `stat` işaret renkleri için `positive`/`negative`/`muted`.
- Dashboard ve Designer yüzeyleri `surface`/`border`/`radius`.

## Sistem temasına uyum

```js
const mq = matchMedia("(prefers-color-scheme: dark)");
const apply = () => handle.update({ theme: mq.matches ? "dark" : "light" });
mq.addEventListener("change", apply);
apply();
```

## Tema editörü

[Designer](#/designer)'ın özellik panelinde **Görünüm** grubu tema renklerini, yazı tipini, köşe
yarıçapını ve grafik paletini düzenler; sonuç belgenin `theme` anahtarına `extends` ile yazılır.
