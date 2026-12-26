# Faz Raporu: PHASE 4 (DataGrid)

Tarih: 2026-12-24

## 1. Yapılan İşler

ADR-2 gereği (AG Grid Community'de gruplama/alt toplam/master-detail Enterprise lisansına bağlı)
tamamen kendi DataGrid'imiz yazıldı. Bileşen adı `table`; `src/datagrid/` altında 5 modül, toplam
~2.400 satır kaynak.

- **Veri işleri çekirdek hatta devredildi.** Grid, etkileşim durumunu (sıralama, kolon filtreleri,
  arama, sayfa) `effectiveSpec()` ile spec'e birleştirip `runPipeline()` çağırır; böylece
  filtre/sıralama/gruplama/toplam mantığı tek yerde (Faz 2) kalır (DRY).
- **Sanal kaydırma:** `virtual.js` ön-ek toplamı + ikili arama ile değişken yükseklikli satırları
  (detay panelleri) destekler; DOM'da yalnızca görünür pencere + overscan kadar satır bulunur
  (100.000 satırda 19 `tr`). Üst/alt boşluk satırları toplam yüksekliği korur; başlık ve toplam
  satırı `position: sticky`.
- **Kolonlar:** otomatik çıkarım (`autoColumns`), isim ve örnek değerden tip tahmini
  (debit/credit/balance/amount/percent/date/integer), genişlik, min/max, hizalama, gizleme (kolon
  menüsü), yeniden boyutlandırma (pointer sürükleme), sola/sağa dondurma (sticky offset hesaplı),
  `template`/`expr` hücreleri, `wrap`, `hideable`.
- **Sıralama/filtreleme/arama/sayfalama:** başlık tıklaması (asc→desc→none), Shift ile çoklu
  sıralama ve sıra numarası; kolon filtre satırı (`> 100`, `100..200`, `!= 0`, tarih aralığı,
  evet/hayır, metin içerir); araç çubuğu araması; sayfalayıcı (sayfa boyutu seçimi) – gruplu veride
  sayfalama düz gösterim satırları üzerinde çalışır.
- **Gruplama ve toplamlar:** çok seviyeli `groupBy`, tıklayarak aç/kapa,
  `expandAllGroups/collapseAllGroups`, alt toplam satırları, genel toplam (`tfoot`), kolon bazında
  `aggregate` (`sum/avg/count/last…`) ve `aggregateFormat`; para kolonları varsayılan `sum`.
- **Seçim:** `single`/`multiple`, Ctrl/Shift aralık, onay kutusu kolonu ve "tümünü seç" (belirsiz
  durum dahil), `select` olayı, klavye (ok tuşları, PageUp/Down, Home/End, Space, Ctrl+A).
- **Düzenleme:** çift tık / Enter / F2 ile hücre editörü (metin, sayı, tarih, select, onay kutusu);
  tip dönüşümü (`1.250,75`, `(100)`, `%15`), `validate` ifadesi, geçersizde kırmızı çerçeve ve
  `editInvalid` olayı; Enter aşağı, Tab yana ilerler; satır nesnesi yerinde güncellenir ve `edit`
  olayı yayınlanır.
- **Kopyala/yapıştır:** Ctrl+C seçimi TSV olarak panoya (`copy` olayı), Ctrl+V (`paste: true`) odak
  hücresinden itibaren düzenlenebilir kolonlara yazar; CSV/TSV ve tırnaklı alanlar çözülür.
- **Koşullu biçimlendirme:** kolon `styles` ve satır `rowStyles` kuralları (`when` ifadesi +
  class/color/background/bold/italic), `rowClass` ifadesi, `colorBySign`, borç/alacak renkleri,
  `blankZero`.
- **Master-detail:** `detail` spec'i satır kapsamıyla `{{ }}` interpolasyonu alır ve `mountChild`
  ile herhangi bir Codlook Chart bileşeni (tablo, grafik, satır konteyneri…) olarak açılır; açık
  paneller sanal kaydırmada korunur.
- **Export:** `handle.export("csv" | "tsv" | "json" | "rows")`; CSV BOM'lu, Türkçe Excel için `;`
  ayraçlı, hücreler görünen biçimle yazılır (`raw: true` ham değer).
- **Örnek sayfası:** `examples/datagrid.html` – cari ekstre, gruplama, düzenleme, master-detail ve
  100.000 satır örnekleri; koyu/açık tema.

### Bu fazda çekirdekte yapılan düzeltmeler

- Arama ve filtrelerde `toLocaleLowerCase("tr-TR")` her satırda çağrılıyordu (900.000 çağrı ≈ 3,6
  s). Türkçe İ/I'ya duyarlı `foldCase()` ile 100.000 satırda arama 2.595 ms → 171 ms.
- `ComponentInstance.export` tipi satır dizisi döndürebilecek şekilde genişletildi.

## 2. Değişen Dosyalar

Yeni: `src/datagrid/{index,schema,columns,model,virtual,component}.js`,
`tests/datagrid/model.test.js`, `tests/datagrid/grid.browser.test.js`, `examples/datagrid.html`,
`benchmarks/datagrid.html`, `reports/PHASE-04.md`.

Değişen: `src/core/data/filter.js` (`foldCase`), `src/core/data/index.js`, `src/core/registry.js`
(export tipi), `tests/core/data.test.js`, `tests/manifest.js`, `ROADMAP.md`, `CHANGELOG.md`,
`README.md`.

## 3. Test Sonuçları

| Ortam                             | Sonuç                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------ |
| `deno task test`                  | 68 geçti, 0 başarısız, 18 atlandı (DOM gerektiren)                             |
| `tests/index.html` (Chromium 156) | 86 geçti, 0 başarısız (1.224 ms)                                               |
| `deno task check` (strict JSDoc)  | 70 dosya, hata yok                                                             |
| `deno lint`                       | hata yok                                                                       |
| `examples/datagrid.html`          | 5 / 5 tablo, açık ve koyu tema, master-detail açılışı görsel olarak doğrulandı |

Deno testleri (11): tip çıkarımı, kolon normalizasyonu ve güvensiz alan reddi, hücre
biçimlendirme/koşullu stil, düzenleme ayrıştırma, kolon filtre sözdizimi, sıralama döngüsü,
effectiveSpec birleştirme, gruplu düzleştirme (daralt/genişlet/detay/sayfa), sanal pencere
matematiği, CSV/TSV/yapıştırma, `setPath` güvenliği. Tarayıcı testleri (7): render + para biçimi +
toplam + başlık sıralaması; kolon filtresi + arama + sayfalama + CSV; gruplama/alt toplam; seçim
(tık, Ctrl, Shift, başlık onay kutusu, klavye); düzenleme/doğrulama/yapıştır/kopyala; master-detail;
10.000 satır sanalizasyon + kolon gizleme/boyutlandırma.

## 4. Performans (gerçek ölçüm)

Ortam: Windows 11, Chromium 156, `benchmarks/datagrid.html`, 9 kolon (dondurulmuş `id`, 3 para
kolonu), yükseklik 420 px, 3 tekrar medyanı.

|   Satır | İlk render (ms) | DOM satırı | Sıralama (ms) | Kolon filtresi (ms) | Arama (ms) | Kaydırma penceresi (ms) | 2 seviye gruplama (ms) | JS heap (MB) |
| ------: | --------------: | ---------: | ------------: | ------------------: | ---------: | ----------------------: | ---------------------: | -----------: |
|   1.000 |            10,4 |         19 |          12,0 |                 8,2 |        8,2 |                     2,8 |                    8,7 |          5,9 |
|  10.000 |            29,5 |         19 |          26,5 |                13,9 |       17,1 |                     3,3 |                   43,0 |         16,1 |
| 100.000 |           307,4 |         19 |         301,4 |                68,1 |      170,6 |                     2,8 |                  352,2 |        141,5 |

İlk render = `render()` çağrısından `ready`'ye kadar (şema doğrulama, kirlilik denetimi ve klonlama,
kolon çıkarımı, pipeline, DOM). Kaydırma = pencere değişiminde yeniden çizim; satır sayısından
bağımsız ~3 ms. 100.000 satırda maliyetin çoğu sıralama (tr-TR collator) ve 100.000 gösterim
satırı/ofset dizisinin kurulmasıdır.

## 5. Eksikler ve Notlar

- Kolon sürükle-bırak ile yeniden sıralama yok (spec zorunlu kılmıyor; `columns` dizisi sırası
  kullanılır).
- Sanal kaydırma sabit satır yüksekliği varsayar (`wrap: true` kolonlar satırı uzatırsa pencere
  kayar); detay panelleri sabit `detailHeight` ile hesaplanır.
- Satır kimliği nesne kimliğidir; `setData` ile yeni nesneler verilirse seçim sıfırlanır.
- Yapıştırma için panodan okuma tarayıcı iznine bağlıdır; `pasteText()` ile programatik yol her
  zaman çalışır.
- Para toplamları Number ile hesaplanır; decimal doğruluk Faz 5'te toplayıcılar değişince grid'e
  otomatik yansır (grid toplayıcı kaydını kullanır).
- Excel/PDF export Faz 6'da (ExcelJS/pdfmake) eklenecek; şimdilik CSV/TSV/JSON.
- 1.000.000 satır ölçülmedi; 100.000 satırda 307 ms ilk render Faz 11'de Web Worker ile
  değerlendirilecek.
- Hiçbir commit yapılmadı.

## 6. Sonraki Faz

PHASE 5 – Financial Engine: decimal.js tabanlı `money` modülü (toplama, yuvarlama modları,
hassasiyet), KDV/iskonto/tevkifat, kur dönüşümü ve kur farkı, borç-alacak/bakiye/devir, faiz ve vade
farkı, yaşlandırma; decimal toplayıcıların (`sum`, `avg`) veri hattına kaydı; sınır değer ve null
testleri.
