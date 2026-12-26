<p align="center">
  <img src="docs/assets/brand/mark.svg" alt="Codlook VIZ" width="440" />
</p>

# Codlook VIZ

[![CI](https://github.com/codlook/codlook-viz/actions/workflows/ci.yml/badge.svg)](https://github.com/codlook/codlook-viz/actions/workflows/ci.yml)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-159b9d.svg)](LICENSE)
[![Belgeler](https://img.shields.io/badge/belgeler-TR%20%7C%20EN-0b2447.svg)](https://codlook.github.io/codlook-viz/docs/)

English: [README.md](README.md) · DevExpress/Syncfusion karşılaştırması:
[reports/COMPARISON.md](reports/COMPARISON.md) · Site, ziyaretçinin tarayıcı dillerinden sunduğu
ilkini açar (bugün Türkçe ve İngilizce; eşleşme yoksa İngilizce); gezinme çubuğundaki dil menüsü
seçimi değiştirir ([docs/?lang=en](docs/?lang=en)), bileşen arayüzü `locale` seçeneğine uyar. Yeni
dil: site için bir sözlük dosyası (`docs/i18n/<kod>.json`), kütüphane için `addLanguage()`; bkz.
[JSON yapılandırma rehberi](docs/guides/json-configuration.md#dil-ve-yerelleştirme).

[![Dashboard örneği](docs/assets/screenshots/dashboard.png)](examples/dashboard.html)

JSON ile çalışan, açık kaynaklı (MIT), tarayıcı-native Raporlama, BI ve Veri Görselleştirme motoru.

- Derleme yok, Node.js yok: doğrudan tarayıcıda çalışan ES modülleri.
- Grafik, DataGrid, Harita, Finansal Hesaplama, Rapor, Dashboard, REST/GraphQL veri kaynakları,
  PDF/Excel export.
- Muhasebe, finans, ticaret ve stok yazılımları için tasarlandı; herhangi bir REST, GraphQL veya
  JSON kaynağıyla çalışır.

## Hızlı Başlangıç

```html
<div id="app"></div>
<script type="module">
import { render } from "./src/index.js";

render("#app", {
  type: "chart",
  chart: "bar",
  title: "Satış Analizi",
  data: [
    { month: "Ocak", sales: 12000 },
    { month: "Şubat", sales: 18000 },
    { month: "Mart", sales: 25000 },
  ],
  xField: "month",
  yField: "sales",
});
</script>
```

Yerel geliştirme için depo bir statik sunucuyla sunulmalıdır (`deno task serve`).

## Kurulum

| Yol                                          | Açıklama                                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Git / GitHub sürümü                          | `git clone` veya sürüm arşivi (`codlook-viz-x.y.z.tgz`): `src/`, `vendor/`, `dist/`                                            |
| npm                                          | Henüz yayınlanmadı; paket hazır (`package.json`, `deno task pack`). İlk npm yayınından sonra `npm install codlook-viz` çalışır |
| `dist/codlook-viz/esm/index.js`              | Minified, kod bölmeli ESM; `deno task build` üretir, sürüm arşivinde gelir                                                     |
| `dist/codlook-viz/bundle/codlook-viz.min.js` | Tek dosya ESM                                                                                                                  |
| `src/index.js`                               | Derlemesiz kaynak; `vendor/` ile birlikte yayınlanır                                                                           |

`vendor/` (ECharts, Leaflet, decimal.js, ExcelJS, pdfmake) yalnızca ilgili bileşen kullanıldığında
yüklenir. Ayrıntı: `docs/guides/installation.md`, sürüm notları:
[RELEASE-NOTES.md](RELEASE-NOTES.md).

## Belgeler

- [ARCHITECTURE.md](ARCHITECTURE.md) – mimari ve karar kayıtları
- [TECHNOLOGY-RESEARCH.md](TECHNOLOGY-RESEARCH.md) – teknoloji karşılaştırması
- [LICENSE-AUDIT.md](LICENSE-AUDIT.md) – bağımlılık lisansları
- [ROADMAP.md](ROADMAP.md) – geliştirme aşamaları
- [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md)
- `docs/` – geliştirici portalı (Codlook VIZ'in kendi bileşenleriyle inşa edilir): `deno task serve`
  sonrası `http://localhost:4173/docs/` – canlı örnekler, Playground, şemadan üretilen API referansı

## Durum

**0.2.0** – pivot tablo, şemadan üretilen TypeScript spec tipleri ve eklenti rehberi eklendi. 0.1.0
ile 12 fazın tamamı (Core, Chart Engine, DataGrid, Financial Engine, Report Engine, Map Engine,
DataSource & Dashboard, Designer, Documentation, Testing & Optimization, Release) tamamlandı.
Benchmark sonuçları: reports/BENCHMARKS.md. Ayrıntı için ROADMAP.md, CHANGELOG.md ve reports/.

## Lisans

MIT. Üçüncü parti bağımlılıkların lisansları `vendor/` altındaki lisans dosyalarında ve
LICENSE-AUDIT.md içinde listelenir.
