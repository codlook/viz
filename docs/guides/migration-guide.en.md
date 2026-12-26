# Migration Guide

Codlook Chart JSON definitions are versioned (the `version` field; the current version is **1**). When a
new spec version is released, old definitions keep working: `render()` and `prepareSpec()` apply the
registered migrations in order. This page explains the migration mechanism, the changes between the
development phases before 0.1.0, and tips for moving over from other tools.

## Spec versions

| Version | Status  | Note                                            |
| ------- | ------- | ----------------------------------------------- |
| 1       | Current | Base schema, data pipeline keys, all components |

If `version` is omitted, the current version is assumed. An unsupported (future) version raises an
`UNSUPPORTED_VERSION` error.

## Migration API

```js
import { CURRENT_SPEC_VERSION, migrate, registerMigration } from "./src/index.js";

// If the library renamed, say, `chartType` to `chart` in the next version:
registerMigration(1, (spec) => {
  const next = { ...spec };
  if ("chartType" in next) {
    next.chart = next.chartType;
    delete next.chartType;
  }
  return next;
});

migrate({ version: 1, type: "chart", chartType: "bar" });
// → { version: 2, type: "chart", chart: "bar" }
```

Migrations are pure functions, run as a chain (`1 → 2 → 3`) and apply only to the root definition;
nested components (`components`, `widgets`) go through the same migration on their own
`render`/`mountChild` path. Your application can also register its own migrations, for example to
convert an old internal format to Codlook Chart.

## Development phases before 0.1.0

No breaking changes were made between phases; the items below are additions:

- Phase 7: a top-level `latField`/`lngField` shortcut on the `map` component (for a single layer
  without writing `layers`).
- Phase 8: the `datasources` map and named sources; dashboard `templates`/`with`;
  `Handle.update({ theme })` reapplies the theme.
- Phase 9: `parseCsv` moved to Core (`src/core/data/csv.js`); `src/datasource/http.js` re-exports
  the same function, so the old import path keeps working.

## Moving from other tools

### If you use ECharts options directly

The `chart` component generates options from the field mapping; put any custom settings you want to
add to the generated option under the `echarts` key (it is deep-merged). To see your current option,
use `handle.export("option")`.

### From your own table component

Convert your column definitions to the `columns[]` form: `field`, `header`, `type`, `format`,
`width`, `align`, `aggregate`. If you use server-side pagination, set `pagination.mode: "server"`
and `mapping.total` on the data source; no other change is needed on the table side.

### From template-based reports

Text blocks become `text` (templated), tables become `table`, charts become `chart`; the
header/footer move under `header`/`footer` and the page settings under `page`. The `templates.*`
helpers provide common accounting reports ready-made.

## Checklist

1. Validate all definitions with `validate(BASE_SCHEMA, spec)` and the component schema; catch typos
   by comparing key names against the schema's `properties` list.
2. Remove credentials from the JSON and move them to the `render` options.
3. Check the `handle.export()` formats; for the old `xlsx` table output, wrap the table in a
   `report`.
4. Write your tests following the `tests/harness.js` pattern and add them to `deno task ci`.
