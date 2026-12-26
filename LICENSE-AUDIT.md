# Lisans Denetimi

Tarih: 2026-12-25 (0.1.0 sürümü için güncellendi) Yöntem: Her paketin `package.json` içindeki
`license` alanı ve dağıtımındaki LICENSE dosyası jsDelivr npm aynasından okunmuştur. Vendor
kopyalarının SHA-256 özetleri `vendor/MANIFEST.lock.json` dosyasında tutulur;
`deno task vendor:verify` ile yeniden doğrulanır.

## 1. Codlook VIZ Lisansı

Codlook VIZ **MIT** lisansıyla yayınlanır. Ticari projelerde kullanım, değiştirme ve dağıtım
serbesttir; tek yükümlülük lisans metninin korunmasıdır.

## 2. Çalışma Zamanı Bağımlılıkları (vendor/)

| Paket                        | Sürüm          | SPDX         | Ticari kullanım     | Yükümlülük                                                                                             | Vendor dosyaları                                                              |
| ---------------------------- | -------------- | ------------ | ------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| echarts                      | 6.1.0          | Apache-2.0   | Serbest             | LICENSE ve NOTICE korunur; değişiklik yapılırsa belirtilir. Patent lisansı içerir.                     | `dist/echarts.esm.min.mjs`, `LICENSE`                                         |
| leaflet                      | 1.9.4          | BSD-2-Clause | Serbest             | Telif notu ve lisans metni dağıtımda korunur                                                           | `dist/leaflet-src.esm.js`, `dist/leaflet.css`, `dist/images/*`, `LICENSE`     |
| leaflet.markercluster        | 1.5.3          | MIT          | Serbest             | Lisans metni korunur                                                                                   | `dist/leaflet.markercluster.js`, `dist/MarkerCluster*.css`, `MIT-LICENCE.txt` |
| ~~leaflet.heat~~             | –              | –            | Çıkarıldı (PHASE 7) | ESM derlemesi bare `import "leaflet"` içeriyor; ısı katmanı kütüphane içinde yazıldı                   | –                                                                             |
| Turkey-Maps-GeoJSON (alpers) | commit 8bbe655 | Apache-2.0   | Serbest             | LICENSE ve atıf korunur (`src/maps/data/README.md`); türetilmiş dosya yuvarlanmış koordinatlar         | `tr-cities.json`, `LICENSE`                                                   |
| decimal.js                   | 10.6.0         | MIT          | Serbest             | Lisans metni korunur                                                                                   | `decimal.mjs`, `LICENCE.md`                                                   |
| exceljs                      | 4.4.0          | MIT          | Serbest             | Lisans metni korunur                                                                                   | `dist/exceljs.min.js`, `LICENSE`                                              |
| pdfmake                      | 0.3.16         | MIT          | Serbest             | Lisans metni korunur. `vfs_fonts.js` içindeki Roboto yazı tipi Apache-2.0'dır.                         | `build/pdfmake.min.js`, `build/vfs_fonts.js`, `LICENSE`                       |
| docx                         | 9.21.0         | MIT          | Serbest             | Lisans metni korunur                                                                                   | `dist/index.iife.js`, `LICENSE`                                               |
| jsbarcode                    | 3.12.3         | MIT          | Serbest             | Lisans metni korunur                                                                                   | `dist/JsBarcode.all.min.js`, `MIT-LICENSE.txt`                                |
| qrcode-svg                   | 1.1.0          | MIT          | Serbest             | Lisans metni korunur. npm `qrcode` paketi tarayıcı derlemesi dağıtmadığı için seçildi                  | `dist/qrcode.min.js`, `LICENSE`                                               |
| html2canvas                  | 1.4.1          | MIT          | Serbest             | Lisans metni korunur                                                                                   | `dist/html2canvas.min.js`, `LICENSE`                                          |
| @fontsource-variable/inter   | 5.2.8          | OFL-1.1      | Serbest             | Yazı tipi lisansı korunur; yazı tipi tek başına satılamaz (OFL). Yalnızca belge/örnek sayfaları yükler | `files/inter-latin*-wght-normal.woff2`, `LICENSE`                             |

Tüm lisanslar MIT ile uyumludur (permissive). Copyleft (GPL/LGPL/AGPL) bağımlılık yoktur. Hiçbir
bağımlılık çift lisanslı veya ücretli katman içermez.

## 3. Geliştirme Araçları (çalışma zamanında dağıtılmaz)

| Araç                                                                                            | Sürüm        | SPDX       |
| ----------------------------------------------------------------------------------------------- | ------------ | ---------- |
| Deno                                                                                            | 2.9.10       | MIT        |
| TypeScript (`npm:typescript`, yalnızca `deno task build` sırasında `.d.ts` üretimi; dağıtılmaz) | 5.9.3        | Apache-2.0 |
| GitHub Actions: `actions/checkout`, `actions/upload-artifact`, `denoland/setup-deno` (CI)       | v4 / v4 / v2 | MIT        |

## 4. Reddedilen veya Dikkat Gerektiren Adaylar

### AG Grid Community (MIT) ve Enterprise sınırı

AG Grid'in kaynak kodu iki pakete ayrılmıştır. `ag-grid-community` MIT'dir. Aşağıdaki özellikler
`ag-grid-enterprise` paketindedir ve ticari lisans anahtarı ister:

- Row Grouping, Aggregation, Pivoting
- Master / Detail
- Excel Export
- Server-Side Row Model
- Range Selection, Clipboard (gelişmiş), Status Bar, Side Bar, Column Tool Panel, Set Filter, Multi
  Filter, Advanced Filter, Integrated Charts, Sparklines

Şartnamenin zorunlu saydığı gruplama, aggregation, alt toplam, master-detail ve Excel export tamamen
Enterprise'dadır. Community çekirdeğine bağımlı bir mimari bu özellikleri sunamaz; Enterprise
paketini lisanssız kullanmak lisans ihlalidir (paket filigran ve konsol uyarısı basar).
**Reddedildi.**

### SheetJS Community Edition (Apache-2.0)

npm'deki `xlsx` paketi 0.18.5 sürümünde (2022) dondurulmuştur; güncel CE sürümleri yalnızca
SheetJS'in kendi CDN'inden dağıtılır. Hücre stilleri CE'de yoktur (Pro özelliği). Güvenlik
yamalarının npm'e gelmemesi tedarik zinciri riski oluşturur. **Reddedildi.**

### Highcharts, DevExpress, Syncfusion, Handsontable

Ticari lisanslıdır (Syncfusion'ın community lisansı gelir sınırına tabidir, Handsontable ticari
kullanımda ücretlidir). Kapsam dışı.

## 5. Harita Verisi ve Tile Lisansları (kütüphane lisansından ayrıdır)

Harita kütüphanesi (Leaflet) ile harita **verisi** ve **tile hizmeti** farklı lisanslara tabidir.
Codlook VIZ hiçbir tile sağlayıcısına bağlı değildir; sağlayıcı URL'si JSON konfigürasyonunda
verilir.

| Kaynak                              | Veri lisansı           | Kullanım koşulu                                                                                                         |
| ----------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| OpenStreetMap verisi                | ODbL 1.0               | Haritada "© OpenStreetMap contributors" atfı zorunludur                                                                 |
| tile.openstreetmap.org              | OSMF Tile Usage Policy | Yalnızca hafif kullanım ve geliştirme içindir; yoğun/üretim kullanımı yasaktır, geçerli `Referer` veya User-Agent ister |
| OpenFreeMap                         | Ücretsiz, vektör       | Kullanım politikası sağlayıcıya aittir                                                                                  |
| MapTiler, Stadia, Thunderforest vb. | Ticari/ücretsiz kota   | API anahtarı gerekir; anahtar JSON rapor tanımına gömülmemelidir                                                        |
| Kendi tile sunucunuz                | Kendi veriniz          | Üretim için önerilen yol                                                                                                |
| Natural Earth                       | Public domain          | Ülke/il sınırları için GeoJSON kaynağı                                                                                  |
| geoBoundaries                       | CC BY 4.0              | İdari sınırlar (il/ilçe), atıf gerekir                                                                                  |

Dokümantasyon ve örnekler OSM tile'larını yalnızca gösterim amaçlı kullanır ve bu kısıtı açıkça
belirtir. Üretim kullanıcıları kendi sağlayıcılarını yapılandırmalıdır.

### 5.1 Karo (tile) sağlayıcıları – PHASE 7 durumu

| Sağlayıcı                                | Ön ayar                                    | Durum (24.12.2026)                       | Kullanım koşulu                                                                                                                                                                        |
| ---------------------------------------- | ------------------------------------------ | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenStreetMap `tile.openstreetmap.org`   | `osm` (varsayılan)                         | Çalışıyor, CORS açık (PNG export mümkün) | [OSM Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/): yoğun/ticari üretim kullanımı için **kendi karo sunucunuz veya ticari sağlayıcı** gerekir; atıf zorunlu |
| OpenStreetMap DE `tile.openstreetmap.de` | `osm-de`                                   | Çalışıyor                                | Aynı politika                                                                                                                                                                          |
| CARTO basemaps                           | – (çıkarıldı)                              | "API KEY REQUIRED" karosu döndürüyor     | Ücretsiz anonim kullanım sona erdi; anahtarla `tiles: { url, attribution }` olarak verilebilir                                                                                         |
| MapTiler / Stadia / Thunderforest        | –                                          | API anahtarı gerekir                     | Özel `tiles` nesnesi ile kullanılabilir; anahtar JSON spec'e gömülmemeli (sunucu tarafı proxy önerilir)                                                                                |
| Karosuz                                  | `tiles: "none"` veya `provider: "echarts"` | –                                        | Hiçbir dış servis çağrılmaz; çevrimdışı rapor/PDF için uygun                                                                                                                           |

Harita **verisi** (sınırlar: Apache-2.0 / ODbL) ile **karo** lisansları ayrıdır; karosuz choropleth
hiçbir dış tile politikasına bağlı kalmadan çalışır.

## 6. Yazı Tipleri

- pdfmake `vfs_fonts.js`: Roboto (Apache-2.0). Türkçe karakterler (ş, ğ, ı, İ, ç, ö, ü) kapsanır.
- Dokümantasyon sitesi sistem yazı tipi yığınını kullanır; harici font indirmez.

## 7. Doğrulama Prosedürü

1. `vendor/manifest.json` hangi paketin hangi dosyasının hangi sürümden alındığını bildirir.
2. `deno task vendor:sync` dosyaları jsDelivr'den indirir ve `vendor/MANIFEST.lock.json` içine
   SHA-256 yazar.
3. `deno task vendor:verify` diskteki dosyaları lock dosyasıyla karşılaştırır; uyuşmazlık CI'ı
   durdurur.
4. Yeni bağımlılık eklenirken bu dosya ve ARCHITECTURE.md güncellenir; MIT ile uyumsuz lisans kabul
   edilmez.
