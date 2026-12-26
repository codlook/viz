import { assert, test } from "../harness.js";
import { render } from "../../src/index.js";

const rows = [
  { city: "İstanbul", lat: 41.0082, lng: 28.9784, sales: 120, region: "Marmara" },
  { city: "İzmir", lat: 38.4237, lng: 27.1428, sales: 80, region: "Ege" },
  { city: "Ankara", lat: 39.9334, lng: 32.8597, sales: 60, region: "İç Anadolu" },
  { city: "Aydın", lat: 37.856, lng: 27.8416, sales: 20, region: "Ege" },
];

/** @returns {HTMLElement} */
function host() {
  const el = document.createElement("div");
  el.style.width = "640px";
  document.body.append(el);
  return el;
}

test.browser("markers map renders with Leaflet, tooltips, legend and click events", async () => {
  const el = host();
  /** @type {any[]} */
  const clicks = [];
  const handle = render(el, {
    type: "map",
    title: "Şubeler",
    height: 300,
    tiles: "none",
    data: rows,
    controls: { export: true },
    layers: [{
      type: "markers",
      latField: "lat",
      lngField: "lng",
      labelField: "city",
      valueField: "sales",
      colorField: "region",
      popup: "<b>{{ city }}</b>: {{ sales }}",
    }],
  });
  handle.on("click", (e) => clicks.push(e));
  await handle.ready;
  assert.ok(el.querySelector(".leaflet-container"), "leaflet container");
  assert.ok(el.querySelector(".leaflet-overlay-pane canvas"), "canvas renderer for circle markers");
  const legend = [...el.querySelectorAll(".cv-map-legend-item span:last-child")].map((s) =>
    s.textContent
  );
  assert.deepEqual(legend, ["Marmara", "Ege", "İç Anadolu"]);
  assert.equal(
    el.querySelectorAll(".cv-map-toolbar button").length,
    2,
    "fullscreen + export buttons",
  );
  const inst = /** @type {any} */ (handle.instance);
  const group = inst.adapter.layerHandles.get("layer-0");
  const markers = group.getLayers();
  assert.equal(markers.length, 4);
  assert.equal(markers[0].getTooltip().getContent(), "İstanbul: 120");
  markers[1].fire("click", { originalEvent: {} });
  assert.equal(clicks.length, 1);
  assert.equal(clicks[0].kind, "point");
  assert.equal(clicks[0].row.city, "İzmir");
  markers[1].openPopup();
  assert.equal(el.querySelector(".leaflet-popup-content")?.innerHTML, "<b>İzmir</b>: 80");
  const model = JSON.parse(/** @type {string} */ (await handle.export("model")));
  assert.equal(model.count, 4);
  assert.equal(model.layers[0].kind, "points");
  const png = /** @type {Blob} */ (await handle.export("png"));
  assert.equal(png.type, "image/png");
  assert.ok(png.size > 500, `png size ${png.size}`);
  const em = await inst.exportModel();
  assert.equal(em.kind, "image");
  assert.ok(em.dataUrl.startsWith("data:image/png;base64,"));
  handle.destroy();
  assert.equal(el.querySelector(".leaflet-container"), null, "map removed on destroy");
  el.remove();
});

test.browser("cluster, heat, circles, polyline and geojson layers render with a layers control", async () => {
  const el = host();
  const many = Array.from(
    { length: 500 },
    (_, i) => ({ lat: 36 + (i % 50) * 0.1, lng: 26 + Math.floor(i / 50) * 0.5, w: 1 + (i % 5) }),
  );
  const handle = render(el, {
    type: "map",
    height: 320,
    tiles: "none",
    data: many,
    layers: [
      { type: "cluster", name: "Noktalar", latField: "lat", lngField: "lng" },
      {
        type: "heat",
        name: "Yoğunluk",
        latField: "lat",
        lngField: "lng",
        valueField: "w",
        radius: 20,
      },
      {
        type: "circles",
        name: "Daireler",
        latField: "lat",
        lngField: "lng",
        radius: 2000,
        visible: false,
      },
      { type: "polylines", name: "Rota", latField: "lat", lngField: "lng", groupField: "w" },
      {
        type: "geojson",
        name: "Alan",
        geo: { type: "Polygon", coordinates: [[[26, 36], [30, 36], [30, 40], [26, 36]]] },
      },
    ],
  });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(el.querySelector(".marker-cluster"), "cluster bubbles rendered");
  assert.ok(el.querySelector("canvas.cv-heat-layer"), "heat canvas");
  assert.ok(el.querySelector(".leaflet-control-layers"), "layers control for multiple layers");
  const inst = /** @type {any} */ (handle.instance);
  assert.equal(
    inst.adapter.map.hasLayer(inst.adapter.layerHandles.get("layer-2")),
    false,
    "hidden layer not added",
  );
  inst.adapter.setLayerVisible("layer-2", true);
  assert.equal(inst.adapter.map.hasLayer(inst.adapter.layerHandles.get("layer-2")), true);
  assert.equal(
    inst.adapter.layerHandles.get("layer-3").getLayers().length,
    5,
    "one polyline per group",
  );
  assert.equal(inst.adapter.layerHandles.get("layer-4").getLayers().length, 1);
  const heat = inst.adapter.layerHandles.get("layer-1");
  const ctx = heat._canvas.getContext("2d");
  const data = ctx.getImageData(0, 0, heat._canvas.width, heat._canvas.height).data;
  let painted = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) painted++;
  assert.ok(painted > 100, `heat pixels painted: ${painted}`);
  handle.destroy();
  el.remove();
});

test.browser("choropleth of Türkiye provinces with legend and click filtering", async () => {
  const el = host();
  const sales = [
    { il: "İzmir", tutar: 500 },
    { il: "izmir", tutar: 100 },
    { il: "Ankara", tutar: 300 },
    { il: "Van", tutar: 40 },
  ];
  /** @type {any[]} */
  const selects = [];
  const handle = render(el, {
    type: "map",
    height: 320,
    tiles: "none",
    data: sales,
    clickFilter: "il",
    legend: { title: "Satış", position: "topright" },
    layers: [{
      type: "choropleth",
      geo: "turkey-provinces",
      keyField: "il",
      valueField: "tutar",
      aggregate: "sum",
      scale: { steps: 4 },
      format: "currency",
    }],
  });
  handle.on("select", (e) => selects.push(e));
  await handle.ready;
  assert.ok(el.querySelector(".leaflet-overlay-pane canvas"), "polygons drawn on canvas");
  assert.equal(el.querySelector(".cv-map-legend-title")?.textContent, "Satış");
  assert.ok(el.querySelector(".cv-map-legend.cv-pos-topright"));
  assert.equal(el.querySelectorAll(".cv-map-legend-item").length, 4);
  const inst = /** @type {any} */ (handle.instance);
  const group = inst.adapter.layerHandles.get("layer-0");
  /** @type {any} */
  let izmir = null;
  group.eachLayer((/** @type {any} */ l) => {
    if (l.feature.properties.lc.name === "İzmir") izmir = l;
  });
  assert.ok(izmir, "İzmir polygon present");
  assert.equal(izmir.getTooltip().getContent(), "İzmir: ₺600,00");
  izmir.fire("click", { originalEvent: {} });
  assert.equal(selects.length, 1);
  assert.equal(inst.ctx.filters.il, "İzmir", "filter set to the row's own key value");
  izmir.fire("click", { originalEvent: {} });
  assert.equal(inst.ctx.filters.il, null, "second click clears");
  const gj = JSON.parse(/** @type {string} */ (await handle.export("geojson")));
  assert.equal(gj.features.length, 81);
  assert.equal(
    gj.features.find((/** @type {any} */ f) => f.properties.name === "Van").properties.lc.value,
    40,
  );
  handle.destroy();
  el.remove();
});

test.browser("echarts provider renders a tile-less choropleth with scatter points and exports PNG", async () => {
  const el = host();
  const handle = render(el, {
    type: "map",
    provider: "echarts",
    height: 320,
    data: [{ il: "İzmir", tutar: 500, lat: 38.42, lng: 27.14 }, {
      il: "Ankara",
      tutar: 300,
      lat: 39.93,
      lng: 32.86,
    }],
    layers: [
      { type: "choropleth", geo: "turkey-provinces", keyField: "il", valueField: "tutar" },
      { type: "markers", latField: "lat", lngField: "lng", labelField: "il", valueField: "tutar" },
    ],
  });
  await handle.ready;
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(el.querySelector(".cv-map-canvas canvas"), "echarts canvas");
  const inst = /** @type {any} */ (handle.instance);
  assert.equal(inst.adapter.option.series.length, 2);
  assert.equal(inst.adapter.option.series[0].type, "map");
  assert.equal(inst.adapter.option.series[1].type, "scatter");
  assert.equal(inst.adapter.option.series[0].data.length, 81);
  const em = await inst.exportModel();
  assert.ok(em.dataUrl.length > 5000, "png data url has content");
  assert.equal(el.querySelectorAll(".cv-map-legend-item").length, 5);
  handle.destroy();
  el.remove();
});

test.browser("map with no locations shows the empty message; invalid layer fails loudly", async () => {
  const el = host();
  const handle = render(el, {
    type: "map",
    height: 200,
    tiles: "none",
    data: [{ a: 1 }],
    latField: "lat",
    lngField: "lng",
  });
  await handle.ready;
  assert.equal(el.querySelector(".cv-map-empty")?.textContent, "Gösterilecek konum yok");
  handle.destroy();
  /** @type {any[]} */
  const errors = [];
  const bad = render(el, {
    type: "map",
    tiles: "none",
    data: rows,
    layers: [{ type: "choropleth", keyField: "city" }],
  }, { onError: (e) => errors.push(e) });
  await bad.ready.catch(() => {});
  assert.ok(errors.length >= 1 || el.querySelector(".cv-error"), "missing geo reported");
  bad.destroy();
  el.remove();
});

test.browser("map empty state and toolbar follow the render locale", async () => {
  for (
    const [locale, empty, png] of [
      [undefined, "Gösterilecek konum yok", "PNG indir"],
      ["en-US", "No locations to display", "Download PNG"],
    ]
  ) {
    const el = host();
    const handle = render(el, {
      type: "map",
      height: 200,
      tiles: "none",
      data: [],
      controls: { export: true },
      layers: [{ type: "markers" }],
    }, { locale });
    await handle.ready;
    assert.equal(el.querySelector(".cv-map-empty")?.textContent, empty);
    assert.ok(el.querySelector(`.cv-map-toolbar [aria-label="${png}"]`), String(png));
    handle.destroy();
    el.remove();
  }
});
