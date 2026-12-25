import { assert, test } from "../harness.js";
import {
  aggregateByKey,
  buildMapModel,
  buildScale,
  categoryColors,
  computeBounds,
  geoBounds,
  geoKey,
  hexToRgb,
  joinChoropleth,
  layerSpecs,
  mixColors,
  ramp,
  resolveTiles,
  rgbToHex,
  summarize,
  toCoord,
  toLatLng,
  unionBounds,
} from "../../src/maps/model.js";
import { clearGeoCache, resolveGeo, toFeatureCollection } from "../../src/maps/geo.js";
import { gridMerge } from "../../src/maps/heat.js";
import { validate } from "../../src/core/schema.js";
import { schema as mapSchema } from "../../src/maps/schema.js";

const PALETTE = ["#2563eb", "#16a34a", "#f59e0b", "#dc2626"];
const geoUrl = new URL("../../src/maps/data/turkey-provinces.json", import.meta.url).href;
/** @type {Promise<import("../../src/maps/model.js").FeatureCollection>|null} */
let turkeyPromise = null;
const turkey = () => (turkeyPromise ??= fetch(geoUrl).then((r) => r.json()));

const rows = [
  { id: 1, city: "İstanbul", lat: 41.0082, lng: "28,9784", sales: 120, region: "Marmara" },
  { id: 2, city: "İzmir", lat: "38.4237", lng: 27.1428, sales: 80, region: "Ege" },
  { id: 3, city: "Ankara", lat: 39.9334, lng: 32.8597, sales: 60, region: "İç Anadolu" },
  { id: 4, city: "Bozuk", lat: null, lng: 30, sales: 10, region: "Ege" },
  { id: 5, city: "Aralık dışı", lat: 95, lng: 30, sales: 10, region: "Ege" },
];

test("toCoord/toLatLng parse numbers, decimal commas and reject bad ranges", () => {
  assert.equal(toCoord("41,01"), 41.01);
  assert.equal(toCoord(" 28.97 "), 28.97);
  assert.equal(toCoord("abc"), null);
  assert.equal(toCoord(null), null);
  assert.equal(toCoord({ toFixed: () => "12.5", toNumber: () => 12.5 }), 12.5);
  assert.deepEqual(toLatLng(rows[0], "lat", "lng"), [41.0082, 28.9784]);
  assert.equal(toLatLng(rows[3], "lat", "lng"), null);
  assert.equal(toLatLng(rows[4], "lat", "lng"), null);
});

test("bounds helpers", () => {
  assert.deepEqual(computeBounds([[41, 28], [38, 27], [39.9, 32.8]]), [[38, 27], [41, 32.8]]);
  assert.equal(computeBounds([]), null);
  assert.deepEqual(unionBounds([[[1, 1], [2, 2]], null, [[0, 5], [1, 6]]]), [[0, 1], [2, 6]]);
  const b = geoBounds({
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [[[27, 38], [28, 38], [28, 39], [27, 38]]] },
  });
  assert.deepEqual(b, [[38, 27], [39, 28]]);
});

test("colour helpers: hex, mix, ramp", () => {
  assert.deepEqual(hexToRgb("#fff"), [255, 255, 255]);
  assert.equal(rgbToHex([37, 99, 235]), "#2563eb");
  assert.equal(mixColors("#000000", "#ffffff", 0.5), "#808080");
  const r = ramp("#2563eb", 5);
  assert.equal(r.length, 5);
  assert.equal(r[4], "#2563eb");
  assert.notEqual(r[0], r[1]);
  assert.throws(() => hexToRgb("zzz"), /Invalid colour/);
});

test("buildScale: quantize, quantile, linear, explicit colours and nulls", () => {
  const values = [0, 10, 20, 30, 40, 50, 60, 70, 80, 100];
  const q = buildScale(values, { steps: 5 }, { colors: ["#eff6ff", "#2563eb"], locale: "tr-TR" });
  assert.equal(q.type, "quantize");
  assert.equal(q.steps.length, 5);
  assert.equal(q.min, 0);
  assert.equal(q.max, 100);
  assert.equal(q.colorFor(0), q.steps[0].color);
  assert.equal(q.colorFor(100), q.steps[4].color);
  assert.equal(q.colorFor(41), q.steps[2].color);
  assert.equal(q.colorFor(null), "#cbd5e1");
  assert.equal(q.steps[0].label, "0 – 20");
  const skewed = [1, 1, 1, 2, 2, 3, 50, 90, 100, 1000];
  const qt = buildScale(skewed, { type: "quantile", colors: ["#111111", "#222222", "#333333"] }, {
    colors: PALETTE,
  });
  assert.equal(qt.steps.length, 3);
  assert.equal(qt.colorFor(1), "#111111");
  assert.equal(qt.colorFor(1000), "#333333");
  assert.ok(qt.steps[0].to < 50, "first quantile cut sits in the dense part");
  const lin = buildScale(values, { type: "linear", colors: ["#000000", "#ffffff"] }, {
    colors: PALETTE,
  });
  assert.equal(lin.colorFor(0), "#000000");
  assert.equal(lin.colorFor(50), "#808080");
  assert.equal(lin.colorFor(100), "#ffffff");
  const fixed = buildScale([5], {
    min: 0,
    max: 10,
    steps: 2,
    colors: ["#aaaaaa", "#bbbbbb"],
    nullColor: "#000000",
  }, { colors: PALETTE });
  assert.equal(fixed.colorFor(undefined), "#000000");
  assert.equal(fixed.colorFor(2), "#aaaaaa");
  assert.equal(fixed.colorFor(8), "#bbbbbb");
});

test("geoKey folds Turkish letters, diacritics, case and punctuation", () => {
  assert.equal(geoKey("İzmir"), "izmir");
  assert.equal(geoKey("IZMIR"), "izmir");
  assert.equal(geoKey("ızmır"), "izmir");
  assert.equal(geoKey("Şanlıurfa"), "sanliurfa");
  assert.equal(geoKey("Afyonkarahisar "), "afyonkarahisar");
  assert.equal(geoKey("K.Maraş"), "kmaras");
  assert.equal(geoKey(35), "35");
  assert.equal(geoKey(null), "");
});

test("aggregateByKey: sum/avg/count/min/max with string numbers and Decimal-likes", () => {
  const data = [
    { il: "İzmir", t: "10" },
    { il: "izmir", t: 20 },
    { il: "Ankara", t: { toFixed: () => "5.5", toNumber: () => 5.5 } },
    { il: "Ankara", t: null },
    { il: "", t: 99 },
  ];
  assert.equal(aggregateByKey(data, "il", "t", "sum").get("izmir")?.value, 30);
  assert.equal(aggregateByKey(data, "il", "t", "avg").get("izmir")?.value, 15);
  assert.equal(aggregateByKey(data, "il", "t", "count").get("ankara")?.value, 1);
  assert.equal(aggregateByKey(data, "il", undefined, "count").get("ankara")?.value, 2);
  assert.equal(aggregateByKey(data, "il", "t", "min").get("izmir")?.value, 10);
  assert.equal(aggregateByKey(data, "il", "t", "max").get("izmir")?.value, 20);
  assert.equal(aggregateByKey(data, "il", "t").size, 2, "empty keys are skipped");
  assert.equal(aggregateByKey(data, "il", "t").get("izmir")?.raw, "İzmir");
  assert.throws(() => aggregateByKey(data, "il", "t", "median"), /Unknown choropleth aggregate/);
});

test("joinChoropleth joins rows to Türkiye provinces by name or plate code", async () => {
  const geo = await turkey();
  assert.equal(geo.features.length, 81);
  assert.deepEqual(geo.features[34].properties, { name: "İzmir", code: 35 });
  const sales = [
    { il: "IZMIR", tutar: 100 },
    { il: "İzmir", tutar: 50 },
    { il: "Ankara", tutar: 30 },
    { il: "Atlantis", tutar: 1 },
  ];
  const j = joinChoropleth(geo, sales, {
    type: "choropleth",
    keyField: "il",
    valueField: "tutar",
    scale: { steps: 3 },
  }, { colors: ["#eff6ff", "#2563eb"], locale: "tr-TR" });
  const izmir = j.regions.find((r) => r.name === "İzmir");
  assert.equal(izmir?.value, 150);
  assert.equal(izmir?.text, "150");
  assert.equal(izmir?.filterValue, "IZMIR");
  assert.equal(izmir?.rows.length, 2);
  assert.equal(j.regions.filter((r) => r.value !== null).length, 2);
  assert.deepEqual(j.unmatchedKeys, ["atlantis"]);
  assert.equal(j.regions.find((r) => r.name === "Adana")?.color, j.scale.nullColor);
  assert.equal(j.geo.features[34].properties.lc.color, j.scale.steps[2].color);
  const byCode = joinChoropleth(geo, [{ plaka: 35, n: 1 }, { plaka: "06", n: 2 }], {
    type: "choropleth",
    keyField: "plaka",
    valueField: "n",
    keyProperty: "code",
  }, { colors: ["#eff6ff", "#2563eb"] });
  assert.equal(byCode.regions.find((r) => r.name === "İzmir")?.value, 1);
  assert.equal(
    byCode.regions.find((r) => r.name === "Ankara")?.value,
    null,
    '"06" ≠ 6 (keys are literal digits)',
  );
  assert.throws(
    () =>
      joinChoropleth(geo, sales, { type: "choropleth", valueField: "tutar" }, { colors: PALETTE }),
    /keyField/,
  );
});

test("layerSpecs shorthand and buildMapModel layer kinds", () => {
  assert.equal(layerSpecs({ latField: "lat", lngField: "lng" })[0].type, "markers");
  assert.deepEqual(layerSpecs({}), []);
  const model = buildMapModel({
    layers: [
      {
        type: "markers",
        latField: "lat",
        lngField: "lng",
        labelField: "city",
        valueField: "sales",
        colorField: "region",
        sizeField: "sales",
      },
      { type: "heat", latField: "lat", lngField: "lng", valueField: "sales" },
      {
        type: "polylines",
        latField: "lat",
        lngField: "lng",
        groupField: "region",
        orderField: "id",
      },
      { type: "polygons", pathField: "ring", name: "Bölge" },
    ],
    tiles: "none",
    zoom: 7,
  }, [...rows, { id: 6, ring: [[40, 30], [40, 31], [41, 31]], region: "Ege" }, {
    id: 7,
    city: "Aydın",
    lat: 37.85,
    lng: 27.84,
    sales: 20,
    region: "Ege",
  }], { palette: PALETTE, primary: "#2563eb", locale: "tr-TR" });
  assert.equal(model.tiles, null);
  assert.equal(model.fit, true);
  assert.equal(model.zoom, 7);
  const [pts, heat, lines, polys] = model.layers;
  assert.equal(pts.kind, "points");
  assert.equal(pts.points?.length, 4);
  assert.equal(pts.points?.[0].color, PALETTE[0]);
  assert.equal(pts.points?.[1].color, PALETTE[1]);
  assert.equal(pts.points?.[0].radius, 24, "largest value gets maxRadius");
  assert.equal(pts.points?.[3].radius, 4, "smallest gets minRadius");
  assert.equal(pts.legend?.kind, "categories");
  assert.deepEqual(pts.legend?.items.map((i) => i.label), ["Marmara", "Ege", "İç Anadolu"]);
  assert.equal(heat.kind, "heat");
  assert.deepEqual(heat.heat?.[0], [41.0082, 28.9784, 120]);
  assert.equal(lines.kind, "paths");
  assert.equal(lines.paths?.length, 1, "only Ege has 2+ points");
  assert.equal(lines.paths?.[0].latlngs.length, 2);
  assert.equal(lines.paths?.[0].label, "Ege");
  assert.equal(polys.paths?.[0].closed, true);
  assert.equal(polys.paths?.[0].latlngs.length, 3);
  assert.equal(model.count, 4 + 4 + 1 + 1);
  assert.deepEqual(model.legend, pts.legend);
  assert.ok(model.bounds && model.bounds[0][0] < 38 && model.bounds[1][0] > 41);
  const s = summarize(model);
  assert.deepEqual(s.layers.map((l) => l.items), [4, 4, 1, 1]);
  assert.equal(
    validate(mapSchema, {
      type: "map",
      layers: [{ type: "markers", latField: "lat", lngField: "lng" }],
    }).length,
    0,
  );
  assert.ok(validate(mapSchema, { type: "map", layers: [{ type: "bogus" }] }).length > 0);
});

test("buildMapModel choropleth uses resolved geo and theme ramp; errors when geo missing", async () => {
  const geo = await turkey();
  const model = buildMapModel(
    {
      center: [39, 35],
      zoom: 6,
      layers: [{
        type: "choropleth",
        geo: "turkey-provinces",
        keyField: "city",
        valueField: "sales",
      }],
    },
    rows,
    { palette: PALETTE, primary: "#2563eb", locale: "tr-TR", geo: { 0: geo } },
  );
  assert.equal(model.fit, false);
  assert.deepEqual(model.center, [39, 35]);
  assert.equal(model.layers[0].kind, "choropleth");
  assert.equal(model.layers[0].regions?.filter((r) => r.value !== null).length, 3);
  assert.equal(model.legend?.kind, "steps");
  assert.equal(model.legend?.items.length, 5);
  assert.equal(model.tiles?.url, "https://tile.openstreetmap.org/{z}/{x}/{y}.png");
  assert.throws(
    () =>
      buildMapModel({ layers: [{ type: "choropleth", keyField: "city" }] }, rows, {
        palette: PALETTE,
        primary: "#000",
      }),
    /geo not resolved/,
  );
});

test("resolveTiles presets, custom and validation", () => {
  assert.equal(resolveTiles(undefined)?.url, "https://tile.openstreetmap.org/{z}/{x}/{y}.png");
  assert.equal(resolveTiles("osm-de")?.maxZoom, 18);
  assert.equal(resolveTiles(null), null);
  assert.equal(
    resolveTiles({ url: "https://x/{z}/{x}/{y}.png", attribution: "x" })?.attribution,
    "x",
  );
  assert.throws(() => resolveTiles("mapbox"), /Unknown tile preset/);
  assert.throws(() => resolveTiles({ url: "javascript:alert(1)" }), /http/);
});

test("geo: toFeatureCollection and resolveGeo with cache and injected fetch", async () => {
  assert.equal(
    toFeatureCollection({
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: [1, 2] },
    }).features.length,
    1,
  );
  assert.equal(
    toFeatureCollection({ type: "Point", coordinates: [1, 2] }).features[0].geometry.type,
    "Point",
  );
  assert.throws(() => toFeatureCollection({ type: "Nope" }), /unsupported GeoJSON/);
  clearGeoCache();
  let calls = 0;
  /** @type {any} */
  const fakeFetch = () => {
    calls++;
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ type: "FeatureCollection", features: [] }),
    });
  };
  const a = await resolveGeo("https://example.test/regions.json", { fetch: fakeFetch });
  const b = await resolveGeo("https://example.test/regions.json", { fetch: fakeFetch });
  assert.equal(a, b);
  assert.equal(calls, 1, "second call served from cache");
  await assert.rejects(() => resolveGeo("javascript:alert(1)"), /URL not allowed/);
  const builtin = await resolveGeo("turkey-provinces");
  assert.equal(builtin.features.length, 81);
  clearGeoCache();
});

test("heat gridMerge merges nearby points and drops off-screen ones", () => {
  const cells = gridMerge(
    [{ x: 10, y: 10, w: 1 }, { x: 12, y: 11, w: 3 }, { x: 150, y: 150, w: 1 }, {
      x: 300,
      y: 300,
      w: 1,
    }, {
      x: -500,
      y: 10,
      w: 1,
    }],
    10,
    200,
    200,
    25,
  );
  assert.equal(cells.length, 2);
  const merged = cells.find((c) => c.n === 2);
  assert.ok(merged);
  assert.equal(merged?.w, 4);
  assert.close(merged?.x ?? 0, 11.5, 1e-9);
});

test("categoryColors cycles palette in insertion order", () => {
  const m = categoryColors(["a", "b", "a", null, "c", "d", "e"], ["#1", "#2", "#3"]);
  assert.deepEqual([...m.entries()], [["a", "#1"], ["b", "#2"], ["", "#3"], ["c", "#1"], [
    "d",
    "#2",
  ], ["e", "#3"]]);
});
