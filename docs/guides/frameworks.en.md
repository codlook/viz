# Framework Integration

Codlook Chart is a pure ES module: `render(el, spec, options)` draws into a DOM element and returns a
`Handle`. It does not depend on any framework; the same three steps apply with React, Vue, Svelte,
Angular or plain JavaScript:

1. Call `render()` when the component enters the DOM (not on the server side: a DOM is required).
2. When the spec or data changes, use `handle.update(spec)` or `handle.setData(rows)`; there is no
   need to call `render()` again.
3. Call `handle.destroy()` when the component leaves the DOM (ECharts/Leaflet instances, observers
   and live data subscriptions are released).

`Handle` members: `ready` (a promise that resolves when the first render completes), `update(spec)`
(**patches** the spec: `{ ...old, ...new }`), `setData(rows)`, `on(event, fn)`, `export(format)`,
`destroy()`, `instance` (the component object). Details: [API Reference](api-reference.md).

## React

```jsx
import { useEffect, useRef } from "react";
import { render } from "codlook-chart"; // or "./codlook-chart/src/index.js"

export function Codlook Chart({ spec, options, onReady }) {
  const host = useRef(null);
  const handle = useRef(null);

  // First render and cleanup
  useEffect(() => {
    handle.current = render(host.current, spec, options);
    handle.current.ready.then(() => onReady?.(handle.current)).catch(console.error);
    return () => {
      handle.current?.destroy();
      handle.current = null;
    };
    // rebuilt from scratch when options change; spec changes are patched in the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);

  // Update without rebuilding when the spec changes
  useEffect(() => {
    handle.current?.update(spec).catch(console.error);
  }, [spec]);

  return <div ref={host} style={{ minHeight: 320 }} />;
}
```

Usage: `<Codlook Chart spec={{ type: "chart", chart: "line", data, xField: "ay", yField: "satis" }} />`.
Keep the `spec` object stable with `useMemo`; creating a new object on every render leads to
unnecessary `update` calls (harmless but wasted work). For events, bind `handle.on("select", fn)`
inside `onReady`; `destroy()` also removes the subscriptions.

React 18 Strict Mode runs the effect twice during development: the cleanup function above handles
this correctly (the first handle is destroyed and the second one remains).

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

Watching with `deep: true` is expensive on large `data` arrays; if the data flows separately, keep
`data` out of the spec and call `handle.setData(rows)`.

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

Because `$effect` reads the spec, it runs again when the spec changes (destroy + rebuild). For
frequently updated data, it is cheaper to separate the initial setup with `untrack` and call
`handle.update(spec)` in a separate `$effect`; the logic is the same as in the React example.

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

Angular's change detection does not touch Codlook Chart's DOM; with heavy data streams, making the
`render()` call inside `NgZone.runOutsideAngular` prevents unnecessary triggering.

## Plain JavaScript and Web Components

Without a framework, call it directly:

```js
import { render } from "./codlook-chart/src/index.js";
const handle = render("#app", spec);
await handle.ready;
```

If you want a reusable custom element:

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
  spec='{"type":"stat","label":"Total","data":[{"v":42}],"field":"v","fn":"sum"}'></look-chart>
```

Note: do not carry credentials in the `spec` attribute; authentication providers are passed as the
third argument of `render()` (see [Security](security.md)).

## Vite, webpack and other bundlers

- The library lazy-loads the engines and the `vendor/` libraries with `import()`. Bundlers split the
  dynamic imports under `src/` into separate chunks; this is normal.
- `vendor/` files are located with `new URL("../../vendor/", import.meta.url)`. If the bundler does
  not copy this directory, specify the path with `setVendorBase("/vendor/")` and publish the
  directory as a static asset (Vite: `public/vendor/`, source `node_modules/codlook-chart/vendor/`).
- The easy way: instead of copying the `vendor/` directory, serve `dist/codlook-chart/esm/index.js`
  directly as a static file; `dist/vendor/` comes alongside it and the relative path does not
  change.
- TypeScript: `import type { ChartSpec, PivotSpec, CodlookChartSpec } from "codlook-chart"` (see
  [Installation](installation.md)).

## Next.js, Nuxt, SvelteKit (SSR)

The component requires a DOM; `render()` is not called on the server. Load it on the client only:

```jsx
// Next.js (App Router)
"use client";
import dynamic from "next/dynamic";
const Codlook Chart = dynamic(() => import("./Codlook Chart"), { ssr: false });
```

`<ClientOnly>` in Nuxt and `await import("codlook-chart")` inside `onMount` in SvelteKit do the same
job. Server-side HTML/PDF generation is deliberately out of scope; report output is obtained in the
browser with `handle.export("pdf" | "xlsx" | "html" | "csv")`.

## Common mistakes

| Symptom                                       | Cause and fix                                                              |
| --------------------------------------------- | -------------------------------------------------------------------------- |
| The chart flickers on every state change      | `render()` is being called again; use `handle.update()`                    |
| Memory grows when switching pages             | `destroy()` is not being called                                            |
| `Failed to fetch dynamically imported module` | `vendor/` has not been published; use `setVendorBase` or `dist/`           |
| `document is not defined`                     | It ran during SSR; move it to the client                                   |
| The chart has a height of 0 pixels            | Give the host element a height (`min-height`) or use the `height` spec key |
