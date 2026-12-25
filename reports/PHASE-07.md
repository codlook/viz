# PHASE 7 – Map Engine

Tarih: 24.12.2026 · Durum: tamamlandı · Önceki faz: [PHASE-06.md](PHASE-06.md)

## 1. Yapılan işler

### 1.1 Sağlayıcı bağımsız mimari (`src/maps/`)

| Dosya                        | Görev                                                                                                                                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema.js`                  | `map` bileşeni ve katman şeması (8 katman türü, 2 sağlayıcı)                                                                                                                                                                                                                                      |
| `model.js`                   | **Saf** model: spec + satırlar (+ çözülmüş GeoJSON) → sağlayıcı bağımsız katman modelleri; koordinat ayrıştırma (ondalık virgül dahil), sınırlar, renk skalaları (quantize / quantile / linear), Türkçe anahtar normalizasyonu, bölge birleştirme, kategori renkleri, boyut ölçeği, lejant modeli |
| `geo.js`                     | GeoJSON kaynakları: yerleşik ad (`turkey-provinces`), http(s) URL (`assertRequestUrl` ile), satır içi nesne; URL başına tek indirme (önbellek)                                                                                                                                                    |
| `heat.js`                    | Kendi canvas ısı katmanı (grid birleştirme + alfa blob + gradyan renklendirme)                                                                                                                                                                                                                    |
| `leaflet-adapter.js`         | Leaflet adaptörü: karo katmanı, canvas renderer ile daire marker, özel ikon/divIcon, kümeleme (leaflet.markercluster), ısı, daire (metre), polyline/polygon, GeoJSON, choropleth (hover vurgusu), katman kontrolü, ölçek, PNG birleştirme                                                         |
| `echarts-adapter.js`         | ECharts geo adaptörü (karosuz): `registerMap` + `map` serisi choropleth, `scatter` noktalar, `lines` rotalar; PNG export doğrudan `getDataURL`                                                                                                                                                    |
| `component.js`               | `MapComponent` ("map"): sağlayıcı seçimi, GeoJSON ön yükleme, lejant DOM'u, araç çubuğu (tam ekran, PNG), tıklama olayları, **konum filtreleme** (`clickFilter`), `export("png" / "geojson" / "model")`, `exportModel()` (rapora resim olarak girer)                                              |
| `data/turkey-provinces.json` | 81 il sınırı (116 KB; kaynak ve lisans `data/README.md`)                                                                                                                                                                                                                                          |

Katman türleri: `markers`, `cluster`, `heat`, `circles`, `polylines`, `polygons`, `geojson`,
`choropleth`. Katman başına `data` ile farklı satır kümesi, `popup`/`tooltip` şablonları
(`{{ expr }}`, satır alanları kapsamda, HTML temizlenir), `colorField` (kategori), `sizeField`
(karekök ölçekli yarıçap), `visible`.

### 1.2 Choropleth ve Türkiye

- `keyField` ↔ `keyProperty` eşlemesi `geoKey` ile: "İzmir", "IZMIR", "ızmır", "Izmir " aynı
  anahtara iner; plaka kodu ile de (`keyProperty: "code"`) birleştirilir.
- `aggregate`: sum / avg / count / min / max (string sayılar ve Decimal nesneleri kabul edilir).
- Skala: `quantize` (eşit aralık), `quantile`, `linear`; `colors` verilmezse tema birincil renginden
  rampa; `nullColor` eşleşmeyen bölgeler için.
- Eşleşmeyen satır anahtarları modelde `unmatchedKeys` olarak raporlanır (sessizce yutulmaz).
- Aynı spec Leaflet (karolu) veya ECharts (karosuz) ile çizilir; ECharts çıktısı PDF rapora doğrudan
  gömülür.

### 1.3 Konum filtreleme (çekirdek)

`clickFilter: "il"` ile bir bölgeye/noktaya tıklanınca
`ctx.setFilters({ il: <satırın kendi değeri> })` çağrılır (ikinci tıklama temizler), `select` olayı
yayılır. Çekirdek `Component` artık spec'inde `filters.` geçen (ör.
`filters: [{ expr: "isNull(filters.il) || il == filters.il" }]`) bileşenleri `setFilters` sonrasında
otomatik yeniden hesaplar; böylece harita → tablo/grafik bağlantısı JSON ile kurulur (örnek
sayfada 4. kart).

### 1.4 Export ve rapor entegrasyonu

- Leaflet: görünür karolar (`crossOrigin: anonymous`), vektör canvas'ı, ısı canvas'ı ve resim
  marker'ları tek canvas'a birleştirilir → PNG. CORS vermeyen karo sunucusunda `EXPORT_FAILED` açık
  mesajla fırlatılır. DOM tabanlı öğeler (küme baloncukları, divIcon, popup) PNG'ye girmez
  (belgelendi).
- ECharts: `getDataURL`.
- `exportModel()` → `ImageModel`; rapor motoru haritayı bölüm olarak PDF/HTML'e koyar.

### 1.5 Vendor ve lisans

- `leaflet.heat` kaldırıldı: yayımlanan ESM derlemesi `import "leaflet"` (bare specifier) içeriyor,
  import map olmadan tarayıcıda çözülemiyor. Yerine ~120 satırlık kendi ısı katmanı yazıldı (BSD
  kodu kopyalanmadı).
- Türkiye il sınırları `alpers/Turkey-Maps-GeoJSON` (Apache-2.0) commit `8bbe655` ile jsDelivr
  GitHub CDN'den sabitlendi (`vendor/turkey-geojson/`, SHA-256 kilidi); `scripts/vendor-sync.js`
  paket başına `cdn` alanını destekler. Türetilmiş dosya 4 ondalığa yuvarlandı (241 KB → 116 KB).
- Karo ön ayarları: yalnızca `osm` ve `osm-de`. CARTO basemap'leri 2026 itibarıyla API anahtarı
  istiyor ("API KEY REQUIRED" karosu döndü); ön ayar olarak çıkarıldı. Özel
  `tiles: { url, attribution }` ile her sağlayıcı kullanılabilir; `tiles: "none"` karosuz çalışır.
  OSM karo kullanım politikası `LICENSE-AUDIT.md`'de.

## 2. Değişen / eklenen dosyalar

| Dosya                                                                                                    | Değişiklik                                                          |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `src/maps/{schema,model,geo,heat,leaflet-adapter,echarts-adapter,component,index}.js`, `src/maps/data/*` | **yeni** (yer tutucu `index.js` değiştirildi)                       |
| `src/core/component.js`                                                                                  | `usesContextFilters()` + `filters` olayına abonelik                 |
| `vendor/manifest.json`, `vendor/MANIFEST.lock.json`, `vendor/turkey-geojson/`, `scripts/vendor-sync.js`  | leaflet.heat çıkarıldı, Türkiye GeoJSON eklendi, paket başına `cdn` |
| `tests/maps/model.test.js` (13 test), `tests/maps/map.browser.test.js` (5 test), `tests/manifest.js`     | **yeni**                                                            |
| `examples/maps.html`, `benchmarks/maps.html`                                                             | **yeni**                                                            |
| `LICENSE-AUDIT.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `CHANGELOG.md`, `README.md`, `reports/PHASE-07.md`  | güncellendi                                                         |

## 3. Test sonuçları

```
deno task ci   → fmt:check ✓, lint ✓, check ✓, test: 118 passed | 0 failed | 27 ignored (tarayıcı), vendor:verify ✓ (24 dosya)
tarayıcı       → http://localhost:4173/tests/  145 passed, 0 failed, 145 total
```

Tarayıcı testleri: Leaflet marker/tooltip/popup/lejant/tıklama olayı/PNG/`exportModel`, küme + ısı
(boyalı piksel sayımı) + daire + polyline + GeoJSON + katman kontrolü, 81 il choropleth (lejant,
Türkçe anahtar eşleşmesi, tıklama filtresi aç/kapat, GeoJSON export), ECharts sağlayıcı (map +
scatter serisi, PNG), boş veri mesajı ve eksik `geo` hatası.

`examples/maps.html` 6 harita (şube marker'ları + OSM karoları, 3.000 müşteri kümesi, ısı, Leaflet
choropleth + bağlı tablo, ECharts choropleth + marker, rota/daire/GeoJSON) açık ve koyu temada
hatasız; choropleth'te İzmir'e tıklayınca tablo tek satıra düşüyor, ikinci tıklama sıfırlıyor.

## 4. Performans (ölçülmüş, `benchmarks/maps.html`, görünür sekme, karosuz, 3 tekrar medyanı)

| Senaryo                                   |                    Satır | Render → ready | PNG export |
| ----------------------------------------- | -----------------------: | -------------: | ---------: |
| markers (canvas circleMarker)             |                    1.000 |          14 ms |      21 ms |
| markers (canvas circleMarker)             |                   10.000 |          55 ms |      16 ms |
| cluster (markercluster, parçalı yükleme)* |                   10.000 |         163 ms |      14 ms |
| heat (kendi canvas katmanı)               |                   10.000 |          36 ms |      35 ms |
| heat                                      |                   50.000 |          69 ms |      35 ms |
| choropleth TR 81 il (Leaflet)             | 10.000 satır birleştirme |          17 ms |      14 ms |
| choropleth TR 81 il (ECharts)             | 10.000 satır birleştirme |          24 ms |      38 ms |

\* 2.000'den fazla noktada kümeleme `chunkedLoading` ile parça parça eklenir; `ready` ilk parçadan
sonra çözülür, kalan parçalar arka planda (≈200 ms dilimler) işlenir. İlk ölçüm turunda bulunan iki
hata (karosuz haritada `maxZoom` eksikliği nedeniyle kümelemenin hata vermesi; katmanların görünüm
ayarlanmadan eklenmesi) düzeltildikten sonra tablo yeniden alındı.

Spec hedefi "10.000 harita marker'ı" ana iş parçacığında 55 ms ile karşılanıyor. Kaynak boyutu:
`src/maps` 80,4 KB + il verisi 116 KB (yalnızca choropleth istenince indirilir); vendor: Leaflet 148
KB, markercluster 36 KB (yalnızca `cluster` katmanında yüklenir).

## 5. Eksikler / bilinen sınırlar

- İlçe sınırları yok (yalnızca il); `geo` URL/nesne ile harici ilçe GeoJSON'u kullanılabilir.
- PNG export'ta DOM tabanlı öğeler (küme baloncukları, divIcon, popup) yer almaz; karo sunucusu CORS
  vermiyorsa export hata verir.
- ECharts sağlayıcısı `heat`, `circles` (metre) ve `polygons` katmanlarını desteklemez; katman
  görünürlüğü yeniden render gerektirir.
- Ücretsiz karanlık tema karosu yok (CARTO anahtar istiyor); koyu temada OSM karoları kullanılır.
- Çizim/düzenleme (kullanıcının haritada alan çizmesi) kapsam dışı (PHASE 9 Designer'da
  değerlendirilecek).

## 6. Sonraki faz: PHASE 8 – DataSource & Dashboard

REST adaptörü (sayfalama, iptal, timeout, retry, yanıt eşleme), GraphQL adaptörü, önbellek/yenileme,
dashboard grid düzeni (sürükle/boyutlandır), bileşenler arası filtre bağlama (bu fazda çekirdeğe
giren `filters` aboneliği üzerine), parametreli dashboard ve global filtre çubuğu.
