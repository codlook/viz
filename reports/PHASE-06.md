# PHASE 6 – Report Engine

Tarih: 24.12.2026 · Durum: tamamlandı · Önceki faz: [PHASE-05.md](PHASE-05.md)

## 1. Yapılan işler

### 1.1 Export modeli (çekirdek sözleşme)

Rapor motoru, diğer bileşenleri doğrudan import etmez (ARCHITECTURE bağımlılık kuralı). Bunun yerine
her bileşen `exportModel()` ile ekranda gösterdiği şeyin **veri modelini** verir; rapor motoru
PDF/Excel/HTML/CSV çıktılarını yalnızca bu modellerden üretir.

| Bileşen            | Model                     | İçerik                                                                                                                                           |
| ------------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `table` (DataGrid) | `TableModel`              | görünür kolonlar, grup/alt toplam/genel toplam satırları (`kind: row/group/subtotal/total`, `level`), hücre metni + ham değer + hizalama + sınıf |
| `chart`            | `ImageModel`              | ECharts PNG (`pixelRatio: 2`), genişlik/yükseklik                                                                                                |
| `stat`             | `StatModel`               | başlık, biçimli metin, ham değer, delta                                                                                                          |
| `text` / `html`    | `TextModel` / `HtmlModel` | metin (interpolasyon sonrası) / temizlenmiş HTML                                                                                                 |
| `row` / `column`   | `GroupModel`              | alt modeller (iç içe)                                                                                                                            |
| `report`           | `GroupModel`              | bölümler (rapor raporun içinde kullanılabilir)                                                                                                   |

Tip tanımları `src/core/registry.js` içinde (`ExportCell`, `ExportColumn`, `ExportRow`,
`TableModel`, `ImageModel`, `StatModel`, `TextModel`, `HtmlModel`, `GroupModel`, `ExportModel`).

### 1.2 `report` bileşeni (`src/reports/`)

- **Şema** (`schema.js`): `title`, `subtitle`, `logo` (yalnızca güvenli URL / data:image), `company`
  (ad, adres, vergi dairesi/no, telefon, e-posta), `date` (string | true/false), `period`
  (`from/to/label`), `currency`, `filtersSummary` (otomatik | metin | kapalı), `meta[]`,
  `header`/`footer` bantları (`{{ page }}`, `{{ pages }}`, `{{ date }}`, `{{ title }}`),
  `watermark`, `page` (`size` A4/A3/A5/Letter/Legal, `orientation`, `margins` sayı | nesne,
  `preview`), `components` (bölümler; her bölüm `pageBreak: before|after|avoid` ve `sectionTitle`
  alabilir), `fontFamily`, `fontSize`, `showToolbar`, `fileName`, `inheritData`.
- **Başlık bandı**: logo + başlık/alt başlık + şirket bloğu; meta satırları: rapor tarihi, dönem,
  para birimi, **filtre özeti** (`ctx.filters` ve/veya spec filtreleri `describeFilters` ile okunur
  metne çevrilir: `Cari = Acme ve Tarih: 01.01.2026 – 31.01.2026 ve durum ∈ {open, partial}`), özel
  meta.
- **Bölümler**: her `components[i]` `mountChild` ile bağlanır; rapor verisi (`data`/`datasource`)
  kendi verisi olmayan bölümlere miras kalır (`inheritData`). Tembel yüklenen bileşenler (chart)
  sıra bozmadan bekletilir.
- **Çekirdek düzeltmesi**: `Component.pipelineSpec()` kancası eklendi; raporun `page` anahtarı kâğıt
  tanımıdır, sayfalama olarak yorumlanmaz.
- **Önizleme**: `page.preview: true` ile kâğıt boyutunda (mm) sayfa, kenar boşlukları ve gölge; tema
  renklerini izler.
- **Araç çubuğu** (`showToolbar`): PDF / Excel / HTML / CSV / Yazdır.
- **Yazdırma**: `print()` rapor modelinden üretilen bağımsız HTML'i gizli iframe'e yükler ve
  `window.print()` çağırır; `@page` boyutu/kenar boşlukları, tablo başlığı tekrar
  (`thead { display: table-header-group }`), satır bölünmeme ve sayfa kesme sınıfları HTML içinde.
- **Export API**: `handle.export("pdf" | "xlsx" | "html" | "csv" | "json" | "model")`;
  `download(format)` dosya indirir (`fileName` veya başlıktan türetilir).

### 1.3 Gruplama, iç içe grup, alt/genel toplam

Rapor tablosu DataGrid'in gruplama motorunu kullanır; `TableModel` içinde grup satırları `level` ile
iç içe gelir, alt toplam satırları her grupta, genel toplam sonda. HTML/PDF'te grup satırı tüm
kolonlara yayılır (`colSpan`), alt toplam/genel toplam vurgulu; Excel'de grup satırı dolgulu, veri
satırları `outlineLevel` ile katlanabilir ve alt toplam/genel toplam hücreleri **gerçek
`SUBTOTAL(9, …)` formülü** olarak yazılır (Excel'de filtrelenince yeniden hesaplanır).

### 1.4 Export üreticileri (saf, Deno'da test edilir)

- `model.js`: `pageGeometry` (mm cinsinden sayfa/kenar/içerik alanı), `describeFilters`,
  `periodText`, `headerModel`, `runningText`, `distributeWidths`, `tableToCsv`, `collectTables`.
- `html.js`: `buildHtml(model)` – satır içi CSS'li bağımsız HTML belgesi (print kuralları dahil).
- `pdf.js`: `buildPdfDefinition(model)` – pdfmake docDefinition (sayfa boyutu/yönü/kenarları pt,
  Roboto, başlık bandı, meta tablosu, bölümler, `headerRows`, `dontBreakRows`, grup/alt toplam
  stilleri, negatif/pozitif renkler, filigran, header/footer fonksiyonları ile sayfa numarası).
  `renderPdf(def)` → `Blob` (tarayıcı).
- `xlsx.js`: `buildWorkbookModel(model)` – tablo başına sayfa (ad temizleme/tekilleştirme), meta
  satırları, tipli hücreler (sayı, tarih → `Date`, Decimal → sayı), `numFmt` (`#,##0.00 "₺"`,
  `dd.mm.yyyy`, `0.00%`), dondurulmuş başlık, otomatik filtre, kolon genişliği. `renderXlsx(wb)` →
  `Blob` (ExcelJS, tarayıcı).

### 1.5 Hazır şablonlar (`templates.js`, saf fonksiyonlar → JSON spec)

`ledgerStatement` (cari ekstre), `balanceReport` (cari bakiye + grafik), `agingReport` (yaşlandırma;
kovalar çekirdek `daysBetween` + iç içe `if` ile hesaplanır, kova sayısı parametrik), `vatReport`
(oran özeti + belge dökümü, ikinci bölüm yeni sayfada), `salesReport` (KPI + grafik + gruplu tablo),
`profitLossReport` (gelir/gider grupları, net ve marj), `cashBookReport` (kasa/banka), `stockReport`
(depo bazında stok değeri, birim maliyet toplanmaz), `movementReport` (tahsilat/ödeme),
`executiveSummary` (KPI satırı + grafikler + tablolar). Şablonlar finance modülünü import etmez;
yürüyen bakiye gibi tam aritmetik isteyen alanlar `finance` ile önceden hesaplanır (örnek sayfada
böyle yapılır).

### 1.6 Diğer çekirdek düzeltmeleri

- `schema.validate`: `undefined` değerli anahtarlar "yok" sayılır (spread ile kapatılan alanlar hata
  üretmez).
- `stat`: `colorBySign` ile boş sınıf eklenmesi (DOMException) giderildi.
- DataGrid kolon şeması: `aggregate: false` para kolonlarında varsayılan `sum`'ı kapatır.

## 2. Değişen / eklenen dosyalar

| Dosya                                                                                                           | Değişiklik                                                         |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `src/reports/schema.js`, `model.js`, `html.js`, `pdf.js`, `xlsx.js`, `templates.js`, `component.js`, `index.js` | **yeni** rapor motoru (yer tutucu `index.js` değiştirildi)         |
| `src/core/registry.js`                                                                                          | export model tipleri, `ComponentInstance.exportModel?`             |
| `src/core/component.js`                                                                                         | `pipelineSpec()` kancası                                           |
| `src/core/components/text.js`, `stat.js`, `container.js`                                                        | `exportModel()`; stat boş sınıf düzeltmesi                         |
| `src/core/schema.js`                                                                                            | `undefined` anahtarlar atlanır                                     |
| `src/charts/component.js`                                                                                       | `exportModel()` (PNG)                                              |
| `src/datagrid/component.js`, `src/datagrid/schema.js`                                                           | `exportModel()` (grup/alt toplam/genel toplam), `aggregate: false` |
| `tests/reports/model.test.js` (10 test), `tests/reports/report.browser.test.js` (4 test), `tests/manifest.js`   | **yeni**                                                           |
| `examples/reports.html`, `benchmarks/reports.html`                                                              | **yeni**                                                           |
| `ROADMAP.md`, `CHANGELOG.md`, `README.md`, `reports/PHASE-06.md`                                                | güncellendi                                                        |

## 3. Test sonuçları

```
deno task ci   → fmt:check ✓, lint ✓ (94 dosya), check ✓ (104 dosya), test: 105 passed | 0 failed | 22 ignored (tarayıcı testleri), vendor:verify ✓
tarayıcı       → http://localhost:4173/tests/  127 passed, 0 failed, 127 total
```

Tarayıcı testleri gerçek PDF (`%PDF-` başlığı, `application/pdf`) ve XLSX (`PK` zip başlığı)
blob'larını vendor kütüphaneleriyle üretir; grafik bölümü PNG data URL olarak modele girer;
yaşlandırma şablonu kova gruplarını ve alt toplamları DOM'da gösterir.

`examples/reports.html` 9 şablon/raporla doğrulandı (açık ve koyu tema, konsolda hata yok); her biri
için PDF/XLSX/HTML/CSV export çalıştı (ör. Yönetici özeti: PDF 137,5 KB, XLSX 11,9 KB, HTML 212,8 KB
– 3 grafik gömülü).

## 4. Performans (ölçülmüş, `benchmarks/reports.html`, gizli sekme)

Rapor: 3 KPI + 30 cariye gruplu 6 kolonlu tablo + genel toplam. İlk 1.000 satır koşumu ısınmayı
(pdfmake/ExcelJS yüklemesi) içerir.

|          Satır | Ekran render |  Model |   HTML | HTML boyut | PDF (pdfmake) | PDF boyut | XLSX (ExcelJS) | XLSX boyut |
| -------------: | -----------: | -----: | -----: | ---------: | ------------: | --------: | -------------: | ---------: |
| 1.000 (ısınma) |        30 ms |  36 ms |  14 ms |     162 KB |        350 ms |    170 KB |          77 ms |      48 KB |
|          1.000 |         5 ms |  21 ms |  11 ms |     162 KB |        277 ms |    171 KB |          38 ms |      48 KB |
|          5.000 |        12 ms |  72 ms |  49 ms |     774 KB |      1.162 ms |    731 KB |         169 ms |     197 KB |
|         10.000 |        19 ms | 154 ms | 117 ms |   1.538 KB |      2.241 ms |  1.431 KB |         343 ms |     381 KB |

Ekran render sanal kaydırma sayesinde satır sayısından bağımsızdır; PDF üretimi pdfmake'in yerleşim
motoru nedeniyle satır başına ~0,22 ms ile doğrusaldır (10k satır ≈ 2,2 s, ana iş parçacığında).
Kaynak boyutu: `src/reports` 71,1 KB (sıkıştırılmamış); vendor: pdfmake 896 KB + fontlar 855 KB,
ExcelJS 948 KB – yalnızca export anında yüklenir.

## 5. Eksikler / bilinen sınırlar

- PDF'te sayfa toplamı/"devreden" satırı (sayfa sonunda ara toplam taşıma) yok; pdfmake tablo
  yerleşimi bunu doğrudan desteklemez.
- Ekranda `{{ pages }}` her zaman 1'dir (sayfalama yalnızca PDF/yazdırmada bilinir).
- HTML/yazdırma çıktısında tarayıcıların `@page` header/footer'ı desteklemediği durumlarda sayfa
  numarası basılmaz (PDF'te basılır).
- Excel'de grafikler gömülmez (yalnızca tablolar); Excel grafik nesnesi ExcelJS'te desteklenmez.
- Büyük PDF'lerde (10k+ satır) ana iş parçacığı 2 s+ bloke olur; Web Worker'a taşıma PHASE 11'e
  bırakıldı.
- Yazdırma iframe akışı otomatik testle doğrulanamaz (`window.print` diyalog açar); elle doğrulandı.

## 6. Sonraki faz: PHASE 7 – Map Engine

Sağlayıcı bağımsız harita arayüzü, Leaflet adaptörü (vendor hazır: leaflet 1.9.4 + markercluster +
heat), marker/kümeleme/ısı haritası/GeoJSON/çizimler, choropleth (Leaflet ve ECharts geo, Türkiye il
sınırları), lejant/tam ekran/export; harita bileşeni de `exportModel()` ile rapora girecek.
