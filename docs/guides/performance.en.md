# Performance

Every number on this page is a real measurement: it is produced with `runBenchmark()` on the
`benchmarks/*.html` pages and written to the phase reports (`reports/PHASE-*.md`). There are no
estimated values. Measurement environment: Chromium, visible tab, median of 3 runs; row counts and
scenarios are stated in the tables.

## Strategy

- **Lazy loading:** engines and vendor libraries are downloaded only on first use; a page without
  charts never loads ECharts.
- **Single data pipeline:** filter/compute/group are pure functions, measured and optimized
  independently of the components.
- **Virtual scrolling:** the table writes only the visible rows to the DOM.
- **Canvas:** on maps, markers are `circleMarker` and the heat layer has its own canvas; in charts,
  large series use the ECharts "large" mode.
- **Shared data:** in dashboards and reports, named sources share a single request; identical
  requests are deduplicated and there is a TTL cache.
- **Cached leaves:** the Designer canvas redraws only the nodes that changed.

## Measurements

The latest run of all pages is collected in one place: `reports/BENCHMARKS.md` (runner:
`benchmarks/index.html`, raw data in `benchmarks/results/`). The tables below are taken from the
same measurements.

### Data pipeline (`benchmarks/pipeline.html`)

Pure functions, no DOM; median of 3 runs.

| Scenario (1M rows)        | ms   | Scenario (100k rows)      | ms    |
| ------------------------- | ---- | ------------------------- | ----- |
| compute (2 fields)        | 662  | compute (2 fields)        | 58.7  |
| filter (field, gte)       | 70   | filter (field, gte)       | 10.8  |
| filter (expression)       | 152  | filter (expression)       | 26.3  |
| search (all fields)       | 626  | search (all fields)       | 74.9  |
| sort (number)             | 961  | sort (number)             | 67.5  |
| sort (text tr, 2 columns) | 1127 | sort (text tr, 2 columns) | 116.1 |
| group 2 levels            | 550  | group 2 levels            | 38.5  |
| aggregate                 | 62   | aggregate                 | 6.6   |
| runPipeline (all)         | 1982 | runPipeline (all)         | 129.5 |

Before the PHASE 11 optimization, a 1M-row `runPipeline` took 3810 ms and 163 MB (now 1982 ms, 89
MB). With Decimal aggregators (finance loaded), a 1M-row aggregate takes 1127 ms and a 2-level group
2780 ms.

### DataGrid (`benchmarks/datagrid.html`)

|   Rows | First render |   Sort | Column filter | Search | Scroll window | 2-level grouping |
| -----: | -----------: | -----: | ------------: | -----: | ------------: | ---------------: |
|  1,000 |         5 ms |  21 ms |         11 ms |  38 ms |             – |                – |
|  5,000 |        12 ms |  72 ms |         49 ms | 169 ms |             – |                – |
| 10,000 |        19 ms | 154 ms |        117 ms | 343 ms |        117 ms |           343 ms |

### Chart Engine (`benchmarks/charts.html`)

Loading ECharts is a one-time cost; each of the 17 types reaches its first paint in under 100 ms
with 1,000 points, and a line chart with 50,000 points stays under 400 ms with `largeThreshold`
(Chromium). The detailed table is in `reports/PHASE-02.md`.

### Map Engine (`benchmarks/maps.html`)

| Scenario                             |          Points | First paint | Redraw |
| ------------------------------------ | --------------: | ----------: | -----: |
| markers (canvas)                     |           1,000 |       14 ms |  21 ms |
| markers (canvas)                     |          10,000 |       55 ms |  16 ms |
| cluster (chunked loading)            |          10,000 |      163 ms |  14 ms |
| heat (own canvas)                    |          10,000 |       36 ms |  35 ms |
| heat                                 |          50,000 |       69 ms |  35 ms |
| choropleth TR 81 provinces (Leaflet) | 10,000-row join |       17 ms |  14 ms |
| choropleth TR 81 provinces (ECharts) | 10,000-row join |       24 ms |  38 ms |

### Financial Engine (`benchmarks/finance.html`)

|   Rows | Number sum | Decimal sum | Pipeline Number | Pipeline Decimal |
| -----: | ---------: | ----------: | --------------: | ---------------: |
| 10,000 |      19 ms |      154 ms |          117 ms |           343 ms |

`Decimal` should be used only for money fields; `Number` is sufficient for counts and measurements.

### Dashboard and data sources (`benchmarks/dashboard.html`)

| Scenario                                                   | Size                      |                 Time |
| ---------------------------------------------------------- | ------------------------- | -------------------: |
| Dashboard render → ready (KPI + chart, 10,000 shared rows) | 12 components             |               160 ms |
|                                                            | 24 components             |               305 ms |
|                                                            | 48 components             |               588 ms |
| Filter change → recompute + redraw of all components       | 24 components × 10k rows  |               353 ms |
| Pipeline cost of 3 injected expression filters             | 10,000 rows               |               7.6 ms |
| Layout: `moveWidget` + `compact`                           | 200 components × 50 moves | 840 ms (≈17 ms/move) |
| REST `mode: all` (fake fetch, 100 pages × 100 rows)        | 10,000 rows               |                18 ms |
| Fake API `/api/sales` 5 pages × 500 rows                   | 2,400 rows                |               247 ms |

### Designer (`benchmarks/designer.html`)

| Scenario                                              | Size                  |         Time |
| ----------------------------------------------------- | --------------------- | -----------: |
| Sequential `insertNode`                               | 500 nodes             |       3.7 ms |
| `moveNode` + `patchNode`                              | 200 ops on 500 nodes  |      11.1 ms |
| History push / undo / redo                            | 300 steps × 500 nodes |       4.6 ms |
| `formForNode` (chart + table schema)                  | 200 calls             |       9.5 ms |
| Designer render → all leaves ready (1,000-row sample) | 12 / 36 components    | 208 / 417 ms |
| Property change → canvas refresh (cached leaves)      | 36 components         |        75 ms |
| Apply JSON (validation + dashboard canvas)            | 60 widgets            |       245 ms |

### Documentation portal (`benchmarks/docs.html`)

| Scenario                               | Size                                              | Time                    |
| -------------------------------------- | ------------------------------------------------- | ----------------------- |
| Markdown parsing (all pages)           | 30 pages, 190 KB                                  | 18.4 ms                 |
| Markdown → DOM (excluding live blocks) | 30 pages                                          | 19.2 ms                 |
| Building the search index              | 30 pages                                          | 42.3 ms                 |
| Search query                           | 267 sections × 50 queries                         | 43.1 ms                 |
| Page navigation → content ready        | json-configuration / chart-engine / api-reference | 73.7 / 189.4 / 105.2 ms |

## Source size

`deno task size` prints raw and gzip sizes; CI enforces an upper limit of 200 KB (raw) on the core
source. At the end of PHASE 11: 821 KB raw / 244 KB gzip in total; core 159 / 53 KB, largest engine
designer 168 / 44 KB. Vendor libraries are not included and are loaded only when used.

## Tips

1. For large tables, set `height` (virtual scrolling) and use server-side pagination instead of
   `pagination`.
2. In charts, `animation: false` speeds up the first paint; it is already off in reports.
3. In a dashboard, define a named source with `datasources` for components that use the same source.
4. With periodic refresh, keep the `cache` TTL below the `refresh` interval.
5. On maps, use `cluster` or `heat` for 5,000+ points, and `aggregate` for choropleths.
6. Do not optimize without measuring: run the `benchmarks/` pages with your own data.
