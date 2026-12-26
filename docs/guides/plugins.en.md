# Plugins

Every extension point in Codlook Chart is a register function; the core components, data sources and
finance functions go through the same doors. A plugin can be a separate package: it imports
`codlook-chart`, calls the register functions and touches nothing else. Specs carry only names; code
never lives inside the JSON.

| Extension point     | Function                              | What is added                                           |
| ------------------- | ------------------------------------- | ------------------------------------------------------- |
| Component           | `registerComponent(type, definition)` | A new `type`: schema + `create(ctx, spec)`              |
| Lazy component      | `registerLazyComponent(type, loader)` | A component loaded with `import()` on first use         |
| Data source         | `registerDataSource(type, adapter)`   | A new source type with `fetch(request)` (+ `subscribe`) |
| Expression function | `registerFunction(name, fn)`          | A function usable in `{{ }}` templates and filters      |
| Aggregator          | `registerAggregator(name, fn)`        | A new `fn` for `aggregates`, `stat.fn`, pivot measures  |
| Theme               | `registerTheme(name, theme)`          | A theme selectable with `"theme": "ad"`                 |
| Migration           | `registerMigration(fromVersion, fn)`  | A spec version upgrade step                             |
| Cache               | `registerCacheClearer(fn)`            | Your own cache, to be cleared on `clearCaches()`        |

All functions are exported from the `codlook-chart` entry point (`src/index.js`).

## Custom component

A component extends the `Component` class. The data pipeline (filtering, sorting, grouping, totals)
runs in the base class; the subclass draws into `this.body` inside `renderContent(result)`. If you
return `exportModel()`, the component is also exported to PDF/Excel/HTML in reports.

```js
import { Component, el, registerComponent } from "./codlook-chart/src/index.js";

class ProgressComponent extends Component {
  static type = "progress";
  renderContent(result) {
    const field = String(this.spec.field);
    const max = Number(this.spec.max ?? 100);
    const value = result.rows.reduce((acc, r) => acc + Number(r[field] ?? 0), 0);
    const pct = Math.max(0, Math.min(100, (value / max) * 100));
    this.body?.append(
      el("div", {
        class: "cc-progress",
        attrs: { role: "progressbar", "aria-valuenow": String(pct) },
        children: [
          el("div", { class: "cc-progress-bar", style: { width: `${pct}%` } }),
          el("span", { text: `${pct.toFixed(0)} %` }),
        ],
      }),
    );
  }
  exportModel() {
    return { kind: "text", text: this.body?.textContent ?? "" };
  }
}

registerComponent("progress", {
  schema: {
    type: "object",
    required: ["field"],
    properties: { type: { const: "progress" }, field: { type: "string" }, max: { type: "number" } },
  },
  create: (ctx, spec) => new ProgressComponent(ctx, spec),
  description: "A progress bar showing the total as a ratio of the target.",
});
```

The schema is validated after the base schema; unknown keys appear as JSON in the Designer's
property panel. The component accesses its context through `this.ctx.scope` (filters, parameters),
`this.ctx.locale`, `this.ctx.theme` and `this.ctx.events`; to emit an event, use
`this.ctx.events.emit("ad", yük)`.

## Custom data source

```js
import { registerDataSource } from "./codlook-chart/src/index.js";

registerDataSource("indexeddb", {
  schema: { type: "object", required: ["store"], properties: { store: { type: "string" } } },
  async fetch({ spec, scope, signal }) {
    const rows = await readStore(String(spec.store), { signal }); // your own code
    return { rows, total: rows.length };
  },
  // Optional: for live sources
  subscribe({ spec }, onData, onError) {
    const stop = watchStore(String(spec.store), (rows) => onData({ rows }), onError);
    return stop;
  },
});
```

`fetch` returns `{ rows, total?, cursor?, hasMore? }`; `scope` contains `filters` and `params`, and
`signal` is provided for cancellation. Credentials are carried not in the spec but in the
`render(..., { auth })` options; the adapter reaches them through `ctx.options`.

## Expression function and aggregator

```js
import { registerAggregator, registerFunction } from "./codlook-chart/src/index.js";

registerFunction("kdvli", (tutar, oran = 20) => (Number(tutar) * (100 + Number(oran))) / 100);
registerAggregator("medyan", (values) => {
  const nums = values.map(Number).filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
});
```

Now `"text": "{{ kdvli(tutar, 10) }}"`, `"aggregates": [{ "field": "tutar", "fn": "medyan" }]` and
`"fn": "medyan"` inside pivot `values` all work. The expression engine is sandboxed: functions see
only their arguments; `this`, `globalThis` and the prototype chain are not accessible.

## Theme and migration

```js
import { lightTheme, registerMigration, registerTheme } from "./codlook-chart/src/index.js";

registerTheme("kurumsal", { ...lightTheme, colors: { ...lightTheme.colors, primary: "#0e7490" } });
registerMigration(1, (spec) => ({ ...spec, version: 2 })); // spec version 1 → 2 (for future versions)
```

## Rules

- Plugin code imports the entry point, not the internal modules under `src/`; internal paths may
  change between versions.
- The plugin loads any third-party library itself (`import()`) and does not touch Codlook Chart's
  `vendor/` directory.
- The security model is preserved: if you generate HTML, clean it with `sanitizeHtml`; if you use a
  URL, check its scheme with `assertRequestUrl`.
- Test it: `tests/core/plugins.test.js` runs the same examples as on this page.
