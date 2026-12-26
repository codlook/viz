# Map Engine

The `map` component is a lazy-loaded map engine built on Leaflet (BSD-2-Clause). It supports marker,
cluster, heat, circle, line, polygon, GeoJSON and choropleth layers; Turkish province boundaries are
built in. Rows go through the same data pipeline; clicks can drive dashboard filters.

## Quick start

For single-layer maps, the top-level `latField`/`lngField` shortcut is enough:

```json live
{
  "type": "map",
  "title": "Branches",
  "height": 320,
  "data": [
    { "sube": "İstanbul", "lat": 41.01, "lng": 28.98, "ciro": 42000 },
    { "sube": "Ankara", "lat": 39.93, "lng": 32.86, "ciro": 25000 },
    { "sube": "İzmir", "lat": 38.42, "lng": 27.14, "ciro": 18000 },
    { "sube": "Antalya", "lat": 36.9, "lng": 30.7, "ciro": 12000 }
  ],
  "latField": "lat",
  "lngField": "lng",
  "labelField": "sube",
  "valueField": "ciro",
  "format": "currency"
}
```

Coordinates can be numbers or text; a decimal comma (`"41,01"`) is parsed too.

## Layers

Multiple layers are stacked with the `layers` array; each layer can provide its own `data`, and with
`name` it appears in the layer control and the legend.

| Layer        | Required fields                                | Notable options                                                                                                              |
| ------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `markers`    | `latField`, `lngField`                         | `labelField`, `valueField`, `colorField` (category color), `sizeField` + `minRadius`/`maxRadius`, `icon`, `popup`, `tooltip` |
| `cluster`    | `latField`, `lngField`                         | Grouping with Leaflet.markercluster; chunked loading                                                                         |
| `heat`       | `latField`, `lngField`                         | `valueField` (weight), `radius`, `blur`, `maxIntensity`, `gradient`                                                          |
| `circles`    | `latField`, `lngField`                         | `radius` (meters), `fillColor`, `fillOpacity`                                                                                |
| `polylines`  | `pathField` or `groupField` + `orderField`     | `color`, `weight`, `dashArray`                                                                                               |
| `polygons`   | `pathField`                                    | `fillColor`, `fillOpacity`                                                                                                   |
| `geojson`    | `geo`                                          | `style`, `highlight`, `popup`                                                                                                |
| `choropleth` | `geo`, `keyProperty`, `keyField`, `valueField` | `aggregate`, `scale` (`quantize`/`quantile`/`linear`, `colors`, `steps`), `format`, `nameProperty`                           |

### Choropleth: map of Turkey's provinces

`geo: "turkey-provinces"` loads the built-in boundaries of all 81 provinces. Province names in the
rows are matched ignoring Turkish character and upper/lower case differences ("ISTANBUL",
"İstanbul", "istanbul" are the same province).

```json live
{
  "type": "map",
  "title": "Sales by province",
  "height": 380,
  "data": [
    { "il": "İstanbul", "tutar": 420 },
    { "il": "Ankara", "tutar": 210 },
    { "il": "İzmir", "tutar": 180 },
    { "il": "Bursa", "tutar": 90 },
    { "il": "Antalya", "tutar": 120 },
    { "il": "Konya", "tutar": 60 },
    { "il": "Gaziantep", "tutar": 75 },
    { "il": "Trabzon", "tutar": 30 }
  ],
  "layers": [
    {
      "type": "choropleth",
      "name": "Sales",
      "geo": "turkey-provinces",
      "keyProperty": "name",
      "keyField": "il",
      "valueField": "tutar",
      "aggregate": "sum",
      "scale": { "type": "quantize", "steps": 5 },
      "format": "currency",
      "tooltip": "{{ name }}: {{ format(value, 'currency') }}"
    }
  ],
  "legend": true,
  "clickFilter": "il"
}
```

For your own GeoJSON, `geo` can be a URL or an inline FeatureCollection; `keyProperty` selects the
property to match.

### Heat map and clusters

```json live
{
  "type": "map",
  "height": 320,
  "center": [39.0, 35.0],
  "zoom": 5,
  "data": [
    { "lat": 41.0, "lng": 29.0, "w": 9 },
    { "lat": 41.1, "lng": 28.9, "w": 4 },
    { "lat": 40.9, "lng": 29.1, "w": 6 },
    { "lat": 39.9, "lng": 32.8, "w": 7 },
    { "lat": 38.4, "lng": 27.1, "w": 5 },
    { "lat": 36.9, "lng": 30.7, "w": 3 }
  ],
  "layers": [
    {
      "type": "heat",
      "name": "Density",
      "latField": "lat",
      "lngField": "lng",
      "valueField": "w",
      "radius": 35
    },
    {
      "type": "cluster",
      "name": "Points",
      "latField": "lat",
      "lngField": "lng",
      "visible": false
    }
  ]
}
```

## View and controls

| Key                                    | Description                                                           |
| -------------------------------------- | --------------------------------------------------------------------- |
| `center`, `zoom`, `minZoom`, `maxZoom` | Initial view; without `center`, `fit: true` fits it to the layer data |
| `fit`, `padding`                       | Fit to data and edge margin                                           |
| `tiles`                                | Tile URL template and `attribution`; default is OpenStreetMap         |
| `legend`                               | `true`/`false` or `{ show, position, title }`                         |
| `controls`                             | `{ zoom, layers, scale, fullscreen }`                                 |
| `roam`                                 | Allow panning/zooming                                                 |
| `provider`                             | `leaflet` (default) or `echarts` (for choropleth; requires no tiles)  |

## Interaction and events

- `click`: `{ layer, row, key, latlng }`.
- `select`: when `clickFilter` is given, the clicked property changes the context filter (e.g.
  `il`); in a dashboard, the other components are filtered accordingly. Clicking again removes it.
- `popup` and `tooltip` templates see the row fields and, in choropleth, `name` and `value`.

## Export

`handle.export("png")` draws the map to a canvas; `"geojson"` returns the visible layers as a
FeatureCollection, and `"model"`/`"json"` returns the resolved layer model.

## Performance

Leaflet is about 430 KB (uncompressed) and is loaded only for the first map. Markers are drawn with
canvas `circleMarker`: 10,000 points 55 ms; the heat layer on its own canvas, 50,000 points 69 ms;
the 81-province choropleth with a 10,000-row join, 17 ms (details: [Performance](#/performance)).

## Schema

```cv-schema map
```
