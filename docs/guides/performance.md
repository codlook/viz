# Performans

Bu sayfadaki her sayı gerçek bir ölçümdür: `benchmarks/*.html` sayfalarında `runBenchmark()` ile
üretilir ve faz raporlarına (`reports/PHASE-*.md`) yazılır. Tahmini değer yoktur. Ölçüm ortamı:
Chromium, görünür sekme, 3 tekrarın medyanı; satır sayıları ve senaryolar tablolarda belirtilir.

## Strateji

- **Tembel yükleme:** motorlar ve vendor kütüphaneleri yalnızca ilk kullanımda indirilir; grafik
  içermeyen bir sayfa ECharts'ı hiç yüklemez.
- **Tek veri hattı:** filtre/hesap/gruplama saf fonksiyonlardır, bileşenden bağımsız ölçülür ve
  optimize edilir.
- **Sanal kaydırma:** tablo yalnızca görünür satırları DOM'a yazar.
- **Canvas:** haritada işaretçiler `circleMarker`, ısı katmanı kendi canvas'ı; grafiklerde büyük
  serilerde ECharts "large" modu.
- **Paylaşımlı veri:** dashboard ve raporlarda adlandırılmış kaynaklar tek istek paylaşır; aynı
  istekler tekilleştirilir, TTL önbellek vardır.
- **Önbellekli yapraklar:** Designer tuvali yalnızca değişen düğümleri yeniden çizer.

## Ölçümler

Tüm sayfaların son koşusu tek yerde toplanır: `reports/BENCHMARKS.md` (koşucu:
`benchmarks/index.html`, ham veri `benchmarks/results/`). Aşağıdaki tablolar aynı ölçümlerden
alınmıştır.

### Veri hattı (`benchmarks/pipeline.html`)

Saf fonksiyonlar, DOM yok; 3 tekrarın medyanı.

| Senaryo (1M satır)       | ms   | Senaryo (100k satır)     | ms    |
| ------------------------ | ---- | ------------------------ | ----- |
| compute (2 alan)         | 662  | compute (2 alan)         | 58.7  |
| filter (alan, gte)       | 70   | filter (alan, gte)       | 10.8  |
| filter (ifade)           | 152  | filter (ifade)           | 26.3  |
| search (tüm alanlar)     | 626  | search (tüm alanlar)     | 74.9  |
| sort (sayı)              | 961  | sort (sayı)              | 67.5  |
| sort (metin tr, 2 kolon) | 1127 | sort (metin tr, 2 kolon) | 116.1 |
| group 2 seviye           | 550  | group 2 seviye           | 38.5  |
| aggregate                | 62   | aggregate                | 6.6   |
| runPipeline (tümü)       | 1982 | runPipeline (tümü)       | 129.5 |

PHASE 11 optimizasyonu öncesinde 1M satırlık `runPipeline` 3810 ms ve 163 MB idi (şimdi 1982 ms, 89
MB). Decimal toplayıcılarla (finance yüklü) 1M satır aggregate 1127 ms, 2 seviye grup 2780 ms.

### DataGrid (`benchmarks/datagrid.html`)

|  Satır | İlk render | Sıralama | Kolon filtresi |  Arama | Kaydırma penceresi | 2 seviye gruplama |
| -----: | ---------: | -------: | -------------: | -----: | -----------------: | ----------------: |
|  1.000 |       5 ms |    21 ms |          11 ms |  38 ms |                  – |                 – |
|  5.000 |      12 ms |    72 ms |          49 ms | 169 ms |                  – |                 – |
| 10.000 |      19 ms |   154 ms |         117 ms | 343 ms |             117 ms |            343 ms |

### Chart Engine (`benchmarks/charts.html`)

ECharts yüklemesi tek seferliktir; 17 türün her biri 1.000 noktayla 100 ms'nin altında ilk çizime
ulaşır, 50.000 noktalı çizgi grafik `largeThreshold` ile 400 ms'nin altında kalır (Chromium).
Ayrıntılı tablo `reports/PHASE-02.md`.

### Map Engine (`benchmarks/maps.html`)

| Senaryo                       |                    Nokta | İlk çizim | Yeniden çizim |
| ----------------------------- | -----------------------: | --------: | ------------: |
| markers (canvas)              |                    1.000 |     14 ms |         21 ms |
| markers (canvas)              |                   10.000 |     55 ms |         16 ms |
| cluster (parçalı yükleme)     |                   10.000 |    163 ms |         14 ms |
| heat (kendi canvas)           |                   10.000 |     36 ms |         35 ms |
| heat                          |                   50.000 |     69 ms |         35 ms |
| choropleth TR 81 il (Leaflet) | 10.000 satır birleştirme |     17 ms |         14 ms |
| choropleth TR 81 il (ECharts) | 10.000 satır birleştirme |     24 ms |         38 ms |

### Financial Engine (`benchmarks/finance.html`)

|  Satır | Number sum | Decimal sum | Pipeline Number | Pipeline Decimal |
| -----: | ---------: | ----------: | --------------: | ---------------: |
| 10.000 |      19 ms |      154 ms |          117 ms |           343 ms |

`Decimal` yalnızca para alanlarında kullanılmalıdır; sayım ve ölçümlerde `Number` yeterlidir.

### Dashboard ve veri kaynakları (`benchmarks/dashboard.html`)

| Senaryo                                                          | Boyut                   |                   Süre |
| ---------------------------------------------------------------- | ----------------------- | ---------------------: |
| Dashboard render → ready (KPI + grafik, 10.000 paylaşımlı satır) | 12 bileşen              |                 160 ms |
|                                                                  | 24 bileşen              |                 305 ms |
|                                                                  | 48 bileşen              |                 588 ms |
| Filtre değişimi → tüm bileşenler yeniden hesap + çizim           | 24 bileşen × 10k satır  |                 353 ms |
| Enjekte edilen 3 ifade filtresinin pipeline maliyeti             | 10.000 satır            |                 7,6 ms |
| Yerleşim: `moveWidget` + `compact`                               | 200 bileşen × 50 taşıma | 840 ms (≈17 ms/taşıma) |
| REST `mode: all` (sahte fetch, 100 sayfa × 100 satır)            | 10.000 satır            |                  18 ms |
| Sahte API `/api/sales` 5 sayfa × 500 satır                       | 2.400 satır             |                 247 ms |

### Designer (`benchmarks/designer.html`)

| Senaryo                                                   | Boyut                 |         Süre |
| --------------------------------------------------------- | --------------------- | -----------: |
| `insertNode` ardışık                                      | 500 düğüm             |       3,7 ms |
| `moveNode` + `patchNode`                                  | 500 düğümde 200 işlem |      11,1 ms |
| Geçmiş push / undo / redo                                 | 300 adım × 500 düğüm  |       4,6 ms |
| `formForNode` (grafik + tablo şeması)                     | 200 çağrı             |       9,5 ms |
| Designer render → tüm yapraklar hazır (1.000 satır örnek) | 12 / 36 bileşen       | 208 / 417 ms |
| Özellik değişimi → tuval yenileme (önbellekli yapraklar)  | 36 bileşen            |        75 ms |
| JSON uygula (doğrulama + dashboard tuvali)                | 60 widget             |       245 ms |

### Dokümantasyon portalı (`benchmarks/docs.html`)

| Senaryo                              | Boyut                                             | Süre                    |
| ------------------------------------ | ------------------------------------------------- | ----------------------- |
| Markdown ayrıştırma (tüm sayfalar)   | 30 sayfa, 190 KB                                  | 18,4 ms                 |
| Markdown → DOM (canlı bloklar hariç) | 30 sayfa                                          | 19,2 ms                 |
| Arama dizini oluşturma               | 30 sayfa                                          | 42,3 ms                 |
| Arama sorgusu                        | 267 bölüm × 50 sorgu                              | 43,1 ms                 |
| Sayfa geçişi → içerik hazır          | json-configuration / chart-engine / api-reference | 73,7 / 189,4 / 105,2 ms |

## Kaynak boyutu

`deno task size` ham ve gzip boyutlarını yazar; CI, çekirdek kaynağı 200 KB (ham) üst sınırıyla
denetler. PHASE 11 sonu: toplam 821 KB ham / 244 KB gzip; çekirdek 159 / 53 KB, en büyük motor
designer 168 / 44 KB. Vendor kütüphaneleri dâhil değildir ve yalnızca kullanıldıklarında yüklenir.

## İpuçları

1. Büyük tablolarda `height` verin (sanal kaydırma) ve `pagination` yerine sunucu tarafı sayfalama
   kullanın.
2. Grafiklerde `animation: false` ilk çizimi hızlandırır; raporlarda zaten kapalıdır.
3. Dashboard'da aynı kaynağı kullanan bileşenler için `datasources` ile adlandırılmış kaynak
   tanımlayın.
4. Periyodik yenilemede `cache` TTL'ini `refresh` aralığının altında tutun.
5. Haritada 5.000+ nokta için `cluster` ya da `heat`, choropleth'te `aggregate` kullanın.
6. Ölçmeden optimize etmeyin: `benchmarks/` sayfalarını kendi verinizle çalıştırın.
