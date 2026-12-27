# Frameworks, bundlers and backends

Codlook VIZ is a pure ES module: `render(el, spec, options)` draws into a DOM element and returns a
`Handle`. In every framework the same three steps apply:

1. Call `render()` when the element is in the DOM (never during SSR).
2. On spec or data change call `handle.update(patch)` (patches `{ ...old, ...new }`) or
   `handle.setData(rows)`; do not call `render()` again.
3. Call `handle.destroy()` when the element leaves the DOM (releases ECharts / Leaflet instances,
   observers, live subscriptions, open requests).

## Install

| How                                          | Notes                                                                                              |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Copy `src/` + `vendor/`                      | No tooling; serve statically. `vendor/` must sit next to `src/`                                    |
| `git clone https://github.com/codlook/viz`   | Full repository; `deno task serve` starts a dev server on port 4173 with a mock API                |
| `dist/codlook-viz/esm/index.js`              | Minified code-split ESM from `deno task build` or a release archive; `dist/vendor/` alongside      |
| `dist/codlook-viz/bundle/codlook-viz.min.js` | Single-file ESM                                                                                    |
| npm `codlook-viz`                            | Prepared; works once the first release is published to npm. `import { render } from "codlook-viz"` |

If `vendor/` cannot live next to `src/`: `setVendorBase("/vendor/")` (Vite: copy
`node_modules/codlook-viz/vendor/` to `public/vendor/`). TypeScript types ship in `dist/types/`;
spec types are generated from the schemas:
`import type { ChartSpec, TableSpec, PivotSpec,
CodlookVizSpec } from "codlook-viz"`. Strict CSP: no
`unsafe-eval` needed; give `<style>` tags a nonce with `setStyleNonce(nonce)`.

## React

```jsx
import { useEffect, useRef } from "react";
import { render } from "codlook-viz";

export function CodlookViz({ spec, options, onReady }) {
  const host = useRef(null);
  const handle = useRef(null);
  useEffect(() => {
    handle.current = render(host.current, spec, options);
    handle.current.ready.then(() => onReady?.(handle.current)).catch(console.error);
    return () => {
      handle.current?.destroy();
      handle.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);
  useEffect(() => {
    handle.current?.update(spec).catch(console.error);
  }, [spec]);
  return <div ref={host} style={{ minHeight: 320 }} />;
}
```

Keep `spec` stable with `useMemo`; bind events inside `onReady` (`handle.on("select", fn)`). React
18 Strict Mode's double effect is handled by the cleanup. Next.js: `"use client"` and
`dynamic(() => import("./CodlookViz"), { ssr: false })`.

## Vue 3

```vue
<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { render } from "codlook-viz";
const props = defineProps({ spec: { type: Object, required: true }, options: Object });
const host = ref(null);
let handle = null;
onMounted(() => { handle = render(host.value, props.spec, props.options); });
watch(() => props.spec, (spec) => handle?.update(spec), { deep: true });
onBeforeUnmount(() => { handle?.destroy(); handle = null; });
</script>
<template><div ref="host" class="codlook-viz-host"></div></template>
```

For large data keep `data` out of the spec and call `handle.setData(rows)`. Nuxt: wrap in
`<ClientOnly>`.

## Svelte 5

```svelte
<script>
  import { render } from "codlook-viz";
  let { spec, options } = $props();
  let host;
  $effect(() => { const handle = render(host, spec, options); return () => handle.destroy(); });
</script>
<div bind:this={host}></div>
```

SvelteKit: `await import("codlook-viz")` inside `onMount`.

## Angular

```ts
@Component({
  selector: "app-codlook-viz",
  standalone: true,
  template: `<div #host class="codlook-viz-host"></div>`,
})
export class CodlookVizComponent implements AfterViewInit, OnChanges, OnDestroy {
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

With heavy data streams call `render()` inside `NgZone.runOutsideAngular`.

## Web Component

```js
class CodlookVizElement extends HTMLElement {
  static observedAttributes = ["spec"];
  #handle = null;
  connectedCallback() {
    this.#handle = render(this, JSON.parse(this.getAttribute("spec") ?? "{}"));
  }
  attributeChangedCallback() {
    if (this.isConnected) this.#handle?.update(JSON.parse(this.getAttribute("spec") ?? "{}"));
  }
  disconnectedCallback() {
    this.#handle?.destroy();
    this.#handle = null;
  }
}
customElements.define("codlook-viz", CodlookVizElement);
```

Never put credentials in the `spec` attribute; pass `auth` providers through `render` options.

## Server stacks (.NET, Java, PHP, Python, Node, Go…)

The server only needs to serve JSON rows (and optionally the spec JSON itself). The browser renders
and exports. Patterns:

- Store report specs as JSON in the database or as files; validate user-submitted specs on the
  server with the same schemas (`validate(BASE_SCHEMA, spec)` runs under Deno/Node without a DOM).
- Expose paged endpoints (`page`, `pageSize`, `sort`, `q`) and use `pagination.mode: "server"`.
- Do authorization and row-level security on the server; the library sends requests from the browser
  with the configured `auth` provider (bearer / API key / basic / cookies).
- For native shells (Flutter, .NET MAUI, Electron, Capacitor) embed a page in a WebView and pass
  specs through `postMessage` or a local HTTP endpoint.
- Server-side PDF generation is out of scope by design; generate in the browser with
  `handle.export("pdf")` or run the page in headless Chromium if a batch job needs files.

## Common mistakes

| Symptom                                       | Cause and fix                                                 |
| --------------------------------------------- | ------------------------------------------------------------- |
| Chart flickers on every state change          | `render()` called again; use `handle.update()`                |
| Memory grows when switching pages             | `destroy()` not called                                        |
| `Failed to fetch dynamically imported module` | `vendor/` not published; `setVendorBase()` or serve `dist/`   |
| `document is not defined`                     | Ran during SSR; move to the client                            |
| Chart has 0 px height                         | Give the host `min-height` or the spec a `height`             |
| Blank chart in a hidden tab                   | Draws when visible; or call `handle.instance.resize?.()`      |
| "Failed to fetch" / CORS                      | API must send `Access-Control-Allow-Origin`; proxy during dev |
