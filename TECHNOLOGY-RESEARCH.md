# Teknoloji Araştırması

Tarih: 2026-12-24
Doğrulama kaynağı: Her paketin `package.json` dosyası jsDelivr npm aynası üzerinden çekilmiş, `version` ve `license` alanları doğrudan okunmuştur. Boyutlar `Content-Length` üst bilgisinden alınmıştır.

## 0. Temel Kısıt: Node.js Olmadan, Tarayıcı-Native Mimari

Proje sahibi tercihiyle kütüphane **derleme adımı olmadan doğrudan tarayıcıda çalışan native ES modülleri** olarak geliştirilir.

Bu kısıtın teknoloji seçimine etkileri:

| Konu | Sonuç |
|---|---|
| Dil | JavaScript (ES2022+) + JSDoc tip açıklamaları. `.ts` dosyaları tarayıcıda çalışmadığı için TypeScript sözdizimi kullanılmaz; tip denetimi JSDoc üzerinden yapılır. |
| Bağımlılık yükleme | Üçüncü parti kütüphanelerin hazır tarayıcı build'leri `vendor/` altında sabit sürümle tutulur. Hiçbir `node_modules` yoktur. |
| Bundler | Yok. Her motor ayrı ESM dosyasıdır; tarayıcı yalnızca import edileni yükler. |
| Geliştirme aracı | Deno 2.9.10 (MIT) tek binary olarak yalnızca test, lint, format, tip denetimi ve yardımcı betikler için kullanılır. Kütüphaneyi kullanan uygulamalar Deno'ya ihtiyaç duymaz. |
| Test | Aynı test dosyaları hem Deno'da hem tarayıcıda (`tests/index.html`) koşar. DOM gerektiren testler yalnızca tarayıcıda çalışır. |
| Dokümantasyon | Statik HTML; site üreteci yok. Şartnamenin gereği olarak Codlook Chart'ın kendi bileşenleriyle oluşturulur. |

Bu kısıt, bir bağımlılığın **ESM veya UMD tarayıcı build'i sunmasını** zorunlu seçim kriteri haline getirir.

## 1. Grafik Sistemleri

| Kütüphane | Sürüm | Lisans | Ticari kullanım | Render | Büyük veri | JSON konfig. | Tarayıcı build | Bakım |
|---|---|---|---|---|---|---|---|---|
| Apache ECharts | 6.1.0 | Apache-2.0 | Evet | Canvas + SVG | Evet (`large`, progressive, sampling, dataZoom) | Evet, tamamen option nesnesi | ESM `.mjs` (1.12 MB min) | Apache vakfı, aktif |
| Chart.js | 4.6.4 | MIT | Evet | Canvas | Orta (decimation eklentisi) | Kısmen | ESM/UMD | Aktif |
| D3.js | 7.9.2 | ISC | Evet | SVG/Canvas (düşük seviye) | Geliştiriciye bağlı | Hayır | ESM | Aktif |
| Plotly.js | 4.4.0 | MIT | Evet | SVG + WebGL | Evet (WebGL) | Evet | UMD (~4 MB) | Aktif |
| uPlot | 1.6.32 | MIT | Evet | Canvas | Çok iyi | Kısmen | ESM/UMD (~50 KB) | Aktif |
| Observable Plot | 0.6.19 | ISC | Evet | SVG | Düşük | Kısmen | ESM | Aktif |

Değerlendirme:

- Şartnamedeki 17 grafik türünün tamamı (sankey, treemap, candlestick, gauge, funnel, heatmap, radar, waterfall dahil) yalnızca ECharts'ta eklenti olmadan mevcuttur.
- ECharts option nesnesi doğası gereği JSON'dur; bizim JSON şemamızdan ECharts option'a dönüşüm saf veri dönüşümüdür.
- Zoom, pan, crosshair, çoklu Y ekseni, stacked, data label, markLine (threshold/reference), gradient, animasyon, PNG/SVG export (`getDataURL`) yerleşiktir.
- 1.12 MB boyutu dezavantajdır; grafik modülü yalnızca ihtiyaç duyulduğunda dinamik `import()` ile yüklenir, rapor veya tablo kullanan sayfalar bu maliyeti ödemez.
- uPlot zaman serisi için mükemmeldir ancak pasta, treemap, sankey gibi türleri desteklemez; ikinci bir motor eklemek DRY ilkesine aykırıdır.
- Chart.js sankey/treemap/gauge için ayrı eklentiler ister, finansal grafiklerde markLine karşılığı zayıftır.
- D3 bir grafik kütüphanesi değil çizim araç setidir; her türü sıfırdan yazmak proje kapsamını aşar.
- Plotly 4 MB'dır ve bilimsel görselleştirmeye odaklıdır.

**Karar: Apache ECharts 6.1.0.**

## 2. Tablo ve DataGrid Sistemleri

| Kütüphane | Sürüm | Lisans | Gruplama / Toplam | Sanal kaydırma | Master-detail | Excel export | Boyut | Not |
|---|---|---|---|---|---|---|---|---|
| Tabulator | 6.7.1 | MIT | Evet | Evet | Evet (nested) | Yalnızca SheetJS ile | ~400 KB | Kendi JSON yapılandırması, olgun |
| TanStack Table | 9.3.7 | MIT | Evet (headless) | Ayrı paket | Evet (headless) | Hayır | ~60 KB | Headless; tüm DOM'u biz yazarız |
| AG Grid Community | 37.0.0 | MIT | **Hayır (Enterprise)** | Evet | **Hayır (Enterprise)** | **Hayır (Enterprise)** | ~1 MB | Satır gruplama, aggregation, pivot, master-detail, Excel export, server-side row model ve range selection Enterprise lisansı ister |
| Grid.js | 6.2.0 | MIT | Hayır | Hayır | Hayır | Hayır | ~50 KB | Basit tablolar için |
| SlickGrid | 6.1.1 | MIT | Eklentiyle | Evet (çok hızlı) | Hayır | Hayır | ~300 KB | Eski tasarım, karmaşık eklenti ekosistemi |

Değerlendirme:

- AG Grid Community'de şartnamenin zorunlu saydığı gruplama, aggregation, alt toplam, master-detail ve Excel export özellikleri ücretli Enterprise katmanındadır. Ücretsiz çekirdek üzerine kurulan bir mimari bu özelliklere ulaşamaz. **Temel olarak reddedildi.**
- Tabulator güçlü ve MIT'dir, ancak kendi JSON konfigürasyon dilini dayatır, finansal kolon semantiği (borç/alacak/bakiye, decimal toplamlar) için üstüne ikinci bir katman gerekir ve veri işleme hattı (filtre/sıralama/gruplama) bizim rapor ve grafik motorumuzla paylaşılamaz.
- TanStack headless olduğu için tüm DOM'u yine biz yazarız; bu durumda bağımlılığın katkısı yalnızca state yönetimidir.
- Finansal rapor motoru, grafik motoru ve grid aynı filtre/sıralama/gruplama/toplam hattını kullanmalıdır (DRY). Bu hat Core'da yazılacağı için grid'in üstüne gelen kısım esasen sanal kaydırmalı bir DOM render katmanıdır.

**Karar: Kendi DataGrid motorumuz.** Core'daki veri hattını kullanır, sanal kaydırma ve finansal kolon tipleri yerleşiktir. Risk: zaman maliyeti. Hafifletme: özellikler ROADMAP'te önceliklendirilmiştir ve her biri testle teslim edilir.

## 3. Harita Sistemleri

| Kütüphane | Sürüm | Lisans | Render | Tile türü | Boyut | Tarayıcı build | Not |
|---|---|---|---|---|---|---|---|
| Leaflet | 1.9.4 | BSD-2-Clause | DOM/Canvas/SVG | Raster (ve eklentiyle vektör) | 425 KB (ESM, sıkıştırılmamış) | `leaflet-src.esm.js` | En yaygın, basit API, devasa eklenti ekosistemi |
| MapLibre GL JS | 6.23.1 | BSD-3-Clause | WebGL | Vektör | ~900 KB | ESM/UMD | Güçlü ama vektör tile kaynağı ve style.json gerektirir |
| OpenLayers | 10.11.0 | BSD-2-Clause | Canvas/WebGL | Her ikisi | ~700 KB | ESM | Güçlü ama API yüzeyi geniş |
| ECharts geo | 6.1.0 | Apache-2.0 | Canvas | Tile yok, GeoJSON | ECharts içinde | ESM | Choropleth için ideal, altlık harita yok |

Eklentiler: `leaflet.markercluster` 1.5.3 (MIT), `leaflet.heat` 1.0.1 (BSD-2-Clause).

Değerlendirme:

- İş raporlamasında tipik ihtiyaç il/ilçe bazlı choropleth, marker ve ısı haritasıdır; 3D veya sokak düzeyinde vektör çizim nadirdir.
- Leaflet raster OSM tile'ları ile sıfır konfigürasyonla çalışır; MapLibre için ücretsiz vektör tile sağlayıcı bulmak ve style.json yönetmek ek operasyon yüküdür.
- ECharts geo, tile sağlayıcısı olmadan (çevrimdışı PDF raporlarında bile) Türkiye il haritası choropleth çizebilir. Bu, rapor motoru için değerlidir.
- Harita verisi ve tile lisansları kütüphane lisansından ayrıdır; LICENSE-AUDIT.md'de ele alınmıştır.

**Karar: Leaflet 1.9.4 birincil harita motoru; choropleth için ECharts geo ikinci render yolu.** Sağlayıcı bağımsız adaptör arayüzü Map Engine'de tanımlanır.

## 4. Finansal Hesaplama

| Kütüphane | Sürüm | Lisans | Yuvarlama modları | Hassasiyet | Boyut | Not |
|---|---|---|---|---|---|---|
| decimal.js | 10.6.0 | MIT | 9 mod (HALF_UP, HALF_EVEN, ...) | Yapılandırılabilir | 128 KB (ESM) | Keyfi hassasiyet, deterministik |
| big.js | 7.0.1 | MIT | 4 mod | Yapılandırılabilir | ~7 KB | Çok küçük, trigonometri yok |
| Dinero.js | 2.0.2 | MIT | Para nesnesi API | Para birimi odaklı | ~30 KB | Kendi veri modelini dayatır, hesap raporları için fazla soyut |
| date-fns | 4.4.0 | MIT | - | - | Modüler | Tarih işlemleri |

Değerlendirme:

- Muhasebe hesaplamalarında `ROUND_HALF_EVEN` (bankacı yuvarlaması) ve `ROUND_HALF_UP` seçeneğinin açıkça belirlenebilmesi zorunludur; big.js'de HALF_EVEN mevcuttur ancak `toFixed` davranışı ve pow/sqrt eksikliği faiz hesaplarını kısıtlar.
- decimal.js hem yuvarlama modlarını hem de faiz/vade farkı için gerekli üs alma işlemlerini destekler. 128 KB maliyeti kabul edilebilir çünkü yalnızca finans modülünü kullananlar yükler.
- Tarih işlemleri için başlangıçta native `Intl.DateTimeFormat` ve küçük bir yardımcı modül yeterlidir. Vade/yaşlandırma hesaplarındaki gün farkı işlemleri UTC bazlı basit aritmetikle çözülür. date-fns ihtiyaç kanıtlanırsa eklenecektir.

**Karar: decimal.js 10.6.0. Tarih için native Intl.**

## 5. PDF ve Excel

| Kütüphane | Sürüm | Lisans | Ticari | Tarayıcı build | Boyut | Not |
|---|---|---|---|---|---|---|
| pdfmake | 0.3.16 | MIT | Evet | UMD + vfs_fonts | 896 KB + 855 KB font | Bildirimsel belge tanımı, sayfa başlık/altlık, tekrar eden tablo başlıkları, sayfa numarası, Roboto yazı tipi Türkçe karakterleri kapsar |
| jsPDF | 4.2.1 | MIT | Evet | UMD | ~350 KB | Düşük seviye; tablolar için autotable eklentisi ve Türkçe için manuel font gömme gerekir |
| ExcelJS | 4.4.0 | MIT | Evet | UMD | 948 KB | Hücre formatı, sayısal tip, formül, dondurulmuş bölme, stil |
| SheetJS CE | 0.18.5 | Apache-2.0 | Evet | UMD | ~900 KB | npm sürümü 2022'den beri güncellenmiyor, güncel sürüm yalnızca kendi CDN'inden; hücre stilleri CE'de yok |
| PptxGenJS | 4.0.1 | MIT | Evet | UMD | ~400 KB | Kapsam dışı (ileride değerlendirilebilir) |

Değerlendirme:

- Rapor motoru için PDF iki katmanlıdır: (1) **native print görünümü** — HTML + CSS paged media ile tarayıcının kendi PDF yazıcısı, sıfır bağımlılık, en iyi tipografi; (2) **pdfmake** — programatik PDF indirme, sayfa altlığında sayfa numarası, tablo başlığı tekrarı (`headerRows`), sayfa kesme kontrolü. pdfmake'in bildirimsel belge tanımı bizim JSON rapor tanımımızdan doğrudan türetilir.
- ExcelJS sayısal tipleri, `numFmt` hücre formatlarını, formülleri ve toplam satırlarını korur; şartnamenin Excel gereksinimlerini karşılar. SheetJS CE'nin güncellik ve stil kısıtları nedeniyle reddedildi.
- Export modülleri yalnızca export anında dinamik `import()` ile yüklenir.

**Karar: pdfmake 0.3.16 + native print; ExcelJS 4.4.0.**

## 6. Dokümantasyon

| Araç | Sürüm | Lisans | Node gerektirir | Not |
|---|---|---|---|---|
| VitePress | 1.6.4 | MIT | Evet | Vue tabanlı |
| Docusaurus | 3.10.2 | MIT | Evet | React tabanlı |
| Nextra | 4.6.1 | MIT | Evet | Next.js tabanlı |
| Özel statik HTML | - | - | Hayır | Codlook Chart bileşenleriyle inşa edilir |

**Karar: Özel statik HTML.** Hem Node kısıtı hem de şartnamenin "dokümantasyon kendi kütüphanemizle yapılmalı" şartı bunu zorunlu kılar. Arama, kenar çubuğu, breadcrumb, canlı JSON editörü ve örnek galerisi Codlook Chart bileşenleri ve küçük bir portal betiğiyle yapılır.

## 7. Geliştirme Araçları

| Araç | Sürüm | Lisans | Rol |
|---|---|---|---|
| Deno | 2.9.10 | MIT | test, lint, fmt, JSDoc tip denetimi (`deno check`), vendor senkronizasyonu, yerel statik sunucu, paket boyutu ölçümü |

Deno tek binary'dir, `node_modules` oluşturmaz, çalışma zamanında gerekmez. İleride minify istenirse `esbuild` tek binary olarak eklenebilir; mimariyi etkilemez.

## 8. Seçim Özeti

| Alan | Seçim | Sürüm | Lisans |
|---|---|---|---|
| Grafik | Apache ECharts | 6.1.0 | Apache-2.0 |
| DataGrid | Codlook Chart (kendi) | - | MIT |
| Harita | Leaflet + markercluster + heat | 1.9.4 / 1.5.3 / 1.0.1 | BSD-2 / MIT / BSD-2 |
| Choropleth (tile'sız) | ECharts geo | 6.1.0 | Apache-2.0 |
| Finans | decimal.js | 10.6.0 | MIT |
| PDF | native print + pdfmake | 0.3.16 | MIT |
| Excel | ExcelJS | 4.4.0 | MIT |
| CSV/JSON/HTML/PNG/SVG | Codlook Chart (kendi) + ECharts export | - | MIT |
| Dokümantasyon | Statik HTML (Codlook Chart ile) | - | MIT |
| Geliştirme | Deno | 2.9.10 | MIT |
