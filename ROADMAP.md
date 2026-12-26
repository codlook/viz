# Yol Haritası

Durum göstergeleri: `[ ]` planlandı, `[~]` devam ediyor, `[x]` tamamlandı ve testleri geçiyor.

## PHASE 1 – Research & Architecture `[x]`

- [x] Teknoloji araştırması ve lisans doğrulaması (TECHNOLOGY-RESEARCH.md, LICENSE-AUDIT.md)
- [x] Mimari kararlar (ARCHITECTURE.md)
- [x] Proje iskeleti, Deno görevleri, vendor senkronizasyonu
- [x] Bu yol haritası

## PHASE 2 – Core Engine `[x]`

- [x] JSON Schema alt kümesi doğrulayıcı ve varsayılan değerler
- [x] Prototype pollution koruması ve güvenli özellik erişimi
- [x] İfade motoru (tokenizer, parser, evaluator, fonksiyon kayıt defteri)
- [x] Veri hattı: compute, filter, sort, group, aggregate, page
- [x] Formatlama: number, currency, percent, date, datetime, custom
- [x] Bileşen kayıt defteri ve render yaşam döngüsü
- [x] Olay sistemi
- [x] Tema uygulama (CSS değişkenleri)
- [x] HTML temizleyici ve URL doğrulama
- [x] Hata tipleri ve migrasyon iskeleti
- [x] Temel bileşenler: `stat`, `text`, `html`, `row`, `column`
- [x] Birim testleri (Deno + tarayıcı)
- [ ] Web Worker sarmalayıcısı (Faz 11, ölçümle)

## PHASE 3 – Chart Engine `[x]`

- [x] ECharts tembel yükleme ve option dönüştürücü
- [x] 17 temel grafik türü
- [x] Finansal grafik ön ayarları (gelir-gider, borç-alacak, nakit akış, bütçe-gerçekleşen,
      waterfall)
- [x] Zoom, pan, crosshair, çoklu Y, stacked, threshold/reference çizgileri, drill down
- [x] Responsive ve PNG/SVG export
- [x] Büyük veri modu (10k ve 100k nokta ölçümü, reports/PHASE-03.md)

## PHASE 4 – DataGrid `[x]`

- [x] Sanal kaydırma, kolon boyutlandırma/sıralama/gizleme, dondurma
- [x] Sıralama, filtreleme, global arama, sayfalama
- [x] Gruplama, aggregation, alt toplam, genel toplam
- [x] Seçim, düzenleme, kopyala/yapıştır, koşullu biçimlendirme
- [x] Master-detail ve satır genişletme
- [x] Finansal kolon tipleri ve pozitif/negatif ayrımı
- [x] 1k / 10k / 100k satır ölçümleri (reports/PHASE-04.md)

## PHASE 5 – Financial Engine `[x]`

- [x] Decimal aritmetiği, hassasiyet ve yuvarlama modları
- [x] KDV, iskonto, tevkifat, kur dönüşümü, kur farkı
- [x] Borç-alacak, bakiye, devir, faiz, vade farkı, yaşlandırma
- [x] Decimal toplayıcıların veri hattına takılması
- [x] Sınır değer ve null testleri (reports/PHASE-05.md)

## PHASE 6 – Report Engine `[x]`

- [x] Rapor şeması: başlık, logo, tarih aralığı, filtre özeti, header/footer, sayfa numarası
- [x] Gruplama, iç içe gruplama, alt toplam, genel toplam
- [x] Sayfa yapısı (A4/A3/A5/Letter/Legal, dikey/yatay), sayfa kesme, print önizleme
- [x] PDF (pdfmake), Excel (ExcelJS, SUBTOTAL formülleri), HTML ve CSV export, yazdırma
- [x] Hazır rapor şablonları (cari ekstre, bakiye, yaşlandırma, KDV, satış, kâr-zarar, kasa/banka,
      stok, tahsilat/ödeme, yönetici özeti)

## PHASE 7 – Map Engine `[x]`

- [x] Sağlayıcı bağımsız arayüz, Leaflet adaptörü, ECharts geo adaptörü
- [x] Marker, kümeleme, ısı haritası (kendi canvas katmanı), GeoJSON, polygon/polyline/circle,
      popup/tooltip
- [x] Choropleth (Leaflet ve ECharts geo), Türkiye il sınırları (81 il, Apache-2.0 veri)
- [x] Lejant, tam ekran, PNG/GeoJSON export, konum filtreleme (`clickFilter`)

## PHASE 8 – DataSource & Dashboard `[x]`

- [x] REST adaptörü: page/offset/cursor sayfalama (client/all/server), iptal, timeout, retry
      (Retry-After), tekilleştirme, TTL önbellek, auth sağlayıcıları, eşleme, CSV
- [x] GraphQL adaptörü: query/mutation, değişkenler, hata dizisi, Relay connection, imleç sayfalama,
      iç içe eşleme
- [x] WebSocket canlı veri (append/replace/upsert, yeniden bağlanma) ve `refresh` ile yoklama
- [x] Dashboard grid yerleşimi, sürükle-bırak, yeniden boyutlandırma, duyarlı sütunlar, sayfalar,
      şablonlar
- [x] Global filtreler, tarih aralığı ön ayarları, çapraz filtreleme, localStorage kaydet/yükle,
      JSON export

## PHASE 9 – Designer `[x]`

- [x] Bileşen kütüphanesi (metin, KPI, tablo, grafikler, yerleşim, harita), sürükle-bırak tuval,
      blok taşıma/çoğaltma/silme, dashboard düzenleme modu entegrasyonu
- [x] Şema tabanlı özellik paneli (alan seçici, filtre/sıralama/sütun/seri editörleri, veri kaynağı
      seçimi, tema editörü), geri al/yinele, taslak kaydı
- [x] JSON editörü (doğrulamalı uygula), içe/dışa aktarma, önizleme modu, şablonlar, örnek veri
      (JSON/CSV) ve adlandırılmış kaynak yönetimi

## PHASE 10 – Documentation `[x]`

- [x] Codlook VIZ bileşenleriyle inşa edilen statik geliştirici portalı (markdown AST, arama, TOC,
      açık/koyu, duyarlı)
- [x] Canlı playground (JSON ⇄ Designer, ön ayarlar, paylaşım bağlantısı) ve sayfa içi canlı JSON
      örnekleri
- [x] 29 dokümantasyon sayfası, şemadan üretilen API referansı, bileşen/örnek galerisi, içerik
      doğrulama testi

## PHASE 11 – Testing & Optimization `[x]`

- [x] Entegrasyon (REST/GraphQL → tablo/grafik/stat, dashboard + filtre, rapor + grafik + tablo →
      PDF/XLSX) ve uçtan uca (designer → belge → rapor → export) testleri
- [x] Güvenlik testleri: XSS korpusu (43 yük, canary), ifade kaçışları, URL şemaları, prototip
      kirliliği, bozuk JSON, OSV bağımlılık denetimi (`deno task audit`)
- [x] Görsel regresyon: grafik PNG küçük resimleri + tablo/dashboard/rapor DOM yapı özetleri
      (`tests/visual/`)
- [x] Mimari testi (modül sınırları, dinamik import, yasak API'ler) ve kapsam ölçümü
      (`deno task coverage`)
- [x] Benchmark koşucusu (`benchmarks/index.html`) ve rapor (`reports/BENCHMARKS.md`, gerçek
      ölçümler)
- [x] Ölçüme dayalı veri hattı optimizasyonu (1M satır: runPipeline 3810 → 1982 ms, bellek 163 → 89
      MB)
- [ ] Web Worker veri işleme – ertelendi: 100k satırda hat 130 ms, yalnızca 1M satırlık etkileşimli
      kullanım için gerekçeli; structured clone maliyeti ölçülmeden eklenmedi

## PHASE 12 – Release `[x]`

- [x] Son denetim: `deno task ci` (203 Deno testi), `deno task test:browser` (headless Chromium, 259
      tarayıcı testi: birim, entegrasyon, e2e, güvenlik, görsel, örnekler, dist), `deno task audit`
      (OSV temiz), `deno task release:check`
- [x] Dokümantasyon gözden geçirmesi: alpha ifadeleri kaldırıldı, Kurulum sayfasında dağıtım
      biçimleri, Sürüm Notları sayfası, SECURITY/LICENSE-AUDIT/CONTRIBUTING güncellendi
- [x] Paket derlemesi: `deno task build` → `dist/` (minified kod bölmeli ESM, tek dosya, vendor,
      `.d.ts`, SRI `integrity.json`); `deno task pack` → npm tarball; dist tarayıcı testi
- [x] Sürümleme: 0.1.0 (`package.json`, `deno.json`, `VERSION`), CHANGELOG `[0.1.0]`,
      `RELEASE-NOTES.md`, Semantic Versioning kuralı
- [x] Yayın hazırlığı: GitHub Actions `ci.yml` / `release.yml` (etiketle yayın), issue/PR şablonları
- [x] `v0.1.0` git etiketi (yerel); npm yayını ve GitHub push depo sahibinin adımı

## 0.2.0 – Açık kaynak olgunluğu `[x]`

- [x] Pivot tablo bileşeni (core `pivot()` + DataGrid üzerinde `pivot` bileşeni, designer paleti)
- [x] Şemadan üretilen TypeScript spec tipleri (`dist/types/specs.d.ts`, build sırasında tsc ile
      doğrulama)
- [x] Eklenti rehberi ve testi (bileşen, veri kaynağı, fonksiyon, toplayıcı, tema)
- [x] Açılış sayfası, ekran görüntüleri, İngilizce README, GitHub Pages iş akışı, bağlantı denetimi
- [x] İngilizce dokümantasyon portalı (28 rehber sayfası `*.en.md`, TR/EN geçişi; kök belgeler
      Türkçe)
- [x] Framework entegrasyon rehberi (React, Vue, Svelte, Angular, SSR)
- [ ] Linux headless görsel baseline'ı – Linux makinede `deno task test:browser --record-visual`

## 0.3.0 – Rakip boşlukları (bkz. [reports/COMPARISON.md](reports/COMPARISON.md))

- [x] Banded rapor tasarımcısı (grup başlığı/detay/altlık, alan sürükleme, mutlak konum)
- [x] Alt rapor (`subreport`) ve rapor parametre paneli
- [x] Barkod/QR bileşeni
- [x] DOCX ve görüntü dışa aktarma
- [ ] Kolon grupları ve ağaç grid
- [ ] İngilizce arayüz metinleri (`strings` sözlüğü), RTL, WCAG denetimi
- [x] CSV/XLSX dosya veri kaynağı ve OData v4
- [ ] Referans SQL proxy (ayrı küçük servis: SQL → JSON, parametre bağlama, sayfalama)
- [ ] Starter projeler (React, Vue) ve npm yayını
