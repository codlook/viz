# Benchmark sonuçları

Tarih: 2026-12-25 · Tarayıcı: Chromium 156 (Claude masaüstü tarayıcı bölmesi), Windows 11, görünür
sekme · Koşucu: `benchmarks/index.html` → `runAll()` · Ham veri:
`benchmarks/results/2026-12-25.json`

Her değer gerçek ölçümdür (`performance.now()`), tahmini değer yoktur. Süreler ms; `heap`/`heapMb`
sütunları `performance.memory.usedJSHeapSize` farkıdır (negatif değer: ölçüm sırasında GC çalıştı,
bu yüzden bellek sütunu yalnızca büyüklük sırası için anlamlıdır). Tekrar kuralı: veri hattı 3
tekrarın medyanı; diğer sayfalar ilgili benchmark sayfasında belirtilir. Sonuçlar makineye bağlıdır;
karşılaştırma için aynı makinede önce/sonra ölçülmelidir.

## Kapsam (promt.md §16 ile eşleme)

| Spesifikasyon maddesi                | Sayfa            | Satır         |
| ------------------------------------ | ---------------- | ------------- |
| 1.000 / 10.000 / 100.000 satır tablo | `datagrid.html`  | DataGrid      |
| 1.000.000 satır veri işleme          | `pipeline.html`  | Veri hattı    |
| 10.000 / 100.000 nokta grafik        | `charts.html`    | Chart Engine  |
| 10.000 marker harita                 | `maps.html`      | Map Engine    |
| Çok bileşenli dashboard              | `dashboard.html` | Dashboard     |
| Büyük finansal rapor + PDF + Excel   | `reports.html`   | Report Engine |
| Bundle boyutu                        | `deno task size` | Kaynak boyutu |

## Veri hattı (saf, 100k / 1M satır) (`benchmarks/pipeline.html`)

| scenario                                       | rows      | ms     | result                | heapMb |
| ---------------------------------------------- | --------- | ------ | --------------------- | ------ |
| compute (2 alan, ifade)                        | 100.000   | 58.7   | 100000 satır          | 3.8    |
| filter (alan, gte)                             | 100.000   | 10.8   | 50019 satır           | 0      |
| filter (ifade && ==)                           | 100.000   | 26.3   | 9911 satır            | 17.8   |
| filter (in, 3 değer)                           | 100.000   | 20.8   | 37500 satır           | -14.9  |
| search (tüm alanlar)                           | 100.000   | 74.9   | 20172 satır           | -10.5  |
| sort (sayı, desc)                              | 100.000   | 67.5   | 9999.8                | -8.4   |
| sort (metin tr, 2 kolon)                       | 100.000   | 116.1  | Ankara                | 3.9    |
| group 2 seviye + sum/avg/count                 | 100.000   | 38.5   | 5 grup                | -36.7  |
| aggregate (sum/avg/count)                      | 100.000   | 6.6    | 500.123.233           | 0      |
| runPipeline (compute+filter+sort+group+totals) | 100.000   | 129.5  | 60078 satır / 5 grup  | 26.1   |
| compute (2 alan, ifade)                        | 1.000.000 | 662.4  | 1000000 satır         | -1.6   |
| filter (alan, gte)                             | 1.000.000 | 69.6   | 500458 satır          | -17.0  |
| filter (ifade && ==)                           | 1.000.000 | 152.2  | 99708 satır           | -7.4   |
| filter (in, 3 değer)                           | 1.000.000 | 85.4   | 375000 satır          | 17.2   |
| search (tüm alanlar)                           | 1.000.000 | 626.2  | 200211 satır          | 21.5   |
| sort (sayı, desc)                              | 1.000.000 | 961.2  | 10000.0               | 18.9   |
| sort (metin tr, 2 kolon)                       | 1.000.000 | 1126.9 | Ankara                | 15.3   |
| group 2 seviye + sum/avg/count                 | 1.000.000 | 550.1  | 5 grup                | 11.6   |
| aggregate (sum/avg/count)                      | 1.000.000 | 62     | 5.001.998.062         | 9.8    |
| runPipeline (compute+filter+sort+group+totals) | 1.000.000 | 1982.2 | 599915 satır / 5 grup | 88.9   |
| aggregate sum/avg (Decimal, finance yüklü)     | 1.000.000 | 1127.2 | 4997971042.97         | 70.0   |
| group 2 seviye (Decimal, finance yüklü)        | 1.000.000 | 2779.6 | 5 grup                | 101.0  |

### Optimizasyon öncesi / sonrası (1M satır, aynı makine, aynı sayfa)

| Senaryo                     | Önce (ms) | Sonra (ms) | Değişim |
| --------------------------- | --------- | ---------- | ------- |
| compute (2 alan)            | 1557      | 662        | −57 %   |
| filter (ifade)              | 345       | 152        | −56 %   |
| search (tüm alanlar)        | 836       | 626        | −25 %   |
| sort (sayı)                 | 2862      | 961        | −66 %   |
| sort (metin tr, 2 kolon)    | 1372      | 1127       | −18 %   |
| group 2 seviye              | 974       | 550        | −44 %   |
| aggregate                   | 276       | 62         | −78 %   |
| runPipeline                 | 3810      | 1982       | −48 %   |
| runPipeline bellek (heap)   | 162.7 MB  | 88.9 MB    | −45 %   |
| Decimal aggregate (finance) | 1925      | 1127       | −41 %   |
| Decimal group (finance)     | 5618      | 2780       | −51 %   |

Yapılanlar: katmanlı ifade kapsamı (`layeredScope`, satır başına nesne kopyalamak yerine zincir
arama), filtrelerde derlenmiş ifade + katlanmış karşılaştırma değeri, sıralamada kolon anahtar
dizileri ve indeks sıralaması (sarmalayıcı nesne yok), tek geçişli sum/avg/min/max ve alan sütunu
önbelleği, Decimal toplayıcılarda tek geçiş. Ayrıntı: `reports/PHASE-11.md`.

## DataGrid (1k / 10k / 100k satır) (`benchmarks/datagrid.html`)

| rows    | first | domRows | sort  | filter | search | scroll | group | heap  |
| ------- | ----- | ------- | ----- | ------ | ------ | ------ | ----- | ----- |
| 1.000   | 7.6   | 19      | 6.3   | 5.8    | 7.2    | 1.8    | 9.7   | 419.8 |
| 10.000  | 42.7  | 19      | 13    | 6.8    | 13.2   | 2.2    | 36.5  | 432.2 |
| 100.000 | 332.9 | 19      | 148.2 | 62.8   | 150.1  | 1.6    | 415.6 | 581.3 |

`domRows`: sanal kaydırma sayesinde DOM'daki satır sayısı veri boyutundan bağımsızdır. `heap` bu
sayfada toplam kullanılan heap'tir (MB), fark değildir.

## Chart Engine (1k–100k nokta) (`benchmarks/charts.html`)

| name                           | rows    | option | render | paint | total | heap  |
| ------------------------------ | ------- | ------ | ------ | ----- | ----- | ----- |
| line 1.000                     | 1.000   | 0.8    | 22.4   | 23.7  | 46.1  | 573.5 |
| line 10.000                    | 10.000  | 3.2    | 34.9   | 15.6  | 56.6  | 573.3 |
| line 100.000                   | 100.000 | 51.1   | 226.7  | 77.9  | 352.4 | 243.6 |
| line 100.000 (kategori ekseni) | 100.000 | 58.2   | 271.9  | 96.2  | 432.5 | 379.1 |
| bar 10.000                     | 10.000  | 9      | 24     | 57.8  | 90.8  | 369.5 |
| scatter 10.000                 | 10.000  | 0.8    | 37.8   | 9.5   | 48.7  | 387.3 |
| scatter 100.000                | 100.000 | 8.2    | 179.6  | 9     | 196.6 | 220.0 |
| stacked column 20 seri x 500   | 10.000  | 24.3   | 553.9  | 106.3 | 684.5 | 343.6 |

## Map Engine (10k marker) (`benchmarks/maps.html`)

| scenario                | rows   | render | export |
| ----------------------- | ------ | ------ | ------ |
| markers (canvas)        | 1.000  | 18.9   | 44.7   |
| markers (canvas)        | 10.000 | 103.2  | 51.7   |
| cluster                 | 10.000 | 267.7  | 22.6   |
| heat                    | 10.000 | 50.9   | 71.7   |
| heat                    | 50.000 | 156.9  | 70.4   |
| choropleth TR (81 il)   | 10.000 | 33     | 41.4   |
| choropleth TR (echarts) | 10.000 | 41.9   | 80.1   |

## Financial Engine (`benchmarks/finance.html`)

| rows    | numSum | decSum | pipeNum | pipeDec | invoice | running | aging | heap  |
| ------- | ------ | ------ | ------- | ------- | ------- | ------- | ----- | ----- |
| 1.000   | 0.2    | 1.2    | 1.7     | 6.6     | 16.1    | 2.4     | 1.3   | 288.4 |
| 10.000  | 1.2    | 9.3    | 5.8     | 51.2    | 95.7    | 12.5    | 10.3  | 302.5 |
| 100.000 | 6.3    | 66.5   | 79.9    | 458.4   | 906.8   | 111     | 132.6 | 369.6 |

## Report Engine + PDF/Excel (`benchmarks/reports.html`)

| rows   | renderMs | modelMs | htmlMs | htmlKb | pdfMs  | pdfKb  | xlsxMs | xlsxKb | modelKb |
| ------ | -------- | ------- | ------ | ------ | ------ | ------ | ------ | ------ | ------- |
| 1.000  | 37.2     | 78.7    | 18     | 161.5  | 732    | 169.6  | 117    | 48.1   | 1062.7  |
| 1.000  | 9.5      | 53.4    | 21.2   | 162.3  | 585.1  | 170.6  | 74.3   | 48.4   | 1063.2  |
| 5.000  | 37.5     | 211     | 70.3   | 773.8  | 2548.9 | 731.2  | 319.8  | 197.3  | 5168.7  |
| 10.000 | 61.5     | 391.5   | 175.5  | 1538.3 | 4570.1 | 1431.2 | 701.8  | 380.6  | 10300.8 |

İlk 1.000 satırlık ölçüm ısınma turudur (pdfmake ve ExcelJS tembel yüklenir); ikinci satır sıcak
değerdir. PDF süresi doğrusal büyür (10k satır ≈ 4.6 s); büyük raporlar için Excel/CSV önerilir.

## Dashboard (çok bileşenli) (`benchmarks/dashboard.html`)

| scenario                                                    | size                    | ms     |
| ----------------------------------------------------------- | ----------------------- | ------ |
| dashboard render → ready (stat+chart, 10k satır)            | 12 bileşen              | 274.6  |
| dashboard render → ready (stat+chart, 10k satır)            | 24 bileşen              | 561.6  |
| dashboard render → ready (stat+chart, 10k satır)            | 48 bileşen              | 950.3  |
| filtre değişimi → tüm bileşenler yeniden hesap              | 24 bileşen × 10k satır  | 557.6  |
| enjekte filtre maliyeti (3 filtre, saf pipeline)            | 10k satır               | 9.5    |
| yerleşim: moveWidget + compact                              | 200 bileşen × 50 taşıma | 1847.1 |
| REST sayfalama (sahte fetch, 100 sayfa × 100 satır, eşleme) | 10k satır               | 30.6   |

## Designer (`benchmarks/designer.html`)

| scenario                                                                | size                        | ms    |
| ----------------------------------------------------------------------- | --------------------------- | ----- |
| model: insertNode ardışık                                               | 500 düğüm                   | 0.7   |
| model: moveNode + patchNode                                             | 500 düğümde 200 işlem       | 1.5   |
| history: push/undo/redo                                                 | 300 adım, 500 düğümlü belge | 0.7   |
| forms: formForNode (chart + table şeması)                               | 200 çağrı                   | 11.6  |
| designer render → tüm yapraklar hazır (rapor tuvali, 1.000 satır örnek) | 12 bileşen                  | 94    |
| designer render → tüm yapraklar hazır (rapor tuvali, 1.000 satır örnek) | 36 bileşen                  | 234.3 |
| özellik değişimi → tuval yenileme (önbellekli yapraklar)                | 36 bileşen, 1 düğüm değişti | 114.5 |
| JSON uygula (dashboard, doğrulama + tuval)                              | 60 widget                   | 96.6  |

## Dokümantasyon portalı (`benchmarks/docs.html`)

| scenario                                           | size                 | ms   |
| -------------------------------------------------- | -------------------- | ---- |
| markdown ayrıştırma (tüm sayfalar)                 | 30 sayfa, 193 KB     | 9.1  |
| markdown → DOM (tüm sayfalar, canlı bloklar hariç) | 30 sayfa             | 14.9 |
| arama dizini oluşturma                             | 30 sayfa             | 25.8 |
| arama sorgusu                                      | 268 bölüm × 50 sorgu | 41.3 |
| sayfa geçişi → içerik hazır                        | json-configuration   | 45.6 |
| sayfa geçişi → içerik hazır                        | chart-engine         | 82.9 |
| sayfa geçişi → içerik hazır                        | api-reference        | 103  |

## Kaynak boyutu (`deno task size`, sıkıştırmasız / gzip)

| Grup       | Ham (KB)  | gzip (KB) |
| ---------- | --------- | --------- |
| core       | 158.8     | 52.9      |
| charts     | 59.3      | 16.6      |
| datagrid   | 98.1      | 25.9      |
| finance    | 58.8      | 19.4      |
| reports    | 71.1      | 22.9      |
| maps       | 81.0      | 25.2      |
| datasource | 51.2      | 17.2      |
| dashboard  | 74.1      | 19.9      |
| designer   | 168.1     | 43.8      |
| index.js   | 0.9       | 0.3       |
| **toplam** | **821.4** | **244.2** |

Vendor kütüphaneleri (ECharts, Leaflet, decimal.js, ExcelJS, pdfmake) bu tabloya dâhil değildir;
yalnızca ilgili bileşen ilk kez kullanıldığında yüklenirler (`vendor/manifest.json`).
