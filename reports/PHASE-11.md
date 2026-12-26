# PHASE 11 – Testing & Optimization

Tarih: 25.12.2026 · Durum: tamamlandı · Önceki faz: [PHASE-10.md](PHASE-10.md) · Benchmark raporu:
[BENCHMARKS.md](BENCHMARKS.md)

## 1. Yapılan işler

Bu fazın amacı iki yönlüydü: (a) promt.md §17'deki test stratejisinin eksik katmanlarını
(entegrasyon, uçtan uca, güvenlik, görsel regresyon) gerçek testlerle kapatmak; (b) performansı
tahminle değil ölçümle ele almak: önce benchmark, sonra değişiklik, sonra yeniden ölçüm. Yeni
testler yazılırken kütüphanede **dokuz gerçek hata** bulundu ve kapatıldı (bkz. §1.4); bu, "test
edilmemiş özellik bitmiş sayılmaz" ilkesinin somut karşılığıdır.

### 1.1 Test paketi

| Katman              | Dosya                                                              | İçerik                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Güvenlik – XSS      | `tests/security/xss.browser.test.js`                               | 43 yüklük korpus (olay nitelikleri, `javascript:`/`data:text/html`, SVG/MathML, `srcdoc`, `<base>`/`<meta>`, bölünmüş etiketler, şablon kaçışları). Canary `window.__xss()`; yük `sanitizeHtml`'den, `text`/`html`/`stat`/`table` bileşenlerinden, **grafik tooltip'inden** (`showTip` tetiklenir), rapor DOM ve HTML export'undan, dashboard filtre/başlıklarından geçer. Sonuç DOM olarak yargılanır: tehlikeli etiket/nitelik yok, canary 0 |
| Güvenlik – ifadeler | `tests/security/expressions.test.js`                               | JS yapıları (`eval`, `Function`, `import`, `this`, `constructor`, atama, `=>`, şablon dizgesi…) ayrıştırma hatası ya da bilinmeyen fonksiyon; prototip zinciri/global aramalar `null`; nesne literalinde kirli anahtarlar düşer; 20.000 parantez ve 5.000 terimlik zincir `CodlookChartError` (RangeError yok); 100k karakterlik dizge sorunsuz                                                                                                   |
| Güvenlik – URL      | `tests/security/urls.test.js`                                      | Tüm tehlikeli şemalar, `svg+xml` veri URL'leri, `blob:`/`about:`/`chrome:`/`ftp:`/`ws:`; `assertRequestUrl` yolu `$.datasource.url`                                                                                                                                                                                                                                                                                                            |
| Güvenlik – kirlilik | `tests/security/pollution.test.js`                                 | `__proto__`/`constructor`/`prototype` JSON yükleri `prepareSpecSync` ve veri hattından geçer; `polluted()` canary ile `Object.prototype` temiz; `aggregate` çıktısında kirli `as` reddedilir                                                                                                                                                                                                                                                   |
| Güvenlik – bozuk    | `tests/security/malformed.test.js`                                 | `null`/`undefined`/dizge/dizi spec, boş tür, bilinmeyen sürüm (`UNSUPPORTED_VERSION`), `"x"` sürüm (`SCHEMA_INVALID`), yanlış tipli `page`/`id`, BOM, derin iç içe yapı; girdi değiştirilmez                                                                                                                                                                                                                                                   |
| Mimari              | `tests/core/architecture.test.js`                                  | Her `src/<motor>/` dosyası yalnızca `core/` ve kendi klasörünü içe aktarır, `core` yalnızca `core`'u; çıplak belirteç yok; `src/index.js` motorları `() => import()` ile yükler; `eval`/`new Function`/`innerHTML=`/`document.write` yok; her kayıtlı bileşenin şeması ve >10 karakter açıklaması var                                                                                                                                          |
| Paylaşımlı istek    | `tests/core/shared.test.js`                                        | Bir katılımcının iptali diğerlerini düşürmez, iş son katılımcı ayrılınca iptal edilir; adlandırılmış kaynak üç bileşen için tek istek; iptal edilmiş önbellek girdisi devredilmez                                                                                                                                                                                                                                                              |
| Entegrasyon         | `tests/integration/flows.browser.test.js`                          | Sahte API ile: REST (sayfalama `all`) → rapor içinde tablo → CSV (>300 satır) ve XLSX (ExcelJS ile geri okunur); GraphQL `regions` → grafik + stat + tablo **tek istekle**; dashboard + adlandırılmış REST kaynağı + `{{ filters.region }}` → `setFilters` ile yeniden çekme, chip, temizleme; rapor + grafik + tablo → `exportModel` (grafik PNG), PDF (`%PDF-`, >20 KB), XLSX (ilk değer ve `SUBTOTAL`/`SUM` formülü)                        |
| Uçtan uca           | aynı dosya                                                         | Designer: `loadSample` → `addComponent("heading"/"table"/"stat")` → `setField` → undo/redo → `export("spec")` → belge bağımsız render → HTML/PDF/XLSX (son örnek satır çalışma kitabında)                                                                                                                                                                                                                                                      |
| Görsel regresyon    | `tests/visual/visual.browser.test.js`, `baselines.js`              | 4 grafik (bar, area, donut, gelir-gider ön ayarı) gerçek PNG export'unun 32×18 gri küçük resmi ile (ortalama fark ≤ 6, çok değişen piksel ≤ %3); gruplu tablo, KPI dashboard'u, temel rapor normalize DOM yapısının FNV-1a özeti ile (tam eşleşme). `?visual=record` ile baseline kaydı; baseline yoksa test **düşer**                                                                                                                         |
| Birim (yeni)        | `tests/datasource/graphql.test.js`, `tests/datagrid/model.test.js` | GraphQL `mapping.items` `data`'ya göreli; sayfalanmış sonucun export'u tüm satırları taşır                                                                                                                                                                                                                                                                                                                                                     |

Ayrıca `deno task coverage` (Deno kapsamı, `src/`), `deno task audit` (OSV `querybatch`, npm
ekosistemi, manifest sürümleri) görevleri ve `deno task size` için gzip sütunu eklendi.

### 1.2 Benchmark altyapısı

- `benchmarks/pipeline.html`: DOM'suz saf veri hattı ölçümü, 100k ve 1M üretilmiş satır, 10
  senaryo + finance yüklüyken Decimal aggregate/group; 3 tekrarın medyanı, `performance.memory` heap
  farkı.
- `benchmarks/index.html`: tüm benchmark sayfalarını sırayla iframe'de açar, `runBenchmark()`
  çağırır, tablo + Markdown + JSON üretir (`window.__benchmarkReport`).
- `reports/BENCHMARKS.md` ve `benchmarks/results/2026-12-25.json`: bu fazın tam koşusu (görünür
  sekme, Chromium 156, Windows 11). Spesifikasyondaki her senaryo (1k/10k/100k tablo, 1M veri
  işleme, 10k/100k nokta, 10k marker, çok bileşenli dashboard, büyük finansal rapor + PDF + Excel,
  bundle boyutu) karşılanır.

### 1.3 Ölçüme dayalı optimizasyon (veri hattı)

Önce `pipeline.html` ile 1M satırlık temel ölçüm alındı, sonra her değişiklik Deno mikro-benchmark'ı
ve tarayıcıda yeniden ölçümle doğrulandı. Bir deneme (Uint32Array indeks sıralaması) metin
sıralamasını %79 yavaşlattığı için geri alınıp düz dizi indeksine çevrildi; bu da ölçümle seçildi.

| Değişiklik                                                                                                         | Dosya                                                  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `layeredScope([satır, kapsam], { row, index, rows })`: satır başına kapsam nesnesi kopyalamak yerine zincir arama  | `core/expression/evaluator.js`, `core/data/compute.js` |
| Filtrelerde ifade bir kez derlenir; `eq` karşılaştırma değeri önceden katlanır; `search` yalnızca dizgeleri katlar | `core/data/filter.js`                                  |
| Sıralama: kolon anahtar dizileri + indeks dizisi, sarmalayıcı nesne yok                                            | `core/data/sort.js`                                    |
| Tek geçişli sum/avg/min/max; alan sütunu toplayıcılar arasında paylaşılır                                          | `core/data/aggregate.js`                               |
| Decimal toplayıcılarda tek geçiş                                                                                   | `finance/aggregators.js`                               |
| `setFilters` ağacı yeniden çizmez; bileşenler `filters` olayıyla kendileri yeniden çeker/hesaplar                  | `core/render.js`, `core/context.js` (`settle()`)       |

| Senaryo (1M satır)       | Önce (ms) | Sonra (ms) | Değişim |
| ------------------------ | --------- | ---------- | ------- |
| compute (2 alan)         | 1557      | 662        | −57 %   |
| filter (ifade)           | 345       | 152        | −56 %   |
| search (tüm alanlar)     | 836       | 626        | −25 %   |
| sort (sayı)              | 2862      | 961        | −66 %   |
| sort (metin tr, 2 kolon) | 1372      | 1127       | −18 %   |
| group 2 seviye           | 974       | 550        | −44 %   |
| aggregate                | 276       | 62         | −78 %   |
| runPipeline              | 3810      | 1982       | −48 %   |
| runPipeline heap         | 162.7 MB  | 88.9 MB    | −45 %   |
| Decimal aggregate        | 1925      | 1127       | −41 %   |
| Decimal group            | 5618      | 2780       | −51 %   |

100k satırda tam hat 130 ms (önce ölçülmemişti; ilk ölçüm 151 ms → 129.5 ms).

### 1.4 Yeni testlerin bulduğu ve kapatılan hatalar

| # | Hata                                                                                                                                       | Düzeltme                                                                                                                      |
| - | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 1 | Grafik tooltip'lerinde (pie/donut/funnel, waterfall, candlestick) veri adı HTML'e kaçışsız gömülüyordu → kategori adıyla XSS               | `option-builder.js` `esc()`; dört formatter                                                                                   |
| 2 | `sanitizeHtml` `data:image/svg+xml` URL'lerine izin veriyordu (SVG içinde script)                                                          | `core/sanitize.js`: SVG veri URL'si asla kabul edilmez                                                                        |
| 3 | Tam sayı olmayan `version` ("x", 1.5) sessizce kabul ediliyordu                                                                            | `core/migrate.js`: `SCHEMA_INVALID` `$.version`                                                                               |
| 4 | 20.000 parantez ya da 5.000 terimlik `+` zinciri `RangeError` (çağrı yığını) veriyordu                                                     | `core/expression/parser.js`: `MAX_DEPTH = 200`, zincir sayacı → `EXPRESSION_SYNTAX`                                           |
| 5 | `aggregate` `as: "__proto__"` / `"constructor"` çıktı anahtarını kabul ediyordu                                                            | `core/data/aggregate.js`: `isSafeKey` → `UNSAFE_KEY`                                                                          |
| 6 | GraphQL `mapping.items: "regions"` (belgelenen biçim) 0 satır veriyordu; yol yük köküne göre çözülüyordu                                   | `datasource/graphql.js`: `data`'ya göreli yol (`total` dâhil)                                                                 |
| 7 | Sayfalanmış tablonun export'u (ve dolayısıyla rapor PDF/XLSX'i) yalnızca görünen sayfayı taşıyordu                                         | `datagrid/component.js` `exportModel`: `allRows`                                                                              |
| 8 | Adlandırılmış kaynağı paylaşan bileşenlerden biri yeniden çekerken/yok edilirken diğerleri `DATASOURCE_FAILED: signal is aborted` alıyordu | `core/shared.js` (sinyal başına katılım), `context.resolveData` iptal edilmiş girdiyi atar, `fetchSource` AbortError'ı sarmaz |
| 9 | `handle.setFilters` tüm ağacı yeniden çizip widget'ları yarıda yok ediyordu (8'i tetikleyen akış)                                          | `core/render.js`: olay tabanlı yeniden çekme + `ctx.settle()`                                                                 |

Ek olarak `dashboard/component.js`'in `datasource/http.js`'e doğrudan bağımlılığı (mimari testinin
yakaladığı tek sınır ihlali) `core/cache.js` kayıt defteriyle kaldırıldı.

## 2. Değişen dosyalar

**Yeni:** `benchmarks/index.html`, `benchmarks/pipeline.html`, `benchmarks/results/.gitkeep`,
`benchmarks/results/2026-12-25.json`, `reports/BENCHMARKS.md`, `reports/PHASE-11.md`,
`scripts/audit.js`, `src/core/cache.js`, `src/core/shared.js`, `tests/core/architecture.test.js`,
`tests/core/shared.test.js`,
`tests/security/{xss.browser,expressions,urls,pollution,malformed}.test.js`,
`tests/integration/flows.browser.test.js`, `tests/visual/{visual.browser.test,baselines}.js`.

**Değişen:** `src/core/{index,context,render,migrate,sanitize}.js`,
`src/core/expression/{evaluator,parser}.js`, `src/core/data/{compute,filter,sort,aggregate}.js`,
`src/charts/option-builder.js`, `src/datagrid/component.js`, `src/datasource/{http,graphql}.js`,
`src/dashboard/component.js`, `src/finance/aggregators.js`, `scripts/size.js`, `deno.json`
(`coverage`, `audit`), `.gitignore` (`.coverage/`, `benchmarks/results/*.json`),
`tests/manifest.js`, `tests/datasource/graphql.test.js`, `tests/datagrid/model.test.js`,
`ROADMAP.md`, `CHANGELOG.md`, `README.md`, `ARCHITECTURE.md` (§10, §11),
`docs/guides/{testing,performance,security}.md`.

## 3. Test sonuçları

| Paket                                   | Sonuç                                                                                                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deno task ci`                          | fmt:check ✓ · lint (152 dosya) ✓ · check (strict JSDoc) ✓ · test **203 geçti / 0 düştü** / 53 tarayıcıya ertelendi · vendor:verify ✓ · size ✓                                |
| Tarayıcı (`tests/index.html`, Chromium) | **256 geçti / 0 düştü** (23.4 s); görsel testler kayıt modunda değil, baseline'a karşı                                                                                       |
| `deno task audit`                       | 7 vendor paketi (echarts 6.1.0, leaflet 1.9.4, leaflet.markercluster 1.5.3, decimal.js 10.6.0, exceljs 4.4.0, pdfmake 0.3.16, Turkey-Maps-GeoJSON) – OSV'de bilinen açık yok |
| `deno task coverage` (yalnızca Deno)    | dal %83.5 · fonksiyon %57.2 · satır %68.5                                                                                                                                    |

Kapsam notu: `*/component.js` ve harita adaptörleri Deno'da %15–32 görünür çünkü DOM katmanı
tarayıcı paketinde test edilir ve o koşu ölçülmez; saf katmanlar (schema, expression, pipeline,
finance, datasource eşleme, designer model/forms, docs) %85–100 aralığındadır. Tarayıcı kapsamı için
bir ölçüm aracı yoktur; bu bir eksiklik olarak §4'te listelenmiştir.

Önceki faz sonu: Deno 176 / tarayıcı 219. Bu faz +27 Deno, +37 tarayıcı testi ekledi.

## 4. Eksikler ve bilinçli ertelemeler

- **Web Worker veri işleme:** ölçümler 100k satırda tam hattın 130 ms sürdüğünü gösteriyor; worker
  yalnızca 1M satırlık etkileşimli senaryoda (2 s) anlamlı. 1M satırın structured clone maliyeti
  ölçülmeden eklenmedi; ROADMAP'te ertelendi olarak işaretli.
- **Tarayıcı kapsamı ölçülmüyor:** Deno kapsamı DOM katmanını görmez. Chromium coverage API'siyle
  harness entegrasyonu PHASE 12 sonrası iş.
- **Görsel baseline'lar tek ortamda kaydedildi** (Windows/Chromium). Küçük resim toleransı yazı tipi
  farklarını büyük ölçüde emer ama başka bir ortamda yenileme gerekebilir; DOM özetleri ortam
  bağımsızdır.
- **Decimal toplayıcılar** 1M satırda hâlâ 1.1 s (aggregate) / 2.8 s (group): decimal.js'in nesne
  başına maliyeti. Satır sayısı 100k'yı aşan finansal raporlarda sunucu tarafı toplama önerilir;
  `performance.md`'ye not düşüldü.
- **Rapor PDF'i** 10k satırda 4.6 s (pdfmake, ana iş parçacığı). Worker'a taşınabilir; ölçüm var,
  uygulama PHASE 12 kapsamı dışı.
- **Bundle:** gzip toplam 244 KB, çekirdek 53 KB. Minifikasyon yok (derlemesiz dağıtım ilkesi);
  CDN/npm paketi için isteğe bağlı minified sürüm PHASE 12'de ele alınacak.

## 5. Performans

Tüm sayılar `reports/BENCHMARKS.md` içindedir; öne çıkanlar (Chromium 156, görünür sekme):

| Senaryo                                          | Sonuç                                     |
| ------------------------------------------------ | ----------------------------------------- |
| Tablo 100.000 satır ilk çizim / sıralama / arama | 333 / 148 / 150 ms, DOM'da 19 satır       |
| Veri hattı 1M satır (compute+filter+sort+group)  | 1982 ms, 89 MB                            |
| Grafik 100.000 nokta line / scatter              | 352 / 197 ms toplam                       |
| Harita 10.000 marker / küme / ısı 50k            | 103 / 268 / 157 ms                        |
| Dashboard 48 bileşen → hazır                     | 950 ms; filtre değişimi 24 bileşen 558 ms |
| Rapor 10.000 satır PDF / XLSX                    | 4570 ms, 1.4 MB / 702 ms, 381 KB          |
| Kaynak boyutu                                    | 821 KB ham / 244 KB gzip (vendor hariç)   |

## 6. Sonraki faz: PHASE 12 – Release

1. Son denetim: `deno task ci` + tarayıcı paketi + `audit` yeşil; LICENSE-AUDIT güncel.
2. Sürüm: `VERSION` → `0.1.0`, CHANGELOG `[0.1.0]` bölümü, git etiketi.
3. Dağıtım: npm paketi (`package.json` `exports`, `files`), CDN kullanımı (`vendor/` ile birlikte
   statik kopya), isteğe bağlı minified derleme ve bütünlük (SRI) özetleri.
4. GitHub Actions iş akışı (`deno task ci`), sürüm notları, katkı/sorun şablonları.
5. Dokümantasyon portalında sürüm seçici ve "Sürüm notları" sayfasının CHANGELOG'dan beslenmesi.
