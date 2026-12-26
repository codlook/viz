# Faz Raporu: PHASE 3 (Chart Engine)

Tarih: 2026-12-24

## 1. Yapılan İşler

- **ECharts 6.1.0 tembel yükleme.** `src/charts/index.js` ECharts'ı `src/core/vendor.js` üzerinden
  hesaplanmış URL ile dinamik import eder; grafik olmayan sayfalar 1 MB'lık kütüphaneyi hiç
  indirmez. Tip denetimi minify edilmiş vendor koduna inmez.
- **Saf option dönüştürücü.** `buildOption(spec, rows, env)` DOM'suz, ECharts import'suz saf bir
  fonksiyondur; bu sayede 12 Deno birim testiyle doğrulanır. Spec uzun format (`seriesField`), çoklu
  `series`, `yFields`, `aggregate`, `stacked`/`percentStacked`, `yAxes` (çoklu Y),
  `thresholds`/`referenceLines` (markLine), `bands` (markArea), `dataZoom`, `labels`, `gradient`,
  `colorField`, `echarts` kaçış kapısı (güvenli derin birleştirme) destekler.
- **17 grafik türü:** line, area, bar, column, hbar, pie, donut, scatter, bubble, radar, funnel,
  gauge, treemap, heatmap, waterfall, sankey, candlestick.
- **7 finansal ön ayar:** income-expense, collection-payment, debit-credit (yürüyen bakiye),
  cash-flow (kümülatif, çift eksen), profit-loss, balance (sıfır çizgisi + eksi bölge bandı),
  budget-actual (sapma %). Ön ayarlar `spec`'i türetir, kullanıcı alanları ezer.
- **Etkileşim:** `drillDown.levels` ile breadcrumb'lı drill down/up, `click`/`drill` olayları,
  `dataZoom` (slider/inside), axis tooltip + crosshair, legend konumu, ResizeObserver ile
  responsive.
- **Export:** `handle.export("png" | "svg" | "option")`. SVG için ekran dışı ikinci bir SVG-renderer
  örneği kullanılır.
- **Büyük veri modu:** `largeThreshold` (varsayılan 10.000) üzerinde line → `sampling: "lttb"`,
  bar/scatter → `large: true`, animasyon kapalı. Line/area grafiklerde sayısal x değerleri için
  otomatik `value`, tarih değerleri için `time` ekseni seçilir (kategori ekseni için
  `xAxisType: "category"`).
- **Tema:** Codlook Chart teması `toEChartsTheme` ile ECharts temasına çevrilir; koyu temada metin,
  eksen, split line ve palet uyumlu.
- **Örnek galerisi:** `examples/charts.html` 24 spec (17 tür + 6 ön ayar + drill down) ve koyu/açık
  tema anahtarı.
- **Benchmark sayfası:** `benchmarks/charts.html` (aşağıdaki ölçümler).

### Bu fazda düzeltilen hatalar

- ECharts 6, line/area serilerinde parçalı `visualMap` ile
  `Cannot read properties of undefined (reading 'coord')` hatası veriyor (bağımsız test ile
  ECharts'ın kendisinde doğrulandı). `balance` ön ayarı artık seriyi yeniden boyamak yerine `bands`
  (markArea) ile eksi bölgeyi gölgeler.
- Waterfall'da görünmez `base` serisi lejantta listeleniyordu; gizlendi.
- Çocuk bileşenler üst kapsayıcının `totals`/`groups` kapsamını görmüyordu; `Component.parent` ve
  kalıtımlı `scope()` eklendi.

## 2. Değişen Dosyalar

Yeni: `src/charts/{index,component,option-builder,presets,schema,theme}.js`, `src/core/vendor.js`,
`tests/charts/option-builder.test.js`, `tests/charts/chart.browser.test.js`, `examples/charts.html`,
`benchmarks/charts.html`, `reports/PHASE-03.md`.

Değişen: `src/index.js` (tembel `chart` kaydı), `src/core/component.js`, `src/core/render.js`
(parent kapsamı), `src/core/index.js`, `tests/manifest.js`, `tests/core/render.browser.test.js`,
`scripts/size.js` (çekirdek bütçesi 200 KB), `deno.json`.

## 3. Test Sonuçları

| Ortam                                       | Sonuç                                                           |
| ------------------------------------------- | --------------------------------------------------------------- |
| `deno task test`                            | 56 geçti, 0 başarısız, 11 atlandı (DOM gerektiren)              |
| `tests/index.html` (Chromium 156, tarayıcı) | 67 geçti, 0 başarısız (818 ms)                                  |
| `deno task check` (strict JSDoc)            | 63 dosya, hata yok                                              |
| `deno lint`                                 | 63 dosya, hata yok                                              |
| `examples/charts.html`                      | 24 / 24 grafik çizildi, konsolda hata yok; koyu tema doğrulandı |

Tarayıcı testleri: ECharts ile çizim + PNG/SVG/option export, drill down + breadcrumb + `drill`
olayı, boş veri durumu + koyu tema. Deno testleri: seri çözümleme, kategori başına toplama, uzun
format/stacked/percent, line/area seçenekleri (smooth, gradient, thresholds, dataZoom, çoklu eksen),
hbar/scatter/bubble, pie/donut/funnel, radar/gauge/treemap/heatmap/sankey/candlestick/waterfall,
büyük veri modu, `echarts` kaçış kapısında güvenli birleştirme, ön ayarlar ve yürüyen bakiye, tema
eşlemesi, x ekseni otomatik tespiti.

## 4. Performans (gerçek ölçüm)

Ortam: Windows 11, Chromium 156 (Claude uygulaması tarayıcı paneli), `benchmarks/charts.html`, her
senaryo 3 tekrar, medyan. Option = `buildOption`; Render→ready = `render()` çağrısından
`handle.ready` çözülene kadar (ECharts `setOption` dahil); Paint = `getDataURL` ile zorunlu tam
tuval çizimi.

| Senaryo                       |   Satır | Option (ms) | Render→ready (ms) | Paint (ms) | Toplam (ms) | JS heap (MB) |
| ----------------------------- | ------: | ----------: | ----------------: | ---------: | ----------: | -----------: |
| line                          |   1.000 |         1,5 |              19,8 |       12,0 |        32,9 |         16,7 |
| line                          |  10.000 |         4,1 |              17,3 |        9,7 |        30,1 |         22,2 |
| line (value ekseni, lttb)     | 100.000 |        37,5 |             107,8 |       49,8 |       194,1 |        121,7 |
| line (kategori ekseni)        | 100.000 |        47,7 |             113,1 |       50,4 |       205,8 |        135,2 |
| bar                           |  10.000 |         2,9 |              15,3 |       28,9 |        57,2 |        155,5 |
| scatter                       |  10.000 |         0,8 |              13,0 |        6,3 |        22,4 |         55,5 |
| scatter (large)               | 100.000 |         5,7 |              80,1 |       6,1* |        91,6 |        123,1 |
| stacked column, 20 seri × 500 |  10.000 |        14,2 |             258,0 |       50,3 |       322,5 |        198,5 |

\* `large: true` modunda ECharts tuvali kademeli (progressive) çizer; `getDataURL` o ana kadar
çizilmiş katmanı alır, bu yüzden scatter 100k için Paint değeri tam çizim maliyetini göstermez.

Bu fazın hedefi olan 10.000 nokta 100 ms altında, 100.000 nokta ise option + setOption + tam çizim
ile 200 ms civarında. Veri hattı (100k satır doğrulama + klonlama) ayrıca ~27 ms (assertNoPollution
15 ms, cloneJson 12 ms).

Not: Kare tabanlı (requestAnimationFrame) ölçüm yapılmadı; tarayıcı paneli arka plandayken kareler 1
saniyeye kısıldığı için ilk denemede yanıltıcı ~1.000 ms değerler alındı ve ölçüm yöntemi yukarıdaki
senkron yönteme çevrildi. Sayfadaki "Çalıştır" düğmesiyle görünür sekmede tekrar ölçülebilir.

## 5. Eksikler ve Notlar

- Stacked bar `large` modunu kullanamaz (ECharts kısıtı); 20 seri × 500 kategori 258 ms. Daha büyük
  stacked veri için önerilen yol `aggregate` ile kategori sayısını düşürmek.
- Kademeli çizimin kare süreleri ve 1.000.000 nokta senaryosu ölçülmedi (Faz 11'de görünür sekmede
  ölçülecek).
- Görsel regresyon testi yok (Faz 11).
- `candlestick` için hacim alt grafiği ve teknik göstergeler (MA vb.) kapsam dışı bırakıldı.
- Ön ayarlarda para değerleri Number ile toplanır; decimal doğruluk Faz 5'te toplayıcı değişimiyle
  gelecek.
- Hiçbir commit yapılmadı.

## 6. Sonraki Faz

PHASE 4 – DataGrid: sanal kaydırma (1k/10k/100k satır ölçümü), kolon
boyutlandırma/sıralama/gizleme/dondurma, filtre + global arama + sayfalama, gruplama/alt
toplam/genel toplam (çekirdek veri hattı üzerinde), seçim, düzenleme, kopyala/yapıştır, koşullu
biçimlendirme, master-detail, finansal kolon tipleri.
