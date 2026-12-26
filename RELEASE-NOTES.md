# Codlook Chart Sürüm Notları

## 0.2.0 – 2026-12-25

Kırıcı değişiklik yok; JSON spec sürümü 1 olarak kalır.

- **Pivot tablo** (`type: "pivot"`): satır ve sütun boyutları (`dateUnit` ile ay/çeyrek/yıl), birden
  çok ölçü, satır toplamı sütunları, genel toplam satırı, pivot öncesi filtre; DataGrid üzerinde
  çalıştığı için sanal kaydırma, sıralama, arama, CSV ve PDF/Excel rapor çıktısı hazır. Designer
  paletine eklendi.
- **TypeScript spec tipleri**: `dist/types/specs.d.ts` JSON şemalarından üretilir;
  `import type { ChartSpec, PivotSpec, CodlookChartSpec } from "codlook-chart"`.
- **Eklenti rehberi**: özel bileşen, veri kaynağı, ifade fonksiyonu, toplayıcı ve tema kaydı;
  örnekler testle doğrulanır.
- Açılış sayfası, ekran görüntüleri, İngilizce README, GitHub Pages iş akışı, statik barındırma
  uyarısı, bağlantı denetimi testi; grafik değer eksenleri compact biçimde ("600 B", "2,5 Mn").
- Düzeltme: portaldaki Örnekler sayfasının bağlantıları (`docs/examples/…` 404).

## 0.1.0 – 2026-12-25

Lisans: MIT · Çalışma zamanı bağımlılığı: yok (vendor kütüphaneleri paketle gelir)

Codlook Chart; JSON ile tanımlanan grafik, tablo, harita, finansal hesaplama, rapor ve dashboard
bileşenlerini doğrudan tarayıcıda çizen, derleme adımı gerektirmeyen açık kaynak bir raporlama ve BI
motorudur. 0.1.0, 12 geliştirme fazının tamamlandığı ilk yayındır.

## Öne çıkanlar

- **Tek JSON, tüm bileşenler:** `render(el, spec)` ile `chart` (17 tür, 7 finansal ön ayar), `table`
  (sanal kaydırma, gruplama, düzenleme, 100k satır), `map` (Leaflet/ECharts, 81 il choropleth),
  `report` (A4/A3/Letter, PDF/Excel/HTML/CSV), `dashboard` (grid yerleşim, filtreler, çapraz
  filtre), `stat`/`text`/`html`/`row`/`column` ve görsel `designer`.
- **Finansal doğruluk:** decimal.js üzerinde kuruş kaybetmeyen aritmetik; KDV, iskonto, tevkifat,
  döviz, yaşlandırma, taksit, kâr-zarar fonksiyonları ve Decimal toplayıcılar.
- **Veri kaynakları:** REST (sayfalama, retry, önbellek, kimlik sağlayıcıları), GraphQL (Relay
  bağlantıları), WebSocket; adlandırılmış kaynaklar bileşenler arasında tek istek paylaşır.
- **Güvenlik:** `eval`/`Function` yok, sandbox'lı ifade motoru, beyaz listeli HTML temizleyici,
  prototip kirliliği koruması, URL şema denetimi, spec içinde asla sır yok; 43 yüklük XSS korpusu
  her sürümde çalışır.
- **Performans (ölçülmüş):** 100k satır tablo ilk çizim 333 ms; 1M satır veri hattı 2.0 s / 89 MB;
  100k noktalı grafik 352 ms; 10k marker 103 ms. Tümü `reports/BENCHMARKS.md` içinde.
- **Dağıtım:** kaynak ESM (`src/`), minified kod bölmeli ESM (`dist/codlook-chart/esm/`), tek dosya
  (`dist/codlook-chart/bundle/codlook-chart.min.js`), TypeScript bildirimleri (`dist/types/`), SRI özetleri
  (`dist/integrity.json`), npm tarball.

## Kurulum

```html
<script type="module">
  import { render } from "./codlook-chart/dist/codlook-chart/esm/index.js"; // ya da ./codlook-chart/src/index.js
  render("#app", { type: "chart", chart: "bar", data: [...], xField: "ay", yField: "tutar" });
</script>
```

Ayrıntı: `docs/guides/installation.md` (portalda **Kurulum**). `vendor/` (ya da `dist/vendor/`)
dizini paketle birlikte yayınlanmalıdır; üçüncü parti kütüphaneler yalnızca kullanıldıklarında
yüklenir.

## Doğrulama

Bu sürüm şu denetimlerden geçmiştir: `deno task ci` (fmt, lint, strict JSDoc tip denetimi, 203 Deno
testi, vendor SHA-256, boyut bütçesi), `deno task test:browser` (headless Chromium, 259 tarayıcı
testi: birim, entegrasyon, uçtan uca, güvenlik, görsel regresyon, örnek sayfalar, dist),
`deno task audit` (OSV: bilinen açık yok), `deno task release:check`.

## Bilinen sınırlar

- Tarayıcı kütüphanesidir; Node.js/CommonJS desteği yoktur (DOM gerektirir). Saf katmanlar (ifade
  motoru, veri hattı, finans) Deno altında çalışır ve test edilir.
- PDF üretimi ana iş parçacığında çalışır; 10k satırlık rapor ≈ 4.6 s. Büyük raporlar için Excel/CSV
  önerilir.
- Decimal toplayıcılar 1M satırda 1.1–2.8 s; 100k üzeri finansal toplamlar için sunucu tarafı
  toplama önerilir.
- Görsel regresyon baseline'ları Windows (pencereli) ve headless Chromium profilleri için
  kaydedilmiştir; başka ortamlarda `deno task test:browser --record-visual` ile yenilenir.

## Yükseltme

İlk sürümdür; JSON spec sürümü **1**. Gelecek spec sürümleri `migrate.js` üzerinden otomatik geçer
(bkz. Geçiş Rehberi).
