# Map Engine

`map` bileşeni Leaflet (BSD-2-Clause) üzerine kurulu, tembel yüklenen harita motorudur. İşaretçi,
küme, ısı, daire, çizgi, çokgen, GeoJSON ve choropleth katmanlarını destekler; Türkiye il sınırları
yerleşik gelir. Satırlar aynı veri hattından geçer; tıklamalar dashboard filtrelerini sürebilir.

## Hızlı başlangıç

Tek katmanlı haritalar için üst düzey `latField`/`lngField` kısayolu yeterlidir:

```json live
{
  "type": "map",
  "title": "Şubeler",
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

Koordinatlar sayı ya da metin olabilir; ondalık virgül (`"41,01"`) da ayrıştırılır.

## Katmanlar

`layers` dizisiyle birden çok katman üst üste konur; her katman kendi `data`'sını verebilir, `name`
ile katman kontrolünde ve lejantta görünür.

| Katman       | Zorunlu alanlar                                | Öne çıkan seçenekler                                                                                                         |
| ------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `markers`    | `latField`, `lngField`                         | `labelField`, `valueField`, `colorField` (kategori rengi), `sizeField` + `minRadius`/`maxRadius`, `icon`, `popup`, `tooltip` |
| `cluster`    | `latField`, `lngField`                         | Leaflet.markercluster ile gruplama; parçalı yükleme                                                                          |
| `heat`       | `latField`, `lngField`                         | `valueField` (ağırlık), `radius`, `blur`, `maxIntensity`, `gradient`                                                         |
| `circles`    | `latField`, `lngField`                         | `radius` (metre), `fillColor`, `fillOpacity`                                                                                 |
| `polylines`  | `pathField` ya da `groupField` + `orderField`  | `color`, `weight`, `dashArray`                                                                                               |
| `polygons`   | `pathField`                                    | `fillColor`, `fillOpacity`                                                                                                   |
| `geojson`    | `geo`                                          | `style`, `highlight`, `popup`                                                                                                |
| `choropleth` | `geo`, `keyProperty`, `keyField`, `valueField` | `aggregate`, `scale` (`quantize`/`quantile`/`linear`, `colors`, `steps`), `format`, `nameProperty`                           |

### Choropleth: Türkiye il haritası

`geo: "turkey-provinces"` yerleşik 81 il sınırını yükler. Satırlardaki il adları Türkçe karakter ve
büyük/küçük harf farkı gözetilmeden eşlenir ("ISTANBUL", "İstanbul", "istanbul" aynı ildir).

```json live
{
  "type": "map",
  "title": "İl bazında satış",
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
      "name": "Satış",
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

Kendi GeoJSON'unuz için `geo` bir URL ya da satır içi FeatureCollection olabilir; `keyProperty`
eşleşecek özelliği seçer.

### Isı haritası ve kümeler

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
      "name": "Yoğunluk",
      "latField": "lat",
      "lngField": "lng",
      "valueField": "w",
      "radius": 35
    },
    {
      "type": "cluster",
      "name": "Noktalar",
      "latField": "lat",
      "lngField": "lng",
      "visible": false
    }
  ]
}
```

## Görünüm ve kontroller

| Anahtar                                | Açıklama                                                                      |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| `center`, `zoom`, `minZoom`, `maxZoom` | Başlangıç görünümü; `center` yoksa `fit: true` ile katman verisine sığdırılır |
| `fit`, `padding`                       | Veriye sığdırma ve kenar payı                                                 |
| `tiles`                                | Fayans URL şablonu ve `attribution`; varsayılan OpenStreetMap                 |
| `legend`                               | `true`/`false` ya da `{ show, position, title }`                              |
| `controls`                             | `{ zoom, layers, scale, fullscreen }`                                         |
| `roam`                                 | Kaydırma/yakınlaştırma izni                                                   |
| `provider`                             | `leaflet` (varsayılan) ya da `echarts` (choropleth için; fayans gerektirmez)  |

## Etkileşim ve olaylar

- `click`: `{ layer, row, key, latlng }`.
- `select`: `clickFilter` verildiğinde tıklanan özellik bağlam filtresini (ör. `il`) değiştirir;
  dashboard'da diğer bileşenler buna göre süzülür. Yeniden tıklamak kaldırır.
- `popup` ve `tooltip` şablonları satır alanlarını ve choropleth'te `name`, `value`'yu görür.

## Dışa aktarma

`handle.export("png")` haritayı tuvale çizer; `"geojson"` görünür katmanları FeatureCollection
olarak, `"model"`/`"json"` çözümlenmiş katman modelini verir.

## Performans

Leaflet yaklaşık 430 KB (sıkıştırılmamış), yalnızca ilk haritada yüklenir. İşaretçiler canvas
`circleMarker` ile çizilir: 10.000 nokta 55 ms; ısı katmanı kendi canvas'ında 50.000 nokta 69 ms; 81
il choropleth'i 10.000 satır birleştirmeyle 17 ms (ayrıntı: [Performans](#/performance)).

## Şema

```cv-schema map
```
