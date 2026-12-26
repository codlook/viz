# Framework Entegrasyonu

Codlook Chart saf ES modülüdür: `render(el, spec, options)` bir DOM elemanına çizer ve bir `Handle`
döndürür. Hiçbir framework'e bağımlı değildir; React, Vue, Svelte, Angular veya düz JavaScript ile
aynı üç adım geçerlidir:

1. Bileşen DOM'a girdiğinde `render()` çağrılır (sunucu tarafında değil: DOM gerekir).
2. Spec veya veri değiştiğinde `handle.update(spec)` ya da `handle.setData(rows)` kullanılır;
   yeniden `render()` çağırmak gerekmez.
3. Bileşen DOM'dan çıkarken `handle.destroy()` çağrılır (ECharts/Leaflet örnekleri, gözlemciler ve
   canlı veri abonelikleri serbest bırakılır).

`Handle` üyeleri: `ready` (ilk çizim tamamlandığında çözülen promise), `update(spec)` (spec'i
**yamalar**: `{ ...eski, ...yeni }`), `setData(rows)`, `on(event, fn)`, `export(format)`,
`destroy()`, `instance` (bileşen nesnesi). Ayrıntılar: [API Referansı](api-reference.md).

## React

```jsx
import { useEffect, useRef } from "react";
import { render } from "codlook-chart"; // veya "./codlook-chart/src/index.js"

export function Codlook Chart({ spec, options, onReady }) {
  const host = useRef(null);
  const handle = useRef(null);

  // İlk çizim ve temizlik
  useEffect(() => {
    handle.current = render(host.current, spec, options);
    handle.current.ready.then(() => onReady?.(handle.current)).catch(console.error);
    return () => {
      handle.current?.destroy();
      handle.current = null;
    };
    // options değişince baştan kurulur; spec değişimi aşağıdaki efektte yamalanır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);

  // Spec değişince yeniden kurmadan güncelle
  useEffect(() => {
    handle.current?.update(spec).catch(console.error);
  }, [spec]);

  return <div ref={host} style={{ minHeight: 320 }} />;
}
```

Kullanım:
`<Codlook Chart spec={{ type: "chart", chart: "line", data, xField: "ay", yField: "satis" }} />`. `spec`
nesnesini `useMemo` ile sabitleyin; her render'da yeni nesne üretmek gereksiz `update` çağrısına yol
açar (zararsız ama boşa iş). Olaylar için `onReady` içinde `handle.on("select", fn)` bağlayın;
`destroy()` abonelikleri de kaldırır.

React 18 Strict Mode geliştirme sırasında efekti iki kez çalıştırır: yukarıdaki temizlik fonksiyonu
bunu doğru şekilde karşılar (ilk handle yok edilir, ikincisi kalır).

## Vue 3

```vue
<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { render } from "codlook-chart";

const props = defineProps({ spec: { type: Object, required: true }, options: Object });
const host = ref(null);
let handle = null;

onMounted(() => {
  handle = render(host.value, props.spec, props.options);
});
watch(() => props.spec, (spec) => handle?.update(spec), { deep: true });
onBeforeUnmount(() => {
  handle?.destroy();
  handle = null;
});
</script>

<template>
  <div ref="host" class="codlook-chart-host"></div>
</template>
```

`deep: true` izleme büyük `data` dizilerinde pahalıdır; veri ayrı akıyorsa `data`'yı spec dışında
tutup `handle.setData(rows)` çağırın.

## Svelte 5

```svelte
<script>
  import { render } from "codlook-chart";
  let { spec, options } = $props();
  let host;

  $effect(() => {
    const handle = render(host, spec, options);
    return () => handle.destroy();
  });
</script>

<div bind:this={host}></div>
```

`$effect` spec'i okuduğu için spec değişince yeniden çalışır (yok et + yeniden kur). Sık güncellenen
veride `untrack` ile ilk kurulumu ayırıp ayrı bir `$effect` içinde `handle.update(spec)` çağırmak
daha ucuzdur; mantık React örneğiyle aynıdır.

## Angular

```ts
import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  ViewChild,
} from "@angular/core";
import { render } from "codlook-chart";
import type { Handle } from "codlook-chart";

@Component({
  selector: "app-codlook-chart",
  standalone: true,
  template: `<div #host class="codlook-chart-host"></div>`,
})
export class CodlookChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true })
  spec!: Record<string, unknown>;
  @ViewChild("host", { static: true })
  host!: ElementRef<HTMLDivElement>;
  private handle: Handle | null = null;

  ngAfterViewInit() {
    this.handle = render(this.host.nativeElement, this.spec);
  }
  ngOnChanges() {
    this.handle?.update(this.spec);
  }
  ngOnDestroy() {
    this.handle?.destroy();
  }
}
```

Angular'ın değişiklik algılaması Codlook Chart'ın DOM'una dokunmaz; ağır veri akışlarında `render()`
çağrısını `NgZone.runOutsideAngular` içinde yapmak gereksiz tetiklenmeleri önler.

## Düz JavaScript ve Web Components

Framework yoksa doğrudan çağırın:

```js
import { render } from "./codlook-chart/src/index.js";
const handle = render("#app", spec);
await handle.ready;
```

Yeniden kullanılabilir bir özel eleman istiyorsanız:

```js
import { render } from "./codlook-chart/src/index.js";

class CodlookChartElement extends HTMLElement {
  static observedAttributes = ["spec"];
  #handle = null;
  connectedCallback() {
    this.#mount();
  }
  attributeChangedCallback() {
    if (this.isConnected) this.#handle ? this.#handle.update(this.#spec()) : this.#mount();
  }
  disconnectedCallback() {
    this.#handle?.destroy();
    this.#handle = null;
  }
  #spec() {
    return JSON.parse(this.getAttribute("spec") ?? "{}");
  }
  #mount() {
    this.#handle = render(this, this.#spec());
  }
}
customElements.define("look-chart", CodlookChartElement);
```

```html
<look-chart
  spec='{"type":"stat","label":"Toplam","data":[{"v":42}],"field":"v","fn":"sum"}'></look-chart>
```

Not: `spec` özniteliğinde kimlik bilgisi taşımayın; kimlik doğrulama sağlayıcıları `render()`'ın
üçüncü argümanıyla verilir (bkz. [Güvenlik](security.md)).

## Vite, webpack ve diğer bundler'lar

- Kütüphane `import()` ile motorları ve `vendor/` kütüphanelerini tembel yükler. Bundler'lar `src/`
  içindeki dinamik içe aktarımları ayrı parçalara böler; bu normaldir.
- `vendor/` dosyaları `new URL("../../vendor/", import.meta.url)` ile bulunur. Bundler bu dizini
  kopyalamazsa `setVendorBase("/vendor/")` ile yolu söyleyin ve dizini statik varlık olarak
  yayınlayın (Vite: `public/vendor/`, kaynak `node_modules/codlook-chart/vendor/`).
- Kolay yol: `vendor/` dizinini kopyalamak yerine `dist/codlook-chart/esm/index.js`'i doğrudan statik
  dosya olarak sunun; `dist/vendor/` yanında gelir ve göreli yol değişmez.
- TypeScript: `import type { ChartSpec, PivotSpec, CodlookChartSpec } from "codlook-chart"` (bkz.
  [Kurulum](installation.md)).

## Next.js, Nuxt, SvelteKit (SSR)

Bileşen DOM ister; sunucuda `render()` çağrılmaz. Yalnızca istemcide yükleyin:

```jsx
// Next.js (App Router)
"use client";
import dynamic from "next/dynamic";
const Codlook Chart = dynamic(() => import("./Codlook Chart"), { ssr: false });
```

Nuxt'ta `<ClientOnly>`, SvelteKit'te `onMount` içinde `await import("codlook-chart")` aynı işi görür.
Sunucu tarafı HTML/PDF üretimi bilinçli olarak kapsam dışıdır; rapor çıktıları tarayıcıda
`handle.export("pdf" | "xlsx" | "html" | "csv")` ile alınır.

## Sık yapılan hatalar

| Belirti                                       | Sebep ve çözüm                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| Her state değişiminde grafik titriyor         | `render()` yeniden çağrılıyor; `handle.update()` kullanın                            |
| Sayfa değişince bellek büyüyor                | `destroy()` çağrılmıyor                                                              |
| `Failed to fetch dynamically imported module` | `vendor/` yayınlanmamış; `setVendorBase` veya `dist/` kullanın                       |
| `document is not defined`                     | SSR'da çalıştı; istemciye alın                                                       |
| Grafik 0 piksel yükseklikte                   | Konak elemana yükseklik verin (`min-height`) ya da `height` spec anahtarını kullanın |
